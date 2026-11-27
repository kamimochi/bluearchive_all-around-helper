import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execFile } from "child_process";
import { promisify } from "util";
import * as THREE from "three";

if (typeof globalThis.self === "undefined") {
  globalThis.self = globalThis;
}

const execFileAsync = promisify(execFile);
const ROOT = process.cwd();

const AS_BATCH_EXPORT = path.join(ROOT, "tools_work", "as_batch_export", "bin", "AsBatchExport.exe");
const CHAR_BUNDLES_DIR = path.join(ROOT, "tools_work", "cafe_char_bundles", "AssetBundles");
const DEP_BUNDLES_DIR = "C:\\Users\\mochi\\Downloads\\baastun\\baad-windows-x86_64\\DownloadsDep\\AssetBundles";
const FURN_GLBS_DIR = path.join(ROOT, "tools_work", "furn_glbs");
const LOCAL_SD_GLBS_DIR = path.join(ROOT, "tools_work", "sd_glbs");

const CHAR_ANIMS_DIR = path.join(ROOT, "tools_work", "cafe_char_anims");
const FURN_ANIMS_DIR = path.join(ROOT, "tools_work", "cafe_furn_anims");
const GLB_NODES_CACHE_DIR = path.join(ROOT, "tools_work", "glb_nodes_cache");
const PACKS_OUT_DIR = path.join(ROOT, "tools_work", "cafe_packs");
const CATALOG_OUT_PATH = path.join(ROOT, "public", "data", "cafeInteractionsCatalog.json");

const FURN_CATALOG_PATH = path.join(ROOT, "public", "data", "furnitureCatalog.json");
const SD_MODEL_CATALOG_PATH = path.join(ROOT, "src", "lib", "sdModelCatalog.json");
const STUDENTS_CACHE_PATH = path.join(ROOT, "tools_work", "jp_students.min.json");
const SD_GITHUB_BASE = "https://raw.githubusercontent.com/lihaohong6/BlueArchiveModels/main/";

const IS_DRY_RUN = process.argv.includes("--dry-run");
const SKIP_EXTRACT = process.argv.includes("--skip-extract");

// ── Env & R2 PUT ─────────────────────────────────────────────────────────────
function loadEnvLocal() {
  const envPath = path.join(ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return {};
  const out = {};
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

function hmacSha256(key, data) {
  return crypto.createHmac("sha256", key).update(data).digest();
}
function sha256Hex(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}
function encodeRfc3986Segment(seg) {
  return encodeURIComponent(seg).replace(/[!'()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`);
}

async function uploadToR2(env, objectKey, buffer, contentType = "application/json") {
  const accountId = env.R2_ACCOUNT_ID || "52f28b986abdabac1c366cc76aca2d6f";
  const bucketName = env.R2_BUCKET_NAME || "ba-story-assets";
  const accessKeyId = env.R2_ACCESS_KEY_ID;
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY;
  if (!accessKeyId || !secretAccessKey) throw new Error("Missing R2 credentials in .env.local");

  const host = `${accountId}.r2.cloudflarestorage.com`;
  const cleanKey = objectKey.replace(/^\/+/, "");
  const encodedKey = cleanKey.split("/").map(encodeRfc3986Segment).join("/");
  const canonicalUri = `/${encodeRfc3986Segment(bucketName)}/${encodedKey}`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(buffer);
  const cacheControl = "public, max-age=86400";
  const headersObj = {
    "cache-control": cacheControl,
    "content-type": contentType,
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  const signedHeaders = Object.keys(headersObj).sort().join(";");
  const canonicalHeaders = Object.keys(headersObj).sort().map((k) => `${k}:${headersObj[k]}\n`).join("");
  const canonicalRequest = ["PUT", canonicalUri, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, credentialScope, sha256Hex(canonicalRequest)].join("\n");
  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, "auto");
  const kService = hmacSha256(kRegion, "s3");
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign).digest("hex");
  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(`https://${host}${canonicalUri}`, {
    method: "PUT",
    headers: {
      Host: host,
      "Content-Type": contentType,
      "Cache-Control": cacheControl,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      Authorization: authorization,
    },
    body: buffer,
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`R2 PUT ${objectKey} failed (${res.status}): ${txt.slice(0, 200)}`);
  }
}

// ── CRC32 & GLB Hierarchy ────────────────────────────────────────────────────
const CRC32_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32Utf8(str) {
  const bytes = Buffer.from(str, "utf8");
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function parseGlbJsonChunk(buf) {
  if (!buf || buf.length < 20) return null;
  const jsonLen = buf.readUInt32LE(12);
  if (20 + jsonLen > buf.length) return null;
  return JSON.parse(buf.slice(20, 20 + jsonLen).toString("utf8"));
}

async function fetchGlbJsonHeader(modelEntry) {
  if (modelEntry.source === "r2" || modelEntry.file.startsWith("sd-models/")) {
    const p = path.join(LOCAL_SD_GLBS_DIR, path.basename(modelEntry.file));
    if (fs.existsSync(p)) {
      const fd = fs.openSync(p, "r");
      const head = Buffer.alloc(20);
      fs.readSync(fd, head, 0, 20, 0);
      const jsonLen = head.readUInt32LE(12);
      const full = Buffer.alloc(20 + jsonLen);
      fs.readSync(fd, full, 0, 20 + jsonLen, 0);
      fs.closeSync(fd);
      return parseGlbJsonChunk(full);
    }
  }

  fs.mkdirSync(GLB_NODES_CACHE_DIR, { recursive: true });
  const cacheName = modelEntry.file.replace(/[^a-zA-Z0-9._-]/g, "_") + ".json";
  const cachePath = path.join(GLB_NODES_CACHE_DIR, cacheName);
  if (fs.existsSync(cachePath)) {
    return JSON.parse(fs.readFileSync(cachePath, "utf8"));
  }

  const url = `${SD_GITHUB_BASE}${encodeURIComponent(modelEntry.file)}`;
  // Try HTTP Range first so we only download JSON header (~30-150KB vs 5MB)
  let res = await fetch(url, { headers: { Range: "bytes=0-262143" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  let buf = Buffer.from(await res.arrayBuffer());
  const jsonLen = buf.readUInt32LE(12);
  if (20 + jsonLen > buf.length) {
    res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} full fetch for ${url}`);
    buf = Buffer.from(await res.arrayBuffer());
  }
  const json = parseGlbJsonChunk(buf);
  const compact = {
    scene: json.scene ?? 0,
    scenes: json.scenes,
    nodes: (json.nodes || []).map((n) => ({ name: n.name || "", children: n.children })),
    animations: (json.animations || []).map((a) => ({ name: a.name || "" })),
  };
  fs.writeFileSync(cachePath, JSON.stringify(compact));
  return compact;
}

function readLocalGlbJson(filePath) {
  const fd = fs.openSync(filePath, "r");
  const head = Buffer.alloc(20);
  fs.readSync(fd, head, 0, 20, 0);
  const jsonLen = head.readUInt32LE(12);
  const full = Buffer.alloc(20 + jsonLen);
  fs.readSync(fd, full, 0, 20 + jsonLen, 0);
  fs.closeSync(fd);
  return parseGlbJsonChunk(full);
}

function buildCrc32MapFromGlbJson(glbJson, extraStripNames = []) {
  const crcMap = new Map();
  const nodeSet = new Set();
  const nodes = glbJson?.nodes || [];
  const rootIndices = glbJson?.scenes?.[glbJson?.scene ?? 0]?.nodes || [0];

  const stripSet = new Set(extraStripNames.filter(Boolean).map((s) => s.toLowerCase()));

  // Track up to 4 consistent path normalization styles in parallel instead of Cartesian product
  // [rawSeg, bipSpacedSeg, allSpacedSeg, underscoredSeg]
  const toStyles = (seg) => {
    const sRaw = seg;
    const sBip = seg.startsWith("Bip001_")
      ? seg.replace(/^Bip001_([LR])_/, "Bip001 $1 ").replace(/^Bip001_/, "Bip001 ")
      : seg.replace(/^Bip001 ([LR]) /, "Bip001 $1 ");
    const sAllSpace = seg.replace(/_/g, " ");
    const sUnder = seg.replace(/ /g, "_");
    return [sRaw, sBip, sAllSpace, sUnder];
  };

  const isTopWrapper = (rawName) => {
    if (!rawName || /^AuxScene$/i.test(rawName) || /^RootNode$/i.test(rawName)) return true;
    const lower = rawName.toLowerCase();
    if (stripSet.has(lower)) return true;
    if (/^(?:[a-z0-9]+_original|[a-z0-9_]+|ch\d{4}(?:_\d+)?)(?:_mesh|_body|_prop|_weapon)?$/i.test(rawName) && !/bone|bip/i.test(rawName)) {
      return true;
    }
    if (/^cafe_[a-z0-9_]+$/i.test(rawName)) return true;
    if (/^my_[a-z0-9_]+(?:_mesh)?$/i.test(rawName)) return true;
    return false;
  };

  const recordNode = (nodeIdx, stylePrefixes, allowResetBelowWrapper, visited) => {
    if (visited.has(nodeIdx)) return;
    visited.add(nodeIdx);
    const n = nodes[nodeIdx];
    if (!n) return;
    const rawName = n.name || "";
    const sanitized = THREE.PropertyBinding.sanitizeNodeName(rawName);
    if (sanitized) nodeSet.add(sanitized);

    const hasPrefix = stylePrefixes[0] !== "";
    const isWrap = !hasPrefix && isTopWrapper(rawName);
    if (isWrap && allowResetBelowWrapper) {
      for (const ch of n.children || []) {
        recordNode(ch, ["", "", "", ""], true, visited);
      }
      return;
    }

    const segs = rawName ? toStyles(rawName) : ["", "", "", ""];
    const nextPrefixes = hasPrefix
      ? stylePrefixes.map((p, idx) => (segs[idx] ? `${p}/${segs[idx]}` : p))
      : segs;

    if (sanitized) {
      for (const fp of nextPrefixes) {
        if (!fp) continue;
        const h = crc32Utf8(fp);
        if (!crcMap.has(h)) crcMap.set(h, sanitized);
      }
      // Also hash single segment name in case clip binds top-level bone directly
      const sh = crc32Utf8(sanitized);
      if (!crcMap.has(sh)) crcMap.set(sh, sanitized);
    }

    for (const ch of n.children || []) {
      recordNode(ch, nextPrefixes, false, visited);
    }
  };

  for (const r of rootIndices) {
    recordNode(r, ["", "", "", ""], true, new Set());
  }
  for (const r of rootIndices) {
    recordNode(r, ["", "", "", ""], false, new Set());
  }

  return { crcMap, nodeSet };
}

// ── YAML .anim Parser ────────────────────────────────────────────────────────
function parseValueFields(raw) {
  const obj = {};
  for (const part of raw.split(",")) {
    const m = part.trim().match(/^([xyzw]):\s*([^\s,}]+)$/);
    if (m) obj[m[1]] = Number(m[2]);
  }
  return obj;
}

function parseCurveSection(sectionText) {
  const curves = [];
  const curveBlocks = sectionText.split(/\n  - curve:/);
  for (let i = 1; i < curveBlocks.length; i++) {
    const block = curveBlocks[i];
    const pathMatch = block.match(/\n\s*path:\s*(.+)/);
    if (!pathMatch) continue;
    const bonePath = pathMatch[1].trim();
    if (!bonePath) continue;

    const times = [];
    const values = [];
    const keyBlocks = block.split(/\n\s*- serializedVersion:\s*3/);
    for (let k = 1; k < keyBlocks.length; k++) {
      const kb = keyBlocks[k];
      const tm = kb.match(/\n\s*time:\s*([^\r\n]+)/);
      const vm = kb.match(/\n\s*value:\s*\{([^}]+)\}/);
      if (!tm || !vm) continue;
      const t = Number(tm[1]);
      if (!Number.isFinite(t)) continue;
      times.push(t);
      values.push(parseValueFields(vm[1]));
    }
    if (times.length > 0) curves.push({ path: bonePath, times, values });
  }
  return curves;
}

const NON_RENDERER_NODE_RE = /^(bone_root|Bip001|Bone\d|HaloRoot|EX_Root|Point\d)/i;

function getStudentChildRendererLists(glbJson) {
  const nodes = glbJson?.nodes || [];
  const roots = glbJson?.scenes?.[glbJson?.scene ?? 0]?.nodes || [0];
  let meshRoot = null;
  for (const r of roots) {
    const rn = nodes[r];
    if (!rn) continue;
    const chNames = (rn.children || []).map((c) => nodes[c]?.name || "");
    if (chNames.some((cn) => /bone_root|bip001/i.test(cn))) {
      meshRoot = rn;
      break;
    }
  }
  if (!meshRoot) {
    for (const r of roots) {
      for (const c of nodes[r]?.children || []) {
        const cn = nodes[c];
        if (!cn) continue;
        const chNames = (cn.children || []).map((cc) => nodes[cc]?.name || "");
        if (chNames.some((x) => /bone_root|bip001/i.test(x))) {
          meshRoot = cn;
          break;
        }
      }
      if (meshRoot) break;
    }
  }
  if (!meshRoot && roots.length > 0) {
    meshRoot = nodes[roots[0]] || null;
  }
  const directChildren = (meshRoot?.children || []).map((idx) =>
    THREE.PropertyBinding.sanitizeNodeName(nodes[idx]?.name || "")
  );
  const meshOnlyDirectChildren = directChildren.filter((nm) => nm && !NON_RENDERER_NODE_RE.test(nm));
  return { directChildren, meshOnlyDirectChildren };
}

function parseBoolTracksFromFloatCurves(floatText, resolveTargetNode) {
  const results = [];
  const curveBlocks = floatText.split(/\n  - curve:/);
  for (let i = 1; i < curveBlocks.length; i++) {
    const block = curveBlocks[i];
    const attrMatch = block.match(/\n\s*attribute:\s*([^\r\n]+)/);
    if (!attrMatch || attrMatch[1].trim() !== "m_IsActive") continue;
    const pathMatch = block.match(/\n\s*path:\s*(.+)/);
    if (!pathMatch) continue;
    const rawPath = pathMatch[1].trim();
    const nodeName = resolveTargetNode(rawPath);
    if (!nodeName) continue;

    const times = [];
    const values = [];
    const keyBlocks = block.split(/\n\s*- serializedVersion:\s*3/);
    for (let k = 1; k < keyBlocks.length; k++) {
      const kb = keyBlocks[k];
      const tm = kb.match(/\n\s*time:\s*([^\r\n]+)/);
      const vm = kb.match(/\n\s*value:\s*([^\r\n]+)/);
      if (!tm || !vm) continue;
      const t = Number(tm[1]);
      const v = Number(vm[1]);
      if (!Number.isFinite(t) || !Number.isFinite(v)) continue;
      const boolVal = v >= 0.5;
      if (times.length > 0 && values[values.length - 1] === boolVal) continue;
      times.push(t);
      values.push(boolVal);
    }
    if (times.length > 0) {
      results.push({ nodeName, times, values });
    }
  }
  return results;
}

function parseChildRendererBoolTracks(eventsText, glbJson, nodeSet) {
  if (!glbJson || !eventsText) return { tracks: [], skipped: 0 };
  const events = [];
  const blocks = eventsText.split(/\n  - time:\s*/);
  for (let i = 1; i < blocks.length; i++) {
    const eb = blocks[i];
    const fnMatch = eb.match(/\n\s*functionName:\s*(\S+)/);
    if (!fnMatch) continue;
    const fn = fnMatch[1];
    if (fn !== "AniEvt_EnableChildRenderer" && fn !== "AniEvt_DisableChildRenderer") continue;
    const tVal = Number(eb.split("\n")[0].trim());
    const idxMatch = eb.match(/\n\s*intParameter:\s*(-?\d+)/);
    const childIdx = idxMatch ? Number(idxMatch[1]) : -1;
    if (!Number.isFinite(tVal) || childIdx < 0) continue;
    events.push({ time: tVal, enable: fn === "AniEvt_EnableChildRenderer", idx: childIdx });
  }
  if (events.length === 0) return { tracks: [], skipped: 0 };

  const { directChildren, meshOnlyDirectChildren } = getStudentChildRendererLists(glbJson);
  const hasEnableAltBody = (list) =>
    events.some((e) => {
      const nm = list[e.idx] || "";
      return e.enable && /_Body0?[12]|_Body_02/i.test(nm);
    });
  const isSafeTarget = (nm, enable, list) => {
    if (!nm || !nodeSet.has(nm)) return false;
    if (NON_RENDERER_NODE_RE.test(nm)) return false;
    if (!enable && /_Body$/i.test(nm) && !hasEnableAltBody(list)) return false;
    return true;
  };
  const isCandidateListClean = (list) =>
    list.length > 0 && events.every((e) => e.idx >= 0 && e.idx < list.length && isSafeTarget(list[e.idx], e.enable, list));

  const chosenList = isCandidateListClean(directChildren)
    ? directChildren
    : isCandidateListClean(meshOnlyDirectChildren)
      ? meshOnlyDirectChildren
      : directChildren;

  const grouped = new Map();
  let skipped = 0;
  for (const ev of events) {
    const nm = chosenList[ev.idx] || "";
    if (!isSafeTarget(nm, ev.enable, chosenList)) {
      skipped++;
      continue;
    }
    if (!grouped.has(nm)) grouped.set(nm, []);
    grouped.get(nm).push({ time: ev.time, enable: ev.enable });
  }

  const tracks = [];
  for (const [nodeName, list] of grouped.entries()) {
    list.sort((a, b) => a.time - b.time);
    const dedupTimes = [];
    const dedupVals = [];
    for (const item of list) {
      if (dedupTimes.length > 0 && Math.abs(dedupTimes[dedupTimes.length - 1] - item.time) < 1e-5) {
        dedupVals[dedupVals.length - 1] = item.enable;
        continue;
      }
      if (dedupVals.length > 0 && dedupVals[dedupVals.length - 1] === item.enable) {
        continue;
      }
      dedupTimes.push(item.time);
      dedupVals.push(item.enable);
    }
    if (dedupTimes.length > 0) {
      tracks.push({ nodeName, times: dedupTimes, values: dedupVals });
    }
  }
  return { tracks, skipped };
}

function parseUnityAnimFile(filePath, nodeSet, crcMap, clipNameOverride = null, glbJson = null) {
  const text = fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
  const nameMatch = text.match(/^\s*m_Name:\s*(.+)$/m);
  const rawName = clipNameOverride || (nameMatch ? nameMatch[1].trim() : path.basename(filePath, ".anim"));

  const idxRot = text.indexOf("m_RotationCurves:");
  const idxCompressed = text.indexOf("m_CompressedRotationCurves:");
  const idxPos = text.indexOf("m_PositionCurves:");
  const idxScale = text.indexOf("m_ScaleCurves:");
  const idxFloat = text.indexOf("m_FloatCurves:");
  const idxPPtr = text.indexOf("m_PPtrCurves:");
  const idxEvents = text.indexOf("m_Events:");
  if (idxRot < 0 || idxPos < 0 || idxScale < 0) return null;

  const rotEnd = idxCompressed > idxRot && idxCompressed < idxPos ? idxCompressed : idxPos;
  const rotText = text.slice(idxRot, rotEnd);
  const posText = text.slice(idxPos, idxScale);
  const scaleText = text.slice(idxScale, idxFloat > idxScale ? idxFloat : text.length);
  const floatEnd = idxPPtr > idxFloat ? idxPPtr : idxEvents > idxFloat ? idxEvents : text.length;
  const floatText = idxFloat >= 0 ? text.slice(idxFloat, floatEnd) : "";
  const eventsText = idxEvents >= 0 ? text.slice(idxEvents) : "";

  const hasCompressed =
    idxCompressed >= 0 &&
    idxPos > idxCompressed &&
    /m_Path:/.test(text.slice(idxCompressed, idxPos));

  const tracks = [];
  let maxTime = 0;
  let matched = 0;
  let total = 0;

  const resolveTargetNode = (unityPath) => {
    total++;
    const hashMatch = unityPath.match(/^path_(\d+)$/i);
    if (hashMatch) {
      const resolved = crcMap.get(Number(hashMatch[1]));
      if (resolved && nodeSet.has(resolved)) {
        matched++;
        return resolved;
      }
      return null;
    }
    const lastSeg = unityPath.split("/").pop() || "";
    const sanitized = THREE.PropertyBinding.sanitizeNodeName(lastSeg);
    if (nodeSet.has(sanitized)) {
      matched++;
      return sanitized;
    }
    return null;
  };

  for (const curve of parseCurveSection(rotText)) {
    const nodeName = resolveTargetNode(curve.path);
    if (!nodeName) continue;
    const flatVals = [];
    for (const v of curve.values) {
      const q = new THREE.Quaternion(v.x || 0, -(v.y || 0), -(v.z || 0), v.w ?? 1).normalize();
      flatVals.push(q.x, q.y, q.z, q.w);
    }
    maxTime = Math.max(maxTime, curve.times[curve.times.length - 1] || 0);
    const track = new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, curve.times, flatVals);
    track.optimize();
    tracks.push(track);
  }

  for (const curve of parseCurveSection(posText)) {
    const nodeName = resolveTargetNode(curve.path);
    if (!nodeName) continue;
    const flatVals = [];
    for (const v of curve.values) flatVals.push(-(v.x || 0), v.y || 0, v.z || 0);
    maxTime = Math.max(maxTime, curve.times[curve.times.length - 1] || 0);
    const track = new THREE.VectorKeyframeTrack(`${nodeName}.position`, curve.times, flatVals);
    track.optimize();
    tracks.push(track);
  }

  for (const curve of parseCurveSection(scaleText)) {
    const nodeName = resolveTargetNode(curve.path);
    if (!nodeName) continue;
    const flatVals = [];
    let isIdentity = true;
    for (const v of curve.values) {
      const sx = v.x ?? 1;
      const sy = v.y ?? 1;
      const sz = v.z ?? 1;
      if (Math.abs(sx - 1) > 0.001 || Math.abs(sy - 1) > 0.001 || Math.abs(sz - 1) > 0.001) {
        isIdentity = false;
      }
      flatVals.push(sx, sy, sz);
    }
    if (isIdentity) continue;
    maxTime = Math.max(maxTime, curve.times[curve.times.length - 1] || 0);
    const track = new THREE.VectorKeyframeTrack(`${nodeName}.scale`, curve.times, flatVals);
    track.optimize();
    tracks.push(track);
  }

  let mIsActiveCount = 0;
  let childRendererCount = 0;
  let childRendererSkipped = 0;
  const visibleNodeSeen = new Set();

  if (floatText) {
    for (const bt of parseBoolTracksFromFloatCurves(floatText, resolveTargetNode)) {
      visibleNodeSeen.add(bt.nodeName);
      maxTime = Math.max(maxTime, bt.times[bt.times.length - 1] || 0);
      tracks.push(new THREE.BooleanKeyframeTrack(`${bt.nodeName}.visible`, bt.times, bt.values));
      mIsActiveCount++;
    }
  }

  if (eventsText && glbJson) {
    const cr = parseChildRendererBoolTracks(eventsText, glbJson, nodeSet);
    childRendererSkipped += cr.skipped;
    for (const bt of cr.tracks) {
      if (visibleNodeSeen.has(bt.nodeName)) continue;
      visibleNodeSeen.add(bt.nodeName);
      maxTime = Math.max(maxTime, bt.times[bt.times.length - 1] || 0);
      tracks.push(new THREE.BooleanKeyframeTrack(`${bt.nodeName}.visible`, bt.times, bt.values));
      childRendererCount++;
    }
  }

  if (tracks.length === 0) {
    return { clip: null, matched, total, hasCompressed, mIsActiveCount, childRendererCount, childRendererSkipped };
  }
  const clip = new THREE.AnimationClip(rawName, maxTime > 0 ? maxTime : -1, tracks);
  return { clip, matched, total, hasCompressed, mIsActiveCount, childRendererCount, childRendererSkipped };
}

function roundNum(v) {
  return Math.round(v * 10000) / 10000;
}

function serializeClip(clip) {
  return {
    name: clip.name,
    duration: roundNum(clip.duration),
    tracks: clip.tracks.map((t) => ({
      name: t.name,
      type: t.ValueTypeName,
      times: Array.from(t.times, roundNum),
      values:
        t.ValueTypeName === "bool"
          ? Array.from(t.values, (v) => (v ? 1 : 0))
          : Array.from(t.values, roundNum),
    })),
  };
}

// ── Batch Extract Bundles ────────────────────────────────────────────────────
async function extractBundles(bundlePaths, outRootDir, label, concurrency = 10) {
  fs.mkdirSync(outRootDir, { recursive: true });
  const stageRoot = path.join(ROOT, "tools_work", `_tmp_stage_${label}`);
  let idx = 0;
  let doneCount = 0;
  let skippedCount = 0;

  async function worker() {
    while (idx < bundlePaths.length) {
      const myIdx = idx++;
      const bPath = bundlePaths[myIdx];
      const base = path.basename(bPath, ".bundle").replace(/_assets_all_\d+$/, "");
      const outDir = path.join(outRootDir, base);
      const doneMarker = path.join(outDir, ".done");
      if (fs.existsSync(doneMarker)) {
        skippedCount++;
        continue;
      }
      const stg = path.join(stageRoot, `${myIdx}`);
      fs.rmSync(stg, { recursive: true, force: true });
      fs.rmSync(outDir, { recursive: true, force: true });
      fs.mkdirSync(stg, { recursive: true });
      fs.mkdirSync(outDir, { recursive: true });
      fs.copyFileSync(bPath, path.join(stg, path.basename(bPath)));
      try {
        await execFileAsync(AS_BATCH_EXPORT, [stg, outDir, "--generic"], { timeout: 60000 });
      } catch {
        // AsBatchExport exits non-zero on animation-only bundles after writing AnimationClip/*.anim
      }
      fs.rmSync(stg, { recursive: true, force: true });
      fs.writeFileSync(doneMarker, "ok");
      doneCount++;
      if ((doneCount + skippedCount) % 40 === 0) {
        console.log(`[Extract ${label}] ${doneCount + skippedCount}/${bundlePaths.length} (new=${doneCount})`);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, bundlePaths.length)) }, () => worker()));
  fs.rmSync(stageRoot, { recursive: true, force: true });
  console.log(`[Extract ${label}] complete: total=${bundlePaths.length}, extracted=${doneCount}, cached=${skippedCount}`);
}

// ── Furniture <-> Clip Keyword Matching ──────────────────────────────────────
function normalizeKeyTokens(str) {
  return str
    .toLowerCase()
    .replace(/^my_/, "")
    .replace(/^event\d+_/, "")
    .replace(/_/g, " ")
    .trim();
}

const CUSTOM_FURN_SYNONYMS = {
  // Some furniture icons differ slightly from character animation clip suffixes
  my_gamecenter_01_p_hockey: ["hockey", "hockey1", "hockey2", "p_hockey"],
  my_gamecenter_01_p_speedrace: ["speedrace", "p_speedrace"],
  my_cafe_01_b_chair_01: ["chair_01", "b_chair_01", "chair01"],
  my_cafe_01_b_chair_02: ["chair_02", "b_chair_02", "chair02"],
  my_cafe_01_b_table_01: ["table_01", "b_table_01", "table01"],
  my_cafe_01_b_wall_04: ["wall_04", "b_wall_04", "window"],
  my_cafe_01_b_flowerpot: ["flowerpot", "pot"],
  my_gehennaparty_01_sofaset_01: ["sofatableset", "sofaset", "sofa"],
  my_gehennaparty_01_piano_01: ["piano", "piano_01"],
  my_millenniumlounge_01_desk_02: ["desk_02", "lounge_desk", "millenniumlounge"],
  my_autumnsports_01_stand: ["stand", "autumnsports"],
  my_hotsprings_01_woodenbathtub: ["woodenbathtub", "bathtub", "bath"],
  my_seahouse_01_table_02: ["seahouse_01_table_02", "table_02"],
  my_seahouse_01_table_04: ["seahouse_01_table_04", "table_04"],
  my_seahouse_01_table_05: ["seahouse_01_table_05", "table_05", "shavedice"],
  my_newyearpath_01_table_02: ["newyearpath_table_02", "newyearpath_01_table_02", "table_02", "osechi"],
  my_event073_idolstage: ["idolstage", "stage"],
  my_event096_metalstage: ["metalstage"],
  my_event097_racinggame: ["racinggame"],
  my_event15_teapartytable: ["teapartytable"],
  my_event094_sandbath: ["sandbath"],
  my_event095_divingpool: ["divingpool"],
};

function isGenericNonFurnitureClip(clipName) {
  // Strip dev prefix before checking (e.g. CH0069_Cafe_Idle -> Cafe_Idle)
  const noPrefix = clipName.replace(/^(?:[a-z]+_original|ch\d{4}(?:_\d+)?|np\d{4}|[a-z]+_[a-z]+)_/i, "");
  return /^(?:Cafe_)?(?:Idle|Walk|Reaction)(?:_\d+)?$/i.test(noPrefix) ||
    /^(?:Formation|Victory|Tactical|Exs|Normal|Reload|Move|Appear|Lobby|Title)/i.test(noPrefix);
}

function getClipSearchTokensForFurniture(furn) {
  const icon = (furn.icon || "").toLowerCase();
  const modelKey = (furn.model3d?.key || "").toLowerCase();
  const tokens = new Set();
  if (icon) {
    tokens.add(icon);
    const no01 = icon.replace(/_\d{2}_/, "_");
    if (no01 !== icon) tokens.add(no01);
    const noPrefix = icon.replace(/^my_[a-z0-9]+_\d+_/, "").replace(/^my_event\d+_/, "").replace(/^my_/, "");
    if (noPrefix.length >= 3) tokens.add(noPrefix);
    for (const syn of CUSTOM_FURN_SYNONYMS[icon] || []) tokens.add(syn.toLowerCase());
  }
  if (modelKey) {
    const kTail = modelKey.replace(/^(?:misc_|gamecenter_|chocolate_|halloween_|hotsprings_|military_|gehennaparty_|gamedevdept_|millenniumlounge_|highlander_)/, "");
    if (kTail.length >= 3) tokens.add(kTail);
  }
  return Array.from(tokens).filter((t) => t.length >= 3);
}

function scoreClipForFurniture(clipName, furn) {
  const lower = clipName.toLowerCase();
  const icon = (furn.icon || "").toLowerCase();
  if (icon && lower.includes(icon)) return 100;
  const tokens = getClipSearchTokensForFurniture(furn);
  let best = 0;
  for (const t of tokens) {
    if (lower.includes(t)) {
      best = Math.max(best, t.length + (lower.endsWith(t) || lower.includes(`_${t}`) ? 20 : 5));
    }
  }
  return best;
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  fs.rmSync(path.join(ROOT, "tools_work", "tmp_probe_stage"), { recursive: true, force: true });
  fs.rmSync(path.join(ROOT, "tools_work", "tmp_probe_out"), { recursive: true, force: true });

  const env = loadEnvLocal();
  const furnCatalog = JSON.parse(fs.readFileSync(FURN_CATALOG_PATH, "utf8"));
  const sdModelCatalog = JSON.parse(fs.readFileSync(SD_MODEL_CATALOG_PATH, "utf8"));

  let studentsRaw;
  if (fs.existsSync(STUDENTS_CACHE_PATH)) {
    studentsRaw = JSON.parse(fs.readFileSync(STUDENTS_CACHE_PATH, "utf8"));
  } else {
    console.log("Fetching SchaleDB students.min.json...");
    const res = await fetch("https://schaledb.com/data/jp/students.min.json");
    studentsRaw = await res.json();
    fs.writeFileSync(STUDENTS_CACHE_PATH, JSON.stringify(studentsRaw));
  }
  const stuById = new Map(Object.values(studentsRaw).map((s) => [s.Id, s]));

  // Interactive 3D furniture items
  const interactiveFurns = furnCatalog.furniture.filter((f) => f.interactions?.length && f.model3d?.file);
  console.log(`Interactive 3D furniture items: ${interactiveFurns.length}`);

  // 1. Extract bundles
  const charBundleFiles = fs.existsSync(CHAR_BUNDLES_DIR)
    ? fs.readdirSync(CHAR_BUNDLES_DIR)
        .filter((f) => f.endsWith(".bundle") && !f.includes("-meshes-"))
        .map((f) => path.join(CHAR_BUNDLES_DIR, f))
    : [];
  const furnBundleFiles = fs.existsSync(DEP_BUNDLES_DIR)
    ? fs.readdirSync(DEP_BUNDLES_DIR)
        .filter((f) => /^assets-_mx-cafe-.*-animationclips-.*\.bundle$/i.test(f))
        .map((f) => path.join(DEP_BUNDLES_DIR, f))
    : [];

  if (!SKIP_EXTRACT) {
    await extractBundles(charBundleFiles, CHAR_ANIMS_DIR, "char", 10);
    await extractBundles(furnBundleFiles, FURN_ANIMS_DIR, "furn", 10);
  }

  // Index extracted char anim dirs by key
  const charAnimDirs = fs.readdirSync(CHAR_ANIMS_DIR);
  const charClipsByDirKey = new Map();
  for (const d of charAnimDirs) {
    const clipDir = path.join(CHAR_ANIMS_DIR, d, "AnimationClip");
    const m = d.match(/^cafe-characteranimation-(.+?)-(?:animation-)?_mxload-animationclips-/i);
    const key = m ? m[1].toLowerCase() : d.toLowerCase();
    const files = fs.existsSync(clipDir)
      ? fs.readdirSync(clipDir).filter((f) => f.endsWith(".anim")).map((f) => path.join(clipDir, f))
      : [];
    if (files.length > 0) {
      charClipsByDirKey.set(key, files);
    }
  }

  // Index extracted furniture anim files globally (all furniture clip names are unique like my_event15_teapartytable_01.anim)
  const allFurnAnimFiles = [];
  for (const d of fs.readdirSync(FURN_ANIMS_DIR)) {
    const clipDir = path.join(FURN_ANIMS_DIR, d, "AnimationClip");
    if (!fs.existsSync(clipDir)) continue;
    for (const f of fs.readdirSync(clipDir)) {
      if (f.endsWith(".anim")) {
        allFurnAnimFiles.push({ bundleKey: d, fileName: f, clipName: f.replace(/\.anim$/i, ""), fullPath: path.join(clipDir, f) });
      }
    }
  }
  console.log(`Indexed char dirs=${charClipsByDirKey.size}, furn anim files=${allFurnAnimFiles.length}`);

  // 2. Collect unique participating student IDs and cache/load their GLB node headers
  const uniqueStudentIds = Array.from(
    new Set(interactiveFurns.flatMap((f) => f.interactions.map((i) => i.id)))
  );
  console.log(`Fetching/caching GLB skeletons for ${uniqueStudentIds.length} students...`);

  const studentGlbJsonById = new Map();
  {
    let sIdx = 0;
    async function glbWorker() {
      while (sIdx < uniqueStudentIds.length) {
        const sid = uniqueStudentIds[sIdx++];
        const me = sdModelCatalog[String(sid)];
        if (!me) continue;
        try {
          const j = await fetchGlbJsonHeader(me);
          studentGlbJsonById.set(sid, j);
        } catch (err) {
          console.warn(`[WARN] GLB fetch failed for ${sid} (${me.file}): ${err.message}`);
        }
      }
    }
    await Promise.all(Array.from({ length: 16 }, () => glbWorker()));
  }
  console.log(`Loaded GLB skeletons: ${studentGlbJsonById.size}/${uniqueStudentIds.length}`);

  // Count how many 3D furniture items each student interacts with
  const furnsPerStudent = new Map();
  for (const f of interactiveFurns) {
    for (const i of f.interactions) {
      const arr = furnsPerStudent.get(i.id) || [];
      arr.push(f);
      furnsPerStudent.set(i.id, arr);
    }
  }

  // Helper: locate a student's extracted .anim files + embedded GLB animation names
  const ALIAS_MAP = {
    reijo: "reizyo_original",
    shiroko_cycling: "shiroko_ridingsuit",
    junko: "zunko_original",
  };
  function findCharAnimFiles(sid) {
    const s = stuById.get(sid);
    const dev = (s?.DevName || "").toLowerCase();
    const pname = (s?.PathName || "").toLowerCase();
    const glbJson = studentGlbJsonById.get(sid);
    const rootNames = (glbJson?.nodes || []).slice(0, 6).map((n) => (n.name || "").toLowerCase().replace(/_(?:mesh|body|prop|weapon)$/i, ""));

    const candidates = [
      dev,
      dev.replace(/_\d+$/, ""),
      ALIAS_MAP[pname],
      pname,
      `${pname}_original`,
      `${dev}_original`,
      ...rootNames,
    ].filter(Boolean);

    for (const c of candidates) {
      if (charClipsByDirKey.has(c)) {
        return { dirKey: c, files: charClipsByDirKey.get(c) };
      }
    }
    return { dirKey: null, files: [] };
  }

  // 3. Process each interactive 3D furniture item -> build pack JSON
  fs.mkdirSync(PACKS_OUT_DIR, { recursive: true });
  const byFurnitureId = {};
  const byStudentId = {};
  const packsToUpload = [];

  let compressedWarnCount = 0;
  let totalMIsActiveTracks = 0;
  let totalChildRendererTracks = 0;
  let totalChildRendererSkipped = 0;
  let zeroStudentClipFurns = [];
  const multiStudentReport = [];

  for (const furn of interactiveFurns) {
    const furnGlbFile = path.basename(furn.model3d.file);
    const furnGlbPath = path.join(FURN_GLBS_DIR, furnGlbFile);
    if (!fs.existsSync(furnGlbPath)) {
      console.warn(`[SKIP] Missing local furn GLB: ${furnGlbPath}`);
      continue;
    }

    const furnGlbJson = readLocalGlbJson(furnGlbPath);
    const { crcMap: furnCrcMap, nodeSet: furnNodeSet } = buildCrc32MapFromGlbJson(furnGlbJson, [
      furn.icon,
      `${furn.icon}_Mesh`,
      furn.model3d.key,
    ]);

    // Match furniture .anim files strictly by icon / theme+item first so e.g. newyearpath_table_02 doesn't pull halloween tables
    const furnIconLower = (furn.icon || "").toLowerCase();
    const iconVariants = Array.from(
      new Set([furnIconLower, furnIconLower.replace(/_\d{2}_/, "_"), (furn.model3d?.key || "").toLowerCase()].filter(Boolean))
    );
    let furnMatchedAnims = allFurnAnimFiles.filter((a) => {
      const cn = a.clipName.toLowerCase();
      return iconVariants.some((iv) => cn === iv || cn.startsWith(`${iv}_`) || cn.includes(iv));
    });
    if (furnMatchedAnims.length === 0 && furnIconLower) {
      const m = furnIconLower.match(/^my_([a-z0-9]+)_\d+_(.+)$/);
      if (m) {
        const [, theme, item] = m;
        furnMatchedAnims = allFurnAnimFiles.filter((a) => {
          const cn = a.clipName.toLowerCase();
          return cn.includes(theme) && cn.includes(item);
        });
      }
    }

    const furnitureClips = [];
    const seenFurnClipNames = new Set();
    for (const fa of furnMatchedAnims) {
      if (seenFurnClipNames.has(fa.clipName)) continue;
      const parsed = parseUnityAnimFile(fa.fullPath, furnNodeSet, furnCrcMap, fa.clipName, furnGlbJson);
      if (parsed?.hasCompressed) compressedWarnCount++;
      totalMIsActiveTracks += parsed?.mIsActiveCount || 0;
      if (parsed?.clip && parsed.clip.tracks.length > 0) {
        seenFurnClipNames.add(fa.clipName);
        furnitureClips.push(serializeClip(parsed.clip));
      }
    }

    // Deduplicate same student ID if appears twice (e.g. Hoshino Battle tactical form pair shares one SD model)
    const participantMap = new Map();
    for (const inter of furn.interactions) {
      const existing = participantMap.get(inter.id);
      if (!existing) {
        participantMap.set(inter.id, {
          studentId: inter.id,
          name: inter.name,
          reqCodes: [...(inter.reqCodes || [0])],
        });
      } else {
        for (const rc of inter.reqCodes || []) {
          if (!existing.reqCodes.includes(rc)) existing.reqCodes.push(rc);
        }
      }
    }

    const participantsMeta = [];
    const studentClipsByStudentId = {};

    for (const p of participantMap.values()) {
      const sid = p.studentId;
      const me = sdModelCatalog[String(sid)];
      const stuInfo = stuById.get(sid);
      const glbJson = studentGlbJsonById.get(sid);
      if (!me || !glbJson) continue;

      const devName = stuInfo?.DevName || "";
      const { crcMap: stuCrcMap, nodeSet: stuNodeSet } = buildCrc32MapFromGlbJson(glbJson, [
        devName,
        `${devName}_Mesh`,
        `${devName}_Body`,
        `Cafe_${devName}`,
      ]);

      const embeddedClipNames = (glbJson.animations || [])
        .map((a) => a.name)
        .filter((n) => !isGenericNonFurnitureClip(n) && scoreClipForFurniture(n, furn) > 0)
        .sort((a, b) => {
          const sa = scoreClipForFurniture(a, furn);
          const sb = scoreClipForFurniture(b, furn);
          if (sa !== sb) return sb - sa;
          const ia = /_idle$/i.test(a) ? 1 : 0;
          const ib = /_idle$/i.test(b) ? 1 : 0;
          return ia - ib || a.localeCompare(b);
        });

      const { files: animFiles } = findCharAnimFiles(sid);
      const stuFurnCount = (furnsPerStudent.get(sid) || []).length;

      // Score and select .anim files belonging to this furniture
      const scored = [];
      for (const af of animFiles) {
        const clipName = path.basename(af, ".anim");
        if (isGenericNonFurnitureClip(clipName)) continue;
        const sc = scoreClipForFurniture(clipName, furn);
        scored.push({ af, clipName, score: sc });
      }

      let selectedFiles = scored
        .filter((x) => x.score > 0)
        .sort((a, b) => {
          if (a.score !== b.score) return b.score - a.score;
          const ia = /_idle$/i.test(a.clipName) ? 1 : 0;
          const ib = /_idle$/i.test(b.clipName) ? 1 : 0;
          return ia - ib || a.clipName.localeCompare(b.clipName);
        });
      if (selectedFiles.length === 0 && stuFurnCount === 1) {
        // Student only interacts with this single 3D furniture -> include all non-generic cafe clips
        selectedFiles = scored;
      }

      // Parse selected clips against student's GLB node map
      const stripDevCh = (name) => name.replace(/^ch\d{4}(?:_\d+)?_/i, "").toLowerCase();
      const parsedStudentClips = [];
      const seenStuClipNames = new Set();
      for (const item of selectedFiles) {
        const parsed = parseUnityAnimFile(item.af, stuNodeSet, stuCrcMap, item.clipName, glbJson);
        if (parsed?.hasCompressed) compressedWarnCount++;
        totalMIsActiveTracks += parsed?.mIsActiveCount || 0;
        totalChildRendererTracks += parsed?.childRendererCount || 0;
        totalChildRendererSkipped += parsed?.childRendererSkipped || 0;
        if (parsed?.clip && parsed.clip.tracks.length > 0 && !seenStuClipNames.has(parsed.clip.name)) {
          seenStuClipNames.add(parsed.clip.name);
          parsedStudentClips.push(serializeClip(parsed.clip));
        }
      }

      // Only store clips in R2 pack if not already embedded in local GLB (normalize CH0xxx_ prefix away when matching),
      // EXCEPT preserve lightweight `.visible`-only overlay clips so embedded R2 clips still receive visibility tracks.
      const isLocalR2Glb = me.source === "r2" || me.file.startsWith("sd-models/");
      const extraBundledClips = isLocalR2Glb
        ? parsedStudentClips.flatMap((c) => {
            const isEmbedded = embeddedClipNames.some((en) => stripDevCh(en) === stripDevCh(c.name));
            if (!isEmbedded) return [c];
            const boolTracks = c.tracks.filter((t) => t.type === "bool");
            if (boolTracks.length === 0) return [];
            return [{ name: c.name, duration: c.duration, tracks: boolTracks }];
          })
        : parsedStudentClips;

      const allAvailableClipNames = Array.from(
        new Set([...embeddedClipNames, ...extraBundledClips.map((c) => c.name)])
      );

      if (extraBundledClips.length > 0) {
        studentClipsByStudentId[String(sid)] = extraBundledClips;
      }

      // Deduplicate identical switch forms (e.g. Hoshino Battle 10098 & 10099 share one GLB & one clip)
      const dupForm = participantsMeta.find(
        (prev) =>
          prev.name === p.name &&
          prev.modelFile === me.file &&
          (prev.clipNames[0] || "") === (allAvailableClipNames[0] || "")
      );
      if (dupForm) continue;

      participantsMeta.push({
        studentId: sid,
        name: p.name,
        modelFile: me.file,
        modelSource: me.source || "github",
        reqCodes: p.reqCodes,
        clipNames: allAvailableClipNames,
        embeddedClipNames,
        defaultGroupClip: null,
        defaultSoloClip: null,
      });
    }

    if (participantsMeta.length === 0) continue;

    // Determine group vs solo clip pairing across participants
    const isMultiStudent = participantsMeta.length > 1;
    const requiresFullGroup =
      isMultiStudent &&
      participantsMeta.some((p) => p.reqCodes.some((c) => c > 0)) &&
      !participantsMeta.every((p) => p.reqCodes.includes(0));

    // Check if participants share a common numeric suffix (like _03 in Racing Game, _01 in Sandbath / Diving Pool)
    let sharedSuffix = null;
    if (isMultiStudent) {
      const suffixSets = participantsMeta.map((p) => {
        const s = new Set();
        for (const cn of p.clipNames) {
          const m = cn.match(/(_\d{2})$/);
          if (m) s.add(m[1]);
        }
        return s;
      });
      const commonSuffixes = Array.from(suffixSets[0] || []).filter((suf) =>
        suffixSets.every((st) => st.has(suf))
      );
      if (commonSuffixes.length > 0) {
        // Prefer highest suffix (e.g. _03 over _01 when individual solo clips use _01/_02)
        commonSuffixes.sort();
        sharedSuffix = commonSuffixes[commonSuffixes.length - 1];
      }
    }

    for (let pi = 0; pi < participantsMeta.length; pi++) {
      const p = participantsMeta[pi];
      const names = p.clipNames;
      if (names.length === 0) continue;

      if (isMultiStudent && sharedSuffix && names.length > 1) {
        const grpClip = names.find((n) => n.endsWith(sharedSuffix));
        const soloClip = names.find((n) => !n.endsWith(sharedSuffix)) || names[0];
        p.defaultGroupClip = grpClip || names[0];
        p.defaultSoloClip = soloClip;
      } else {
        p.defaultGroupClip = names[0];
        p.defaultSoloClip = names[0];
      }
    }

    // Determine defaultGroupFurnitureClip and defaultSoloFurnitureClip
    const furnClipNames = furnitureClips.map((c) => c.name);
    let defaultGroupFurnitureClip = null;
    if (furnClipNames.length > 0) {
      if (sharedSuffix) {
        defaultGroupFurnitureClip =
          furnClipNames.find((n) => n.endsWith(sharedSuffix)) || null;
      }
      if (!defaultGroupFurnitureClip) {
        defaultGroupFurnitureClip =
          furnClipNames.find((n) => /_01$/i.test(n) && !/Idle/i.test(n)) ||
          furnClipNames.find((n) => !/Idle/i.test(n)) ||
          furnClipNames[0];
      }
    }

    if (participantsMeta.every((p) => p.clipNames.length === 0)) {
      zeroStudentClipFurns.push({ id: furn.id, name: furn.name, icon: furn.icon, students: participantsMeta.map((p) => p.name) });
    }

    const r2Key = `cafe-interactions/v2/${furn.id}.json`;
    const packPayload = {
      furnitureId: furn.id,
      furnitureName: furn.name,
      furnitureModelFile: furn.model3d.file,
      furnitureClips,
      studentClipsByStudentId,
    };
    const packPath = path.join(PACKS_OUT_DIR, `${furn.id}.json`);
    const packBuf = Buffer.from(JSON.stringify(packPayload));
    fs.writeFileSync(packPath, packBuf);
    packsToUpload.push({ r2Key, packBuf });

    byFurnitureId[String(furn.id)] = {
      id: furn.id,
      name: furn.name,
      icon: furn.icon || "",
      modelFile: furn.model3d.file,
      packKey: r2Key,
      isMultiStudent,
      requiresFullGroup,
      furnitureClipNames: furnClipNames,
      defaultGroupFurnitureClip,
      participants: participantsMeta,
    };

    for (const p of participantMap.values()) {
      const k = String(p.studentId);
      if (!byStudentId[k]) byStudentId[k] = [];
      if (!byStudentId[k].includes(furn.id)) byStudentId[k].push(furn.id);
    }

    if (isMultiStudent) {
      multiStudentReport.push({
        id: furn.id,
        name: furn.name,
        requiresFullGroup,
        sharedSuffix,
        furnClips: furnClipNames,
        participants: participantsMeta.map((p) => `${p.name}(grp=${p.defaultGroupClip},solo=${p.defaultSoloClip})`),
      });
    }
  }

  const catalogObj = {
    generatedAt: new Date().toISOString(),
    furnitureCount: Object.keys(byFurnitureId).length,
    studentCount: Object.keys(byStudentId).length,
    byFurnitureId,
    byStudentId,
  };
  fs.writeFileSync(CATALOG_OUT_PATH, JSON.stringify(catalogObj));

  console.log("=== BUILD SUMMARY ===");
  console.log(`Catalog written: ${CATALOG_OUT_PATH}`);
  console.log(`Furniture packs built: ${Object.keys(byFurnitureId).length}, students covered: ${Object.keys(byStudentId).length}`);
  console.log(`Compressed rotation curve warnings: ${compressedWarnCount}`);
  console.log(`Visibility tracks added: m_IsActive=${totalMIsActiveTracks}, ChildRenderer=${totalChildRendererTracks}, skippedUnsafeCR=${totalChildRendererSkipped}`);
  console.log(`Furniture with 0 student clips: ${zeroStudentClipFurns.length}`);
  if (zeroStudentClipFurns.length > 0) console.log(JSON.stringify(zeroStudentClipFurns, null, 2));
  console.log(`Multi-student furniture (${multiStudentReport.length}):`);
  for (const m of multiStudentReport) {
    console.log(`  - [${m.id}] ${m.name} (reqAll=${m.requiresFullGroup}, suf=${m.sharedSuffix}, fClips=${JSON.stringify(m.furnClips)}): ${m.participants.join(" | ")}`);
  }

  if (IS_DRY_RUN) {
    console.log("--dry-run specified: skipping R2 upload.");
    return;
  }

  console.log(`Uploading ${packsToUpload.length} cafe interaction packs to R2...`);
  let uIdx = 0;
  let uOk = 0;
  async function uploadWorker() {
    while (uIdx < packsToUpload.length) {
      const { r2Key, packBuf } = packsToUpload[uIdx++];
      await uploadToR2(env, r2Key, packBuf, "application/json");
      uOk++;
      if (uOk % 25 === 0 || uOk === packsToUpload.length) {
        console.log(`[R2 Upload] ${uOk}/${packsToUpload.length}`);
      }
    }
  }
  await Promise.all(Array.from({ length: 16 }, () => uploadWorker()));
  console.log("All cafe interaction packs uploaded to R2 cleanly!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

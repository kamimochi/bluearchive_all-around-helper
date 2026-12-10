import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execFileSync } from "child_process";

// Minimal DOM stubs for Three.js FBXLoader & GLTFExporter in Node.js
if (typeof globalThis.document === "undefined") {
  globalThis.document = {
    createElementNS: () => ({
      addEventListener() {},
      removeEventListener() {},
      set src(_v) {},
    }),
  };
}
if (typeof globalThis.FileReader === "undefined") {
  globalThis.FileReader = class NodeFileReader {
    readAsArrayBuffer(blob) {
      blob
        .arrayBuffer()
        .then((ab) => {
          this.result = ab;
          if (typeof this.onload === "function") {
            this.onload({ target: this });
          }
          if (typeof this.onloadend === "function") {
            this.onloadend({ target: this });
          }
        })
        .catch((err) => {
          this.error = err;
          if (typeof this.onerror === "function") {
            this.onerror({ target: this, error: err });
          }
        });
    }
  };
}

import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import sharp from "sharp";

const BAASTUN_ROOT = "C:\\Users\\mochi\\Downloads\\baastun\\baad-windows-x86_64";
const DOWNLOADS_DIR = path.join(BAASTUN_ROOT, "Downloads");
const BUNDLES_DIR = path.join(BAASTUN_ROOT, "AssetBundles");
const DEP_BUNDLES_DIR = path.join(BAASTUN_ROOT, "DownloadsDep", "AssetBundles");
const COMMON_MOUTH_BUNDLE = path.join(
  BAASTUN_ROOT,
  "DownloadsCommon2",
  "AssetBundles",
  "prologdepengroup-assets-_mx-characters-_mxcommon-_mxprolog-2025-07-02_assets_all_3719299998.bundle"
);
const AS_BATCH_EXPORT = path.join(
  process.cwd(),
  "tools_work",
  "as_batch_export",
  "bin",
  "AsBatchExport.exe"
);

const STAGE_DIR = path.join(process.cwd(), "tools_work", "sd_stage");
const EXTRACT_DIR = path.join(process.cwd(), "tools_work", "sd_extracted");
const COMMON_TEX_DIR = path.join(
  process.cwd(),
  "tools_work",
  "sd_common_textures",
  "Texture2D"
);
const GLB_OUT_DIR = path.join(process.cwd(), "tools_work", "sd_glbs");
const OVERRIDES_OUT_PATH = path.join(
  process.cwd(),
  "src",
  "lib",
  "sdModelR2Overrides.json"
);

const TARGET_STUDENTS = [
  { id: 10146, dev: "CH0344", name: "マコト（水着）", preDir: "CH0344_makoto_swim" },
  { id: 10147, dev: "CH0345", name: "サツキ（水着）", preDir: "CH0345_satsuki_swim" },
  { id: 10148, dev: "CH0346", name: "イロハ（水着）", preDir: "CH0346_iroha_swim" },
  { id: 20060, dev: "CH0347", name: "イブキ（水着）", preDir: "CH0347_ibuki_swim" },
  { id: 26016, dev: "CH0348", name: "チアキ（水着）", preDir: "CH0348_chiaki_swim" },
  { id: 10149, dev: "CH0368", name: "ココロ", preDir: "CH0368_kokoro" },
  { id: 10150, dev: "CH0369", name: "コトネ" },
  { id: 20061, dev: "CH0328", name: "カスミ（水着）" },
  { id: 10151, dev: "CH0320", name: "アンナ" },
  { id: 20062, dev: "CH0321", name: "エリナ" },
  { id: 10152, dev: "CH0252", name: "ツムギ" },
  { id: 10153, dev: "CH0379", name: "ヒフミ（レーシング）" },
  { id: 20063, dev: "CH0380", name: "アズサ（レーシング）" },
  { id: 26017, dev: "CH0322", name: "ラナ" },
  { id: 10154, dev: "CH0339", name: "マナミ" },
  { id: 20064, dev: "CH0340", name: "ウララ" },
  { id: 10155, dev: "CH0327", name: "シミコ（マジカル）" },
];

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return {};
  const out = {};
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

function sanitizeNodeName(name) {
  return String(name || "").replace(/[^a-zA-Z0-9_]/g, "_");
}

function hasPrimaryFbx(baseDir, devUpper) {
  try {
    findPrimaryFbx(baseDir, devUpper);
    return true;
  } catch {
    return false;
  }
}

function hasEyeMouthTileMeta(baseDir, devUpper) {
  try {
    const p = path.join(baseDir, "Material", `${devUpper}_EyeMouth.json`);
    if (!fs.existsSync(p)) return false;
    const j = JSON.parse(fs.readFileSync(p, "utf8").replace(/^\uFEFF/, ""));
    return Boolean(j?.m_SavedProperties?.m_TexEnvs?._MouthTileTex);
  } catch {
    return false;
  }
}

function hasUnityPyScene(baseDir) {
  return (
    fs.existsSync(path.join(baseDir, "unitypy_scene.json")) &&
    fs.existsSync(path.join(baseDir, "unitypy_scene.bin"))
  );
}

function ensureExtractedDir(item) {
  const devUpper = item.dev.toUpperCase();
  if (item.preDir) {
    const p = path.join(DOWNLOADS_DIR, item.preDir);
    if (
      fs.existsSync(p) &&
      (hasPrimaryFbx(p, devUpper) || hasUnityPyScene(p)) &&
      hasEyeMouthTileMeta(p, devUpper)
    ) {
      return p;
    }
  }

  const chLower = item.dev.toLowerCase();
  const extractTarget = path.join(EXTRACT_DIR, chLower);
  if (
    fs.existsSync(extractTarget) &&
    (hasPrimaryFbx(extractTarget, devUpper) || hasUnityPyScene(extractTarget)) &&
    hasEyeMouthTileMeta(extractTarget, devUpper)
  ) {
    return extractTarget;
  }

  const stageTarget = path.join(STAGE_DIR, chLower);
  fs.rmSync(stageTarget, { recursive: true, force: true });
  fs.rmSync(extractTarget, { recursive: true, force: true });
  fs.mkdirSync(stageTarget, { recursive: true });
  fs.mkdirSync(extractTarget, { recursive: true });

  const allBundles = fs.readdirSync(BUNDLES_DIR);
  const bundleRe = new RegExp(
    `(?:^|-)(?:characters|character|cafe-characteranimation)-${chLower}-`,
    "i"
  );
  const matchingBundles = allBundles.filter((f) => bundleRe.test(f));
  if (matchingBundles.length === 0) {
    throw new Error(`No bundles found for ${item.dev} in ${BUNDLES_DIR}`);
  }
  for (const b of matchingBundles) {
    fs.copyFileSync(path.join(BUNDLES_DIR, b), path.join(stageTarget, b));
  }

  // Stage common mouth bundle + character texture bundles from DownloadsDep so _MouthTileTex resolves cleanly
  let extraCount = 0;
  if (fs.existsSync(COMMON_MOUTH_BUNDLE)) {
    const commonName = path.basename(COMMON_MOUTH_BUNDLE);
    const dst = path.join(stageTarget, commonName);
    if (!fs.existsSync(dst)) {
      fs.copyFileSync(COMMON_MOUTH_BUNDLE, dst);
      extraCount++;
    }
  }
  if (fs.existsSync(DEP_BUNDLES_DIR)) {
    const depRe = new RegExp(
      `assets-_mx-characters-${chLower}-_mxdependency-textures-`,
      "i"
    );
    for (const f of fs.readdirSync(DEP_BUNDLES_DIR)) {
      if (!depRe.test(f)) continue;
      const dst = path.join(stageTarget, f);
      if (!fs.existsSync(dst)) {
        fs.copyFileSync(path.join(DEP_BUNDLES_DIR, f), dst);
        extraCount++;
      }
    }
  }

  console.log(
    `[Extract] ${item.name} (${item.dev}): ${matchingBundles.length} (+${extraCount} mouth) bundles -> AsBatchExport...`
  );
  try {
    execFileSync(
      AS_BATCH_EXPORT,
      [stageTarget, extractTarget, devUpper],
      { stdio: "inherit" }
    );
  } catch (err) {
    console.warn(`[Extract warn] AsBatchExport exited non-zero for ${item.dev}, checking FBX/UnityPy fallback...`);
  }

  let hasValidFbx = false;
  try {
    hasValidFbx = Boolean(findPrimaryFbx(extractTarget, devUpper));
  } catch {
    hasValidFbx = false;
  }
  if (!hasValidFbx) {
    console.log(`[Extract] Running UnityPy scene extractor fallback for ${item.dev}...`);
    execFileSync(
      "python",
      [
        path.join(process.cwd(), "tools_work", "unitypy_export_scene.py"),
        stageTarget,
        extractTarget,
        devUpper,
      ],
      { stdio: "inherit" }
    );
  }

  fs.rmSync(stageTarget, { recursive: true, force: true });
  return extractTarget;
}

function loadUnityPySceneGroup(extractDir) {
  const sceneJsonPath = path.join(extractDir, "unitypy_scene.json");
  const sceneBinPath = path.join(extractDir, "unitypy_scene.bin");
  if (!fs.existsSync(sceneJsonPath) || !fs.existsSync(sceneBinPath)) {
    throw new Error(`Missing unitypy_scene.json/bin in ${extractDir}`);
  }
  const scene = JSON.parse(fs.readFileSync(sceneJsonPath, "utf8"));
  const bin = fs.readFileSync(sceneBinPath);

  const isBoneNode = new Set();
  const meshesByNodeId = new Map();
  for (const m of scene.meshes || []) {
    if (!meshesByNodeId.has(m.nodeId)) meshesByNodeId.set(m.nodeId, []);
    meshesByNodeId.get(m.nodeId).push(m);
    for (const bId of m.boneNodeIds || []) {
      if (bId >= 0) isBoneNode.add(bId);
    }
  }

  const readF32 = (off, len) => {
    const ab = bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + len);
    return new Float32Array(ab);
  };
  const readU16 = (off, len) => {
    const ab = bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + len);
    return new Uint16Array(ab);
  };
  const readU32 = (off, len) => {
    const ab = bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + len);
    return new Uint32Array(ab);
  };

  const buildThreeMesh = (m) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(readF32(m.posOff, m.posLen), 3));
    if (m.normOff !== null && m.normOff !== undefined && m.normLen > 0) {
      geo.setAttribute("normal", new THREE.BufferAttribute(readF32(m.normOff, m.normLen), 3));
    }
    if (m.uvOff !== null && m.uvOff !== undefined && m.uvLen > 0) {
      geo.setAttribute("uv", new THREE.BufferAttribute(readF32(m.uvOff, m.uvLen), 2));
    }
    if (m.kind === "SkinnedMesh" && m.skinIdxOff !== null && m.skinWtOff !== null) {
      geo.setAttribute("skinIndex", new THREE.BufferAttribute(readU16(m.skinIdxOff, m.skinIdxLen), 4));
      geo.setAttribute("skinWeight", new THREE.BufferAttribute(readF32(m.skinWtOff, m.skinWtLen), 4));
    }
    const idxArr = readU32(m.idxOff, m.idxLen);
    geo.setIndex(new THREE.BufferAttribute(idxArr, 1));
    for (let sIdx = 0; sIdx < (m.submeshes || []).length; sIdx++) {
      const sub = m.submeshes[sIdx];
      geo.addGroup(sub.start, sub.count, Math.min(sIdx, Math.max(0, (m.materials?.length || 1) - 1)));
    }
    if (!geo.attributes.normal) {
      geo.computeVertexNormals();
    }
    const mats = (m.materials?.length ? m.materials : ["Material"]).map(
      (mn) =>
        new THREE.MeshStandardMaterial({
          name: mn,
          color: 0xffffff,
          roughness: 0.85,
          metalness: 0,
        })
    );
    const matArg = mats.length > 1 ? mats : mats[0];
    const obj =
      m.kind === "SkinnedMesh" && m.boneNodeIds?.length
        ? new THREE.SkinnedMesh(geo, matArg)
        : new THREE.Mesh(geo, matArg);
    obj.name = m.name || m.meshName || "Mesh";
    return obj;
  };

  const nodeObjs = new Array(scene.nodes.length);
  const createdMeshes = [];
  for (let i = 0; i < scene.nodes.length; i++) {
    const n = scene.nodes[i];
    const attached = meshesByNodeId.get(i) || [];
    let obj;
    if (attached.length === 1 && !isBoneNode.has(i)) {
      obj = buildThreeMesh(attached[0]);
      createdMeshes.push({ meshObj: obj, spec: attached[0] });
    } else if (isBoneNode.has(i)) {
      obj = new THREE.Bone();
      for (const m of attached) {
        const cm = buildThreeMesh(m);
        obj.add(cm);
        createdMeshes.push({ meshObj: cm, spec: m });
      }
    } else {
      obj = new THREE.Group();
      for (const m of attached) {
        const cm = buildThreeMesh(m);
        obj.add(cm);
        createdMeshes.push({ meshObj: cm, spec: m });
      }
    }
    obj.name = sanitizeNodeName(n.name || obj.name || `Node_${i}`);
    obj.position.set(n.pos[0], n.pos[1], n.pos[2]);
    obj.quaternion.set(n.rot[0], n.rot[1], n.rot[2], n.rot[3]);
    obj.scale.set(n.scale[0], n.scale[1], n.scale[2]);
    nodeObjs[i] = obj;
  }

  let rootGroup = null;
  for (let i = 0; i < scene.nodes.length; i++) {
    const n = scene.nodes[i];
    if (n.parentId < 0) {
      rootGroup = nodeObjs[i];
    } else {
      nodeObjs[n.parentId].add(nodeObjs[i]);
    }
  }
  rootGroup.updateMatrixWorld(true);

  for (const { meshObj, spec } of createdMeshes) {
    if (!meshObj.isSkinnedMesh) continue;
    const bones = spec.boneNodeIds.map((nid) =>
      nid >= 0 && nodeObjs[nid]?.isBone ? nodeObjs[nid] : rootGroup
    );
    const boneInverses = (spec.bindPosesColMajor || []).map((arr) =>
      new THREE.Matrix4().fromArray(arr)
    );
    while (boneInverses.length < bones.length) {
      boneInverses.push(new THREE.Matrix4());
    }
    const skel = new THREE.Skeleton(bones, boneInverses);
    meshObj.bind(skel, new THREE.Matrix4());
  }

  return rootGroup;
}

function fbxHasValidMesh(fbxPath) {
  try {
    const buf = fs.readFileSync(fbxPath);
    const grp = new FBXLoader().parse(
      buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
      ""
    );
    let hasGeo = false;
    let hasNamedMat = false;
    grp.traverse((o) => {
      if (o.isMesh && (o.geometry?.attributes?.position?.count || 0) > 20) {
        hasGeo = true;
        const mats = Array.isArray(o.material)
          ? o.material
          : o.material
          ? [o.material]
          : [];
        for (const m of mats) {
          const nm = (m?.name || "").trim();
          if (nm && nm !== "__DEFAULT") {
            hasNamedMat = true;
          }
        }
      }
    });
    return hasGeo && hasNamedMat;
  } catch {
    return false;
  }
}

function findPrimaryFbx(baseDir, devUpper) {
  const animDir = path.join(baseDir, "Animator");
  if (!fs.existsSync(animDir)) {
    throw new Error(`Animator folder missing in ${baseDir}`);
  }

  const candidates = [];
  for (const entry of fs.readdirSync(animDir)) {
    const full = path.join(animDir, entry);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      for (const f of fs.readdirSync(full)) {
        if (!f.toLowerCase().endsWith(".fbx")) continue;
        candidates.push({ folder: entry, file: f, fullPath: path.join(full, f), size: fs.statSync(path.join(full, f)).size });
      }
    } else if (entry.toLowerCase().endsWith(".fbx")) {
      candidates.push({ folder: "", file: entry, fullPath: full, size: stat.size });
    }
  }

  const priorityOrder = [
    ...candidates.filter((c) => c.file.toUpperCase() === `${devUpper}.FBX`),
    ...candidates.filter((c) => c.file.toUpperCase() === `${devUpper}_MESH.FBX`),
    ...candidates.filter((c) => c.file.toUpperCase() === `CAFE_${devUpper}.FBX`),
    ...candidates.filter(
      (c) =>
        !/cam|light|fx|halo|bg|siluette|pos|prop|weapon|cutin/i.test(c.file) &&
        c.file.toUpperCase() !== `${devUpper}.FBX` &&
        c.file.toUpperCase() !== `${devUpper}_MESH.FBX` &&
        c.file.toUpperCase() !== `CAFE_${devUpper}.FBX`
    ),
  ];

  for (const cand of priorityOrder) {
    if (fbxHasValidMesh(cand.fullPath)) {
      return cand.fullPath;
    }
  }

  throw new Error(`No character FBX with valid mesh found in ${animDir}`);
}

const CRC32_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32Utf8(str) {
  const bytes = Buffer.from(str, "utf8");
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildCrc32NodeMap(rootGroup, devUpper) {
  const crcMap = new Map();
  const rootNameRe = new RegExp(`^(?:RootNode|${devUpper}|${devUpper}_Mesh|Cafe_${devUpper})$`, "i");

  const segVariants = (seg) => {
    const out = new Set([seg]);
    if (seg.startsWith("Bip001_")) {
      out.add(seg.replace(/^Bip001_/, "Bip001 "));
      out.add(seg.replace(/^Bip001_([LR])_/, "Bip001 $1 "));
      out.add(seg.replace(/^Bip001_/, "Bip001 ").replace(/_/g, " "));
    }
    if (seg.includes("_")) {
      out.add(seg.replace(/_/g, " "));
    }
    return Array.from(out);
  };

  const walk = (node, prefixVariants) => {
    const rawName = node.name || "";
    const sanitized = sanitizeNodeName(rawName);
    const isTopWrapper = !prefixVariants.length && (!rawName || rootNameRe.test(rawName));

    if (isTopWrapper) {
      for (const ch of node.children) walk(ch, []);
      return;
    }

    const variantsHere = rawName ? segVariants(rawName) : [""];
    const nextPaths = [];
    if (prefixVariants.length === 0) {
      for (const v of variantsHere) nextPaths.push(v);
    } else {
      for (const p of prefixVariants) {
        for (const v of variantsHere) {
          nextPaths.push(`${p}/${v}`);
        }
      }
    }

    if (sanitized) {
      for (const fullPath of nextPaths) {
        const h = crc32Utf8(fullPath);
        if (!crcMap.has(h)) crcMap.set(h, sanitized);
      }
    }
    for (const ch of node.children) walk(ch, nextPaths);
  };

  walk(rootGroup, []);
  return crcMap;
}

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
      const vals = parseValueFields(vm[1]);
      times.push(t);
      values.push(vals);
    }
    if (times.length > 0) {
      curves.push({ path: bonePath, times, values });
    }
  }
  return curves;
}

function parseUnityAnimFile(filePath, devUpper, nodeSet, crcMap) {
  const text = fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
  const nameMatch = text.match(/^\s*m_Name:\s*(.+)$/m);
  let rawName = (nameMatch ? nameMatch[1].trim() : path.basename(filePath, ".anim"));
  rawName = rawName.replace(new RegExp(`^${devUpper}_`, "i"), "");

  // Extract the three transform sections
  const idxRot = text.indexOf("m_RotationCurves:");
  const idxPos = text.indexOf("m_PositionCurves:");
  const idxScale = text.indexOf("m_ScaleCurves:");
  const idxFloat = text.indexOf("m_FloatCurves:");
  if (idxRot < 0 || idxPos < 0 || idxScale < 0) return null;

  const endScale = idxFloat > idxScale ? idxFloat : text.length;
  const rotText = text.slice(idxRot, idxPos);
  const posText = text.slice(idxPos, idxScale);
  const scaleText = text.slice(idxScale, endScale);

  const tracks = [];
  let maxTime = 0;

  const resolveTargetNode = (unityPath) => {
    const hashMatch = unityPath.match(/^path_(\d+)$/i);
    if (hashMatch && crcMap) {
      const resolved = crcMap.get(Number(hashMatch[1]));
      if (resolved && nodeSet.has(resolved)) return resolved;
      return null;
    }
    const lastSeg = unityPath.split("/").pop() || "";
    const sanitized = sanitizeNodeName(lastSeg);
    if (nodeSet.has(sanitized)) return sanitized;
    return null;
  };

  for (const curve of parseCurveSection(rotText)) {
    const nodeName = resolveTargetNode(curve.path);
    if (!nodeName) continue;
    const flatVals = [];
    for (const v of curve.values) {
      const q = new THREE.Quaternion(
        v.x || 0,
        -(v.y || 0),
        -(v.z || 0),
        v.w ?? 1
      ).normalize();
      flatVals.push(q.x, q.y, q.z, q.w);
    }
    maxTime = Math.max(maxTime, curve.times[curve.times.length - 1] || 0);
    const track = new THREE.QuaternionKeyframeTrack(
      `${nodeName}.quaternion`,
      curve.times,
      flatVals
    );
    track.optimize();
    tracks.push(track);
  }

  for (const curve of parseCurveSection(posText)) {
    const nodeName = resolveTargetNode(curve.path);
    if (!nodeName) continue;
    const flatVals = [];
    for (const v of curve.values) {
      flatVals.push(-(v.x || 0), v.y || 0, v.z || 0);
    }
    maxTime = Math.max(maxTime, curve.times[curve.times.length - 1] || 0);
    const track = new THREE.VectorKeyframeTrack(
      `${nodeName}.position`,
      curve.times,
      flatVals
    );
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
      if (
        Math.abs(sx - 1) > 0.001 ||
        Math.abs(sy - 1) > 0.001 ||
        Math.abs(sz - 1) > 0.001
      ) {
        isIdentity = false;
      }
      flatVals.push(sx, sy, sz);
    }
    if (isIdentity) continue;
    maxTime = Math.max(maxTime, curve.times[curve.times.length - 1] || 0);
    const track = new THREE.VectorKeyframeTrack(
      `${nodeName}.scale`,
      curve.times,
      flatVals
    );
    track.optimize();
    tracks.push(track);
  }

  if (tracks.length === 0) return null;
  const clip = new THREE.AnimationClip(rawName, maxTime > 0 ? maxTime : -1, tracks);
  return clip;
}

function loadMaterialMetaMap(matDir, texDir) {
  const texByLower = new Map();
  if (fs.existsSync(COMMON_TEX_DIR)) {
    for (const f of fs.readdirSync(COMMON_TEX_DIR)) {
      if (/\.png$/i.test(f)) {
        texByLower.set(f.replace(/\.png$/i, "").toLowerCase(), path.join(COMMON_TEX_DIR, f));
      }
    }
  }
  if (fs.existsSync(texDir)) {
    for (const f of fs.readdirSync(texDir)) {
      if (/\.png$/i.test(f)) {
        texByLower.set(f.replace(/\.png$/i, "").toLowerCase(), path.join(texDir, f));
      }
    }
  }

  const matMeta = new Map();
  if (fs.existsSync(matDir)) {
    for (const f of fs.readdirSync(matDir)) {
      if (!f.endsWith(".json")) continue;
      const baseName = f.replace(/\.json$/i, "");
      try {
        const j = JSON.parse(
          fs.readFileSync(path.join(matDir, f), "utf8").replace(/^\uFEFF/, "")
        );
        const sp = j.m_SavedProperties || {};
        const mainTexName = sp.m_TexEnvs?._MainTex?.m_Texture?.Name || "";
        const cutoff =
          typeof sp.m_Floats?._Cutoff === "number" ? sp.m_Floats._Cutoff : undefined;
        const srcBlend = sp.m_Floats?._SrcBlend;
        const dstBlend = sp.m_Floats?._DstBlend;
        const texPath =
          texByLower.get(mainTexName.toLowerCase()) ||
          texByLower.get(baseName.toLowerCase()) ||
          null;

        const mouthEnv = sp.m_TexEnvs?._MouthTileTex;
        let mouthMeta = null;
        if (mouthEnv) {
          const mouthTexName = mouthEnv.m_Texture?.Name || "Character_Mouth";
          const mouthTexPath =
            texByLower.get(mouthTexName.toLowerCase()) ||
            texByLower.get("character_mouth") ||
            null;
          mouthMeta = {
            mouthTexName,
            mouthTexPath,
            mouthScaleX: mouthEnv.m_Scale?.X ?? 0.5,
            mouthScaleY: mouthEnv.m_Scale?.Y ?? 0.5,
            mouthOffsetX: mouthEnv.m_Offset?.X ?? 0,
            mouthOffsetY: mouthEnv.m_Offset?.Y ?? 0,
          };
        }

        matMeta.set(baseName.toLowerCase(), {
          matName: baseName,
          texName: mainTexName || baseName,
          texPath,
          cutoff,
          srcBlend,
          dstBlend,
          mouthMeta,
        });
      } catch {
        // ignore invalid json
      }
    }
  }
  return { matMeta, texByLower };
}

async function cropMouthTilePngBuffer(mouthMeta, devUpper) {
  if (!mouthMeta?.mouthTexPath || !fs.existsSync(mouthMeta.mouthTexPath)) {
    throw new Error(`Mouth atlas PNG missing for ${devUpper}: ${mouthMeta?.mouthTexName}`);
  }
  const meta = await sharp(mouthMeta.mouthTexPath).metadata();
  const W = meta.width || 0;
  const H = meta.height || 0;
  if (!W || !H) {
    throw new Error(`Invalid mouth atlas dimensions for ${devUpper}: ${mouthMeta.mouthTexPath}`);
  }

  const tileW = 0.25 * mouthMeta.mouthScaleX;
  const tileH = 0.25 * mouthMeta.mouthScaleY;
  const cropX = Math.max(0, Math.min(W - 1, Math.round(mouthMeta.mouthOffsetX * W)));
  const cropW = Math.max(1, Math.min(W - cropX, Math.round(tileW * W)));
  const cropY = Math.max(
    0,
    Math.min(H - 1, Math.round((1 - mouthMeta.mouthOffsetY - tileH) * H))
  );
  const cropH = Math.max(1, Math.min(H - cropY, Math.round(tileH * H)));

  const pngBuf = await sharp(mouthMeta.mouthTexPath)
    .extract({ left: cropX, top: cropY, width: cropW, height: cropH })
    .png({ compressionLevel: 9, palette: false, effort: 10 })
    .toBuffer();

  const raw = await sharp(pngBuf)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const data = raw.data;
  const pixels = raw.info.width * raw.info.height;
  let visibleCount = 0;
  let transparentCount = 0;
  for (let i = 0; i < pixels; i++) {
    const a = data[i * 4 + 3];
    if (a >= 64) visibleCount++;
    if (a < 16) transparentCount++;
  }
  if (visibleCount <= 10 || transparentCount <= 1000) {
    throw new Error(
      `Cropped mouth tile alpha check failed for ${devUpper} (${mouthMeta.mouthTexName} crop=${cropX},${cropY},${cropW}x${cropH}): visible=${visibleCount}, transparent=${transparentCount}`
    );
  }

  return {
    pngBuf,
    cropInfo: `${path.basename(mouthMeta.mouthTexPath)} [${cropX},${cropY},${cropW}x${cropH}] visible=${visibleCount}px`,
  };
}

function reorderAttributeRange(attr, start, order) {
  if (!attr?.array) return;
  const itemSize = attr.itemSize;
  const count = order.length;
  const srcSlice = attr.array.slice(start * itemSize, (start + count) * itemSize);
  for (let k = 0; k < count; k++) {
    const srcLocal = order[k] - start;
    const srcOff = srcLocal * itemSize;
    const dstOff = (start + k) * itemSize;
    for (let j = 0; j < itemSize; j++) {
      attr.array[dstOff + j] = srcSlice[srcOff + j];
    }
  }
  attr.needsUpdate = true;
}

function splitEyeMouthSubmeshes(rootGroup, devUpper, hasMouthTexture) {
  if (!hasMouthTexture) return 0;
  const mouthMatName = `${devUpper}_Mouth`;
  let totalMouthTris = 0;

  rootGroup.traverse((obj) => {
    if (!obj.isMesh) return;
    if (/^(FX_MESH|OL_|Siluette|Light)/i.test(obj.name || "")) return;

    const isArrayMat = Array.isArray(obj.material);
    const rawMats = isArrayMat ? [...obj.material] : obj.material ? [obj.material] : [];
    if (!rawMats.some((m) => /EyeMouth/i.test(m?.name || ""))) return;

    if (obj.geometry.index) {
      obj.geometry = obj.geometry.toNonIndexed();
    }
    const geo = obj.geometry;
    const posAttr = geo?.attributes?.position;
    const uv = geo?.attributes?.uv;
    if (!posAttr || !uv) return;

    const groups = geo.groups?.length
      ? geo.groups.map((g) => ({ ...g }))
      : [{ start: 0, count: posAttr.count, materialIndex: 0 }];

    let changed = false;
    const newGroups = [];

    for (const grp of groups) {
      const mat = rawMats[grp.materialIndex];
      if (!/EyeMouth/i.test(mat?.name || "")) {
        newGroups.push(grp);
        continue;
      }

      const triCount = Math.floor(grp.count / 3);
      const eyeOrder = [];
      const mouthOrder = [];

      for (let t = 0; t < triCount; t++) {
        const i0 = grp.start + t * 3;
        const i1 = i0 + 1;
        const i2 = i0 + 2;
        const isMouth =
          uv.getX(i0) <= 0.255 &&
          uv.getY(i0) <= 0.255 &&
          uv.getX(i1) <= 0.255 &&
          uv.getY(i1) <= 0.255 &&
          uv.getX(i2) <= 0.255 &&
          uv.getY(i2) <= 0.255;

        if (isMouth) {
          mouthOrder.push(i0, i1, i2);
        } else {
          eyeOrder.push(i0, i1, i2);
        }
      }

      if (mouthOrder.length === 0) {
        newGroups.push(grp);
        continue;
      }

      totalMouthTris += mouthOrder.length / 3;
      changed = true;

      let mouthMatIdx = rawMats.findIndex((m) => m?.name === mouthMatName);
      if (mouthMatIdx < 0) {
        mouthMatIdx = rawMats.length;
        rawMats.push(
          new THREE.MeshStandardMaterial({
            name: mouthMatName,
            color: 0xffffff,
            roughness: 0.85,
            metalness: 0,
          })
        );
      }

      if (eyeOrder.length === 0) {
        for (let v = grp.start; v < grp.start + grp.count; v++) {
          uv.setXY(
            v,
            Math.min(1, Math.max(0, uv.getX(v) * 4)),
            Math.min(1, Math.max(0, uv.getY(v) * 4))
          );
        }
        uv.needsUpdate = true;
        newGroups.push({
          start: grp.start,
          count: grp.count,
          materialIndex: mouthMatIdx,
        });
      } else {
        const order = [...eyeOrder, ...mouthOrder];
        for (const attr of Object.values(geo.attributes)) {
          reorderAttributeRange(attr, grp.start, order);
        }
        if (geo.morphAttributes) {
          for (const morphArr of Object.values(geo.morphAttributes)) {
            if (!Array.isArray(morphArr)) continue;
            for (const attr of morphArr) {
              reorderAttributeRange(attr, grp.start, order);
            }
          }
        }
        const eyeCount = eyeOrder.length;
        const mouthCount = mouthOrder.length;
        for (let v = grp.start + eyeCount; v < grp.start + grp.count; v++) {
          uv.setXY(
            v,
            Math.min(1, Math.max(0, uv.getX(v) * 4)),
            Math.min(1, Math.max(0, uv.getY(v) * 4))
          );
        }
        uv.needsUpdate = true;
        newGroups.push({
          start: grp.start,
          count: eyeCount,
          materialIndex: grp.materialIndex,
        });
        newGroups.push({
          start: grp.start + eyeCount,
          count: mouthCount,
          materialIndex: mouthMatIdx,
        });
      }
    }

    if (changed) {
      geo.clearGroups();
      for (const ng of newGroups) {
        geo.addGroup(ng.start, ng.count, ng.materialIndex);
      }
      obj.material = rawMats.length > 1 || isArrayMat ? rawMats : rawMats[0];
    }
  });

  return totalMouthTris;
}

function weldMeshGeometryExact(geo) {
  if (!geo || geo.index) return;
  const posAttr = geo.attributes?.position;
  if (!posAttr || posAttr.count < 12) return;
  if (
    geo.morphAttributes &&
    Object.values(geo.morphAttributes).some((arr) => Array.isArray(arr) && arr.length > 0)
  ) {
    return;
  }

  const attrNames = Object.keys(geo.attributes).sort();
  const attrs = attrNames.map((n) => geo.attributes[n]);
  const totalComps = attrs.reduce((sum, a) => sum + a.itemSize, 0);
  const scratch = Buffer.allocUnsafe(totalComps * 4);
  const vertCount = posAttr.count;

  const vertMap = new Map();
  const keptVerts = [];
  const newIndices = new Array(vertCount);

  for (let i = 0; i < vertCount; i++) {
    let bytePos = 0;
    for (let aIdx = 0; aIdx < attrs.length; aIdx++) {
      const attr = attrs[aIdx];
      const arr = attr.array;
      const sz = attr.itemSize;
      const isFloat = arr instanceof Float32Array || arr instanceof Float64Array;
      const base = i * sz;
      for (let c = 0; c < sz; c++) {
        const v = arr[base + c];
        if (isFloat) {
          if (Number.isNaN(v)) {
            scratch.writeUInt32LE(0x7fc00000, bytePos);
          } else {
            scratch.writeFloatLE(v === 0 ? 0 : v, bytePos);
          }
        } else {
          scratch.writeInt32LE(v | 0, bytePos);
        }
        bytePos += 4;
      }
    }
    const key = scratch.toString("latin1");
    let mapped = vertMap.get(key);
    if (mapped === undefined) {
      mapped = keptVerts.length;
      vertMap.set(key, mapped);
      keptVerts.push(i);
    }
    newIndices[i] = mapped;
  }

  // Only replace if vertex welding yields meaningful size reduction
  if (keptVerts.length >= Math.floor(vertCount * 0.98)) return;

  for (let aIdx = 0; aIdx < attrNames.length; aIdx++) {
    const name = attrNames[aIdx];
    const attr = attrs[aIdx];
    const sz = attr.itemSize;
    const ArrayCtor = attr.array.constructor;
    const nextArr = new ArrayCtor(keptVerts.length * sz);
    for (let ni = 0; ni < keptVerts.length; ni++) {
      const srcBase = keptVerts[ni] * sz;
      const dstBase = ni * sz;
      for (let c = 0; c < sz; c++) {
        nextArr[dstBase + c] = attr.array[srcBase + c];
      }
    }
    geo.setAttribute(name, new THREE.BufferAttribute(nextArr, sz, attr.normalized));
  }

  const IndexCtor = keptVerts.length <= 65535 ? Uint16Array : Uint32Array;
  geo.setIndex(new THREE.BufferAttribute(new IndexCtor(newIndices), 1));
}

const GLTF_COMP_SIZE = {
  5120: 1,
  5121: 1,
  5122: 2,
  5123: 2,
  5125: 4,
  5126: 4,
};

const GLTF_TYPE_COMPS = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT2: 4,
  MAT3: 9,
  MAT4: 16,
};

function repackAndDeduplicateGlb(gltf, oldBin) {
  const oldAccessors = gltf.accessors || [];
  const oldBufferViews = gltf.bufferViews || [];
  if (!oldAccessors.length || !oldBufferViews.length) {
    return oldBin;
  }
  if (oldAccessors.some((a) => a.sparse)) {
    return oldBin;
  }

  const meshAccessorSet = new Set();
  const meshPosAccessorSet = new Set();
  const animInputAccessorSet = new Set();

  for (const mesh of gltf.meshes || []) {
    for (const prim of mesh.primitives || []) {
      if (prim.indices !== undefined) meshAccessorSet.add(prim.indices);
      for (const [attrName, accIdx] of Object.entries(prim.attributes || {})) {
        meshAccessorSet.add(accIdx);
        if (attrName === "POSITION") meshPosAccessorSet.add(accIdx);
      }
      for (const tgt of prim.targets || []) {
        for (const accIdx of Object.values(tgt || {})) {
          meshAccessorSet.add(accIdx);
        }
      }
    }
  }

  for (const anim of gltf.animations || []) {
    for (const samp of anim.samplers || []) {
      if (samp.input !== undefined) animInputAccessorSet.add(samp.input);
    }
  }

  // Collect referenced accessors so orphaned accessors don't inflate output
  const referencedAccessors = new Set(meshAccessorSet);
  for (const skin of gltf.skins || []) {
    if (skin.inverseBindMatrices !== undefined) {
      referencedAccessors.add(skin.inverseBindMatrices);
    }
  }
  for (const anim of gltf.animations || []) {
    for (const samp of anim.samplers || []) {
      if (samp.input !== undefined) referencedAccessors.add(samp.input);
      if (samp.output !== undefined) referencedAccessors.add(samp.output);
    }
  }

  const targetedBvSet = new Set();
  for (let bvIdx = 0; bvIdx < oldBufferViews.length; bvIdx++) {
    if (oldBufferViews[bvIdx]?.target !== undefined) targetedBvSet.add(bvIdx);
  }
  for (const accIdx of meshAccessorSet) {
    const bvIdx = oldAccessors[accIdx]?.bufferView;
    if (bvIdx !== undefined) targetedBvSet.add(bvIdx);
  }

  const newBinChunks = [];
  let curBinOff = 0;
  const newBufferViews = [];
  const newAccessors = [];
  const accessorRemap = new Array(oldAccessors.length).fill(-1);

  // 1. Copy targeted mesh bufferViews verbatim (4-byte aligned)
  const targetedBvRemap = new Map();
  for (const oldBvIdx of Array.from(targetedBvSet).sort((a, b) => a - b)) {
    const bv = oldBufferViews[oldBvIdx];
    const start = bv.byteOffset || 0;
    const len = bv.byteLength || 0;
    const slice = oldBin.subarray(start, start + len);

    const newBvIdx = newBufferViews.length;
    const bvDef = {
      buffer: 0,
      byteOffset: curBinOff,
      byteLength: slice.length,
    };
    if (bv.byteStride !== undefined) bvDef.byteStride = bv.byteStride;
    if (bv.target !== undefined) bvDef.target = bv.target;
    newBufferViews.push(bvDef);
    targetedBvRemap.set(oldBvIdx, newBvIdx);

    newBinChunks.push(slice);
    const pad = (4 - (slice.length % 4)) % 4;
    if (pad > 0) newBinChunks.push(Buffer.alloc(pad, 0));
    curBinOff += slice.length + pad;
  }

  // 2. Keep targeted accessors pointing into remapped targeted bufferViews; strip non-POSITION min/max
  for (const oldAccIdx of referencedAccessors) {
    const acc = oldAccessors[oldAccIdx];
    if (!acc || acc.bufferView === undefined) continue;
    if (!targetedBvSet.has(acc.bufferView)) continue;

    const newAcc = {
      bufferView: targetedBvRemap.get(acc.bufferView),
      componentType: acc.componentType,
      count: acc.count,
      type: acc.type,
    };
    if (acc.byteOffset) newAcc.byteOffset = acc.byteOffset;
    if (acc.normalized) newAcc.normalized = true;
    if (meshPosAccessorSet.has(oldAccIdx)) {
      if (acc.min !== undefined) newAcc.min = acc.min;
      if (acc.max !== undefined) newAcc.max = acc.max;
    }
    accessorRemap[oldAccIdx] = newAccessors.length;
    newAccessors.push(newAcc);
  }

  // 3. Deduplicate & pack all untargeted accessors (animation I/O + inverseBindMatrices) into ONE shared bufferView
  const sharedChunks = [];
  let sharedRelOff = 0;
  const sliceOffsetByHash = new Map();
  const dedupAccBySig = new Map();
  const pendingUntargeted = [];

  for (const oldAccIdx of Array.from(referencedAccessors).sort((a, b) => a - b)) {
    const acc = oldAccessors[oldAccIdx];
    if (!acc || acc.bufferView === undefined) continue;
    if (targetedBvSet.has(acc.bufferView)) continue;

    const bv = oldBufferViews[acc.bufferView];
    const cSize = GLTF_COMP_SIZE[acc.componentType];
    const nComps = GLTF_TYPE_COMPS[acc.type];
    if (!cSize || !nComps) {
      throw new Error(`Unsupported accessor format: ${acc.componentType} / ${acc.type}`);
    }
    const elemSize = cSize * nComps;
    const bvStart = bv.byteOffset || 0;
    const accStart = acc.byteOffset || 0;
    const stride = bv.byteStride || elemSize;

    let sliceBuf;
    if (stride === elemSize) {
      sliceBuf = Buffer.from(
        oldBin.subarray(
          bvStart + accStart,
          bvStart + accStart + acc.count * elemSize
        )
      );
    } else {
      sliceBuf = Buffer.allocUnsafe(acc.count * elemSize);
      for (let i = 0; i < acc.count; i++) {
        oldBin.copy(
          sliceBuf,
          i * elemSize,
          bvStart + accStart + i * stride,
          bvStart + accStart + i * stride + elemSize
        );
      }
    }

    const sliceHash = crypto.createHash("sha1").update(sliceBuf).digest("hex");
    let relOff = sliceOffsetByHash.get(sliceHash);
    if (relOff === undefined) {
      relOff = sharedRelOff;
      sliceOffsetByHash.set(sliceHash, relOff);
      sharedChunks.push(sliceBuf);
      const pad = (4 - (sliceBuf.length % 4)) % 4;
      if (pad > 0) sharedChunks.push(Buffer.alloc(pad, 0));
      sharedRelOff += sliceBuf.length + pad;
    }

    const needsMinMax = animInputAccessorSet.has(oldAccIdx);
    const sig = `${acc.componentType}|${acc.type}|${acc.count}|${
      acc.normalized ? 1 : 0
    }|${needsMinMax ? 1 : 0}|${relOff}`;

    let mappedNewIdx = dedupAccBySig.get(sig);
    if (mappedNewIdx === undefined) {
      const accDef = {
        bufferView: -1, // filled once shared bufferView index is allocated
        componentType: acc.componentType,
        count: acc.count,
        type: acc.type,
      };
      if (relOff > 0) accDef.byteOffset = relOff;
      if (acc.normalized) accDef.normalized = true;
      if (needsMinMax) {
        if (acc.min !== undefined) accDef.min = acc.min;
        if (acc.max !== undefined) accDef.max = acc.max;
      }
      mappedNewIdx = newAccessors.length;
      newAccessors.push(accDef);
      pendingUntargeted.push(accDef);
      dedupAccBySig.set(sig, mappedNewIdx);
    }
    accessorRemap[oldAccIdx] = mappedNewIdx;
  }

  if (pendingUntargeted.length > 0 && sharedRelOff > 0) {
    const sharedBvIdx = newBufferViews.length;
    const sharedBuf = Buffer.concat(sharedChunks);
    newBufferViews.push({
      buffer: 0,
      byteOffset: curBinOff,
      byteLength: sharedBuf.length,
    });
    newBinChunks.push(sharedBuf);
    const pad = (4 - (sharedBuf.length % 4)) % 4;
    if (pad > 0) newBinChunks.push(Buffer.alloc(pad, 0));
    curBinOff += sharedBuf.length + pad;
    for (const accDef of pendingUntargeted) {
      accDef.bufferView = sharedBvIdx;
    }
  }

  // Remap all accessor indices in glTF JSON
  for (const mesh of gltf.meshes || []) {
    if (mesh.extras && Object.keys(mesh.extras).length === 0) delete mesh.extras;
    for (const prim of mesh.primitives || []) {
      if (prim.extras && Object.keys(prim.extras).length === 0) delete prim.extras;
      if (prim.indices !== undefined) {
        prim.indices = accessorRemap[prim.indices];
      }
      for (const attrName of Object.keys(prim.attributes || {})) {
        prim.attributes[attrName] = accessorRemap[prim.attributes[attrName]];
      }
      for (const tgt of prim.targets || []) {
        for (const attrName of Object.keys(tgt || {})) {
          tgt[attrName] = accessorRemap[tgt[attrName]];
        }
      }
    }
  }
  for (const skin of gltf.skins || []) {
    if (skin.inverseBindMatrices !== undefined) {
      skin.inverseBindMatrices = accessorRemap[skin.inverseBindMatrices];
    }
  }
  for (const anim of gltf.animations || []) {
    for (const samp of anim.samplers || []) {
      if (samp.input !== undefined) samp.input = accessorRemap[samp.input];
      if (samp.output !== undefined) samp.output = accessorRemap[samp.output];
    }
  }
  for (const node of gltf.nodes || []) {
    delete node.extras;
  }

  gltf.bufferViews = newBufferViews;
  gltf.accessors = newAccessors;
  return Buffer.concat(newBinChunks);
}

function buildGlbBinary(gltf, binBuf) {
  if (gltf.buffers && gltf.buffers[0]) {
    gltf.buffers[0].byteLength = binBuf.length;
  }

  const newJsonBufRaw = Buffer.from(JSON.stringify(gltf), "utf8");
  const jsonPad = (4 - (newJsonBufRaw.length % 4)) % 4;
  const newJsonBuf =
    jsonPad > 0
      ? Buffer.concat([newJsonBufRaw, Buffer.alloc(jsonPad, 0x20)])
      : newJsonBufRaw;

  const binPad = (4 - (binBuf.length % 4)) % 4;
  const paddedBin =
    binPad > 0 ? Buffer.concat([binBuf, Buffer.alloc(binPad, 0)]) : binBuf;

  const totalLen = 12 + 8 + newJsonBuf.length + 8 + paddedBin.length;
  const header = Buffer.alloc(12);
  header.write("glTF", 0, 4, "ascii");
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);

  const jHdr = Buffer.alloc(8);
  jHdr.writeUInt32LE(newJsonBuf.length, 0);
  jHdr.writeUInt32LE(0x4e4f534a, 4);

  const bHdr = Buffer.alloc(8);
  bHdr.writeUInt32LE(paddedBin.length, 0);
  bHdr.writeUInt32LE(0x004e4942, 4);

  return Buffer.concat([header, jHdr, newJsonBuf, bHdr, paddedBin]);
}

function packGlbWithTextures(
  rawGlbBuffer,
  matMeta,
  texByLower,
  prebuiltTexBuffersByMatLower,
  optimizedPngByPath
) {
  const jsonChunkLen = rawGlbBuffer.readUInt32LE(12);
  const jsonStr = rawGlbBuffer.subarray(20, 20 + jsonChunkLen).toString("utf8");
  const gltf = JSON.parse(jsonStr);

  const binHeaderOff = 20 + jsonChunkLen;
  const oldBinLen = rawGlbBuffer.readUInt32LE(binHeaderOff);
  const oldBin = rawGlbBuffer.subarray(binHeaderOff + 8, binHeaderOff + 8 + oldBinLen);

  // Deduplicate accessors & merge untargeted bufferViews BEFORE appending PNG textures
  const repackedBaseBin = repackAndDeduplicateGlb(gltf, oldBin);

  const padLen = (4 - (repackedBaseBin.length % 4)) % 4;
  const binChunks = [repackedBaseBin];
  if (padLen > 0) binChunks.push(Buffer.alloc(padLen, 0));
  let curOffset = repackedBaseBin.length + padLen;

  gltf.bufferViews = gltf.bufferViews || [];
  gltf.images = [];
  gltf.textures = [];
  gltf.samplers = [
    {
      magFilter: 9729,
      minFilter: 9987,
      wrapS: 10497,
      wrapT: 10497,
    },
    {
      magFilter: 9729,
      minFilter: 9987,
      wrapS: 33071,
      wrapT: 33071,
    },
  ];

  const addedTexIdxByKey = new Map();

  for (const mat of gltf.materials || []) {
    const mName = mat.name || "";
    const mLower = mName.toLowerCase();
    const meta = matMeta.get(mLower) || null;
    const prebuilt = prebuiltTexBuffersByMatLower?.get(mLower) || null;
    const texPath = meta?.texPath || texByLower.get(mLower) || null;

    let texIdx = null;
    if (prebuilt?.pngBuf) {
      const cacheKey = `buf:${prebuilt.name}`;
      if (addedTexIdxByKey.has(cacheKey)) {
        texIdx = addedTexIdxByKey.get(cacheKey);
      } else {
        const pngBuf = prebuilt.pngBuf;
        const bvIdx = gltf.bufferViews.length;
        gltf.bufferViews.push({
          buffer: 0,
          byteOffset: curOffset,
          byteLength: pngBuf.length,
        });
        binChunks.push(pngBuf);
        const p = (4 - (pngBuf.length % 4)) % 4;
        if (p > 0) binChunks.push(Buffer.alloc(p, 0));
        curOffset += pngBuf.length + p;

        const imgIdx = gltf.images.length;
        gltf.images.push({
          name: prebuilt.name,
          bufferView: bvIdx,
          mimeType: "image/png",
        });

        texIdx = gltf.textures.length;
        gltf.textures.push({
          sampler: prebuilt.sampler ?? 1,
          source: imgIdx,
        });
        addedTexIdxByKey.set(cacheKey, texIdx);
      }
    } else if (texPath && fs.existsSync(texPath)) {
      const cacheKey = `path:${texPath}`;
      if (addedTexIdxByKey.has(cacheKey)) {
        texIdx = addedTexIdxByKey.get(cacheKey);
      } else {
        const pngBuf =
          optimizedPngByPath?.get(texPath) || fs.readFileSync(texPath);
        const bvIdx = gltf.bufferViews.length;
        gltf.bufferViews.push({
          buffer: 0,
          byteOffset: curOffset,
          byteLength: pngBuf.length,
        });
        binChunks.push(pngBuf);
        const p = (4 - (pngBuf.length % 4)) % 4;
        if (p > 0) binChunks.push(Buffer.alloc(p, 0));
        curOffset += pngBuf.length + p;

        const imgIdx = gltf.images.length;
        gltf.images.push({
          name: path.basename(texPath, ".png"),
          bufferView: bvIdx,
          mimeType: "image/png",
        });

        texIdx = gltf.textures.length;
        gltf.textures.push({
          sampler: 0,
          source: imgIdx,
        });
        addedTexIdxByKey.set(cacheKey, texIdx);
      }
    }

    mat.doubleSided = true;
    mat.pbrMetallicRoughness = {
      baseColorFactor: [1, 1, 1, 1],
      metallicFactor: 0,
      roughnessFactor: 0.85,
      ...(texIdx !== null ? { baseColorTexture: { index: texIdx } } : {}),
    };

    if (/_Mouth$/i.test(mName)) {
      mat.alphaMode = "BLEND";
    } else if (/EyeMouth/i.test(mName)) {
      mat.alphaMode = "OPAQUE";
    } else if (/Halo/i.test(mName)) {
      mat.alphaMode = "MASK";
      mat.alphaCutoff = meta?.cutoff ?? 0.5;
    } else if (/Alpha/i.test(mName)) {
      mat.alphaMode = "MASK";
      mat.alphaCutoff = meta?.cutoff ?? 0.2;
    } else if (meta && meta.srcBlend === 5 && meta.dstBlend === 10) {
      mat.alphaMode = "BLEND";
    } else {
      mat.alphaMode = "OPAQUE";
    }
  }

  const newBin = Buffer.concat(binChunks);
  return buildGlbBinary(gltf, newBin);
}

async function convertCharacterToGlb(item, extractDir) {
  const devUpper = item.dev.toUpperCase();
  const unityScenePath = path.join(extractDir, "unitypy_scene.json");
  let rootGroup;
  if (fs.existsSync(unityScenePath)) {
    rootGroup = loadUnityPySceneGroup(extractDir);
  } else {
    const fbxPath = findPrimaryFbx(extractDir, devUpper);
    const fbxBuf = fs.readFileSync(fbxPath);
    const fbxAb = fbxBuf.buffer.slice(fbxBuf.byteOffset, fbxBuf.byteOffset + fbxBuf.byteLength);
    const loader = new FBXLoader();
    rootGroup = loader.parse(fbxAb, path.dirname(fbxPath) + "/");
  }

  const { matMeta, texByLower } = loadMaterialMetaMap(
    path.join(extractDir, "Material"),
    path.join(extractDir, "Texture2D")
  );

  // Prepare cropped mouth tile PNG if _MouthTileTex is defined on EyeMouth material
  const eyeMouthKey = `${devUpper.toLowerCase()}_eyemouth`;
  const eyeMouthMeta =
    matMeta.get(eyeMouthKey) ||
    Array.from(matMeta.entries()).find(
      ([k, v]) => /eyemouth$/i.test(k) && !/^fx_/i.test(k) && v.mouthMeta
    )?.[1] ||
    null;

  const prebuiltTexBuffers = new Map();
  let mouthCropInfo = "none";
  if (eyeMouthMeta?.mouthMeta) {
    const cropped = await cropMouthTilePngBuffer(eyeMouthMeta.mouthMeta, devUpper);
    mouthCropInfo = cropped.cropInfo;
    prebuiltTexBuffers.set(`${devUpper.toLowerCase()}_mouth`, {
      name: `${devUpper}_Mouth_Tile`,
      pngBuf: cropped.pngBuf,
      sampler: 1,
    });
  }

  // Filter out non-character FX meshes FIRST, split EyeMouth into Eye + Mouth BEFORE flipping UVs!
  const toRemove = [];
  const nodeSet = new Set();
  rootGroup.traverse((obj) => {
    if (obj.name) nodeSet.add(sanitizeNodeName(obj.name));
    if (obj.isMesh && /^(FX_MESH|OL_|Siluette|Light)/i.test(obj.name || "")) {
      toRemove.push(obj);
    }
  });
  for (const rem of toRemove) {
    rem.parent?.remove(rem);
  }

  const mouthTrisCount = splitEyeMouthSubmeshes(
    rootGroup,
    devUpper,
    prebuiltTexBuffers.size > 0
  );
  if (mouthTrisCount === 0) {
    throw new Error(`No mouth triangles found in EyeMouth submesh for ${devUpper}`);
  }

  // Flip UVs vertically for glTF 2.0 PNG alignment, strip FBX userData extras, weld duplicate vertices, and standardize materials
  rootGroup.traverse((obj) => {
    obj.userData = {};
    if (obj.isMesh) {
      if (obj.geometry) {
        obj.geometry.userData = {};
      }
      const uv = obj.geometry?.attributes?.uv;
      if (uv) {
        for (let i = 0; i < uv.count; i++) {
          uv.setY(i, 1 - uv.getY(i));
        }
        uv.needsUpdate = true;
      }
      weldMeshGeometryExact(obj.geometry);
      const mats = Array.isArray(obj.material)
        ? obj.material
        : obj.material
        ? [obj.material]
        : [];
      const cleanMats = mats.map(
        (m) =>
          new THREE.MeshStandardMaterial({
            name: m?.name || "Material",
            color: 0xffffff,
            roughness: 0.85,
            metalness: 0,
          })
      );
      obj.material = Array.isArray(obj.material) ? cleanMats : cleanMats[0];
    }
  });

  // Pre-compress unique texture PNGs losslessly
  const optimizedPngByPath = new Map();
  const candidateTexPaths = new Set();
  for (const meta of matMeta.values()) {
    if (meta?.texPath && fs.existsSync(meta.texPath)) candidateTexPaths.add(meta.texPath);
  }
  for (const p of texByLower.values()) {
    if (p && fs.existsSync(p)) candidateTexPaths.add(p);
  }
  for (const texPath of candidateTexPaths) {
    const rawBuf = fs.readFileSync(texPath);
    try {
      const optBuf = await sharp(rawBuf)
        .png({ compressionLevel: 9, palette: false, effort: 10 })
        .toBuffer();
      optimizedPngByPath.set(texPath, optBuf.length < rawBuf.length ? optBuf : rawBuf);
    } catch {
      optimizedPngByPath.set(texPath, rawBuf);
    }
  }

  const crcMap = buildCrc32NodeMap(rootGroup, devUpper);

  // Parse matching character AnimationClip .anim files
  const animDir = path.join(extractDir, "AnimationClip");
  const animations = [];
  const seenClipNames = new Set();
  if (fs.existsSync(animDir)) {
    const devRe = new RegExp(`^${item.dev}_`, "i");
    const files = fs
      .readdirSync(animDir)
      .filter((f) => f.toLowerCase().endsWith(".anim"))
      .filter((f) => devRe.test(f))
      .filter((f) => !/(_Cam\b|_BG\b|_BG_|_Sail_|_Rope|_FX_|_Screw|Prop)/i.test(f))
      .sort();

    for (const f of files) {
      const clip = parseUnityAnimFile(
        path.join(animDir, f),
        devUpper,
        nodeSet,
        crcMap
      );
      if (!clip) continue;
      if (seenClipNames.has(clip.name)) continue;
      seenClipNames.add(clip.name);
      animations.push(clip);
    }
  }

  // Reparent detached HaloRoot under the leaf animated Bip001_Head bone in bind pose so exported GLBs track head motion natively
  let headBone = null;
  let haloRoot = null;
  rootGroup.traverse((obj) => {
    if (/^Bip001[_ ]Head$/i.test(obj.name || "")) {
      headBone = obj; // overwrite so leaf head bone wins
    }
    if (!haloRoot && /^HaloRoot$/i.test(obj.name || "")) {
      haloRoot = obj;
    }
  });
  if (headBone && haloRoot && haloRoot !== headBone) {
    let alreadyChild = false;
    for (let cur = haloRoot.parent; cur; cur = cur.parent) {
      if (cur === headBone) {
        alreadyChild = true;
        break;
      }
    }
    const haloTracks = animations.some((c) =>
      c.tracks.some((t) => t.name.startsWith(`${sanitizeNodeName(haloRoot.name)}.`))
    );
    if (!alreadyChild && !haloTracks) {
      rootGroup.updateMatrixWorld(true);
      headBone.attach(haloRoot);
      rootGroup.updateMatrixWorld(true);
    }
  }

  const exporter = new GLTFExporter();
  const rawGlbAb = await new Promise((resolve, reject) => {
    exporter.parse(
      rootGroup,
      (res) => resolve(res),
      (err) => reject(err),
      { binary: true, animations }
    );
  });

  const packedGlb = packGlbWithTextures(
    Buffer.from(rawGlbAb),
    matMeta,
    texByLower,
    prebuiltTexBuffers,
    optimizedPngByPath
  );

  // Validate animations against FBX scene & verify packed GLB chunks + Mouth material + PNG offsets + GLTFLoader parse
  const testMixer = new THREE.AnimationMixer(rootGroup);
  if (animations[0]) {
    const act = testMixer.clipAction(animations[0]);
    act.play();
    testMixer.update(0.1);
  }

  const checkJsonLen = packedGlb.readUInt32LE(12);
  const checkGltf = JSON.parse(
    packedGlb.subarray(20, 20 + checkJsonLen).toString("utf8")
  );
  const checkBinStart = 20 + checkJsonLen + 8;
  const checkBinLen = packedGlb.readUInt32LE(20 + checkJsonLen);
  const hasTexturedMat = (checkGltf.materials || []).some(
    (m) => m?.pbrMetallicRoughness?.baseColorTexture?.index !== undefined
  );
  const mouthMat = (checkGltf.materials || []).find((m) =>
    /_Mouth$/i.test(m?.name || "")
  );
  const mouthTexIdx = mouthMat?.pbrMetallicRoughness?.baseColorTexture?.index;
  const mouthImgIdx =
    mouthTexIdx !== undefined ? checkGltf.textures?.[mouthTexIdx]?.source : undefined;
  if (
    !checkGltf.meshes?.length ||
    !checkGltf.images?.length ||
    !checkGltf.animations?.length ||
    !hasTexturedMat ||
    !mouthMat ||
    mouthMat.alphaMode !== "BLEND" ||
    mouthImgIdx === undefined
  ) {
    throw new Error(
      `Invalid GLB for ${item.dev}: meshes=${checkGltf.meshes?.length}, images=${checkGltf.images?.length}, anims=${checkGltf.animations?.length}, hasTexturedMat=${hasTexturedMat}, mouthMat=${mouthMat?.name}(${mouthMat?.alphaMode}, img=${mouthImgIdx})`
    );
  }
  for (const acc of checkGltf.accessors || []) {
    const bv = checkGltf.bufferViews?.[acc.bufferView];
    const cSize = GLTF_COMP_SIZE[acc.componentType] || 0;
    const nComps = GLTF_TYPE_COMPS[acc.type] || 0;
    const bvOff = bv?.byteOffset || 0;
    const accOff = acc.byteOffset || 0;
    const stride = bv?.byteStride || cSize * nComps;
    const endByte = bvOff + accOff + (acc.count > 0 ? (acc.count - 1) * stride + cSize * nComps : 0);
    if (!bv || !cSize || !nComps || endByte > checkBinLen) {
      throw new Error(`Accessor bounds error in ${item.dev}: endByte=${endByte} > binLen=${checkBinLen}`);
    }
    if (cSize === 4 && (bvOff + accOff) % 4 !== 0) {
      throw new Error(`Unaligned FLOAT/UINT32 accessor in ${item.dev}: offset=${bvOff + accOff}`);
    }
  }
  for (const im of checkGltf.images) {
    const bv = checkGltf.bufferViews[im.bufferView];
    if (!bv || bv.byteOffset + bv.byteLength > checkBinLen) {
      throw new Error(`Image bufferView out of range for ${item.dev}: ${im.name}`);
    }
    const sig = packedGlb.readUInt32BE(checkBinStart + bv.byteOffset);
    if (sig !== 0x89504e47) {
      throw new Error(`Invalid PNG signature for ${item.dev}: ${im.name}`);
    }
  }

  // Round-trip parse verification using Three.js GLTFLoader (stripping PNG images for Node DOM-less runtime)
  const testGltfJson = structuredClone(checkGltf);
  delete testGltfJson.images;
  delete testGltfJson.textures;
  delete testGltfJson.samplers;
  for (const m of testGltfJson.materials || []) {
    if (m.pbrMetallicRoughness) delete m.pbrMetallicRoughness.baseColorTexture;
  }
  const testGlbBuf = buildGlbBinary(
    testGltfJson,
    Buffer.from(packedGlb.subarray(checkBinStart, checkBinStart + checkBinLen))
  );
  const testGlbAb = testGlbBuf.buffer.slice(
    testGlbBuf.byteOffset,
    testGlbBuf.byteOffset + testGlbBuf.byteLength
  );
  const parsedGltf = await new Promise((resolve, reject) => {
    new GLTFLoader().parse(testGlbAb, "", resolve, reject);
  });
  if (!parsedGltf?.scene || !(parsedGltf.animations?.length > 0)) {
    throw new Error(`GLTFLoader round-trip check produced empty scene/anims for ${item.dev}`);
  }
  const rtMixer = new THREE.AnimationMixer(parsedGltf.scene);
  rtMixer.clipAction(parsedGltf.animations[0]).play();
  rtMixer.update(0.1);

  fs.mkdirSync(GLB_OUT_DIR, { recursive: true });
  const outPath = path.join(GLB_OUT_DIR, `${item.dev}.glb`);
  fs.writeFileSync(outPath, packedGlb);
  return {
    outPath,
    sizeBytes: packedGlb.length,
    animCount: animations.length,
    mouthTrisCount,
    mouthCropInfo,
  };
}

// AWS SigV4 PutObject to Cloudflare R2
function hmacSha256(key, data) {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function sha256Hex(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function encodeRfc3986Segment(seg) {
  return encodeURIComponent(seg).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

async function uploadToR2(env, objectKey, buffer) {
  const accountId = env.R2_ACCOUNT_ID || "52f28b986abdabac1c366cc76aca2d6f";
  const bucketName = env.R2_BUCKET_NAME || "ba-story-assets";
  const accessKeyId = env.R2_ACCESS_KEY_ID;
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY;
  if (!accessKeyId || !secretAccessKey) {
    throw new Error("R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY missing in .env.local");
  }

  const host = `${accountId}.r2.cloudflarestorage.com`;
  const cleanKey = objectKey.replace(/^\/+/, "");
  const encodedKey = cleanKey.split("/").map(encodeRfc3986Segment).join("/");
  const canonicalUri = `/${encodeRfc3986Segment(bucketName)}/${encodedKey}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(buffer);
  const contentType = "model/gltf-binary";
  const cacheControl = "public, max-age=31536000, immutable";

  const headersObj = {
    "cache-control": cacheControl,
    "content-type": contentType,
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  const signedHeaders = Object.keys(headersObj).sort().join(";");
  const canonicalHeaders = Object.keys(headersObj)
    .sort()
    .map((k) => `${k}:${headersObj[k]}\n`)
    .join("");
  const canonicalRequest = [
    "PUT",
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, "auto");
  const kService = hmacSha256(kRegion, "s3");
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = crypto
    .createHmac("sha256", kSigning)
    .update(stringToSign)
    .digest("hex");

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
    const errText = await res.text().catch(() => "");
    throw new Error(`R2 PUT ${objectKey} failed (${res.status}): ${errText}`);
  }
}

async function main() {
  const env = loadEnvLocal();
  const onlyArg = process.argv.find((a) => a.startsWith("--only="));
  const onlyDevs = onlyArg
    ? new Set(onlyArg.slice(7).split(",").map((s) => s.trim().toUpperCase()).filter(Boolean))
    : null;
  let r2Overrides = {};
  if (onlyDevs && fs.existsSync(OVERRIDES_OUT_PATH)) {
    try {
      r2Overrides = JSON.parse(fs.readFileSync(OVERRIDES_OUT_PATH, "utf8"));
    } catch {
      r2Overrides = {};
    }
  }

  const targets = onlyDevs
    ? TARGET_STUDENTS.filter((s) => onlyDevs.has(s.dev.toUpperCase()))
    : TARGET_STUDENTS;

  for (const item of targets) {
    const extractDir = ensureExtractedDir(item);
    const { outPath, sizeBytes, animCount, mouthTrisCount, mouthCropInfo } =
      await convertCharacterToGlb(item, extractDir);
    const r2Key = `sd-models/v3/${item.dev}.glb`;
    const buf = fs.readFileSync(outPath);
    await uploadToR2(env, r2Key, buf);
    const sizeKB = Math.round(sizeBytes / 1024);
    r2Overrides[String(item.id)] = {
      file: r2Key,
      sizeKB,
      source: "r2",
    };
    console.log(
      `[OK] ${item.id} ${item.name} (${item.dev}) -> ${sizeKB} KB, ${animCount} clips, mouth=${mouthTrisCount}tris (${mouthCropInfo}) -> uploaded R2 ${r2Key}`
    );
  }

  fs.writeFileSync(
    OVERRIDES_OUT_PATH,
    JSON.stringify(r2Overrides, null, 2),
    "utf8"
  );
  console.log(
    `Wrote ${Object.keys(r2Overrides).length} R2 SD entries to ${OVERRIDES_OUT_PATH}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

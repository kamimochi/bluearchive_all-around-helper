import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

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
          if (typeof this.onload === "function") this.onload({ target: this });
          if (typeof this.onloadend === "function") this.onloadend({ target: this });
        })
        .catch((err) => {
          this.error = err;
          if (typeof this.onerror === "function") this.onerror({ target: this, error: err });
        });
    }
  };
}

import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import sharp from "sharp";

const ROOT = process.cwd();
const DEP_BUNDLES_DIR = "C:\\Users\\mochi\\Downloads\\baastun\\baad-windows-x86_64\\DownloadsDep\\AssetBundles";
const STAGE_DIR = path.join(ROOT, "tools_work", "furn_stage");
const EXTRACT_DIR = path.join(ROOT, "tools_work", "furn_extracted");
const GLB_DIR = path.join(ROOT, "tools_work", "furn_glbs");
const AS_BATCH_EXPORT = path.join(ROOT, "tools_work", "as_batch_export", "bin", "AsBatchExport.exe");
const CATALOG_OUT = path.join(ROOT, "src", "lib", "furnitureModelCatalog.json");

const THEME_ALIASES = {
  defaultroom: ["my_defaultroom"],
  momo: ["my_cafe_01"],
  gamecenter: ["my_gamecenter_01"],
  abydosclassroom: ["my_abydosclassroom"],
  ariussummer: ["my_ariussummer"],
  autumnsports: ["my_autumnsports"],
  carrier: ["my_carrier"],
  chocolate: ["my_chocolatecafe"],
  gamedevdept: ["my_gamedevdept"],
  gehennaparty: ["my_gehennaparty"],
  halloween: ["my_halloween"],
  highlander: ["my_highlander"],
  hotsprings: ["my_hotsprings"],
  hyakkiyako: ["my_hyakkiyako"],
  military: ["my_military"],
  millenniumlounge: ["my_millenniumlounge"],
  newyearpath: ["my_newyearpath"],
  odyssey: ["my_odyssey"],
  pool_party: ["my_poolparty", "my_pool_party"],
  seahouse: ["my_seahouse"],
  shanhaijing: ["my_shanhaijing"],
  shoppingmall: ["my_shoppingmall"],
  summer: ["my_summer"],
  sunshineresort: ["my_sunshineresort"],
  teaparty: ["my_teaparty"],
  trinity: ["my_trinity"],
  trinityclassroom: ["my_trinityclassroom"],
  valkyrieacademy: ["my_valkyrieacademy"],
  wildhunt: ["my_wildhunt"],
  trophy: ["trophy", "my_trophy"],
  misc: ["my_event", "my_misc"],
};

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

function weldMeshGeometryExact(geo) {
  if (!geo || geo.index) return;
  const posAttr = geo.attributes?.position;
  if (!posAttr || posAttr.count < 12) return;
  if (geo.morphAttributes && Object.values(geo.morphAttributes).some((arr) => Array.isArray(arr) && arr.length > 0)) return;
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
          if (Number.isNaN(v)) scratch.writeUInt32LE(0x7fc00000, bytePos);
          else scratch.writeFloatLE(v === 0 ? 0 : v, bytePos);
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
  if (keptVerts.length >= Math.floor(vertCount * 0.98)) return;
  for (let aIdx = 0; aIdx < attrNames.length; aIdx++) {
    const attr = attrs[aIdx];
    const sz = attr.itemSize;
    const ArrayCtor = attr.array.constructor;
    const nextArr = new ArrayCtor(keptVerts.length * sz);
    for (let ni = 0; ni < keptVerts.length; ni++) {
      const srcBase = keptVerts[ni] * sz;
      const dstBase = ni * sz;
      for (let c = 0; c < sz; c++) nextArr[dstBase + c] = attr.array[srcBase + c];
    }
    geo.setAttribute(attrNames[aIdx], new THREE.BufferAttribute(nextArr, sz, attr.normalized));
  }
  const IndexCtor = keptVerts.length <= 65535 ? Uint16Array : Uint32Array;
  geo.setIndex(new THREE.BufferAttribute(new IndexCtor(newIndices), 1));
}

function buildGlbBinary(gltf, binBuf) {
  if (gltf.buffers && gltf.buffers[0]) gltf.buffers[0].byteLength = binBuf.length;
  const newJsonBufRaw = Buffer.from(JSON.stringify(gltf), "utf8");
  const jsonPad = (4 - (newJsonBufRaw.length % 4)) % 4;
  const newJsonBuf = jsonPad > 0 ? Buffer.concat([newJsonBufRaw, Buffer.alloc(jsonPad, 0x20)]) : newJsonBufRaw;
  const binPad = (4 - (binBuf.length % 4)) % 4;
  const paddedBin = binPad > 0 ? Buffer.concat([binBuf, Buffer.alloc(binPad, 0)]) : binBuf;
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

function loadMaterialMetaMap(matDir, texDir, extraTexDir = null) {
  const texByLower = new Map();
  const texEntries = [];
  const addDir = (dir) => {
    if (!dir || !fs.existsSync(dir)) return;
    for (const f of fs.readdirSync(dir)) {
      if (!f.toLowerCase().endsWith(".png")) continue;
      const full = path.join(dir, f);
      const base = path.basename(f, ".png").toLowerCase();
      if (!texByLower.has(base)) {
        texByLower.set(base, full);
        texEntries.push({ base, full });
      }
    }
  };
  addDir(texDir);
  addDir(extraTexDir);
  const matMeta = new Map();
  if (fs.existsSync(matDir)) {
    for (const f of fs.readdirSync(matDir)) {
      if (!f.toLowerCase().endsWith(".json")) continue;
      try {
        const j = JSON.parse(fs.readFileSync(path.join(matDir, f), "utf8").replace(/^\uFEFF/, ""));
        const props = j.m_SavedProperties || {};
        const texEnvs = props.m_TexEnvs || {};
        const floats = props.m_Floats || {};
        const colors = props.m_Colors || {};
        const mainTexName = texEnvs._MainTex?.m_Texture?.Name || texEnvs._BaseMap?.m_Texture?.Name || "";
        let texPath = mainTexName ? texByLower.get(mainTexName.toLowerCase()) || null : null;
        if (!texPath && mainTexName) {
          const clean = mainTexName.toLowerCase();
          const partial = texEntries.find((t) => t.base.includes(clean) || clean.includes(t.base));
          if (partial) texPath = partial.full;
        }
        const col = colors._Color || colors._BaseColor || null;
        matMeta.set(path.basename(f, ".json").toLowerCase(), {
          texPath,
          cutoff: floats._Cutoff,
          srcBlend: floats._SrcBlend,
          dstBlend: floats._DstBlend,
          color: col ? [col.R ?? 1, col.G ?? 1, col.B ?? 1, col.A ?? 1] : null,
        });
      } catch {}
    }
  }
  return { matMeta, texByLower, texEntries };
}

async function packFurnitureGlb(rawGlbBuffer, matMeta, texByLower, texEntries) {
  const jsonChunkLen = rawGlbBuffer.readUInt32LE(12);
  const gltf = JSON.parse(rawGlbBuffer.subarray(20, 20 + jsonChunkLen).toString("utf8"));
  const binHeaderOff = 20 + jsonChunkLen;
  const oldBinLen = rawGlbBuffer.readUInt32LE(binHeaderOff);
  const oldBin = Buffer.from(rawGlbBuffer.subarray(binHeaderOff + 8, binHeaderOff + 8 + oldBinLen));
  const padLen = (4 - (oldBin.length % 4)) % 4;
  const binChunks = [oldBin];
  if (padLen > 0) binChunks.push(Buffer.alloc(padLen, 0));
  let curOffset = oldBin.length + padLen;

  gltf.bufferViews = gltf.bufferViews || [];
  gltf.images = [];
  gltf.textures = [];
  gltf.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
  const addedTexIdxByPath = new Map();

  const fallbackTex =
    texEntries.find((t) => !/(mask|norm|nrm|emiss|fx|light|shadow|noise|ramp|grad)/i.test(t.base))?.full ||
    texEntries[0]?.full ||
    null;

  for (const mat of gltf.materials || []) {
    const mName = mat.name || "";
    const mLower = mName.toLowerCase();
    const meta = matMeta.get(mLower) || null;
    let texPath = meta?.texPath || texByLower.get(mLower) || null;
    if (!texPath) {
      const stripped = mLower.replace(/^mat_/, "").replace(/_mat$/, "");
      texPath = texByLower.get(stripped) || texEntries.find((t) => t.base.includes(stripped) && stripped.length >= 4)?.full || null;
    }
    if (!texPath && !meta?.color && fallbackTex && (gltf.materials || []).length <= 4) {
      texPath = fallbackTex;
    }

    let texIdx = null;
    if (texPath && fs.existsSync(texPath)) {
      if (addedTexIdxByPath.has(texPath)) {
        texIdx = addedTexIdxByPath.get(texPath);
      } else {
        const rawPng = fs.readFileSync(texPath);
        let pngBuf = rawPng;
        try {
          const opt = await sharp(rawPng).png({ compressionLevel: 9, palette: false }).toBuffer();
          if (opt.length < rawPng.length) pngBuf = opt;
        } catch {}
        const bvIdx = gltf.bufferViews.length;
        gltf.bufferViews.push({ buffer: 0, byteOffset: curOffset, byteLength: pngBuf.length });
        binChunks.push(pngBuf);
        const p = (4 - (pngBuf.length % 4)) % 4;
        if (p > 0) binChunks.push(Buffer.alloc(p, 0));
        curOffset += pngBuf.length + p;
        const imgIdx = gltf.images.length;
        gltf.images.push({ name: path.basename(texPath, ".png"), bufferView: bvIdx, mimeType: "image/png" });
        texIdx = gltf.textures.length;
        gltf.textures.push({ sampler: 0, source: imgIdx });
        addedTexIdxByPath.set(texPath, texIdx);
      }
    }

    mat.doubleSided = true;
    const baseFactor = texIdx !== null ? [1, 1, 1, 1] : meta?.color || [0.9, 0.9, 0.92, 1];
    mat.pbrMetallicRoughness = {
      baseColorFactor: baseFactor,
      metallicFactor: /trophy|gold|silver|platinum|bronze|metal/i.test(mName) ? 0.35 : 0.05,
      roughnessFactor: /trophy|gold|silver|platinum|bronze|metal/i.test(mName) ? 0.4 : 0.82,
      ...(texIdx !== null ? { baseColorTexture: { index: texIdx } } : {}),
    };
    if (/Alpha|Glass|Window|Transparent/i.test(mName) || (meta && meta.srcBlend === 5 && meta.dstBlend === 10)) {
      mat.alphaMode = "BLEND";
    } else {
      mat.alphaMode = "OPAQUE";
    }
  }

  for (const node of gltf.nodes || []) delete node.extras;
  for (const mesh of gltf.meshes || []) {
    if (mesh.extras && Object.keys(mesh.extras).length === 0) delete mesh.extras;
    for (const prim of mesh.primitives || []) {
      if (prim.extras && Object.keys(prim.extras).length === 0) delete prim.extras;
    }
  }

  return { glb: buildGlbBinary(gltf, Buffer.concat(binChunks)), meshCount: gltf.meshes?.length || 0, imgCount: gltf.images.length };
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

async function uploadToR2(env, objectKey, buffer) {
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
  if (!res.ok) throw new Error(`R2 PUT ${objectKey} failed (${res.status})`);
}

async function main() {
  const env = loadEnvLocal();
  const furnRes = await fetch("https://schaledb.com/data/jp/furniture.min.json");
  const furnData = await furnRes.json();
  const stRes = await fetch("https://schaledb.com/data/jp/students.min.json");
  const stData = await stRes.json();

  const interByFurn = new Map();
  for (const s of Object.values(stData)) {
    const flatIds = (s.FurnitureInteraction?.[0] || []).flat();
    for (const fid of flatIds) {
      const arr = interByFurn.get(fid) || [];
      arr.push(s.Id);
      interByFurn.set(fid, arr);
    }
  }

  const allCafeBundles = fs.readdirSync(DEP_BUNDLES_DIR).filter((x) => x.startsWith("assets-_mx-cafe-") && x.endsWith(".bundle"));
  const commonBundles = allCafeBundles.filter((x) => x.startsWith("assets-_mx-cafe-_mxcommon-"));
  const themeCommonBundles = new Map();
  const bundlesByAssetKey = new Map();
  const prefabKeys = new Map();

  for (const f of allCafeBundles) {
    const cm = f.match(/^assets-_mx-cafe-([^-]+)-_mxcommon-/);
    if (cm) {
      const arr = themeCommonBundles.get(cm[1]) || [];
      arr.push(f);
      themeCommonBundles.set(cm[1], arr);
      continue;
    }
    const m = f.match(/^assets-_mx-cafe-([^-]+)-(.+?)-_mxdependency-(meshes|materials|textures|prefabs)-/);
    if (!m) continue;
    const key = `${m[1]}/${m[2]}`;
    const arr = bundlesByAssetKey.get(key) || [];
    arr.push(f);
    bundlesByAssetKey.set(key, arr);
    if (m[3] === "prefabs") {
      prefabKeys.set(key, { theme: m[1], item: m[2] });
    }
  }

  // Also grab trophy boss-level common bundles like assets-_mx-cafe-trophy-binah-_mxcommon-...
  const subCommonBundles = allCafeBundles.filter((x) => x.includes("-_mxcommon-"));

  // Match SchaleDB furniture items strictly to unique prefab keys
  const furnIdsByKey = new Map();
  const sampleItemByKey = new Map();
  for (const f of Object.values(furnData)) {
    if (["Floor", "Wallpaper", "Background"].includes(f.SubCategory)) continue;
    const ic = (f.Icon || "").toLowerCase();
    if (!ic) continue;
    let hit = null;
    for (const [k, info] of prefabKeys.entries()) {
      const itemL = info.item.toLowerCase();
      const prefixes = THEME_ALIASES[info.theme] || [`my_${info.theme}`];
      if (info.theme === "trophy") {
        if (f.SubCategory === "Trophy" && ic.includes(itemL.replace(/_.*$/, ""))) {
          hit = k;
          break;
        }
        continue;
      }
      if (ic === itemL || (prefixes.some((p) => ic.startsWith(p)) && (ic.endsWith(`_${itemL}`) || ic.endsWith(itemL)))) {
        hit = k;
        break;
      }
    }
    if (!hit) continue;
    const arr = furnIdsByKey.get(hit) || [];
    arr.push(f.Id);
    furnIdsByKey.set(hit, arr);
    if (!sampleItemByKey.has(hit)) {
      sampleItemByKey.set(hit, {
        id: f.Id,
        name: f.Name,
        subCategory: f.SubCategory,
        hasInteraction: interByFurn.has(f.Id),
      });
    } else if (interByFurn.has(f.Id)) {
      sampleItemByKey.get(hit).hasInteraction = true;
    }
  }

  const allKeys = [...furnIdsByKey.keys()].sort((a, b) => {
    const ia = sampleItemByKey.get(a)?.hasInteraction ? 1 : 0;
    const ib = sampleItemByKey.get(b)?.hasInteraction ? 1 : 0;
    return ib - ia || a.localeCompare(b);
  });

  console.log(`Converting ${allKeys.length} unique cafe 3D prefabs (covering ${[...furnIdsByKey.values()].flat().length} furniture items)...`);
  fs.mkdirSync(GLB_DIR, { recursive: true });

  // Pre-extract all theme-level shared Texture2Ds once per theme so sibling variants (e.g. desk_04 -> desk_01 tex) resolve 100%
  const THEME_TEX_ROOT = path.join(ROOT, "tools_work", "furn_theme_tex");
  const neededThemes = [...new Set(allKeys.map((k) => k.split("/")[0]))];
  console.log(`Pre-extracting shared textures for ${neededThemes.length} cafe themes...`);
  for (const theme of neededThemes) {
    const tOut = path.join(THEME_TEX_ROOT, theme);
    const tTexDir = path.join(tOut, "Texture2D");
    if (fs.existsSync(tTexDir) && fs.readdirSync(tTexDir).length > 0) continue;
    const tStage = path.join(STAGE_DIR, `_theme_tex_${theme}`);
    fs.rmSync(tStage, { recursive: true, force: true });
    fs.mkdirSync(tStage, { recursive: true });
    const texBundles = allCafeBundles.filter(
      (b) => (b.startsWith(`assets-_mx-cafe-${theme}-`) || b.startsWith("assets-_mx-cafe-_mxcommon-")) && b.includes("-textures-")
    );
    for (const bf of texBundles) {
      fs.copyFileSync(path.join(DEP_BUNDLES_DIR, bf), path.join(tStage, bf));
    }
    if (texBundles.length > 0) {
      try {
        await execFileAsync(AS_BATCH_EXPORT, [tStage, tOut, "--textures-only"], { timeout: 120000 });
      } catch {}
    }
    fs.rmSync(tStage, { recursive: true, force: true });
  }
  console.log("Theme texture caches ready!");

  const results = {};
  const furnIdToModel = {};
  let okCount = 0;
  let failCount = 0;
  let idx = 0;

  async function worker() {
    while (idx < allKeys.length) {
      const myIdx = idx++;
      const assetKey = allKeys[myIdx];
      const safeKey = assetKey.replace(/[^a-zA-Z0-9_-]/g, "_");
      const [theme, item] = assetKey.split("/");
      const stageDir = path.join(STAGE_DIR, safeKey);
      const extractDir = path.join(EXTRACT_DIR, safeKey);
      try {
        fs.rmSync(stageDir, { recursive: true, force: true });
        fs.mkdirSync(stageDir, { recursive: true });
        const baseItem = item.replace(/_\d+$/, "");
        const siblingMatTex = allCafeBundles.filter(
          (b) =>
            b.startsWith(`assets-_mx-cafe-${theme}-${baseItem}`) &&
            (b.includes("-materials-") || b.includes("-textures-"))
        );
        const needed = new Set([
          ...(bundlesByAssetKey.get(assetKey) || []),
          ...siblingMatTex,
          ...(themeCommonBundles.get(theme) || []),
          ...commonBundles,
          ...subCommonBundles.filter((b) => b.includes(`-${theme}-${item}-_mxcommon-`)),
        ]);
        for (const bf of needed) {
          fs.copyFileSync(path.join(DEP_BUNDLES_DIR, bf), path.join(stageDir, bf));
        }

        fs.rmSync(extractDir, { recursive: true, force: true });
        fs.mkdirSync(extractDir, { recursive: true });
        await execFileAsync(AS_BATCH_EXPORT, [stageDir, extractDir, "--generic"], { timeout: 60000 });

        const animatorDir = path.join(extractDir, "Animator");
        const fbxFiles = fs.existsSync(animatorDir)
          ? fs.readdirSync(animatorDir).filter((f) => f.toLowerCase().endsWith(".fbx"))
          : [];
        if (!fbxFiles.length) throw new Error("No FBX exported");

        const fbxPath = path.join(animatorDir, fbxFiles[0]);
        const fbxBuf = fs.readFileSync(fbxPath);
        const fbxAb = fbxBuf.buffer.slice(fbxBuf.byteOffset, fbxBuf.byteOffset + fbxBuf.byteLength);
        const rootGroup = new FBXLoader().parse(fbxAb, path.dirname(fbxPath) + "/");

        const { matMeta, texByLower, texEntries } = loadMaterialMetaMap(
          path.join(extractDir, "Material"),
          path.join(extractDir, "Texture2D"),
          path.join(THEME_TEX_ROOT, theme, "Texture2D")
        );

        const toRemove = [];
        rootGroup.traverse((obj) => {
          if (obj.isMesh && /^(FX_MESH|OL_|Shadow|Collider|HitBox|Dummy)/i.test(obj.name || "")) {
            toRemove.push(obj);
          }
        });
        for (const rem of toRemove) rem.parent?.remove(rem);

        rootGroup.traverse((obj) => {
          obj.userData = {};
          if (obj.isMesh) {
            if (obj.geometry) obj.geometry.userData = {};
            const uv = obj.geometry?.attributes?.uv;
            if (uv) {
              for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
              uv.needsUpdate = true;
            }
            if (obj.geometry?.attributes?.color) {
              obj.geometry.deleteAttribute("color");
            }
            weldMeshGeometryExact(obj.geometry);
            const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
            const cleanMats = mats.map(
              (m) => new THREE.MeshStandardMaterial({ name: m?.name || "Material", color: 0xffffff, roughness: 0.82, metalness: 0.05 })
            );
            obj.material = Array.isArray(obj.material) ? cleanMats : cleanMats[0];
          }
        });

        const rawGlbAb = await new Promise((resolve, reject) => {
          new GLTFExporter().parse(rootGroup, resolve, reject, { binary: true });
        });
        const { glb, meshCount, imgCount } = await packFurnitureGlb(Buffer.from(rawGlbAb), matMeta, texByLower, texEntries);
        if (!meshCount) throw new Error("Empty GLB meshes");

        const outPath = path.join(GLB_DIR, `${safeKey}.glb`);
        fs.writeFileSync(outPath, glb);

        const r2Key = `furniture-models/v1/${safeKey}.glb`;
        await uploadToR2(env, r2Key, glb);

        const sizeKB = Math.round(glb.length / 1024);
        results[safeKey] = {
          key: safeKey,
          theme,
          item,
          file: r2Key,
          sizeKB,
          imgCount,
          furnitureIds: furnIdsByKey.get(assetKey),
        };
        for (const fid of furnIdsByKey.get(assetKey)) {
          furnIdToModel[String(fid)] = { key: safeKey, file: r2Key, sizeKB };
        }
        okCount++;
        if (okCount % 25 === 0 || okCount <= 5) {
          console.log(`[${okCount}/${allKeys.length}] OK ${safeKey} -> ${sizeKB} KB (imgs=${imgCount})`);
        }
      } catch (err) {
        failCount++;
        if (failCount <= 10) console.warn(`[SKIP] ${assetKey}: ${err.message}`);
      } finally {
        fs.rmSync(stageDir, { recursive: true, force: true });
        fs.rmSync(extractDir, { recursive: true, force: true });
      }
    }
  }

  await Promise.all(Array.from({ length: 4 }, () => worker()));

  fs.writeFileSync(
    CATALOG_OUT,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        modelCount: Object.keys(results).length,
        furnitureCoverageCount: Object.keys(furnIdToModel).length,
        models: results,
        byFurnitureId: furnIdToModel,
      },
      null,
      2
    ),
    "utf8"
  );
  console.log(`Furniture 3D DONE! Models=${okCount} (skipped=${failCount}), Furniture IDs covered=${Object.keys(furnIdToModel).length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

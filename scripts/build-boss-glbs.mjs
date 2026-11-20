import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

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
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import sharp from "sharp";

const ROOT = process.cwd();
const BOSS_BUNDLES_DIR = path.join(ROOT, "tools_work", "boss_bundles", "AssetBundles");
const BOSS_STAGE_DIR = path.join(ROOT, "tools_work", "boss_stage");
const BOSS_EXTRACT_DIR = path.join(ROOT, "tools_work", "boss_extracted");
const BOSS_GLB_DIR = path.join(ROOT, "tools_work", "boss_glbs");
const AS_BATCH_EXPORT = path.join(ROOT, "tools_work", "as_batch_export", "bin", "AsBatchExport.exe");
const CATALOG_OUT = path.join(ROOT, "src", "lib", "bossModelCatalog.json");

const BOSS_TARGETS = [
  // 1. Binah
  { key: "binah", label: "ビナー（通常）", raidDevName: "Binah", prefixes: ["assets-_mx-npcs-binah_original-", "character-binah_original-"] },
  { key: "binah_colour", label: "ビナー（色彩）", raidDevName: "Binah", prefixes: ["assets-_mx-npcs-binah_colour-", "character-binah_colour-"] },

  // 2. Chesed
  { key: "chesed", label: "ケセド（通常）", raidDevName: "Chesed", prefixes: ["assets-_mx-npcs-chesed_original-"] },
  { key: "chesed_colour", label: "ケセド（色彩）", raidDevName: "Chesed", prefixes: ["assets-_mx-npcs-chesed_colour-", "character-chesed_colour-"] },

  // 3. Shiro & Kuro
  { key: "shiro", label: "シロ（通常）", raidDevName: "Shirokuro", prefixes: ["assets-_mx-npcs-shiro_original-"] },
  { key: "shiro_insane", label: "シロ（Insane）", raidDevName: "Shirokuro", prefixes: ["assets-_mx-npcs-shiro_original_insane-", "character-shiro_original_insane-"], sharedAnimPrefixes: ["assets-_mx-npcs-shiro_original-"] },
  { key: "shiro_colour", label: "シロ（色彩）", raidDevName: "Shirokuro", prefixes: ["assets-_mx-npcs-shiro_colour-", "character-shiro_colour-"], sharedAnimPrefixes: ["assets-_mx-npcs-shiro_original-"] },
  { key: "kuro", label: "クロ（通常）", raidDevName: "Shirokuro", prefixes: ["assets-_mx-npcs-kuro_original-"] },
  { key: "kuro_insane", label: "クロ（Insane）", raidDevName: "Shirokuro", prefixes: ["assets-_mx-npcs-kuro_original_insane-", "character-kuro_original_insane-"], sharedAnimPrefixes: ["assets-_mx-npcs-kuro_original-"] },
  { key: "kuro_colour", label: "クロ（色彩）", raidDevName: "Shirokuro", prefixes: ["assets-_mx-npcs-kuro_colour-", "character-kuro_colour-"] },

  // 4. Hieronymus
  { key: "hieronymus", label: "ヒエロニムス（通常）", raidDevName: "Hieronymus", prefixes: ["assets-_mx-npcs-hieronymus_original-"] },
  { key: "hieronymus_insane", label: "ヒエロニムス（Insane）", raidDevName: "Hieronymus", prefixes: ["assets-_mx-npcs-hieronymus_original_insane-", "character-hieronymus_original_insane-"], sharedAnimPrefixes: ["assets-_mx-npcs-hieronymus_original-"] },
  { key: "hieronymus_colour", label: "ヒエロニムス（色彩）", raidDevName: "Hieronymus", prefixes: ["assets-_mx-npcs-hieronymus_colour-", "character-hieronymus_colour-"], sharedAnimPrefixes: ["assets-_mx-npcs-hieronymus_original-"] },

  // 5. KAITEN FX Mk.0 & Kaitenrangers
  { key: "kaitenfx_mk0", label: "KAITEN FX Mk.0（後半）", raidDevName: "KaitenFxMk0", prefixes: ["assets-_mx-npcs-kaitenfx_mk0-"] },
  { key: "kaitenranger_red", label: "カイテンジャー・レッド", raidDevName: "KaitenFxMk0", prefixes: ["assets-_mx-npcs-kaitenranger_red_ar-", "character-kaitenranger_red_ar-"] },
  { key: "kaitenranger_black", label: "カイテンジャー・ブラック", raidDevName: "KaitenFxMk0", prefixes: ["assets-_mx-npcs-kaitenranger_black_hg-", "character-kaitenranger_black_hg-"] },
  { key: "kaitenranger_yellow", label: "カイテンジャー・イエロー", raidDevName: "KaitenFxMk0", prefixes: ["assets-_mx-npcs-kaitenranger_yellow_sr-", "character-kaitenranger_yellow_sr-"] },
  { key: "kaitenranger_green", label: "カイテンジャー・グリーン", raidDevName: "KaitenFxMk0", prefixes: ["assets-_mx-npcs-kaitenranger_green_hmg-", "character-kaitenranger_green_hmg-"] },
  { key: "kaitenranger_pink", label: "カイテンジャー・ピンク", raidDevName: "KaitenFxMk0", prefixes: ["assets-_mx-npcs-kaitenranger_pink_rl-", "character-kaitenranger_pink_rl-"] },

  // 6. Perorozilla
  { key: "perorozilla", label: "ペロロジラ（通常・屋内）", raidDevName: "Perorozilla", prefixes: ["assets-_mx-npcs-perorozilla_original-"] },
  { key: "perorozilla_colour", label: "ペロロジラ（色彩）", raidDevName: "Perorozilla", prefixes: ["assets-_mx-npcs-perorozilla_colour-", "character-perorozilla_colour-"] },

  // 7. HOD
  { key: "hod", label: "ホド（市街地）", raidDevName: "HOD", prefixes: ["assets-_mx-npcs-hod_original-"] },
  { key: "hod_insane", label: "ホド（Insane）", raidDevName: "HOD", prefixes: ["assets-_mx-npcs-hod_original_insane-", "character-hod_original_insane-"], sharedAnimPrefixes: ["assets-_mx-npcs-hod_original-"] },
  { key: "hod_colour", label: "ホド（色彩）", raidDevName: "HOD", prefixes: ["assets-_mx-npcs-hod_colour-", "character-hod_colour-"] },
  { key: "hod_cannon", label: "ホド（侵食タレット砲台）", raidDevName: "HOD", prefixes: ["assets-_mx-npcs-hod_guardtower_cannon-", "character-hod_guardtower_cannon-"] },

  // 8. Goz
  { key: "goz", label: "ゴズ（屋内）", raidDevName: "Goz", prefixes: ["assets-_mx-npcs-goz_original-", "character-goz_original-"] },

  // 9. Gregorius (EN0005)
  { key: "gregorius", label: "グレゴリオ（本体）", raidDevName: "EN0005", prefixes: ["assets-_mx-npcs-en0005_original-", "character-en0005_original-"] },
  { key: "gregorius_choir", label: "聖歌隊（召喚エネミー）", raidDevName: "EN0005", prefixes: ["assets-_mx-npcs-en0005_choir-", "character-en0005_choir-"] },

  // 10. Wakamo HoverCraft
  { key: "wakamo_hovercraft", label: "ワカモ（前半・ホバークラフト）", raidDevName: "RaidHoverCraft", prefixes: ["assets-_mx-npcs-wakamo_hovercraft_original-"] },
  { key: "hovercraft_guided", label: "ホバークラフト（ミサイル誘導装置）", raidDevName: "RaidHoverCraft", prefixes: ["assets-_mx-npcs-hovercraft_missile_guideddevice-", "character-hovercraft_missile_guideddevice-"] },
  { key: "hovercraft_antiairgun", label: "ホバークラフト（対空機銃）", raidDevName: "RaidHoverCraft", prefixes: ["assets-_mx-npcs-hovercraft_missile_antiairgun-", "character-hovercraft_missile_antiairgun-"] },

  // 11. Kurokage (EN0006)
  { key: "kurokage", label: "クロカゲ（本体）", raidDevName: "EN0006", prefixes: ["assets-_mx-npcs-en0006_original-"] },
  { key: "kurokage_soldier", label: "クロカゲ（幽鬼兵）", raidDevName: "EN0006", prefixes: ["assets-_mx-npcs-en0006_soldier-", "character-en0006_soldier-"] },

  // 12. Geburah (EN0010)
  { key: "geburah", label: "ゲブラ（本体）", raidDevName: "EN0010", prefixes: ["assets-_mx-npcs-en0010_original-"] },
  { key: "geburah_heater", label: "ラジエーター（召喚オブジェクト）", raidDevName: "EN0010", prefixes: ["assets-_mx-npcs-en0010_heater-", "character-en0010_heater-"] },
  { key: "geburah_iceprop", label: "氷柱ギミック", raidDevName: "EN0010", prefixes: ["assets-_mx-npcs-en0010_icepprop-", "character-en0010_icepprop-"] },

  // 13. Yesod (EN0013)
  { key: "yesod", label: "イェソド（本体）", raidDevName: "EN0013", prefixes: ["assets-_mx-npcs-en0013_original-"] },
  { key: "yesod_carrier", label: "イェソド（前半キャリアー形態）", raidDevName: "EN0013", prefixes: ["assets-_mx-npcs-en0013_original_carrier-", "character-en0013_original_carrier-"] },
  { key: "yesod_righthand", label: "イェソド（右腕）", raidDevName: "EN0013", prefixes: ["assets-_mx-npcs-en0013_original_righthand-", "character-en0013_original_righthand-"], sharedTexPrefixes: ["assets-_mx-npcs-en0013_original-"] },
  { key: "yesod_drone", label: "支援ドローン（AMAS）", raidDevName: "EN0013", prefixes: ["assets-_mx-npcs-en0013_amas_supportdrone-", "character-en0013_amas_supportdrone-"] },

  // 14. EN0022 (Lunatic)
  { key: "en0022", label: "第1形態（ミサイル蟹）", raidDevName: "EN0022", prefixes: ["assets-_mx-npcs-en0022_original_01-", "character-en0022_original_01-"] },
  { key: "en0022_phase2", label: "第2形態（変異形態）", raidDevName: "EN0022", prefixes: ["assets-_mx-npcs-en0022_original_02-", "character-en0022_original_02-"] },

  // 15. EN0023
  { key: "en0023", label: "悪夢急行（コア本体）", raidDevName: "EN0023", prefixes: ["assets-_mx-npcs-en0023_core-"] },
  { key: "en0023_brakelever", label: "ブレーキレバー", raidDevName: "EN0023", prefixes: ["assets-_mx-npcs-en0023_brakelever-", "character-en0023_brakelever-"] },
  { key: "en0023_ekibendrone", label: "駅弁ドローン", raidDevName: "EN0023", prefixes: ["assets-_mx-npcs-en0023_ekibendrone-", "character-en0023_ekibendrone-"] },
  { key: "en0023_monkey_a1", label: "サル型エネミーA", raidDevName: "EN0023", prefixes: ["assets-_mx-npcs-en0023_monkey_a1-", "character-en0023_monkey_a1-"] },
  { key: "en0023_monkey_b1", label: "サル型エネミーB", raidDevName: "EN0023", prefixes: ["assets-_mx-npcs-en0023_monkey_b1-", "character-en0023_monkey_b1-"] },
  { key: "en0023_monkeybomb", label: "サル爆弾", raidDevName: "EN0023", prefixes: ["assets-_mx-npcs-en0023_monkeybomb-", "character-en0023_monkeybomb-"] },

  // 16. Set (EN0008 - Final Restriction Release)
  { key: "set", label: "第1形態", raidDevName: "EN0008", prefixes: ["assets-_mx-npcs-en0008_original_01-"] },
  { key: "set_phase2", label: "第2形態", raidDevName: "EN0008", prefixes: ["assets-_mx-npcs-en0008_original_02-", "character-en0008_original_02-"], sharedTexPrefixes: ["assets-_mx-npcs-en0008_original_01-"] },
  { key: "set_phase3", label: "第3形態", raidDevName: "EN0008", prefixes: ["assets-_mx-npcs-en0008_original_03-", "character-en0008_original_03-"], sharedTexPrefixes: ["assets-_mx-npcs-en0008_original_01-"] },
  { key: "set_obelisk", label: "オベリスク", raidDevName: "EN0008", prefixes: ["assets-_mx-npcs-en0008_obelisk-", "character-en0008_obelisk-"], sharedTexPrefixes: ["assets-_mx-npcs-en0008_original_01-"] },

  // 17. Chokmah (EN0009)
  { key: "chokmah", label: "コクマー（本体）", raidDevName: "EN0009", prefixes: ["assets-_mx-npcs-en0009_original-"] },
  { key: "chokmah_summoned", label: "コクマー（召喚ドローン）", raidDevName: "EN0009", prefixes: ["assets-_mx-npcs-en0009_summoned-", "character-en0009_summoned-"], sharedTexPrefixes: ["assets-_mx-npcs-en0009_original-"] },

  // 18. Tiphareth (EN0011)
  { key: "tiphareth", label: "第1形態", raidDevName: "EN0011", prefixes: ["assets-_mx-npcs-en0011_original_01-", "character-en0011_original_01-"] },
  { key: "tiphareth_phase3", label: "第3形態", raidDevName: "EN0011", prefixes: ["assets-_mx-npcs-en0011_original_03-", "character-en0011_original_03-"], sharedAnimPrefixes: ["assets-_mx-npcs-en0011_original_01-"] },
];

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

function sanitizeNodeName(name) {
  return String(name || "").replace(/[^a-zA-Z0-9_]/g, "_");
}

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
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildCrc32NodeMap(rootGroup) {
  const crcMap = new Map();
  const segVariants = (seg) => {
    const out = new Set([seg]);
    if (seg.includes("_")) out.add(seg.replace(/_/g, " "));
    return Array.from(out);
  };
  const walk = (node, prefixVariants, depth) => {
    const rawName = node.name || "";
    const sanitized = sanitizeNodeName(rawName);
    if (depth === 0) {
      for (const ch of node.children) {
        walk(ch, [], 1);
        for (const grandCh of ch.children) walk(grandCh, [], 2);
      }
      return;
    }
    const variantsHere = rawName ? segVariants(rawName) : [""];
    const nextPaths = [];
    if (prefixVariants.length === 0) {
      for (const v of variantsHere) nextPaths.push(v);
    } else {
      for (const p of prefixVariants) {
        for (const v of variantsHere) nextPaths.push(`${p}/${v}`);
      }
    }
    if (sanitized) {
      for (const fullPath of nextPaths) {
        const h = crc32Utf8(fullPath);
        if (!crcMap.has(h)) crcMap.set(h, sanitized);
      }
    }
    for (const ch of node.children) walk(ch, nextPaths, depth + 1);
  };
  walk(rootGroup, [], 0);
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
      times.push(t);
      values.push(parseValueFields(vm[1]));
    }
    if (times.length > 0) curves.push({ path: bonePath, times, values });
  }
  return curves;
}

function parseUnityAnimFile(filePath, nodeSet, crcMap) {
  const text = fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
  const nameMatch = text.match(/^\s*m_Name:\s*(.+)$/m);
  const rawName = (nameMatch ? nameMatch[1].trim() : path.basename(filePath, ".anim"));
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
      const sx = v.x ?? 1, sy = v.y ?? 1, sz = v.z ?? 1;
      if (Math.abs(sx - 1) > 0.001 || Math.abs(sy - 1) > 0.001 || Math.abs(sz - 1) > 0.001) isIdentity = false;
      flatVals.push(sx, sy, sz);
    }
    if (isIdentity) continue;
    maxTime = Math.max(maxTime, curve.times[curve.times.length - 1] || 0);
    const track = new THREE.VectorKeyframeTrack(`${nodeName}.scale`, curve.times, flatVals);
    track.optimize();
    tracks.push(track);
  }
  if (tracks.length === 0) return null;
  return new THREE.AnimationClip(rawName, maxTime > 0 ? maxTime : -1, tracks);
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

const GLTF_COMP_SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const GLTF_TYPE_COMPS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

function repackAndDeduplicateGlb(gltf, oldBin) {
  const oldAccessors = gltf.accessors || [];
  const oldBufferViews = gltf.bufferViews || [];
  if (!oldAccessors.length || !oldBufferViews.length) return oldBin;
  if (oldAccessors.some((a) => a.sparse)) return oldBin;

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
        for (const accIdx of Object.values(tgt || {})) meshAccessorSet.add(accIdx);
      }
    }
  }
  for (const anim of gltf.animations || []) {
    for (const samp of anim.samplers || []) {
      if (samp.input !== undefined) animInputAccessorSet.add(samp.input);
    }
  }

  const referencedAccessors = new Set(meshAccessorSet);
  for (const skin of gltf.skins || []) {
    if (skin.inverseBindMatrices !== undefined) referencedAccessors.add(skin.inverseBindMatrices);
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
  const targetedBvRemap = new Map();

  for (const oldBvIdx of Array.from(targetedBvSet).sort((a, b) => a - b)) {
    const bv = oldBufferViews[oldBvIdx];
    const slice = oldBin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + (bv.byteLength || 0));
    const newBvIdx = newBufferViews.length;
    const bvDef = { buffer: 0, byteOffset: curBinOff, byteLength: slice.length };
    if (bv.byteStride !== undefined) bvDef.byteStride = bv.byteStride;
    if (bv.target !== undefined) bvDef.target = bv.target;
    newBufferViews.push(bvDef);
    targetedBvRemap.set(oldBvIdx, newBvIdx);
    newBinChunks.push(slice);
    const pad = (4 - (slice.length % 4)) % 4;
    if (pad > 0) newBinChunks.push(Buffer.alloc(pad, 0));
    curBinOff += slice.length + pad;
  }

  for (const oldAccIdx of referencedAccessors) {
    const acc = oldAccessors[oldAccIdx];
    if (!acc || acc.bufferView === undefined || !targetedBvSet.has(acc.bufferView)) continue;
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

  const sharedChunks = [];
  let sharedRelOff = 0;
  const sliceOffsetByHash = new Map();
  const dedupAccBySig = new Map();
  const pendingUntargeted = [];

  for (const oldAccIdx of Array.from(referencedAccessors).sort((a, b) => a - b)) {
    const acc = oldAccessors[oldAccIdx];
    if (!acc || acc.bufferView === undefined || targetedBvSet.has(acc.bufferView)) continue;
    const bv = oldBufferViews[acc.bufferView];
    const cSize = GLTF_COMP_SIZE[acc.componentType];
    const nComps = GLTF_TYPE_COMPS[acc.type];
    const elemSize = cSize * nComps;
    const bvStart = bv.byteOffset || 0;
    const accStart = acc.byteOffset || 0;
    const stride = bv.byteStride || elemSize;
    let sliceBuf;
    if (stride === elemSize) {
      sliceBuf = Buffer.from(oldBin.subarray(bvStart + accStart, bvStart + accStart + acc.count * elemSize));
    } else {
      sliceBuf = Buffer.allocUnsafe(acc.count * elemSize);
      for (let i = 0; i < acc.count; i++) {
        oldBin.copy(sliceBuf, i * elemSize, bvStart + accStart + i * stride, bvStart + accStart + i * stride + elemSize);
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
    const sig = `${acc.componentType}|${acc.type}|${acc.count}|${acc.normalized ? 1 : 0}|${needsMinMax ? 1 : 0}|${relOff}`;
    let mappedNewIdx = dedupAccBySig.get(sig);
    if (mappedNewIdx === undefined) {
      const accDef = { bufferView: -1, componentType: acc.componentType, count: acc.count, type: acc.type };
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
    newBufferViews.push({ buffer: 0, byteOffset: curBinOff, byteLength: sharedBuf.length });
    newBinChunks.push(sharedBuf);
    const pad = (4 - (sharedBuf.length % 4)) % 4;
    if (pad > 0) newBinChunks.push(Buffer.alloc(pad, 0));
    curBinOff += sharedBuf.length + pad;
    for (const accDef of pendingUntargeted) accDef.bufferView = sharedBvIdx;
  }

  for (const mesh of gltf.meshes || []) {
    if (mesh.extras && Object.keys(mesh.extras).length === 0) delete mesh.extras;
    for (const prim of mesh.primitives || []) {
      if (prim.extras && Object.keys(prim.extras).length === 0) delete prim.extras;
      if (prim.indices !== undefined) prim.indices = accessorRemap[prim.indices];
      for (const attrName of Object.keys(prim.attributes || {})) {
        prim.attributes[attrName] = accessorRemap[prim.attributes[attrName]];
      }
      for (const tgt of prim.targets || []) {
        for (const attrName of Object.keys(tgt || {})) tgt[attrName] = accessorRemap[tgt[attrName]];
      }
    }
  }
  for (const skin of gltf.skins || []) {
    if (skin.inverseBindMatrices !== undefined) skin.inverseBindMatrices = accessorRemap[skin.inverseBindMatrices];
  }
  for (const anim of gltf.animations || []) {
    for (const samp of anim.samplers || []) {
      if (samp.input !== undefined) samp.input = accessorRemap[samp.input];
      if (samp.output !== undefined) samp.output = accessorRemap[samp.output];
    }
  }
  for (const node of gltf.nodes || []) delete node.extras;

  gltf.bufferViews = newBufferViews;
  gltf.accessors = newAccessors;
  return Buffer.concat(newBinChunks);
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

function loadMaterialMetaMap(matDir, texDir, animatorDir) {
  const texByLower = new Map();
  const texEntries = [];
  const registerTexDir = (dirPath) => {
    if (!dirPath || !fs.existsSync(dirPath)) return;
    for (const f of fs.readdirSync(dirPath)) {
      if (!f.toLowerCase().endsWith(".png")) continue;
      const full = path.join(dirPath, f);
      const base = path.basename(f, ".png").toLowerCase();
      if (!texByLower.has(base)) {
        texByLower.set(base, full);
        texEntries.push({ base, full });
      }
    }
  };
  registerTexDir(texDir);
  registerTexDir(animatorDir);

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

function packGlbWithTextures(rawGlbBuffer, matMeta, texByLower, texEntries, optimizedPngByPath) {
  const jsonChunkLen = rawGlbBuffer.readUInt32LE(12);
  const gltf = JSON.parse(rawGlbBuffer.subarray(20, 20 + jsonChunkLen).toString("utf8"));
  const binHeaderOff = 20 + jsonChunkLen;
  const oldBinLen = rawGlbBuffer.readUInt32LE(binHeaderOff);
  const oldBin = rawGlbBuffer.subarray(binHeaderOff + 8, binHeaderOff + 8 + oldBinLen);
  const repackedBaseBin = repackAndDeduplicateGlb(gltf, oldBin);
  const padLen = (4 - (repackedBaseBin.length % 4)) % 4;
  const binChunks = [repackedBaseBin];
  if (padLen > 0) binChunks.push(Buffer.alloc(padLen, 0));
  let curOffset = repackedBaseBin.length + padLen;

  gltf.bufferViews = gltf.bufferViews || [];
  gltf.images = [];
  gltf.textures = [];
  gltf.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
  const addedTexIdxByKey = new Map();

  const isDiffuseCandidate = (base) =>
    !/(mask|norm|nomal|nrm|emiss|fx_tex|^fx_|light|shadow|noise|dissolve|ramp|grad|cloud|flare|temp)/i.test(base);

  const diffuseEntries = texEntries.filter((t) => isDiffuseCandidate(t.base));
  const fallbackTex = diffuseEntries[0]?.full || texEntries[0]?.full || null;

  const findDiffuseMatch = (cleanName) => {
    if (!cleanName) return null;
    if (texByLower.has(cleanName)) return texByLower.get(cleanName);
    const noNum = cleanName.replace(/_\d+$/, "");
    if (noNum !== cleanName && texByLower.has(noNum)) return texByLower.get(noNum);

    // Prefer longest prefix match among diffuse textures
    let best = null;
    let bestLen = 0;
    for (const t of diffuseEntries.length ? diffuseEntries : texEntries) {
      if (
        (cleanName.startsWith(t.base) || t.base.startsWith(cleanName) || (noNum.length >= 4 && t.base.includes(noNum))) &&
        t.base.length >= 4 &&
        t.base.length > bestLen
      ) {
        best = t.full;
        bestLen = t.base.length;
      }
    }
    return best;
  };

  for (const mat of gltf.materials || []) {
    const mName = mat.name || "";
    const mLower = mName.toLowerCase();
    const cleanName = mLower.replace(/\.mat$/, "").replace(/^mat_/, "").replace(/_mat$/, "");
    const meta = matMeta.get(mLower) || matMeta.get(cleanName) || null;
    let texPath = meta?.texPath || findDiffuseMatch(cleanName) || null;
    if (!texPath && fallbackTex && !/(glass|missile|laser|beam)/i.test(cleanName)) {
      texPath = fallbackTex;
    }

    let texIdx = null;
    if (texPath && fs.existsSync(texPath)) {
      if (addedTexIdxByKey.has(texPath)) {
        texIdx = addedTexIdxByKey.get(texPath);
      } else {
        const pngBuf = optimizedPngByPath.get(texPath) || fs.readFileSync(texPath);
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
        addedTexIdxByKey.set(texPath, texIdx);
      }
    }

    mat.doubleSided = true;
    const baseFactor = texIdx !== null ? [1, 1, 1, 1] : meta?.color || [0.85, 0.88, 0.92, 1];
    mat.pbrMetallicRoughness = {
      baseColorFactor: baseFactor,
      metallicFactor: 0.08,
      roughnessFactor: 0.82,
      ...(texIdx !== null ? { baseColorTexture: { index: texIdx } } : {}),
    };
    if (/Alpha|Glass|Wing|Halo/i.test(mName)) {
      mat.alphaMode = meta?.srcBlend === 5 && meta?.dstBlend === 10 ? "BLEND" : "MASK";
      if (mat.alphaMode === "MASK") mat.alphaCutoff = meta?.cutoff ?? 0.35;
    } else if (meta && meta.srcBlend === 5 && meta.dstBlend === 10) {
      mat.alphaMode = "BLEND";
    } else {
      mat.alphaMode = "OPAQUE";
    }
  }

  return buildGlbBinary(gltf, Buffer.concat(binChunks));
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

function selectAllBossAnims(files) {
  const scored = files
    .filter((f) => f.toLowerCase().endsWith(".anim"))
    .filter((f) => !/(cam|camera|_bg|light|shadow|effect|_fx_|^fx_|ui_|cutscene)/i.test(f))
    .map((f) => {
      let p = 0;
      if (/idle|stand|normal_idle/i.test(f)) p += 100;
      if (/appear|intro|battleready/i.test(f)) p += 70;
      if (/attack|exskill|exs|skill|shot|beam/i.test(f)) p += 60;
      if (/groggy|stun|down/i.test(f)) p += 50;
      if (/move|walk|run/i.test(f)) p += 30;
      if (/death|retreat|dead/i.test(f)) p += 20;
      return { f, p };
    })
    .sort((a, b) => b.p - a.p || a.f.localeCompare(b.f));
  return scored.map((x) => x.f);
}

function isAllDefaultMaterialsMesh(mesh) {
  const mats = Array.isArray(mesh.material)
    ? mesh.material
    : mesh.material
      ? [mesh.material]
      : [];
  if (!mats.length) return false;
  return mats.every((m) => /^(__DEFAULT|\d+\s*-\s*Default)$/i.test((m?.name || "").trim()));
}

async function processBoss(target, allBundleFiles, env) {
  const stageDir = path.join(BOSS_STAGE_DIR, target.key);
  const extractDir = path.join(BOSS_EXTRACT_DIR, target.key);
  fs.rmSync(stageDir, { recursive: true, force: true });
  fs.mkdirSync(stageDir, { recursive: true });

  const matchedBundles = new Set(
    allBundleFiles.filter((f) => target.prefixes.some((pre) => f.toLowerCase().startsWith(pre)))
  );
  if (!matchedBundles.size) {
    throw new Error(`No bundles matched for ${target.key}`);
  }
  if (Array.isArray(target.sharedTexPrefixes)) {
    for (const f of allBundleFiles) {
      const fl = f.toLowerCase();
      if (
        target.sharedTexPrefixes.some((pre) => fl.startsWith(pre)) &&
        /-(materials|textures)-/i.test(fl)
      ) {
        matchedBundles.add(f);
      }
    }
  }
  if (Array.isArray(target.sharedAnimPrefixes)) {
    for (const f of allBundleFiles) {
      const fl = f.toLowerCase();
      if (
        target.sharedAnimPrefixes.some((pre) => fl.startsWith(pre)) &&
        /-animationclips-/i.test(fl)
      ) {
        matchedBundles.add(f);
      }
    }
  }
  for (const bf of matchedBundles) {
    fs.copyFileSync(path.join(BOSS_BUNDLES_DIR, bf), path.join(stageDir, bf));
  }

  fs.rmSync(extractDir, { recursive: true, force: true });
  fs.mkdirSync(extractDir, { recursive: true });
  execFileSync(AS_BATCH_EXPORT, [stageDir, extractDir, "--generic"], {
    stdio: "pipe",
    timeout: 120000,
  });

  const animatorDir = path.join(extractDir, "Animator");
  const fbxFiles = fs.existsSync(animatorDir)
    ? fs.readdirSync(animatorDir).filter((f) => f.toLowerCase().endsWith(".fbx"))
    : [];
  if (!fbxFiles.length) throw new Error(`No FBX exported for ${target.key}`);
  const fbxPath = path.join(animatorDir, fbxFiles[0]);

  const fbxBuf = fs.readFileSync(fbxPath);
  const fbxAb = fbxBuf.buffer.slice(fbxBuf.byteOffset, fbxBuf.byteOffset + fbxBuf.byteLength);
  const rootGroup = new FBXLoader().parse(fbxAb, path.dirname(fbxPath) + "/");

  const { matMeta, texByLower, texEntries } = loadMaterialMetaMap(
    path.join(extractDir, "Material"),
    path.join(extractDir, "Texture2D"),
    animatorDir
  );

  // Precise mesh cleanup (NEVER strip *_Outline since Chokmah/Yesod/Kuro/Kurokage depend on them)
  const hardRemove = [];
  const defaultMatMeshes = [];
  const allMeshes = [];
  const nodeSet = new Set();
  rootGroup.traverse((obj) => {
    if (obj.name) nodeSet.add(sanitizeNodeName(obj.name));
    if (obj.isMesh) {
      allMeshes.push(obj);
      const name = obj.name || "";
      if (
        /^(FX_MESH|OL_|Siluette|Shadow|Collider|HitBox|Dummy)/i.test(name) ||
        /(_Destroy_?Parts|_destroy_(arm|shield|spine|part))/i.test(name) ||
        /Perorozilla.*_Emotion_/i.test(name) ||
        /^Quad$/i.test(name)
      ) {
        hardRemove.push(obj);
      } else if (isAllDefaultMaterialsMesh(obj)) {
        defaultMatMeshes.push(obj);
      }
    }
  });
  if (allMeshes.length > hardRemove.length) {
    for (const rem of hardRemove) rem.parent?.remove(rem);
  } else {
    // Fallback: keep all if hardRemove would strip the entire model
    hardRemove.length = 0;
  }
  // Only remove untextured default placeholder meshes when at least 1 real textured mesh remains
  const remainingAfterHard = allMeshes.length - hardRemove.length;
  if (defaultMatMeshes.length > 0 && remainingAfterHard > defaultMatMeshes.length) {
    for (const rem of defaultMatMeshes) rem.parent?.remove(rem);
  }

  rootGroup.traverse((obj) => {
    obj.userData = {};
    if (obj.isMesh) {
      if (obj.geometry) obj.geometry.userData = {};
      if (obj.geometry?.attributes?.color) {
        obj.geometry.deleteAttribute("color");
      }
      const uv = obj.geometry?.attributes?.uv;
      if (uv) {
        for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
        uv.needsUpdate = true;
      }
      weldMeshGeometryExact(obj.geometry);
      const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
      const cleanMats = mats.map(
        (m) => new THREE.MeshStandardMaterial({ name: m?.name || "Material", color: 0xffffff, roughness: 0.82, metalness: 0.08 })
      );
      obj.material = Array.isArray(obj.material) ? cleanMats : cleanMats[0];
    }
  });

  // Optimize candidate PNGs losslessly
  const optimizedPngByPath = new Map();
  for (const { full } of texEntries) {
    const rawBuf = fs.readFileSync(full);
    try {
      const optBuf = await sharp(rawBuf).png({ compressionLevel: 9, palette: false, effort: 9 }).toBuffer();
      optimizedPngByPath.set(full, optBuf.length < rawBuf.length ? optBuf : rawBuf);
    } catch {
      optimizedPngByPath.set(full, rawBuf);
    }
  }

  // Parse ALL valid boss animations (no 10-clip cap)
  const crcMap = buildCrc32NodeMap(rootGroup);
  const animDir = path.join(extractDir, "AnimationClip");
  const animations = [];
  const seenAnimNames = new Set();
  if (fs.existsSync(animDir)) {
    const animFiles = selectAllBossAnims(fs.readdirSync(animDir));
    for (const f of animFiles) {
      const clip = parseUnityAnimFile(path.join(animDir, f), nodeSet, crcMap);
      if (!clip || seenAnimNames.has(clip.name)) continue;
      seenAnimNames.add(clip.name);
      animations.push(clip);
    }
  }

  const rawGlbAb = await new Promise((resolve, reject) => {
    new GLTFExporter().parse(rootGroup, resolve, reject, { binary: true, animations });
  });
  const packedGlb = packGlbWithTextures(Buffer.from(rawGlbAb), matMeta, texByLower, texEntries, optimizedPngByPath);

  // Round-trip verify with GLTFLoader (strip PNGs for Node DOM-less runtime)
  const checkJsonLen = packedGlb.readUInt32LE(12);
  const checkGltf = JSON.parse(packedGlb.subarray(20, 20 + checkJsonLen).toString("utf8"));
  const checkBinStart = 20 + checkJsonLen + 8;
  const checkBinLen = packedGlb.readUInt32LE(20 + checkJsonLen);
  if (!checkGltf.meshes?.length) throw new Error(`No meshes in GLB for ${target.key}`);

  const testGltfJson = structuredClone(checkGltf);
  delete testGltfJson.images;
  delete testGltfJson.textures;
  delete testGltfJson.samplers;
  for (const m of testGltfJson.materials || []) {
    if (m.pbrMetallicRoughness) delete m.pbrMetallicRoughness.baseColorTexture;
  }
  const testGlbBuf = buildGlbBinary(testGltfJson, Buffer.from(packedGlb.subarray(checkBinStart, checkBinStart + checkBinLen)));
  const testAb = testGlbBuf.buffer.slice(testGlbBuf.byteOffset, testGlbBuf.byteOffset + testGlbBuf.byteLength);
  const parsed = await new Promise((resolve, reject) => new GLTFLoader().parse(testAb, "", resolve, reject));
  if (!parsed?.scene) throw new Error(`GLTFLoader failed for ${target.key}`);

  fs.mkdirSync(BOSS_GLB_DIR, { recursive: true });
  const outPath = path.join(BOSS_GLB_DIR, `${target.key}.glb`);
  fs.writeFileSync(outPath, packedGlb);

  const r2Key = `boss-models/v2/${target.key}.glb`;
  await uploadToR2(env, r2Key, packedGlb);

  const sizeKB = Math.round(packedGlb.length / 1024);
  console.log(
    `[OK] ${target.key.padEnd(18)} (${target.label}) -> ${sizeKB} KB, meshes=${checkGltf.meshes.length}, imgs=${checkGltf.images?.length || 0}, anims=${animations.length} -> R2 ${r2Key}`
  );
  return {
    key: target.key,
    label: target.label,
    raidDevName: target.raidDevName,
    file: r2Key,
    sizeKB,
    animCount: animations.length,
    imageCount: checkGltf.images?.length || 0,
  };
}

async function main() {
  const env = loadEnvLocal();
  const allBundleFiles = fs.readdirSync(BOSS_BUNDLES_DIR).filter((f) => f.endsWith(".bundle"));
  const onlyArg = process.argv.find((a) => a.startsWith("--only="));
  const onlySet = onlyArg ? new Set(onlyArg.slice(7).split(",").map((s) => s.trim()).filter(Boolean)) : null;

  let existingMap = new Map();
  if (onlySet && fs.existsSync(CATALOG_OUT)) {
    const prev = JSON.parse(fs.readFileSync(CATALOG_OUT, "utf8"));
    for (const m of prev.models || []) existingMap.set(m.key, m);
  }

  const runTargets = onlySet ? BOSS_TARGETS.filter((t) => onlySet.has(t.key)) : BOSS_TARGETS;
  const failures = [];

  for (const target of runTargets) {
    try {
      const entry = await processBoss(target, allBundleFiles, env);
      existingMap.set(entry.key, entry);
    } catch (err) {
      console.error(`[FAIL] ${target.key} (${target.label}): ${err.message}`);
      failures.push({ key: target.key, error: err.message });
    }
  }

  const results = BOSS_TARGETS.map((t) => existingMap.get(t.key)).filter(Boolean);
  fs.writeFileSync(CATALOG_OUT, JSON.stringify({ generatedAt: new Date().toISOString(), models: results }, null, 2), "utf8");
  console.log(`Done! Catalog total: ${results.length}/${BOSS_TARGETS.length}, Run failed: ${failures.length}`);
  if (failures.length) console.log("Failures:", failures);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

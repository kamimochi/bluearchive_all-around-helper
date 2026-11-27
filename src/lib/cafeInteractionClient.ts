import * as THREE from "three";
import { R2_PUBLIC_BASE_URL } from "@/lib/r2Assets";
import { fetchCachedJson } from "@/lib/clientDataCache";

export interface CafeParticipantMeta {
  studentId: number;
  name: string;
  modelFile: string;
  modelSource?: "r2" | "github";
  reqCodes: number[];
  clipNames: string[];
  embeddedClipNames?: string[];
  defaultGroupClip: string | null;
  defaultSoloClip: string | null;
}

export interface CafeFurnitureMeta {
  id: number;
  name: string;
  icon: string;
  modelFile: string;
  packKey: string;
  isMultiStudent: boolean;
  requiresFullGroup: boolean;
  furnitureClipNames: string[];
  defaultGroupFurnitureClip: string | null;
  participants: CafeParticipantMeta[];
}

export interface CafeInteractionsCatalog {
  generatedAt: string;
  furnitureCount: number;
  studentCount: number;
  byFurnitureId: Record<string, CafeFurnitureMeta>;
  byStudentId: Record<string, number[]>;
}

export interface SerializedTrackJson {
  name: string;
  type: string;
  times: number[];
  values: number[];
}

export interface SerializedClipJson {
  name: string;
  duration: number;
  tracks: SerializedTrackJson[];
}

export interface CafeInteractionPack {
  furnitureId: number;
  furnitureName: string;
  furnitureModelFile: string;
  furnitureClips: SerializedClipJson[];
  studentClipsByStudentId: Record<string, SerializedClipJson[]>;
}

let catalogPromise: Promise<CafeInteractionsCatalog | null> | null = null;
const packPromiseCache = new Map<string, Promise<CafeInteractionPack | null>>();
const MAX_GLB_CACHE = 16;
const glbArrayBufferCache = new Map<string, Promise<ArrayBuffer>>();

export function fetchCachedGlbArrayBuffer(url: string): Promise<ArrayBuffer> {
  const existing = glbArrayBufferCache.get(url);
  if (existing) {
    glbArrayBufferCache.delete(url);
    glbArrayBufferCache.set(url, existing);
    return existing;
  }
  if (glbArrayBufferCache.size >= MAX_GLB_CACHE) {
    const oldest = glbArrayBufferCache.keys().next().value;
    if (oldest) glbArrayBufferCache.delete(oldest);
  }
  const p = fetch(url).then(async (res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.arrayBuffer();
  });
  p.catch(() => {
    if (glbArrayBufferCache.get(url) === p) glbArrayBufferCache.delete(url);
  });
  glbArrayBufferCache.set(url, p);
  return p;
}

export function prepareSdStudentMaterials(
  root: THREE.Object3D,
  maxAnisotropy: number
): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false;
    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
      ? [mesh.material]
      : [];
    for (const mat of mats) {
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.metalness = Math.min(mat.metalness ?? 0, 0.08);
        mat.roughness = Math.max(mat.roughness ?? 0.85, 0.82);
        for (const tex of [mat.map, mat.emissiveMap, mat.normalMap, mat.roughnessMap]) {
          if (tex) {
            tex.anisotropy = maxAnisotropy;
            tex.needsUpdate = true;
          }
        }
        mat.needsUpdate = true;
      }
    }
  });
}

export function fetchCafeInteractionsCatalog(): Promise<CafeInteractionsCatalog | null> {
  if (!catalogPromise) {
    catalogPromise = fetchCachedJson<CafeInteractionsCatalog>(
      "/data/cafeInteractionsCatalog.json"
    );
  }
  return catalogPromise;
}

export function fetchCafeInteractionPack(
  packKey: string
): Promise<CafeInteractionPack | null> {
  const cleanKey = packKey.replace(/^\/+/, "");
  const hit = packPromiseCache.get(cleanKey);
  if (hit) return hit;
  const p = fetch(`${R2_PUBLIC_BASE_URL}/${cleanKey}`)
    .then((res) => (res.ok ? (res.json() as Promise<CafeInteractionPack>) : null))
    .catch(() => null);
  packPromiseCache.set(cleanKey, p);
  return p;
}

export function getFurnitureModelGlbUrl(modelFile: string): string {
  return `${R2_PUBLIC_BASE_URL}/${modelFile.replace(/^\/+/, "")}`;
}

export function deserializeAnimationClip(
  json: SerializedClipJson
): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];
  for (const t of json.tracks || []) {
    if (t.type === "quaternion") {
      tracks.push(new THREE.QuaternionKeyframeTrack(t.name, t.times, t.values));
    } else if (t.type === "vector") {
      tracks.push(new THREE.VectorKeyframeTrack(t.name, t.times, t.values));
    } else if (t.type === "bool" || t.type === "boolean") {
      tracks.push(
        new THREE.BooleanKeyframeTrack(
          t.name,
          t.times,
          (t.values || []).map((v) => Boolean(v))
        )
      );
    }
  }
  return new THREE.AnimationClip(
    json.name,
    json.duration > 0 ? json.duration : -1,
    tracks
  );
}

/**
 * Merges `.visible` BooleanKeyframeTracks from `sourceClip` into `targetClip`
 * without duplicating existing tracks. Returns true if any track was merged.
 */
export function mergeVisibilityTracksIntoClip(
  targetClip: THREE.AnimationClip,
  sourceClip: THREE.AnimationClip
): boolean {
  const existing = new Set(targetClip.tracks.map((t) => t.name));
  let added = false;
  for (const t of sourceClip.tracks) {
    if (t.name.endsWith(".visible") && !existing.has(t.name)) {
      targetClip.tracks.push(t);
      existing.add(t.name);
      added = true;
    }
  }
  return added;
}

/**
 * Restores baseline visibility on any node animated by a `.visible` track in `clips`
 * before activating a new clip (so visibility changes do not leak across clips).
 */
export function resetClipVisibilityTracks(
  root: THREE.Object3D,
  clips: THREE.AnimationClip[]
): void {
  const targetNames = new Set<string>();
  for (const c of clips) {
    for (const t of c.tracks) {
      if (t.name.endsWith(".visible")) {
        const nodeName = t.name.slice(0, -".visible".length);
        if (nodeName) targetNames.add(nodeName);
      }
    }
  }
  if (targetNames.size === 0) return;

  root.traverse((obj) => {
    const raw = obj.name || "";
    const sanitized = THREE.PropertyBinding.sanitizeNodeName(raw);
    if (!targetNames.has(raw) && !targetNames.has(sanitized)) return;
    if (obj.userData.__baseVisible === undefined) {
      obj.userData.__baseVisible = obj.visible;
    } else {
      obj.visible = Boolean(obj.userData.__baseVisible);
    }
  });
}

/**
 * Apply the same lighting/material cleanup used in Asset3dViewer so 3D furniture
 * renders bright and vivid inside SdModelViewer alongside SD students.
 */
export function prepareFurnitureMaterials(
  root: THREE.Object3D,
  animatedVisibleNames?: Set<string>
): void {
  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const nameCandidate = `${mesh.name || ""} ${mesh.parent?.name || ""}`;
    if (
      /^(OL_|Shadow|Collider|HitBox|Dummy)/i.test(mesh.name || "") ||
      /(?:^|\s)[^\s]*_(cover|hole)(?:\s|$)/i.test(nameCandidate)
    ) {
      mesh.visible = false;
      return;
    }
    const isFxMesh = /^FX_MESH/i.test(mesh.name || "");
    if (isFxMesh) {
      const sanitized = THREE.PropertyBinding.sanitizeNodeName(mesh.name || "");
      mesh.visible = Boolean(
        animatedVisibleNames &&
          (animatedVisibleNames.has(mesh.name || "") ||
            animatedVisibleNames.has(sanitized))
      );
    }
    mesh.frustumCulled = false;
    if (mesh.geometry?.attributes?.color) {
      mesh.geometry.deleteAttribute("color");
    }
    const mats = Array.isArray(mesh.material)
      ? (mesh.material as THREE.Material[])
      : [mesh.material as THREE.Material];
    for (const m of mats) {
      if (!m) continue;
      if ("vertexColors" in m && m.vertexColors) {
        m.vertexColors = false;
      }
      if ("metalness" in m) {
        const std = m as THREE.MeshStandardMaterial;
        std.metalness = Math.min(std.metalness ?? 0.05, 0.08);
      }
      if ("roughness" in m) {
        const std = m as THREE.MeshStandardMaterial;
        std.roughness = Math.max(std.roughness ?? 0.85, 0.84);
      }
      const map = (m as THREE.MeshStandardMaterial).map;
      if (map) {
        map.colorSpace = THREE.SRGBColorSpace;
        map.needsUpdate = true;
      }
      m.needsUpdate = true;
    }
  });
}

/**
 * Pick the furniture AnimationClip matching the active student motion and group/solo mode.
 */
export function pickMatchingFurnitureClip(
  studentClipName: string,
  furnMeta: CafeFurnitureMeta,
  furnClips: THREE.AnimationClip[],
  mode: "all" | "solo"
): THREE.AnimationClip | null {
  if (!furnClips.length) return null;

  // Match explicit slot suffix (_01, _02, _03, _Idle, _01_Idle) from student clip
  const sufMatch = studentClipName.match(/(_\d{2}(?:_Idle)?|_Idle)$/i);
  if (sufMatch) {
    const suf = sufMatch[1].toLowerCase();
    const bySuf = furnClips.find((c) => c.name.toLowerCase().endsWith(suf));
    if (bySuf) return bySuf;
  }

  // Hockey / Hockey1 / Hockey2 -> furniture idle or main loop
  if (/hockey(\d)/i.test(studentClipName)) {
    const num = studentClipName.match(/hockey(\d)/i)?.[1];
    const byNum = num
      ? furnClips.find((c) => c.name.toLowerCase().endsWith(`_${num}`) || c.name.toLowerCase().endsWith(`_0${num}`))
      : null;
    if (byNum) return byNum;
  }

  if (mode === "all" && furnMeta.defaultGroupFurnitureClip) {
    const byGrp = furnClips.find(
      (c) => c.name === furnMeta.defaultGroupFurnitureClip
    );
    if (byGrp) return byGrp;
  }

  return (
    furnClips.find((c) => !/idle$/i.test(c.name)) ||
    furnClips[0] ||
    null
  );
}

/**
 * Format a concise Japanese label for an injected Cafe furniture clip.
 */
export function formatCafeFurnitureClipLabel(
  rawName: string,
  furnitureName: string,
  isSolo: boolean,
  isGroup: boolean,
  hasBothSoloAndGroup: boolean
): string {
  const shortFurn =
    furnitureName.length > 14 ? `${furnitureName.slice(0, 13)}…` : furnitureName;
  if (hasBothSoloAndGroup) {
    if (isGroup && !isSolo) return `[家具] ${shortFurn} (全員)`;
    if (isSolo && !isGroup) return `[家具] ${shortFurn} (単体)`;
  }
  const sufMatch = rawName.match(/_(\d{2}|Idle)$/i);
  if (sufMatch && sufMatch[1] !== "01") {
    return `[家具] ${shortFurn} (${sufMatch[1]})`;
  }
  return `[家具] ${shortFurn}`;
}

import * as THREE from "three";

export type SdBodyVariantMode = "auto" | "body01" | "body02";

function isDescendantOf(obj: THREE.Object3D, ancestor: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj.parent;
  while (cur) {
    if (cur === ancestor) return true;
    cur = cur.parent;
  }
  return false;
}

function getLogicalMeshName(obj: THREE.Object3D): string {
  const raw = obj.name || "";
  if (/^mesh_\d+(_\d+)?$/i.test(raw) && obj.parent?.name) {
    return obj.parent.name;
  }
  return raw;
}

/**
 * Checks whether a model contains dual body outfits (e.g. Tsumugi CH0252 uniform Body01 vs stage Body02).
 */
export function hasDualBodyOutfits(model: THREE.Object3D): boolean {
  let hasBody01 = false;
  let hasBody02 = false;
  model.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh) return;
    const name = getLogicalMeshName(m);
    if (/_Body01_Mesh$/i.test(name)) hasBody01 = true;
    if (/_Body02_Mesh$/i.test(name)) hasBody02 = true;
  });
  return hasBody01 && hasBody02;
}

/**
 * Reparents a detached HaloRoot (or rigid *_Halo mesh) under the animated Bip001_Head bone
 * while preserving its exact world-space bind pose offset.
 * MUST be called in bind pose BEFORE AnimationMixer plays or updates any clip.
 */
export function attachDetachedHaloToHead(
  model: THREE.Object3D,
  clips?: THREE.AnimationClip[]
): boolean {
  let headBone: THREE.Object3D | null =
    model.getObjectByName("Bip001_Head") || model.getObjectByName("Bip001 Head") || null;

  if (!headBone) {
    model.traverse((obj) => {
      if (!headBone && /^Bip001[_ ]Head$/i.test(obj.name || "")) {
        headBone = obj;
      }
    });
  }
  if (!headBone) return false;

  let haloNode: THREE.Object3D | null = model.getObjectByName("HaloRoot") || null;
  if (!haloNode) {
    model.traverse((obj) => {
      if (!haloNode && /^HaloRoot$/i.test(obj.name || "")) {
        haloNode = obj;
      }
    });
  }
  if (!haloNode) {
    model.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!haloNode && m.isMesh && !(m as THREE.SkinnedMesh).isSkinnedMesh && /_Halo$/i.test(m.name || "")) {
        haloNode = m;
      }
    });
  }
  if (!haloNode || haloNode === headBone) return false;
  if (isDescendantOf(haloNode, headBone)) return false;

  // Never reparent skinned meshes (their world position is driven by bones, not node parent)
  let containsSkinned = false;
  haloNode.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) containsSkinned = true;
  });
  if (containsSkinned) return false;

  // Do not override halos that already have dedicated animation tracks targeting HaloRoot
  const prefix = `${haloNode.name}.`;
  const hasDedicatedTracks = (clips || []).some((clip) =>
    clip.tracks.some((t) => t.name.startsWith(prefix))
  );
  if (hasDedicatedTracks) return false;

  model.updateMatrixWorld(true);
  headBone.attach(haloNode);
  model.updateMatrixWorld(true);
  return true;
}

/**
 * Controls visibility of conditional sub-meshes such as combat shields, Cafe-hidden weapons/props,
 * dual outfits (Tsumugi CH0252 Body01 vs Body02), overlapping alternate face swaps, and untextured
 * __DEFAULT placeholder summons.
 */
export function applyClipPropVisibility(
  model: THREE.Object3D,
  clip: THREE.AnimationClip | null | undefined,
  bodyVariantMode: SdBodyVariantMode = "auto"
) {
  const trackNames = (clip?.tracks || []).map((t) => t.name.toLowerCase());
  const clipName = String(clip?.name || "");
  const cleanClipName = clipName.replace(/^\d+_/, "");
  const hasShieldTrack = trackNames.some((n) => n.includes("shield"));
  const hasVisibleWeaponScaleTrack = (clip?.tracks || []).some((t) => {
    const tName = t.name.toLowerCase();
    if (!tName.includes("weapon") || !tName.endsWith(".scale")) return false;
    const vals = (t as THREE.KeyframeTrack).values;
    if (!vals || vals.length === 0) return false;
    for (let i = 0; i < vals.length; i++) {
      if (Math.abs(vals[i]) > 0.05) return true;
    }
    return false;
  });
  const isCafeClip =
    Boolean((clip as { __furnId?: number } | null)?.__furnId) ||
    /(?:^|_)(?:Cafe|Rearrange|my_)/i.test(cleanClipName);

  const dualBody = hasDualBodyOutfits(model);
  let hasFace01 = false;
  model.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && /_Face01_Mesh$/i.test(getLogicalMeshName(m))) {
      hasFace01 = true;
    }
  });

  const useBody02 =
    bodyVariantMode === "body02"
      ? true
      : bodyVariantMode === "body01"
        ? false
        : /(metalstage|exs_cutin|^exs$)/i.test(cleanClipName);

  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mName = getLogicalMeshName(mesh);

    if (/shield_weapon/i.test(mName)) {
      mesh.visible = hasShieldTrack;
      return;
    }

    if (dualBody) {
      if (/_Body01_Mesh$/i.test(mName)) {
        mesh.visible = !useBody02;
        return;
      }
      if (/_Body02_Mesh$/i.test(mName)) {
        mesh.visible = useBody02;
        return;
      }
      if (/^CH0252_(Stage|Guitar)_Mesh$/i.test(mName)) {
        mesh.visible = useBody02;
        return;
      }
    }

    if (hasFace01 && /_Face0[2-9]_Mesh$/i.test(mName)) {
      mesh.visible = false;
      return;
    }

    if (/^SM\d+_/i.test(mName)) {
      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : mesh.material
          ? [mesh.material]
          : [];
      const allDefault =
        mats.length > 0 && mats.every((mat) => (mat?.name || "").trim() === "__DEFAULT");
      if (allDefault && !trackNames.some((n) => n.includes(mName.toLowerCase()))) {
        mesh.visible = false;
        return;
      }
    }

    if (
      isCafeClip &&
      !hasVisibleWeaponScaleTrack &&
      /_(Weapon(?:_\d+)?|Bag_Prop_Outline|Sword_Prop_Outline)$/i.test(mName)
    ) {
      mesh.visible = false;
      return;
    }

    mesh.visible = true;
  });
}

/**
 * Computes a world-space bounding box strictly over visible meshes so hidden
 * props/stages/summons never shift camera centering or floor grounding.
 */
export function computeVisibleBoundingBox(model: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  model.updateMatrixWorld(true);
  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    box.expandByObject(mesh, true);
  });
  return box.isEmpty() ? new THREE.Box3().setFromObject(model) : box;
}

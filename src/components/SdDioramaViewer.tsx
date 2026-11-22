"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { getSdModelGlbUrl } from "@/lib/sdModelUrl";
import { toR2AssetUrl } from "@/lib/r2Assets";
import { applyClipPropVisibility, attachDetachedHaloToHead, computeVisibleBoundingBox } from "@/lib/sdModelHelpers";
import { shouldIgnoreSpaceShortcut } from "@/lib/sdMotionSequences";
import type {
  DioramaActorPreset,
  DioramaCutPreset,
  DioramaScenePreset,
} from "@/lib/sdDioramaScenes";
import {
  Pause,
  Play,
  RotateCcw,
  RefreshCw,
  Image as ImageIcon,
  SlidersHorizontal,
  Sparkles,
  Copy,
  Check,
  Zap,
  ChevronDown,
  ChevronUp,
  Film,
  Link2,
} from "lucide-react";

const MAX_GLB_BUFFER_CACHE = 6;
const glbArrayBufferCache = new Map<string, Promise<ArrayBuffer>>();

function fetchCachedGlbBuffer(modelFile: string): Promise<ArrayBuffer> {
  const existing = glbArrayBufferCache.get(modelFile);
  if (existing) {
    // Refresh LRU order on cache hit
    glbArrayBufferCache.delete(modelFile);
    glbArrayBufferCache.set(modelFile, existing);
    return existing;
  }
  if (glbArrayBufferCache.size >= MAX_GLB_BUFFER_CACHE) {
    const oldest = glbArrayBufferCache.keys().next().value;
    if (oldest) glbArrayBufferCache.delete(oldest);
  }
  const promise = fetch(getSdModelGlbUrl(modelFile)).then(async (res) => {
    if (!res.ok) throw new Error(`${modelFile}: HTTP ${res.status}`);
    return res.arrayBuffer();
  });
  promise.catch(() => {
    if (glbArrayBufferCache.get(modelFile) === promise) {
      glbArrayBufferCache.delete(modelFile);
    }
  });
  glbArrayBufferCache.set(modelFile, promise);
  return promise;
}

function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
      ? [mesh.material]
      : [];
    for (const mat of mats) {
      if (!mat) continue;
      for (const val of Object.values(mat)) {
        if (val && typeof val === "object" && (val as THREE.Texture).isTexture) {
          (val as THREE.Texture).dispose();
        }
      }
      mat.dispose();
    }
  });
}

function buildDioramaFloor(theme: "tactical" | "studio" | "cafe"): THREE.Group {
  const group = new THREE.Group();
  const isTactical = theme === "tactical";
  const isCafe = theme === "cafe";

  const discGeo = new THREE.CircleGeometry(2.6, 56);
  const discMat = new THREE.MeshBasicMaterial({
    color: isTactical ? 0x0f172a : isCafe ? 0xf5e6d3 : 0xe0f2fe,
    transparent: true,
    opacity: isTactical ? 0.68 : 0.82,
  });
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = -0.005;
  group.add(disc);

  const ringGeo = new THREE.RingGeometry(2.5, 2.58, 56);
  const ringMat = new THREE.MeshBasicMaterial({
    color: isTactical ? 0x38bdf8 : isCafe ? 0xd9b382 : 0x00aeef,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -0.003;
  group.add(ring);

  const grid = new THREE.GridHelper(
    4.6,
    18,
    isTactical ? 0x0ea5e9 : isCafe ? 0xd4b996 : 0x7dd3fc,
    isTactical ? 0x1e3a5f : isCafe ? 0xe7d6bd : 0xcce8fa
  );
  grid.position.y = -0.004;
  group.add(grid);

  return group;
}

function buildClashFxGroup(): THREE.Group {
  const fx = new THREE.Group();
  // Lightweight geometric shockwave rings & tracer beams in the center clash zone
  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.34, 32),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
    })
  );
  outerRing.position.set(0, 0.45, 0);
  outerRing.rotation.y = Math.PI / 2;
  fx.add(outerRing);

  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.12, 0.17, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    })
  );
  innerRing.position.set(0, 0.45, 0);
  innerRing.rotation.y = Math.PI / 2;
  fx.add(innerRing);

  const beamMatA = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.75,
  });
  const beamMatB = new THREE.MeshBasicMaterial({
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.72,
  });

  const beamA = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.3, 8), beamMatA);
  beamA.rotation.z = Math.PI / 2;
  beamA.position.set(-0.22, 0.48, 0.04);
  fx.add(beamA);

  const beamB = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.3, 8), beamMatB);
  beamB.rotation.z = Math.PI / 2;
  beamB.position.set(0.25, 0.44, -0.04);
  fx.add(beamB);

  return fx;
}

interface LoadedActorRuntime {
  actorId: string;
  name: string;
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  clips: THREE.AnimationClip[];
  activeAction: THREE.AnimationAction | null;
  activeClipName: string;
  clipDuration: number;
  baseTime: number;
  autoSeq: THREE.AnimationClip[];
  seqIndex: number;
  seqElapsed: number;
}

function findClipByPattern(
  clips: THREE.AnimationClip[],
  pattern: string
): THREE.AnimationClip | undefined {
  const lower = pattern.toLowerCase();
  const exact = clips.find((c) => c.name.toLowerCase() === lower);
  if (exact) return exact;
  const cleanPat = lower.replace(/^\d+_/, "");
  return clips.find((c) => c.name.replace(/^\d+_/, "").toLowerCase() === cleanPat);
}

const CLIP_EQUIV_FAMILY_RULES: Array<{ test: RegExp; exclude?: RegExp }> = [
  { test: /Exs_Cutin|Cutin/i },
  { test: /(?:^|_)Exs(?:$|_)/i, exclude: /Cutin/i },
  { test: /(?:^|_)Public\d*(?:$|_)/i },
  { test: /Attack_Start/i },
  { test: /Attack_Ing/i },
  { test: /Attack_Delay/i },
  { test: /Attack_End/i },
  { test: /Reload/i },
  { test: /Callsign/i },
  { test: /Cafe_Reaction/i },
  { test: /Cafe_Walk/i },
  { test: /Cafe_Idle/i },
  { test: /Victory_Start/i },
  { test: /Victory_End/i },
  { test: /(?:^|_)Victory(?:$|_)/i },
  { test: /Formation_Pickup/i },
  { test: /Formation_Idle/i },
  { test: /Move_Ing/i },
  { test: /Move_End/i },
  { test: /(?:^|_)Move(?:$|_)/i },
  { test: /Vital_Dying/i },
  { test: /Vital_Panic/i },
  { test: /Vital_Retreat/i },
  { test: /Vital_Death/i },
  { test: /Appear/i },
  { test: /Normal_Idle/i },
  { test: /(?:^|_)Idle(?:$|_)/i, exclude: /Cafe_|Formation_/i },
];

function normalizeClipBaseName(name: string): string {
  return name
    .trim()
    .replace(/^\d+_/, "")
    .replace(/_0?\d+$/, "")
    .replace(/_[A-Z]$/, "")
    .toLowerCase();
}

function findEquivalentClip(
  clips: THREE.AnimationClip[],
  sourceAnimName: string
): THREE.AnimationClip | null {
  if (!sourceAnimName || clips.length === 0) return null;
  const lower = sourceAnimName.toLowerCase();

  // Pass 1: exact case-insensitive match
  const exact = clips.find((c) => c.name.toLowerCase() === lower);
  if (exact) return exact;

  // Pass 2: strip numeric prefixes/suffixes (e.g. "01_Exs" <-> "Exs", "Cafe_Reaction_01" <-> "Cafe_Reaction")
  const normSource = normalizeClipBaseName(sourceAnimName);
  if (normSource) {
    const normMatch = clips.find(
      (c) => normalizeClipBaseName(c.name) === normSource
    );
    if (normMatch) return normMatch;
  }

  // Pass 3: semantic animation family match
  for (const rule of CLIP_EQUIV_FAMILY_RULES) {
    if (!rule.test.test(sourceAnimName)) continue;
    if (rule.exclude && rule.exclude.test(sourceAnimName)) continue;
    const hit = clips.find(
      (c) => rule.test.test(c.name) && (!rule.exclude || !rule.exclude.test(c.name))
    );
    if (hit) return hit;
  }

  return null;
}

function buildActorAutoSequence(
  preset: DioramaActorPreset,
  clips: THREE.AnimationClip[],
  stageTheme: "tactical" | "studio" | "cafe",
  initialClip: THREE.AnimationClip | null
): THREE.AnimationClip[] {
  const seq: THREE.AnimationClip[] = [];
  const addUnique = (c: THREE.AnimationClip | undefined | null) => {
    if (c && !seq.includes(c)) seq.push(c);
  };

  if (preset.autoSequence && preset.autoSequence.length > 0) {
    for (const pat of preset.autoSequence) {
      addUnique(findClipByPattern(clips, pat));
    }
  } else if (stageTheme === "cafe" || /cafe_/i.test(preset.animation)) {
    for (const pat of ["Cafe_Idle", "Cafe_Walk", "Cafe_Reaction"]) {
      addUnique(findClipByPattern(clips, pat));
    }
    for (const c of clips) {
      if (/^(?:\d+_)?Cafe_/i.test(c.name) && seq.length < 4) {
        addUnique(c);
      }
    }
  } else {
    const groups = [
      ["Normal_Callsign", "Stand_Callsign", "Move_Callsign", "Formation_Idle"],
      ["Normal_Attack_Start"],
      ["Normal_Attack_Ing"],
      ["Normal_Reload"],
      ["Exs", "Public01"],
      ["Victory_Start", "Victory_End", "Normal_Idle"],
    ];
    for (const group of groups) {
      for (const pat of group) {
        const hit = findClipByPattern(clips, pat);
        if (hit) {
          addUnique(hit);
          break;
        }
      }
    }
  }

  if (initialClip) {
    if (!seq.includes(initialClip)) {
      seq.unshift(initialClip);
    } else {
      const idx = seq.indexOf(initialClip);
      if (idx > 0) {
        return [...seq.slice(idx), ...seq.slice(0, idx)];
      }
    }
  }
  if (seq.length === 0 && clips[0]) {
    seq.push(clips[0]);
  }
  return seq;
}

function formatAutoStatus(actors: LoadedActorRuntime[]): string {
  return actors
    .map((a) => `${a.name}[${a.activeClipName.replace(/^\d+_/, "")}]`)
    .join(" / ");
}

export interface SdDioramaViewerProps {
  scene: DioramaScenePreset;
}

export function SdDioramaViewer({ scene: scenePreset }: SdDioramaViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [cutIdx, setCutIdx] = useState<number>(0);
  const [loadPhase, setLoadPhase] = useState<"loading" | "ready" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(0.5);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [showBgStill, setShowBgStill] = useState<boolean>(true);
  const [showClashFx, setShowClashFx] = useState<boolean>(false);
  const [autoTransition, setAutoTransition] = useState<boolean>(false);
  const [autoStatusText, setAutoStatusText] = useState<string>("");
  const [syncAllActors, setSyncAllActors] = useState<boolean>(true);
  const [showEditor, setShowEditor] = useState<boolean>(false);

  // Per-cut live pose/placement overrides so user can tune any actor pose interactively
  const [actorOverrides, setActorOverrides] = useState<DioramaActorPreset[]>([]);
  const [selectedActorIdx, setSelectedActorIdx] = useState<number>(0);
  const [actorClipNames, setActorClipNames] = useState<Record<string, { name: string; duration: number }[]>>({});
  const [copiedCutJson, setCopiedCutJson] = useState<boolean>(false);

  const syncSliderRef = useRef<HTMLInputElement | null>(null);
  const syncTimeTextRef = useRef<HTMLSpanElement | null>(null);
  const syncTimeRef = useRef<number>(0);
  const syncMaxDurRef = useRef<number>(2);

  const activeCut: DioramaCutPreset =
    scenePreset.cuts[cutIdx] || scenePreset.cuts[0];

  const syncDomDisplay = useCallback((sec: number, maxDur: number) => {
    const safeMax = Math.max(0.1, maxDur);
    const clamped = Math.min(Math.max(sec, 0), safeMax);
    if (syncSliderRef.current) {
      syncSliderRef.current.max = String(safeMax);
      syncSliderRef.current.value = String(clamped);
    }
    if (syncTimeTextRef.current) {
      syncTimeTextRef.current.textContent = `${clamped.toFixed(2)}s / ${safeMax.toFixed(2)}s`;
    }
  }, []);

  useEffect(() => {
    setCutIdx(0);
  }, [scenePreset.id]);

  useEffect(() => {
    setActorOverrides(activeCut.actors.map((a) => ({ ...a })));
    setSelectedActorIdx(0);
    setShowClashFx(false);
    setIsPlaying(false);
    setAutoTransition(false);
    setAutoStatusText("");
    syncTimeRef.current = 0;
    syncMaxDurRef.current = 2;
    syncDomDisplay(0, 2);
  }, [scenePreset.id, cutIdx, activeCut, syncDomDisplay]);

  const runtimeRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    actorsGroup: THREE.Group;
    floorHolder: THREE.Group;
    fxHolder: THREE.Group;
    actors: LoadedActorRuntime[];
    defaultCamPos: THREE.Vector3;
    defaultTarget: THREE.Vector3;
  } | null>(null);

  const isPlayingRef = useRef(isPlaying);
  const speedRef = useRef(playbackSpeed);
  const autoRotateRef = useRef(autoRotate);
  const showClashFxRef = useRef(showClashFx);
  const autoTransitionRef = useRef(autoTransition);
  const onAutoStatusChangeRef = useRef(setAutoStatusText);
  isPlayingRef.current = isPlaying;
  speedRef.current = playbackSpeed;
  autoRotateRef.current = autoRotate;
  showClashFxRef.current = showClashFx;
  autoTransitionRef.current = autoTransition;
  onAutoStatusChangeRef.current = setAutoStatusText;

  const dirtyFramesRef = useRef<number>(4);
  const markDirty = useCallback((frames = 4) => {
    dirtyFramesRef.current = Math.max(dirtyFramesRef.current, frames);
  }, []);

  const handleResetCamera = useCallback(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.camera.position.copy(rt.defaultCamPos);
    rt.controls.target.copy(rt.defaultTarget);
    rt.controls.update();
    markDirty(4);
  }, [markDirty]);

  const applySyncTime = useCallback(
    (nextSyncSec: number, wrap = true) => {
      const rt = runtimeRef.current;
      if (!rt) return;

      // Manual synchronized scrubbing exits auto-transition smoothly cleanly restoring single active actions
      if (autoTransitionRef.current) {
        autoTransitionRef.current = false;
        setAutoTransition(false);
        setAutoStatusText("");
        for (const act of rt.actors) {
          if (act.activeAction) {
            const clip = act.activeAction.getClip();
            act.mixer.stopAllAction();
            const cleanAct = act.mixer.clipAction(clip);
            cleanAct.reset();
            cleanAct.enabled = true;
            cleanAct.setEffectiveTimeScale(1);
            cleanAct.setEffectiveWeight(1);
            cleanAct.play();
            act.activeAction = cleanAct;
            applyClipPropVisibility(act.model, clip);
          }
        }
      }

      isPlayingRef.current = false;
      setIsPlaying(false);

      const maxDur = Math.max(0.25, syncMaxDurRef.current);
      const resolved = wrap
        ? ((nextSyncSec % maxDur) + maxDur) % maxDur
        : Math.min(Math.max(nextSyncSec, 0), maxDur);
      syncTimeRef.current = resolved;

      for (const act of rt.actors) {
        if (!act.activeAction) continue;
        const dur = Math.max(0.01, act.clipDuration);
        const target = (((act.baseTime + resolved) % dur) + dur) % dur;
        act.activeAction.paused = false;
        act.activeAction.setEffectiveWeight(1);
        act.activeAction.time = target;
        act.mixer.update(0);
        act.activeAction.paused = true;
      }

      syncDomDisplay(resolved, maxDur);
      markDirty(4);
    },
    [syncDomDisplay, markDirty]
  );

  const handleResetAll = useCallback(() => {
    const rt = runtimeRef.current;
    setIsPlaying(false);
    setAutoTransition(false);
    setAutoStatusText("");
    setActorOverrides(activeCut.actors.map((a) => ({ ...a })));

    if (!rt) return;
    let maxDur = 0.25;

    for (let i = 0; i < rt.actors.length; i++) {
      const act = rt.actors[i];
      const preset = activeCut.actors[i];
      if (!act || !preset) continue;

      act.model.position.x = preset.x;
      act.model.position.z = preset.z;
      act.model.rotation.y = preset.rotationY;

      act.mixer.stopAllAction();
      const clip =
        act.clips.find((c) => c.name === preset.animation) ||
        act.clips.find((c) => /Exs|Normal_Attack_Ing|Cafe_Idle/i.test(c.name)) ||
        act.clips[0] ||
        null;

      if (clip) {
        applyClipPropVisibility(act.model, clip);
        const nextAct = act.mixer.clipAction(clip);
        nextAct.reset();
        nextAct.enabled = true;
        nextAct.setEffectiveTimeScale(1);
        nextAct.setEffectiveWeight(1);
        nextAct.play();
        const dur = Math.max(0.01, clip.duration);
        const targetSec = Math.min(Math.max(preset.time, 0), dur);
        nextAct.time = targetSec;
        act.mixer.update(0);
        nextAct.paused = true;

        act.activeAction = nextAct;
        act.activeClipName = clip.name;
        act.clipDuration = dur;
        act.baseTime = targetSec;
        act.autoSeq = buildActorAutoSequence(
          preset,
          act.clips,
          activeCut.stageTheme,
          clip
        );
        act.seqIndex = 0;
        act.seqElapsed = 0;
        maxDur = Math.max(maxDur, dur);
      }
    }

    syncMaxDurRef.current = maxDur;
    syncTimeRef.current = 0;
    syncDomDisplay(0, maxDur);

    rt.camera.position.copy(rt.defaultCamPos);
    rt.controls.target.copy(rt.defaultTarget);
    rt.controls.update();
    markDirty(4);
  }, [activeCut, syncDomDisplay, markDirty]);

  const handleTogglePlay = useCallback(() => {
    const rt = runtimeRef.current;
    const next = !isPlayingRef.current;
    isPlayingRef.current = next;
    setIsPlaying(next);
    if (rt) {
      for (const act of rt.actors) {
        if (act.activeAction) act.activeAction.paused = !next;
      }
    }
    markDirty(4);
  }, [markDirty]);

  useEffect(() => {
    if (loadPhase !== "ready") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.code === "Space" || e.key === " ") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (shouldIgnoreSpaceShortcut(e.target)) return;
        e.preventDefault();
        if (e.repeat) return;
        handleTogglePlay();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [loadPhase, handleTogglePlay]);

  const handleToggleAutoTransition = useCallback(() => {
    const rt = runtimeRef.current;
    if (!rt) return;

    if (!autoTransitionRef.current) {
      for (const act of rt.actors) {
        const curClip = act.activeAction?.getClip() || act.clips[0] || null;
        if (act.activeAction && curClip) {
          const curTime = act.activeAction.time;
          act.mixer.stopAllAction();
          const cleanAct = act.mixer.clipAction(curClip);
          cleanAct.reset();
          cleanAct.enabled = true;
          cleanAct.setEffectiveTimeScale(1);
          cleanAct.setEffectiveWeight(1);
          cleanAct.time = curTime;
          cleanAct.play();
          cleanAct.paused = false;
          act.activeAction = cleanAct;
          applyClipPropVisibility(act.model, curClip);
        }
        const idx = curClip ? act.autoSeq.indexOf(curClip) : 0;
        act.seqIndex = idx >= 0 ? idx : 0;
        act.seqElapsed = 0;
      }
      setAutoTransition(true);
      setIsPlaying(true);
      setAutoStatusText(formatAutoStatus(rt.actors));
    } else {
      let maxDur = 0.25;
      const updates: Record<string, { animation: string; time: number }> = {};
      for (const act of rt.actors) {
        if (act.activeAction) {
          const clip = act.activeAction.getClip();
          const dur = Math.max(0.01, clip.duration);
          const curSec = ((act.activeAction.time % dur) + dur) % dur;
          act.mixer.stopAllAction();
          const cleanAct = act.mixer.clipAction(clip);
          cleanAct.reset();
          cleanAct.enabled = true;
          cleanAct.setEffectiveTimeScale(1);
          cleanAct.setEffectiveWeight(1);
          cleanAct.time = curSec;
          cleanAct.play();
          cleanAct.paused = !isPlayingRef.current;
          act.activeAction = cleanAct;
          act.activeClipName = clip.name;
          act.clipDuration = dur;
          act.baseTime = curSec;
          applyClipPropVisibility(act.model, clip);
          maxDur = Math.max(maxDur, dur);
          updates[act.actorId] = {
            animation: clip.name,
            time: Number(curSec.toFixed(2)),
          };
        }
      }
      setAutoTransition(false);
      setAutoStatusText("");
      syncMaxDurRef.current = maxDur;
      syncTimeRef.current = 0;
      syncDomDisplay(0, maxDur);
      setActorOverrides((prev) =>
        prev.map((item) =>
          updates[item.id] ? { ...item, ...updates[item.id] } : item
        )
      );
    }
  }, [syncDomDisplay]);

  // Load 3D scene & all actors whenever scene/cut changes
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;

    setLoadPhase("loading");
    setErrorMessage("");
    setActorClipNames({});

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);

    const threeScene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.03, 80);
    const camPos = activeCut.cameraPos || [0.3, 1.3, 3.4];
    const camTarget = activeCut.cameraTarget || [0, 0.52, 0];
    camera.position.set(camPos[0], camPos[1], camPos[2]);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0x000000, 0);
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.35;
    controls.maxDistance = 16.0;
    controls.minPolarAngle = 0.05;
    controls.maxPolarAngle = Math.PI * 0.85;
    controls.target.set(camTarget[0], camTarget[1], camTarget[2]);
    controls.update();

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.5);
    threeScene.add(hemiLight);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.0);
    keyLight.position.set(2.5, 4.5, 3.0);
    threeScene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xe0f2fe, 0.55);
    rimLight.position.set(-2.5, 2.2, -2.5);
    threeScene.add(rimLight);

    const floorHolder = new THREE.Group();
    floorHolder.add(buildDioramaFloor(activeCut.stageTheme));
    threeScene.add(floorHolder);

    const fxHolder = new THREE.Group();
    if (showClashFxRef.current) fxHolder.add(buildClashFxGroup());
    threeScene.add(fxHolder);

    const actorsGroup = new THREE.Group();
    threeScene.add(actorsGroup);

    const rtObj = {
      scene: threeScene,
      camera,
      controls,
      actorsGroup,
      floorHolder,
      fxHolder,
      actors: [] as LoadedActorRuntime[],
      defaultCamPos: new THREE.Vector3(camPos[0], camPos[1], camPos[2]),
      defaultTarget: new THREE.Vector3(camTarget[0], camTarget[1], camTarget[2]),
    };
    runtimeRef.current = rtObj;

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 1);
        const h = Math.max(entry.contentRect.height, 1);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        markDirty(4);
      }
    });
    resizeObserver.observe(container);

    const onControlChange = () => markDirty(4);
    controls.addEventListener("change", onControlChange);

    const clock = new THREE.Clock();
    const prevCamPos = new THREE.Vector3();
    const prevTarget = new THREE.Vector3();
    const onVisibilityChange = () => {
      clock.getDelta();
      if (typeof document !== "undefined" && !document.hidden) {
        markDirty(4);
      }
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibilityChange);
    }

    const renderLoop = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(renderLoop);
      if (typeof document !== "undefined" && document.hidden) {
        clock.getDelta();
        return;
      }
      const delta = Math.min(clock.getDelta(), 0.05);

      const animActive = isPlayingRef.current && rtObj.actors.length > 0;
      if (animActive) {
        const dt = delta * speedRef.current;

        if (autoTransitionRef.current) {
          let changedAny = false;
          for (const act of rtObj.actors) {
            if (act.activeAction) act.activeAction.paused = false;
            act.mixer.update(dt);
            act.seqElapsed += dt;
            const holdSec = Math.max(act.clipDuration, 0.95);

            if (act.autoSeq.length > 1 && act.seqElapsed >= holdSec) {
              const prevAction = act.activeAction;
              act.seqIndex = (act.seqIndex + 1) % act.autoSeq.length;
              const nextClip = act.autoSeq[act.seqIndex];
              const nextAction = act.mixer.clipAction(nextClip);
              nextAction.reset();
              nextAction.enabled = true;
              nextAction.setEffectiveTimeScale(1);
              nextAction.setEffectiveWeight(1);
              nextAction.play();
              if (prevAction && prevAction !== nextAction) {
                nextAction.crossFadeFrom(prevAction, 0.22, false);
              }
              applyClipPropVisibility(act.model, nextClip);
              act.activeAction = nextAction;
              act.activeClipName = nextClip.name;
              act.clipDuration = Math.max(0.01, nextClip.duration);
              act.seqElapsed = 0;
              changedAny = true;
            }
          }
          if (changedAny) {
            syncMaxDurRef.current = Math.max(
              0.25,
              ...rtObj.actors.map((a) => a.clipDuration || 0.25)
            );
            onAutoStatusChangeRef.current(formatAutoStatus(rtObj.actors));
          }
        } else {
          const maxDur = Math.max(0.25, syncMaxDurRef.current);
          const nextSync = (syncTimeRef.current + dt) % maxDur;
          syncTimeRef.current = nextSync;

          for (const act of rtObj.actors) {
            if (!act.activeAction) continue;
            const dur = Math.max(0.01, act.clipDuration);
            act.activeAction.paused = false;
            act.activeAction.time = (((act.baseTime + nextSync) % dur) + dur) % dur;
            act.mixer.update(0);
          }

          if (syncSliderRef.current) {
            syncSliderRef.current.value = String(nextSync);
          }
          if (syncTimeTextRef.current) {
            syncTimeTextRef.current.textContent = `${nextSync.toFixed(2)}s / ${maxDur.toFixed(2)}s`;
          }
        }
      }

      prevCamPos.copy(camera.position);
      prevTarget.copy(controls.target);
      controls.autoRotate = autoRotateRef.current;
      controls.autoRotateSpeed = 0.85;
      controls.update();

      const camMoved =
        prevCamPos.distanceToSquared(camera.position) > 1e-10 ||
        prevTarget.distanceToSquared(controls.target) > 1e-10;

      if (animActive || autoRotateRef.current || camMoved || dirtyFramesRef.current > 0) {
        if (dirtyFramesRef.current > 0) dirtyFramesRef.current -= 1;
        renderer.render(threeScene, camera);
      }
    };
    rafId = requestAnimationFrame(renderLoop);

    const loader = new GLTFLoader();

    (async () => {
      try {
        const buffers = await Promise.all(
          activeCut.actors.map((a) => fetchCachedGlbBuffer(a.modelFile))
        );
        if (disposed) return;

        const clipCatalog: Record<string, { name: string; duration: number }[]> = {};
        const runtimes: LoadedActorRuntime[] = [];

        await Promise.all(
          activeCut.actors.map(
            (actorPreset, idx) =>
              new Promise<void>((resolve, reject) => {
                loader.parse(
                  buffers[idx],
                  "",
                  (gltf) => {
                    if (disposed) {
                      disposeObjectTree(gltf.scene);
                      resolve();
                      return;
                    }
                    const model = gltf.scene;
                    model.traverse((obj) => {
                      const mesh = obj as THREE.Mesh;
                      if (mesh.isMesh) {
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
                            for (const tex of [
                              mat.map,
                              mat.emissiveMap,
                              mat.normalMap,
                              mat.roughnessMap,
                            ]) {
                              if (tex) {
                                tex.anisotropy = maxAnisotropy;
                                tex.needsUpdate = true;
                              }
                            }
                            mat.needsUpdate = true;
                          }
                        }
                      }
                    });

                    // Attach detached HaloRoot under head bone BEFORE AnimationMixer plays, and apply prop visibility before Box3 grounding
                    const clips = gltf.animations || [];
                    attachDetachedHaloToHead(model, clips);
                    const mixer = new THREE.AnimationMixer(model);
                    const clip =
                      clips.find((c) => c.name === actorPreset.animation) ||
                      clips.find((c) => /Exs|Normal_Attack_Ing|Cafe_Idle/i.test(c.name)) ||
                      clips[0] ||
                      null;

                    let activeAction: THREE.AnimationAction | null = null;
                    let activeClipName = "";
                    let clipDuration = 1;
                    let targetSec = 0;

                    if (clip) {
                      applyClipPropVisibility(model, clip);
                      activeAction = mixer.clipAction(clip);
                      activeAction.play();
                      mixer.update(0);
                    }

                    model.updateMatrixWorld(true);
                    const baseBox = computeVisibleBoundingBox(model);
                    const groundOffsetY = !baseBox.isEmpty() ? -baseBox.min.y : 0;

                    if (clip && activeAction) {
                      const dur = Math.max(0.01, clip.duration);
                      targetSec = Math.min(Math.max(actorPreset.time, 0), dur);
                      activeAction.time = targetSec;
                      mixer.update(0);
                      activeAction.paused = true;
                      activeClipName = clip.name;
                      clipDuration = dur;
                    }

                    const s = actorPreset.scale ?? 1;
                    model.scale.setScalar(s);
                    model.position.set(
                      actorPreset.x,
                      groundOffsetY + (actorPreset.y ?? 0),
                      actorPreset.z
                    );
                    model.rotation.y = actorPreset.rotationY;

                    actorsGroup.add(model);
                    clipCatalog[actorPreset.id] = clips.map((c) => ({
                      name: c.name,
                      duration: c.duration || 0.01,
                    }));
                    const autoSeq = buildActorAutoSequence(
                      actorPreset,
                      clips,
                      activeCut.stageTheme,
                      clip
                    );
                    runtimes[idx] = {
                      actorId: actorPreset.id,
                      name: actorPreset.name,
                      model,
                      mixer,
                      clips,
                      activeAction,
                      activeClipName,
                      clipDuration,
                      baseTime: targetSec,
                      autoSeq,
                      seqIndex: 0,
                      seqElapsed: 0,
                    };
                    resolve();
                  },
                  (err) => reject(err)
                );
              })
          )
        );

        if (disposed) return;
        const cleanRuntimes = runtimes.filter(Boolean);
        rtObj.actors = cleanRuntimes;
        const maxDur =
          cleanRuntimes.length > 0
            ? Math.max(0.25, ...cleanRuntimes.map((a) => a.clipDuration || 0.25))
            : 2;
        syncMaxDurRef.current = maxDur;
        syncTimeRef.current = 0;
        syncDomDisplay(0, maxDur);
        setActorClipNames(clipCatalog);
        setLoadPhase("ready");
        markDirty(4);
      } catch (err: unknown) {
        if (disposed) return;
        setErrorMessage(
          err instanceof Error ? err.message : "ジオラマの読み込みに失敗しました。"
        );
        setLoadPhase("error");
      }
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.removeEventListener("change", onControlChange);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      }
      controls.dispose();
      for (const act of rtObj.actors) {
        act.mixer.stopAllAction();
        act.mixer.uncacheRoot(act.model);
      }
      disposeObjectTree(actorsGroup);
      disposeObjectTree(floorHolder);
      disposeObjectTree(fxHolder);
      renderer.dispose();
      runtimeRef.current = null;
    };
  }, [scenePreset.id, cutIdx, activeCut, reloadNonce, syncDomDisplay, markDirty]);

  // Toggle Clash FX dynamically without reloading models
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    disposeObjectTree(rt.fxHolder);
    rt.fxHolder.clear();
    if (showClashFx) {
      rt.fxHolder.add(buildClashFxGroup());
    }
    markDirty(4);
  }, [showClashFx, markDirty]);

  // Live update actor placement / pose from editor without reloading GLBs
  const updateActorLive = (idx: number, patch: Partial<DioramaActorPreset>) => {
    const rtActors = runtimeRef.current?.actors || [];
    const prev = actorOverrides;
    const prevTarget = prev[idx];
    const deltaTime =
      prevTarget && patch.time !== undefined && patch.animation === undefined
        ? patch.time - prevTarget.time
        : null;

    let next: DioramaActorPreset[];
    let indicesToSeek: number[] = [idx];

    if (syncAllActors && patch.animation !== undefined) {
      const targetAnim = patch.animation;
      const desiredTime = patch.time ?? 0.25;
      const synced: number[] = [idx];

      next = prev.map((item, i) => {
        if (i === idx) {
          const selfClip =
            rtActors[i]?.clips.find((c) => c.name === targetAnim) ||
            rtActors[i]?.clips[0];
          const selfDur = Math.max(
            0.01,
            selfClip?.duration ??
              actorClipNames[item.id]?.find((c) => c.name === targetAnim)?.duration ??
              2
          );
          const clampedTime = Number(
            Math.min(Math.max(desiredTime, 0), selfDur).toFixed(3)
          );
          return { ...item, ...patch, time: clampedTime };
        }
        const rt = rtActors[i];
        const matched = rt ? findEquivalentClip(rt.clips, targetAnim) : null;
        if (!matched) return item;
        synced.push(i);
        const safeDur = Math.max(0.01, matched.duration);
        const clampedTime = Number(
          Math.min(Math.max(desiredTime, 0), safeDur).toFixed(3)
        );
        return { ...item, animation: matched.name, time: clampedTime };
      });
      indicesToSeek = synced;
    } else if (syncAllActors && deltaTime !== null && patch.animation === undefined) {
      next = prev.map((item, i) => {
        const dur =
          rtActors[i]?.clipDuration ??
          actorClipNames[item.id]?.find((c) => c.name === item.animation)?.duration ??
          2;
        const safeDur = Math.max(0.01, dur);
        const shifted =
          i === idx
            ? Math.min(Math.max(patch.time ?? item.time, 0), safeDur)
            : (((item.time + deltaTime) % safeDur) + safeDur) % safeDur;
        return { ...item, time: Number(shifted.toFixed(3)) };
      });
      indicesToSeek = next.map((_, i) => i);
    } else {
      next = prev.map((item, i) => {
        if (i !== idx) return item;
        const merged = { ...item, ...patch };
        if (patch.animation !== undefined) {
          const selfClip = rtActors[i]?.clips.find((c) => c.name === patch.animation);
          const safeDur = Math.max(
            0.01,
            selfClip?.duration ??
              actorClipNames[item.id]?.find((c) => c.name === patch.animation)?.duration ??
              2
          );
          merged.time = Number(
            Math.min(Math.max(merged.time, 0), safeDur).toFixed(3)
          );
        }
        return merged;
      });
    }

    setActorOverrides(next);

    if (patch.animation !== undefined || patch.time !== undefined) {
      setAutoTransition(false);
      setAutoStatusText("");
      setIsPlaying(false);

      for (const i of indicesToSeek) {
        const updated = next[i];
        const rt = rtActors[i];
        if (!rt || !updated) continue;

        const clip =
          rt.clips.find((c) => c.name === updated.animation) || rt.clips[0];
        if (clip) {
          if (rt.activeClipName !== clip.name) {
            rt.mixer.stopAllAction();
            const nextAct = rt.mixer.clipAction(clip);
            nextAct.reset();
            nextAct.enabled = true;
            nextAct.setEffectiveTimeScale(1);
            nextAct.setEffectiveWeight(1);
            nextAct.play();
            applyClipPropVisibility(rt.model, clip);
            rt.activeAction = nextAct;
            rt.activeClipName = clip.name;
            rt.clipDuration = Math.max(0.01, clip.duration);
            const preset = activeCut.actors[i] || updated;
            rt.autoSeq = buildActorAutoSequence(
              preset,
              rt.clips,
              activeCut.stageTheme,
              clip
            );
            rt.seqIndex = 0;
            rt.seqElapsed = 0;
          }
          if (rt.activeAction) {
            const targetSec = Math.min(Math.max(updated.time, 0), rt.clipDuration);
            rt.activeAction.paused = false;
            rt.activeAction.setEffectiveWeight(1);
            rt.activeAction.time = targetSec;
            rt.mixer.update(0);
            rt.activeAction.paused = true;
            rt.baseTime = targetSec;
          }
        }
      }

      const maxDur =
        rtActors.length > 0
          ? Math.max(0.25, ...rtActors.map((a) => a.clipDuration || 0.25))
          : 2;
      syncMaxDurRef.current = maxDur;
      syncTimeRef.current = 0;
      syncDomDisplay(0, maxDur);
    }

    const updated = next[idx];
    const rt = rtActors[idx];
    if (rt && updated) {
      rt.model.position.x = updated.x;
      rt.model.position.z = updated.z;
      rt.model.rotation.y = updated.rotationY;
    }
    markDirty(4);
  };

  const selectedActor = actorOverrides[selectedActorIdx];
  const selectedActorClips =
    (selectedActor && actorClipNames[selectedActor.id]) || [];
  const selectedClipDur =
    selectedActorClips.find((c) => c.name === selectedActor?.animation)
      ?.duration ??
    runtimeRef.current?.actors[selectedActorIdx]?.clipDuration ??
    2;

  const bgUrl = activeCut.bgImageUrl ? toR2AssetUrl(activeCut.bgImageUrl) : "";

  return (
    <div className="flex flex-col w-full h-full bg-slate-950 text-slate-800 select-none overflow-hidden">
      {/* Cut Switcher Header */}
      <div className="bg-white border-b border-sky-200/80 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-black">
              {scenePreset.chapterTag}
            </span>
            <h2 className="text-xs sm:text-sm font-black text-[#163a63] truncate">
              {scenePreset.title}
            </h2>
          </div>
          <p className="text-[11px] text-slate-500 truncate mt-0.5">
            {activeCut.caption}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {scenePreset.cuts.map((c, idx) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCutIdx(idx)}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-black border transition cursor-pointer ${
                idx === cutIdx
                  ? "bg-[#00aeef] text-white border-[#00aeef] shadow-xs"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-sky-50"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3D Viewport layered over optional background still */}
      <div
        className={`relative flex-1 min-h-[260px] w-full overflow-hidden ${
          activeCut.stageTheme === "cafe"
            ? "bg-[#fbf3e6]"
            : activeCut.stageTheme === "studio"
            ? "bg-[#e7f3fc]"
            : "bg-slate-950"
        }`}
      >
        {showBgStill && bgUrl && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={bgUrl}
              alt={activeCut.label}
              referrerPolicy="no-referrer"
              onError={(e) => {
                const img = e.currentTarget;
                if (activeCut.bgImageUrl && img.src !== activeCut.bgImageUrl) {
                  img.src = activeCut.bgImageUrl;
                }
              }}
              className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none select-none"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-slate-950/15 to-slate-950/35 pointer-events-none" />
          </>
        )}

        <div
          ref={mountRef}
          className="relative z-10 w-full h-full cursor-grab active:cursor-grabbing"
        />

        <div className="absolute top-2.5 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-1.5 pointer-events-none">
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/70 backdrop-blur-md text-[10px] font-bold text-slate-200 border border-white/10">
            左ドラッグで 360° 回転 ・ 右ドラッグ移動 ・ ホイール拡大縮小
          </div>
          {autoTransition && autoStatusText && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-950/85 backdrop-blur-md text-[10px] font-black text-emerald-200 border border-emerald-400/40 shadow">
              <Film className="w-3 h-3 text-emerald-400 shrink-0" />
              <span className="truncate max-w-[360px]">自動遷移中: {autoStatusText}</span>
            </div>
          )}
        </div>

        {/* Bottom Viewport Visual & Reset Toggles */}
        <div className="absolute bottom-2.5 left-3 right-3 z-20 flex flex-wrap items-center justify-end gap-2 pointer-events-none">
          <div className="pointer-events-auto inline-flex flex-wrap items-center gap-1 bg-slate-950/75 backdrop-blur-md px-2 py-1 rounded-xl border border-white/15 shadow-lg">
            {bgUrl && (
              <button
                type="button"
                onClick={() => setShowBgStill((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                  showBgStill
                    ? "bg-sky-500 text-white"
                    : "text-slate-300 hover:bg-white/10"
                }`}
              >
                <ImageIcon className="w-3 h-3" />
                背景
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowClashFx((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                showClashFx
                  ? "bg-amber-500 text-slate-950"
                  : "text-slate-300 hover:bg-white/10"
              }`}
            >
              <Zap className="w-3 h-3" />
              演出FX
            </button>
            <button
              type="button"
              onClick={() => setAutoRotate((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                autoRotate
                  ? "bg-emerald-500 text-white"
                  : "text-slate-300 hover:bg-white/10"
              }`}
            >
              <Sparkles className="w-3 h-3" />
              自動回転
            </button>
            <button
              type="button"
              onClick={handleResetCamera}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold text-sky-300 hover:bg-white/10 transition cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              視点リセット
            </button>
            <button
              type="button"
              onClick={handleResetAll}
              disabled={loadPhase !== "ready"}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 border border-rose-400/30 disabled:opacity-40 transition cursor-pointer"
              title="全員のモーション・秒数・座標・向き・カメラを初期状態に戻します"
            >
              <RefreshCw className="w-3 h-3" />
              配置・ポーズリセット
            </button>
          </div>
        </div>

        {/* Loading Overlay */}
        {loadPhase === "loading" && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/75 backdrop-blur-xs text-white gap-2.5">
            <div className="w-8 h-8 border-3 border-sky-400 border-t-transparent rounded-full animate-spin" />
            <div className="text-xs font-black">
              {activeCut.actors.map((a) => a.name).join(" / ")} の3Dシーンを読み込み中...
            </div>
          </div>
        )}

        {/* Error Overlay */}
        {loadPhase === "error" && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/85 text-white gap-3 px-6 text-center">
            <p className="text-xs font-bold text-rose-300">{errorMessage}</p>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              再読み込み
            </button>
          </div>
        )}
      </div>

      {/* Synchronized Timeline & Auto-Transition Control Bar */}
      <div className="bg-white border-t border-sky-200/80 px-3 py-2 space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            disabled={loadPhase !== "ready"}
            title="再生 / 一時停止 (Space)"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#00aeef] hover:bg-[#0095cf] disabled:opacity-40 text-white text-[11px] font-black transition cursor-pointer shrink-0"
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                停止(360°鑑賞)
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                同期再生
              </>
            )}
          </button>

          <div className="inline-flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => applySyncTime(syncTimeRef.current - 1 / 30, true)}
              disabled={loadPhase !== "ready"}
              className="px-1.5 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 border border-slate-200 disabled:opacity-40 text-[10px] font-mono font-bold text-slate-700 transition cursor-pointer"
              title="全員のモーションを1フレーム戻す (-1/30秒)"
            >
              -1F
            </button>
            <button
              type="button"
              onClick={() => applySyncTime(syncTimeRef.current + 1 / 30, true)}
              disabled={loadPhase !== "ready"}
              className="px-1.5 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 border border-slate-200 disabled:opacity-40 text-[10px] font-mono font-bold text-slate-700 transition cursor-pointer"
              title="全員のモーションを1フレーム進める (+1/30秒)"
            >
              +1F
            </button>
          </div>

          <input
            ref={syncSliderRef}
            type="range"
            min="0"
            max="2"
            step="0.01"
            defaultValue="0"
            disabled={loadPhase !== "ready"}
            onChange={(e) => applySyncTime(Number(e.target.value), false)}
            className="flex-1 min-w-[90px] accent-[#00aeef] cursor-pointer"
            title="全キャラのモーション時間を同期して移動します"
          />

          <span
            ref={syncTimeTextRef}
            className="text-[10.5px] font-mono font-bold text-slate-500 w-[92px] text-right shrink-0"
          >
            0.00s / 2.00s
          </span>

          <div className="inline-flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg border border-slate-200 shrink-0">
            {[0.25, 0.5, 1].map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setPlaybackSpeed(spd)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition cursor-pointer ${
                  playbackSpeed === spd
                    ? "bg-white text-sky-700 shadow-2xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleToggleAutoTransition}
            disabled={loadPhase !== "ready"}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[10.5px] font-black disabled:opacity-40 transition cursor-pointer shrink-0 ${
              autoTransition
                ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                : "bg-slate-50 hover:bg-emerald-50 text-slate-700 border-slate-200 hover:border-emerald-300"
            }`}
            title="待機・射撃・EXスキルなどを順番にクロスフェードで自動連続再生します"
          >
            <Film className="w-3.5 h-3.5" />
            自動遷移{autoTransition ? "ON" : ""}
          </button>
        </div>

        {/* Collapsible Per-Actor Placement & Pose Adjustment Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setShowEditor((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[11px] font-black text-[#163a63] hover:text-[#00aeef] transition cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#00aeef]" />
            <span>キャラ配置・ポーズ・秒数を微調整する</span>
            {showEditor ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10.5px] text-slate-500 font-semibold">
              配置中: {actorOverrides.map((a) => a.name).join(" ・ ")}
            </span>
            {showEditor && (
              <>
                <button
                  type="button"
                  onClick={() => setSyncAllActors((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-black transition cursor-pointer ${
                    syncAllActors
                      ? "bg-sky-50 border-sky-300 text-sky-700"
                      : "bg-slate-50 border-slate-200 text-slate-500"
                  }`}
                  title="ONのとき、微調整欄のモーション変更・秒数操作を全生徒へ同期します"
                >
                  <Link2 className="w-3 h-3" />
                  全生徒同期: {syncAllActors ? "ON" : "OFF"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const json = JSON.stringify(actorOverrides, null, 2);
                    if (typeof navigator !== "undefined" && navigator.clipboard) {
                      void navigator.clipboard.writeText(json);
                      setCopiedCutJson(true);
                      setTimeout(() => setCopiedCutJson(false), 1800);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-sky-50 border border-slate-200 text-[10px] font-bold text-slate-700 cursor-pointer"
                >
                  {copiedCutJson ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      コピー済
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      配置JSONコピー
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>

        {showEditor && selectedActor && (
          <div className="mt-1 pt-2 border-t border-slate-100 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {actorOverrides.map((act, idx) => (
                <button
                  key={`${act.id}-${idx}`}
                  type="button"
                  onClick={() => setSelectedActorIdx(idx)}
                  className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black border transition cursor-pointer ${
                    idx === selectedActorIdx
                      ? "bg-[#163a63] text-white border-[#163a63]"
                      : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-sky-50"
                  }`}
                >
                  {act.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px]">
              <label className="flex flex-col gap-0.5">
                <span className="font-bold text-slate-500">
                  モーション{syncAllActors ? " (全生徒同期)" : ""}
                </span>
                <select
                  value={selectedActor.animation}
                  onChange={(e) =>
                    updateActorLive(selectedActorIdx, {
                      animation: e.target.value,
                      time: 0.25,
                    })
                  }
                  className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-800 outline-none"
                >
                  {selectedActorClips.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.duration.toFixed(2)}s)
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-0.5">
                <span className="font-bold text-slate-500">
                  停止秒数: {selectedActor.time.toFixed(2)}s{syncAllActors ? " (同期)" : ""}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      updateActorLive(selectedActorIdx, {
                        time: Math.max(0, selectedActor.time - 1 / 30),
                      })
                    }
                    className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold cursor-pointer"
                  >
                    -1F
                  </button>
                  <input
                    type="range"
                    min="0"
                    max={Math.max(0.1, selectedClipDur)}
                    step="0.01"
                    value={selectedActor.time}
                    onChange={(e) =>
                      updateActorLive(selectedActorIdx, {
                        time: Number(e.target.value),
                      })
                    }
                    className="flex-1 accent-[#00aeef] cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateActorLive(selectedActorIdx, {
                        time: Math.min(selectedClipDur, selectedActor.time + 1 / 30),
                      })
                    }
                    className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold cursor-pointer"
                  >
                    +1F
                  </button>
                </div>
              </label>

              <label className="flex flex-col gap-0.5">
                <span className="font-bold text-slate-500">
                  左右 (X): {selectedActor.x.toFixed(2)} / 奥行き (Z): {selectedActor.z.toFixed(2)}
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min="-2.2"
                    max="2.2"
                    step="0.05"
                    value={selectedActor.x}
                    onChange={(e) =>
                      updateActorLive(selectedActorIdx, { x: Number(e.target.value) })
                    }
                    className="w-1/2 accent-[#00aeef] cursor-pointer"
                  />
                  <input
                    type="range"
                    min="-2.0"
                    max="2.0"
                    step="0.05"
                    value={selectedActor.z}
                    onChange={(e) =>
                      updateActorLive(selectedActorIdx, { z: Number(e.target.value) })
                    }
                    className="w-1/2 accent-emerald-500 cursor-pointer"
                  />
                </div>
              </label>

              <label className="flex flex-col gap-0.5">
                <span className="font-bold text-slate-500">
                  向き ({Math.round((selectedActor.rotationY * 180) / Math.PI)}°)
                </span>
                <input
                  type="range"
                  min={-Math.PI}
                  max={Math.PI}
                  step="0.05"
                  value={selectedActor.rotationY}
                  onChange={(e) =>
                    updateActorLive(selectedActorIdx, {
                      rotationY: Number(e.target.value),
                    })
                  }
                  className="accent-amber-500 cursor-pointer"
                />
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

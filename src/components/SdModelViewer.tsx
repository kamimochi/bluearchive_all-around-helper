"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { getSdModelGlbUrl } from "@/lib/sdModelUrl";
import { R2_PUBLIC_BASE_URL } from "@/lib/r2Assets";
import {
  applyClipPropVisibility,
  attachDetachedHaloToHead,
  computeVisibleBoundingBox,
  hasDualBodyOutfits,
  type SdBodyVariantMode,
} from "@/lib/sdModelHelpers";
import {
  buildMotionSequencePresets,
  getSequenceStepStartOffset,
  getSequenceTotalDuration,
  getStepDuration,
  resolveSequenceGlobalTime,
  shouldIgnoreSpaceShortcut,
  type MotionSequenceStep,
} from "@/lib/sdMotionSequences";
import {
  type CafeFurnitureMeta,
  type CafeInteractionPack,
  deserializeAnimationClip,
  fetchCachedGlbArrayBuffer,
  fetchCafeInteractionPack,
  fetchCafeInteractionsCatalog,
  formatCafeFurnitureClipLabel,
  getFurnitureModelGlbUrl,
  mergeVisibilityTracksIntoClip,
  pickMatchingFurnitureClip,
  prepareFurnitureMaterials,
  prepareSdStudentMaterials,
  resetClipVisibilityTracks,
} from "@/lib/cafeInteractionClient";
import {
  Pause,
  Play,
  RotateCcw,
  RefreshCw,
  ExternalLink,
  Sun,
  Sparkles,
  Box,
  Copy,
  Check,
  Armchair,
  Users,
  User,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Eye,
  EyeOff,
  ListVideo,
  Repeat,
  Plus,
  X,
} from "lucide-react";

const CAFE_STAGE_BGM_MAP: Record<number, { label: string; src: string }> = {
  210354: {
    label: "ステージBGM (ライブステージ)",
    src: `${R2_PUBLIC_BASE_URL}/cafe-bgm/v1/idolstage_241023.m4a`,
  },
  15305: {
    label: "ステージBGM (グランドピアノ)",
    src: `${R2_PUBLIC_BASE_URL}/cafe-bgm/v1/hina_piano_40sec.m4a`,
  },
  17304: {
    label: "ステージBGM (DJライブ)",
    src: `${R2_PUBLIC_BASE_URL}/cafe-bgm/v1/djstage_240722.m4a`,
  },
};

const MAX_STUDENT_GLB_CACHE = 8;
const studentGlbCache = new Map<string, ArrayBuffer>();

function getCachedStudentGlb(modelFile: string): ArrayBuffer | null {
  const hit = studentGlbCache.get(modelFile);
  if (!hit) return null;
  // Refresh LRU order
  studentGlbCache.delete(modelFile);
  studentGlbCache.set(modelFile, hit);
  return hit;
}

function setCachedStudentGlb(modelFile: string, buf: ArrayBuffer) {
  if (studentGlbCache.has(modelFile)) {
    studentGlbCache.delete(modelFile);
  } else if (studentGlbCache.size >= MAX_STUDENT_GLB_CACHE) {
    const oldest = studentGlbCache.keys().next().value;
    if (oldest !== undefined) studentGlbCache.delete(oldest);
  }
  studentGlbCache.set(modelFile, buf);
}

function isFurnitureBackdropMesh(name: string): boolean {
  return /_(sky|out|cover|hole)$/i.test(name);
}

type TaggedAnimationClip = THREE.AnimationClip & {
  __furnId?: number;
  __furnName?: string;
};

interface CoActorRuntime {
  studentId: number;
  name: string;
  modelFile: string;
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  action: THREE.AnimationAction | null;
  clips: THREE.AnimationClip[];
  visible: boolean;
}

export type SdStageTheme = "cafe" | "studio" | "tactical";
export type SdLightMode = "anime" | "studio3d";
export type SdAnimCategory = "cafe" | "lobby" | "exs" | "combat" | "other";

export interface SdModelViewerProps {
  studentId: number;
  studentName: string;
  modelFile: string;
  sizeKB?: number;
  compact?: boolean;
  showPopoutLink?: boolean;
}

interface ParsedClipItem {
  index: number;
  rawName: string;
  label: string;
  category: SdAnimCategory;
  duration: number;
  isFurnitureClip?: boolean;
}

const ANIM_CATEGORY_TABS: { key: SdAnimCategory; label: string }[] = [
  { key: "cafe", label: "カフェ" },
  { key: "lobby", label: "編成・ロビー" },
  { key: "exs", label: "EX・勝利" },
  { key: "combat", label: "戦闘・移動" },
  { key: "other", label: "その他" },
];

const EXACT_ANIM_LABELS: Record<string, string> = {
  Cafe_Idle: "カフェ待機",
  Cafe_Walk: "カフェ歩き",
  Cafe_Reaction: "なでなで反応",
  Rearrange_Idle: "カフェつまみ待機",
  Rearrange_Reaction: "カフェ配置反応",
  Formation_Idle: "編成待機",
  Formation_Idle_Random: "編成待機（ランダム）",
  Formation_Pickup: "つまみ上げ",
  Public01: "汎用ポーズ",
  Exs_Cutin: "EXカットイン",
  Exs: "EXスキル",
  Exs_Root: "EXスキル（全体）",
  Victory_Start: "勝利（開始）",
  Victory_Start_Random: "勝利（開始R）",
  Victory_End: "勝利ポーズ",
  Victory_End_Random: "勝利ポーズ（R）",
  Normal_Idle: "通常待機",
  Normal_Attack_Start: "攻撃開始",
  Normal_Attack_Ing: "射撃・攻撃中",
  Normal_Attack_End: "攻撃終了",
  Normal_Attack_Delay: "攻撃待機",
  Normal_Callsign: "出撃号令",
  Normal_Callsign_Random: "出撃号令（R）",
  Normal_Reload: "リロード",
  Normal_Reload_Random: "リロード（R）",
  Stand_Idle: "遮蔽・立待機",
  Stand_Attack_Start: "立攻撃開始",
  Stand_Attack_Ing: "立攻撃中",
  Stand_Attack_End: "立攻撃終了",
  Stand_Attack_Delay: "立攻撃待機",
  Stand_Callsign: "立号令",
  Stand_Reload: "立リロード",
  Move_Ing: "移動・走り",
  Move_Jump: "障害物ジャンプ",
  Move_Callsign: "移動号令",
  Move_End_Normal: "移動停止",
  Move_End_Stand: "遮蔽到着",
  Vital_Panic: "ピンチ・パニック",
  Vital_Dying_Ing: "ダウン",
  Vital_Death: "撤退",
  Vital_Retreat: "ヘリ撤退",
};

function stripNumericClipPrefix(rawName: string): string {
  return String(rawName || "").replace(/^\d+_/, "");
}

function classifyClipCategory(name: string): SdAnimCategory {
  const clean = stripNumericClipPrefix(name);
  if (/^(Cafe|Rearrange)_/i.test(clean)) return "cafe";
  if (/^(Formation_|Public)/i.test(clean)) return "lobby";
  if (/^(Exs|Victory)/i.test(clean)) return "exs";
  if (/^(Normal|Stand|Move|Vital)_/i.test(clean)) return "combat";
  return "other";
}

function formatAnimLabel(rawName: string): string {
  const clean = stripNumericClipPrefix(rawName);
  const prefixMatch = rawName.match(/^(\d+)_/);
  const prefixTag = prefixMatch ? `[${prefixMatch[1]}] ` : "";
  if (EXACT_ANIM_LABELS[clean]) return `${prefixTag}${EXACT_ANIM_LABELS[clean]}`;
  const mEx = clean.match(/^Exs(\d+)(?:_(.+))?$/i);
  if (mEx) {
    const suffix = mEx[2] ? ` (${mEx[2].replace(/_/g, " ")})` : "";
    return `${prefixTag}EXスキル${mEx[1]}${suffix}`;
  }
  return `${prefixTag}${clean.replace(/_/g, " ")}`;
}

function disposeObjectResources(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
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

function buildStageMeshGroup(theme: SdStageTheme): THREE.Group {
  const group = new THREE.Group();
  const isTactical = theme === "tactical";
  const isCafe = theme === "cafe";

  const discGeo = new THREE.CircleGeometry(1.55, 48);
  const discMat = new THREE.MeshBasicMaterial({
    color: isTactical ? 0x16243d : isCafe ? 0xf3e5d0 : 0xe0f2fe,
  });
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = -0.004;
  group.add(disc);

  const ringGeo = new THREE.RingGeometry(1.48, 1.54, 48);
  const ringMat = new THREE.MeshBasicMaterial({
    color: isTactical ? 0x38bdf8 : isCafe ? 0xd9b382 : 0x00aeef,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -0.002;
  group.add(ring);

  const grid = new THREE.GridHelper(
    2.4,
    12,
    isTactical ? 0x0ea5e9 : isCafe ? 0xd4b996 : 0x7dd3fc,
    isTactical ? 0x1e3a5f : isCafe ? 0xe7d6bd : 0xcce8fa
  );
  grid.position.y = -0.003;
  group.add(grid);

  return group;
}

export function SdModelViewer({
  studentId,
  studentName,
  modelFile,
  sizeKB,
  compact = false,
  showPopoutLink = false,
}: SdModelViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const timeSliderRef = useRef<HTMLInputElement | null>(null);
  const timeTextRef = useRef<HTMLSpanElement | null>(null);
  const stageAudioRef = useRef<HTMLAudioElement | null>(null);

  const [loadPhase, setLoadPhase] = useState<"loading" | "ready" | "error">("loading");
  const [loadProgress, setLoadProgress] = useState<{
    loadedBytes: number;
    totalBytes: number;
  }>({ loadedBytes: 0, totalBytes: (sizeKB || 0) * 1024 });
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  const [clips, setClips] = useState<ParsedClipItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<SdAnimCategory | "sequence">("cafe");
  const [activeClipIdx, setActiveClipIdx] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [stageTheme, setStageTheme] = useState<SdStageTheme>("cafe");
  const [lightMode, setLightMode] = useState<SdLightMode>("anime");
  const [hasDualBody, setHasDualBody] = useState<boolean>(false);
  const [bodyVariant, setBodyVariant] = useState<SdBodyVariantMode>("auto");
  const [copiedPose, setCopiedPose] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [fullscreenUiHidden, setFullscreenUiHidden] = useState<boolean>(false);
  const [showDisplaySettings, setShowDisplaySettings] = useState<boolean>(false);
  const [stageBgmMuted, setStageBgmMuted] = useState<boolean>(false);

  // Sequential Motion Chain Playback State
  const [activeSeqPresetId, setActiveSeqPresetId] = useState<string | null>(null);
  const [seqSteps, setSeqSteps] = useState<MotionSequenceStep[]>([]);
  const [seqCurrentStepIdx, setSeqCurrentStepIdx] = useState<number>(0);
  const [seqLoop, setSeqLoop] = useState<boolean>(true);
  const [seqMoveLoops, setSeqMoveLoops] = useState<number>(3);
  const [seqShootLoops, setSeqShootLoops] = useState<number>(3);
  const [seqIncludeDelay, setSeqIncludeDelay] = useState<boolean>(true);
  const [seqAddClipIdx, setSeqAddClipIdx] = useState<string>("");

  // Interactive Cafe Furniture & Multi-Student State
  const [studentFurnitures, setStudentFurnitures] = useState<CafeFurnitureMeta[]>([]);
  const [activeFurnitureId, setActiveFurnitureId] = useState<number | null>(null);
  const [showCafeFurniture, setShowCafeFurniture] = useState<boolean>(true);
  const [cafeGroupMode, setCafeGroupMode] = useState<"all" | "solo">("all");
  const [enabledCoStudentIds, setEnabledCoStudentIds] = useState<number[]>([]);
  const [cafeStageLoading, setCafeStageLoading] = useState<boolean>(false);

  // Mutable Three.js refs so animation loop never triggers 60fps React renders
  const threeRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    hemiLight: THREE.HemisphereLight;
    keyLight: THREE.DirectionalLight;
    rimLight: THREE.DirectionalLight;
    stageHolder: THREE.Group;
    cafeStageGroup: THREE.Group;
    model: THREE.Object3D | null;
    soloOffset: THREE.Vector3;
    mixer: THREE.AnimationMixer | null;
    rawClips: TaggedAnimationClip[];
    activeAction: THREE.AnimationAction | null;
    defaultCamPos: THREE.Vector3;
    defaultTarget: THREE.Vector3;
    cafeCamPos: THREE.Vector3 | null;
    cafeTarget: THREE.Vector3 | null;
    loadedFurnId: number | null;
    furnitureModel: THREE.Object3D | null;
    furnitureMixer: THREE.AnimationMixer | null;
    furnitureAction: THREE.AnimationAction | null;
    furnitureClips: THREE.AnimationClip[];
    coActors: Map<string, CoActorRuntime>;
    maxAnisotropy: number;
  } | null>(null);

  const isPlayingRef = useRef(isPlaying);
  const speedRef = useRef(playbackSpeed);
  const autoRotateRef = useRef(autoRotate);
  const bodyVariantRef = useRef<SdBodyVariantMode>(bodyVariant);
  const activeFurnitureIdRef = useRef<number | null>(activeFurnitureId);
  const showCafeFurnitureRef = useRef<boolean>(showCafeFurniture);
  const cafeGroupModeRef = useRef<"all" | "solo">(cafeGroupMode);
  const studentFurnituresRef = useRef<CafeFurnitureMeta[]>(studentFurnitures);
  const cafePacksRef = useRef<Map<number, CafeInteractionPack>>(new Map());
  const cafeStageSeqRef = useRef(0);
  const hasFramedFurnIdRef = useRef<number | null>(null);
  const isScrubbingRef = useRef(false);
  const dirtyFramesRef = useRef<number>(4);
  const markDirty = useCallback((frames = 4) => {
    dirtyFramesRef.current = Math.max(dirtyFramesRef.current, frames);
  }, []);
  const seqRuntimeRef = useRef<{
    active: boolean;
    steps: MotionSequenceStep[];
    stepIndex: number;
    stepElapsed: number;
    loopSequence: boolean;
  }>({
    active: false,
    steps: [],
    stepIndex: 0,
    stepElapsed: 0,
    loopSequence: true,
  });

  isPlayingRef.current = isPlaying;
  speedRef.current = playbackSpeed;
  autoRotateRef.current = autoRotate;
  bodyVariantRef.current = bodyVariant;
  activeFurnitureIdRef.current = activeFurnitureId;
  showCafeFurnitureRef.current = showCafeFurniture;
  cafeGroupModeRef.current = cafeGroupMode;
  studentFurnituresRef.current = studentFurnitures;
  seqRuntimeRef.current.loopSequence = seqLoop;

  const formatTime = (t: number) => `${Math.max(0, t).toFixed(2)}s`;

  const syncCafeStageToTime = (rawTime: number) => {
    const ctx = threeRef.current;
    if (!ctx || !ctx.cafeStageGroup.visible) return;
    if (ctx.furnitureMixer && ctx.furnitureAction) {
      const fDur = Math.max(0.01, ctx.furnitureAction.getClip().duration);
      ctx.furnitureAction.paused = false;
      ctx.furnitureAction.time = rawTime % fDur;
      ctx.furnitureMixer.update(0);
    }
    for (const co of ctx.coActors.values()) {
      if (!co.visible || !co.action) continue;
      const cDur = Math.max(0.01, co.action.getClip().duration);
      co.action.paused = false;
      co.action.time = rawTime % cDur;
      co.mixer.update(0);
    }
  };

  const stopSequenceMode = useCallback(() => {
    seqRuntimeRef.current.active = false;
    seqRuntimeRef.current.steps = [];
    seqRuntimeRef.current.stepIndex = 0;
    seqRuntimeRef.current.stepElapsed = 0;
    setActiveSeqPresetId(null);
    setSeqSteps([]);
    setSeqCurrentStepIdx(0);
  }, []);

  const applyClipSelection = useCallback(
    (idx: number, autoPlay = true, preserveCoSelection = false, keepSequence = false) => {
      const ctx = threeRef.current;
      if (!ctx || !ctx.mixer || !ctx.rawClips[idx]) return;
      if (!keepSequence && seqRuntimeRef.current.active) {
        stopSequenceMode();
      }
      const clip = ctx.rawClips[idx];
      if (ctx.model) {
        resetClipVisibilityTracks(ctx.model, ctx.rawClips);
        applyClipPropVisibility(ctx.model, clip, bodyVariantRef.current);
      }
      const nextAction = ctx.mixer.clipAction(clip);
      const prevWasFurn = Boolean(
        (ctx.activeAction?.getClip() as TaggedAnimationClip | undefined)?.__furnId
      );
      const hasVisTrack =
        clip.tracks.some((t) => t.name.endsWith(".visible")) ||
        Boolean(ctx.activeAction?.getClip().tracks.some((t) => t.name.endsWith(".visible")));
      if (keepSequence || prevWasFurn || clip.__furnId || hasVisTrack) {
        ctx.mixer.stopAllAction();
      } else if (ctx.activeAction && ctx.activeAction !== nextAction) {
        ctx.activeAction.fadeOut(0.16);
      }
      nextAction.reset();
      nextAction.enabled = true;
      nextAction.setEffectiveTimeScale(1);
      nextAction.setEffectiveWeight(1);
      nextAction.setLoop(THREE.LoopRepeat, Infinity);
      nextAction.paused = !autoPlay;
      nextAction.play();
      ctx.mixer.update(0);
      ctx.activeAction = nextAction;
      isPlayingRef.current = autoPlay;
      setActiveClipIdx(idx);
      setIsPlaying(autoPlay);
      if (!keepSequence) {
        if (timeSliderRef.current) {
          timeSliderRef.current.max = String(Math.max(0.01, clip.duration));
          timeSliderRef.current.value = "0";
        }
        if (timeTextRef.current) {
          timeTextRef.current.textContent = `0.00s / ${formatTime(clip.duration)}`;
        }
      }

      // Coordinate Cafe furniture mode sync when selecting any clip
      if (clip.__furnId) {
        const furn = studentFurnituresRef.current.find((f) => f.id === clip.__furnId);
        const switchingFurn = activeFurnitureIdRef.current !== clip.__furnId;
        if (switchingFurn) {
          activeFurnitureIdRef.current = clip.__furnId;
          setActiveFurnitureId(clip.__furnId);
          setShowCafeFurniture(true);
        }
        if (furn && !preserveCoSelection) {
          const me =
            furn.participants.find((p) => p.studentId === studentId) ||
            furn.participants.find((p) => p.modelFile === modelFile);
          const others = furn.participants
            .filter((p) => p.studentId !== (me?.studentId ?? studentId))
            .map((p) => p.studentId);
          const isGroupVariant =
            (me?.defaultGroupClip &&
              me?.defaultSoloClip &&
              me.defaultSoloClip !== me.defaultGroupClip &&
              clip.name === me.defaultGroupClip) ||
            /_0[23]_Idle$/i.test(clip.name);
          if (
            me &&
            me.defaultSoloClip &&
            me.defaultGroupClip &&
            me.defaultSoloClip !== me.defaultGroupClip &&
            clip.name === me.defaultSoloClip
          ) {
            setCafeGroupMode("solo");
            setEnabledCoStudentIds([]);
          } else if (isGroupVariant) {
            setCafeGroupMode("all");
            setEnabledCoStudentIds(others);
          } else if (switchingFurn) {
            setEnabledCoStudentIds(cafeGroupModeRef.current === "all" ? others : []);
          }
        }
        syncCafeStageToTime(0);
      } else {
        activeFurnitureIdRef.current = null;
        setActiveFurnitureId(null);
        ctx.cafeStageGroup.position.set(0, 0, 0);
        if (ctx.model) {
          ctx.model.position.copy(ctx.soloOffset);
        }
        ctx.cafeStageGroup.visible = false;
        if (hasFramedFurnIdRef.current !== null) {
          hasFramedFurnIdRef.current = null;
          ctx.camera.position.copy(ctx.defaultCamPos);
          ctx.controls.target.copy(ctx.defaultTarget);
          ctx.controls.update();
        }
      }
      markDirty(4);
    },
    [studentId, modelFile, stopSequenceMode, markDirty]
  );

  const startSequence = useCallback(
    (presetId: string, steps: MotionSequenceStep[], startStepIdx = 0) => {
      const ctx = threeRef.current;
      if (!ctx?.mixer || steps.length === 0) return;
      const safeIdx = Math.min(Math.max(startStepIdx, 0), steps.length - 1);
      const step = steps[safeIdx];
      seqRuntimeRef.current.active = true;
      seqRuntimeRef.current.steps = steps;
      seqRuntimeRef.current.stepIndex = safeIdx;
      seqRuntimeRef.current.stepElapsed = 0;

      setActiveSeqPresetId(presetId);
      setSeqSteps(steps);
      setSeqCurrentStepIdx(safeIdx);
      setActiveCategory("sequence");

      applyClipSelection(step.clipIndex, true, false, true);

      const totalDur = Math.max(0.01, getSequenceTotalDuration(steps));
      const startOffset = getSequenceStepStartOffset(steps, safeIdx);
      if (timeSliderRef.current) {
        timeSliderRef.current.max = String(totalDur);
        timeSliderRef.current.value = String(startOffset);
      }
      if (timeTextRef.current) {
        timeTextRef.current.textContent = `${formatTime(startOffset)} / ${formatTime(totalDur)}`;
      }
    },
    [applyClipSelection]
  );

  const handleResetCamera = useCallback(() => {
    const ctx = threeRef.current;
    if (!ctx) return;
    if (ctx.cafeStageGroup.visible && ctx.cafeCamPos && ctx.cafeTarget) {
      ctx.camera.position.copy(ctx.cafeCamPos);
      ctx.controls.target.copy(ctx.cafeTarget);
    } else {
      ctx.camera.position.copy(ctx.defaultCamPos);
      ctx.controls.target.copy(ctx.defaultTarget);
    }
    ctx.controls.update();
    markDirty(4);
  }, [markDirty]);

  // Main Three.js setup & GLB fetch/parse effect
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const abortController = new AbortController();
    let disposed = false;
    let rafId = 0;

    setLoadPhase("loading");
    setErrorMessage("");
    setLoadProgress({ loadedBytes: 0, totalBytes: (sizeKB || 0) * 1024 });
    setClips([]);
    setHasDualBody(false);
    setBodyVariant("auto");
    bodyVariantRef.current = "auto";
    setIsPlaying(true);
    isPlayingRef.current = true;
    stopSequenceMode();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(
      stageTheme === "tactical" ? 0x0f172a : stageTheme === "cafe" ? 0xfcf6ed : 0xe9f4fc
    );

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.03, 90);
    camera.position.set(0.9, 1.0, 2.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.22;
    controls.maxDistance = 24.0;
    controls.minPolarAngle = 0.05;
    controls.maxPolarAngle = Math.PI * 0.88;
    controls.target.set(0, 0.55, 0);
    controls.update();

    const hemiLight = new THREE.HemisphereLight(
      0xffffff,
      0xdbeafe,
      lightMode === "anime" ? 1.55 : 0.9
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(
      0xffffff,
      lightMode === "anime" ? 0.95 : 1.75
    );
    keyLight.position.set(2.5, 4.0, 3.0);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(
      0xe0f2fe,
      lightMode === "anime" ? 0.45 : 0.75
    );
    rimLight.position.set(-2.5, 2.0, -2.5);
    scene.add(rimLight);

    const stageHolder = new THREE.Group();
    stageHolder.add(buildStageMeshGroup(stageTheme));
    scene.add(stageHolder);

    const cafeStageGroup = new THREE.Group();
    cafeStageGroup.visible = false;
    scene.add(cafeStageGroup);

    const ctxObj = {
      scene,
      camera,
      controls,
      hemiLight,
      keyLight,
      rimLight,
      stageHolder,
      cafeStageGroup,
      model: null as THREE.Object3D | null,
      soloOffset: new THREE.Vector3(),
      mixer: null as THREE.AnimationMixer | null,
      rawClips: [] as TaggedAnimationClip[],
      activeAction: null as THREE.AnimationAction | null,
      defaultCamPos: new THREE.Vector3(0.9, 1.0, 2.5),
      defaultTarget: new THREE.Vector3(0, 0.55, 0),
      cafeCamPos: null as THREE.Vector3 | null,
      cafeTarget: null as THREE.Vector3 | null,
      loadedFurnId: null as number | null,
      furnitureModel: null as THREE.Object3D | null,
      furnitureMixer: null as THREE.AnimationMixer | null,
      furnitureAction: null as THREE.AnimationAction | null,
      furnitureClips: [] as THREE.AnimationClip[],
      coActors: new Map<string, CoActorRuntime>(),
      maxAnisotropy,
    };
    threeRef.current = ctxObj;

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

    const advanceSequenceToStep = (
      nextStepIdx: number,
      overflowSec: number
    ) => {
      const seq = seqRuntimeRef.current;
      const nextStep = seq.steps[nextStepIdx];
      const nextClip = nextStep ? ctxObj.rawClips[nextStep.clipIndex] : undefined;
      if (!ctxObj.mixer || !nextStep || !nextClip) return;

      if (ctxObj.model) {
        resetClipVisibilityTracks(ctxObj.model, ctxObj.rawClips);
        applyClipPropVisibility(ctxObj.model, nextClip, bodyVariantRef.current);
      }

      const prevAction = ctxObj.activeAction;
      const prevDur = Math.max(0.01, prevAction?.getClip().duration || 0.5);
      const nextDur = Math.max(0.01, nextClip.duration || 0.5);
      const nextAction = ctxObj.mixer.clipAction(nextClip);
      const initialStepElapsed = Math.min(Math.max(0, overflowSec), Math.max(0, nextDur * 0.1));

      nextAction.reset();
      nextAction.enabled = true;
      nextAction.setEffectiveTimeScale(1);
      nextAction.setEffectiveWeight(1);
      nextAction.setLoop(THREE.LoopRepeat, Infinity);
      nextAction.time = initialStepElapsed % nextDur;
      nextAction.play();
      nextAction.paused = false;

      if (prevAction && prevAction !== nextAction) {
        const fadeSec = Math.min(0.1, prevDur * 0.2, nextDur * 0.2);
        nextAction.crossFadeFrom(prevAction, fadeSec, false);
      } else {
        ctxObj.mixer.update(0);
      }

      ctxObj.activeAction = nextAction;
      seq.stepIndex = nextStepIdx;
      seq.stepElapsed = initialStepElapsed;
      if (!disposed) {
        setSeqCurrentStepIdx(nextStepIdx);
        setActiveClipIdx(nextStep.clipIndex);
      }
    };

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

      const animActive = Boolean(
        ctxObj.mixer &&
          ctxObj.activeAction &&
          isPlayingRef.current &&
          !isScrubbingRef.current
      );

      if (ctxObj.mixer && ctxObj.activeAction && animActive) {
          const dt = delta * speedRef.current;
          ctxObj.activeAction.paused = false;
          ctxObj.mixer.update(dt);

          if (seqRuntimeRef.current.active && seqRuntimeRef.current.steps.length > 0) {
            const seq = seqRuntimeRef.current;
            const curStep = seq.steps[seq.stepIndex];
            if (curStep) {
              const curStepDur = getStepDuration(curStep);
              seq.stepElapsed += dt;
              if (seq.stepElapsed >= curStepDur) {
                const overflow = seq.stepElapsed - curStepDur;
                const nextIdx = seq.stepIndex + 1;
                if (nextIdx < seq.steps.length) {
                  advanceSequenceToStep(nextIdx, overflow);
                } else if (seq.loopSequence) {
                  advanceSequenceToStep(0, overflow);
                } else {
                  seq.stepElapsed = curStepDur;
                  ctxObj.activeAction.paused = true;
                  isPlayingRef.current = false;
                  if (!disposed) setIsPlaying(false);
                  markDirty(2);
                }
              }

              const activeStepNow = seq.steps[seq.stepIndex];
              if (activeStepNow) {
                const totalDur = Math.max(0.01, getSequenceTotalDuration(seq.steps));
                const globalTime = Math.min(
                  totalDur,
                  getSequenceStepStartOffset(seq.steps, seq.stepIndex) +
                    Math.min(seq.stepElapsed, getStepDuration(activeStepNow))
                );
                if (timeSliderRef.current) {
                  timeSliderRef.current.max = String(totalDur);
                  timeSliderRef.current.value = String(globalTime);
                }
                if (timeTextRef.current) {
                  timeTextRef.current.textContent = `${formatTime(globalTime)} / ${formatTime(totalDur)}`;
                }
              }
            }
          } else {
            const clipDur = Math.max(0.01, ctxObj.activeAction.getClip().duration);
            const rawTime = ctxObj.activeAction.time;
            syncCafeStageToTime(rawTime);
            const curTime = rawTime % clipDur;
            if (timeSliderRef.current) {
              timeSliderRef.current.value = String(curTime);
            }
            if (timeTextRef.current) {
              timeTextRef.current.textContent = `${formatTime(curTime)} / ${formatTime(clipDur)}`;
            }
          }
      }

      prevCamPos.copy(camera.position);
      prevTarget.copy(controls.target);
      controls.autoRotate = autoRotateRef.current;
      controls.autoRotateSpeed = 2.0;
      controls.update();

      const camMoved =
        prevCamPos.distanceToSquared(camera.position) > 1e-10 ||
        prevTarget.distanceToSquared(controls.target) > 1e-10;

      if (animActive || autoRotateRef.current || camMoved || dirtyFramesRef.current > 0) {
        if (dirtyFramesRef.current > 0) dirtyFramesRef.current -= 1;
        renderer.render(scene, camera);
      }
    };
    rafId = requestAnimationFrame(renderLoop);

    let loadedRoot: THREE.Object3D | null = null;

    (async () => {
      try {
        let arrayBuf = getCachedStudentGlb(modelFile);
        if (arrayBuf) {
          if (!disposed) {
            setLoadProgress({ loadedBytes: arrayBuf.byteLength, totalBytes: arrayBuf.byteLength });
          }
        } else {
          const url = getSdModelGlbUrl(modelFile);
          const res = await fetch(url, { signal: abortController.signal });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);

          const contentLen = Number(res.headers.get("content-length") || 0) || (sizeKB || 0) * 1024;
          if (res.body) {
            const reader = res.body.getReader();
            const chunks: Uint8Array[] = [];
            let received = 0;
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value) {
                chunks.push(value);
                received += value.byteLength;
                if (!disposed) {
                  setLoadProgress({ loadedBytes: received, totalBytes: contentLen });
                }
              }
            }
            const merged = new Uint8Array(received);
            let offset = 0;
            for (const chunk of chunks) {
              merged.set(chunk, offset);
              offset += chunk.byteLength;
            }
            arrayBuf = merged.buffer;
          } else {
            arrayBuf = await res.arrayBuffer();
          }
          if (!disposed) {
            setCachedStudentGlb(modelFile, arrayBuf);
          }
        }

        if (disposed || !arrayBuf) return;

        const loader = new GLTFLoader();
        loader.parse(
          arrayBuf.slice(0),
          "",
          (gltf) => {
            if (disposed) {
              disposeObjectResources(gltf.scene);
              return;
            }
            const model = gltf.scene;
            loadedRoot = model;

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
                    for (const tex of [mat.map, mat.emissiveMap, mat.normalMap, mat.roughnessMap]) {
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

            scene.add(model);
            ctxObj.model = model;

            const rawClips = gltf.animations || [];
            attachDetachedHaloToHead(model, rawClips);
            setHasDualBody(hasDualBodyOutfits(model));

            const mixer = new THREE.AnimationMixer(model);
            ctxObj.mixer = mixer;
            ctxObj.rawClips = rawClips;

            // Prefer Cafe_Idle -> Formation_Idle -> Normal_Idle -> 0
            const preferredNames = ["Cafe_Idle", "Formation_Idle", "Normal_Idle"];
            let defaultIdx = 0;
            for (const pName of preferredNames) {
              const foundIdx = ctxObj.rawClips.findIndex((c) => c.name === pName);
              if (foundIdx >= 0) {
                defaultIdx = foundIdx;
                break;
              }
            }

            if (ctxObj.rawClips[defaultIdx]) {
              applyClipPropVisibility(model, ctxObj.rawClips[defaultIdx], bodyVariantRef.current);
              const initialAction = mixer.clipAction(ctxObj.rawClips[defaultIdx]);
              initialAction.play();
              mixer.update(0);
              ctxObj.activeAction = initialAction;
            }

            model.updateMatrixWorld(true);
            const box = computeVisibleBoundingBox(model);
            if (!box.isEmpty()) {
              const center = box.getCenter(new THREE.Vector3());
              const size = box.getSize(new THREE.Vector3());
              model.position.x -= center.x;
              model.position.z -= center.z;
              model.position.y -= box.min.y;
              model.updateMatrixWorld(true);
              ctxObj.soloOffset.copy(model.position);

              const h = Math.max(size.y, 0.8);
              const targetY = h * 0.48;
              ctxObj.defaultTarget.set(0, targetY, 0);
              ctxObj.defaultCamPos.set(h * 0.55, h * 0.65, h * 2.15);
              controls.target.copy(ctxObj.defaultTarget);
              camera.position.copy(ctxObj.defaultCamPos);
              controls.update();
            }

            const parsed: ParsedClipItem[] = ctxObj.rawClips.map((c, index) => ({
              index,
              rawName: c.name || `Motion_${index}`,
              label: formatAnimLabel(c.name || `Motion_${index}`),
              category: classifyClipCategory(c.name || ""),
              duration: c.duration || 0,
              isFurnitureClip: false,
            }));

            setClips(parsed);
            const defaultCat = parsed[defaultIdx]?.category || "cafe";
            setActiveCategory(defaultCat);
            setActiveClipIdx(defaultIdx);

            const firstDur = ctxObj.rawClips[defaultIdx]?.duration || 0.01;
            if (timeSliderRef.current) {
              timeSliderRef.current.max = String(Math.max(0.01, firstDur));
              timeSliderRef.current.value = "0";
            }
            if (timeTextRef.current) {
              timeTextRef.current.textContent = `0.00s / ${formatTime(firstDur)}`;
            }
            setLoadPhase("ready");
            markDirty(4);
          },
          (parseErr) => {
            if (disposed) return;
            console.error("GLB parse error:", parseErr);
            setErrorMessage("3Dモデルの解析に失敗しました。");
            setLoadPhase("error");
          }
        );
      } catch (err: unknown) {
        if (disposed || (err instanceof Error && err.name === "AbortError")) return;
        setErrorMessage(
          err instanceof Error ? err.message : "3Dモデルの読み込みに失敗しました。"
        );
        setLoadPhase("error");
      }
    })();

    return () => {
      disposed = true;
      abortController.abort();
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.removeEventListener("change", onControlChange);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      }
      controls.dispose();
      if (ctxObj.mixer && loadedRoot) {
        ctxObj.mixer.stopAllAction();
        ctxObj.mixer.uncacheRoot(loadedRoot);
      }
      if (ctxObj.furnitureMixer && ctxObj.furnitureModel) {
        ctxObj.furnitureMixer.stopAllAction();
        ctxObj.furnitureMixer.uncacheRoot(ctxObj.furnitureModel);
      }
      for (const co of ctxObj.coActors.values()) {
        co.mixer.stopAllAction();
        co.mixer.uncacheRoot(co.model);
      }
      if (loadedRoot) disposeObjectResources(loadedRoot);
      disposeObjectResources(cafeStageGroup);
      ctxObj.coActors.clear();
      disposeObjectResources(stageHolder);
      renderer.dispose();
      threeRef.current = null;
    };
    // stageTheme & lightMode handled dynamically in separate effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelFile, reloadNonce]);

  // Dynamic Stage Theme & Lighting update without reloading GLB
  useEffect(() => {
    const ctx = threeRef.current;
    if (!ctx) return;

    ctx.scene.background = new THREE.Color(
      stageTheme === "tactical" ? 0x0f172a : stageTheme === "cafe" ? 0xfcf6ed : 0xe9f4fc
    );
    disposeObjectResources(ctx.stageHolder);
    ctx.stageHolder.clear();
    ctx.stageHolder.add(buildStageMeshGroup(stageTheme));

    ctx.hemiLight.intensity = lightMode === "anime" ? 1.55 : 0.9;
    ctx.keyLight.intensity = lightMode === "anime" ? 0.95 : 1.75;
    ctx.rimLight.intensity = lightMode === "anime" ? 0.45 : 0.75;
    markDirty(4);
  }, [stageTheme, lightMode, markDirty]);

  useEffect(() => {
    const ctx = threeRef.current;
    if (!ctx?.model) return;
    applyClipPropVisibility(
      ctx.model,
      ctx.activeAction?.getClip() || null,
      bodyVariant
    );
    for (const co of ctx.coActors.values()) {
      if (co.visible) {
        applyClipPropVisibility(co.model, co.action?.getClip() || null, bodyVariant);
      }
    }
    markDirty(4);
  }, [bodyVariant, markDirty]);

  // Effect A: Load Cafe Furniture Catalog & Inject Furniture-Attached Clips for Active Student
  useEffect(() => {
    let cancelled = false;
    setStudentFurnitures([]);
    setActiveFurnitureId(null);
    setEnabledCoStudentIds([]);
    setCafeGroupMode("all");
    hasFramedFurnIdRef.current = null;
    cafePacksRef.current = new Map();

    if (loadPhase !== "ready") return;
    const ctx = threeRef.current;
    if (!ctx?.model) return;

    (async () => {
      const catalog = await fetchCafeInteractionsCatalog();
      if (cancelled || !catalog) return;

      const furnIds = catalog.byStudentId[String(studentId)] || [];
      const furnList: CafeFurnitureMeta[] = furnIds
        .map((id) => catalog.byFurnitureId[String(id)])
        .filter((f): f is CafeFurnitureMeta => Boolean(f));

      if (furnList.length === 0 && modelFile) {
        for (const f of Object.values(catalog.byFurnitureId)) {
          if (f.participants.some((p) => p.modelFile === modelFile)) {
            furnList.push(f);
          }
        }
      }
      if (cancelled || furnList.length === 0) return;

      // Download all R2 interaction packs BEFORE exposing studentFurnitures/rebuilt clips
      // so Effect B never spawns co-actors before pack clips are ready.
      const packs = await Promise.all(
        furnList.map(async (f) => ({
          furn: f,
          pack: await fetchCafeInteractionPack(f.packKey),
        }))
      );
      if (cancelled) return;
      const curCtx = threeRef.current;
      if (!curCtx?.model) return;

      const stripCh = (nm: string) => nm.replace(/^ch\d{4}(?:_\d+)?_/i, "").toLowerCase();
      const newlyAddedClips: THREE.AnimationClip[] = [];

      for (const { furn, pack } of packs) {
        if (!pack) continue;
        cafePacksRef.current.set(furn.id, pack);

        const mePart =
          furn.participants.find((p) => p.studentId === studentId) ||
          furn.participants.find((p) => p.modelFile === modelFile);

        const packedList =
          pack.studentClipsByStudentId[String(studentId)] ||
          (mePart ? pack.studentClipsByStudentId[String(mePart.studentId)] : undefined) ||
          [];

        // Tag existing embedded clips belonging to this furniture
        for (const existing of curCtx.rawClips) {
          const exLow = existing.name.toLowerCase();
          if (
            mePart?.clipNames.some(
              (cn) => cn.toLowerCase() === exLow || stripCh(cn) === stripCh(existing.name)
            )
          ) {
            existing.__furnId = furn.id;
            existing.__furnName = furn.name;
          }
        }

        // Inject missing clips (or merge `.visible` overlay tracks onto embedded clips) from R2 pack
        for (const cj of packedList) {
          const existingClip = curCtx.rawClips.find(
            (rc) =>
              rc.name.toLowerCase() === cj.name.toLowerCase() ||
              (cj.name.toLowerCase().includes("cafe_") && stripCh(rc.name) === stripCh(cj.name))
          );
          if (existingClip) {
            const parsedClip = deserializeAnimationClip(cj);
            if (mergeVisibilityTracksIntoClip(existingClip, parsedClip)) {
              curCtx.mixer?.uncacheClip(existingClip);
              if (curCtx.activeAction?.getClip() === existingClip && curCtx.model) {
                applyClipPropVisibility(curCtx.model, existingClip, bodyVariantRef.current);
                curCtx.mixer?.update(0);
              }
            }
            continue;
          }
          const animClip = deserializeAnimationClip(cj) as TaggedAnimationClip;
          animClip.__furnId = furn.id;
          animClip.__furnName = furn.name;
          curCtx.rawClips.push(animClip);
          newlyAddedClips.push(animClip);
        }
      }

      if (newlyAddedClips.length > 0) {
        attachDetachedHaloToHead(curCtx.model, newlyAddedClips);
      }

      // Rebuild ParsedClipItem[] so newly unlocked furniture motions appear under カフェ tab
      const rebuilt: ParsedClipItem[] = curCtx.rawClips.map((c, index) => {
        if (c.__furnId) {
          const furn = furnList.find((f) => f.id === c.__furnId);
          const mePart = furn?.participants.find(
            (p) => p.studentId === studentId || p.modelFile === modelFile
          );
          const hasBoth = Boolean(
            mePart?.defaultSoloClip &&
              mePart?.defaultGroupClip &&
              mePart.defaultSoloClip !== mePart.defaultGroupClip
          );
          return {
            index,
            rawName: c.name || `Motion_${index}`,
            label: formatCafeFurnitureClipLabel(
              c.name || "",
              c.__furnName || furn?.name || "家具",
              c.name === mePart?.defaultSoloClip,
              c.name === mePart?.defaultGroupClip,
              hasBoth
            ),
            category: "cafe",
            duration: c.duration || 0,
            isFurnitureClip: true,
          };
        }
        return {
          index,
          rawName: c.name || `Motion_${index}`,
          label: formatAnimLabel(c.name || `Motion_${index}`),
          category: classifyClipCategory(c.name || ""),
          duration: c.duration || 0,
          isFurnitureClip: false,
        };
      });
      studentFurnituresRef.current = furnList;
      setStudentFurnitures(furnList);
      setClips(rebuilt);
    })();

    return () => {
      cancelled = true;
    };
  }, [loadPhase, studentId, modelFile, reloadNonce]);

  // Effect B: Spawn & Synchronize Simultaneous 3D Furniture and Co-Participating Students
  useEffect(() => {
    if (loadPhase !== "ready") return;
    const ctx = threeRef.current;
    if (!ctx?.model) return;

    const seq = ++cafeStageSeqRef.current;

    if (!activeFurnitureId || !showCafeFurniture) {
      ctx.cafeStageGroup.position.set(0, 0, 0);
      ctx.model.position.copy(ctx.soloOffset);
      ctx.cafeStageGroup.visible = false;
      setCafeStageLoading(false);
      markDirty(4);
      return;
    }

    const furn = studentFurnitures.find((f) => f.id === activeFurnitureId);
    if (!furn) return;

    ctx.cafeStageGroup.position.set(0, 0, 0);
    ctx.model.position.set(0, 0, 0);
    ctx.cafeStageGroup.visible = true;

    const curStudentClipName = ctx.rawClips[activeClipIdx]?.name || "";

    (async () => {
      setCafeStageLoading(true);
      try {
        let pack = cafePacksRef.current.get(activeFurnitureId);
        if (!pack) {
          const fetched = await fetchCafeInteractionPack(furn.packKey);
          if (seq !== cafeStageSeqRef.current || !threeRef.current) return;
          if (fetched) {
            cafePacksRef.current.set(furn.id, fetched);
            pack = fetched;
          }
        }

        // 1. Load or swap 3D furniture GLB at (0,0,0)
        if (ctx.loadedFurnId !== furn.id) {
          if (ctx.furnitureMixer) {
            ctx.furnitureMixer.stopAllAction();
            if (ctx.furnitureModel) {
              ctx.furnitureMixer.uncacheRoot(ctx.furnitureModel);
            }
            ctx.furnitureMixer = null;
          }
          if (ctx.furnitureModel) {
            ctx.cafeStageGroup.remove(ctx.furnitureModel);
            disposeObjectResources(ctx.furnitureModel);
            ctx.furnitureModel = null;
          }
          ctx.furnitureAction = null;
          ctx.furnitureClips = [];
          ctx.loadedFurnId = furn.id;

          const fBuf = await fetchCachedGlbArrayBuffer(
            getFurnitureModelGlbUrl(furn.modelFile)
          );
          if (seq !== cafeStageSeqRef.current || !threeRef.current) return;

          const fGltf = await new GLTFLoader().parseAsync(fBuf.slice(0), "");
          if (seq !== cafeStageSeqRef.current || !threeRef.current) return;

          const fRoot = fGltf.scene;
          const remDummy: THREE.Object3D[] = [];
          fRoot.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const nameCandidate = `${obj.name || ""} ${obj.parent?.name || ""}`;
              if (
                /^(OL_|Shadow|Collider|HitBox|Dummy)/i.test(obj.name || "") ||
                /(?:^|\s)[^\s]*_(cover|hole)(?:\s|$)/i.test(nameCandidate)
              ) {
                remDummy.push(obj);
              }
            }
          });
          for (const d of remDummy) d.parent?.remove(d);

          const fClips = (pack?.furnitureClips || []).map(deserializeAnimationClip);
          const animatedFurnNodes = new Set<string>();
          for (const fc of fClips) {
            for (const tr of fc.tracks) {
              if (tr.name.endsWith(".visible") || tr.name.endsWith(".scale")) {
                const nm = tr.name.replace(/\.(visible|scale)$/, "");
                if (nm) animatedFurnNodes.add(nm);
              }
            }
          }
          prepareFurnitureMaterials(fRoot, animatedFurnNodes);
          ctx.cafeStageGroup.add(fRoot);
          ctx.furnitureModel = fRoot;

          ctx.furnitureClips = fClips;
          if (fClips.length > 0) {
            ctx.furnitureMixer = new THREE.AnimationMixer(fRoot);
          }
        } else if (
          ctx.furnitureModel &&
          ctx.furnitureClips.length === 0 &&
          pack?.furnitureClips?.length
        ) {
          const fClips = pack.furnitureClips.map(deserializeAnimationClip);
          ctx.furnitureClips = fClips;
          ctx.furnitureMixer = new THREE.AnimationMixer(ctx.furnitureModel);
        }

        // Update matching furniture animation clip
        if (ctx.furnitureMixer && ctx.furnitureClips.length > 0) {
          const pickedFClip = pickMatchingFurnitureClip(
            curStudentClipName,
            furn,
            ctx.furnitureClips,
            cafeGroupMode
          );
          if (pickedFClip) {
            const nextFAct = ctx.furnitureMixer.clipAction(pickedFClip);
            if (ctx.furnitureAction !== nextFAct) {
              if (ctx.furnitureModel) {
                resetClipVisibilityTracks(ctx.furnitureModel, ctx.furnitureClips);
              }
              ctx.furnitureAction?.stop();
              nextFAct.reset().play();
              ctx.furnitureMixer.update(0);
              ctx.furnitureAction = nextFAct;
            }
          }
        }

        // 2. Load/toggle co-participating students at (0,0,0)
        const desiredIds = new Set(
          enabledCoStudentIds.filter((id) => id !== studentId)
        );
        for (const [, co] of ctx.coActors.entries()) {
          const keep =
            furn.participants.some((p) => p.studentId === co.studentId) &&
            desiredIds.has(co.studentId);
          co.visible = keep;
          co.model.visible = keep;
        }

        const coToLoad = furn.participants.filter(
          (p) =>
            p.studentId !== studentId &&
            desiredIds.has(p.studentId)
        );

        await Promise.all(
          coToLoad.map(async (p) => {
            const actorKey = `${furn.id}_${p.studentId}`;
            let co = ctx.coActors.get(actorKey);
            if (!co) {
              const sBuf = await fetchCachedGlbArrayBuffer(
                getSdModelGlbUrl(p.modelFile)
              );
              if (seq !== cafeStageSeqRef.current || !threeRef.current) return;

              const sGltf = await new GLTFLoader().parseAsync(sBuf.slice(0), "");
              if (seq !== cafeStageSeqRef.current || !threeRef.current) return;

              const coRoot = sGltf.scene;
              prepareSdStudentMaterials(coRoot, ctx.maxAnisotropy);
              const stripCh = (nm: string) =>
                nm.replace(/^ch\d{4}(?:_\d+)?_/i, "").toLowerCase();
              const coClips: THREE.AnimationClip[] = [...(sGltf.animations || [])];
              for (const cj of pack?.studentClipsByStudentId[String(p.studentId)] || []) {
                const parsedCo = deserializeAnimationClip(cj);
                const existingCo = coClips.find(
                  (c) =>
                    c.name.toLowerCase() === parsedCo.name.toLowerCase() ||
                    (parsedCo.name.toLowerCase().includes("cafe_") &&
                      stripCh(c.name) === stripCh(parsedCo.name))
                );
                if (existingCo) {
                  mergeVisibilityTracksIntoClip(existingCo, parsedCo);
                } else {
                  coClips.push(parsedCo);
                }
              }
              attachDetachedHaloToHead(coRoot, coClips);
              const coMixer = new THREE.AnimationMixer(coRoot);
              ctx.cafeStageGroup.add(coRoot);

              co = {
                studentId: p.studentId,
                name: p.name,
                modelFile: p.modelFile,
                model: coRoot,
                mixer: coMixer,
                action: null,
                clips: coClips,
                visible: true,
              };
              ctx.coActors.set(actorKey, co);
            } else if (pack?.studentClipsByStudentId[String(p.studentId)]?.length) {
              const stripCh = (nm: string) =>
                nm.replace(/^ch\d{4}(?:_\d+)?_/i, "").toLowerCase();
              const extraClips: THREE.AnimationClip[] = [];
              for (const cj of pack.studentClipsByStudentId[String(p.studentId)]) {
                const parsedCo = deserializeAnimationClip(cj);
                const existingCo = co.clips.find(
                  (c) =>
                    c.name.toLowerCase() === parsedCo.name.toLowerCase() ||
                    (parsedCo.name.toLowerCase().includes("cafe_") &&
                      stripCh(c.name) === stripCh(parsedCo.name))
                );
                if (existingCo) {
                  if (mergeVisibilityTracksIntoClip(existingCo, parsedCo)) {
                    co.mixer.uncacheClip(existingCo);
                  }
                } else {
                  extraClips.push(parsedCo);
                }
              }
              if (extraClips.length > 0) {
                attachDetachedHaloToHead(co.model, extraClips);
                co.clips.push(...extraClips);
              }
            }

            co.visible = true;
            co.model.visible = true;

            const isGroupIdle = /_Idle$/i.test(curStudentClipName);
            const targetCoClipName = isGroupIdle
              ? p.clipNames.find((cn) => /_0[23]_Idle$/i.test(cn)) ||
                p.clipNames.find((cn) => /_Idle$/i.test(cn)) ||
                p.defaultGroupClip ||
                p.clipNames[0]
              : p.defaultGroupClip || p.defaultSoloClip || p.clipNames[0];

            const coClip =
              co.clips.find((c) => c.name === targetCoClipName) ||
              co.clips.find((c) =>
                p.clipNames.some((cn) => cn.toLowerCase() === c.name.toLowerCase())
              ) ||
              null;

            if (coClip) {
              resetClipVisibilityTracks(co.model, co.clips);
              applyClipPropVisibility(co.model, coClip, bodyVariant);
              const nextCoAct = co.mixer.clipAction(coClip);
              if (co.action !== nextCoAct) {
                co.action?.stop();
                nextCoAct.reset().play();
                co.mixer.update(0);
                co.action = nextCoAct;
              }
            }
          })
        );

        if (seq !== cafeStageSeqRef.current || !threeRef.current) return;

        // Sync mixers at current clip time, then lift wall/window furniture & students so nothing penetrates below floor y=0
        syncCafeStageToTime(ctx.activeAction?.time || 0);

        ctx.cafeStageGroup.position.set(0, 0, 0);
        if (ctx.model) ctx.model.position.set(0, 0, 0);
        ctx.cafeStageGroup.updateMatrixWorld(true);
        ctx.model?.updateMatrixWorld(true);

        const groundRefBox = new THREE.Box3();
        let hasBackdropPlane = false;
        ctx.cafeStageGroup.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh || !mesh.visible) return;
          const mName = `${mesh.name || ""} ${mesh.parent?.name || ""}`;
          if (isFurnitureBackdropMesh(mesh.name || "") || isFurnitureBackdropMesh(mesh.parent?.name || "")) {
            if (/_(sky|out)(?:\s|$)/i.test(mName)) hasBackdropPlane = true;
            return;
          }
          groundRefBox.expandByObject(mesh, true);
        });
        if (ctx.model) {
          const stuGroundBox = computeVisibleBoundingBox(ctx.model);
          if (!stuGroundBox.isEmpty() && stuGroundBox.min.y > -4.0) {
            groundRefBox.union(stuGroundBox);
          }
        }
        for (const co of ctx.coActors.values()) {
          if (!co.visible) continue;
          const coGroundBox = computeVisibleBoundingBox(co.model);
          if (!coGroundBox.isEmpty() && coGroundBox.min.y > -4.0) {
            groundRefBox.union(coGroundBox);
          }
        }

        if (!groundRefBox.isEmpty() && groundRefBox.min.y < -0.08 && groundRefBox.min.y > -4.0) {
          const liftY = -groundRefBox.min.y;
          ctx.cafeStageGroup.position.y = liftY;
          if (ctx.model) ctx.model.position.y = liftY;
          ctx.cafeStageGroup.updateMatrixWorld(true);
          ctx.model?.updateMatrixWorld(true);
        }

        if (hasFramedFurnIdRef.current !== furn.id) {
          hasFramedFurnIdRef.current = furn.id;
          const comboBox = new THREE.Box3();
          ctx.cafeStageGroup.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh || !mesh.visible) return;
            if (isFurnitureBackdropMesh(mesh.name || "") || isFurnitureBackdropMesh(mesh.parent?.name || "")) {
              return;
            }
            comboBox.expandByObject(mesh, true);
          });
          if (ctx.model) {
            const stuBox = computeVisibleBoundingBox(ctx.model);
            if (!stuBox.isEmpty()) comboBox.union(stuBox);
          }
          if (!comboBox.isEmpty()) {
            const c = comboBox.getCenter(new THREE.Vector3());
            const sz = comboBox.getSize(new THREE.Vector3());
            const fovRad = (ctx.camera.fov * Math.PI) / 180;
            const dist = Math.max(
              (sz.length() / (2 * Math.tan(fovRad / 2))) * 1.12,
              2.6
            );
            const camTarget = new THREE.Vector3(c.x, Math.max(c.y, 0.45), c.z);
            const camPos = hasBackdropPlane
              ? new THREE.Vector3(c.x - dist * 0.78, c.y + dist * 0.22, c.z + dist * 0.56)
              : new THREE.Vector3(c.x + dist * 0.44, c.y + dist * 0.36, c.z + dist * 0.86);
            ctx.cafeTarget = camTarget;
            ctx.cafeCamPos = camPos;
            ctx.controls.target.copy(camTarget);
            ctx.camera.position.copy(camPos);
            ctx.controls.update();
          }
        }
      } catch (err) {
        console.warn("Cafe furniture stage load error:", err);
      } finally {
        if (seq === cafeStageSeqRef.current) {
          setCafeStageLoading(false);
          markDirty(4);
        }
      }
    })();
  }, [
    loadPhase,
    activeFurnitureId,
    showCafeFurniture,
    cafeGroupMode,
    enabledCoStudentIds,
    activeClipIdx,
    bodyVariant,
    studentId,
    studentFurnitures,
  ]);

  // Effect C: Play & sync musical Cafe furniture stage BGM (Idol Live Stage 210354, Dress Hina Piano 15305, DJ Stage 17304)
  useEffect(() => {
    const bgmInfo =
      loadPhase === "ready" && activeFurnitureId && showCafeFurniture
        ? CAFE_STAGE_BGM_MAP[activeFurnitureId]
        : undefined;

    if (!bgmInfo) {
      if (stageAudioRef.current) {
        stageAudioRef.current.pause();
        stageAudioRef.current.src = "";
        stageAudioRef.current = null;
      }
      return;
    }

    let audio = stageAudioRef.current;
    if (!audio || audio.dataset.furnId !== String(activeFurnitureId)) {
      if (audio) {
        audio.pause();
        audio.src = "";
      }
      audio = new Audio(bgmInfo.src);
      audio.loop = true;
      audio.volume = 0.55;
      audio.dataset.furnId = String(activeFurnitureId);
      stageAudioRef.current = audio;
    }

    if (isPlaying && !stageBgmMuted) {
      void audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [loadPhase, activeFurnitureId, showCafeFurniture, isPlaying, stageBgmMuted]);

  useEffect(() => {
    return () => {
      if (stageAudioRef.current) {
        stageAudioRef.current.pause();
        stageAudioRef.current.src = "";
        stageAudioRef.current = null;
      }
    };
  }, [modelFile]);

  // Escape key & scroll lock for fullscreen 3D viewer mode
  useEffect(() => {
    if (!isFullscreen) return;
    setFullscreenUiHidden(false);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isFullscreen]);

  const handleSitOnFurniture = (furn: CafeFurnitureMeta) => {
    const ctx = threeRef.current;
    if (!ctx) return;
    const mePart =
      furn.participants.find((p) => p.studentId === studentId) ||
      furn.participants.find((p) => p.modelFile === modelFile);
    const others = furn.participants
      .filter((p) => p.studentId !== (mePart?.studentId ?? studentId))
      .map((p) => p.studentId);

    const nextMode: "all" | "solo" = furn.isMultiStudent ? "all" : "solo";
    setActiveFurnitureId(furn.id);
    setShowCafeFurniture(true);
    setCafeGroupMode(nextMode);
    setEnabledCoStudentIds(nextMode === "all" ? others : []);
    setActiveCategory("cafe");

    const preferredClipName =
      nextMode === "all"
        ? mePart?.defaultGroupClip || mePart?.clipNames[0]
        : mePart?.defaultSoloClip || mePart?.clipNames[0];

    let idx = preferredClipName
      ? ctx.rawClips.findIndex((c) => c.name === preferredClipName)
      : -1;
    if (idx < 0) {
      idx = ctx.rawClips.findIndex((c) => c.__furnId === furn.id);
    }
    if (idx >= 0) {
      applyClipSelection(idx, true);
    }
  };

  const handleSetCafeGroupMode = (nextMode: "all" | "solo") => {
    const furn = studentFurnitures.find((f) => f.id === activeFurnitureId);
    const ctx = threeRef.current;
    if (!furn || !ctx) return;
    const mePart =
      furn.participants.find((p) => p.studentId === studentId) ||
      furn.participants.find((p) => p.modelFile === modelFile);
    const others = furn.participants
      .filter((p) => p.studentId !== (mePart?.studentId ?? studentId))
      .map((p) => p.studentId);

    setCafeGroupMode(nextMode);
    setEnabledCoStudentIds(nextMode === "all" ? others : []);

    const targetClipName =
      nextMode === "all"
        ? mePart?.defaultGroupClip || mePart?.clipNames[0]
        : mePart?.defaultSoloClip || mePart?.clipNames[0];
    if (targetClipName) {
      const idx = ctx.rawClips.findIndex(
        (c) => c.name === targetClipName && c.__furnId === furn.id
      );
      if (idx >= 0 && idx !== activeClipIdx) {
        applyClipSelection(idx, true);
      }
    }
  };

  const handleToggleCoStudent = (coSid: number) => {
    const nextIds = enabledCoStudentIds.includes(coSid)
      ? enabledCoStudentIds.filter((id) => id !== coSid)
      : [...enabledCoStudentIds, coSid];
    setEnabledCoStudentIds(nextIds);

    const furn = studentFurnitures.find((f) => f.id === activeFurnitureId);
    const ctx = threeRef.current;
    if (!furn || !ctx) return;

    const mePart =
      furn.participants.find((p) => p.studentId === studentId) ||
      furn.participants.find((p) => p.modelFile === modelFile);
    if (!mePart) return;

    if (nextIds.length > 0) {
      setCafeGroupMode("all");
      if (
        mePart.defaultGroupClip &&
        mePart.defaultSoloClip &&
        mePart.defaultGroupClip !== mePart.defaultSoloClip
      ) {
        const curName = ctx.rawClips[activeClipIdx]?.name || "";
        if (curName === mePart.defaultSoloClip) {
          const grpIdx = ctx.rawClips.findIndex(
            (c) => c.name === mePart.defaultGroupClip && c.__furnId === furn.id
          );
          if (grpIdx >= 0) applyClipSelection(grpIdx, true, true);
        }
      }
    } else {
      setCafeGroupMode("solo");
      if (
        mePart.defaultSoloClip &&
        mePart.defaultGroupClip &&
        mePart.defaultSoloClip !== mePart.defaultGroupClip
      ) {
        const curName = ctx.rawClips[activeClipIdx]?.name || "";
        if (curName === mePart.defaultGroupClip) {
          const soloIdx = ctx.rawClips.findIndex(
            (c) => c.name === mePart.defaultSoloClip && c.__furnId === furn.id
          );
          if (soloIdx >= 0) applyClipSelection(soloIdx, true, true);
        }
      }
    }
  };

  const categoryCounts = useMemo(() => {
    const map: Record<SdAnimCategory, number> = {
      cafe: 0,
      lobby: 0,
      exs: 0,
      combat: 0,
      other: 0,
    };
    for (const c of clips) map[c.category] += 1;
    return map;
  }, [clips]);

  const sequencePresets = useMemo(
    () =>
      buildMotionSequencePresets(clips, {
        moveLoops: seqMoveLoops,
        shootLoops: seqShootLoops,
        includeAttackDelay: seqIncludeDelay,
      }),
    [clips, seqMoveLoops, seqShootLoops, seqIncludeDelay]
  );

  const sequenceAddableClips = useMemo(
    () => clips.filter((c) => !c.isFurnitureClip),
    [clips]
  );

  const rebuildActivePresetIfAuto = (
    nextMoveLoops: number,
    nextShootLoops: number,
    nextIncludeDelay: boolean
  ) => {
    if (!activeSeqPresetId || activeSeqPresetId === "custom") return;
    const rebuilt = buildMotionSequencePresets(clips, {
      moveLoops: nextMoveLoops,
      shootLoops: nextShootLoops,
      includeAttackDelay: nextIncludeDelay,
    });
    const found = rebuilt.find((p) => p.id === activeSeqPresetId);
    if (found) {
      startSequence(found.id, found.steps, 0);
    }
  };

  const visibleClips = useMemo(() => {
    if (activeCategory === "sequence") return [];
    return clips.filter((c) => c.category === activeCategory);
  }, [clips, activeCategory]);

  const handleTogglePlay = useCallback(() => {
    const ctx = threeRef.current;
    const seq = seqRuntimeRef.current;
    const next = !isPlayingRef.current;

    if (next && seq.active && !seq.loopSequence && seq.steps.length > 0) {
      const lastIdx = seq.steps.length - 1;
      const curStep = seq.steps[seq.stepIndex];
      if (
        curStep &&
        seq.stepIndex >= lastIdx &&
        seq.stepElapsed >= getStepDuration(curStep) - 0.005
      ) {
        startSequence(activeSeqPresetId || "custom", seq.steps, 0);
        return;
      }
    }

    isPlayingRef.current = next;
    setIsPlaying(next);
    if (ctx?.activeAction) {
      ctx.activeAction.paused = !next;
    }
    if (ctx?.furnitureAction) {
      ctx.furnitureAction.paused = !next;
    }
    if (ctx) {
      for (const co of ctx.coActors.values()) {
        if (co.action) co.action.paused = !next;
      }
    }
    markDirty(4);
  }, [activeSeqPresetId, startSequence, markDirty]);

  // PC Spacebar Play/Pause shortcut when model is ready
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

  const handleScrub = (nextSec: number) => {
    const ctx = threeRef.current;
    if (!ctx?.mixer) return;
    const seq = seqRuntimeRef.current;

    if (seq.active && seq.steps.length > 0) {
      const totalDur = Math.max(0.01, getSequenceTotalDuration(seq.steps));
      const clamped = Math.min(Math.max(nextSec, 0), totalDur);
      const { stepIndex, stepElapsed, clipLocalTime } = resolveSequenceGlobalTime(
        seq.steps,
        clamped
      );
      const step = seq.steps[stepIndex];
      const clip = step ? ctx.rawClips[step.clipIndex] : undefined;
      if (!step || !clip) return;

      isPlayingRef.current = false;
      setIsPlaying(false);
      ctx.mixer.stopAllAction();
      if (ctx.model) {
        resetClipVisibilityTracks(ctx.model, ctx.rawClips);
        applyClipPropVisibility(ctx.model, clip, bodyVariantRef.current);
      }
      const act = ctx.mixer.clipAction(clip);
      act.reset();
      act.enabled = true;
      act.setEffectiveTimeScale(1);
      act.setEffectiveWeight(1);
      act.setLoop(THREE.LoopRepeat, Infinity);
      act.time = clipLocalTime;
      act.play();
      ctx.mixer.update(0);
      act.paused = true;
      ctx.activeAction = act;

      seq.stepIndex = stepIndex;
      seq.stepElapsed = stepElapsed;
      setSeqCurrentStepIdx(stepIndex);
      setActiveClipIdx(step.clipIndex);

      if (timeSliderRef.current) {
        timeSliderRef.current.max = String(totalDur);
        timeSliderRef.current.value = String(clamped);
      }
      if (timeTextRef.current) {
        timeTextRef.current.textContent = `${formatTime(clamped)} / ${formatTime(totalDur)}`;
      }
      markDirty(4);
      return;
    }

    if (!ctx.activeAction) return;
    const dur = Math.max(0.01, ctx.activeAction.getClip().duration);
    const clamped = Math.min(Math.max(nextSec, 0), dur);
    isPlayingRef.current = false;
    setIsPlaying(false);
    ctx.activeAction.paused = false;
    ctx.activeAction.time = clamped;
    ctx.mixer.update(0);
    ctx.activeAction.paused = true;
    syncCafeStageToTime(clamped);
    if (timeSliderRef.current) {
      timeSliderRef.current.value = String(clamped);
    }
    if (timeTextRef.current) {
      timeTextRef.current.textContent = `${formatTime(clamped)} / ${formatTime(dur)}`;
    }
    markDirty(4);
  };

  const handleStepFrame = (deltaFrames: number) => {
    const ctx = threeRef.current;
    const seq = seqRuntimeRef.current;
    if (seq.active && seq.steps.length > 0) {
      const totalDur = Math.max(0.01, getSequenceTotalDuration(seq.steps));
      const curStep = seq.steps[seq.stepIndex];
      const curGlobal = curStep
        ? getSequenceStepStartOffset(seq.steps, seq.stepIndex) +
          Math.min(seq.stepElapsed, getStepDuration(curStep))
        : 0;
      let next = curGlobal + deltaFrames / 30;
      if (next < 0) next = totalDur + next;
      if (next > totalDur) next = next % totalDur;
      handleScrub(Math.min(Math.max(next, 0), totalDur));
      return;
    }

    if (!ctx?.activeAction) return;
    const dur = Math.max(0.01, ctx.activeAction.getClip().duration);
    const cur = ctx.activeAction.time % dur;
    let next = cur + deltaFrames / 30;
    if (next < 0) next = dur + next;
    if (next > dur) next = next % dur;
    handleScrub(next);
  };

  const handleCopyPose = () => {
    const ctx = threeRef.current;
    const action = ctx?.activeAction;
    if (!action) return;
    const clip = action.getClip();
    const dur = Math.max(0.01, clip.duration);
    const payload = {
      studentId,
      model: modelFile,
      animation: clip.name,
      time: Number((action.time % dur).toFixed(3)),
    };
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(JSON.stringify(payload));
      setCopiedPose(true);
      setTimeout(() => setCopiedPose(false), 1800);
    }
  };

  const pct =
    loadProgress.totalBytes > 0
      ? Math.min(
          100,
          Math.round((loadProgress.loadedBytes / loadProgress.totalBytes) * 100)
        )
      : 0;

  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-[9999] w-screen h-[100dvh] flex flex-col bg-slate-950 text-slate-800 select-none overflow-hidden"
          : "flex flex-col w-full h-full bg-slate-900 text-slate-800 select-none overflow-hidden"
      }
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      {/* Top 3D Viewport Canvas Area */}
      <div className="relative flex-1 min-h-[200px] w-full overflow-hidden">
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {/* Top-left Status / Controls Hint */}
        <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1.5 pointer-events-none">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/75 backdrop-blur-md text-white text-[11px] font-bold border border-white/15 shadow">
            <Box className="w-3.5 h-3.5 text-sky-400" />
            {studentName} SD 3D
          </span>
          {loadPhase === "ready" && (
            <span className="hidden sm:inline-flex px-2.5 py-1 rounded-full bg-slate-950/60 backdrop-blur-md text-slate-200 text-[10px] font-semibold border border-white/10">
              左ドラッグ回転 ・ 右ドラッグ移動 ・ ホイール拡大縮小 ・ Space 再生/停止
            </span>
          )}
          {loadPhase === "ready" && activeSeqPresetId && seqSteps[seqCurrentStepIdx] && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600/90 backdrop-blur-md text-white text-[10.5px] font-black border border-emerald-300/40 shadow">
              <ListVideo className="w-3 h-3" />
              一連再生 {seqCurrentStepIdx + 1}/{seqSteps.length}: {seqSteps[seqCurrentStepIdx].label}
            </span>
          )}
        </div>

        {/* Fullscreen Toggle & UI Hide Controls (Top-Right of 3D Canvas, positioned below parent mode pills when not fullscreen) */}
        <div
          className={`absolute right-3 z-20 flex items-center gap-1.5 ${
            isFullscreen ? "top-3" : "bottom-2.5"
          }`}
        >
          {activeFurnitureId && CAFE_STAGE_BGM_MAP[activeFurnitureId] && showCafeFurniture && (
            <button
              type="button"
              onClick={() => setStageBgmMuted((m) => !m)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[10.5px] font-black border backdrop-blur-md shadow-lg transition cursor-pointer ${
                !stageBgmMuted
                  ? "bg-pink-500/90 text-white border-pink-300"
                  : "bg-slate-950/80 text-slate-300 border-white/15 hover:bg-slate-900"
              }`}
              title={CAFE_STAGE_BGM_MAP[activeFurnitureId].label}
            >
              {stageBgmMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{stageBgmMuted ? "音楽 OFF" : "音楽 ON"}</span>
            </button>
          )}
          {isFullscreen && (
            <button
              type="button"
              onClick={() => setFullscreenUiHidden((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-950/80 hover:bg-slate-800 text-slate-200 text-[10.5px] font-bold border border-white/20 shadow-lg backdrop-blur-md transition cursor-pointer"
              title={fullscreenUiHidden ? "操作パネルを表示" : "操作パネルを隠す"}
            >
              {fullscreenUiHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>{fullscreenUiHidden ? "UI表示" : "UI隠す"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-950/80 hover:bg-[#00aeef] text-white text-[10.5px] font-black border border-white/20 shadow-lg backdrop-blur-md transition cursor-pointer"
            title={isFullscreen ? "全画面表示を終了 (Esc)" : "画面全体を3Dビューにする"}
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>閉じる</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>全画面</span>
              </>
            )}
          </button>
        </div>

        {/* Loading Overlay */}
        {loadPhase === "loading" && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/70 backdrop-blur-xs text-white px-6 text-center gap-3">
            <div className="w-8 h-8 border-3 border-sky-400 border-t-transparent rounded-full animate-spin" />
            <div className="space-y-1">
              <div className="text-xs font-black tracking-wide">
                {studentName} の3D SDモデルを読み込み中... {pct > 0 ? `${pct}%` : ""}
              </div>
              <div className="text-[11px] text-slate-300 font-mono">
                {(loadProgress.loadedBytes / (1024 * 1024)).toFixed(2)} MB
                {loadProgress.totalBytes > 0
                  ? ` / ${(loadProgress.totalBytes / (1024 * 1024)).toFixed(2)} MB`
                  : ""}
              </div>
            </div>
            <div className="w-56 h-2 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-[#00aeef] transition-all duration-150"
                style={{ width: `${pct || 15}%` }}
              />
            </div>
          </div>
        )}

        {/* Error Overlay */}
        {loadPhase === "error" && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/85 text-white px-6 text-center gap-3">
            <p className="text-xs font-bold text-rose-300">{errorMessage}</p>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              再読み込み
            </button>
          </div>
        )}
      </div>

      {/* Bottom Animation Playback & Motion Selector Panel */}
      {(!isFullscreen || !fullscreenUiHidden) && (
      <div
        className={`bg-white border-t border-sky-200/80 px-3 ${
          isFullscreen
            ? "py-2 space-y-2 max-h-[38vh] overflow-y-auto"
            : compact
            ? "py-2 space-y-2"
            : "py-3 space-y-2.5"
        }`}
      >
        {/* Play / Pause / Frame Step (-1F/+1F) / Timeline Scrubber / Pose Copy / Speed */}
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
                一時停止
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                再生
              </>
            )}
          </button>

          <div className="inline-flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => handleStepFrame(-1)}
              disabled={loadPhase !== "ready"}
              className="px-1.5 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 border border-slate-200 disabled:opacity-40 text-[10px] font-mono font-bold text-slate-700 transition cursor-pointer"
              title="1フレーム戻す (-1/30秒)"
            >
              -1F
            </button>
            <button
              type="button"
              onClick={() => handleStepFrame(1)}
              disabled={loadPhase !== "ready"}
              className="px-1.5 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 border border-slate-200 disabled:opacity-40 text-[10px] font-mono font-bold text-slate-700 transition cursor-pointer"
              title="1フレーム進める (+1/30秒)"
            >
              +1F
            </button>
          </div>

          <input
            ref={timeSliderRef}
            type="range"
            min="0"
            max="1"
            step="0.01"
            defaultValue="0"
            disabled={loadPhase !== "ready"}
            onPointerDown={() => {
              isScrubbingRef.current = true;
            }}
            onPointerUp={() => {
              isScrubbingRef.current = false;
            }}
            onChange={(e) => handleScrub(Number(e.target.value))}
            className="flex-1 min-w-[90px] accent-[#00aeef] cursor-pointer"
            title="ドラッグして任意のポーズで一時停止・360°鑑賞できます"
          />

          <span
            ref={timeTextRef}
            className="text-[10.5px] font-mono font-bold text-slate-500 w-[86px] text-right shrink-0"
          >
            0.00s / 0.00s
          </span>

          <button
            type="button"
            onClick={handleCopyPose}
            disabled={loadPhase !== "ready"}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold disabled:opacity-40 transition cursor-pointer shrink-0 ${
              copiedPose
                ? "bg-emerald-50 border-emerald-300 text-emerald-700"
                : "bg-slate-50 hover:bg-sky-50 border-slate-200 text-slate-700"
            }`}
            title="現在停止中のポーズ秒数・モーション名をJSONでコピー"
          >
            {copiedPose ? (
              <>
                <Check className="w-3 h-3" />
                コピー済
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                時間コピー
              </>
            )}
          </button>

          <div className="inline-flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg border border-slate-200 shrink-0">
            {[0.25, 0.5, 1, 1.5].map((spd) => (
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

          {/* Collapsible Display / Stage / Camera Settings Menu */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setShowDisplaySettings((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold transition cursor-pointer ${
                showDisplaySettings || stageTheme !== "cafe" || lightMode !== "anime" || autoRotate
                  ? "bg-sky-50 border-sky-300 text-sky-800"
                  : "bg-slate-50 hover:bg-sky-50 border-slate-200 text-slate-700"
              }`}
              title="背景床・照明・自動回転・視点リセットなどをまとめて設定"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>表示・カメラ設定</span>
            </button>

            {showDisplaySettings && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 p-2 rounded-xl bg-slate-900 text-white text-[10.5px] shadow-md">
                <span className="text-slate-400 font-bold">床:</span>
                {(
                  [
                    ["cafe", "カフェ床"],
                    ["studio", "スタジオ"],
                    ["tactical", "戦術暗転"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setStageTheme(id)}
                    className={`px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${
                      stageTheme === id
                        ? "bg-[#00aeef] text-white"
                        : "bg-white/10 text-slate-300 hover:bg-white/20"
                    }`}
                  >
                    {label}
                  </button>
                ))}
                <span className="h-3 w-px bg-white/20 mx-0.5" />
                <button
                  type="button"
                  onClick={() => setLightMode((m) => (m === "anime" ? "studio3d" : "anime"))}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold bg-white/10 hover:bg-white/20 text-amber-200 cursor-pointer"
                >
                  <Sun className="w-3 h-3" />
                  {lightMode === "anime" ? "アニメ調" : "立体影"}
                </button>
                {hasDualBody && (
                  <>
                    <span className="h-3 w-px bg-white/20 mx-0.5" />
                    {(
                      [
                        ["auto", "衣装:自動"],
                        ["body01", "制服"],
                        ["body02", "ステージ"],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setBodyVariant(mode)}
                        className={`px-2 py-0.5 rounded-md font-bold cursor-pointer ${
                          bodyVariant === mode
                            ? "bg-amber-400 text-slate-950"
                            : "bg-white/10 text-slate-300 hover:bg-white/20"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </>
                )}
                <span className="h-3 w-px bg-white/20 mx-0.5" />
                <button
                  type="button"
                  onClick={() => setAutoRotate((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold cursor-pointer ${
                    autoRotate
                      ? "bg-emerald-500 text-white"
                      : "bg-white/10 text-slate-300 hover:bg-white/20"
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  自動回転
                </button>
                <button
                  type="button"
                  onClick={handleResetCamera}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold bg-white/10 hover:bg-white/20 text-sky-300 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  視点リセット
                </button>
                {showPopoutLink && (
                  <a
                    href={`/sd-viewer?id=${studentId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold bg-white/10 hover:bg-white/20 text-white"
                  >
                    <ExternalLink className="w-3 h-3" />
                    別タブ
                  </a>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Interactive Cafe Furniture Selector & Multi-Student Participation Controls */}
        {studentFurnitures.length > 0 && (() => {
          const activeFurn = studentFurnitures.find((f) => f.id === activeFurnitureId) || null;
          const coParticipants = activeFurn
            ? activeFurn.participants.filter((p) => p.studentId !== studentId)
            : [];
          return (
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 px-2.5 py-1.5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-black text-amber-800 mr-0.5">
                    <Armchair className="w-3.5 h-3.5 text-amber-600" />
                    家具に就く:
                  </span>
                  {studentFurnitures.map((furn) => {
                    const active = activeFurnitureId === furn.id;
                    return (
                      <button
                        key={furn.id}
                        type="button"
                        onClick={() => handleSitOnFurniture(furn)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-bold border transition cursor-pointer ${
                          active
                            ? "bg-amber-500 text-white border-amber-500 shadow-2xs"
                            : "bg-white text-amber-900 border-amber-200 hover:bg-amber-100/70"
                        }`}
                      >
                        <span>{furn.name}</span>
                        {furn.isMultiStudent && (
                          <span
                            className={`px-1 rounded text-[9px] font-black ${
                              active ? "bg-amber-700/60 text-white" : "bg-amber-100 text-amber-700"
                            }`}
                          >
                            {furn.participants.length}人
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {activeFurn && (
                  <div className="flex items-center gap-1.5">
                    {cafeStageLoading && (
                      <span className="text-[10px] font-bold text-amber-700 animate-pulse">
                        家具読込中...
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowCafeFurniture((v) => !v)}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-black border transition cursor-pointer ${
                        showCafeFurniture
                          ? "bg-sky-600 text-white border-sky-600"
                          : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      家具3D: {showCafeFurniture ? "同時表示ON" : "非表示"}
                    </button>
                  </div>
                )}
              </div>

              {activeFurn && coParticipants.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-amber-200/70">
                  <div className="inline-flex rounded-lg border border-amber-300 bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() => handleSetCafeGroupMode("all")}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-black transition cursor-pointer ${
                        cafeGroupMode === "all" && enabledCoStudentIds.length === coParticipants.length
                          ? "bg-emerald-600 text-white"
                          : "text-slate-700 hover:bg-emerald-50"
                      }`}
                    >
                      <Users className="w-3 h-3" />
                      全員揃って再生 ({activeFurn.participants.length}人)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetCafeGroupMode("solo")}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-black border-l border-amber-200 transition cursor-pointer ${
                        cafeGroupMode === "solo" && enabledCoStudentIds.length === 0
                          ? "bg-[#163a63] text-white"
                          : "text-slate-700 hover:bg-sky-50"
                      }`}
                    >
                      <User className="w-3 h-3" />
                      この生徒のみ (単体)
                    </button>
                  </div>

                  {activeFurn.requiresFullGroup && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9.5px] font-black">
                      全員揃って発動家具
                    </span>
                  )}

                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[10px] font-bold text-slate-500">参加切替:</span>
                    {coParticipants.map((cp) => {
                      const on = enabledCoStudentIds.includes(cp.studentId);
                      return (
                        <button
                          key={cp.studentId}
                          type="button"
                          onClick={() => handleToggleCoStudent(cp.studentId)}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                            on
                              ? "bg-emerald-50 text-emerald-800 border-emerald-400"
                              : "bg-white text-slate-400 border-slate-200 hover:text-slate-700"
                          }`}
                        >
                          {on ? "✓ " : "+ "}
                          {cp.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* Motion Category Tabs & Sequential Motion Playback */}
        {clips.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1">
              {ANIM_CATEGORY_TABS.filter((t) => categoryCounts[t.key] > 0).map(
                (tab) => {
                  const active = activeCategory === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveCategory(tab.key)}
                      className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black border transition cursor-pointer ${
                        active
                          ? "bg-[#163a63] text-white border-[#163a63]"
                          : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-sky-50"
                      }`}
                    >
                      {tab.label} ({categoryCounts[tab.key]})
                    </button>
                  );
                }
              )}

              <button
                type="button"
                onClick={() => setActiveCategory("sequence")}
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-black border transition cursor-pointer ${
                  activeCategory === "sequence"
                    ? activeSeqPresetId
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-[#163a63] text-white border-[#163a63]"
                    : activeSeqPresetId
                    ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-sky-50"
                }`}
                title="移動号令→走り→停止、攻撃号令→開始→射撃→リロードなどの連続動作を繋げて再生"
              >
                <ListVideo className="w-3 h-3" />
                一連の動作
                {activeSeqPresetId && (
                  <span className="ml-0.5 px-1 rounded bg-black/15 text-[9px]">
                    再生中
                  </span>
                )}
              </button>
            </div>

            {activeCategory === "sequence" ? (
              <div className="rounded-xl border border-emerald-200/90 bg-emerald-50/45 p-2 space-y-1.5">
                {/* Preset Buttons */}
                <div className="flex flex-wrap items-center gap-1">
                  {sequencePresets.map((preset) => {
                    const active = activeSeqPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => startSequence(preset.id, preset.steps, 0)}
                        title={`${preset.shortDesc} (${getSequenceTotalDuration(preset.steps).toFixed(2)}s)`}
                        className={`px-2 py-0.5 rounded-lg text-[10.5px] font-black border transition cursor-pointer ${
                          active
                            ? "bg-emerald-600 text-white border-emerald-600 shadow-2xs"
                            : "bg-white text-slate-700 border-emerald-200 hover:bg-emerald-50 hover:border-emerald-400"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => {
                      if (seqSteps.length > 0) {
                        startSequence("custom", seqSteps, 0);
                      } else {
                        const cur =
                          clips.find((c) => c.index === activeClipIdx && !c.isFurnitureClip) ||
                          sequenceAddableClips[0];
                        if (!cur) return;
                        startSequence(
                          "custom",
                          [
                            {
                              id: `custom_${Date.now()}_${cur.index}`,
                              clipIndex: cur.index,
                              rawName: cur.rawName,
                              label: cur.label,
                              repeat: 1,
                              duration: Math.max(0.01, cur.duration || 0.01),
                            },
                          ],
                          0
                        );
                      }
                    }}
                    className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold border transition cursor-pointer ${
                      activeSeqPresetId === "custom"
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-indigo-50"
                    }`}
                  >
                    カスタム
                  </button>

                  {activeSeqPresetId && (
                    <button
                      type="button"
                      onClick={() => stopSequenceMode()}
                      className="ml-auto px-2 py-0.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-[10px] font-bold transition cursor-pointer"
                    >
                      一連停止
                    </button>
                  )}
                </div>

                {/* Compact Sequence Options & Clip Append */}
                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  {sequencePresets.some((p) => p.hasDelayClip) && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextDelay = !seqIncludeDelay;
                        setSeqIncludeDelay(nextDelay);
                        rebuildActivePresetIfAuto(seqMoveLoops, seqShootLoops, nextDelay);
                      }}
                      title="ゲーム内戦闘のように射撃と射撃の間に攻撃待機(Attack_Delay)を挟みます"
                      className={`px-2 py-0.5 rounded-md font-bold border transition cursor-pointer ${
                        seqIncludeDelay
                          ? "bg-amber-100 text-amber-900 border-amber-300"
                          : "bg-white text-slate-500 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      攻撃待機: {seqIncludeDelay ? "挟む" : "なし"}
                    </button>
                  )}

                  {sequencePresets.some((p) => p.hasMove) && (
                    <div className="inline-flex items-center gap-0.5 bg-white rounded-md border border-slate-200 px-1 py-0.5">
                      <span className="text-slate-500 font-bold px-0.5">移動:</span>
                      {[2, 3, 4].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => {
                            setSeqMoveLoops(n);
                            rebuildActivePresetIfAuto(n, seqShootLoops, seqIncludeDelay);
                          }}
                          className={`px-1.5 py-0 rounded font-black cursor-pointer ${
                            seqMoveLoops === n
                              ? "bg-emerald-600 text-white"
                              : "text-slate-600 hover:bg-emerald-50"
                          }`}
                        >
                          ×{n}
                        </button>
                      ))}
                    </div>
                  )}

                  {sequencePresets.some((p) => p.hasAttack) && (
                    <div className="inline-flex items-center gap-0.5 bg-white rounded-md border border-slate-200 px-1 py-0.5">
                      <span className="text-slate-500 font-bold px-0.5">射撃:</span>
                      {[2, 3, 4].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => {
                            setSeqShootLoops(n);
                            rebuildActivePresetIfAuto(seqMoveLoops, n, seqIncludeDelay);
                          }}
                          className={`px-1.5 py-0 rounded font-black cursor-pointer ${
                            seqShootLoops === n
                              ? "bg-emerald-600 text-white"
                              : "text-slate-600 hover:bg-emerald-50"
                          }`}
                        >
                          ×{n}
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setSeqLoop((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold border transition cursor-pointer ${
                      seqLoop
                        ? "bg-sky-100 text-sky-800 border-sky-300"
                        : "bg-white text-slate-500 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <Repeat className="w-3 h-3" />
                    {seqLoop ? "ループON" : "1回再生"}
                  </button>

                  {sequenceAddableClips.length > 0 && (
                    <div className="inline-flex items-center gap-1 ml-auto">
                      <select
                        value={seqAddClipIdx}
                        onChange={(e) => setSeqAddClipIdx(e.target.value)}
                        className="max-w-[140px] px-1.5 py-0.5 rounded-md border border-slate-200 bg-white text-[10px] font-bold text-slate-700 outline-none focus:border-sky-400"
                      >
                        <option value="">＋モーションを追加...</option>
                        {sequenceAddableClips.map((c) => (
                          <option key={c.index} value={String(c.index)}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!seqAddClipIdx}
                        onClick={() => {
                          const targetIdx = Number(seqAddClipIdx);
                          const clip = sequenceAddableClips.find((c) => c.index === targetIdx);
                          if (!clip) return;
                          const newStep: MotionSequenceStep = {
                            id: `custom_${Date.now()}_${clip.index}_${seqSteps.length}`,
                            clipIndex: clip.index,
                            rawName: clip.rawName,
                            label: clip.label,
                            repeat: 1,
                            duration: Math.max(0.01, clip.duration || 0.01),
                          };
                          const updated = [...seqSteps, newStep];
                          setSeqAddClipIdx("");
                          if (seqRuntimeRef.current.active && seqSteps.length > 0) {
                            seqRuntimeRef.current.steps = updated;
                            setSeqSteps(updated);
                            setActiveSeqPresetId("custom");
                            if (timeSliderRef.current) {
                              timeSliderRef.current.max = String(
                                Math.max(0.01, getSequenceTotalDuration(updated))
                              );
                            }
                          } else {
                            startSequence("custom", updated, 0);
                          }
                        }}
                        className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-[#00aeef] hover:bg-[#0095cf] disabled:opacity-40 text-white font-black transition cursor-pointer"
                        title="選択したモーションを流れの末尾に追加"
                      >
                        <Plus className="w-3 h-3" />
                        追加
                      </button>
                    </div>
                  )}
                </div>

                {/* Sequence Step Flow Strip */}
                {seqSteps.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1 max-h-[78px] overflow-y-auto pt-0.5">
                    {seqSteps.map((step, idx) => {
                      const isCur = Boolean(activeSeqPresetId) && seqCurrentStepIdx === idx;
                      return (
                        <React.Fragment key={step.id}>
                          {idx > 0 && (
                            <span className="text-[10px] font-black text-emerald-500">→</span>
                          )}
                          <div
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10.5px] font-bold transition ${
                              isCur
                                ? "bg-emerald-600 text-white border-emerald-600 shadow-2xs"
                                : "bg-white text-slate-700 border-slate-200 hover:border-emerald-400 hover:bg-emerald-50"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => startSequence(activeSeqPresetId || "custom", seqSteps, idx)}
                              title={`${step.label} (${step.duration.toFixed(2)}s × ${step.repeat}回) / クリックでこの工程から再生`}
                              className="cursor-pointer hover:underline text-left"
                            >
                              {step.label}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const nextRep = step.repeat >= 5 ? 1 : step.repeat + 1;
                                const updated = seqSteps.map((s, i) =>
                                  i === idx ? { ...s, repeat: nextRep } : s
                                );
                                setSeqSteps(updated);
                                setActiveSeqPresetId("custom");
                                if (seqRuntimeRef.current.active) {
                                  seqRuntimeRef.current.steps = updated;
                                  if (
                                    idx === seqRuntimeRef.current.stepIndex &&
                                    seqRuntimeRef.current.stepElapsed >= getStepDuration(updated[idx])
                                  ) {
                                    seqRuntimeRef.current.stepElapsed %= Math.max(
                                      0.01,
                                      updated[idx].duration
                                    );
                                  }
                                  if (timeSliderRef.current) {
                                    timeSliderRef.current.max = String(
                                      Math.max(0.01, getSequenceTotalDuration(updated))
                                    );
                                  }
                                }
                              }}
                              title="クリックで繰り返し回数を変更 (1〜5回)"
                              className={`px-1 rounded text-[9.5px] font-black cursor-pointer ${
                                isCur
                                  ? "bg-white/25 text-white hover:bg-white/35"
                                  : "bg-slate-100 text-slate-700 hover:bg-amber-100"
                              }`}
                            >
                              ×{step.repeat}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const updated = seqSteps.filter((_, i) => i !== idx);
                                if (updated.length === 0) {
                                  stopSequenceMode();
                                  return;
                                }
                                if (seqRuntimeRef.current.active && idx <= seqCurrentStepIdx) {
                                  const nextIdx = Math.min(seqCurrentStepIdx, updated.length - 1);
                                  startSequence("custom", updated, nextIdx);
                                } else {
                                  setSeqSteps(updated);
                                  setActiveSeqPresetId("custom");
                                  if (seqRuntimeRef.current.active) {
                                    seqRuntimeRef.current.steps = updated;
                                    if (timeSliderRef.current) {
                                      timeSliderRef.current.max = String(
                                        Math.max(0.01, getSequenceTotalDuration(updated))
                                      );
                                    }
                                  }
                                }
                              }}
                              title="このステップを削除"
                              className={`rounded p-0.5 cursor-pointer ${
                                isCur
                                  ? "text-white/80 hover:text-white"
                                  : "text-slate-400 hover:text-rose-500"
                              }`}
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        </React.Fragment>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[10px] font-semibold text-slate-500">
                    上のプリセット（例: 「移動→攻撃」「攻撃一連」「移動一連」）を選ぶか、右の「＋追加」から連続再生を作成できます。ステップの「×N」クリックで回数調整、Spaceキーでいつでも再生/停止できます。
                  </p>
                )}
              </div>
            ) : (
              /* Motion Clip Chips */
              <div className="flex flex-wrap items-center gap-1 max-h-[68px] overflow-y-auto pr-1">
                {visibleClips.map((c) => {
                  const active = !activeSeqPresetId && activeClipIdx === c.index;
                  return (
                    <button
                      key={c.index}
                      type="button"
                      onClick={() => applyClipSelection(c.index, true)}
                      title={`${c.rawName} (${c.duration.toFixed(2)}s)`}
                      className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold border transition cursor-pointer ${
                        active
                          ? "bg-sky-500 text-white border-sky-500 shadow-2xs"
                          : "bg-white text-slate-700 border-slate-200 hover:border-sky-300 hover:bg-sky-50/50"
                      }`}
                    >
                      {c.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
      )}
    </div>
  );
}

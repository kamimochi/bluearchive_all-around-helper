"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { getSdModelGlbUrl } from "@/lib/sdModelUrl";
import {
  applyClipPropVisibility,
  attachDetachedHaloToHead,
  computeVisibleBoundingBox,
  hasDualBodyOutfits,
  type SdBodyVariantMode,
} from "@/lib/sdModelHelpers";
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
} from "lucide-react";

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

  const [loadPhase, setLoadPhase] = useState<"loading" | "ready" | "error">("loading");
  const [loadProgress, setLoadProgress] = useState<{
    loadedBytes: number;
    totalBytes: number;
  }>({ loadedBytes: 0, totalBytes: (sizeKB || 0) * 1024 });
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  const [clips, setClips] = useState<ParsedClipItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<SdAnimCategory>("cafe");
  const [activeClipIdx, setActiveClipIdx] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [stageTheme, setStageTheme] = useState<SdStageTheme>("cafe");
  const [lightMode, setLightMode] = useState<SdLightMode>("anime");
  const [hasDualBody, setHasDualBody] = useState<boolean>(false);
  const [bodyVariant, setBodyVariant] = useState<SdBodyVariantMode>("auto");
  const [copiedPose, setCopiedPose] = useState<boolean>(false);

  // Mutable Three.js refs so animation loop never triggers 60fps React renders
  const threeRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    hemiLight: THREE.HemisphereLight;
    keyLight: THREE.DirectionalLight;
    rimLight: THREE.DirectionalLight;
    stageHolder: THREE.Group;
    model: THREE.Object3D | null;
    mixer: THREE.AnimationMixer | null;
    rawClips: THREE.AnimationClip[];
    activeAction: THREE.AnimationAction | null;
    defaultCamPos: THREE.Vector3;
    defaultTarget: THREE.Vector3;
  } | null>(null);

  const isPlayingRef = useRef(isPlaying);
  const speedRef = useRef(playbackSpeed);
  const autoRotateRef = useRef(autoRotate);
  const bodyVariantRef = useRef<SdBodyVariantMode>(bodyVariant);
  const isScrubbingRef = useRef(false);
  isPlayingRef.current = isPlaying;
  speedRef.current = playbackSpeed;
  autoRotateRef.current = autoRotate;
  bodyVariantRef.current = bodyVariant;

  const formatTime = (t: number) => `${Math.max(0, t).toFixed(2)}s`;

  const applyClipSelection = useCallback((idx: number, autoPlay = true) => {
    const ctx = threeRef.current;
    if (!ctx || !ctx.mixer || !ctx.rawClips[idx]) return;
    const clip = ctx.rawClips[idx];
    if (ctx.model) {
      applyClipPropVisibility(ctx.model, clip, bodyVariantRef.current);
    }
    const nextAction = ctx.mixer.clipAction(clip);
    if (ctx.activeAction && ctx.activeAction !== nextAction) {
      ctx.activeAction.fadeOut(0.16);
    }
    nextAction.reset();
    nextAction.enabled = true;
    nextAction.setEffectiveTimeScale(1);
    nextAction.setEffectiveWeight(1);
    nextAction.paused = !autoPlay;
    nextAction.play();
    if (!autoPlay) {
      ctx.mixer.update(0);
    }
    ctx.activeAction = nextAction;
    setActiveClipIdx(idx);
    setIsPlaying(autoPlay);
    if (timeSliderRef.current) {
      timeSliderRef.current.max = String(Math.max(0.01, clip.duration));
      timeSliderRef.current.value = "0";
    }
    if (timeTextRef.current) {
      timeTextRef.current.textContent = `0.00s / ${formatTime(clip.duration)}`;
    }
  }, []);

  const handleResetCamera = useCallback(() => {
    const ctx = threeRef.current;
    if (!ctx) return;
    ctx.camera.position.copy(ctx.defaultCamPos);
    ctx.controls.target.copy(ctx.defaultTarget);
    ctx.controls.update();
  }, []);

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

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(
      stageTheme === "tactical" ? 0x0f172a : stageTheme === "cafe" ? 0xfcf6ed : 0xe9f4fc
    );

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.05, 80);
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
    controls.minDistance = 0.55;
    controls.maxDistance = 8.0;
    controls.maxPolarAngle = Math.PI * 0.6;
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

    const ctxObj = {
      scene,
      camera,
      controls,
      hemiLight,
      keyLight,
      rimLight,
      stageHolder,
      model: null as THREE.Object3D | null,
      mixer: null as THREE.AnimationMixer | null,
      rawClips: [] as THREE.AnimationClip[],
      activeAction: null as THREE.AnimationAction | null,
      defaultCamPos: new THREE.Vector3(0.9, 1.0, 2.5),
      defaultTarget: new THREE.Vector3(0, 0.55, 0),
    };
    threeRef.current = ctxObj;

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 1);
        const h = Math.max(entry.contentRect.height, 1);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    const renderLoop = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(renderLoop);
      const delta = Math.min(clock.getDelta(), 0.05);

      if (ctxObj.mixer && ctxObj.activeAction) {
        if (isPlayingRef.current && !isScrubbingRef.current) {
          ctxObj.activeAction.paused = false;
          ctxObj.mixer.update(delta * speedRef.current);
          const clipDur = Math.max(0.01, ctxObj.activeAction.getClip().duration);
          const curTime = ctxObj.activeAction.time % clipDur;
          if (timeSliderRef.current) {
            timeSliderRef.current.value = String(curTime);
          }
          if (timeTextRef.current) {
            timeTextRef.current.textContent = `${formatTime(curTime)} / ${formatTime(clipDur)}`;
          }
        }
      }

      controls.autoRotate = autoRotateRef.current;
      controls.autoRotateSpeed = 2.0;
      controls.update();
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(renderLoop);

    let loadedRoot: THREE.Object3D | null = null;

    (async () => {
      try {
        const url = getSdModelGlbUrl(modelFile);
        const res = await fetch(url, { signal: abortController.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const contentLen = Number(res.headers.get("content-length") || 0) || (sizeKB || 0) * 1024;
        let arrayBuf: ArrayBuffer;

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

        if (disposed) return;

        const loader = new GLTFLoader();
        loader.parse(
          arrayBuf,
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
      controls.dispose();
      if (loadedRoot) disposeObjectResources(loadedRoot);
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
  }, [stageTheme, lightMode]);

  useEffect(() => {
    const ctx = threeRef.current;
    if (!ctx?.model) return;
    applyClipPropVisibility(
      ctx.model,
      ctx.activeAction?.getClip() || null,
      bodyVariant
    );
  }, [bodyVariant]);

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

  const visibleClips = useMemo(() => {
    return clips.filter((c) => c.category === activeCategory);
  }, [clips, activeCategory]);

  const handleTogglePlay = () => {
    const ctx = threeRef.current;
    const next = !isPlaying;
    setIsPlaying(next);
    if (ctx?.activeAction) {
      ctx.activeAction.paused = !next;
    }
  };

  const handleScrub = (nextSec: number) => {
    const ctx = threeRef.current;
    if (!ctx?.activeAction || !ctx.mixer) return;
    const dur = Math.max(0.01, ctx.activeAction.getClip().duration);
    const clamped = Math.min(Math.max(nextSec, 0), dur);
    setIsPlaying(false);
    ctx.activeAction.paused = false;
    ctx.activeAction.time = clamped;
    ctx.mixer.update(0);
    ctx.activeAction.paused = true;
    if (timeSliderRef.current) {
      timeSliderRef.current.value = String(clamped);
    }
    if (timeTextRef.current) {
      timeTextRef.current.textContent = `${formatTime(clamped)} / ${formatTime(dur)}`;
    }
  };

  const handleStepFrame = (deltaFrames: number) => {
    const ctx = threeRef.current;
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
      className="flex flex-col w-full h-full bg-slate-900 text-slate-800 select-none overflow-hidden"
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
              左ドラッグ回転 ・ 右ドラッグ移動 ・ ホイール/ピンチ拡大縮小
            </span>
          )}
        </div>

        {/* Bottom Stage / Camera / Popout Toolbar */}
        <div className="absolute bottom-2.5 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto inline-flex flex-wrap items-center gap-1 bg-slate-950/75 backdrop-blur-md px-2 py-1 rounded-xl border border-white/15 shadow-lg">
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
                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                  stageTheme === id
                    ? "bg-[#00aeef] text-white"
                    : "text-slate-300 hover:bg-white/10"
                }`}
              >
                {label}
              </button>
            ))}
            <span className="h-3 w-px bg-white/15 mx-0.5" />
            <button
              type="button"
              onClick={() =>
                setLightMode((m) => (m === "anime" ? "studio3d" : "anime"))
              }
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold text-amber-200 hover:bg-white/10 transition cursor-pointer"
              title="照明の雰囲気を切替"
            >
              <Sun className="w-3 h-3" />
              {lightMode === "anime" ? "アニメ調" : "立体影"}
            </button>
            {hasDualBody && (
              <>
                <span className="h-3 w-px bg-white/15 mx-0.5" />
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
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                      bodyVariant === mode
                        ? "bg-amber-400 text-slate-950"
                        : "text-slate-300 hover:bg-white/10"
                    }`}
                    title="表示衣装切替（モデル重なり防止）"
                  >
                    {label}
                  </button>
                ))}
              </>
            )}
          </div>

          <div className="pointer-events-auto inline-flex items-center gap-1 bg-slate-950/75 backdrop-blur-md px-2 py-1 rounded-xl border border-white/15 shadow-lg">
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
              title="視点をリセット"
            >
              <RotateCcw className="w-3 h-3" />
              視点リセット
            </button>
            {showPopoutLink && (
              <a
                href={`/sd-viewer?id=${studentId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-white/15 hover:bg-white/25 text-white transition"
                title="専用ウィンドウ / タブで大きく開く"
              >
                <ExternalLink className="w-3 h-3" />
                別ウィンドウ
              </a>
            )}
          </div>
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
      <div
        className={`bg-white border-t border-sky-200/80 px-3 ${
          compact ? "py-2 space-y-2" : "py-3 space-y-2.5"
        }`}
      >
        {/* Play / Pause / Frame Step (-1F/+1F) / Timeline Scrubber / Pose Copy / Speed */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            disabled={loadPhase !== "ready"}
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
        </div>

        {/* Motion Category Tabs */}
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
            </div>

            {/* Motion Clip Chips */}
            <div className="flex flex-wrap items-center gap-1 max-h-[68px] overflow-y-auto pr-1">
              {visibleClips.map((c) => {
                const active = activeClipIdx === c.index;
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
          </div>
        )}
      </div>
    </div>
  );
}

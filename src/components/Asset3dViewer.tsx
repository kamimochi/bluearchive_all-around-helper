"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  Box,
  Grid,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sun,
} from "lucide-react";
import { shouldIgnoreSpaceShortcut } from "@/lib/sdMotionSequences";

const R2_PUBLIC_BASE = "https://pub-44491666e4a44d81a755ae3f0e64b83f.r2.dev";
const MAX_GLB_CACHE = 8;
const glbCache = new Map<string, ArrayBuffer>();

async function fetchGlbBuffer(url: string): Promise<ArrayBuffer> {
  const cached = glbCache.get(url);
  if (cached) {
    glbCache.delete(url);
    glbCache.set(url, cached);
    return cached;
  }
  const res = await fetch(url, { mode: "cors" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  glbCache.set(url, buf);
  if (glbCache.size > MAX_GLB_CACHE) {
    const oldest = glbCache.keys().next().value;
    if (oldest) glbCache.delete(oldest);
  }
  return buf;
}

export function toR2ModelUrl(file: string): string {
  if (/^https?:\/\//i.test(file)) return file;
  return `${R2_PUBLIC_BASE}/${file.replace(/^\/+/, "")}`;
}

export interface Asset3dViewerProps {
  modelFile: string;
  title: string;
  subtitle?: string;
  sizeKB?: number;
  kind?: "boss" | "furniture";
  compact?: boolean;
  defaultTheme?: "light" | "dark" | "cafe";
}

type StageTheme = "light" | "dark" | "cafe";
type LightMode = "anime" | "studio3d";

const THEME_BG: Record<StageTheme, { bg: number; grid1: number; grid2: number; label: string }> = {
  light: { bg: 0xf0f7fc, grid1: 0xbae6fd, grid2: 0xe2e8f0, label: "シャーレ明" },
  dark: { bg: 0x0f172a, grid1: 0x334155, grid2: 0x1e293b, label: "作戦室暗" },
  cafe: { bg: 0xfef7ed, grid1: 0xfed7aa, grid2: 0xfde68a, label: "カフェ暖" },
};

const LIGHT_PRESETS: Record<
  LightMode,
  { ambient: number; hemi: number; hemiGround: number; key: number; fill: number }
> = {
  anime: { ambient: 1.55, hemi: 1.15, hemiGround: 0xf8fafc, key: 0.55, fill: 0.45 },
  studio3d: { ambient: 0.72, hemi: 0.9, hemiGround: 0x94a3b8, key: 1.5, fill: 0.75 },
};

function prettifyClipName(name: string): string {
  const cleaned = name
    .replace(
      /^(Binah|Chesed|Shiro|Kuro|Hieronymus|Kaiten(?:FX_MK0|ranger_\w+)?|Perorozilla|HOD|Goz|Wakamo(?:_HoverCraft)?|HoverCraft|Kurokage|Set|Geburah|Chokmah|Tiphareth|Yesod|EN\d+)_/i,
      ""
    )
    .replace(/^Original_\d*_/i, "")
    .replace(/^Original_/i, "")
    .replace(/_/g, " ")
    .trim();
  return cleaned || name;
}

export function Asset3dViewer({
  modelFile,
  title,
  subtitle,
  sizeKB,
  kind = "boss",
  compact = false,
  defaultTheme,
}: Asset3dViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [stageTheme, setStageTheme] = useState<StageTheme>(
    defaultTheme || (kind === "furniture" ? "cafe" : "dark")
  );
  const [lightMode, setLightMode] = useState<LightMode>("anime");
  const [wireframe, setWireframe] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [clips, setClips] = useState<{ name: string; label: string; duration: number }[]>([]);
  const [selectedClipIdx, setSelectedClipIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const lightsRef = useRef<{
    ambient: THREE.AmbientLight;
    hemi: THREE.HemisphereLight;
    keyLight: THREE.DirectionalLight;
    fillLight: THREE.DirectionalLight;
  } | null>(null);
  const lightModeRef = useRef<LightMode>(lightMode);
  const defaultCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 }>({
    pos: new THREE.Vector3(0, 2, 6),
    target: new THREE.Vector3(0, 1, 0),
  });
  const modelRootRef = useRef<THREE.Object3D | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<THREE.AnimationAction[]>([]);
  const activeActionRef = useRef<THREE.AnimationAction | null>(null);
  const isPlayingRef = useRef(true);
  const scrubTimeRef = useRef<number | null>(null);
  const dirtyFramesRef = useRef<number>(4);
  const markDirty = useCallback((frames = 4) => {
    dirtyFramesRef.current = Math.max(dirtyFramesRef.current, frames);
  }, []);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
    markDirty(4);
  }, [isPlaying, markDirty]);

  useEffect(() => {
    if (clips.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.code === "Space" || e.key === " ") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (shouldIgnoreSpaceShortcut(e.target)) return;
        e.preventDefault();
        if (e.repeat) return;
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [clips.length]);

  useEffect(() => {
    lightModeRef.current = lightMode;
    const lights = lightsRef.current;
    if (!lights) return;
    const p = LIGHT_PRESETS[lightMode];
    lights.ambient.intensity = p.ambient;
    lights.hemi.intensity = p.hemi;
    lights.hemi.groundColor.setHex(p.hemiGround);
    lights.keyLight.intensity = p.key;
    lights.fillLight.intensity = p.fill;
    markDirty(4);
  }, [lightMode, markDirty]);

  useEffect(() => {
    const scene = sceneRef.current;
    const grid = gridRef.current;
    if (!scene) return;
    const cfg = THEME_BG[stageTheme];
    scene.background = new THREE.Color(cfg.bg);
    if (grid) {
      scene.remove(grid);
      grid.geometry.dispose();
      const nextGrid = new THREE.GridHelper(24, 24, cfg.grid1, cfg.grid2);
      nextGrid.visible = showGrid;
      scene.add(nextGrid);
      gridRef.current = nextGrid;
    }
    markDirty(4);
  }, [stageTheme, showGrid, markDirty]);

  useEffect(() => {
    const root = modelRootRef.current;
    if (!root) return;
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mats = Array.isArray((obj as THREE.Mesh).material)
          ? ((obj as THREE.Mesh).material as THREE.Material[])
          : [(obj as THREE.Mesh).material as THREE.Material];
        for (const m of mats) {
          if (m && "wireframe" in m) {
            (m as THREE.MeshStandardMaterial).wireframe = wireframe;
          }
        }
      }
    });
    markDirty(4);
  }, [wireframe, markDirty]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    let rafId = 0;

    setLoading(true);
    setError(null);
    setClips([]);
    setSelectedClipIdx(0);
    setCurrentTime(0);
    setDuration(0);

    const width = container.clientWidth || 560;
    const height = container.clientHeight || (compact ? 320 : 480);

    const scene = new THREE.Scene();
    const cfg = THEME_BG[stageTheme];
    scene.background = new THREE.Color(cfg.bg);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.03, 500);
    camera.position.set(0, 2, 6);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1.0;
    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxDistance = 120;
    controls.minDistance = 0.2;
    controls.minPolarAngle = 0.05;
    controls.maxPolarAngle = Math.PI * 0.88;
    controlsRef.current = controls;
    const onControlChange = () => markDirty(4);
    controls.addEventListener("change", onControlChange);

    // Bright Blue Archive anime / studio lighting
    const lp = LIGHT_PRESETS[lightModeRef.current];
    const ambient = new THREE.AmbientLight(0xffffff, lp.ambient);
    scene.add(ambient);
    const hemi = new THREE.HemisphereLight(0xffffff, lp.hemiGround, lp.hemi);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xfffcf5, lp.key);
    keyLight.position.set(6, 12, 8);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xe0f2fe, lp.fill);
    fillLight.position.set(-8, 6, -6);
    scene.add(fillLight);
    lightsRef.current = { ambient, hemi, keyLight, fillLight };

    const grid = new THREE.GridHelper(24, 24, cfg.grid1, cfg.grid2);
    grid.visible = showGrid;
    scene.add(grid);
    gridRef.current = grid;

    const url = toR2ModelUrl(modelFile);
    fetchGlbBuffer(url)
      .then((buf) => {
        if (cancelled) return;
        const loader = new GLTFLoader();
        loader.parse(
          buf.slice(0),
          "",
          (gltf) => {
            if (cancelled) return;
            const root = gltf.scene;
            if (kind === "furniture") {
              root.traverse((obj) => {
                if ((obj as THREE.Mesh).isMesh) {
                  const nameCandidate = `${obj.name || ""} ${obj.parent?.name || ""}`;
                  if (
                    /^(FX_MESH|OL_|Shadow|Collider|HitBox|Dummy)/i.test(obj.name || "") ||
                    /(?:^|\s)[^\s]*_(cover|hole)(?:\s|$)/i.test(nameCandidate)
                  ) {
                    obj.visible = false;
                  }
                }
              });
            }
            // Compute bounding box & normalize so floor sits on y=0 and model fits cleanly
            const box = new THREE.Box3();
            root.updateMatrixWorld(true);
            root.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh && obj.visible) {
                box.expandByObject(obj, true);
              }
            });
            if (box.isEmpty()) box.setFromObject(root);
            const size = new THREE.Vector3();
            const center = new THREE.Vector3();
            box.getSize(size);
            box.getCenter(center);

            const maxDim = Math.max(size.x, size.y, size.z, 0.001);
            const targetSize = 3.2;
            const scale = targetSize / maxDim;
            root.scale.setScalar(scale);

            const scaledBox = new THREE.Box3().setFromObject(root);
            const scaledCenter = new THREE.Vector3();
            scaledBox.getCenter(scaledCenter);
            root.position.x -= scaledCenter.x;
            root.position.z -= scaledCenter.z;
            root.position.y -= scaledBox.min.y;

            root.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                const mesh = obj as THREE.Mesh;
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
                  if ("wireframe" in m) {
                    (m as THREE.MeshStandardMaterial).wireframe = wireframe;
                  }
                  if ("metalness" in m) {
                    const std = m as THREE.MeshStandardMaterial;
                    std.metalness = Math.min(std.metalness ?? 0.05, kind === "furniture" ? 0.08 : 0.35);
                  }
                  if ("roughness" in m) {
                    const std = m as THREE.MeshStandardMaterial;
                    std.roughness = Math.max(std.roughness ?? 0.85, kind === "furniture" ? 0.84 : 0.65);
                  }
                  const map = (m as THREE.MeshStandardMaterial).map;
                  if (map) {
                    map.anisotropy = maxAniso;
                    map.colorSpace = THREE.SRGBColorSpace;
                    map.needsUpdate = true;
                  }
                  m.needsUpdate = true;
                }
              }
            });

            scene.add(root);
            modelRootRef.current = root;

            const finalBox = new THREE.Box3().setFromObject(root);
            const finalCenter = new THREE.Vector3();
            const finalSize = new THREE.Vector3();
            finalBox.getCenter(finalCenter);
            finalBox.getSize(finalSize);

            const fovRad = (camera.fov * Math.PI) / 180;
            const dist = Math.max(finalSize.length() / (2 * Math.tan(fovRad / 2)) * 1.15, 2.6);
            const camPos = new THREE.Vector3(
              finalCenter.x + dist * 0.42,
              finalCenter.y + dist * 0.34,
              finalCenter.z + dist * 0.88
            );
            camera.position.copy(camPos);
            controls.target.copy(finalCenter);
            controls.update();
            defaultCamRef.current = { pos: camPos.clone(), target: finalCenter.clone() };

            // Setup animations if present
            const anims = gltf.animations || [];
            if (anims.length > 0) {
              const mixer = new THREE.AnimationMixer(root);
              mixerRef.current = mixer;
              const sortedAnims = [...anims].sort((a, b) => {
                const ai = /idle|stand/i.test(a.name) ? 0 : 1;
                const bi = /idle|stand/i.test(b.name) ? 0 : 1;
                return ai - bi || a.name.localeCompare(b.name);
              });
              const acts = sortedAnims.map((clip) => mixer.clipAction(clip));
              actionsRef.current = acts;
              setClips(
                sortedAnims.map((c) => ({
                  name: c.name,
                  label: prettifyClipName(c.name),
                  duration: c.duration || 0,
                }))
              );
              acts[0].reset().play();
              activeActionRef.current = acts[0];
              setSelectedClipIdx(0);
              setDuration(sortedAnims[0].duration || 0);
            } else {
              mixerRef.current = null;
              actionsRef.current = [];
              activeActionRef.current = null;
            }

            setLoading(false);
            markDirty(4);
          },
          (err) => {
            if (cancelled) return;
            setError(`3Dモデル解析エラー: ${err instanceof Error ? err.message : String(err)}`);
            setLoading(false);
          }
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setError(`3Dモデル読込失敗: ${err instanceof Error ? err.message : String(err)}`);
        setLoading(false);
      });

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

    let uiTimer = 0;

    const animate = () => {
      if (cancelled) return;
      rafId = requestAnimationFrame(animate);
      if (typeof document !== "undefined" && document.hidden) {
        clock.getDelta();
        return;
      }
      const dt = Math.min(clock.getDelta(), 0.05);
      prevCamPos.copy(camera.position);
      prevTarget.copy(controls.target);
      controls.update();

      const camMoved =
        prevCamPos.distanceToSquared(camera.position) > 1e-10 ||
        prevTarget.distanceToSquared(controls.target) > 1e-10;

      const mixer = mixerRef.current;
      const act = activeActionRef.current;
      const hasScrub = scrubTimeRef.current !== null;
      const animActive = Boolean(mixer && act && isPlayingRef.current);

      if (mixer && act) {
        if (hasScrub) {
          act.time = scrubTimeRef.current!;
          mixer.update(0);
          scrubTimeRef.current = null;
        } else if (isPlayingRef.current) {
          mixer.update(dt);
          uiTimer += dt;
          if (uiTimer >= 0.08) {
            uiTimer = 0;
            setCurrentTime(act.time);
          }
        }
      }

      if (animActive || hasScrub || camMoved || dirtyFramesRef.current > 0) {
        if (dirtyFramesRef.current > 0) dirtyFramesRef.current -= 1;
        renderer.render(scene, camera);
      }
    };
    animate();

    const ro = new ResizeObserver(() => {
      if (!container || cancelled) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        markDirty(4);
      }
    });
    ro.observe(container);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener("change", onControlChange);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      }
      controls.dispose();
      if (mixerRef.current && modelRootRef.current) {
        mixerRef.current.stopAllAction();
        mixerRef.current.uncacheRoot(modelRootRef.current);
      }
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry?.dispose();
          const mats = Array.isArray((obj as THREE.Mesh).material)
            ? ((obj as THREE.Mesh).material as THREE.Material[])
            : [(obj as THREE.Mesh).material as THREE.Material];
          for (const m of mats) {
            if (!m) continue;
            for (const val of Object.values(m)) {
              if (val && typeof val === "object" && (val as THREE.Texture).isTexture) {
                (val as THREE.Texture).dispose();
              }
            }
            m.dispose();
          }
        }
      });
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelFile]);

  const handleSelectClip = (idx: number) => {
    const acts = actionsRef.current;
    if (!acts[idx]) return;
    if (activeActionRef.current) activeActionRef.current.stop();
    const next = acts[idx];
    next.reset().play();
    activeActionRef.current = next;
    setSelectedClipIdx(idx);
    setDuration(clips[idx]?.duration || 0);
    setCurrentTime(0);
    markDirty(4);
  };

  const handleResetCamera = () => {
    if (!cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.copy(defaultCamRef.current.pos);
    controlsRef.current.target.copy(defaultCamRef.current.target);
    controlsRef.current.update();
    markDirty(4);
  };

  return (
    <div className="flex flex-col h-full bg-white rounded-2xl border border-sky-200/80 overflow-hidden shadow-2xs">
      {/* Header Toolbar */}
      <div className="px-3 py-2 border-b border-sky-100 bg-sky-50/50 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Box className="w-3.5 h-3.5 text-[#00aeef] shrink-0" />
            <span className="text-xs font-black text-[#163a63] truncate">{title}</span>
            {sizeKB ? (
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white border border-sky-200 text-slate-500 shrink-0">
                {sizeKB >= 1024 ? `${(sizeKB / 1024).toFixed(1)}MB` : `${sizeKB}KB`}
              </span>
            ) : null}
          </div>
          {subtitle && (
            <div className="text-[10px] text-slate-500 truncate">{subtitle}</div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setLightMode((m) => (m === "anime" ? "studio3d" : "anime"))}
            className={`px-2 py-1 rounded-lg border text-[10px] font-bold transition cursor-pointer ${
              lightMode === "anime"
                ? "bg-amber-50 border-amber-300 text-amber-800"
                : "bg-indigo-50 border-indigo-300 text-indigo-800"
            }`}
            title="ライティング切替（アニメ風明るく / 立体陰影）"
          >
            {lightMode === "anime" ? "アニメ調" : "立体陰影"}
          </button>
          {(["light", "dark", "cafe"] as StageTheme[]).map((th) => (
            <button
              key={th}
              type="button"
              onClick={() => setStageTheme(th)}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                stageTheme === th
                  ? "bg-[#00aeef] text-white"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-sky-50"
              }`}
              title={`背景テーマ: ${THEME_BG[th].label}`}
            >
              <Sun className="w-2.5 h-2.5 inline mr-0.5" />
              {THEME_BG[th].label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`p-1.5 rounded-lg border text-[10px] transition cursor-pointer ${
              showGrid
                ? "bg-sky-100 border-sky-300 text-sky-800"
                : "bg-white border-slate-200 text-slate-500"
            }`}
            title="床グリッド表示切替"
          >
            <Grid className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setWireframe((v) => !v)}
            className={`px-2 py-1 rounded-lg border text-[10px] font-bold transition cursor-pointer ${
              wireframe
                ? "bg-amber-100 border-amber-300 text-amber-800"
                : "bg-white border-slate-200 text-slate-600"
            }`}
            title="ワイヤーフレーム表示切替"
          >
            WF
          </button>
          <button
            type="button"
            onClick={handleResetCamera}
            className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-sky-50 text-slate-600 transition cursor-pointer"
            title="視点リセット"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* WebGL Canvas Stage */}
      <div
        className={`relative flex-1 w-full ${
          compact ? "min-h-[290px]" : "min-h-[380px]"
        }`}
      >
        <div ref={mountRef} className="absolute inset-0 w-full h-full" />

        {loading && (
          <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2 text-white">
            <Loader2 className="w-6 h-6 animate-spin text-sky-300" />
            <span className="text-xs font-bold">3Dモデルを読み込み中...</span>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 bg-slate-900/75 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl p-4 text-center max-w-sm space-y-1.5">
              <div className="text-xs font-black text-rose-600">読み込みエラー</div>
              <div className="text-[11px] text-slate-600">{error}</div>
            </div>
          </div>
        )}

        <div className="pointer-events-none absolute bottom-2 left-2.5 px-2 py-0.5 rounded-md bg-slate-900/55 text-white/90 text-[10px] font-semibold">
          ドラッグ: 360°回転 ・ 右ドラッグ: 移動 ・ ホイール: 拡大縮小
          {clips.length > 0 ? " ・ Space: 再生/停止" : ""}
        </div>
      </div>

      {/* Animation Controls (when boss/furniture has clips) */}
      {clips.length > 0 && (
        <div className="px-3 py-2 border-t border-sky-100 bg-slate-50/80 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              title="再生 / 一時停止 (Space)"
              className="px-2.5 py-1 rounded-lg bg-[#00aeef] hover:bg-[#0284c7] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{isPlaying ? "一時停止" : "再生"}</span>
            </button>

            <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 text-[10px] font-black shrink-0">
              全{clips.length}モーション
            </span>

            <select
              value={selectedClipIdx}
              onChange={(e) => handleSelectClip(Number(e.target.value))}
              className="flex-1 min-w-[160px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 outline-none focus:border-sky-400"
            >
              {clips.map((c, i) => (
                <option key={c.name} value={i}>
                  {i + 1}. {c.label} ({c.duration.toFixed(2)}s)
                </option>
              ))}
            </select>

            <span className="text-[10.5px] font-mono text-slate-500">
              {currentTime.toFixed(2)}s / {duration.toFixed(2)}s
            </span>
          </div>

          {duration > 0 && (
            <input
              type="range"
              min={0}
              max={duration}
              step={0.01}
              value={Math.min(currentTime, duration)}
              onChange={(e) => {
                const t = Number(e.target.value);
                setIsPlaying(false);
                setCurrentTime(t);
                scrubTimeRef.current = t;
                markDirty(4);
              }}
              className="w-full accent-[#00aeef] h-1.5 cursor-pointer"
            />
          )}
        </div>
      )}
    </div>
  );
}

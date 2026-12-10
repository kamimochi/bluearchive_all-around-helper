"use client";

import React, { useEffect, useRef, useState } from "react";
import { toR2AssetUrl, toR2MirrorApiUrl } from "@/lib/r2Assets";
import {
  Volume2,
  VolumeX,
  Subtitles,
  Sliders,
  Hand,
  Move,
  Eye,
  ZoomIn,
  ZoomOut,
  MessageCircleHeart,
} from "lucide-react";

interface SpineMemorialPlayerProps {
  spineHomeId: string;
  studentName: string;
  fallbackLobbyImageUrl: string;
  className?: string;
}

declare global {
  interface Window {
    spine?: any;
  }
}

const SPINE_PLAYER_VERSION = "4.2.120";
let spineScriptPromise: Promise<void> | null = null;
let cachedMemorialScripts: Record<string, { animation: string; script: string }[]> | null = null;

function ensureSpineRuntime(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.spine && window.spine.SpinePlayer) return Promise.resolve();
  if (spineScriptPromise) return spineScriptPromise;

  spineScriptPromise = new Promise<void>((resolve, reject) => {
    if (!document.getElementById("ba-spine-player-css")) {
      const link = document.createElement("link");
      link.id = "ba-spine-player-css";
      link.rel = "stylesheet";
      link.href = `https://unpkg.com/@esotericsoftware/spine-player@${SPINE_PLAYER_VERSION}/dist/spine-player.css`;
      document.head.appendChild(link);
    }

    const existingScript = document.getElementById("ba-spine-player-js") as HTMLScriptElement | null;
    if (existingScript) {
      existingScript.addEventListener("load", () => resolve(), { once: true });
      existingScript.addEventListener(
        "error",
        () => {
          existingScript.remove();
          spineScriptPromise = null;
          reject(new Error("Spine runtime load failed"));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement("script");
    script.id = "ba-spine-player-js";
    script.src = `https://unpkg.com/@esotericsoftware/spine-player@${SPINE_PLAYER_VERSION}/dist/iife/spine-player.js`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      spineScriptPromise = null;
      reject(new Error("Spine runtime load failed"));
    };
    document.body.appendChild(script);
  });

  return spineScriptPromise;
}

async function fetchMemorialScripts(): Promise<Record<string, { animation: string; script: string }[]>> {
  if (cachedMemorialScripts) return cachedMemorialScripts;
  const originScriptUrl =
    "https://raw.githubusercontent.com/asdfdsa12/BA-Spine-Viewer/main/memorial/Script.json";
  try {
    let res = await fetch(toR2AssetUrl(originScriptUrl));
    if (!res.ok) {
      res = await fetch(toR2MirrorApiUrl(originScriptUrl));
    }
    if (res.ok) {
      cachedMemorialScripts = await res.json();
      return cachedMemorialScripts || {};
    }
  } catch {
    // ignore
  }
  return {};
}

const ORIGIN_ASSET_BASE_URL =
  "https://raw.githubusercontent.com/asdfdsa12/BA-Spine-Viewer-Asset/main/memorial/assets";
const ORIGIN_AUDIO_BASE_URL =
  "https://raw.githubusercontent.com/asdfdsa12/BA-Spine-Viewer-Asset/main/memorial/audio";
const ASSET_BASE_URL = toR2AssetUrl(ORIGIN_ASSET_BASE_URL);
const AUDIO_BASE_URL = toR2AssetUrl(ORIGIN_AUDIO_BASE_URL);

type InteractionMode = "auto" | "pat" | "look" | "pan";

/** Clamp a 2D vector within an elliptical radius so bones never over-extend */
function clampEllipse(dx: number, dy: number, maxRx: number, maxRy: number): { x: number; y: number } {
  if (maxRx <= 0 || maxRy <= 0) return { x: 0, y: 0 };
  const nx = dx / maxRx;
  const ny = dy / maxRy;
  const len = Math.hypot(nx, ny);
  if (len <= 1) return { x: dx, y: dy };
  return {
    x: (nx / len) * maxRx,
    y: (ny / len) * maxRy,
  };
}

export const SpineMemorialPlayer: React.FC<SpineMemorialPlayerProps> = ({
  spineHomeId,
  studentName,
  fallbackLobbyImageUrl,
  className = "",
}) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<any>(null);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [failed, setFailed] = useState<boolean>(false);
  const [animList, setAnimList] = useState<{ label: string; baseName: string; isSet: boolean; rawName: string }[]>([]);
  const [activeAnim, setActiveAnim] = useState<string>("Idle_01");
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [subtitleEnabled, setSubtitleEnabled] = useState<boolean>(true);
  const [subtitleText, setSubtitleText] = useState<string>("");

  // Interactive Mode vs Camera Pan/Zoom Mode
  const [interactionMode, setInteractionMode] = useState<InteractionMode>("auto");
  const [activeGestureLabel, setActiveGestureLabel] = useState<string | null>(null);

  // Pan & Zoom state
  const [scale, setScale] = useState<number>(1.0);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const scaleRef = useRef<number>(1.0);
  const offsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);
  useEffect(() => {
    offsetRef.current = offset;
  }, [offset]);

  // Prevent browser page scroll / page zoom when wheeling or pinching inside the Spine viewer
  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;

    const onWheelNative = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setScale((prev) => Math.min(Math.max(Number((prev + delta).toFixed(2)), 0.4), 3.0));
    };

    const onTouchMoveNative = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest("[data-allow-scroll='true']") && e.touches.length === 1) {
        return;
      }
      if (e.touches.length >= 1) {
        e.preventDefault();
      }
    };

    el.addEventListener("wheel", onWheelNative, { passive: false });
    el.addEventListener("touchmove", onTouchMoveNative, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheelNative);
      el.removeEventListener("touchmove", onTouchMoveNative);
    };
  }, [failed]);

  // Spine interactive bone & animation refs
  const spineMetaRef = useRef<{
    defaultIdle: string;
    animNames: string[];
    talkBases: string[];
    talkIndex: number;
    touchPointBone: any | null;
    touchEyeBone: any | null;
    headRefBone: any | null;
    patOffset: { x: number; y: number };
    targetPatOffset: { x: number; y: number };
    lookOffset: { x: number; y: number };
    targetLookOffset: { x: number; y: number };
    isPatting: boolean;
    isLooking: boolean;
  }>({
    defaultIdle: "Idle_01",
    animNames: [],
    talkBases: [],
    talkIndex: 0,
    touchPointBone: null,
    touchEyeBone: null,
    headRefBone: null,
    patOffset: { x: 0, y: 0 },
    targetPatOffset: { x: 0, y: 0 },
    lookOffset: { x: 0, y: 0 },
    targetLookOffset: { x: 0, y: 0 },
    isPatting: false,
    isLooking: false,
  });

  // Pointer & Pinch gesture tracking
  const gestureRef = useRef<{
    active: boolean;
    type: "none" | "pending_interact" | "pat" | "look" | "pan" | "pinch";
    pointerId: number | null;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
    startLocalX: number;
    startLocalY: number;
    nearHeadOnStart: boolean;
    initialPinchDist: number;
    initialPinchScale: number;
    initialPinchMidX: number;
    initialPinchMidY: number;
  }>({
    active: false,
    type: "none",
    pointerId: null,
    startX: 0,
    startY: 0,
    origOffsetX: 0,
    origOffsetY: 0,
    startLocalX: 0,
    startLocalY: 0,
    nearHeadOnStart: false,
    initialPinchDist: 0,
    initialPinchScale: 1,
    initialPinchMidX: 0,
    initialPinchMidY: 0,
  });

  const voiceEnabledRef = useRef<boolean>(voiceEnabled);
  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
    if (!voiceEnabled && currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current = null;
    }
  }, [voiceEnabled]);

  const subtitleEnabledRef = useRef<boolean>(subtitleEnabled);
  useEffect(() => {
    subtitleEnabledRef.current = subtitleEnabled;
    if (!subtitleEnabled) {
      setSubtitleText("");
    }
  }, [subtitleEnabled]);

  // Convert client (x, y) to Spine world coordinates
  const clientToSpineWorld = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const p = playerRef.current;
    const container = containerRef.current;
    if (!p || !p.sceneRenderer || !p.sceneRenderer.camera || !container || !window.spine) return null;
    const canvas = p.canvas as HTMLCanvasElement | undefined;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const targetW = canvas ? canvas.clientWidth : container.clientWidth;
    const targetH = canvas ? canvas.clientHeight : container.clientHeight;

    const localX = ((clientX - rect.left) / rect.width) * targetW;
    const localY = ((clientY - rect.top) / rect.height) * targetH;

    const vec = new window.spine.Vector3(localX, localY, 0);
    p.sceneRenderer.camera.screenToWorld(vec, targetW, targetH);
    return { x: vec.x, y: vec.y };
  };

  // Convert client (x, y) to parent bone's local coordinates
  const clientToParentBoneLocal = (clientX: number, clientY: number, bone: any): { x: number; y: number } | null => {
    if (!bone || !window.spine) return null;
    const worldPt = clientToSpineWorld(clientX, clientY);
    if (!worldPt) return null;
    const parent = bone.parent || bone;
    const vec2 = new window.spine.Vector2(worldPt.x, worldPt.y);
    parent.worldToLocal(vec2);
    return { x: vec2.x, y: vec2.y };
  };

  // Check if client (x, y) is near the student's head bone
  const isClientNearHead = (clientX: number, clientY: number): boolean => {
    const meta = spineMetaRef.current;
    const headBone = meta.touchPointBone || meta.headRefBone;
    if (!headBone) return true;
    const worldPt = clientToSpineWorld(clientX, clientY);
    if (!worldPt) return true;
    const dx = worldPt.x - headBone.worldX;
    const dy = worldPt.y - headBone.worldY;
    const dist = Math.hypot(dx, dy);
    return dist <= 340;
  };

  // Trigger Head Pat Start
  const startPatAnimation = () => {
    const p = playerRef.current;
    const meta = spineMetaRef.current;
    if (!p || !p.skeleton || meta.isPatting) return;
    meta.isPatting = true;
    meta.isLooking = false;
    meta.targetLookOffset = { x: 0, y: 0 };
    setActiveGestureLabel("👋 なでなで中...");

    const anims = meta.animNames;
    const patM = anims.find((a) => /^Pat_01_M$/i.test(a)) || anims.find((a) => /^Pat_01/i.test(a));
    const patM2 = anims.find((a) => /^Pat_02_M$/i.test(a));
    const patA = anims.find((a) => /^Pat_01_A$/i.test(a));

    if (patM) {
      const e1 = p.animationState.setAnimation(1, patM, !patM2);
      if (e1) e1.mixDuration = 0.2;
      if (patM2) {
        p.animationState.addAnimation(1, patM2, true, 0);
      }
      setActiveAnim("Pat_01");
    }
    if (patA) {
      const e2 = p.animationState.setAnimation(2, patA, true);
      if (e2) e2.mixDuration = 0.2;
    }
  };

  // Trigger Head Pat End
  const stopPatAnimation = () => {
    const p = playerRef.current;
    const meta = spineMetaRef.current;
    meta.targetPatOffset = { x: 0, y: 0 };
    if (!meta.isPatting) return;
    meta.isPatting = false;
    setActiveGestureLabel(null);
    if (!p || !p.skeleton) return;

    const anims = meta.animNames;
    const patEndM = anims.find((a) => /^PatEnd_01_M$/i.test(a));
    const patEndA = anims.find((a) => /^PatEnd_01_A$/i.test(a));

    if (patEndM) {
      const e1 = p.animationState.setAnimation(1, patEndM, false);
      if (e1) e1.mixDuration = 0.25;
      p.animationState.addEmptyAnimation(1, 0.3, 0);
    } else {
      p.animationState.setEmptyAnimation(1, 0.3);
    }

    if (patEndA) {
      const e2 = p.animationState.setAnimation(2, patEndA, false);
      if (e2) e2.mixDuration = 0.25;
      p.animationState.addEmptyAnimation(2, 0.3, 0);
    } else {
      p.animationState.setEmptyAnimation(2, 0.3);
    }
    setActiveAnim(meta.defaultIdle);
  };

  // Trigger Gaze Follow Start
  const startLookAnimation = () => {
    const p = playerRef.current;
    const meta = spineMetaRef.current;
    if (!p || !p.skeleton || meta.isLooking) return;
    meta.isLooking = true;
    meta.isPatting = false;
    meta.targetPatOffset = { x: 0, y: 0 };
    setActiveGestureLabel("👀 視線追従中...");

    const anims = meta.animNames;
    const lookM = anims.find((a) => /^Look_01_M$/i.test(a)) || anims.find((a) => /^Look_01/i.test(a));
    const lookA = anims.find((a) => /^Look_01_A$/i.test(a));

    if (lookM) {
      const e1 = p.animationState.setAnimation(1, lookM, false);
      if (e1) e1.mixDuration = 0.25;
    }
    if (lookA) {
      const e2 = p.animationState.setAnimation(2, lookA, false);
      if (e2) e2.mixDuration = 0.25;
    }
  };

  // Trigger Gaze Follow End
  const stopLookAnimation = () => {
    const p = playerRef.current;
    const meta = spineMetaRef.current;
    meta.targetLookOffset = { x: 0, y: 0 };
    if (!meta.isLooking) return;
    meta.isLooking = false;
    setActiveGestureLabel(null);
    if (!p || !p.skeleton) return;

    const anims = meta.animNames;
    const lookEndM = anims.find((a) => /^LookEnd_01_M$/i.test(a));
    const lookEndA = anims.find((a) => /^LookEnd_01_A$/i.test(a));

    if (lookEndM) {
      const e1 = p.animationState.setAnimation(1, lookEndM, false);
      if (e1) e1.mixDuration = 0.25;
      p.animationState.addEmptyAnimation(1, 0.3, 0);
    } else {
      p.animationState.setEmptyAnimation(1, 0.3);
    }

    if (lookEndA) {
      const e2 = p.animationState.setAnimation(2, lookEndA, false);
      if (e2) e2.mixDuration = 0.25;
      p.animationState.addEmptyAnimation(2, 0.3, 0);
    } else {
      p.animationState.setEmptyAnimation(2, 0.3);
    }
    setActiveAnim(meta.defaultIdle);
  };

  // Trigger Next Talk Animation on Tap
  const triggerNextTalk = () => {
    const p = playerRef.current;
    const meta = spineMetaRef.current;
    if (!p || !p.skeleton || meta.talkBases.length === 0) return;

    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current = null;
    }

    const baseName = meta.talkBases[meta.talkIndex % meta.talkBases.length];
    meta.talkIndex = (meta.talkIndex + 1) % meta.talkBases.length;

    const anims = meta.animNames;
    const animM = `${baseName}_M`;
    const animA = `${baseName}_A`;
    setActiveAnim(baseName);

    if (anims.includes(animM)) {
      const e1 = p.animationState.setAnimation(1, animM, false);
      if (e1) e1.mixDuration = 0.25;
      p.animationState.addEmptyAnimation(1, 0.3, 0);
    } else if (anims.includes(baseName)) {
      const e1 = p.animationState.setAnimation(1, baseName, false);
      if (e1) e1.mixDuration = 0.25;
      p.animationState.addEmptyAnimation(1, 0.3, 0);
    }
    if (anims.includes(animA)) {
      const e2 = p.animationState.setAnimation(2, animA, false);
      if (e2) e2.mixDuration = 0.25;
      p.animationState.addEmptyAnimation(2, 0.3, 0);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    setAnimList([]);
    setSubtitleText("");
    setActiveGestureLabel(null);
    setScale(1.0);
    setOffset({ x: 0, y: 0 });

    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current = null;
    }
    if (playerRef.current) {
      try {
        playerRef.current.dispose();
      } catch {
        // ignore
      }
      playerRef.current = null;
    }

    const containerEl = containerRef.current;
    if (!containerEl) return;
    containerEl.innerHTML = "";

    // Smart WebGL resolution scaling:
    // On mobile (where devicePixelRatio is already 2x-3x), use 100% container so GPU memory stays lightweight & 60fps.
    // On desktop (where devicePixelRatio is often 1x), use 150% supersampling for crisp rendering.
    const isMobileScreen = typeof window !== "undefined" && window.innerWidth < 768;
    const playerDomId = `spine-memorial-${Math.random().toString(36).slice(2, 10)}`;
    const innerDiv = document.createElement("div");
    innerDiv.id = playerDomId;
    innerDiv.style.position = "absolute";
    if (isMobileScreen) {
      innerDiv.style.width = "100%";
      innerDiv.style.height = "100%";
      innerDiv.style.left = "0";
      innerDiv.style.top = "0";
    } else {
      innerDiv.style.width = "150%";
      innerDiv.style.height = "150%";
      innerDiv.style.left = "-25%";
      innerDiv.style.top = "-25%";
      innerDiv.style.transform = "scale(0.666667)";
      innerDiv.style.transformOrigin = "center center";
    }
    containerEl.appendChild(innerDiv);

    async function resolveMemAssetBase(): Promise<string> {
      try {
        const res = await fetch(`${ASSET_BASE_URL}/${spineHomeId}.skel`, {
          method: "HEAD",
        });
        if (res.ok) return ASSET_BASE_URL;
      } catch {
        // R2 object not mirrored yet -> fall back cleanly to GitHub origin (CORS: *)
      }
      return ORIGIN_ASSET_BASE_URL;
    }

    Promise.all([ensureSpineRuntime(), fetchMemorialScripts(), resolveMemAssetBase()])
      .then(([, scriptsMap, resolvedAssetBase]) => {
        if (cancelled || !window.spine) return;

        const playSfx = (fileName: string) => {
          if (!voiceEnabledRef.current) return;
          if (currentAudioRef.current) {
            currentAudioRef.current.pause();
            currentAudioRef.current = null;
          }
          const charCodeMatch = fileName.match(/^(.+?)(?=_memoriallobby|_)/i);
          const folderName = charCodeMatch ? charCodeMatch[1] : fileName.split("_")[0];
          const r2AudioUrl = `${AUDIO_BASE_URL}/${folderName}/${fileName}.ogg`;
          const originAudioUrl = `${ORIGIN_AUDIO_BASE_URL}/${folderName}/${fileName}.ogg`;
          const audio = new Audio(r2AudioUrl);
          audio.volume = 0.65;
          let fallbackStep = 0;
          audio.onerror = () => {
            if (fallbackStep === 0) {
              fallbackStep = 1;
              audio.src = originAudioUrl;
              audio.play().catch(() => {});
            } else if (fallbackStep === 1) {
              fallbackStep = 2;
              audio.src = toR2MirrorApiUrl(originAudioUrl);
              audio.play().catch(() => {});
            }
          };
          currentAudioRef.current = audio;
          audio.play().catch(() => {});
        };

        const showSub = (animName: string) => {
          if (!subtitleEnabledRef.current) return;
          const charScripts = scriptsMap[spineHomeId];
          if (charScripts) {
            const baseAnim = animName.match(/Talk_\d+/)?.[0] || animName;
            const found = charScripts.find((item) => item.animation === baseAnim);
            if (found && found.script) {
              setSubtitleText(found.script);
              return;
            }
          }
          if (animName.startsWith("Idle") || animName.startsWith("Pat") || animName.startsWith("Look")) {
            setSubtitleText("");
          }
        };

        const p = new window.spine.SpinePlayer(playerDomId, {
          skelUrl: `${resolvedAssetBase}/${spineHomeId}.skel`,
          atlasUrl: `${resolvedAssetBase}/${spineHomeId}.atlas`,
          showControls: false,
          premultipliedAlpha: false,
          backgroundColor: "#00000000",
          alpha: true,
          preserveDrawingBuffer: true,
          showLoading: false,
          // Fixed standard Blue Archive 16:9 Memorial Lobby camera viewport so students with large offscreen
          // sky/bird bounds (like Hifumi) are never zoomed far out!
          viewport: {
            x: -1360,
            y: 120,
            width: 2720,
            height: 1680,
            padLeft: "0%",
            padRight: "0%",
            padTop: "0%",
            padBottom: "0%",
          },
          // Hook right after animationState.apply(skeleton) and before skeleton.updateWorldTransform()
          updateWorldTransform: (playerInstance: any) => {
            const skeleton = playerInstance.skeleton;
            if (!skeleton) return;
            const meta = spineMetaRef.current;

            // Smooth 60fps spring interpolation toward target offsets
            meta.patOffset.x += (meta.targetPatOffset.x - meta.patOffset.x) * 0.25;
            meta.patOffset.y += (meta.targetPatOffset.y - meta.patOffset.y) * 0.25;
            meta.lookOffset.x += (meta.targetLookOffset.x - meta.lookOffset.x) * 0.22;
            meta.lookOffset.y += (meta.targetLookOffset.y - meta.lookOffset.y) * 0.22;

            // IMPORTANT: Set relative to bone.data.x / bone.data.y (setup pose), NEVER "+="!
            // Idle_01 does not keyframe Touch_Point / Touch_Eye, so "+=" would accumulate to infinity!
            if (meta.touchPointBone) {
              meta.touchPointBone.x = meta.touchPointBone.data.x + meta.patOffset.x;
              meta.touchPointBone.y = meta.touchPointBone.data.y + meta.patOffset.y;
            }
            if (meta.touchEyeBone) {
              meta.touchEyeBone.x = meta.touchEyeBone.data.x + meta.lookOffset.x;
              meta.touchEyeBone.y = meta.touchEyeBone.data.y + meta.lookOffset.y;
            }

            skeleton.updateWorldTransform(2 /* spine.Physics.update */);
          },
          success: (playerInstance: any) => {
            if (cancelled) {
              try {
                playerInstance.dispose();
              } catch {}
              return;
            }
            try {
              const skeleton = playerInstance.skeleton;
              skeleton.slots.forEach((slot: any) => {
                if (slot.data.blendMode === 1) {
                  const attachmentName = slot.attachment ? slot.attachment.name : "";
                  if (!attachmentName.includes("Eye") && !attachmentName.includes("eye")) {
                    if (slot.attachment) {
                      slot.attachment.color.a = 0.3;
                    }
                  }
                }
              });
              if (spineHomeId === "Hina_home") {
                skeleton.slots.forEach((slot: any) => {
                  if (slot.data.attachmentName && slot.data.attachmentName.includes("Light")) {
                    slot.data.attachmentName = "null";
                  }
                });
              }

              playerInstance.animationState.clearTracks();
              playerInstance.animationState.clearListeners();

              const allAnims: any[] = skeleton.data.animations || [];
              const animNames = allAnims.map((a) => a.name as string);

              let defaultAnim = "Idle_01";
              if (spineHomeId.includes("arona_")) {
                defaultAnim = "Idle_background_00";
              } else if (!animNames.includes("Idle_01")) {
                const fallbackIdle = animNames.find((n) => n.includes("Idle"));
                defaultAnim = fallbackIdle || animNames[0] || "Idle_01";
              }

              // Locate Touch_Point, Touch_Eye, and Head reference bones
              const bones: any[] = skeleton.bones || [];
              const touchPointBone =
                skeleton.findBone?.("Touch_Point") ||
                bones.find((b) => /^Touch_Point\d*$/i.test(b.data.name)) ||
                null;
              const touchEyeBone =
                skeleton.findBone?.("Touch_Eye") ||
                bones.find((b) => /^Touch_Eye\d*$/i.test(b.data.name)) ||
                null;
              const headRefBone =
                touchPointBone ||
                skeleton.findBone?.("Head_Rot") ||
                skeleton.findBone?.("Head") ||
                bones.find((b) => /^Head(_Rot)?$/i.test(b.data.name)) ||
                null;

              // Collect Talk_01, Talk_02, ... base names
              const talkSet = new Set<string>();
              animNames.forEach((n) => {
                const m = n.match(/^(Talk_\d+)(?:_[MA])?$/i);
                if (m) talkSet.add(m[1]);
              });
              const talkBases = Array.from(talkSet).sort();

              spineMetaRef.current = {
                defaultIdle: defaultAnim,
                animNames,
                talkBases,
                talkIndex: 0,
                touchPointBone,
                touchEyeBone,
                headRefBone,
                patOffset: { x: 0, y: 0 },
                targetPatOffset: { x: 0, y: 0 },
                lookOffset: { x: 0, y: 0 },
                targetLookOffset: { x: 0, y: 0 },
                isPatting: false,
                isLooking: false,
              };

              playerInstance.animationState.setAnimation(0, defaultAnim, true);
              setActiveAnim(defaultAnim);

              playerInstance.animationState.addListener({
                start: (entry: any) => {
                  if (entry?.animation?.name) {
                    showSub(entry.animation.name);
                  }
                },
                complete: (entry: any) => {
                  if (entry?.trackIndex === 1 && entry?.animation?.name?.startsWith("Talk_")) {
                    setActiveAnim(defaultAnim);
                  }
                },
                event: (_entry: any, event: any) => {
                  if (event?.data?.name === "Talk" && playerInstance === playerRef.current) {
                    const audioFileName = event.stringValue ? String(event.stringValue).toLowerCase() : null;
                    if (audioFileName) playSfx(audioFileName);
                  }
                },
              });

              let trackIndex = 10;
              allAnims.forEach((anim: any) => {
                const a: string = anim.name;
                if (
                  a.endsWith("_R") &&
                  !a.startsWith("Idle") &&
                  !a.startsWith("Ear") &&
                  a !== "Dev/Dev_Idle_01_R"
                ) {
                  playerInstance.animationState.setAnimation(trackIndex, a, true);
                  trackIndex++;
                }
              });

              // Build clean animation list for manual selector buttons
              const processedBases = new Set<string>();
              const extractedAnims: { label: string; baseName: string; isSet: boolean; rawName: string }[] = [];

              allAnims.forEach((anim: any) => {
                const name: string = anim.name;
                if (
                  name.endsWith("_R") ||
                  name.startsWith("Dev/") ||
                  name.startsWith("Dummy") ||
                  name.startsWith("PatEnd") ||
                  name.startsWith("LookEnd")
                ) {
                  return;
                }

                const match = name.match(/^(.+?)(_[AM])$/);
                if (match) {
                  const baseName = match[1];
                  if (processedBases.has(baseName)) return;
                  processedBases.add(baseName);
                  const niceLabel = baseName
                    .replace(/^Talk_0?(\d+)$/, "トーク $1")
                    .replace(/^Idle_0?(\d+)$/, "待機 $1")
                    .replace(/^Pat_0?(\d+).*$/, "なでなで $1")
                    .replace(/^Look_0?(\d+).*$/, "視線 $1");
                  extractedAnims.push({
                    label: niceLabel,
                    baseName,
                    isSet: true,
                    rawName: name,
                  });
                } else {
                  const niceLabel = name
                    .replace(/^Idle_0?(\d+)$/, "通常待機 $1")
                    .replace(/^Pat_0?(\d+).*$/, "なでなで $1")
                    .replace(/^Look_0?(\d+).*$/, "視線 $1");
                  extractedAnims.push({
                    label: niceLabel,
                    baseName: name,
                    isSet: false,
                    rawName: name,
                  });
                }
              });

              setAnimList(extractedAnims);
              setLoading(false);
            } catch (err) {
              console.error("Spine init error:", err);
              setFailed(true);
              setLoading(false);
            }
          },
          error: () => {
            if (!cancelled) {
              setFailed(true);
              setLoading(false);
            }
          },
        });

        playerRef.current = p;
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      if (currentAudioRef.current) {
        currentAudioRef.current.pause();
        currentAudioRef.current = null;
      }
      if (playerRef.current) {
        try {
          playerRef.current.dispose();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
    };
  }, [spineHomeId]);

  const handleSelectAnim = (item: { label: string; baseName: string; isSet: boolean; rawName: string }) => {
    const p = playerRef.current;
    if (!p || !p.skeleton) return;

    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current = null;
    }

    const meta = spineMetaRef.current;
    meta.targetPatOffset = { x: 0, y: 0 };
    meta.targetLookOffset = { x: 0, y: 0 };
    meta.isPatting = false;
    meta.isLooking = false;
    setActiveGestureLabel(null);

    const animNames: string[] = (p.skeleton.data.animations || []).map((a: any) => a.name);
    setActiveAnim(item.baseName);

    const isTalk = item.baseName.startsWith("Talk_");

    if (item.isSet) {
      const animM = `${item.baseName}_M`;
      const animA = `${item.baseName}_A`;
      if (animNames.includes(animM)) {
        p.animationState.setAnimation(1, animM, !isTalk);
        if (isTalk) p.animationState.addEmptyAnimation(1, 0.3, 0);
      }
      if (animNames.includes(animA)) {
        p.animationState.setAnimation(2, animA, !isTalk);
        if (isTalk) p.animationState.addEmptyAnimation(2, 0.3, 0);
      }
    } else if (item.rawName.startsWith("Idle")) {
      p.animationState.setEmptyAnimation(1, 0.25);
      p.animationState.setEmptyAnimation(2, 0.25);
      p.animationState.setAnimation(0, item.rawName, true);
      setSubtitleText("");
    } else {
      p.animationState.setAnimation(1, item.rawName, !isTalk);
      p.animationState.setEmptyAnimation(2, 0.25);
    }
  };

  const beginSinglePointGesture = (clientX: number, clientY: number, pointerId: number | null) => {
    const meta = spineMetaRef.current;

    if (interactionMode === "pan") {
      gestureRef.current = {
        ...gestureRef.current,
        active: true,
        type: "pan",
        pointerId,
        startX: clientX,
        startY: clientY,
        origOffsetX: offsetRef.current.x,
        origOffsetY: offsetRef.current.y,
      };
      return;
    }

    const nearHead =
      interactionMode === "pat"
        ? true
        : interactionMode === "look"
        ? false
        : isClientNearHead(clientX, clientY);

    const refBone = nearHead ? meta.touchPointBone : meta.touchEyeBone;
    const localStart = refBone ? clientToParentBoneLocal(clientX, clientY, refBone) : { x: 0, y: 0 };

    gestureRef.current = {
      ...gestureRef.current,
      active: true,
      type: "pending_interact",
      pointerId,
      startX: clientX,
      startY: clientY,
      origOffsetX: offsetRef.current.x,
      origOffsetY: offsetRef.current.y,
      startLocalX: localStart?.x ?? 0,
      startLocalY: localStart?.y ?? 0,
      nearHeadOnStart: nearHead,
    };
  };

  const updateSinglePointGesture = (clientX: number, clientY: number) => {
    const g = gestureRef.current;
    if (!g.active || g.type === "pinch") return;

    const dx = clientX - g.startX;
    const dy = clientY - g.startY;
    const dist = Math.hypot(dx, dy);

    if (g.type === "pan") {
      setOffset({
        x: g.origOffsetX + dx,
        y: g.origOffsetY + dy,
      });
      return;
    }

    const meta = spineMetaRef.current;

    // Transition from pending tap to pat or gaze follow once pointer moves >= 7px
    if (g.type === "pending_interact" && dist >= 7) {
      if (g.nearHeadOnStart && meta.touchPointBone) {
        g.type = "pat";
        startPatAnimation();
      } else if (meta.touchEyeBone) {
        g.type = "look";
        startLookAnimation();
      } else if (meta.touchPointBone) {
        g.type = "pat";
        startPatAnimation();
      } else {
        g.type = "pan";
      }
    }

    if (g.type === "pat") {
      if (meta.touchPointBone) {
        const curLocal = clientToParentBoneLocal(clientX, clientY, meta.touchPointBone);
        if (curLocal) {
          const ldx = (curLocal.x - g.startLocalX) * 0.18;
          const ldy = (curLocal.y - g.startLocalY) * 0.18;
          // Strict elliptical clamp so head/hair tilts gently and never stretches
          meta.targetPatOffset = clampEllipse(ldx, ldy, 12, 16);
        }
      }
    } else if (g.type === "look") {
      if (meta.touchEyeBone) {
        const curLocal = clientToParentBoneLocal(clientX, clientY, meta.touchEyeBone);
        if (curLocal) {
          const ldx = (curLocal.x - g.startLocalX) * 0.22;
          const ldy = (curLocal.y - g.startLocalY) * 0.22;
          // Strict elliptical clamp so pupils stay strictly inside the eyes!
          meta.targetLookOffset = clampEllipse(ldx, ldy, 22, 26);
        }
      }
    }
  };

  const finishSinglePointGesture = (clientX: number, clientY: number) => {
    const g = gestureRef.current;
    if (!g.active || g.type === "pinch") return;

    const dx = clientX - g.startX;
    const dy = clientY - g.startY;
    const dist = Math.hypot(dx, dy);

    if (g.type === "pending_interact" && dist < 7) {
      triggerNextTalk();
    } else if (g.type === "pat") {
      stopPatAnimation();
    } else if (g.type === "look") {
      stopLookAnimation();
    }

    gestureRef.current.active = false;
    gestureRef.current.type = "none";
    gestureRef.current.pointerId = null;
  };

  // Mouse Pointer Handlers (Touch is handled purely via TouchEvents below to avoid setPointerCapture vs Pinch conflicts)
  const handlePointerDown = (e: React.PointerEvent) => {
    if (loading || failed) return;
    if (e.pointerType === "touch") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    beginSinglePointGesture(e.clientX, e.clientY, e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    const g = gestureRef.current;
    if (!g.active || g.pointerId !== e.pointerId) return;
    updateSinglePointGesture(e.clientX, e.clientY);
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    const g = gestureRef.current;
    if (!g.active || g.pointerId !== e.pointerId) return;
    finishSinglePointGesture(e.clientX, e.clientY);
  };

  // Mobile Touch Handlers (1-Finger Interact/Pan + 2-Finger Pinch-to-Zoom & 2-Finger Pan)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (loading || failed) return;
    if (e.touches.length >= 2) {
      stopPatAnimation();
      stopLookAnimation();

      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const midX = (t1.clientX + t2.clientX) / 2;
      const midY = (t1.clientY + t2.clientY) / 2;

      gestureRef.current = {
        ...gestureRef.current,
        active: true,
        type: "pinch",
        pointerId: null,
        initialPinchDist: Math.max(dist, 10),
        initialPinchScale: scaleRef.current,
        initialPinchMidX: midX,
        initialPinchMidY: midY,
        origOffsetX: offsetRef.current.x,
        origOffsetY: offsetRef.current.y,
      };
    } else if (e.touches.length === 1) {
      const t1 = e.touches[0];
      beginSinglePointGesture(t1.clientX, t1.clientY, null);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (loading || failed) return;
    const g = gestureRef.current;
    if (g.type === "pinch" && e.touches.length >= 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const midX = (t1.clientX + t2.clientX) / 2;
      const midY = (t1.clientY + t2.clientY) / 2;

      const newScale = Math.min(Math.max(Number(((dist / g.initialPinchDist) * g.initialPinchScale).toFixed(2)), 0.4), 3.5);
      setScale(newScale);
      setOffset({
        x: g.origOffsetX + (midX - g.initialPinchMidX),
        y: g.origOffsetY + (midY - g.initialPinchMidY),
      });
    } else if (e.touches.length === 1 && g.type !== "pinch") {
      const t1 = e.touches[0];
      updateSinglePointGesture(t1.clientX, t1.clientY);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const g = gestureRef.current;
    if (g.type === "pinch") {
      if (e.touches.length === 1 && interactionMode === "pan") {
        // Smoothly transition from 2-finger pinch to 1-finger pan when in pan mode
        const t1 = e.touches[0];
        gestureRef.current = {
          ...gestureRef.current,
          active: true,
          type: "pan",
          pointerId: null,
          startX: t1.clientX,
          startY: t1.clientY,
          origOffsetX: offsetRef.current.x,
          origOffsetY: offsetRef.current.y,
        };
      } else if (e.touches.length < 2) {
        gestureRef.current.active = false;
        gestureRef.current.type = "none";
      }
      return;
    }

    if (e.touches.length === 0 && g.active) {
      const lastTouch = e.changedTouches[0];
      finishSinglePointGesture(
        lastTouch ? lastTouch.clientX : g.startX,
        lastTouch ? lastTouch.clientY : g.startY
      );
    }
  };

  const handleZoomStep = (delta: number) => {
    setScale((prev) => Math.min(Math.max(Number((prev + delta).toFixed(2)), 0.4), 3.0));
  };

  const handleResetView = () => {
    setScale(1.0);
    setOffset({ x: 0, y: 0 });
  };

  if (failed) {
    return (
      <div className={`relative w-full h-full flex items-center justify-center bg-slate-900 overflow-hidden ${className}`}>
        <img
          src={fallbackLobbyImageUrl}
          alt={`${studentName} メモリアルロビー`}
          className="w-full h-full object-cover"
        />
        <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-md text-white text-[11px] px-2.5 py-1 rounded-full">
          静止画メモロビ表示中
        </div>
      </div>
    );
  }

  return (
    <div
      ref={outerRef}
      className={`relative w-full h-full bg-[#1a222d] overflow-hidden select-none touch-none overscroll-none ${className}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Fallback / Loading Backdrop */}
      {loading && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-900/80 backdrop-blur-sm text-white gap-2.5">
          <img
            src={fallbackLobbyImageUrl}
            alt=""
            className="absolute inset-0 w-full h-full object-cover opacity-35 blur-[2px]"
          />
          <div className="relative z-10 flex flex-col items-center gap-2 bg-slate-900/80 px-5 py-3.5 rounded-2xl border border-white/15 shadow-xl">
            <div className="w-7 h-7 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-bold tracking-wide text-sky-100">
              動くメモロビ (Spine WebGL) を読み込み中...
            </span>
          </div>
        </div>
      )}

      {/* Spine WebGL Canvas Wrapper */}
      <div
        ref={containerRef}
        className="relative w-full h-full pointer-events-none"
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
          transformOrigin: "center center",
        }}
      />

      {/* Active Interaction Indicator Pill (when Patting or Looking) */}
      {activeGestureLabel && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-none animate-bounce">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-pink-500/90 text-white text-xs font-black shadow-lg backdrop-blur-md border border-pink-300/50">
            {activeGestureLabel}
          </span>
        </div>
      )}

      {/* Top-left Controls Overlay */}
      {!loading && (
        <div
          className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1.5 max-w-[62%]"
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          {/* Mode Switcher: Auto Interact / Pat Only / Look Only / Pan & Zoom */}
          <div className="inline-flex items-center bg-slate-950/80 backdrop-blur-md p-0.5 rounded-full border border-white/15 shadow-md">
            <button
              type="button"
              onClick={() => setInteractionMode("auto")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold transition cursor-pointer ${
                interactionMode === "auto"
                  ? "bg-pink-500 text-white shadow-xs"
                  : "text-slate-300 hover:text-white"
              }`}
              title="自動ふれあいモード（頭ドラッグで撫でる・周囲ドラッグで視線追従・タップで会話）"
            >
              <MessageCircleHeart className="w-3 h-3" />
              <span>ふれあい</span>
            </button>
            <button
              type="button"
              onClick={() => setInteractionMode("pat")}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold transition cursor-pointer ${
                interactionMode === "pat"
                  ? "bg-amber-500 text-slate-950 shadow-xs"
                  : "text-slate-300 hover:text-white"
              }`}
              title="どこをドラッグしても頭を撫でるモード（スマホでも撫でやすい！）"
            >
              <Hand className="w-3 h-3" />
              <span>なでる</span>
            </button>
            <button
              type="button"
              onClick={() => setInteractionMode("look")}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold transition cursor-pointer ${
                interactionMode === "look"
                  ? "bg-sky-500 text-white shadow-xs"
                  : "text-slate-300 hover:text-white"
              }`}
              title="ドラッグで視線追従モード"
            >
              <Eye className="w-3 h-3" />
              <span className="hidden sm:inline">視線</span>
            </button>
            <button
              type="button"
              onClick={() => setInteractionMode("pan")}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold transition cursor-pointer ${
                interactionMode === "pan"
                  ? "bg-emerald-500 text-white shadow-xs"
                  : "text-slate-300 hover:text-white"
              }`}
              title="1本指ドラッグで画面移動モード（2本指ピンチでも常時ズーム可能）"
            >
              <Move className="w-3 h-3" />
              <span>移動</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setVoiceEnabled((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold transition shadow-md backdrop-blur-md cursor-pointer ${
              voiceEnabled
                ? "bg-emerald-500/90 text-white hover:bg-emerald-600"
                : "bg-slate-800/80 text-slate-300 hover:bg-slate-700"
            }`}
            title="トーク再生時の日本語ボイスON/OFF"
          >
            {voiceEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
            ボイス {voiceEnabled ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            onClick={() => setSubtitleEnabled((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold transition shadow-md backdrop-blur-md cursor-pointer ${
              subtitleEnabled
                ? "bg-indigo-500/90 text-white hover:bg-indigo-600"
                : "bg-slate-800/80 text-slate-300 hover:bg-slate-700"
            }`}
            title="字幕表示切替"
          >
            <Subtitles className="w-3 h-3" />
            字幕 {subtitleEnabled ? "ON" : "OFF"}
          </button>

          {/* Zoom Controls (+ / - / Reset) for Mobile & PC */}
          <div className="inline-flex items-center bg-slate-950/80 backdrop-blur-md rounded-full border border-white/15 shadow-md overflow-hidden">
            <button
              type="button"
              onClick={() => handleZoomStep(-0.15)}
              className="px-2 py-1 text-slate-200 hover:text-white hover:bg-white/10 transition cursor-pointer"
              title="縮小"
            >
              <ZoomOut className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={handleResetView}
              className="px-1.5 py-1 text-[10px] font-bold text-sky-300 hover:text-white transition cursor-pointer"
              title="表示位置・ズームをリセット"
            >
              {Math.round(scale * 100)}%
            </button>
            <button
              type="button"
              onClick={() => handleZoomStep(0.15)}
              className="px-2 py-1 text-slate-200 hover:text-white hover:bg-white/10 transition cursor-pointer"
              title="拡大"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Subtitle Overlay */}
      {subtitleEnabled && subtitleText && (
        <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-20 w-[88%] max-w-lg pointer-events-none">
          <div className="bg-slate-950/75 backdrop-blur-md text-white text-xs sm:text-sm font-medium px-4 py-2.5 rounded-xl border border-white/15 text-center shadow-lg whitespace-pre-wrap leading-relaxed">
            {subtitleText}
          </div>
        </div>
      )}

      {/* Bottom Animation Selector Bar */}
      {!loading && animList.length > 0 && (
        <div
          data-allow-scroll="true"
          className="absolute bottom-2.5 left-2.5 right-2.5 z-20 flex items-center gap-1.5 overflow-x-auto py-1 px-2 rounded-xl bg-slate-950/65 backdrop-blur-md border border-white/15 scrollbar-thin"
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <span className="text-[10px] font-bold text-sky-300 shrink-0 flex items-center gap-1 pr-1 border-r border-white/15">
            <Sliders className="w-3 h-3" />
            モーション
          </span>
          {animList.map((item) => {
            const isSelected = activeAnim === item.baseName;
            return (
              <button
                key={item.rawName}
                type="button"
                onClick={() => handleSelectAnim(item)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 transition cursor-pointer ${
                  isSelected
                    ? "bg-sky-500 text-white shadow-sm"
                    : "bg-white/10 text-slate-200 hover:bg-white/20"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

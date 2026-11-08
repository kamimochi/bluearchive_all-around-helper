"use client";

import React, { useEffect, useRef, useState } from "react";
import { RotateCcw, Volume2, VolumeX, Subtitles, Sparkles, Sliders } from "lucide-react";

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
      link.href = "https://unpkg.com/@esotericsoftware/spine-player@4.2.*/dist/spine-player.css";
      document.head.appendChild(link);
    }

    const existingScript = document.getElementById("ba-spine-player-js") as HTMLScriptElement | null;
    if (existingScript) {
      existingScript.addEventListener("load", () => resolve());
      existingScript.addEventListener("error", () => reject(new Error("Spine runtime load failed")));
      return;
    }

    const script = document.createElement("script");
    script.id = "ba-spine-player-js";
    script.src = "https://unpkg.com/@esotericsoftware/spine-player@4.2.*/dist/iife/spine-player.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      spineScriptPromise = null;
      reject(new Error("Spine runtime load failed"));
    };
    document.body.appendChild(script);
  });

  return spineScriptPromise;
}

async function fetchMemorialScripts(): Promise<Record<string, { animation: string; script: string }[]>> {
  if (cachedMemorialScripts) return cachedMemorialScripts;
  try {
    const res = await fetch("https://raw.githubusercontent.com/asdfdsa12/BA-Spine-Viewer/main/memorial/Script.json");
    if (res.ok) {
      cachedMemorialScripts = await res.json();
      return cachedMemorialScripts || {};
    }
  } catch {
    // ignore
  }
  return {};
}

const ASSET_BASE_URL = "https://raw.githubusercontent.com/asdfdsa12/BA-Spine-Viewer-Asset/main/memorial/assets";
const AUDIO_BASE_URL = "https://raw.githubusercontent.com/asdfdsa12/BA-Spine-Viewer-Asset/main/memorial/audio";

export const SpineMemorialPlayer: React.FC<SpineMemorialPlayerProps> = ({
  spineHomeId,
  studentName,
  fallbackLobbyImageUrl,
  className = "",
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<any>(null);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [failed, setFailed] = useState<boolean>(false);
  const [animList, setAnimList] = useState<{ label: string; baseName: string; isSet: boolean; rawName: string }[]>([]);
  const [activeAnim, setActiveAnim] = useState<string>("Idle_01");
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [subtitleEnabled, setSubtitleEnabled] = useState<boolean>(false);
  const [subtitleText, setSubtitleText] = useState<string>("");

  // Pan & Zoom state
  const [scale, setScale] = useState<number>(1.0);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ dragging: boolean; startX: number; startY: number; origX: number; origY: number }>({
    dragging: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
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

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    setAnimList([]);
    setSubtitleText("");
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

    const playerDomId = `spine-memorial-${Math.random().toString(36).slice(2, 10)}`;
    const innerDiv = document.createElement("div");
    innerDiv.id = playerDomId;
    innerDiv.style.width = "100%";
    innerDiv.style.height = "100%";
    containerEl.appendChild(innerDiv);

    Promise.all([ensureSpineRuntime(), fetchMemorialScripts()])
      .then(([, scriptsMap]) => {
        if (cancelled || !window.spine) return;

        const playSfx = (fileName: string) => {
          if (!voiceEnabledRef.current) return;
          if (currentAudioRef.current) {
            currentAudioRef.current.pause();
            currentAudioRef.current = null;
          }
          const charCodeMatch = fileName.match(/^(.+?)(?=_memoriallobby|_)/i);
          const folderName = charCodeMatch ? charCodeMatch[1] : fileName.split("_")[0];
          const audioUrl = `${AUDIO_BASE_URL}/${folderName}/${fileName}.ogg`;
          const audio = new Audio(audioUrl);
          audio.volume = 0.65;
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
          setSubtitleText("");
        };

        const p = new window.spine.SpinePlayer(playerDomId, {
          skelUrl: `${ASSET_BASE_URL}/${spineHomeId}.skel`,
          atlasUrl: `${ASSET_BASE_URL}/${spineHomeId}.atlas`,
          showControls: false,
          premultipliedAlpha: false,
          backgroundColor: "#00000000",
          alpha: true,
          preserveDrawingBuffer: true,
          showLoading: false,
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

              playerInstance.animationState.setAnimation(0, defaultAnim, true);
              setActiveAnim(defaultAnim);

              playerInstance.animationState.addListener({
                start: (entry: any) => {
                  if (entry?.animation?.name) {
                    showSub(entry.animation.name);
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

              // Build clean animation list for user interaction
              const processedBases = new Set<string>();
              const extractedAnims: { label: string; baseName: string; isSet: boolean; rawName: string }[] = [];

              allAnims.forEach((anim: any) => {
                const name: string = anim.name;
                // Skip internal/ambient background tracks in the primary button list
                if (name.endsWith("_R") || name.startsWith("Dev/") || name.startsWith("Dummy")) return;

                const match = name.match(/^(.+?)(_[AM])$/);
                if (match) {
                  const baseName = match[1];
                  if (processedBases.has(baseName)) return;
                  processedBases.add(baseName);
                  const niceLabel = baseName.replace(/^Talk_0?(\d+)$/, "トーク $1").replace(/^Idle_0?(\d+)$/, "待機 $1");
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

    const animNames: string[] = (p.skeleton.data.animations || []).map((a: any) => a.name);
    setActiveAnim(item.baseName);

    if (item.isSet) {
      const animM = `${item.baseName}_M`;
      const animA = `${item.baseName}_A`;
      if (animNames.includes(animM)) {
        p.animationState.setAnimation(1, animM, true);
      }
      if (animNames.includes(animA)) {
        p.animationState.setAnimation(2, animA, true);
      }
    } else if (item.rawName.startsWith("Idle")) {
      p.animationState.setEmptyAnimation(1, 0.2);
      p.animationState.setEmptyAnimation(2, 0.2);
      p.animationState.setAnimation(0, item.rawName, true);
      setSubtitleText("");
    } else {
      p.animationState.setAnimation(1, item.rawName, true);
      p.animationState.setEmptyAnimation(2, 0.2);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.stopPropagation();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    setScale((prev) => Math.min(Math.max(Number((prev + delta).toFixed(2)), 0.5), 2.5));
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    dragRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragRef.current.dragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset({
      x: dragRef.current.origX + dx,
      y: dragRef.current.origY + dy,
    });
  };

  const handleMouseUp = () => {
    dragRef.current.dragging = false;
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
      className={`relative w-full h-full bg-[#1a222d] overflow-hidden select-none ${className}`}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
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
        className="w-full h-full cursor-grab active:cursor-grabbing"
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
          transformOrigin: "center center",
        }}
      />

      {/* Top-left Controls Overlay */}
      {!loading && (
        <div
          className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1.5"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-500/90 text-white text-[10px] font-bold shadow-md backdrop-blur-md">
            <Sparkles className="w-3 h-3" />
            動くメモロビ (Live)
          </span>
          <button
            type="button"
            onClick={() => setVoiceEnabled((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold transition shadow-md backdrop-blur-md ${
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
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold transition shadow-md backdrop-blur-md ${
              subtitleEnabled
                ? "bg-indigo-500/90 text-white hover:bg-indigo-600"
                : "bg-slate-800/80 text-slate-300 hover:bg-slate-700"
            }`}
            title="字幕表示切替"
          >
            <Subtitles className="w-3 h-3" />
            字幕 {subtitleEnabled ? "ON" : "OFF"}
          </button>
          {(scale !== 1.0 || offset.x !== 0 || offset.y !== 0) && (
            <button
              type="button"
              onClick={handleResetView}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-slate-800/85 text-white hover:bg-slate-700 text-[10px] font-bold shadow-md backdrop-blur-md"
              title="表示位置・ズームをリセット"
            >
              <RotateCcw className="w-3 h-3" />
              {Math.round(scale * 100)}%
            </button>
          )}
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
          className="absolute bottom-2.5 left-2.5 right-2.5 z-20 flex items-center gap-1.5 overflow-x-auto py-1 px-2 rounded-xl bg-slate-950/65 backdrop-blur-md border border-white/15 scrollbar-thin"
          onMouseDown={(e) => e.stopPropagation()}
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
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 transition ${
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

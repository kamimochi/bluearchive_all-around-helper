"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  StoryBlock,
  DialogueBlock,
  BGMBlock,
  SEBlock,
  ImageBlock,
  CutsceneBlock,
  ChoiceBlock,
  AssetItem,
  CharacterPreset,
} from "@/types/story";
import { MomoTalkEmbeddedBlock } from "@/components/MomoTalkView";
import {
  getSpritePortraitProps,
  hasSpritePortraitConfig,
  getWikiFileUrl,
} from "@/lib/spritePortraits";
import { toR2AssetUrl, toR2MirrorApiUrl } from "@/lib/r2Assets";
import { findDioramaSceneByCutsceneId } from "@/lib/sdDioramaScenes";
import { includesHiragana } from "@/lib/searchQueryParser";
import {
  Bookmark,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Maximize2,
  X,
  Repeat,
  Film,
  Swords,
  Music,
  Pin,
  Box,
} from "lucide-react";

interface BgmCatalogEntry {
  trackNo?: number | null;
  title: string;
  artist?: string;
  file?: string;
  src: string;
}

interface BgmCatalogData {
  tracks: BgmCatalogEntry[];
  byBgmId: Record<string, BgmCatalogEntry>;
}

let bgmCatalogCache: BgmCatalogData | null = null;
let bgmCatalogPromise: Promise<BgmCatalogData | null> | null = null;

function loadBgmCatalog(): Promise<BgmCatalogData | null> {
  if (bgmCatalogCache) return Promise.resolve(bgmCatalogCache);
  if (!bgmCatalogPromise) {
    bgmCatalogPromise = import("@/lib/bgmCatalog.json")
      .then((mod) => {
        const data = ((mod as { default?: BgmCatalogData }).default || mod) as BgmCatalogData;
        bgmCatalogCache = data;
        return data;
      })
      .catch(() => {
        bgmCatalogPromise = null;
        return null;
      });
  }
  return bgmCatalogPromise;
}

function resolveBgmCatalogEntry(
  catalog: BgmCatalogData | null,
  titleOrId: string
): BgmCatalogEntry | null {
  if (!catalog || !titleOrId) return null;
  const trimmed = titleOrId.trim();
  if (catalog.byBgmId[trimmed]) return catalog.byBgmId[trimmed];
  const m = trimmed.match(/^(?:Theme_|BGM_?|BGM #)(\d+)$/i);
  if (m) {
    const numStr = String(parseInt(m[1], 10));
    if (catalog.byBgmId[numStr]) return catalog.byBgmId[numStr];
    const byTrack = catalog.tracks.find((t) => t.trackNo === parseInt(m[1], 10));
    if (byTrack) return byTrack;
  }
  const lower = trimmed.toLowerCase();
  const byTitle = catalog.tracks.find((t) => t.title.toLowerCase() === lower);
  if (byTitle) return byTitle;
  const byIdTitle = Object.values(catalog.byBgmId).find(
    (t) => t.title.toLowerCase() === lower
  );
  return byIdTitle || null;
}

export type AvatarMode = "official" | "sprite";
export type StoryFontSize = "sm" | "md" | "lg" | "xl";
export type StoryLineHeight = "normal" | "relaxed";
export type ReaderTheme = "light" | "dark" | "sepia";

const FONT_SIZE_CLASS: Record<StoryFontSize, string> = {
  sm: "text-[13.5px]",
  md: "text-[15.5px]",
  lg: "text-[17.5px]",
  xl: "text-[19.5px]",
};

const NARRATION_FONT_SIZE_CLASS: Record<StoryFontSize, string> = {
  sm: "text-[13px]",
  md: "text-[14.5px]",
  lg: "text-[16.5px]",
  xl: "text-[18.5px]",
};

const LINE_HEIGHT_CLASS: Record<StoryLineHeight, string> = {
  normal: "leading-[1.55]",
  relaxed: "leading-[1.9]",
};

interface StoryBlocksProps {
  blocks: StoryBlock[];
  assets?: AssetItem[];
  characters?: CharacterPreset[];
  highlightBlockId?: string | null;
  searchQuery?: string;
  bookmarkedBlockIds?: string[];
  onToggleBookmarkBlock?: (blockId: string, previewText: string) => void;
  senseiName?: string;
  hideSe?: boolean;
  hideBg?: boolean;
  /** 立ち絵アイコンの表示モード（official=公式アイコン / sprite=表情スプライト） */
  avatarMode?: AvatarMode;
  fontSize?: StoryFontSize;
  lineHeight?: StoryLineHeight;
  readerTheme?: ReaderTheme;
}

function applySenseiName(text: string, senseiName?: string): string {
  if (!text) return "";
  const resolved = (senseiName || "先生").trim() || "先生";
  return text
    .replace(/\[USERNAME\]先生/g, resolved === "先生" ? "先生" : `${resolved}先生`)
    .replace(/\[USERNAME\]/g, resolved);
}

function formatTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

function highlightText(text: string, query?: string) {
  if (!query || !query.trim()) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
  return parts.map((part, i) =>
    part.toLowerCase() === query.toLowerCase() ? (
      <mark key={i} className="bg-yellow-300 text-gray-900 rounded px-0.5 font-semibold">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

/** 単発再生のBGMプレイヤー（添付画像1枚目のデザイン再現） */
function BGMPlayerBlock({
  block,
  assets,
}: {
  block: BGMBlock;
  assets?: AssetItem[];
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [loop, setLoop] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [catalogData, setCatalogData] = useState<BgmCatalogData | null>(bgmCatalogCache);

  useEffect(() => {
    if (catalogData) return;
    let cancelled = false;
    void loadBgmCatalog().then((d) => {
      if (!cancelled && d) setCatalogData(d);
    });
    return () => {
      cancelled = true;
    };
  }, [catalogData]);

  const matchedAsset = assets?.find(
    (a) => a.kind === "bgm" && a.title.toLowerCase() === block.title.toLowerCase()
  );
  const catalogEntry = resolveBgmCatalogEntry(catalogData, block.title);
  const resolvedSrc = toR2AssetUrl(
    block.src || matchedAsset?.src || catalogEntry?.src || ""
  );
  const resolvedTitle = catalogEntry?.title || block.title;
  const resolvedArtist = catalogEntry?.artist || "";
  const displayDuration = duration
    ? formatTime(duration)
    : block.duration || matchedAsset?.duration || "0:00";

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onLoadedMetadata = () => {
      if (audio.duration && isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
    };
    const onEnded = () => {
      if (!audio.loop) {
        setIsPlaying(false);
        setCurrentTime(0);
      }
    };
    const onPause = () => setIsPlaying(false);
    const onPlay = () => setIsPlaying(true);
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("play", onPlay);
    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("play", onPlay);
    };
  }, [resolvedSrc]);

  const handleTogglePlay = () => {
    if (!resolvedSrc) {
      setNotice("音声ファイル未設定（エディタのアセット管理から紐付けできます）");
      setTimeout(() => setNotice(null), 3000);
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        const nav = navigator as Navigator & { audioSession?: { type: string } };
        if (nav.audioSession) {
          nav.audioSession.type = "ambient";
        }
      } catch {
        // ignore audioSession errors on unsupported browsers
      }
      audio.play().catch(() => {
        setNotice("音声の再生に失敗しました。ファイルパスを確認してください。");
        setTimeout(() => setNotice(null), 3000);
      });
      setIsPlaying(true);
    }
  };

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!resolvedSrc || !audioRef.current || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audioRef.current.currentTime = ratio * duration;
    setCurrentTime(ratio * duration);
  };

  const progressPercent =
    duration && duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="my-2.5">
      {resolvedSrc && (
        <audio
          ref={audioRef}
          src={resolvedSrc}
          preload="metadata"
          muted={muted}
          loop={loop}
          onError={(e) => {
            const el = e.currentTarget;
            if (!el.dataset.r2Healed) {
              el.dataset.r2Healed = "1";
              const mirror = toR2MirrorApiUrl(resolvedSrc);
              if (el.src !== mirror) {
                el.src = mirror;
              }
            }
          }}
        />
      )}
      <div className="inline-flex flex-col w-full max-w-[400px] rounded-[5px] overflow-hidden border border-[#5a5a5a] bg-[#484848] text-white shadow-sm select-none">
        <div
          onClick={handleProgressClick}
          className={`h-[6px] w-full bg-white/95 border-b border-[#5a5a5a] relative ${
            resolvedSrc ? "cursor-pointer" : ""
          }`}
        >
          <div
            className="h-full bg-[#428bca] transition-all duration-150"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="flex items-center justify-between px-3.5 py-2.5 text-[13.5px]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="text-white hover:text-sky-300 transition-colors focus:outline-none flex-shrink-0"
              title={resolvedSrc ? "再生 / 一時停止" : "音声ファイル未設定"}
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
            </button>

            <span className="tabular-nums text-white/95 whitespace-nowrap font-normal text-xs sm:text-[13px]">
              {formatTime(currentTime)} / {displayDuration}
            </span>

            <span className="truncate text-white font-normal" title={`BGM: ${resolvedTitle}${resolvedArtist ? ` (${resolvedArtist})` : ""}`}>
              BGM: {resolvedTitle}
              {resolvedArtist && (
                <span className="text-white/65 text-xs ml-1">({resolvedArtist})</span>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2 ml-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => setLoop((l) => !l)}
              className={`transition-colors ${
                loop ? "text-sky-300" : "text-white/50 hover:text-white/80"
              }`}
              title={loop ? "ループ再生: ON" : "ループ再生: OFF"}
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="text-white/90 hover:text-white"
              title="ミュート切替"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
      {notice && (
        <div className="mt-1 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2.5 py-1 inline-block">
          {notice}
        </div>
      )}
    </div>
  );
}

/** 単発再生のSE（効果音）プレイヤー（添付画像1枚目のデザイン再現） */
function SEPlayerBlock({
  block,
  assets,
}: {
  block: SEBlock;
  assets?: AssetItem[];
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const matchedAsset = assets?.find(
    (a) => a.kind === "se" && a.title.toLowerCase() === block.title.toLowerCase()
  );
  const resolvedSrc = block.src || matchedAsset?.src || "";

  const handlePlay = () => {
    if (!resolvedSrc) {
      setNotice("効果音ファイル未設定（エディタから紐付け可能）");
      setTimeout(() => setNotice(null), 2500);
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      audio.currentTime = 0;
      setIsPlaying(false);
    } else {
      audio.currentTime = 0;
      audio.play().catch(() => {
        setNotice("効果音の再生に失敗しました");
        setTimeout(() => setNotice(null), 2500);
      });
      setIsPlaying(true);
    }
  };

  return (
    <div className="my-2">
      {resolvedSrc && (
        <audio
          ref={audioRef}
          src={resolvedSrc}
          preload="metadata"
          onEnded={() => setIsPlaying(false)}
        />
      )}
      <div className="inline-flex flex-col rounded-[5px] overflow-hidden border border-[#5a5a5a] bg-[#484848] text-white shadow-sm select-none">
        <div className="h-[5px] w-full bg-white/95 border-b border-[#5a5a5a]" />
        <button
          type="button"
          onClick={handlePlay}
          className="flex items-center gap-2.5 px-3.5 py-2 text-[13.5px] hover:bg-[#555555] transition-colors text-left"
        >
          {isPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current flex-shrink-0" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current flex-shrink-0" />
          )}
          <span>Sound effect: {block.title}</span>
        </button>
      </div>
      {notice && (
        <div className="mt-1 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2.5 py-1 inline-block ml-2">
          {notice}
        </div>
      )}
    </div>
  );
}

/** スチル・背景・ミニスチル(ポップアップ)画像表示ブロック（クリックで拡大モーダル付き） */
function StillImageBlock({
  block,
  assets,
}: {
  block: ImageBlock;
  assets?: AssetItem[];
}) {
  const [zoomed, setZoomed] = useState(false);
  const [fallbackStage, setFallbackStage] = useState(0);

  const matchedAsset = assets?.find(
    (a) => a.kind === "image" && (a.src === block.src || a.title === block.alt)
  );
  const rawOriginSrc = block.src || matchedAsset?.src || "";
  let r2OrOriginSrc = toR2AssetUrl(rawOriginSrc);
  let directOriginSrc = rawOriginSrc;

  if (
    r2OrOriginSrc.startsWith("https://schaledb.com/images/background/") ||
    r2OrOriginSrc.includes("/schaledb/images/background/")
  ) {
    const fileName = r2OrOriginSrc.split("/").pop() || "";
    if (fileName) {
      r2OrOriginSrc = getWikiFileUrl(fileName);
      directOriginSrc = `https://static.wikitide.net/bluearchivewiki/${r2OrOriginSrc.split("/wiki/")[1] || ""}`;
    }
  } else if (!r2OrOriginSrc && block.alt && /^BG_/i.test(block.alt)) {
    r2OrOriginSrc = getWikiFileUrl(`${block.alt}.jpg`);
  }

  let localFallbackSrc = "";
  if (r2OrOriginSrc) {
    const rawName = decodeURIComponent(r2OrOriginSrc.split("/").pop() || "");
    const baseName = rawName.replace(/\.(jpg|jpeg|png|webp)$/i, "");
    if (baseName) {
      localFallbackSrc = `/images/gallery/${encodeURIComponent(baseName)}.jpg`;
    }
  }

  useEffect(() => {
    setFallbackStage(0);
  }, [rawOriginSrc]);

  const candidates = Array.from(
    new Set(
      [
        r2OrOriginSrc,
        directOriginSrc.startsWith("https://") ? directOriginSrc : "",
        localFallbackSrc,
      ].filter(Boolean)
    )
  );

  if (candidates.length === 0) {
    return (
      <div id={`block-${block.id}`} className="my-3 p-6 border-2 border-dashed border-slate-300 rounded-lg bg-slate-50 text-slate-500 text-sm max-w-[600px]">
        🖼️ 画像未設定: {block.alt || "スチル画像"}
      </div>
    );
  }

  if (fallbackStage >= candidates.length) {
    return null;
  }

  const effectiveSrc = candidates[fallbackStage];
  const zoomSrc = candidates[fallbackStage] || candidates[0];

  if (block.isPopup) {
    return (
      <div id={`block-${block.id}`} className="my-4 flex flex-col items-center">
        <div className="relative group max-w-[360px] sm:max-w-[430px] w-full rounded-2xl border-2 border-sky-200/90 bg-gradient-to-b from-white via-sky-50/30 to-slate-50 p-2.5 shadow-[0_6px_20px_-6px_rgba(2,132,199,0.22)]">
          <div className="flex items-center justify-between px-1 pb-1.5 text-[11px] font-bold text-sky-700">
            <span className="inline-flex items-center gap-1">
              <Pin className="w-3.5 h-3.5 text-[#00aeef]" />
              ミニスチル / ポップアップ
            </span>
            <button
              type="button"
              onClick={() => setZoomed(true)}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-sky-700 cursor-pointer"
              title="拡大表示"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              拡大
            </button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={effectiveSrc}
            alt={block.alt || "Popup image"}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => {
              if (fallbackStage === 0 && directOriginSrc.startsWith("https://")) {
                void fetch(toR2MirrorApiUrl(directOriginSrc)).catch(() => {});
              }
              setFallbackStage((s) => s + 1);
            }}
            onClick={() => setZoomed(true)}
            className="max-h-[320px] w-auto max-w-full mx-auto object-contain rounded-lg cursor-zoom-in block"
          />
        </div>
        {block.caption && (
          <p className="text-xs text-slate-500 mt-1 text-center">{block.caption}</p>
        )}
        {zoomed && (
          <div
            onClick={() => setZoomed(false)}
            className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 cursor-zoom-out"
          >
            <div className="relative max-w-4xl max-h-[90vh]">
              <button
                type="button"
                onClick={() => setZoomed(false)}
                className="absolute -top-10 right-0 text-white hover:text-gray-300 flex items-center gap-1 text-sm"
              >
                <X className="w-5 h-5" /> 閉じる
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={zoomSrc}
                alt={block.alt || "Popup image"}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[85vh] rounded-lg shadow-2xl object-contain bg-white/5"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div id={`block-${block.id}`} className="my-3">
      <div className="relative inline-block group max-w-full sm:max-w-[615px] rounded-[6px] overflow-hidden shadow-sm border border-slate-200/80 bg-slate-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={effectiveSrc}
          alt={block.alt || "Story image"}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => {
            if (fallbackStage === 0 && directOriginSrc.startsWith("https://")) {
              void fetch(toR2MirrorApiUrl(directOriginSrc)).catch(() => {});
            }
            setFallbackStage((s) => s + 1);
          }}
          onClick={() => setZoomed(true)}
          className="w-full h-auto block cursor-zoom-in"
        />
        <button
          type="button"
          onClick={() => setZoomed(true)}
          className="absolute bottom-2 right-2 bg-black/60 text-white p-1.5 rounded opacity-0 group-hover:opacity-100 transition-opacity"
          title="拡大表示"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>
      {block.caption && (
        <p className="text-xs text-slate-500 mt-1">{block.caption}</p>
      )}

      {zoomed && (
        <div
          onClick={() => setZoomed(false)}
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <div className="relative max-w-5xl max-h-[90vh]">
            <button
              type="button"
              onClick={() => setZoomed(false)}
              className="absolute -top-10 right-0 text-white hover:text-gray-300 flex items-center gap-1 text-sm"
            >
              <X className="w-5 h-5" /> 閉じる
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomSrc}
              alt={block.alt || "Story image"}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[85vh] rounded-lg shadow-2xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}

/** SDモーション戦闘演出 / ムービーカットシーン演出ブロック */
function CutscenePlayerBlock({ block }: { block: CutsceneBlock }) {
  const [videoFailed, setVideoFailed] = useState(false);
  const [zoomKeyFrame, setZoomKeyFrame] = useState<string | null>(null);

  const isTimeline = block.cutsceneKind === "timeline" || block.subKind === "battle_sd";
  const badgeMeta = isTimeline
    ? { label: "SDモーション戦闘カットシーン", cls: "bg-rose-500 text-white", icon: Swords }
    : block.subKind === "mv"
    ? { label: "クライマックス挿入歌ムービー (MV)", cls: "bg-sky-500 text-white", icon: Music }
    : block.subKind === "ed"
    ? { label: "エンディングムービー (ED)", cls: "bg-indigo-500 text-white", icon: Film }
    : block.subKind === "sc"
    ? { label: "スペシャル戦闘ムービー", cls: "bg-amber-500 text-slate-950", icon: Swords }
    : { label: "オープニング / イベントPV演出", cls: "bg-cyan-500 text-slate-950", icon: Film };

  const BadgeIcon = badgeMeta.icon;
  const videoSrc = block.videoUrl ? toR2AssetUrl(block.videoUrl) : "";
  const dioramaScene = findDioramaSceneByCutsceneId(block.cutsceneId);

  return (
    <div
      id={`block-${block.id}`}
      className="my-5 rounded-2xl overflow-hidden border border-sky-400/35 bg-gradient-to-br from-[#0f172a] via-[#16243d] to-[#0c192c] text-white shadow-lg"
    >
      <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 bg-white/5">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black shrink-0 ${badgeMeta.cls}`}
          >
            <BadgeIcon className="w-3.5 h-3.5" />
            {badgeMeta.label}
          </span>
          <span className="text-xs sm:text-sm font-black text-sky-100 truncate">
            {block.title}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {dioramaScene && (
            <a
              href={`/sd-viewer?mode=diorama&scene=${dioramaScene.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/90 hover:bg-emerald-400 text-slate-950 text-[10.5px] font-black shadow transition"
              title="360° 立体名場面ジオラマを別ウィンドウで開く"
            >
              <Box className="w-3 h-3" />
              360°ジオラマで見る
            </a>
          )}
          <span className="text-[10px] font-mono text-sky-200/70 bg-white/10 px-2 py-0.5 rounded">
            {block.videoPath || block.cutsceneId}
          </span>
        </div>
      </div>

      {videoSrc && !videoFailed && (
        <div className="bg-black border-b border-white/10">
          <video
            src={videoSrc}
            controls
            playsInline
            preload="metadata"
            onError={() => setVideoFailed(true)}
            className="w-full max-h-[420px] mx-auto"
          />
        </div>
      )}

      <div className="p-4 space-y-3">
        {block.description && (
          <p className="text-xs text-slate-200/90 leading-relaxed">{block.description}</p>
        )}

        {block.participants && block.participants.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold text-sky-300/80">登場生徒：</span>
            {block.participants.map((p, idx) => (
              <div
                key={`${p.name}-${idx}`}
                className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full bg-white/10 border border-white/10 text-[11px] font-bold text-slate-100"
              >
                {p.charId ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={toR2AssetUrl(`https://schaledb.com/images/student/icon/${p.charId}.webp`)}
                    alt={p.name}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 rounded-full object-cover bg-slate-800"
                  />
                ) : null}
                <span>{p.name}</span>
              </div>
            ))}
          </div>
        )}

        {block.keyframes && block.keyframes.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {block.keyframes.map((kf, idx) => {
              const r2Url = toR2AssetUrl(kf);
              return (
                <button
                  key={`${kf}-${idx}`}
                  type="button"
                  onClick={() => setZoomKeyFrame(r2Url)}
                  className="group relative aspect-video rounded-lg overflow-hidden border border-white/15 bg-slate-900 cursor-zoom-in"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={r2Url}
                    alt={`シーンキーフレーム ${idx + 1}`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.src !== kf) img.src = kf;
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                </button>
              );
            })}
          </div>
        )}

        {block.seList && block.seList.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[10px] font-bold text-slate-400">連動SE：</span>
            {block.seList.map((se) => (
              <span
                key={se}
                className="px-2 py-0.5 rounded bg-slate-800/90 border border-slate-700 text-[10px] font-mono text-sky-300"
              >
                🔊 {se}
              </span>
            ))}
          </div>
        )}
      </div>

      {zoomKeyFrame && (
        <div
          onClick={() => setZoomKeyFrame(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <button
            type="button"
            onClick={() => setZoomKeyFrame(null)}
            className="absolute top-4 right-4 text-white hover:text-gray-300 flex items-center gap-1 text-sm"
          >
            <X className="w-5 h-5" /> 閉じる
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={zoomKeyFrame}
            alt="カットシーン キーフレーム"
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[85vh] rounded-lg shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}

/** 選択肢（Reply）ブロック */
function ChoiceBranchBlock({
  block,
  assets,
  characters,
  highlightBlockId,
  searchQuery,
  bookmarkedBlockIds,
  onToggleBookmarkBlock,
  senseiName,
  hideSe,
  hideBg,
  avatarMode,
  fontSize = "md",
  lineHeight = "normal",
  readerTheme = "light",
}: {
  block: ChoiceBlock;
  assets?: AssetItem[];
  characters?: CharacterPreset[];
  highlightBlockId?: string | null;
  searchQuery?: string;
  bookmarkedBlockIds?: string[];
  onToggleBookmarkBlock?: (blockId: string, previewText: string) => void;
  senseiName?: string;
  hideSe?: boolean;
  hideBg?: boolean;
  avatarMode?: AvatarMode;
  fontSize?: StoryFontSize;
  lineHeight?: StoryLineHeight;
  readerTheme?: ReaderTheme;
}) {
  const findInitialOptionIndex = () => {
    if (highlightBlockId) {
      const idx = block.options.findIndex((opt) =>
        opt.blocks.some((b) => b.id === highlightBlockId)
      );
      if (idx !== -1) return idx;
    }
    if (searchQuery && searchQuery.trim()) {
      const q = searchQuery.trim();
      const idx = block.options.findIndex((opt) =>
        opt.blocks.some(
          (b) =>
            b.type === "dialogue" &&
            (includesHiragana(b.text, q, false) || includesHiragana(b.speaker, q, true))
        )
      );
      if (idx !== -1) return idx;
    }
    return 0;
  };

  const [selectedIndex, setSelectedIndex] = useState<number>(findInitialOptionIndex);

  useEffect(() => {
    const idx = findInitialOptionIndex();
    setSelectedIndex(idx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightBlockId, searchQuery]);

  const activeOption = block.options[selectedIndex] || block.options[0];

  return (
    <div className="my-3.5">
      <div className="w-full max-w-[780px] rounded-[8px] bg-[#e5f0f6] border border-[#c8dce8] px-4 py-3 shadow-sm">
        <div className="border-b border-[#9ab0be] pb-1.5 mb-3">
          <div className="border-l-[2.5px] border-[#2980b9] pl-2 text-[14.5px] text-[#222] font-normal leading-none">
            {block.prompt || "Reply"}
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {block.options.map((opt, idx) => {
            const isSelected = idx === selectedIndex;
            return (
              <button
                key={opt.id || idx}
                type="button"
                onClick={() => setSelectedIndex(idx)}
                className={`w-full py-2 px-4 rounded-[6px] text-[14.5px] text-center transition-all duration-150 ${
                  isSelected
                    ? "bg-[#428bca] text-white border border-[#357ebd] shadow-sm font-medium"
                    : "bg-white text-[#222] border border-[#cccccc] hover:bg-slate-50 shadow-sm"
                }`}
              >
                {highlightText(applySenseiName(opt.label, senseiName), searchQuery)}
              </button>
            );
          })}
        </div>
      </div>

      {activeOption && activeOption.blocks && activeOption.blocks.length > 0 && (
        <div className="mt-3">
          <StoryBlocks
            blocks={activeOption.blocks}
            assets={assets}
            characters={characters}
            highlightBlockId={highlightBlockId}
            searchQuery={searchQuery}
            bookmarkedBlockIds={bookmarkedBlockIds}
            onToggleBookmarkBlock={onToggleBookmarkBlock}
            senseiName={senseiName}
            hideSe={hideSe}
            hideBg={hideBg}
            avatarMode={avatarMode}
            fontSize={fontSize}
            lineHeight={lineHeight}
            readerTheme={readerTheme}
          />
        </div>
      )}
    </div>
  );
}

/** セリフ吹き出し・地の文ブロック */
function DialogueBubbleBlock({
  block,
  characters,
  isHighlighted,
  isBookmarked,
  searchQuery,
  senseiName,
  avatarMode,
  fontSize = "md",
  lineHeight = "normal",
  readerTheme = "light",
  onToggleBookmark,
}: {
  block: DialogueBlock;
  characters?: CharacterPreset[];
  isHighlighted: boolean;
  isBookmarked: boolean;
  searchQuery?: string;
  senseiName?: string;
  avatarMode?: AvatarMode;
  fontSize?: StoryFontSize;
  lineHeight?: StoryLineHeight;
  readerTheme?: ReaderTheme;
  onToggleBookmark?: () => void;
}) {
  const formattedText = applySenseiName(block.text, senseiName);
  const bubbleSizeCls = FONT_SIZE_CLASS[fontSize];
  const narrationSizeCls = NARRATION_FONT_SIZE_CLASS[fontSize];
  const leadingCls = LINE_HEIGHT_CLASS[lineHeight];

  // 地の文（ナレーション）は名前を表示せず、中央揃えのダークバーで表示
  if (block.speaker === "地の文" || !block.speaker) {
    return (
      <div
        id={`block-${block.id}`}
        className={`my-2.5 group relative max-w-[780px] transition-colors ${
          isHighlighted ? "ring-2 ring-amber-400 rounded-[6px]" : ""
        }`}
      >
        <div
          className={`w-full rounded-[6px] font-bold text-center px-5 py-2.5 ${narrationSizeCls} ${leadingCls} shadow-2xs whitespace-pre-wrap break-words ${
            readerTheme === "sepia"
              ? "bg-[#4a3c2c] text-[#fbf6e9]"
              : "bg-[#22252a] text-white"
          }`}
        >
          {highlightText(formattedText, searchQuery)}
        </div>
        {onToggleBookmark && (
          <button
            type="button"
            onClick={onToggleBookmark}
            title={isBookmarked ? "しおりを解除" : "この行にしおりを挟む"}
            className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded transition-opacity ${
              isBookmarked
                ? "text-amber-400 opacity-100"
                : "text-slate-400 opacity-0 group-hover:opacity-100 hover:text-white"
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? "fill-current" : ""}`} />
          </button>
        )}
      </div>
    );
  }

  const isSensei = block.speaker === "先生";
  const resolvedSensei = (senseiName || "先生").trim() || "先生";
  const displaySpeaker = isSensei
    ? resolvedSensei
    : applySenseiName(block.speaker, senseiName);

  return (
    <div
      id={`block-${block.id}`}
      className={`my-3 group relative flex items-start gap-2.5 transition-colors rounded-lg ${
        isHighlighted ? "bg-amber-50/90 ring-2 ring-amber-400 p-2 -mx-2" : ""
      }`}
    >
      {!isSensei && (
        <DialogueAvatar block={block} characters={characters} avatarMode={avatarMode} />
      )}

      <div className="min-w-0">
        <div className="flex items-baseline gap-2 mb-1">
          <span
            className={`text-[19px] font-bold tracking-tight leading-snug ${
              readerTheme === "dark"
                ? "text-slate-100"
                : readerTheme === "sepia"
                  ? "text-[#3b2f21]"
                  : "text-[#111111]"
            }`}
          >
            {highlightText(displaySpeaker || "???", searchQuery)}
          </span>
          {(block.affiliation || (isSensei ? "シャーレ" : "")) && (
            <span
              className={`text-[15px] font-bold leading-snug ${
                readerTheme === "dark"
                  ? "text-sky-400"
                  : readerTheme === "sepia"
                    ? "text-[#7a4b1d]"
                    : "text-[#00188f]"
              }`}
            >
              {highlightText(block.affiliation || (isSensei ? "シャーレ" : ""), searchQuery)}
            </span>
          )}

          {onToggleBookmark && (
            <button
              type="button"
              onClick={onToggleBookmark}
              title={isBookmarked ? "しおりを解除" : "このセリフにしおりを挟む"}
              className={`ml-1 p-1 rounded transition-opacity ${
                isBookmarked
                  ? "text-amber-500 opacity-100"
                  : "text-slate-400 opacity-0 group-hover:opacity-100 hover:text-slate-600"
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? "fill-current" : ""}`} />
            </button>
          )}
        </div>

        <div
          className={`inline-block max-w-[780px] rounded-[7px] text-white px-3.5 py-2 ${bubbleSizeCls} ${leadingCls} shadow-sm whitespace-pre-wrap break-words ${
            isSensei
              ? readerTheme === "sepia"
                ? "bg-[#3d73a8]"
                : "bg-[#4a8ac6]"
              : readerTheme === "sepia"
                ? "bg-[#5a4a3a]"
                : "bg-[#4a5a6a]"
          }`}
        >
          {highlightText(formattedText, searchQuery)}
        </div>
      </div>
    </div>
  );
}

const LEGACY_AVATAR_MAP: Record<string, string> = {
  "/assets/avatars/shiroko.png": "https://schaledb.com/images/student/icon/10010.webp",
  "/assets/avatars/otogi.png": "https://schaledb.com/images/student/icon/16020.webp",
  "/assets/avatars/erika.png": "https://schaledb.com/images/student/icon/20058.webp",
  "/assets/avatars/kaede.png": "https://schaledb.com/images/student/icon/20015.webp",
  "/assets/avatars/kazusa.png": "https://schaledb.com/images/student/icon/10049.webp",
  "/assets/avatars/kazusa_band.png": "https://schaledb.com/images/student/icon/10091.webp",
};

/** セリフの話者アイコン（常に公式の丸アイコンで固定表示） */
function DialogueAvatar({
  block,
  characters,
}: {
  block: DialogueBlock;
  characters?: CharacterPreset[];
  avatarMode?: AvatarMode;
}) {
  const speaker = block.speaker || "";
  const baseSpeaker = speaker.replace(/[（(].*?[）)]/g, "").trim();

  // 1. characters 配列から該当生徒を検索（完全一致 ➔ 基本名一致）
  const matchedChar =
    characters?.find((c) => c.speaker === speaker) ||
    characters?.find(
      (c) =>
        c.speaker && c.speaker.replace(/[（(].*?[）)]/g, "").trim() === baseSpeaker
    );

  let fallbackAvatarUrl = matchedChar?.avatarUrl || "";
  if (fallbackAvatarUrl && LEGACY_AVATAR_MAP[fallbackAvatarUrl]) {
    fallbackAvatarUrl = LEGACY_AVATAR_MAP[fallbackAvatarUrl];
  }
  if (!fallbackAvatarUrl && matchedChar?.charId) {
    fallbackAvatarUrl = `https://schaledb.com/images/student/icon/${matchedChar.charId}.webp`;
  }
  fallbackAvatarUrl = toR2AssetUrl(fallbackAvatarUrl);

  // 2. 公式アイコン（SchaleDB）で固定表示
  if (fallbackAvatarUrl) {
    return (
      <div className="w-[58px] h-[58px] rounded-full overflow-hidden flex-shrink-0 bg-slate-100 shadow-2xs border border-slate-200/60">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={fallbackAvatarUrl}
          alt={speaker}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  // 3. 公式アイコンが無いNPC等の場合のみスプライトまたは頭文字にフォールバック
  const spriteSpineId = block.spineId || speaker;
  if (hasSpritePortraitConfig(block.spineId, speaker)) {
    return (
      <ExpressionPortrait
        spineId={spriteSpineId}
        expr={block.expr}
        fallbackAvatarUrl={fallbackAvatarUrl}
      />
    );
  }

  return (
    <div className="w-[58px] h-[58px] rounded-full bg-slate-200 flex-shrink-0 flex items-center justify-center text-slate-400 font-bold text-sm">
      {speaker.slice(0, 1) || "?"}
    </div>
  );
}

/** 立ち絵の表情差分を円形に切り抜いて表示（bluearchive.wiki と同じクロップ値を使用） */
function ExpressionPortrait({
  spineId,
  expr,
  fallbackAvatarUrl,
}: {
  spineId: string;
  expr?: string;
  fallbackAvatarUrl?: string;
}) {
  const props = getSpritePortraitProps(spineId, expr);
  const candidates = props
    ? Array.from(new Set([props.primaryUrl, props.fallbackUrl00, props.fallbackUrl01]))
    : [];
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [spineId, expr]);

  if (!props || idx >= candidates.length) {
    if (fallbackAvatarUrl) {
      return (
        <div className="w-[58px] h-[58px] rounded-full overflow-hidden flex-shrink-0 bg-slate-100 shadow-2xs border border-slate-200/60">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={fallbackAvatarUrl}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      );
    }
    return <div className="w-[58px] h-[58px] flex-shrink-0" />;
  }

  return (
    <div className="w-[58px] h-[58px] rounded-full overflow-hidden flex-shrink-0 bg-slate-100 shadow-2xs border border-slate-200/60">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={candidates[idx]}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setIdx((i) => i + 1)}
        style={{
          height: `${props.height}px`,
          maxWidth: "unset",
          width: "auto",
          marginLeft: `${props.ml}px`,
          marginTop: `${props.mt}px`,
        }}
      />
    </div>
  );
}

export function StoryBlocks({
  blocks,
  assets,
  characters,
  highlightBlockId,
  searchQuery,
  bookmarkedBlockIds = [],
  onToggleBookmarkBlock,
  senseiName = "先生",
  hideSe = true,
  hideBg = false,
  avatarMode = "official",
  fontSize = "md",
  lineHeight = "normal",
  readerTheme = "light",
}: StoryBlocksProps) {
  const enableContain = blocks.length > 120 && !highlightBlockId;

  return (
    <div className="space-y-1">
      {blocks.map((block, index) => {
        const isHighlighted = highlightBlockId === block.id;
        const isBookmarked = bookmarkedBlockIds.includes(block.id);

        switch (block.type) {
          case "dialogue": {
            const node = (
              <DialogueBubbleBlock
                key={block.id}
                block={block}
                characters={characters}
                isHighlighted={isHighlighted}
                isBookmarked={isBookmarked}
                searchQuery={searchQuery}
                senseiName={senseiName}
                avatarMode={avatarMode}
                fontSize={fontSize}
                lineHeight={lineHeight}
                readerTheme={readerTheme}
                onToggleBookmark={
                  onToggleBookmarkBlock
                    ? () =>
                        onToggleBookmarkBlock(
                          block.id,
                          `${block.speaker}: ${block.text.slice(0, 40)}`
                        )
                    : undefined
                }
              />
            );
            return enableContain ? (
              <div key={block.id} className="ba-story-block-contain">
                {node}
              </div>
            ) : (
              node
            );
          }
          case "bgm":
            return <BGMPlayerBlock key={block.id} block={block} assets={assets} />;
          case "se":
            if (hideSe) return null;
            return <SEPlayerBlock key={block.id} block={block} assets={assets} />;
          case "image": {
            if (hideBg && block.isBackground && !block.isPopup) return null;
            const node = <StillImageBlock key={block.id} block={block} assets={assets} />;
            return enableContain ? (
              <div key={block.id} className="ba-story-block-contain">
                {node}
              </div>
            ) : (
              node
            );
          }
          case "cutscene":
            return <CutscenePlayerBlock key={block.id} block={block} />;
          case "choice":
            return (
              <ChoiceBranchBlock
                key={block.id}
                block={block}
                assets={assets}
                characters={characters}
                highlightBlockId={highlightBlockId}
                searchQuery={searchQuery}
                bookmarkedBlockIds={bookmarkedBlockIds}
                onToggleBookmarkBlock={onToggleBookmarkBlock}
                senseiName={senseiName}
                hideSe={hideSe}
                hideBg={hideBg}
                avatarMode={avatarMode}
                fontSize={fontSize}
                lineHeight={lineHeight}
                readerTheme={readerTheme}
              />
            );
          case "momotalk":
            return (
              <MomoTalkEmbeddedBlock
                key={block.id}
                block={block}
                characters={characters}
                searchQuery={searchQuery}
                senseiName={senseiName}
                onBondButtonClick={() => {
                  const nextBlock = blocks[index + 1];
                  if (nextBlock) {
                    const el = document.getElementById(`block-${nextBlock.id}`);
                    if (el) {
                      el.scrollIntoView({ behavior: "smooth", block: "start" });
                      return;
                    }
                  }
                  window.scrollBy({ top: 360, behavior: "smooth" });
                }}
              />
            );
          case "divider":
            return (
              <div
                id={`block-${block.id}`}
                key={block.id}
                className="my-6 flex items-center gap-3 text-slate-400"
              >
                <div className="flex-1 border-t border-slate-200" />
                {block.label && <span className="text-xs font-medium">{block.label}</span>}
                <div className="flex-1 border-t border-slate-200" />
              </div>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}

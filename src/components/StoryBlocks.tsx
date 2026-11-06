"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  StoryBlock,
  DialogueBlock,
  BGMBlock,
  SEBlock,
  ImageBlock,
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
import bgmCatalogRaw from "@/lib/bgmCatalog.json";
import { Bookmark, Volume2, VolumeX, Play, Pause, Maximize2, X, Repeat } from "lucide-react";

interface BgmCatalogEntry {
  trackNo?: number | null;
  title: string;
  artist?: string;
  file?: string;
  src: string;
}

const bgmCatalog = bgmCatalogRaw as {
  tracks: BgmCatalogEntry[];
  byBgmId: Record<string, BgmCatalogEntry>;
};

function resolveBgmCatalogEntry(titleOrId: string): BgmCatalogEntry | null {
  if (!titleOrId) return null;
  const trimmed = titleOrId.trim();
  if (bgmCatalog.byBgmId[trimmed]) return bgmCatalog.byBgmId[trimmed];
  const m = trimmed.match(/^(?:Theme_|BGM_?|BGM #)(\d+)$/i);
  if (m) {
    const numStr = String(parseInt(m[1], 10));
    if (bgmCatalog.byBgmId[numStr]) return bgmCatalog.byBgmId[numStr];
    const byTrack = bgmCatalog.tracks.find((t) => t.trackNo === parseInt(m[1], 10));
    if (byTrack) return byTrack;
  }
  const lower = trimmed.toLowerCase();
  const byTitle = bgmCatalog.tracks.find((t) => t.title.toLowerCase() === lower);
  if (byTitle) return byTitle;
  const byIdTitle = Object.values(bgmCatalog.byBgmId).find(
    (t) => t.title.toLowerCase() === lower
  );
  return byIdTitle || null;
}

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
}

export type AvatarMode = "official" | "sprite";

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

  const matchedAsset = assets?.find(
    (a) => a.kind === "bgm" && a.title.toLowerCase() === block.title.toLowerCase()
  );
  const catalogEntry = resolveBgmCatalogEntry(block.title);
  const resolvedSrc = block.src || matchedAsset?.src || catalogEntry?.src || "";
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
      // 他の再生中BGMを停止してから再生
      document.querySelectorAll("audio").forEach((el) => {
        if (el !== audio && !el.paused) {
          el.pause();
        }
      });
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

/** スチル・背景画像表示ブロック（クリックで拡大モーダル付き） */
function StillImageBlock({
  block,
  assets,
}: {
  block: ImageBlock;
  assets?: AssetItem[];
}) {
  const [zoomed, setZoomed] = useState(false);
  const [imgError, setImgError] = useState(false);

  const matchedAsset = assets?.find(
    (a) => a.kind === "image" && (a.src === block.src || a.title === block.alt)
  );
  let resolvedSrc = block.src || matchedAsset?.src || "";
  if (resolvedSrc.startsWith("https://schaledb.com/images/background/")) {
    const fileName = resolvedSrc.split("/").pop() || "";
    if (fileName) {
      resolvedSrc = getWikiFileUrl(fileName);
    }
  } else if (!resolvedSrc && block.alt && /^BG_/i.test(block.alt)) {
    resolvedSrc = getWikiFileUrl(`${block.alt}.jpg`);
  }

  useEffect(() => {
    setImgError(false);
  }, [resolvedSrc]);

  if (!resolvedSrc) {
    return (
      <div className="my-3 p-6 border-2 border-dashed border-slate-300 rounded-lg bg-slate-50 text-slate-500 text-sm max-w-[600px]">
        🖼️ 画像未設定: {block.alt || "スチル画像"}
      </div>
    );
  }

  if (imgError) {
    return null;
  }

  return (
    <div className="my-3">
      <div className="relative inline-block group max-w-full sm:max-w-[615px] rounded-[6px] overflow-hidden shadow-sm border border-slate-200/80 bg-slate-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolvedSrc}
          alt={block.alt || "Story image"}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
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
              src={resolvedSrc}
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
}) {
  const findInitialOptionIndex = () => {
    if (highlightBlockId) {
      const idx = block.options.findIndex((opt) =>
        opt.blocks.some((b) => b.id === highlightBlockId)
      );
      if (idx !== -1) return idx;
    }
    if (searchQuery && searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const idx = block.options.findIndex((opt) =>
        opt.blocks.some(
          (b) =>
            b.type === "dialogue" &&
            (b.text.toLowerCase().includes(q) || b.speaker.toLowerCase().includes(q))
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
  onToggleBookmark,
}: {
  block: DialogueBlock;
  characters?: CharacterPreset[];
  isHighlighted: boolean;
  isBookmarked: boolean;
  searchQuery?: string;
  senseiName?: string;
  avatarMode?: AvatarMode;
  onToggleBookmark?: () => void;
}) {
  const formattedText = applySenseiName(block.text, senseiName);

  // 地の文（ナレーション）は名前を表示せず、中央揃えのダークバーで表示
  if (block.speaker === "地の文" || !block.speaker) {
    return (
      <div
        id={`block-${block.id}`}
        className={`my-2.5 group relative max-w-[780px] transition-colors ${
          isHighlighted ? "ring-2 ring-amber-400 rounded-[6px]" : ""
        }`}
      >
        <div className="w-full rounded-[6px] bg-[#22252a] text-white font-bold text-center px-5 py-2.5 text-[14.5px] leading-relaxed shadow-2xs whitespace-pre-wrap break-words">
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
          <span className="text-[19px] font-bold text-[#111111] tracking-tight leading-snug">
            {highlightText(displaySpeaker || "???", searchQuery)}
          </span>
          {(block.affiliation || (isSensei ? "シャーレ" : "")) && (
            <span className="text-[15px] font-bold text-[#00188f] leading-snug">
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
          className={`inline-block max-w-[780px] rounded-[7px] text-white px-3.5 py-2 text-[15.5px] leading-[1.55] shadow-sm whitespace-pre-wrap break-words ${
            isSensei ? "bg-[#4a8ac6]" : "bg-[#4a5a6a]"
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
}: StoryBlocksProps) {
  return (
    <div className="space-y-1">
      {blocks.map((block, index) => {
        const isHighlighted = highlightBlockId === block.id;
        const isBookmarked = bookmarkedBlockIds.includes(block.id);

        switch (block.type) {
          case "dialogue":
            return (
              <DialogueBubbleBlock
                key={block.id}
                block={block}
                characters={characters}
                isHighlighted={isHighlighted}
                isBookmarked={isBookmarked}
                searchQuery={searchQuery}
                senseiName={senseiName}
                avatarMode={avatarMode}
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
          case "bgm":
            return <BGMPlayerBlock key={block.id} block={block} assets={assets} />;
          case "se":
            if (hideSe) return null;
            return <SEPlayerBlock key={block.id} block={block} assets={assets} />;
          case "image":
            if (hideBg && block.isBackground) return null;
            return <StillImageBlock key={block.id} block={block} assets={assets} />;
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

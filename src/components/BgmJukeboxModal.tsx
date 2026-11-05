"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import bgmCatalogRaw from "@/lib/bgmCatalog.json";
import { parseSearchQuery, matchesParsedQuery } from "@/lib/searchQueryParser";
import {
  Music,
  Search,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Repeat,
  SkipForward,
  SkipBack,
  X,
} from "lucide-react";

interface BgmTrack {
  trackNo: number | null;
  title: string;
  artist: string;
  file: string;
  src: string;
}

const bgmCatalog = bgmCatalogRaw as {
  tracks: BgmTrack[];
};

function formatTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export function BgmJukeboxModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [query, setQuery] = useState("");
  const [artistFilter, setArtistFilter] = useState<string>("ALL");
  const [currentTrack, setCurrentTrack] = useState<BgmTrack | null>(
    bgmCatalog.tracks[0] || null
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [loop, setLoop] = useState(false);

  const sortedTracks = useMemo(() => {
    return [...bgmCatalog.tracks].sort((a, b) => {
      const aPos = typeof a.trackNo === "number" && a.trackNo > 0;
      const bPos = typeof b.trackNo === "number" && b.trackNo > 0;
      if (aPos && !bPos) return -1;
      if (!aPos && bPos) return 1;
      if (aPos && bPos) return (a.trackNo as number) - (b.trackNo as number);
      const aNum = typeof a.trackNo === "number" ? Math.abs(a.trackNo) : 9999;
      const bNum = typeof b.trackNo === "number" ? Math.abs(b.trackNo) : 9999;
      if (aNum !== bNum) return aNum - bNum;
      return String(a.title).localeCompare(String(b.title), "ja");
    });
  }, []);

  const filteredTracks = useMemo(() => {
    const parsed = parseSearchQuery(query);
    return sortedTracks.filter((t) => {
      if (artistFilter !== "ALL") {
        if (artistFilter === "OTHER") {
          if (["mitsukiyo", "karut", "nor"].includes(t.artist.toLowerCase())) {
            return false;
          }
        } else if (t.artist.toLowerCase() !== artistFilter.toLowerCase()) {
          return false;
        }
      }
      if (parsed.length === 0) return true;
      return matchesParsedQuery(parsed, {
        text: `${t.title} ${t.artist} ${
          t.trackNo !== null ? `#${t.trackNo} ${t.trackNo}` : ""
        }`,
        fields: {
          title: t.title,
          artist: t.artist,
          composer: t.artist,
          作曲: t.artist,
          no: t.trackNo ?? undefined,
          track: t.trackNo ?? undefined,
        },
      });
    });
  }, [query, artistFilter, sortedTracks]);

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
      if (loop) {
        audio.currentTime = 0;
        audio.play().catch(() => {});
        return;
      }
      const idx = filteredTracks.findIndex((t) => t.src === currentTrack?.src);
      if (idx >= 0 && idx + 1 < filteredTracks.length) {
        const next = filteredTracks[idx + 1];
        setCurrentTrack(next);
      } else {
        setIsPlaying(false);
      }
    };
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("ended", onEnded);
    };
  }, [currentTrack, filteredTracks, loop]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (isPlaying) {
      document.querySelectorAll("audio").forEach((el) => {
        if (el !== audio && !el.paused) el.pause();
      });
      audio.play().catch(() => setIsPlaying(false));
    }
  }, [currentTrack, isPlaying]);

  if (!open) return null;

  const handleSelectTrack = (track: BgmTrack) => {
    if (currentTrack?.src === track.src) {
      if (isPlaying) {
        audioRef.current?.pause();
        setIsPlaying(false);
      } else {
        audioRef.current?.play().catch(() => {});
        setIsPlaying(true);
      }
    } else {
      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration(0);
      setIsPlaying(true);
    }
  };

  const handleStep = (delta: number) => {
    if (!filteredTracks.length) return;
    const idx = filteredTracks.findIndex((t) => t.src === currentTrack?.src);
    const nextIdx =
      idx < 0
        ? 0
        : (idx + delta + filteredTracks.length) % filteredTracks.length;
    setCurrentTrack(filteredTracks[nextIdx]);
    setIsPlaying(true);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
      {currentTrack && (
        <audio
          ref={audioRef}
          src={currentTrack.src}
          preload="metadata"
          muted={muted}
          loop={loop}
        />
      )}
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-[#1e3a5f] to-[#428bca] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Music className="w-5 h-5" />
            <div>
              <h2 className="font-bold text-sm sm:text-base leading-tight">
                シャーレ BGMジュークボックス
              </h2>
              <p className="text-[11px] text-sky-100">
                全 {bgmCatalog.tracks.length} 曲収録（ストーリー中と同じ音源を連続再生できます）
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Artist Filter */}
        <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row gap-2.5">
          <div className="flex items-center bg-white border border-slate-200 rounded-xl px-3 py-1.5 flex-1">
            <Search className="w-4 h-4 text-slate-400 mr-2 flex-shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="曲名・作曲者・Track番号で検索..."
              className="text-xs sm:text-sm w-full outline-none text-slate-800"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 overflow-x-auto">
            {["ALL", "Mitsukiyo", "KARUT", "Nor", "OTHER"].map((artist) => (
              <button
                key={artist}
                type="button"
                onClick={() => setArtistFilter(artist)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                  artistFilter === artist
                    ? "bg-[#428bca] text-white shadow-2xs"
                    : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                }`}
              >
                {artist === "ALL" ? "すべて" : artist === "OTHER" ? "その他" : artist}
              </button>
            ))}
          </div>
        </div>

        {/* Track List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {filteredTracks.map((track, idx) => {
            const active = currentTrack?.src === track.src;
            return (
              <button
                key={`${track.file}-${idx}`}
                type="button"
                onClick={() => handleSelectTrack(track)}
                className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 transition-colors ${
                  active
                    ? "bg-sky-50/90 text-[#1e3a5f]"
                    : "hover:bg-slate-50 text-slate-700"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                      active
                        ? "bg-[#428bca] text-white"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {active && isPlaying ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold truncate">
                      {track.trackNo !== null && (
                        <span className="text-slate-400 font-mono mr-1.5 text-xs">
                          #{String(track.trackNo).padStart(2, "0")}
                        </span>
                      )}
                      {track.title}
                    </div>
                  </div>
                </div>
                {track.artist && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 flex-shrink-0">
                    {track.artist}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom Player Bar */}
        {currentTrack && (
          <div className="p-3.5 bg-[#2c3e50] text-white border-t border-slate-700">
            <div
              onClick={(e) => {
                if (!audioRef.current || !duration) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(
                  0,
                  Math.min(1, (e.clientX - rect.left) / rect.width)
                );
                audioRef.current.currentTime = ratio * duration;
                setCurrentTime(ratio * duration);
              }}
              className="h-2 w-full bg-slate-600 rounded-full overflow-hidden cursor-pointer mb-2.5"
            >
              <div
                className="h-full bg-sky-400 transition-all duration-150"
                style={{
                  width: `${
                    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0
                  }%`,
                }}
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold truncate">
                  {currentTrack.title}
                </div>
                <div className="text-[11px] text-slate-300 truncate">
                  {currentTrack.artist || "Blue Archive OST"} ・{" "}
                  {formatTime(currentTime)} / {formatTime(duration)}
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => handleStep(-1)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-white"
                  title="前の曲"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!audioRef.current) return;
                    if (isPlaying) {
                      audioRef.current.pause();
                      setIsPlaying(false);
                    } else {
                      audioRef.current.play().catch(() => {});
                      setIsPlaying(true);
                    }
                  }}
                  className="w-9 h-9 rounded-full bg-sky-500 hover:bg-sky-400 text-white flex items-center justify-center shadow"
                  title="再生 / 一時停止"
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleStep(1)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-white"
                  title="次の曲"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLoop((l) => !l)}
                  className={`p-1.5 rounded-lg transition-colors ${
                    loop ? "bg-sky-500/30 text-sky-300" : "text-white/60 hover:text-white"
                  }`}
                  title={loop ? "1曲ループ: ON" : "連続再生モード"}
                >
                  <Repeat className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  className="p-1.5 rounded-lg text-white/80 hover:text-white"
                  title="ミュート"
                >
                  {muted ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

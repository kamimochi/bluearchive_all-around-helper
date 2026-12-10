"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type BgmJukeboxRuntimeApi,
  type BgmJukeboxRuntimeState,
  type BgmTrack,
  GlobalBgmJukeboxProvider,
  BgmJukeboxModal,
  useGlobalBgmJukebox,
} from "./GlobalBgmJukeboxProvider";
import { parseSearchQuery, matchesParsedQuery } from "@/lib/searchQueryParser";
import { isR2AssetUrl, toR2AssetUrl, toR2MirrorApiUrl } from "@/lib/r2Assets";
import {
  Loader2,
  Maximize2,
  Music,
  Pause,
  Play,
  Repeat,
  Search,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

export type { BgmTrack };
export { GlobalBgmJukeboxProvider, BgmJukeboxModal, useGlobalBgmJukebox };

let cachedBgmTracks: BgmTrack[] | null = null;
let bgmCatalogPromise: Promise<BgmTrack[]> | null = null;

function loadBgmCatalogTracks(): Promise<BgmTrack[]> {
  if (cachedBgmTracks) return Promise.resolve(cachedBgmTracks);
  if (!bgmCatalogPromise) {
    bgmCatalogPromise = import("@/lib/bgmCatalog.json")
      .then((mod) => {
        const data = (mod.default ?? mod) as { tracks?: BgmTrack[] };
        cachedBgmTracks = data.tracks || [];
        return cachedBgmTracks;
      })
      .catch(() => {
        bgmCatalogPromise = null;
        return [];
      });
  }
  return bgmCatalogPromise;
}

const MAX_BUFFER_CACHE = 4;

function formatTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

function setAmbientAudioSession(): void {
  try {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession && nav.audioSession.type !== "ambient") {
      nav.audioSession.type = "ambient";
    }
  } catch {
    // ignore unsupported audioSession
  }
}

export function BgmJukeboxRuntime({
  onRegisterApi,
  onStateChange,
}: {
  onRegisterApi: (api: BgmJukeboxRuntimeApi | null) => void;
  onStateChange: (st: BgmJukeboxRuntimeState) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [miniPlayerVisible, setMiniPlayerVisible] = useState(false);
  const [query, setQuery] = useState("");
  const [artistFilter, setArtistFilter] = useState<string>("ALL");
  const [catalogTracks, setCatalogTracks] = useState<BgmTrack[]>(
    () => cachedBgmTracks || []
  );
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  const ensureCatalogLoaded = useCallback(() => {
    if (cachedBgmTracks) {
      if (catalogTracks.length === 0) setCatalogTracks(cachedBgmTracks);
      return Promise.resolve(cachedBgmTracks);
    }
    setLoadingCatalog(true);
    return loadBgmCatalogTracks().then((tracks) => {
      setCatalogTracks(tracks);
      setLoadingCatalog(false);
      return tracks;
    });
  }, [catalogTracks.length]);

  const sortedTracks = useMemo(() => {
    return [...catalogTracks].sort((a, b) => {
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
  }, [catalogTracks]);

  const [currentTrack, setCurrentTrack] = useState<BgmTrack | null>(
    () => sortedTracks[0] || null
  );

  useEffect(() => {
    if (!currentTrack && sortedTracks.length > 0) {
      setCurrentTrack(sortedTracks[0]);
    }
  }, [currentTrack, sortedTracks]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingTrack, setIsLoadingTrack] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.75);
  const [loop, setLoop] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pageOnCloseRef = useRef<(() => void) | undefined>(undefined);

  // Web Audio API refs (mixes freely with Story BGM and does not hijack OS media session)
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const bufferCacheRef = useRef<Map<string, AudioBuffer>>(new Map());
  const currentBufferRef = useRef<AudioBuffer | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);

  // Fallback HTMLAudioElement ref for browsers/environments where decodeAudioData cannot decode Ogg
  const fallbackAudioRef = useRef<HTMLAudioElement | null>(null);
  const engineModeRef = useRef<"webaudio" | "fallback">("webaudio");

  // Mutable sync refs for accurate seeking / progression / stale-async guards
  const playRequestIdRef = useRef(0);
  const manualStopRef = useRef(false);
  const startedAtCtxTimeRef = useRef(0);
  const offsetRef = useRef(0);
  const durationRef = useRef(0);
  const loopRef = useRef(loop);
  const isPlayingRef = useRef(isPlaying);
  const mutedRef = useRef(muted);
  const volumeRef = useRef(volume);
  const currentTrackRef = useRef(currentTrack);

  loopRef.current = loop;
  isPlayingRef.current = isPlaying;
  mutedRef.current = muted;
  volumeRef.current = volume;
  currentTrackRef.current = currentTrack;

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

  const filteredTracksRef = useRef(filteredTracks);
  filteredTracksRef.current = filteredTracks;

  const ensureAudioGraph = useCallback(async () => {
    setAmbientAudioSession();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      throw new Error("AudioContext unsupported");
    }
    if (!audioCtxRef.current) {
      const ctx = new AudioCtx();
      const gain = ctx.createGain();
      gain.gain.value = mutedRef.current ? 0 : volumeRef.current;
      gain.connect(ctx.destination);
      audioCtxRef.current = ctx;
      gainNodeRef.current = gain;
    }
    if (audioCtxRef.current.state === "suspended") {
      await audioCtxRef.current.resume();
    }
    return {
      ctx: audioCtxRef.current,
      gain: gainNodeRef.current!,
    };
  }, []);

  const stopWebAudioSource = useCallback(() => {
    manualStopRef.current = true;
    const src = sourceNodeRef.current;
    sourceNodeRef.current = null;
    if (src) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // ignore already stopped source
      }
    }
  }, []);

  const stopFallbackAudio = useCallback(() => {
    const el = fallbackAudioRef.current;
    if (el) {
      try {
        el.pause();
      } catch {
        // ignore
      }
    }
  }, []);

  const startBufferAtRef = useRef<
    ((buf: AudioBuffer, offsetSec: number, reqId: number) => Promise<void>) | null
  >(null);

  const handleAutoAdvanceRef = useRef<(() => void) | null>(null);

  const startBufferAt = useCallback(
    async (buf: AudioBuffer, offsetSec: number, reqId: number) => {
      const { ctx, gain } = await ensureAudioGraph();
      if (playRequestIdRef.current !== reqId) return;

      stopWebAudioSource();
      stopFallbackAudio();
      engineModeRef.current = "webaudio";

      const safeOffset = Math.max(
        0,
        Math.min(Math.max(0, buf.duration - 0.05), offsetSec)
      );
      const source = ctx.createBufferSource();
      source.buffer = buf;
      source.loop = loopRef.current;
      source.connect(gain);

      source.onended = () => {
        if (sourceNodeRef.current !== source || manualStopRef.current) return;
        sourceNodeRef.current = null;
        if (!loopRef.current) {
          handleAutoAdvanceRef.current?.();
        }
      };

      manualStopRef.current = false;
      sourceNodeRef.current = source;
      currentBufferRef.current = buf;
      durationRef.current = buf.duration;
      offsetRef.current = safeOffset;
      startedAtCtxTimeRef.current = ctx.currentTime - safeOffset;

      setDuration(buf.duration);
      setCurrentTime(safeOffset);
      setErrorMsg(null);
      setIsLoadingTrack(false);
      setIsPlaying(true);
      setMiniPlayerVisible(true);

      source.start(0, safeOffset);
    },
    [ensureAudioGraph, stopFallbackAudio, stopWebAudioSource]
  );

  startBufferAtRef.current = startBufferAt;

  const loadAndPlayTrack = useCallback(
    async (track: BgmTrack, startOffset = 0) => {
      setAmbientAudioSession();
      const reqId = ++playRequestIdRef.current;

      fetchAbortRef.current?.abort();
      fetchAbortRef.current = null;

      stopWebAudioSource();
      stopFallbackAudio();

      currentTrackRef.current = track;
      setCurrentTrack(track);
      setErrorMsg(null);
      setCurrentTime(startOffset);
      offsetRef.current = startOffset;
      setMiniPlayerVisible(true);

      const cached = bufferCacheRef.current.get(track.src);
      if (cached) {
        // Refresh LRU position
        bufferCacheRef.current.delete(track.src);
        bufferCacheRef.current.set(track.src, cached);
        await startBufferAt(cached, startOffset, reqId);
        return;
      }

      setIsLoadingTrack(true);
      currentBufferRef.current = null;
      durationRef.current = 0;
      setDuration(0);

      const controller = new AbortController();
      fetchAbortRef.current = controller;

      try {
        const { ctx } = await ensureAudioGraph();
        if (playRequestIdRef.current !== reqId) return;

        const r2Url = toR2AssetUrl(track.src);
        let res = await fetch(r2Url, {
          mode: "cors",
          signal: controller.signal,
        });
        if (!res.ok && isR2AssetUrl(r2Url)) {
          res = await fetch(toR2MirrorApiUrl(r2Url), {
            signal: controller.signal,
          });
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const arrayBuf = await res.arrayBuffer();
        if (playRequestIdRef.current !== reqId) return;

        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        if (playRequestIdRef.current !== reqId) return;

        if (bufferCacheRef.current.size >= MAX_BUFFER_CACHE) {
          const oldestKey = bufferCacheRef.current.keys().next().value;
          if (oldestKey) bufferCacheRef.current.delete(oldestKey);
        }
        bufferCacheRef.current.set(track.src, decoded);

        await startBufferAt(decoded, startOffset, reqId);
      } catch (err) {
        if (
          controller.signal.aborted ||
          playRequestIdRef.current !== reqId
        ) {
          return;
        }
        // Fallback to native <audio> without pausing other audio elements
        const audioEl = fallbackAudioRef.current;
        if (audioEl) {
          try {
            engineModeRef.current = "fallback";
            setAmbientAudioSession();
            const r2Url = toR2AssetUrl(track.src);
            const fallbackUrl = isR2AssetUrl(r2Url)
              ? toR2MirrorApiUrl(r2Url)
              : r2Url;
            audioEl.src = fallbackUrl;
            audioEl.currentTime = startOffset;
            audioEl.loop = loopRef.current;
            audioEl.muted = mutedRef.current;
            audioEl.volume = volumeRef.current;
            await audioEl.play();
            if (playRequestIdRef.current !== reqId) {
              audioEl.pause();
              return;
            }
            setIsLoadingTrack(false);
            setIsPlaying(true);
            setErrorMsg(null);
            return;
          } catch {
            // both failed
          }
        }
        setIsLoadingTrack(false);
        setIsPlaying(false);
        setErrorMsg(
          err instanceof Error && err.message
            ? `再生できませんでした (${err.message})`
            : "再生できませんでした"
        );
      }
    },
    [ensureAudioGraph, startBufferAt, stopFallbackAudio, stopWebAudioSource]
  );

  const pausePlayback = useCallback(() => {
    playRequestIdRef.current++;
    fetchAbortRef.current?.abort();
    setIsLoadingTrack(false);

    if (engineModeRef.current === "webaudio" && audioCtxRef.current) {
      if (isPlayingRef.current && durationRef.current > 0) {
        let elapsed =
          audioCtxRef.current.currentTime - startedAtCtxTimeRef.current;
        if (loopRef.current) {
          elapsed = elapsed % durationRef.current;
        }
        offsetRef.current = Math.max(
          0,
          Math.min(durationRef.current, elapsed)
        );
        setCurrentTime(offsetRef.current);
      }
      stopWebAudioSource();
    } else {
      stopFallbackAudio();
    }
    setIsPlaying(false);
  }, [stopFallbackAudio, stopWebAudioSource]);

  const resumePlayback = useCallback(() => {
    const track = currentTrackRef.current;
    if (!track) return;
    setAmbientAudioSession();

    if (engineModeRef.current === "fallback" && fallbackAudioRef.current?.src) {
      fallbackAudioRef.current
        .play()
        .then(() => {
          setIsPlaying(true);
          setMiniPlayerVisible(true);
        })
        .catch(() => setIsPlaying(false));
      return;
    }

    const buf =
      currentBufferRef.current || bufferCacheRef.current.get(track.src);
    if (buf) {
      const reqId = ++playRequestIdRef.current;
      const resumeOffset =
        offsetRef.current >= buf.duration - 0.1 ? 0 : offsetRef.current;
      void startBufferAt(buf, resumeOffset, reqId);
    } else {
      void loadAndPlayTrack(track, offsetRef.current);
    }
  }, [loadAndPlayTrack, startBufferAt]);

  const handleStep = useCallback(
    (delta: number) => {
      const list = filteredTracksRef.current.length
        ? filteredTracksRef.current
        : sortedTracks;
      if (!list.length) return;
      const idx = list.findIndex((t) => t.src === currentTrackRef.current?.src);
      const nextIdx =
        idx < 0 ? 0 : (idx + delta + list.length) % list.length;
      void loadAndPlayTrack(list[nextIdx], 0);
    },
    [loadAndPlayTrack, sortedTracks]
  );

  handleAutoAdvanceRef.current = () => {
    const list = filteredTracksRef.current.length
      ? filteredTracksRef.current
      : sortedTracks;
    const idx = list.findIndex((t) => t.src === currentTrackRef.current?.src);
    if (idx >= 0 && idx + 1 < list.length) {
      void loadAndPlayTrack(list[idx + 1], 0);
    } else {
      offsetRef.current = 0;
      setCurrentTime(0);
      setIsPlaying(false);
    }
  };

  // Sync volume & mute dynamically without interrupting playback
  useEffect(() => {
    const targetGain = muted ? 0 : volume;
    if (gainNodeRef.current && audioCtxRef.current) {
      try {
        gainNodeRef.current.gain.setTargetAtTime(
          targetGain,
          audioCtxRef.current.currentTime,
          0.015
        );
      } catch {
        gainNodeRef.current.gain.value = targetGain;
      }
    }
    if (fallbackAudioRef.current) {
      fallbackAudioRef.current.muted = muted;
      fallbackAudioRef.current.volume = volume;
    }
  }, [muted, volume]);

  // Sync loop property dynamically
  useEffect(() => {
    if (sourceNodeRef.current) {
      sourceNodeRef.current.loop = loop;
    }
    if (fallbackAudioRef.current) {
      fallbackAudioRef.current.loop = loop;
    }
  }, [loop]);

  // Web Audio playback progress timer
  useEffect(() => {
    if (!isPlaying || engineModeRef.current !== "webaudio") return;
    const id = window.setInterval(() => {
      const ctx = audioCtxRef.current;
      const dur = durationRef.current;
      if (!ctx || dur <= 0) return;
      let pos = ctx.currentTime - startedAtCtxTimeRef.current;
      if (loopRef.current) {
        pos = ((pos % dur) + dur) % dur;
      } else {
        pos = Math.max(0, Math.min(dur, pos));
      }
      offsetRef.current = pos;
      setCurrentTime(pos);
    }, 250);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  // Fallback <audio> listeners (never unmounted)
  useEffect(() => {
    const audio = fallbackAudioRef.current;
    if (!audio) return;
    const onTimeUpdate = () => {
      if (engineModeRef.current === "fallback") {
        setCurrentTime(audio.currentTime);
        offsetRef.current = audio.currentTime;
      }
    };
    const onLoadedMetadata = () => {
      if (
        engineModeRef.current === "fallback" &&
        audio.duration &&
        isFinite(audio.duration)
      ) {
        durationRef.current = audio.duration;
        setDuration(audio.duration);
      }
    };
    const onEnded = () => {
      if (engineModeRef.current !== "fallback") return;
      if (loopRef.current) {
        audio.currentTime = 0;
        audio.play().catch(() => {});
        return;
      }
      handleAutoAdvanceRef.current?.();
    };
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("ended", onEnded);
    };
  }, []);

  // Cleanup only when leaving the entire site
  useEffect(() => {
    return () => {
      fetchAbortRef.current?.abort();
      stopWebAudioSource();
      stopFallbackAudio();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [stopFallbackAudio, stopWebAudioSource]);

  const handleSelectTrack = (track: BgmTrack) => {
    if (currentTrack?.src === track.src && !errorMsg) {
      if (isPlaying || isLoadingTrack) {
        pausePlayback();
      } else {
        resumePlayback();
      }
    } else {
      void loadAndPlayTrack(track, 0);
    }
  };

  const handleSeek = useCallback(
    (ratio: number) => {
      const dur = durationRef.current;
      if (!dur || dur <= 0) return;
      const targetSec = Math.max(0, Math.min(dur, ratio * dur));
      offsetRef.current = targetSec;
      setCurrentTime(targetSec);

      if (engineModeRef.current === "fallback" && fallbackAudioRef.current) {
        fallbackAudioRef.current.currentTime = targetSec;
      } else {
        const buf =
          currentBufferRef.current ||
          (currentTrackRef.current
            ? bufferCacheRef.current.get(currentTrackRef.current.src)
            : undefined);
        if (buf && isPlayingRef.current) {
          const reqId = ++playRequestIdRef.current;
          void startBufferAt(buf, targetSec, reqId);
        }
      }

      if (
        typeof navigator !== "undefined" &&
        "mediaSession" in navigator &&
        typeof navigator.mediaSession.setPositionState === "function" &&
        dur > 0 &&
        isFinite(dur)
      ) {
        try {
          navigator.mediaSession.setPositionState({
            duration: dur,
            playbackRate: 1,
            position: Math.max(0, Math.min(dur, targetSec)),
          });
        } catch {
          // ignore unsupported setPositionState
        }
      }
    },
    [startBufferAt]
  );

  const togglePlayPause = useCallback(() => {
    if (isPlaying || isLoadingTrack) {
      pausePlayback();
    } else {
      resumePlayback();
    }
  }, [isLoadingTrack, isPlaying, pausePlayback, resumePlayback]);

  // Media Session API integration (metadata, OS/lock-screen controls & seek)
  const mediaHandlersRef = useRef({
    play: resumePlayback,
    pause: pausePlayback,
    prev: () => handleStep(-1),
    next: () => handleStep(1),
    seek: handleSeek,
  });
  mediaHandlersRef.current = {
    play: resumePlayback,
    pause: pausePlayback,
    prev: () => handleStep(-1),
    next: () => handleStep(1),
    seek: handleSeek,
  };

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }
    const ms = navigator.mediaSession;
    const safeRegister = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null
    ) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // ignore unsupported action
      }
    };

    safeRegister("play", () => mediaHandlersRef.current.play());
    safeRegister("pause", () => mediaHandlersRef.current.pause());
    safeRegister("previoustrack", () => mediaHandlersRef.current.prev());
    safeRegister("nexttrack", () => mediaHandlersRef.current.next());
    safeRegister("seekto", (details) => {
      if (
        typeof details.seekTime === "number" &&
        isFinite(details.seekTime) &&
        durationRef.current > 0
      ) {
        mediaHandlersRef.current.seek(details.seekTime / durationRef.current);
      }
    });

    return () => {
      safeRegister("play", null);
      safeRegister("pause", null);
      safeRegister("previoustrack", null);
      safeRegister("nexttrack", null);
      safeRegister("seekto", null);
    };
  }, []);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }
    const ms = navigator.mediaSession;
    try {
      if (!currentTrack) {
        ms.metadata = null;
        ms.playbackState = "none";
        return;
      }
      if (typeof MediaMetadata !== "undefined") {
        const trackLabel =
          currentTrack.trackNo !== null
            ? `#${currentTrack.trackNo} ${currentTrack.title}`
            : currentTrack.title;
        ms.metadata = new MediaMetadata({
          title: trackLabel,
          artist: currentTrack.artist || "Blue Archive BGM",
          album: "Blue Archive Sound Archive",
          artwork: [
            {
              src: "/icons/icon-192.png",
              sizes: "192x192",
              type: "image/png",
            },
            {
              src: "/icons/icon-512.png",
              sizes: "512x512",
              type: "image/png",
            },
          ],
        });
      }
      ms.playbackState = isPlaying ? "playing" : "paused";
      if (
        typeof ms.setPositionState === "function" &&
        duration > 0 &&
        isFinite(duration)
      ) {
        ms.setPositionState({
          duration,
          playbackRate: 1,
          position: Math.max(0, Math.min(duration, offsetRef.current)),
        });
      }
    } catch {
      // ignore unsupported MediaSession API calls
    }
  }, [currentTrack, isPlaying, duration]);

  const openModal = useCallback(
    (onPageClose?: () => void) => {
      if (onPageClose) pageOnCloseRef.current = onPageClose;
      setModalOpen(true);
      setMiniPlayerVisible(true);
      void ensureCatalogLoaded();
    },
    [ensureCatalogLoaded]
  );

  const closeModal = useCallback(() => {
    setModalOpen(false);
    const cb = pageOnCloseRef.current;
    pageOnCloseRef.current = undefined;
    cb?.();
  }, []);

  const apiRef = useRef<BgmJukeboxRuntimeApi>({
    openModal,
    closeModal,
    togglePlayPause,
  });
  apiRef.current = { openModal, closeModal, togglePlayPause };

  useEffect(() => {
    onRegisterApi({
      openModal: (cb) => apiRef.current.openModal(cb),
      closeModal: () => apiRef.current.closeModal(),
      togglePlayPause: () => apiRef.current.togglePlayPause(),
    });
    return () => {
      onRegisterApi(null);
    };
  }, [onRegisterApi]);

  useEffect(() => {
    onStateChange({ modalOpen, currentTrack, isPlaying });
  }, [modalOpen, currentTrack, isPlaying, onStateChange]);

  return (
    <>
      {/* Hidden fallback audio element kept mounted site-wide */}
      <audio ref={fallbackAudioRef} crossOrigin="anonymous" preload="metadata" />

      {/* Full Jukebox Modal (closing never stops audio playback) */}
      {modalOpen && (
        <div
          onClick={closeModal}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]"
          >
            {/* Header */}
            <div className="px-5 py-3.5 bg-gradient-to-r from-[#1e3a5f] to-[#428bca] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Music className="w-5 h-5 shrink-0" />
                <div className="min-w-0">
                  <h2 className="font-bold text-sm sm:text-base leading-tight">
                    シャーレ BGMジュークボックス
                  </h2>
                  <p className="text-[11px] text-sky-100 truncate">
                    {catalogTracks.length > 0 ? `全 ${catalogTracks.length} 曲・` : ""}
                    閉じた後もサイト内で再生継続（ストーリーBGMや外部音楽と重ねて聴けます）
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                title="再生を続けたまま閉じる"
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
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
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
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
                    onClick={() =>
                      setArtistFilter((prev) =>
                        artist !== "ALL" && prev === artist ? "ALL" : artist
                      )
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                      artistFilter === artist
                        ? "bg-[#428bca] text-white shadow-2xs"
                        : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {artist === "ALL"
                      ? "すべて"
                      : artist === "OTHER"
                        ? "その他"
                        : artist}
                  </button>
                ))}
              </div>
            </div>

            {/* Track List */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {loadingCatalog && filteredTracks.length === 0 ? (
                <div className="py-14 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin text-[#428bca]" />
                  <span>BGMカタログを読み込み中...</span>
                </div>
              ) : (
                filteredTracks.map((track, idx) => {
                const active = currentTrack?.src === track.src;
                return (
                  <button
                    key={`${track.file}-${idx}`}
                    type="button"
                    onClick={() => handleSelectTrack(track)}
                    className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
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
                        {active && isLoadingTrack ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : active && isPlaying ? (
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
              })
              )}
            </div>

            {/* Bottom Player Bar */}
            {currentTrack && (
              <div className="p-3.5 bg-[#2c3e50] text-white border-t border-slate-700 space-y-2">
                <div
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(
                      0,
                      Math.min(1, (e.clientX - rect.left) / rect.width)
                    );
                    handleSeek(ratio);
                  }}
                  className="h-2 w-full bg-slate-600 rounded-full overflow-hidden cursor-pointer"
                >
                  <div
                    className="h-full bg-sky-400 transition-all duration-150"
                    style={{
                      width: `${
                        duration > 0
                          ? Math.min(100, (currentTime / duration) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
                {errorMsg && (
                  <div className="text-[11px] text-amber-300 font-semibold">
                    {errorMsg}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs sm:text-sm font-bold truncate">
                      {currentTrack.title}
                    </div>
                    <div className="text-[11px] text-slate-300 truncate">
                      {currentTrack.artist || "Blue Archive OST"} ・{" "}
                      {formatTime(currentTime)} / {formatTime(duration)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStep(-1)}
                      className="p-1.5 rounded-lg hover:bg-white/10 text-white cursor-pointer"
                      title="前の曲"
                    >
                      <SkipBack className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={togglePlayPause}
                      className="w-9 h-9 rounded-full bg-sky-500 hover:bg-sky-400 text-white flex items-center justify-center shadow cursor-pointer"
                      title="再生 / 一時停止"
                    >
                      {isLoadingTrack ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isPlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStep(1)}
                      className="p-1.5 rounded-lg hover:bg-white/10 text-white cursor-pointer"
                      title="次の曲"
                    >
                      <SkipForward className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLoop((l) => !l)}
                      className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                        loop
                          ? "bg-sky-500/30 text-sky-300"
                          : "text-white/60 hover:text-white"
                      }`}
                      title={loop ? "1曲ループ: ON" : "連続再生モード"}
                    >
                      <Repeat className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      className="p-1.5 rounded-lg text-white/80 hover:text-white cursor-pointer"
                      title="ミュート"
                    >
                      {muted ? (
                        <VolumeX className="w-4 h-4" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={muted ? 0 : volume}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setVolume(v);
                        if (v > 0 && muted) setMuted(false);
                      }}
                      title={`音量: ${Math.round((muted ? 0 : volume) * 100)}%`}
                      className="w-16 sm:w-20 accent-sky-400 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Persistent Site-Wide Floating Mini Player Bar (visible whenever playing or active while modal closed) */}
      {!modalOpen && (miniPlayerVisible || isPlaying) && currentTrack && (
        <div className="fixed bottom-3 right-3 z-40 max-w-[calc(100vw-24px)] w-[320px] sm:w-[350px] rounded-2xl bg-[#1e3a5f]/95 backdrop-blur-md text-white shadow-xl border border-sky-400/30 overflow-hidden">
          <div
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(
                0,
                Math.min(1, (e.clientX - rect.left) / rect.width)
              );
              handleSeek(ratio);
            }}
            className="h-1 w-full bg-slate-600/80 cursor-pointer"
          >
            <div
              className="h-full bg-[#38bdf8] transition-all duration-150"
              style={{
                width: `${
                  duration > 0
                    ? Math.min(100, (currentTime / duration) * 100)
                    : 0
                }%`,
              }}
            />
          </div>
          <div className="px-3 py-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => openModal()}
              className="flex items-center gap-2 min-w-0 flex-1 text-left group cursor-pointer"
              title="ジュークボックスを開く"
            >
              <span className="w-7 h-7 rounded-lg bg-[#00aeef]/25 border border-sky-400/40 flex items-center justify-center shrink-0">
                <Music
                  className={`w-3.5 h-3.5 text-sky-300 ${
                    isPlaying ? "animate-pulse" : ""
                  }`}
                />
              </span>
              <div className="min-w-0">
                <div className="text-[11.5px] font-black truncate group-hover:text-sky-200 transition">
                  {currentTrack.title}
                </div>
                <div className="text-[9.5px] text-sky-200/80 truncate">
                  {isLoadingTrack
                    ? "読込中..."
                    : isPlaying
                      ? `再生中 ・ ${formatTime(currentTime)} / ${formatTime(duration)}`
                      : `一時停止中 ・ ${formatTime(currentTime)}`}
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={togglePlayPause}
                className="w-7 h-7 rounded-full bg-[#00aeef] hover:bg-[#38bdf8] text-white flex items-center justify-center cursor-pointer"
                title={isPlaying ? "一時停止" : "再生"}
              >
                {isLoadingTrack ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => handleStep(1)}
                className="p-1 rounded-lg hover:bg-white/10 text-sky-100 cursor-pointer"
                title="次の曲"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="p-1 rounded-lg hover:bg-white/10 text-sky-100 cursor-pointer"
                title="ミュート"
              >
                {muted ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => openModal()}
                className="p-1 rounded-lg hover:bg-white/10 text-sky-100 cursor-pointer"
                title="ジュークボックス一覧"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  pausePlayback();
                  setMiniPlayerVisible(false);
                }}
                className="p-1 rounded-lg hover:bg-white/10 text-white/60 hover:text-white cursor-pointer"
                title="停止してミニプレイヤーを閉じる"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

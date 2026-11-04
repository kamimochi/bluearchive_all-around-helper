"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { StoryDatabase, StoryEpisode, StoryBlock } from "@/types/story";
import eventsCatalogRaw from "@/lib/eventsCatalog.json";
import { fetchAndParseGzipJson } from "@/lib/gzipClient";
import { getCachedDb, setCachedDb } from "@/lib/clientDbCache";
import { MomoTalkWindowModal } from "@/components/MomoTalkView";
import { BgmJukeboxModal } from "@/components/BgmJukeboxModal";
import {
  Search,
  Calendar,
  BookOpen,
  Play,
  ArrowUpDown,
  Sparkles,
  Clock,
  CheckCircle2,
  Music,
  Heart,
  Lock,
  Unlock,
  ChevronRight,
  Folder,
  X,
  Download,
} from "lucide-react";

interface EventCatalogItem {
  schaleId: number;
  orderIndex: number;
  name: string;
  fullTitle: string;
  kind: string;
  storyEventId: number | null;
  mainEpisodePrefix: string | null;
  bgImageUrl: string;
  logoImageUrl: string;
  openJp: number;
  closeJp: number;
  rerunOpenJp: number | null;
  rerunCloseJp: number | null;
  permanentOpenJp: number | null;
}

const EVENTS_CATALOG = eventsCatalogRaw as EventCatalogItem[];

function formatUnixDate(ts: number | null | undefined): string {
  if (!ts || ts <= 0) return "—";
  // 2099年以降は未定または常設扱い
  if (ts > 4000000000) return "常設";
  const d = new Date(ts * 1000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}/${m}/${day}`;
}

function extractEpisodeMeta(
  ep: StoryEpisode,
  charAvatarMap: Map<string, string>
): {
  previewText: string;
  firstBgm: string | null;
  speakerAvatars: { speaker: string; avatarUrl: string }[];
} {
  let previewText = ep.summary || "";
  let firstBgm: string | null = null;
  const seenSpeakers = new Set<string>();
  const speakerAvatars: { speaker: string; avatarUrl: string }[] = [];

  const scan = (blocks: StoryBlock[]) => {
    for (const b of blocks) {
      if (b.type === "bgm" && !firstBgm && b.title) {
        firstBgm = b.title;
      } else if (b.type === "dialogue") {
        if (!previewText && b.text) {
          previewText = `${b.speaker ? `${b.speaker}「` : ""}${b.text.replace(/\n/g, " ")}${
            b.speaker ? "」" : ""
          }`;
        }
        const sp = (b.speaker || "").trim();
        if (sp && sp !== "先生" && !seenSpeakers.has(sp) && speakerAvatars.length < 6) {
          const baseName = sp.split(/[（(]/)[0].trim();
          const url =
            charAvatarMap.get(sp) ||
            charAvatarMap.get(baseName) ||
            "";
          if (url) {
            seenSpeakers.add(sp);
            speakerAvatars.push({ speaker: sp, avatarUrl: url });
          }
        }
      }
    }
  };
  scan(ep.blocks || []);
  return { previewText, firstBgm, speakerAvatars };
}

export default function EventsPage() {
  const router = useRouter();
  const detailRef = useRef<HTMLDivElement | null>(null);

  const [passcode, setPasscode] = useState<string>("");
  const [inputPasscode, setInputPasscode] = useState<string>("");
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [db, setDb] = useState<StoryDatabase | null>(null);

  // 左ペイン：検索・ソート・フィルタ
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [filterType, setFilterType] = useState<"all" | "event" | "special" | "permanent">("all");
  const [selectedSchaleId, setSelectedSchaleId] = useState<number>(
    EVENTS_CATALOG[1]?.schaleId || EVENTS_CATALOG[0]?.schaleId || 801
  );
  const [activeSectionTab, setActiveSectionTab] = useState<
    "all" | "ストーリー本編" | "後日談" | "ミニゲームストーリー"
  >("all");
  const [importingEvent, setImportingEvent] = useState<boolean>(false);

  // モーダル
  const [showMomoTalkWindow, setShowMomoTalkWindow] = useState<boolean>(false);
  const [showBgmModal, setShowBgmModal] = useState<boolean>(false);

  useEffect(() => {
    const cached = getCachedDb();
    if (cached.db && cached.passcode) {
      setDb(cached.db);
      setPasscode(cached.passcode);
      setIsUnlocked(true);
      setLoading(false);
      return;
    }

    const savedPass = (localStorage.getItem("ba_story_passcode") || "").trim();
    if (savedPass) {
      setPasscode(savedPass);
      fetchDatabase(savedPass, true);
    } else {
      setIsUnlocked(false);
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchDatabase = async (codeToTry: string, isAutoInit = false) => {
    const trimmedCode = codeToTry.trim();
    if (!trimmedCode) {
      setIsUnlocked(false);
      if (!isAutoInit) {
        setAuthError("パスコードを入力してください。");
      }
      setLoading(false);
      return;
    }
    setLoading(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/stories?format=pointer", {
        headers: { "x-passcode": trimmedCode },
      });
      if (res.status === 401) {
        setIsUnlocked(false);
        localStorage.removeItem("ba_story_passcode");
        if (!isAutoInit) {
          setAuthError("パスコードが正しくありません。");
        }
        setLoading(false);
        return;
      }
      if (!res.ok) throw new Error("Failed to load stories");
      const rawJson = await res.json();
      const data: StoryDatabase =
        rawJson?.pointer && rawJson?.signedUrl
          ? await fetchAndParseGzipJson<StoryDatabase>(rawJson.signedUrl)
          : (rawJson as StoryDatabase);

      setDb(data);
      setPasscode(trimmedCode);
      setCachedDb(data, trimmedCode);
      localStorage.setItem("ba_story_passcode", trimmedCode);
      setIsUnlocked(true);
    } catch {
      setAuthError("サーバーとの通信に失敗しました。");
    } finally {
      setLoading(false);
    }
  };

  // 生徒名 -> 公式アイコンURLマップ
  const charAvatarMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!db?.characters) return map;
    for (const c of db.characters) {
      if (c.speaker && c.avatarUrl) {
        map.set(c.speaker, c.avatarUrl);
        const base = c.speaker.split(/[（(]/)[0].trim();
        if (!map.has(base)) map.set(base, c.avatarUrl);
      }
    }
    return map;
  }, [db]);

  // 各イベントに紐づくエピソード配列の逆引きマップ
  const episodesBySchaleId = useMemo(() => {
    const map = new Map<number, StoryEpisode[]>();
    if (!db?.episodes) return map;

    for (const item of EVENTS_CATALOG) {
      let matched: StoryEpisode[] = [];
      if (item.storyEventId) {
        matched = db.episodes.filter(
          (e) =>
            e.category === "event" &&
            (e.eventId === item.storyEventId ||
              e.id.startsWith(`event-${item.storyEventId}-`))
        );
      } else if (item.mainEpisodePrefix) {
        matched = db.episodes.filter(
          (e) =>
            e.category === "main" && e.id.startsWith(item.mainEpisodePrefix!)
        );
      }
      map.set(item.schaleId, matched);
    }
    return map;
  }, [db]);

  // フィルタ＆ソート済みイベント一覧
  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = EVENTS_CATALOG.filter((ev) => {
      if (filterType === "event" && ev.kind !== "event") return false;
      if (filterType === "special" && ev.kind !== "special") return false;
      if (filterType === "permanent" && !ev.permanentOpenJp) return false;
      if (!q) return true;
      return (
        ev.name.toLowerCase().includes(q) ||
        ev.fullTitle.toLowerCase().includes(q) ||
        String(ev.schaleId).includes(q) ||
        (ev.storyEventId && String(ev.storyEventId).includes(q))
      );
    });

    return [...list].sort((a, b) => {
      const diff = a.orderIndex - b.orderIndex;
      return sortOrder === "asc" ? diff : -diff;
    });
  }, [searchQuery, sortOrder, filterType]);

  const selectedEvent = useMemo(() => {
    return (
      EVENTS_CATALOG.find((e) => e.schaleId === selectedSchaleId) ||
      filteredEvents[0] ||
      EVENTS_CATALOG[0]
    );
  }, [selectedSchaleId, filteredEvents]);

  const selectedEpisodes = useMemo(() => {
    if (!selectedEvent) return [];
    return episodesBySchaleId.get(selectedEvent.schaleId) || [];
  }, [selectedEvent, episodesBySchaleId]);

  const groupedEpisodes = useMemo(() => {
    const main: StoryEpisode[] = [];
    const afterword: StoryEpisode[] = [];
    const minigame: StoryEpisode[] = [];

    for (const ep of selectedEpisodes) {
      if (ep.chapter === "後日談") {
        afterword.push(ep);
      } else if (ep.chapter === "ミニゲームストーリー") {
        minigame.push(ep);
      } else {
        main.push(ep);
      }
    }
    return { main, afterword, minigame };
  }, [selectedEpisodes]);

  const handleImportSelectedEvent = async () => {
    if (!selectedEvent?.storyEventId) return;
    setImportingEvent(true);
    try {
      const res = await fetch("/api/official-import", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-passcode": passcode,
        },
        body: JSON.stringify({
          category: "event",
          eventId: selectedEvent.storyEventId,
        }),
      });
      const data = await res.json();
      if (data.ok && data.db) {
        setDb(data.db);
        setCachedDb(data.db, passcode);
      } else {
        alert(data.error || "イベントデータの読み込みに失敗しました。");
      }
    } catch {
      alert("イベントデータの読み込み中にエラーが発生しました。");
    } finally {
      setImportingEvent(false);
    }
  };

  const handleOpenEpisode = (epId: string) => {
    router.push(`/?ep=${encodeURIComponent(epId)}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#dce5ee] text-slate-600">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-[#428bca] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium">イベントアーカイブを読み込み中...</p>
        </div>
      </div>
    );
  }

  if (!isUnlocked || !db) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#e8f1f8] via-[#f4f8fb] to-[#dbe9f6] p-4">
        <div className="w-full max-w-md bg-white/95 backdrop-blur rounded-2xl shadow-xl border border-sky-100 p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-xl bg-[#428bca] flex items-center justify-center text-white shadow-sm">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-800">
                Blue Archive Story Archive
              </h1>
              <p className="text-xs text-slate-500">
                自分専用の非公開アーカイブ（パスコード保護）
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchDatabase(inputPasscode, false);
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                アクセス用パスコード
              </label>
              <input
                type="password"
                value={inputPasscode}
                onChange={(e) => setInputPasscode(e.target.value)}
                placeholder="パスコードを入力..."
                className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#428bca]"
                autoFocus
              />
              {authError && (
                <p className="text-xs text-red-600 mt-1.5 font-medium">
                  {authError}
                </p>
              )}
            </div>
            <button
              type="submit"
              className="w-full bg-[#428bca] hover:bg-[#357ebd] text-white font-semibold py-2.5 rounded-xl text-sm shadow-sm transition-colors flex items-center justify-center gap-2"
            >
              <Unlock className="w-4 h-4" />
              ロック解除して閲覧
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#cfd9e2]">
      {/* 上部ナビゲーションバー（お手本画像のヘッダータブ風デザイン） */}
      <header className="sticky top-0 z-30 bg-[#e6ecf2]/95 backdrop-blur border-b border-slate-300/90 shadow-2xs">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 min-h-14 py-1.5 flex flex-wrap items-center justify-between gap-2">
          {/* 左：ロゴ ＆ ページ切替ナビゲーション */}
          <div className="flex items-center gap-2 sm:gap-5">
            <Link href="/" className="flex items-center gap-2 group">
              <div className="w-8 h-8 rounded-lg bg-[#428bca] text-white flex items-center justify-center font-black text-sm shadow-xs group-hover:bg-[#357ebd] transition-colors">
                BA
              </div>
              <div className="hidden sm:block">
                <div className="font-bold text-slate-800 text-sm leading-tight">
                  ブルアカ ストーリーリーダー
                </div>
                <div className="text-[10px] text-sky-700 font-semibold tracking-wider uppercase">
                  SCHALE PERSONAL ARCHIVE
                </div>
              </div>
            </Link>

            {/* ページ切替タブ（ストーリー / イベント） */}
            <nav className="flex items-center gap-1.5">
              <Link
                href="/"
                className="px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold text-slate-700 hover:bg-white/70 transition-colors flex items-center gap-1.5"
              >
                <BookOpen className="w-4 h-4 text-slate-600" />
                <span>ストーリー</span>
              </Link>
              <Link
                href="/events"
                className="px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold text-slate-900 bg-white/85 border-2 border-slate-800 shadow-2xs flex items-center gap-1.5"
              >
                <Calendar className="w-4 h-4 text-[#428bca]" />
                <span>イベント</span>
              </Link>
            </nav>
          </div>

          {/* 右：BGMジュークボックス・MomoTalk・ロック */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBgmModal(true)}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-300/80 text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors"
              title="BGMジュークボックスを開く"
            >
              <Music className="w-3.5 h-3.5 text-[#428bca]" />
              <span>BGM</span>
            </button>

            <button
              type="button"
              onClick={() => setShowMomoTalkWindow(true)}
              className="bg-[#f58a9b] hover:bg-[#ec7387] text-white text-xs font-black px-3 py-1.5 rounded-lg flex items-center gap-1.5 shadow-2xs transition-colors"
              title="MomoTalk一覧ウィンドウを開く"
            >
              <Heart className="w-3.5 h-3.5 fill-current" />
              <span className="hidden sm:inline">MomoTalk</span>
            </button>

            <button
              type="button"
              onClick={() => {
                localStorage.removeItem("ba_story_passcode");
                setCachedDb(null, "");
                setInputPasscode("");
                setIsUnlocked(false);
              }}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-white/60"
              title="画面をロックする"
            >
              <Lock className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* メイン2ペインレイアウト（左：イベントバナー3列グリッド ／ 右：選択したイベントの詳細＆各話リスト） */}
      <main className="max-w-[1440px] w-full mx-auto flex-1 flex flex-col lg:flex-row items-start gap-5 px-3 sm:px-6 py-4">
        {/* ============================================================ */}
        {/* 左ペイン：お手本画像を再現したイベント一覧カードパネル */}
        {/* ============================================================ */}
        <section className="w-full lg:w-[500px] xl:w-[540px] flex-shrink-0 bg-[#dde5ed]/95 rounded-xl border border-slate-300/90 p-3.5 shadow-xs">
          {/* 検索バー ＆ 並び替えボタン */}
          <div className="flex items-center gap-2 mb-2.5">
            <div className="flex-1 flex items-center bg-[#f2f5f8] focus-within:bg-white border border-slate-300/80 rounded-full px-3.5 py-2 shadow-2xs transition-colors">
              <Search className="w-4 h-4 text-slate-400 mr-2 flex-shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="検索"
                className="bg-transparent text-xs sm:text-sm w-full outline-none text-slate-800 placeholder:text-slate-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSortOrder((s) => (s === "asc" ? "desc" : "asc"))}
              className="h-9 px-3 rounded-full bg-[#f2f5f8] hover:bg-white border border-slate-300/80 text-slate-700 flex items-center justify-center gap-1 text-xs font-bold shadow-2xs transition-colors flex-shrink-0"
              title={
                sortOrder === "asc"
                  ? "現在：開催が古い順（クリックで新しい順へ）"
                  : "現在：開催が新しい順（クリックで古い順へ）"
              }
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {sortOrder === "asc" ? "実装順" : "最新順"}
              </span>
            </button>
          </div>

          {/* クイック絞り込みピル */}
          <div className="flex items-center justify-between gap-1.5 mb-3 overflow-x-auto pb-0.5">
            <div className="flex items-center gap-1">
              {[
                { key: "all", label: `すべて (${EVENTS_CATALOG.length})` },
                { key: "event", label: "イベント" },
                { key: "special", label: "特殊作戦" },
                { key: "permanent", label: "常設アーカイブ" },
              ].map((tab) => {
                const active = filterType === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() =>
                      setFilterType(
                        tab.key as "all" | "event" | "special" | "permanent"
                      )
                    }
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors ${
                      active
                        ? "bg-[#428bca] text-white shadow-2xs"
                        : "bg-white/75 text-slate-600 hover:bg-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
              {filteredEvents.length}件
            </span>
          </div>

          {/* 3列イベントバナーカードグリッド */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[calc(100vh-220px)] overflow-y-auto pr-1">
            {filteredEvents.map((ev) => {
              const isSelected = selectedEvent?.schaleId === ev.schaleId;
              const epCount = (episodesBySchaleId.get(ev.schaleId) || []).length;
              return (
                <button
                  key={ev.schaleId}
                  type="button"
                  onClick={() => {
                    setSelectedSchaleId(ev.schaleId);
                    setActiveSectionTab("all");
                    if (window.innerWidth < 1024 && detailRef.current) {
                      setTimeout(() => {
                        detailRef.current?.scrollIntoView({
                          behavior: "smooth",
                          block: "start",
                        });
                      }, 80);
                    }
                  }}
                  className={`group text-left rounded-lg overflow-hidden bg-[#f4f6f9] flex flex-col transition-all duration-150 ${
                    isSelected
                      ? "ring-2 ring-[#428bca] shadow-md scale-[1.01]"
                      : "hover:shadow-md border border-slate-300/80 opacity-95 hover:opacity-100"
                  }`}
                >
                  {/* 上段：ステージ背景 ＋ イベントロゴ重ね合わせ */}
                  <div className="relative h-[68px] sm:h-[72px] w-full overflow-hidden bg-slate-700">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={ev.bgImageUrl}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 brightness-95"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-black/10" />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={ev.logoImageUrl}
                      alt={ev.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-contain p-1.5 drop-shadow-[0_2px_4px_rgba(0,0,0,0.55)] group-hover:scale-105 transition-transform duration-300"
                    />
                    {epCount > 0 && (
                      <span className="absolute top-1 right-1 bg-black/65 backdrop-blur-2xs text-white text-[9px] font-bold px-1.5 py-0.2 rounded">
                        {epCount}話
                      </span>
                    )}
                  </div>

                  {/* 下段：イベント名ラベル */}
                  <div className="px-1.5 py-1.5 min-h-[34px] flex items-center justify-center bg-[#f4f6f9] border-t border-slate-200/70">
                    <span className="text-[11px] font-bold text-slate-800 leading-tight line-clamp-2 text-center">
                      {ev.name}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* ============================================================ */}
        {/* 右ペイン：選択中のイベント詳細・開催スケジュール・各話リスト */}
        {/* ============================================================ */}
        <section ref={detailRef} className="flex-1 min-w-0 w-full">
          {selectedEvent && (
            <div className="bg-white/95 rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
              {/* イベントヒーローヘッダー */}
              <div className="relative min-h-[180px] sm:min-h-[210px] bg-slate-800 overflow-hidden flex flex-col justify-end p-5 sm:p-6">
                {/* 背景画像 */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedEvent.bgImageUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover scale-105 blur-[1px] brightness-75"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-900/65 to-slate-900/30" />

                <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-2.5 max-w-xl">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                          selectedEvent.kind === "special"
                            ? "bg-amber-400/90 text-slate-950"
                            : "bg-sky-400/90 text-slate-950"
                        }`}
                      >
                        {selectedEvent.kind === "special"
                          ? "特殊作戦・メイン連動"
                          : "イベントストーリー"}
                      </span>
                      {selectedEvent.permanentOpenJp && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-400/90 text-slate-950 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          常設アーカイブ収録
                        </span>
                      )}
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white/20 text-white backdrop-blur-xs">
                        全 {selectedEpisodes.length} エピソード
                      </span>
                    </div>

                    {/* ロゴ画像 */}
                    <div className="h-16 sm:h-20 flex items-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={selectedEvent.logoImageUrl}
                        alt={selectedEvent.fullTitle}
                        referrerPolicy="no-referrer"
                        className="max-h-full max-w-[280px] sm:max-w-[340px] object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)]"
                      />
                    </div>

                    <h1 className="text-lg sm:text-xl font-black text-white tracking-tight drop-shadow">
                      {selectedEvent.fullTitle}
                    </h1>
                  </div>

                  {/* 第1話から読むボタン */}
                  {selectedEpisodes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleOpenEpisode(selectedEpisodes[0].id)}
                      className="bg-[#428bca] hover:bg-[#357ebd] text-white font-bold text-xs sm:text-sm px-5 py-3 rounded-xl shadow-lg flex items-center justify-center gap-2 transition-transform active:scale-95 flex-shrink-0"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      第1話から読む
                    </button>
                  )}
                </div>
              </div>

              {/* 開催期間・アーカイブ情報バー */}
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-200/80 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="flex items-center gap-2 text-slate-600">
                  <Clock className="w-4 h-4 text-sky-600 flex-shrink-0" />
                  <div>
                    <div className="text-[10px] font-bold text-slate-400">
                      初回開催期間
                    </div>
                    <div className="font-bold text-slate-700">
                      {formatUnixDate(selectedEvent.openJp)} 〜{" "}
                      {formatUnixDate(selectedEvent.closeJp)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-slate-600">
                  <Sparkles className="w-4 h-4 text-amber-500 flex-shrink-0" />
                  <div>
                    <div className="text-[10px] font-bold text-slate-400">
                      復刻開催
                    </div>
                    <div className="font-bold text-slate-700">
                      {selectedEvent.rerunOpenJp
                        ? `${formatUnixDate(selectedEvent.rerunOpenJp)} 〜 ${formatUnixDate(
                            selectedEvent.rerunCloseJp
                          )}`
                        : "—"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-slate-600">
                  <BookOpen className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <div>
                    <div className="text-[10px] font-bold text-slate-400">
                      常設化（イベント一覧収録）
                    </div>
                    <div className="font-bold text-slate-700">
                      {selectedEvent.permanentOpenJp
                        ? `${formatUnixDate(selectedEvent.permanentOpenJp)}〜 常設`
                        : "未常設"}
                    </div>
                  </div>
                </div>
              </div>

              {/* セクション切替タブ（本編・後日談・ミニゲームストーリーがある場合） */}
              {(groupedEpisodes.afterword.length > 0 ||
                groupedEpisodes.minigame.length > 0) && (
                <div className="px-5 pt-3.5 bg-white flex items-center gap-1.5 flex-wrap">
                  {[
                    {
                      key: "all",
                      label: `すべて (${selectedEpisodes.length})`,
                      show: true,
                    },
                    {
                      key: "ストーリー本編",
                      label: `ストーリー本編 (${groupedEpisodes.main.length})`,
                      show: groupedEpisodes.main.length > 0,
                    },
                    {
                      key: "後日談",
                      label: `後日談 (${groupedEpisodes.afterword.length})`,
                      show: groupedEpisodes.afterword.length > 0,
                    },
                    {
                      key: "ミニゲームストーリー",
                      label: `ミニゲーム (${groupedEpisodes.minigame.length})`,
                      show: groupedEpisodes.minigame.length > 0,
                    },
                  ]
                    .filter((t) => t.show)
                    .map((t) => {
                      const active = activeSectionTab === t.key;
                      return (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() =>
                            setActiveSectionTab(
                              t.key as
                                | "all"
                                | "ストーリー本編"
                                | "後日談"
                                | "ミニゲームストーリー"
                            )
                          }
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                            active
                              ? "bg-[#428bca] text-white shadow-2xs"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                          }`}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                </div>
              )}

              {/* エピソード一覧 */}
              <div className="p-5 space-y-6">
                {selectedEpisodes.length === 0 ? (
                  <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 space-y-3">
                    <p className="text-sm font-bold text-slate-700">
                      このイベントのストーリーはまだデータベースに読み込まれていません。
                    </p>
                    {selectedEvent.storyEventId && (
                      <button
                        type="button"
                        disabled={importingEvent}
                        onClick={handleImportSelectedEvent}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#428bca] hover:bg-[#357ebd] text-white text-xs font-bold shadow-xs disabled:opacity-50"
                      >
                        <Download className="w-4 h-4" />
                        {importingEvent
                          ? "公式テーブルから展開中..."
                          : "公式データからこのイベントを一括インポート"}
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {[
                      {
                        title: "ストーリー本編",
                        badgeColor: "bg-[#428bca] text-white",
                        episodes: groupedEpisodes.main,
                      },
                      {
                        title: "後日談",
                        badgeColor: "bg-amber-500 text-white",
                        episodes: groupedEpisodes.afterword,
                      },
                      {
                        title: "ミニゲームストーリー",
                        badgeColor: "bg-purple-600 text-white",
                        episodes: groupedEpisodes.minigame,
                      },
                    ]
                      .filter(
                        (sec) =>
                          sec.episodes.length > 0 &&
                          (activeSectionTab === "all" ||
                            activeSectionTab === sec.title)
                      )
                      .map((sec) => (
                        <div key={sec.title} className="space-y-2.5">
                          <div className="flex items-center gap-2">
                            <Folder className="w-4 h-4 text-[#428bca]" />
                            <h2 className="text-sm font-black text-slate-800">
                              {sec.title}
                            </h2>
                            <span className="text-xs font-bold text-slate-400">
                              ({sec.episodes.length}話)
                            </span>
                          </div>

                          <div className="grid grid-cols-1 gap-2.5">
                            {sec.episodes.map((ep) => {
                              const meta = extractEpisodeMeta(ep, charAvatarMap);
                              return (
                                <button
                                  key={ep.id}
                                  type="button"
                                  onClick={() => handleOpenEpisode(ep.id)}
                                  className="w-full text-left p-3.5 rounded-xl border border-slate-200/90 hover:border-[#428bca] bg-white hover:bg-sky-50/40 shadow-2xs hover:shadow-sm transition-all group flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                  <div className="space-y-1.5 min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span
                                        className={`text-[11px] font-bold px-2 py-0.5 rounded ${sec.badgeColor}`}
                                      >
                                        {ep.episodeNumber}
                                      </span>
                                      <span className="text-sm font-bold text-slate-800 group-hover:text-[#1e3a5f] truncate">
                                        {ep.title}
                                      </span>
                                      {meta.firstBgm && (
                                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 flex items-center gap-1">
                                          <Music className="w-2.5 h-2.5 text-sky-600" />
                                          {meta.firstBgm}
                                        </span>
                                      )}
                                    </div>

                                    {meta.previewText && (
                                      <p className="text-xs text-slate-500 line-clamp-1">
                                        {meta.previewText}
                                      </p>
                                    )}
                                  </div>

                                  <div className="flex items-center justify-between sm:justify-end gap-3 flex-shrink-0">
                                    {/* 登場生徒の公式アイコン一覧 */}
                                    {meta.speakerAvatars.length > 0 && (
                                      <div className="flex items-center -space-x-1.5">
                                        {meta.speakerAvatars.map((av) => (
                                          // eslint-disable-next-line @next/next/no-img-element
                                          <img
                                            key={av.speaker}
                                            src={av.avatarUrl}
                                            alt={av.speaker}
                                            title={av.speaker}
                                            loading="lazy"
                                            referrerPolicy="no-referrer"
                                            className="w-7 h-7 rounded-full border-2 border-white bg-slate-100 object-cover shadow-2xs"
                                          />
                                        ))}
                                      </div>
                                    )}

                                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#428bca] group-hover:translate-x-0.5 transition-transform whitespace-nowrap">
                                      読む
                                      <ChevronRight className="w-4 h-4" />
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                  </>
                )}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* MomoTalk専用ウィンドウモーダル */}
      {showMomoTalkWindow && (
        <MomoTalkWindowModal
          episodes={db.episodes}
          characters={db.characters}
          senseiName={
            typeof window !== "undefined"
              ? localStorage.getItem("ba_story_sensei_name") || "先生"
              : "先生"
          }
          onClose={() => setShowMomoTalkWindow(false)}
          onSelectEpisodeToRead={(epId) => {
            setShowMomoTalkWindow(false);
            handleOpenEpisode(epId);
          }}
        />
      )}

      {/* BGMジュークボックスモーダル */}
      <BgmJukeboxModal
        open={showBgmModal}
        onClose={() => setShowBgmModal(false)}
      />
    </div>
  );
}

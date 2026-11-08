"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { StoryDatabase } from "@/types/story";
import eventsCatalogRaw from "@/lib/eventsCatalog.json";
import eventsEpisodeIndexRaw from "@/lib/eventsEpisodeIndex.json";
import { parseSearchQuery, matchesParsedQuery } from "@/lib/searchQueryParser";
import {
  getCachedDb,
  setCachedDb,
  verifyPasscodeOnly,
  loadStoryDatabaseWithCache,
} from "@/lib/clientDbCache";
import { MomoTalkWindowModal } from "@/components/MomoTalkView";
import { BgmJukeboxModal } from "@/components/BgmJukeboxModal";
import {
  Home,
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
  SlidersHorizontal,
  HelpCircle,
  RotateCcw,
  Gift,
  Users,
} from "lucide-react";

interface WelfareStudentInfo {
  id: number;
  name: string;
}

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
  mechanics?: string[];
  welfareStudent?: WelfareStudentInfo | null;
  schools?: string[];
  searchableSchools?: string[];
  hasAfterword?: boolean;
  hasMinigameStory?: boolean;
  releaseYear?: number;
}

interface CompactEpisodeMeta {
  id: string;
  no: string;
  t: string;
  ch: string;
  p: string;
  bgm: string | null;
  c: [string, number][];
}

const EVENTS_CATALOG = eventsCatalogRaw as EventCatalogItem[];
const EPISODE_INDEX = eventsEpisodeIndexRaw as unknown as Record<
  string,
  CompactEpisodeMeta[]
>;

const ALL_MECHANICS = [
  "ボックスガチャ",
  "カードめくり",
  "サイコロラン",
  "おみくじ",
  "トレジャー",
  "占領戦",
  "連合作戦・レイド",
  "ミニゲーム",
  "フィールド探索",
  "集中指揮（パズル）",
  "ポイント報酬",
  "ショップ交換",
];

const ALL_SCHOOLS = [
  "アビドス",
  "ゲヘナ",
  "トリニティ",
  "ミレニアム",
  "百鬼夜行",
  "山海経",
  "レッドウィンター",
  "ヴァルキューレ",
  "SRT",
  "アリウス",
  "ハイランダー",
];

const ALL_YEARS = [2021, 2022, 2023, 2024, 2025, 2026];

function getAvatarUrlByCharId(charId: number): string {
  return `https://schaledb.com/images/student/icon/${charId}.webp`;
}

function formatUnixDate(ts: number | null | undefined): string {
  if (!ts || ts <= 0) return "—";
  if (ts > 4000000000) return "常設";
  const d = new Date(ts * 1000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}/${m}/${day}`;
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

  // 左ペイン：検索・ソート・詳細フィルター
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [showSearchHelp, setShowSearchHelp] = useState<boolean>(false);
  const [showFilterDrawer, setShowFilterDrawer] = useState<boolean>(false);
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

  // 絞り込みステート
  const [kindFilter, setKindFilter] = useState<"all" | "event" | "special">("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "permanent" | "rerun_only" | "initial_only"
  >("all");
  const [welfareFilter, setWelfareFilter] = useState<"all" | "yes" | "no">("all");
  const [selectedMechanics, setSelectedMechanics] = useState<string[]>([]);
  const [mechanicsLogic, setMechanicsLogic] = useState<"OR" | "AND">("OR");
  const [selectedSchools, setSelectedSchools] = useState<string[]>([]);
  const [selectedYears, setSelectedYears] = useState<number[]>([]);
  const [requireAfterword, setRequireAfterword] = useState<boolean>(false);
  const [requireMinigameStory, setRequireMinigameStory] = useState<boolean>(false);

  const [selectedSchaleId, setSelectedSchaleId] = useState<number>(
    EVENTS_CATALOG[1]?.schaleId || EVENTS_CATALOG[0]?.schaleId || 801
  );
  const [activeSectionTab, setActiveSectionTab] = useState<
    "all" | "ストーリー本編" | "後日談" | "ミニゲームストーリー"
  >("all");

  // モーダル
  const [showMomoTalkWindow, setShowMomoTalkWindow] = useState<boolean>(false);
  const [loadingMomoTalk, setLoadingMomoTalk] = useState<boolean>(false);
  const [showBgmModal, setShowBgmModal] = useState<boolean>(false);

  useEffect(() => {
    const cached = getCachedDb();
    if (cached.passcode) {
      setPasscode(cached.passcode);
      if (cached.db) setDb(cached.db);
      setIsUnlocked(true);
      setLoading(false);
      return;
    }

    const savedPass = (localStorage.getItem("ba_story_passcode") || "").trim();
    if (savedPass) {
      setPasscode(savedPass);
      handleAuth(savedPass, true);
    } else {
      setIsUnlocked(false);
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAuth = async (codeToTry: string, isAutoInit = false) => {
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
    const status = await verifyPasscodeOnly(trimmedCode);
    if (status === "unauthorized") {
      setIsUnlocked(false);
      localStorage.removeItem("ba_story_passcode");
      if (!isAutoInit) {
        setAuthError("パスコードが正しくありません。");
      }
      setLoading(false);
      return;
    }
    if (status === "error") {
      setAuthError("サーバーとの通信に失敗しました。");
      setLoading(false);
      return;
    }
    setPasscode(trimmedCode);
    setIsUnlocked(true);
    setLoading(false);
  };

  const handleOpenMomoTalk = async () => {
    if (db) {
      setShowMomoTalkWindow(true);
      return;
    }
    setLoadingMomoTalk(true);
    const res = await loadStoryDatabaseWithCache(passcode);
    setLoadingMomoTalk(false);
    if (res.status === "ok" && res.db) {
      setDb(res.db);
      setShowMomoTalkWindow(true);
    }
  };

  const activeFilterCount = useMemo(() => {
    let c = 0;
    if (kindFilter !== "all") c++;
    if (statusFilter !== "all") c++;
    if (welfareFilter !== "all") c++;
    if (selectedMechanics.length > 0) c += selectedMechanics.length;
    if (selectedSchools.length > 0) c += selectedSchools.length;
    if (selectedYears.length > 0) c += selectedYears.length;
    if (requireAfterword) c++;
    if (requireMinigameStory) c++;
    return c;
  }, [
    kindFilter,
    statusFilter,
    welfareFilter,
    selectedMechanics,
    selectedSchools,
    selectedYears,
    requireAfterword,
    requireMinigameStory,
  ]);

  const resetAllFilters = () => {
    setKindFilter("all");
    setStatusFilter("all");
    setWelfareFilter("all");
    setSelectedMechanics([]);
    setSelectedSchools([]);
    setSelectedYears([]);
    setRequireAfterword(false);
    setRequireMinigameStory(false);
    setSearchQuery("");
  };

  // フィルタ＆検索演算子＆ソート済みイベント一覧
  const filteredEvents = useMemo(() => {
    const parsedQuery = parseSearchQuery(searchQuery);

    const list = EVENTS_CATALOG.filter((ev) => {
      // 1. 種別
      if (kindFilter === "event" && ev.kind !== "event") return false;
      if (kindFilter === "special" && ev.kind !== "special") return false;

      // 2. 開催ステータス
      if (statusFilter === "permanent" && !ev.permanentOpenJp) return false;
      if (
        statusFilter === "rerun_only" &&
        (!ev.rerunOpenJp || !!ev.permanentOpenJp)
      ) {
        return false;
      }
      if (
        statusFilter === "initial_only" &&
        (!!ev.rerunOpenJp || !!ev.permanentOpenJp)
      ) {
        return false;
      }

      // 3. 配布生徒有無
      if (welfareFilter === "yes" && !ev.welfareStudent) return false;
      if (welfareFilter === "no" && !!ev.welfareStudent) return false;

      // 4. イベント形式・ギミック
      if (selectedMechanics.length > 0) {
        const evMechs = ev.mechanics || [];
        if (mechanicsLogic === "AND") {
          if (!selectedMechanics.every((m) => evMechs.includes(m))) return false;
        } else {
          if (!selectedMechanics.some((m) => evMechs.includes(m))) return false;
        }
      }

      // 5. 関連学園（検索対象のメイン学園のみで判定）
      if (selectedSchools.length > 0) {
        const evSchools = ev.searchableSchools ?? ev.schools ?? [];
        if (!selectedSchools.some((s) => evSchools.includes(s))) return false;
      }

      // 6. 初回開催年
      if (selectedYears.length > 0) {
        if (!ev.releaseYear || !selectedYears.includes(ev.releaseYear)) {
          return false;
        }
      }

      // 7. 後日談・ミニゲームストーリー有無
      if (requireAfterword && !ev.hasAfterword) return false;
      if (requireMinigameStory && !ev.hasMinigameStory) return false;

      // 8. 検索演算子クエリ
      if (parsedQuery.length > 0) {
        const eps = EPISODE_INDEX[String(ev.schaleId)] || [];
        const charNames = Array.from(
          new Set(eps.flatMap((ep) => (ep.c || []).map(([sp]) => sp)))
        );
        const bgmNames = Array.from(
          new Set(eps.map((ep) => ep.bgm).filter(Boolean) as string[])
        );
        const epTitles = eps.map((ep) => ep.t).join(" ");
        const welfareName = ev.welfareStudent?.name || "";
        const mechsStr = (ev.mechanics || []).join(" ");
        const searchableSchools = ev.searchableSchools ?? ev.schools ?? [];
        const schoolsStr = searchableSchools.join(" ");

        const searchableText = [
          ev.name,
          ev.fullTitle,
          String(ev.schaleId),
          ev.storyEventId ? String(ev.storyEventId) : "",
          welfareName,
          mechsStr,
          schoolsStr,
          String(ev.releaseYear || ""),
          charNames.join(" "),
          bgmNames.join(" "),
          epTitles,
        ].join(" ");

        const matched = matchesParsedQuery(parsedQuery, {
          text: searchableText,
          fields: {
            id: ev.schaleId,
            eventid: ev.storyEventId ?? ev.schaleId,
            year: ev.releaseYear,
            年: ev.releaseYear,
            school: searchableSchools,
            学園: searchableSchools,
            type: ev.mechanics || [],
            format: ev.mechanics || [],
            形式: ev.mechanics || [],
            ギミック: ev.mechanics || [],
            welfare: welfareName || "なし",
            配布: welfareName || "なし",
            char: charNames,
            student: charNames,
            生徒: charNames,
            bgm: bgmNames,
          },
        });
        if (!matched) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      const diff = a.orderIndex - b.orderIndex;
      return sortOrder === "asc" ? diff : -diff;
    });
  }, [
    searchQuery,
    sortOrder,
    kindFilter,
    statusFilter,
    welfareFilter,
    selectedMechanics,
    mechanicsLogic,
    selectedSchools,
    selectedYears,
    requireAfterword,
    requireMinigameStory,
  ]);

  const selectedEvent = useMemo(() => {
    return (
      filteredEvents.find((e) => e.schaleId === selectedSchaleId) ||
      EVENTS_CATALOG.find((e) => e.schaleId === selectedSchaleId) ||
      filteredEvents[0] ||
      EVENTS_CATALOG[0]
    );
  }, [selectedSchaleId, filteredEvents]);

  const selectedEpisodes = useMemo(() => {
    if (!selectedEvent) return [];
    return EPISODE_INDEX[String(selectedEvent.schaleId)] || [];
  }, [selectedEvent]);

  const groupedEpisodes = useMemo(() => {
    const main: CompactEpisodeMeta[] = [];
    const afterword: CompactEpisodeMeta[] = [];
    const minigame: CompactEpisodeMeta[] = [];

    for (const ep of selectedEpisodes) {
      if (ep.ch === "後日談") {
        afterword.push(ep);
      } else if (ep.ch === "ミニゲームストーリー") {
        minigame.push(ep);
      } else {
        main.push(ep);
      }
    }
    return { main, afterword, minigame };
  }, [selectedEpisodes]);

  const handleOpenEpisode = (epId: string) => {
    router.push(`/story?ep=${encodeURIComponent(epId)}`);
  };

  const toggleMechanic = (m: string) => {
    setSelectedMechanics((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]
    );
  };

  const toggleSchool = (s: string) => {
    setSelectedSchools((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]
    );
  };

  const toggleYear = (y: number) => {
    setSelectedYears((prev) =>
      prev.includes(y) ? prev.filter((x) => x !== y) : [...prev, y]
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#dce5ee] text-slate-600">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-[#428bca] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium">データを読み込み中...</p>
        </div>
      </div>
    );
  }

  if (!isUnlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#e8f1f8] via-[#f4f8fb] to-[#dbe9f6] p-4">
        <div className="w-full max-w-md bg-white/95 backdrop-blur rounded-2xl shadow-xl border border-sky-100 p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-xl bg-[#428bca] flex items-center justify-center text-white shadow-sm">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-800">
                Personal Workspace
              </h1>
              <p className="text-xs text-slate-500">
                非公開ワークスペース（パスコード保護）
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAuth(inputPasscode, false);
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
      {/* 上部ナビゲーションバー */}
      <header className="sticky top-0 z-30 bg-[#e6ecf2]/95 backdrop-blur border-b border-slate-300/90 shadow-2xs">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 min-h-14 py-1.5 flex flex-wrap items-center justify-between gap-2">
          {/* 左：ロゴ ＆ ページ切替ナビゲーション */}
          <div className="flex items-center gap-2 sm:gap-4">
            <Link href="/" className="flex items-center gap-2 group">
              <div className="w-8 h-8 rounded-lg overflow-hidden shadow-xs border border-slate-200/70 flex-shrink-0 group-hover:ring-2 group-hover:ring-sky-300 transition-all">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/app-icon.png"
                  alt="BA"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="hidden sm:block">
                <div className="font-bold text-slate-800 text-sm leading-tight">
                  ブルアカ 総合ヘルパー
                </div>
                <div className="text-[10px] text-sky-700 font-semibold tracking-wider uppercase">
                  SCHALE ALL-AROUND HELPER
                </div>
              </div>
            </Link>

            <nav className="flex items-center gap-1">
              <Link
                href="/"
                className="px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold text-slate-700 hover:bg-white/70 transition-colors flex items-center gap-1"
              >
                <Home className="w-4 h-4 text-slate-600" />
                <span className="hidden sm:inline">ホーム</span>
              </Link>
              <Link
                href="/story"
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
              <Link
                href="/students"
                className="px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold text-slate-700 hover:bg-white/70 transition-colors flex items-center gap-1.5"
              >
                <Users className="w-4 h-4 text-slate-600" />
                <span>生徒一覧</span>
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
              disabled={loadingMomoTalk}
              onClick={handleOpenMomoTalk}
              className="bg-[#f58a9b] hover:bg-[#ec7387] text-white text-xs font-black px-3 py-1.5 rounded-lg flex items-center gap-1.5 shadow-2xs transition-colors disabled:opacity-60"
              title="MomoTalk一覧ウィンドウを開く"
            >
              <Heart className="w-3.5 h-3.5 fill-current" />
              <span className="hidden sm:inline">
                {loadingMomoTalk ? "読込中..." : "MomoTalk"}
              </span>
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

      {/* メイン2ペインレイアウト */}
      <main className="max-w-[1440px] w-full mx-auto flex-1 flex flex-col lg:flex-row items-start gap-5 px-3 sm:px-6 py-4">
        {/* ============================================================ */}
        {/* 左ペイン：イベント一覧カードパネル（検索演算子＋詳細絞り込み対応） */}
        {/* ============================================================ */}
        <section className="w-full lg:w-[510px] xl:w-[550px] flex-shrink-0 bg-[#dde5ed]/95 rounded-xl border border-slate-300/90 p-3.5 shadow-xs">
          {/* 検索バー・詳細フィルター開閉・並び替えボタン */}
          <div className="flex items-center gap-1.5 mb-2">
            <div className="flex-1 flex items-center bg-[#f2f5f8] focus-within:bg-white border border-slate-300/80 rounded-full px-3.5 py-2 shadow-2xs transition-colors">
              <Search className="w-4 h-4 text-slate-400 mr-2 flex-shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="検索（例: 水着 OR 温泉 -トリニティ / 形式:ボックス）"
                className="bg-transparent text-xs sm:text-sm w-full outline-none text-slate-800 placeholder:text-slate-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="text-slate-400 hover:text-slate-600 mr-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowSearchHelp((v) => !v)}
                className={`text-slate-400 hover:text-[#428bca] transition-colors ${
                  showSearchHelp ? "text-[#428bca]" : ""
                }`}
                title="検索演算子の使い方"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            </div>

            {/* 詳細フィルター開閉ボタン */}
            <button
              type="button"
              onClick={() => setShowFilterDrawer((v) => !v)}
              className={`h-9 px-3 rounded-full border flex items-center justify-center gap-1 text-xs font-bold shadow-2xs transition-colors flex-shrink-0 ${
                showFilterDrawer || activeFilterCount > 0
                  ? "bg-[#428bca] border-[#428bca] text-white"
                  : "bg-[#f2f5f8] hover:bg-white border-slate-300/80 text-slate-700"
              }`}
              title="詳細絞り込みを開く"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">絞り込み</span>
              {activeFilterCount > 0 && (
                <span className="bg-white text-[#428bca] text-[10px] font-black px-1.5 py-0.1 rounded-full">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {/* 並び替えボタン */}
            <button
              type="button"
              onClick={() => setSortOrder((s) => (s === "asc" ? "desc" : "asc"))}
              className="h-9 px-3 rounded-full bg-[#f2f5f8] hover:bg-white border border-slate-300/80 text-slate-700 flex items-center justify-center gap-1 text-xs font-bold shadow-2xs transition-colors flex-shrink-0"
              title={
                sortOrder === "asc"
                  ? "現在：実装順（クリックで最新順へ）"
                  : "現在：最新順（クリックで実装順へ）"
              }
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {sortOrder === "asc" ? "実装順" : "最新順"}
              </span>
            </button>
          </div>

          {/* 検索演算子ヘルプ */}
          {showSearchHelp && (
            <div className="mb-2.5 p-3 rounded-xl bg-white border border-sky-200 text-[11px] text-slate-700 space-y-1.5 shadow-xs">
              <div className="flex items-center justify-between font-bold text-[#1e3a5f]">
                <span>🔍 使える検索演算子・コマンド一覧</span>
                <button
                  type="button"
                  onClick={() => setShowSearchHelp(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[10.5px]">
                <div>
                  <code className="bg-slate-100 px-1 rounded font-mono">A B</code>{" "}
                  : AND検索（両方含む）
                </div>
                <div>
                  <code className="bg-slate-100 px-1 rounded font-mono">
                    A OR B
                  </code>{" "}
                  / <code className="bg-slate-100 px-1 rounded font-mono">A | B</code>{" "}
                  : OR検索
                </div>
                <div>
                  <code className="bg-slate-100 px-1 rounded font-mono">-除外語</code>{" "}
                  : NOT検索（指定語を除外）
                </div>
                <div>
                  <code className="bg-slate-100 px-1 rounded font-mono">
                    year&gt;=2024
                  </code>{" "}
                  : 開催年比較（=, &gt;=, &lt;=）
                </div>
                <div>
                  <code className="bg-slate-100 px-1 rounded font-mono">
                    形式:ボックス
                  </code>{" "}
                  : ギミック指定
                </div>
                <div>
                  <code className="bg-slate-100 px-1 rounded font-mono">
                    学園:ゲヘナ
                  </code>{" "}
                  / <code className="bg-slate-100 px-1 rounded font-mono">生徒:ヒナ</code>{" "}
                  / <code className="bg-slate-100 px-1 rounded font-mono">配布:フブキ</code>
                </div>
              </div>
            </div>
          )}

          {/* 詳細絞り込みパネル */}
          {showFilterDrawer && (
            <div className="mb-3 p-3.5 rounded-xl bg-white/95 border border-slate-300/90 shadow-sm space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="font-black text-slate-800 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#428bca]" />
                  イベント詳細絞り込み
                </span>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="text-[11px] font-bold text-red-600 hover:underline flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    条件をすべてクリア
                  </button>
                )}
              </div>

              {/* 1. 種別 ＆ 開催状態 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <div className="text-[10.5px] font-bold text-slate-500 mb-1">
                    イベント種別
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {[
                      { k: "all", l: "すべて" },
                      { k: "event", l: "通常イベント" },
                      { k: "special", l: "特殊作戦" },
                    ].map((o) => (
                      <button
                        key={o.k}
                        type="button"
                        onClick={() =>
                          setKindFilter(o.k as "all" | "event" | "special")
                        }
                        className={`px-2 py-1 rounded-md text-[11px] font-bold ${
                          kindFilter === o.k
                            ? "bg-[#428bca] text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {o.l}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[10.5px] font-bold text-slate-500 mb-1">
                    開催・常設ステータス
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {[
                      { k: "all", l: "すべて" },
                      { k: "permanent", l: "常設済" },
                      { k: "rerun_only", l: "復刻済(未常設)" },
                      { k: "initial_only", l: "初回のみ" },
                    ].map((o) => (
                      <button
                        key={o.k}
                        type="button"
                        onClick={() =>
                          setStatusFilter(
                            o.k as
                              | "all"
                              | "permanent"
                              | "rerun_only"
                              | "initial_only"
                          )
                        }
                        className={`px-2 py-1 rounded-md text-[11px] font-bold ${
                          statusFilter === o.k
                            ? "bg-[#428bca] text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {o.l}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 2. イベント形式・ミニゲーム方式（複数選択・AND/OR切替） */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10.5px] font-bold text-slate-500">
                    イベント形式・ミニゲーム方式（複数選択可）
                  </span>
                  <div className="flex items-center gap-1 bg-slate-100 rounded-md p-0.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setMechanicsLogic("OR")}
                      className={`px-1.5 py-0.5 rounded ${
                        mechanicsLogic === "OR"
                          ? "bg-white text-[#428bca] shadow-2xs"
                          : "text-slate-500"
                      }`}
                    >
                      OR (どれか)
                    </button>
                    <button
                      type="button"
                      onClick={() => setMechanicsLogic("AND")}
                      className={`px-1.5 py-0.5 rounded ${
                        mechanicsLogic === "AND"
                          ? "bg-white text-[#428bca] shadow-2xs"
                          : "text-slate-500"
                      }`}
                    >
                      AND (すべて)
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {ALL_MECHANICS.map((m) => {
                    const active = selectedMechanics.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleMechanic(m)}
                        className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors ${
                          active
                            ? "bg-indigo-600 text-white shadow-2xs"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. 配布生徒 ＆ 追加ストーリー有無 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <div className="text-[10.5px] font-bold text-slate-500 mb-1">
                    配布生徒の有無
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {[
                      { k: "all", l: "すべて" },
                      { k: "yes", l: "配布生徒あり" },
                      { k: "no", l: "配布生徒なし" },
                    ].map((o) => (
                      <button
                        key={o.k}
                        type="button"
                        onClick={() =>
                          setWelfareFilter(o.k as "all" | "yes" | "no")
                        }
                        className={`px-2 py-1 rounded-md text-[11px] font-bold ${
                          welfareFilter === o.k
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {o.l}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[10.5px] font-bold text-slate-500 mb-1">
                    追加ストーリー収録
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => setRequireAfterword((v) => !v)}
                      className={`px-2 py-1 rounded-md text-[11px] font-bold ${
                        requireAfterword
                          ? "bg-amber-500 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      後日談あり
                    </button>
                    <button
                      type="button"
                      onClick={() => setRequireMinigameStory((v) => !v)}
                      className={`px-2 py-1 rounded-md text-[11px] font-bold ${
                        requireMinigameStory
                          ? "bg-purple-600 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      ミニゲームストーリーあり
                    </button>
                  </div>
                </div>
              </div>

              {/* 4. 関連学園 */}
              <div>
                <div className="text-[10.5px] font-bold text-slate-500 mb-1">
                  関連学園（登場生徒の所属学園）
                </div>
                <div className="flex flex-wrap gap-1">
                  {ALL_SCHOOLS.map((s) => {
                    const active = selectedSchools.includes(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => toggleSchool(s)}
                        className={`px-2 py-1 rounded-md text-[11px] font-bold ${
                          active
                            ? "bg-sky-600 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 5. 初回開催年 */}
              <div>
                <div className="text-[10.5px] font-bold text-slate-500 mb-1">
                  初回開催年（日本版）
                </div>
                <div className="flex flex-wrap gap-1">
                  {ALL_YEARS.map((y) => {
                    const active = selectedYears.includes(y);
                    return (
                      <button
                        key={y}
                        type="button"
                        onClick={() => toggleYear(y)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
                          active
                            ? "bg-slate-800 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {y}年
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* クイック絞り込みバー（常時表示） */}
          <div className="flex items-center justify-between gap-1.5 mb-3 overflow-x-auto pb-0.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={resetAllFilters}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors ${
                  activeFilterCount === 0
                    ? "bg-[#428bca] text-white shadow-2xs"
                    : "bg-white/75 text-slate-600 hover:bg-white"
                }`}
              >
                すべて ({EVENTS_CATALOG.length})
              </button>
              <button
                type="button"
                onClick={() =>
                  setStatusFilter((s) =>
                    s === "permanent" ? "all" : "permanent"
                  )
                }
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors ${
                  statusFilter === "permanent"
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "bg-white/75 text-slate-600 hover:bg-white"
                }`}
              >
                常設アーカイブ
              </button>
              <button
                type="button"
                onClick={() =>
                  setWelfareFilter((w) => (w === "yes" ? "all" : "yes"))
                }
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors ${
                  welfareFilter === "yes"
                    ? "bg-amber-500 text-white shadow-2xs"
                    : "bg-white/75 text-slate-600 hover:bg-white"
                }`}
              >
                配布生徒あり
              </button>
              <button
                type="button"
                onClick={() => toggleMechanic("ボックスガチャ")}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors ${
                  selectedMechanics.includes("ボックスガチャ")
                    ? "bg-indigo-600 text-white shadow-2xs"
                    : "bg-white/75 text-slate-600 hover:bg-white"
                }`}
              >
                ボックス
              </button>
              <button
                type="button"
                onClick={() => toggleMechanic("ミニゲーム")}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors ${
                  selectedMechanics.includes("ミニゲーム")
                    ? "bg-indigo-600 text-white shadow-2xs"
                    : "bg-white/75 text-slate-600 hover:bg-white"
                }`}
              >
                ミニゲーム
              </button>
            </div>
            <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
              {filteredEvents.length}件
            </span>
          </div>

          {/* 3列イベントバナーカードグリッド */}
          {filteredEvents.length === 0 ? (
            <div className="p-8 text-center bg-white/70 rounded-xl border border-dashed border-slate-300 space-y-2">
              <p className="text-xs font-bold text-slate-600">
                条件に一致するイベントが見つかりませんでした。
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-xs font-bold text-[#428bca] hover:underline"
              >
                絞り込み条件をリセットする
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[calc(100vh-220px)] overflow-y-auto pr-1">
              {filteredEvents.map((ev) => {
                const isSelected = selectedEvent?.schaleId === ev.schaleId;
                const epCount = (EPISODE_INDEX[String(ev.schaleId)] || []).length;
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
                      {ev.welfareStudent && (
                        <span
                          className="absolute bottom-1 left-1 w-5 h-5 rounded-full border border-white overflow-hidden bg-slate-800 shadow"
                          title={`配布生徒: ${ev.welfareStudent.name}`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={getAvatarUrlByCharId(ev.welfareStudent.id)}
                            alt={ev.welfareStudent.name}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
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
          )}
        </section>

        {/* ============================================================ */}
        {/* 右ペイン：選択中のイベント詳細・開催スケジュール・各話リスト */}
        {/* ============================================================ */}
        <section ref={detailRef} className="flex-1 min-w-0 w-full">
          {selectedEvent && (
            <div className="bg-white/95 rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
              {/* イベントヒーローヘッダー */}
              <div className="relative min-h-[190px] sm:min-h-[220px] bg-slate-800 overflow-hidden flex flex-col justify-end p-5 sm:p-6">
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
                      {selectedEvent.schools?.map((sch) => {
                        const isSearchable = (
                          selectedEvent.searchableSchools ??
                          selectedEvent.schools ??
                          []
                        ).includes(sch);
                        return (
                          <span
                            key={sch}
                            title={
                              isSearchable
                                ? `メイン関連学園: ${sch}（学園検索・絞り込みの対象）`
                                : `サブ登場学園: ${sch}（学園検索・絞り込みの対象外）`
                            }
                            className={
                              isSearchable
                                ? "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-white text-sky-900 ring-2 ring-sky-400/90 shadow-xs"
                                : "text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-white/10 text-white/55 border border-white/15 backdrop-blur-xs"
                            }
                          >
                            {sch}
                          </span>
                        );
                      })}
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white/15 text-sky-100 backdrop-blur-xs">
                        全 {selectedEpisodes.length} 話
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

                    {/* ギミック・配布生徒バッジ行 */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {selectedEvent.welfareStudent && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400/95 text-slate-950 text-[11px] font-black shadow-2xs">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={getAvatarUrlByCharId(
                              selectedEvent.welfareStudent.id
                            )}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-4 h-4 rounded-full object-cover bg-white"
                          />
                          <Gift className="w-3 h-3" />
                          配布: {selectedEvent.welfareStudent.name}
                        </span>
                      )}
                      {selectedEvent.mechanics?.map((m) => (
                        <span
                          key={m}
                          className="text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-indigo-500/80 text-white backdrop-blur-xs"
                        >
                          {m}
                        </span>
                      ))}
                    </div>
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
                  <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300">
                    <p className="text-xs font-bold text-slate-500">
                      このイベントにはストーリーエピソードがありません（ミニゲームまたは任務のみのイベントです）。
                    </p>
                  </div>
                ) : (
                  [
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
                          {sec.episodes.map((ep) => (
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
                                    {ep.no}
                                  </span>
                                  <span className="text-sm font-bold text-slate-800 group-hover:text-[#1e3a5f] truncate">
                                    {ep.t}
                                  </span>
                                  {ep.bgm && (
                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 flex items-center gap-1">
                                      <Music className="w-2.5 h-2.5 text-sky-600" />
                                      {ep.bgm}
                                    </span>
                                  )}
                                </div>

                                {ep.p && (
                                  <p className="text-xs text-slate-500 line-clamp-1">
                                    {ep.p}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center justify-between sm:justify-end gap-3 flex-shrink-0">
                                {/* 登場生徒の公式アイコン一覧 */}
                                {ep.c && ep.c.length > 0 && (
                                  <div className="flex items-center -space-x-1.5">
                                    {ep.c.map(([sp, cid]) => (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        key={`${sp}-${cid}`}
                                        src={getAvatarUrlByCharId(cid)}
                                        alt={sp}
                                        title={sp}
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
                          ))}
                        </div>
                      </div>
                    ))
                )}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* MomoTalk専用ウィンドウモーダル */}
      {showMomoTalkWindow && db && (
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

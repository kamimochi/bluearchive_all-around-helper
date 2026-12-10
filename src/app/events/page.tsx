"use client";

import React, { useState, useEffect, useMemo, useRef, useDeferredValue } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { StoryDatabase } from "@/types/story";
import eventsCatalogRaw from "@/lib/eventsCatalog.json";
import { parseSearchQuery, matchesParsedQuery } from "@/lib/searchQueryParser";
import { fetchCachedJson } from "@/lib/clientDataCache";
import {
  getCachedDb,
  loadStoryDatabaseWithCache,
} from "@/lib/clientDbCache";
import { SchaleHeader } from "@/components/SchaleHeader";
import { safeGetItem } from "@/lib/safeStorage";

const MomoTalkWindowModal = dynamic(
  () => import("@/components/MomoTalkView").then((m) => m.MomoTalkWindowModal),
  { ssr: false }
);
import { BgmJukeboxModal } from "@/components/GlobalBgmJukeboxProvider";
const ScheduleCalendarView = dynamic(
  () => import("@/components/schedule/ScheduleCalendarView"),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
        <div className="w-7 h-7 border-3 border-sky-500 border-t-transparent rounded-full animate-spin" />
        <span>スケジュールを読み込み中...</span>
      </div>
    ),
  }
);
const GachaHistoryView = dynamic(
  () => import("@/components/schedule/GachaHistoryView"),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
        <div className="w-7 h-7 border-3 border-sky-500 border-t-transparent rounded-full animate-spin" />
        <span>ガチャ履歴を読み込み中...</span>
      </div>
    ),
  }
);
const CustomScheduleManager = dynamic(
  () => import("@/components/schedule/CustomScheduleManager"),
  { ssr: false }
);
import {
  fetchScheduleCatalog,
  loadCustomSchedules,
  saveCustomSchedules,
} from "@/lib/scheduleHelpers";
import { fetchStudentBirthdays } from "@/lib/birthdayHelpers";
import { toR2AssetUrl } from "@/lib/r2Assets";
import type { ScheduleCatalogData, ScheduleItem } from "@/types/schedule";
import {
  Home,
  Search,
  Calendar,
  CalendarDays,
  BookOpen,
  Play,
  ArrowUpDown,
  Sparkles,
  Clock,
  CheckCircle2,
  Music,
  Heart,
  ChevronRight,
  Folder,
  X,
  SlidersHorizontal,
  HelpCircle,
  RotateCcw,
  Gift,
  Users,
  Edit3,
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
  episodeCount?: number;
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

let cachedEpisodeIndex: Record<string, CompactEpisodeMeta[]> | null = null;
let episodeIndexPromise: Promise<Record<string, CompactEpisodeMeta[]> | null> | null =
  null;

async function fetchEventsEpisodeIndex(): Promise<Record<
  string,
  CompactEpisodeMeta[]
> | null> {
  if (cachedEpisodeIndex) return cachedEpisodeIndex;
  if (!episodeIndexPromise) {
    episodeIndexPromise = fetchCachedJson<Record<string, CompactEpisodeMeta[]>>(
      "/data/eventsEpisodeIndex.json"
    )
      .then((data) => {
        if (data && typeof data === "object") {
          cachedEpisodeIndex = data;
          return data;
        }
        episodeIndexPromise = null;
        return null;
      })
      .catch(() => {
        episodeIndexPromise = null;
        return null;
      });
  }
  return episodeIndexPromise;
}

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
  return toR2AssetUrl(`https://schaledb.com/images/student/icon/${charId}.webp`);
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
  const [senseiName, setSenseiName] = useState<string>("先生");
  const [db, setDb] = useState<StoryDatabase | null>(null);

  // 左ペイン：検索・ソート・詳細フィルター
  const [searchQuery, setSearchQuery] = useState<string>("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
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

  // モーダル・ビューモード（アーカイブ / カレンダー / ガチャ履歴 / マイ予定）
  const [viewMode, setViewMode] = useState<
    "archive" | "calendar" | "gacha" | "memo"
  >("archive");
  const [scheduleCatalogItems, setScheduleCatalogItems] = useState<
    ScheduleItem[]
  >([]);
  const [loadingSchedule, setLoadingSchedule] = useState<boolean>(false);
  const [episodeIndex, setEpisodeIndex] = useState<Record<
    string,
    CompactEpisodeMeta[]
  > | null>(null);
  const [loadingEpisodeIndex, setLoadingEpisodeIndex] = useState<boolean>(false);
  const [customSchedules, setCustomSchedules] = useState<ScheduleItem[]>([]);
  const [memoInitialDate, setMemoInitialDate] = useState<string | undefined>(
    undefined
  );
  const [showMomoTalkWindow, setShowMomoTalkWindow] = useState<boolean>(false);
  const [loadingMomoTalk, setLoadingMomoTalk] = useState<boolean>(false);
  const [showBgmModal, setShowBgmModal] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const v = params.get("view");
      if (v === "calendar" || v === "gacha" || v === "memo" || v === "archive") {
        setViewMode(v);
      }
      const eid = Number(params.get("eventId"));
      if (eid && EVENTS_CATALOG.some((e) => e.schaleId === eid)) {
        setSelectedSchaleId(eid);
      }
      setCustomSchedules(loadCustomSchedules());
    }

    const savedSensei = safeGetItem("ba_story_sensei_name");
    if (savedSensei) {
      setSenseiName(savedSensei);
    }

    const cached = getCachedDb();
    if (cached.passcode) {
      setPasscode(cached.passcode);
    } else {
      const savedPass = (safeGetItem("ba_story_passcode") || "").trim();
      if (savedPass) setPasscode(savedPass);
    }
    if (cached.db) {
      setDb(cached.db);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    } else if (res.message) {
      alert(res.message);
    }
  };

  useEffect(() => {
    if (scheduleCatalogItems.length > 0) return;
    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | undefined;
    const loadSchedule = () => {
      if (cancelled) return;
      setLoadingSchedule(true);
      void fetchStudentBirthdays();
      fetchScheduleCatalog()
        .then((data: ScheduleCatalogData | null) => {
          if (!cancelled && data?.items) {
            setScheduleCatalogItems(data.items);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoadingSchedule(false);
        });
    };

    loadSchedule();
    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
    };
  }, [viewMode, scheduleCatalogItems.length]);

  useEffect(() => {
    if (episodeIndex !== null) return;
    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | undefined;
    const loadEpIndex = () => {
      if (cancelled) return;
      setLoadingEpisodeIndex(true);
      fetchEventsEpisodeIndex()
        .then((data) => {
          if (!cancelled && data) {
            setEpisodeIndex(data);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoadingEpisodeIndex(false);
        });
    };

    if (viewMode === "archive") {
      loadEpIndex();
    } else {
      timerId = setTimeout(loadEpIndex, 1200);
    }
    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
    };
  }, [viewMode, episodeIndex]);

  const handleChangeView = (
    nextView: "archive" | "calendar" | "gacha" | "memo"
  ) => {
    setViewMode(nextView);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (nextView === "archive") url.searchParams.delete("view");
      else url.searchParams.set("view", nextView);
      window.history.replaceState({}, "", url.toString());
    }
  };

  const handleUpdateCustomSchedules = (next: ScheduleItem[]) => {
    setCustomSchedules(next);
    saveCustomSchedules(next);
  };

  const allScheduleItems = useMemo(
    () => [...customSchedules, ...scheduleCatalogItems],
    [customSchedules, scheduleCatalogItems]
  );

  const gachaScheduleItems = useMemo(
    () => scheduleCatalogItems.filter((i) => i.category === "gacha"),
    [scheduleCatalogItems]
  );

  const pickupsByEventId = useMemo(() => {
    const map = new Map<number, { id: number; name: string }[]>();
    const sorted = [...gachaScheduleItems].sort(
      (a, b) => Number(Boolean(a.isRerun)) - Number(Boolean(b.isRerun)) || a.startAt - b.startAt
    );
    for (const g of sorted) {
      if (!g.eventSchaleId || !g.students?.length) continue;
      let list = map.get(g.eventSchaleId);
      if (!list) {
        list = [];
        map.set(g.eventSchaleId, list);
      }
      for (const st of g.students) {
        if (!list.some((x) => x.id === st.id)) {
          list.push({ id: st.id, name: st.name });
        }
      }
    }
    return map;
  }, [gachaScheduleItems]);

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
    const parsedQuery = parseSearchQuery(deferredSearchQuery);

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
        const eps = (episodeIndex && episodeIndex[String(ev.schaleId)]) || [];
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
    deferredSearchQuery,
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
    episodeIndex,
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
    if (!selectedEvent || !episodeIndex) return [];
    return episodeIndex[String(selectedEvent.schaleId)] || [];
  }, [selectedEvent, episodeIndex]);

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

  return (
    <div className="min-h-screen flex flex-col">
      {/* 上部シャーレ端末ナビゲーションバー */}
      <SchaleHeader
        activePage="events"
        extraRight={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowBgmModal(true)}
              className="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200/80 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              title="BGMジュークボックスを開く"
            >
              <Music className="w-3.5 h-3.5 text-[#00aeef]" />
              <span className="hidden sm:inline">BGM</span>
            </button>

            <button
              type="button"
              disabled={loadingMomoTalk}
              onClick={handleOpenMomoTalk}
              className="bg-[#f58a9b] hover:bg-[#ec7387] text-white text-xs font-bold px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 transition shadow-2xs cursor-pointer disabled:opacity-60"
              title="MomoTalk一覧ウィンドウを開く"
            >
              <Heart className="w-3.5 h-3.5 fill-current" />
              <span className="hidden sm:inline">
                {loadingMomoTalk ? "読込中..." : "MomoTalk"}
              </span>
            </button>
          </div>
        }
      />

      {/* サブモード切替バー（イベント一覧 / カレンダー / ガチャ履歴 / マイ予定メモ） */}
      <div className="bg-white/90 border-b border-sky-200/75 px-3 sm:px-6">
        <div className="max-w-[1540px] mx-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar py-2">
          {(
            [
              {
                key: "archive",
                label: "イベントアーカイブ",
                icon: BookOpen,
                badge: `${EVENTS_CATALOG.length}`,
              },
              {
                key: "calendar",
                label: "スケジュール・タイムライン",
                icon: CalendarDays,
                badge:
                  allScheduleItems.length > 0
                    ? `${allScheduleItems.length}`
                    : undefined,
              },
              {
                key: "gacha",
                label: "ガチャ履歴・復刻トラッカー",
                icon: Sparkles,
                badge:
                  gachaScheduleItems.length > 0
                    ? `${gachaScheduleItems.length}`
                    : undefined,
              },
              {
                key: "memo",
                label: "マイ予定メモ",
                icon: Edit3,
                badge:
                  customSchedules.length > 0
                    ? `${customSchedules.length}`
                    : undefined,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = viewMode === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleChangeView(tab.key)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                  active
                    ? "bg-[#00aeef] text-white shadow-2xs"
                    : "text-slate-600 hover:bg-sky-50 hover:text-sky-800"
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 ${active ? "text-white" : "text-sky-400"}`}
                />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      active
                        ? "bg-white/25 text-white"
                        : "bg-sky-50 text-sky-700"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {viewMode !== "archive" ? (
        <main className="max-w-[1540px] w-full mx-auto flex-1 px-3 sm:px-6 py-4 sm:py-5">
          {loadingSchedule && scheduleCatalogItems.length === 0 && viewMode !== "memo" ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
              <div className="w-7 h-7 border-3 border-sky-500 border-t-transparent rounded-full animate-spin" />
              <span>スケジュール・ガチャ履歴データを読み込み中...</span>
            </div>
          ) : viewMode === "calendar" ? (
            <ScheduleCalendarView
              items={allScheduleItems}
              onOpenEventArchive={(eventSchaleId) => {
                setSelectedSchaleId(eventSchaleId);
                setActiveSectionTab("all");
                handleChangeView("archive");
              }}
              onQuickAddMemo={(dateKey) => {
                setMemoInitialDate(dateKey);
                handleChangeView("memo");
              }}
            />
          ) : viewMode === "gacha" ? (
            <GachaHistoryView
              gachaItems={gachaScheduleItems}
              onOpenEventArchive={(eventSchaleId) => {
                setSelectedSchaleId(eventSchaleId);
                setActiveSectionTab("all");
                handleChangeView("archive");
              }}
            />
          ) : (
            <CustomScheduleManager
              items={customSchedules}
              onChange={handleUpdateCustomSchedules}
              initialDateKey={memoInitialDate}
            />
          )}
        </main>
      ) : (
        /* メイン2ペインレイアウト（イベントアーカイブ） */
        <main className="max-w-[1540px] w-full mx-auto flex-1 flex flex-col lg:flex-row items-start gap-5 px-3 sm:px-6 py-4">
        {/* ============================================================ */}
        {/* 左ペイン：イベント一覧カードパネル（検索演算子＋詳細絞り込み対応） */}
        {/* ============================================================ */}
        <section className="w-full lg:w-[510px] xl:w-[550px] flex-shrink-0 bg-white/95 rounded-2xl border-t-2 border-t-[#00aeef] border border-slate-200/90 p-3.5 shadow-sm">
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
                const epCount =
                  episodeIndex?.[String(ev.schaleId)]?.length ??
                  ev.episodeCount ??
                  0;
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
                        src={toR2AssetUrl(ev.bgImageUrl)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 brightness-95"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-black/10" />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={toR2AssetUrl(ev.logoImageUrl)}
                        alt={ev.name}
                        loading="lazy"
                        decoding="async"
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
                            decoding="async"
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
                  src={toR2AssetUrl(selectedEvent.bgImageUrl)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover scale-105 blur-[1px] brightness-75"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-900/65 to-slate-900/30" />

                <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-2 max-w-xl">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                          selectedEvent.kind === "special"
                            ? "bg-amber-400/90 text-slate-950"
                            : "bg-sky-400/90 text-slate-950"
                        }`}
                      >
                        {selectedEvent.kind === "special"
                          ? "特殊作戦"
                          : "イベント"}
                      </span>
                      {selectedEvent.permanentOpenJp && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-400/90 text-slate-950 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          常設化済み
                        </span>
                      )}
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white/15 text-sky-100 backdrop-blur-xs">
                        全 {selectedEpisodes.length || selectedEvent.episodeCount || 0} 話
                      </span>
                    </div>

                    {/* ロゴ画像 */}
                    <div className="h-14 sm:h-18 flex items-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={toR2AssetUrl(selectedEvent.logoImageUrl)}
                        alt={selectedEvent.fullTitle}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="max-h-full max-w-[260px] sm:max-w-[320px] object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)]"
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
                      常設化
                    </div>
                    <div className="font-bold text-slate-700">
                      {selectedEvent.permanentOpenJp
                        ? `${formatUnixDate(selectedEvent.permanentOpenJp)}〜 常設`
                        : "未常設"}
                    </div>
                  </div>
                </div>
              </div>

              {/* 関連メタ情報バー（ヒーロー内から整理・移動） */}
              {(() => {
                const selectedEventPickups = pickupsByEventId.get(selectedEvent.schaleId) || [];
                if (
                  !selectedEvent.welfareStudent &&
                  selectedEventPickups.length === 0 &&
                  !(selectedEvent.schools && selectedEvent.schools.length > 0) &&
                  !(selectedEvent.mechanics && selectedEvent.mechanics.length > 0)
                ) {
                  return null;
                }
                return (
                <div className="px-5 py-2.5 bg-white border-b border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                  {selectedEvent.welfareStudent && (
                    <Link
                      href={`/students?id=${selectedEvent.welfareStudent.id}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-bold transition"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getAvatarUrlByCharId(
                          selectedEvent.welfareStudent.id
                        )}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-4 h-4 rounded-full object-cover bg-white"
                      />
                      <Gift className="w-3 h-3 text-amber-600" />
                      配布: {selectedEvent.welfareStudent.name}
                    </Link>
                  )}
                  {selectedEventPickups.map((st) => (
                    <Link
                      key={st.id}
                      href={`/students?id=${st.id}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 text-[11px] font-bold transition"
                      title={`${st.name} の生徒DBを開く`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getAvatarUrlByCharId(st.id)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-4 h-4 rounded-full object-cover bg-white"
                      />
                      <Sparkles className="w-3 h-3 text-sky-600" />
                      PU: {st.name}
                    </Link>
                  ))}
                  {selectedEvent.schools?.map((sch) => (
                    <span
                      key={sch}
                      className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold"
                    >
                      {sch}
                    </span>
                  ))}
                  {selectedEvent.mechanics?.map((m) => (
                    <span
                      key={m}
                      className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold"
                    >
                      {m}
                    </span>
                  ))}
                </div>
                );
              })()}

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
                    {loadingEpisodeIndex || episodeIndex === null ? (
                      <div className="inline-flex items-center gap-2 text-xs font-bold text-slate-500">
                        <div className="w-4 h-4 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
                        <span>エピソード一覧を読み込み中...</span>
                      </div>
                    ) : (
                      <p className="text-xs font-bold text-slate-500">
                        このイベントにはストーリーエピソードがありません（ミニゲームまたは任務のみのイベントです）。
                      </p>
                    )}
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
                                        decoding="async"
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
      )}

      {/* MomoTalk専用ウィンドウモーダル */}
      {showMomoTalkWindow && db && (
        <MomoTalkWindowModal
          episodes={db.episodes}
          characters={db.characters}
          senseiName={senseiName}
          onClose={() => setShowMomoTalkWindow(false)}
          onSelectEpisodeToRead={(epId) => {
            setShowMomoTalkWindow(false);
            handleOpenEpisode(epId);
          }}
        />
      )}

      {/* BGMジュークボックスモーダル */}
      {showBgmModal && (
        <BgmJukeboxModal
          open={showBgmModal}
          onClose={() => setShowBgmModal(false)}
        />
      )}
    </div>
  );
}

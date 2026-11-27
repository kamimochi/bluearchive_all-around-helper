"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import SchaleHeader from "@/components/SchaleHeader";
import { LabSubNav } from "@/components/lab/LabSubNav";
import { includesHiragana } from "@/lib/searchQueryParser";
import { fetchCachedJson, fetchCachedJsonStrict } from "@/lib/clientDataCache";
import { useGlobalBgmJukebox } from "@/components/GlobalBgmJukeboxProvider";
import type { ScheduleCatalogData, ScheduleItem } from "@/types/schedule";
import {
  fetchScheduleCatalog,
  getStudentIconUrl,
} from "@/lib/scheduleHelpers";
import { getFastThumbUrl, getWikiFileUrl, getWikiThumbUrl } from "@/lib/wikiImageUrl";
import { isArchivedUnreleasedNpc } from "@/lib/tierListHelpers";
import {
  ANNIVERSARY_MILESTONES,
  computeAnalyticsReport,
  MAIN_SCHOOLS,
  type AnalyticsPeriodFilter,
  type AnalyzedStudent,
  type AnniversaryMilestoneKey,
  type RawStudentForAnalytics,
  type SchoolStatRow,
} from "@/lib/analyticsEngine";
import {
  BarChart3,
  Calendar,
  ExternalLink,
  Flame,
  Layers,
  Loader2,
  Music,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from "lucide-react";

type AnalyticsTab =
  | "pace"
  | "schools"
  | "prediction"
  | "combat"
  | "costumes";
type BarStackMode = "type" | "availability" | "schoolGroup";

interface RawGalleryCharItem {
  id: string;
  uid: string;
  name: string;
  baseName: string;
  variant: string;
  category: "unimpl_outfit" | "unimpl_student" | string;
  affiliation: string;
  spritePrefix: string;
  spriteSep: string;
  expressions: string[];
  a?: number[];
}

interface UnimplStudentGroup {
  baseName: string;
  affiliation: string;
  variants: RawGalleryCharItem[];
  primarySprite: RawGalleryCharItem;
  totalAppearances: number;
  isSpecialEntity: boolean;
}

const SPECIAL_NPC_AFFILIATIONS = new Set([
  "ゲマトリア",
  "デカグラマトン",
  "シッテムの箱",
  "シャーレ（別世界）",
  "未使用データ",
]);
const SPECIAL_NPC_NAMES = new Set(["連邦生徒会長", "アロナ", "プラナ", "プレナパテス"]);

const PERIOD_FILTER_OPTIONS: { key: AnalyticsPeriodFilter; label: string }[] = [
  { key: "all", label: "全期間（初期含む）" },
  { key: "post_launch", label: "初期除く全期間" },
  { key: "since_2023", label: "2023年以降" },
  { key: "since_2024", label: "2024年以降" },
  { key: "recent_365", label: "直近1年間" },
  { key: "anniv_range", label: "周年範囲指定" },
];

const ANNIV_START_OPTIONS = ANNIVERSARY_MILESTONES.filter((m) => m.key !== "now");
const ANNIV_END_OPTIONS = ANNIVERSARY_MILESTONES.filter(
  (m) => m.key !== "0_launch" && m.key !== "0_post"
);

const ANNIV_QUICK_PRESETS: {
  label: string;
  start: AnniversaryMilestoneKey;
  end: AnniversaryMilestoneKey;
}[] = [
  { label: "1年目(0〜1周年)", start: "0_post", end: "1" },
  { label: "2年目(1〜2周年)", start: "1", end: "2" },
  { label: "3年目(2〜3周年)", start: "2", end: "3" },
  { label: "4年目(3〜4周年)", start: "3", end: "4" },
  { label: "5年目(4〜5周年)", start: "4", end: "5" },
  { label: "5〜5.5周年", start: "5", end: "5.5" },
  { label: "5.5周年〜現在", start: "5.5", end: "now" },
];

const SCHOOL_COLORS: Record<string, string> = {
  ゲヘナ: "bg-rose-500",
  トリニティ: "bg-amber-400",
  ミレニアム: "bg-[#00aeef]",
  アビドス: "bg-cyan-500",
  百鬼夜行: "bg-pink-500",
  山海経: "bg-emerald-500",
  レッドウィンター: "bg-red-500",
  ヴァルキューレ: "bg-indigo-500",
  アリウス: "bg-slate-600",
  SRT: "bg-teal-600",
  ハイランダー: "bg-orange-500",
  ワイルドハント: "bg-violet-500",
  オデュッセイア: "bg-sky-600",
};

const BULLETS = ["爆発", "貫通", "神秘", "振動"] as const;
const ARMORS = ["軽装備", "重装甲", "特殊装甲", "弾力装甲", "複合装甲"] as const;

const BULLET_BADGE: Record<string, string> = {
  爆発: "bg-rose-50 text-rose-700 border-rose-200",
  貫通: "bg-amber-50 text-amber-800 border-amber-200",
  神秘: "bg-sky-50 text-sky-700 border-sky-200",
  振動: "bg-purple-50 text-purple-700 border-purple-200",
};

const ARMOR_BADGE: Record<string, string> = {
  軽装備: "bg-rose-50/70 text-rose-700 border-rose-200",
  重装甲: "bg-amber-50/70 text-amber-800 border-amber-200",
  特殊装甲: "bg-sky-50/70 text-sky-700 border-sky-200",
  弾力装甲: "bg-purple-50/70 text-purple-700 border-purple-200",
  複合装甲: "bg-slate-100 text-slate-700 border-slate-300",
};

function availabilityChipClass(avail: string): string {
  switch (avail) {
    case "フェス限定":
      return "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200";
    case "限定":
      return "bg-rose-50 text-rose-700 border-rose-200";
    case "イベント配布":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "アーカイブ募集":
      return "bg-amber-50 text-amber-800 border-amber-200";
    default:
      return "bg-sky-50 text-sky-700 border-sky-200";
  }
}

export default function AnalyticsPage() {
  const bgmJukebox = useGlobalBgmJukebox();

  const [rawStudents, setRawStudents] = useState<RawStudentForAnalytics[]>([]);
  const [galleryChars, setGalleryChars] = useState<RawGalleryCharItem[]>([]);
  const [scheduleItems, setScheduleItems] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AnalyticsTab>("pace");
  const [periodFilter, setPeriodFilter] = useState<AnalyticsPeriodFilter>("all");
  const [annivStart, setAnnivStart] = useState<AnniversaryMilestoneKey>("5.5");
  const [annivEnd, setAnnivEnd] = useState<AnniversaryMilestoneKey>("now");
  const [excludeCollab, setExcludeCollab] = useState<boolean>(true);
  const [barStackMode, setBarStackMode] = useState<BarStackMode>("schoolGroup");
  const [includeSpecialNpcs, setIncludeSpecialNpcs] = useState<boolean>(false);
  const [unimplQuery, setUnimplQuery] = useState<string>("");

  // Drilldown modal state
  const [drawerTitle, setDrawerTitle] = useState<string | null>(null);
  const [drawerSubtitle, setDrawerSubtitle] = useState<string | null>(null);
  const [drawerStudents, setDrawerStudents] = useState<AnalyzedStudent[]>([]);

  // Tab-specific interactive filters
  const [selectedSchool, setSelectedSchool] = useState<string>("ゲヘナ");
  const [selectedSeasonMonth, setSelectedSeasonMonth] = useState<number>(
    () => new Date().getMonth() + 1
  );
  const [combatSquadFilter, setCombatSquadFilter] = useState<string>("ALL");
  const [combatRoleFilter, setCombatRoleFilter] = useState<string>("ALL");
  const [combatSchoolFilter, setCombatSchoolFilter] = useState<string>("ALL");
  const [selectedTheme, setSelectedTheme] = useState<string>("水着");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t === "prediction" || t === "schools" || t === "combat" || t === "costumes" || t === "pace") {
        setActiveTab(t);
      }
    }
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetchCachedJsonStrict<RawStudentForAnalytics[]>("/data/studentsCatalog.json"),
      fetchScheduleCatalog(),
      fetchCachedJson<RawGalleryCharItem[]>("/data/galleryCharacters.json").then(
        (d) => d || []
      ),
    ])
      .then(
        ([stData, scData, gcData]: [
          RawStudentForAnalytics[],
          ScheduleCatalogData | null,
          RawGalleryCharItem[],
        ]) => {
          if (cancelled) return;
          setRawStudents(Array.isArray(stData) ? stData : []);
          setScheduleItems(scData?.items || []);
          setGalleryChars(Array.isArray(gcData) ? gcData : []);
          setLoading(false);
        }
      )
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : "読込失敗");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAnnivStartChange = (nextStart: AnniversaryMilestoneKey) => {
    setAnnivStart(nextStart);
    setPeriodFilter("anniv_range");
    const startUnix = ANNIVERSARY_MILESTONES.find((m) => m.key === nextStart)?.unix ?? 0;
    const curEnd = ANNIVERSARY_MILESTONES.find((m) => m.key === annivEnd);
    if (curEnd && curEnd.key !== "now" && curEnd.unix <= startUnix) {
      const nextValidEnd = ANNIV_END_OPTIONS.find((m) => m.unix > startUnix);
      setAnnivEnd(nextValidEnd ? nextValidEnd.key : "now");
    }
  };

  const handleAnnivEndChange = (nextEnd: AnniversaryMilestoneKey) => {
    setAnnivEnd(nextEnd);
    setPeriodFilter("anniv_range");
    const endMeta = ANNIVERSARY_MILESTONES.find((m) => m.key === nextEnd);
    const curStart = ANNIVERSARY_MILESTONES.find((m) => m.key === annivStart);
    if (endMeta && endMeta.key !== "now" && curStart && curStart.unix >= endMeta.unix) {
      const prevValidStart = [...ANNIV_START_OPTIONS]
        .reverse()
        .find((m) => m.unix < endMeta.unix);
      setAnnivStart(prevValidStart ? prevValidStart.key : "0_post");
    }
  };

  const report = useMemo(() => {
    if (!rawStudents.length) return null;
    return computeAnalyticsReport(rawStudents, scheduleItems, {
      periodFilter,
      excludeCollab,
      annivStart,
      annivEnd,
    });
  }, [rawStudents, scheduleItems, periodFilter, excludeCollab, annivStart, annivEnd]);

  const unimplementedGroups = useMemo<UnimplStudentGroup[]>(() => {
    const byBase = new Map<string, RawGalleryCharItem[]>();
    for (const item of galleryChars) {
      if (item.category !== "unimpl_student") continue;
      if (isArchivedUnreleasedNpc(item)) continue;
      const key = item.baseName || item.name;
      const arr = byBase.get(key) || [];
      arr.push(item);
      byBase.set(key, arr);
    }

    const groups: UnimplStudentGroup[] = [];
    for (const [baseName, variants] of byBase.entries()) {
      const primarySprite =
        variants.find((v) => !v.variant && !(v.name || "").includes("負傷")) ||
        variants.find((v) => !(v.name || "").includes("負傷")) ||
        variants[0];
      const epSet = new Set<number>();
      let bestAff = "";
      for (const v of variants) {
        for (const epIdx of v.a || []) epSet.add(epIdx);
        if (
          v.affiliation &&
          v.affiliation !== "NPC・所属不明" &&
          (!bestAff || v.variant === "")
        ) {
          bestAff = v.affiliation;
        }
      }
      const affiliation = bestAff || primarySprite.affiliation || "その他";
      const isSpecialEntity =
        SPECIAL_NPC_AFFILIATIONS.has(affiliation) ||
        SPECIAL_NPC_NAMES.has(baseName);

      groups.push({
        baseName,
        affiliation,
        variants,
        primarySprite,
        totalAppearances: epSet.size,
        isSpecialEntity,
      });
    }

    groups.sort(
      (a, b) =>
        b.totalAppearances - a.totalAppearances ||
        a.baseName.localeCompare(b.baseName, "ja")
    );
    return groups;
  }, [galleryChars]);

  const filteredUnimplemented = useMemo(() => {
    const q = unimplQuery.trim();
    return unimplementedGroups.filter((g) => {
      if (!includeSpecialNpcs && g.isSpecialEntity) return false;
      if (!q) return true;
      return includesHiragana(
        `${g.baseName} ${g.affiliation} ${g.variants.map((v) => v.name).join(" ")}`,
        q
      );
    });
  }, [unimplementedGroups, includeSpecialNpcs, unimplQuery]);

  const openDrawer = (
    title: string,
    students: AnalyzedStudent[],
    subtitle?: string
  ) => {
    setDrawerTitle(title);
    setDrawerSubtitle(subtitle || null);
    setDrawerStudents(students);
  };

  const activeSchoolStat: SchoolStatRow | undefined = useMemo(() => {
    if (!report) return undefined;
    return (
      report.schoolStats.find((s) => s.school === selectedSchool) ||
      report.schoolStats[0]
    );
  }, [report, selectedSchool]);

  // Month × Year matrix for Tab 1
  const monthYearGrid = useMemo(() => {
    if (!report) return null;
    const map = new Map<string, AnalyzedStudent[]>();
    for (const st of report.students) {
      const k = `${st.releaseYear}-${st.releaseMonth}`;
      const arr = map.get(k) || [];
      arr.push(st);
      map.set(k, arr);
    }
    return map;
  }, [report]);

  // Combat matrix filtered list for Tab 4
  const combatFilteredStudents = useMemo(() => {
    if (!report) return [];
    return report.students.filter((s) => {
      if (combatSquadFilter !== "ALL" && s.squadType !== combatSquadFilter)
        return false;
      if (combatRoleFilter !== "ALL" && s.tacticRole !== combatRoleFilter)
        return false;
      if (combatSchoolFilter !== "ALL" && s.school !== combatSchoolFilter)
        return false;
      return true;
    });
  }, [report, combatSquadFilter, combatRoleFilter, combatSchoolFilter]);

  const combatCells = useMemo(() => {
    const grid = new Map<string, AnalyzedStudent[]>();
    for (const s of combatFilteredStudents) {
      const k = `${s.bulletType}::${s.armorType}`;
      const arr = grid.get(k) || [];
      arr.push(s);
      grid.set(k, arr);
    }
    return grid;
  }, [combatFilteredStudents]);

  const selectedThemeRow = useMemo(() => {
    if (!report) return undefined;
    return (
      report.costumeThemes.find((t) => t.theme === selectedTheme) ||
      report.costumeThemes[0]
    );
  }, [report, selectedTheme]);

  const selectedMonthHistory = useMemo(() => {
    if (!report) return undefined;
    return (
      report.prediction.monthHistory.find(
        (m) => m.month === selectedSeasonMonth
      ) || report.prediction.monthHistory[0]
    );
  }, [report, selectedSeasonMonth]);

  return (
    <div className="min-h-screen bg-[#f4f8fc] text-slate-800 flex flex-col">
      <SchaleHeader
        activePage="analytics"
        subTitle="IMPLEMENTATION ANALYTICS & TRENDS"
        extraRight={
          <div className="flex items-center gap-1.5">
            {bgmJukebox && (
              <button
                type="button"
                onClick={() => bgmJukebox.openModal()}
                className="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200/80 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                title="BGMジュークボックスを開く"
              >
                <Music className="w-3.5 h-3.5 text-[#00aeef]" />
                <span className="hidden sm:inline">BGM</span>
              </button>
            )}
            <Link
              href="/students"
              className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-sky-50 text-sky-800 border border-sky-200 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <Users className="w-3.5 h-3.5 text-[#00aeef]" />
              <span className="hidden sm:inline">生徒名簿</span>
            </Link>
          </div>
        }
      />
      <LabSubNav active="analytics" />

      <main className="max-w-7xl w-full mx-auto flex-1 px-3 sm:px-6 py-5 space-y-5">
        {/* Hero & Top Global Controls */}
        <section className="rounded-2xl bg-gradient-to-r from-[#e0f2fe] via-white to-[#f0f9ff] border border-sky-200/85 px-4 py-4 sm:px-6 sm:py-5 shadow-2xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border border-sky-200 text-[10.5px] font-black text-[#0284c7]">
                <BarChart3 className="w-3 h-3 text-[#00aeef]" />
                SCHALE ANALYTICS TERMINAL
              </div>
              <h1 className="text-lg sm:text-xl font-black text-[#163a63] tracking-tight">
                キヴォトス生徒実装・傾向アナリティクス
              </h1>
              <p className="text-xs text-slate-600">
                年間実装ペース、メイン3校とサブ学園の比率、イベント復刻・次期実装サイクル、属性マトリクスを一覧分析できます。
              </p>
            </div>

            {/* Global Period & Collab Filters */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white border border-sky-200 shadow-2xs">
                {PERIOD_FILTER_OPTIONS.map((opt) => {
                  const active = periodFilter === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setPeriodFilter(opt.key)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition cursor-pointer ${
                        active
                          ? "bg-[#00aeef] text-white shadow-2xs"
                          : "text-slate-600 hover:bg-sky-50"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-sky-200 text-xs font-bold text-slate-700 cursor-pointer select-none shadow-2xs">
                <input
                  type="checkbox"
                  checked={excludeCollab}
                  onChange={(e) => setExcludeCollab(e.target.checked)}
                  className="accent-[#00aeef] w-3.5 h-3.5 cursor-pointer"
                />
                <span>コラボ生徒を除外</span>
              </label>
            </div>
          </div>

          {/* Anniversary Range Selector Bar ("xx周年〜xx周年まで") */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl px-3 py-2 border transition ${
              periodFilter === "anniv_range"
                ? "bg-sky-50/95 border-[#00aeef]/70 shadow-2xs"
                : "bg-white/75 border-sky-200/75"
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-black text-[#163a63]">
                <Calendar className="w-3.5 h-3.5 text-[#00aeef]" />
                周年範囲指定:
              </span>
              <select
                aria-label="開始周年"
                value={annivStart}
                onChange={(e) =>
                  handleAnnivStartChange(e.target.value as AnniversaryMilestoneKey)
                }
                className="px-2.5 py-1 rounded-lg border border-sky-200 bg-white text-[11px] font-bold text-slate-800 outline-none focus:border-[#00aeef] cursor-pointer"
              >
                {ANNIV_START_OPTIONS.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.startLabel ?? m.shortLabel}
                  </option>
                ))}
              </select>
              <span className="text-xs font-black text-slate-400">〜</span>
              <select
                aria-label="終了周年"
                value={annivEnd}
                onChange={(e) =>
                  handleAnnivEndChange(e.target.value as AnniversaryMilestoneKey)
                }
                className="px-2.5 py-1 rounded-lg border border-sky-200 bg-white text-[11px] font-bold text-slate-800 outline-none focus:border-[#00aeef] cursor-pointer"
              >
                {ANNIV_END_OPTIONS.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.endLabel ?? m.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {ANNIV_QUICK_PRESETS.map((preset) => {
                const isPresetActive =
                  periodFilter === "anniv_range" &&
                  annivStart === preset.start &&
                  annivEnd === preset.end;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setAnnivStart(preset.start);
                      setAnnivEnd(preset.end);
                      setPeriodFilter("anniv_range");
                    }}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                      isPresetActive
                        ? "bg-[#00aeef] text-white border-[#00aeef]"
                        : "bg-white text-slate-600 border-sky-200/80 hover:bg-sky-50"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sub-Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-sky-200/70">
            {(
              [
                ["pace", "年間・月別ペース", Calendar],
                ["schools", "メイン3校 vs サブ学園", Layers],
                ["prediction", "次回確率予測・復刻傾向", TrendingUp],
                ["combat", "属性・役割バランス", Shield],
                ["costumes", "別衣装・テーマ分析", Sparkles],
              ] as const
            ).map(([key, label, Icon]) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
                    active
                      ? "bg-[#00aeef] text-white shadow-sm"
                      : "bg-white/90 text-slate-600 hover:bg-sky-50 border border-sky-200/70"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              );
            })}
          </div>
        </section>

        {loading && (
          <div className="bg-white rounded-2xl border border-sky-200/80 p-16 flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-7 h-7 animate-spin text-[#00aeef]" />
            <span className="text-xs font-bold">
              生徒・イベント統計データを集計しています...
            </span>
          </div>
        )}

        {loadError && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl p-4 text-xs font-bold">
            データの読み込みに失敗しました: {loadError}
          </div>
        )}

        {report && !loading && (
          <>
            {/* Top KPI Cards (Visible across all tabs) */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white rounded-2xl border border-sky-200/80 p-4 shadow-2xs space-y-1">
                <div className="text-[11px] font-bold text-slate-400">
                  集計対象生徒数
                </div>
                <div className="text-2xl font-black text-[#163a63]">
                  {report.summary.totalCount}
                  <span className="text-xs font-bold text-slate-500 ml-1">
                    名
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 font-semibold">
                  新規 {report.summary.totalCount - report.summary.altCount} 名 / 別衣装{" "}
                  {report.summary.altCount} 名（固有キャラ{" "}
                  {report.summary.uniqueBaseCount}名）
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-sky-200/80 p-4 shadow-2xs space-y-1">
                <div className="text-[11px] font-bold text-slate-400">
                  実装ペース（{report.periodLabel}）
                </div>
                <div className="text-2xl font-black text-[#0284c7]">
                  約 {report.summary.avgPerYearInPeriod}
                  <span className="text-xs font-bold text-slate-500 ml-1">
                    名/年
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 font-semibold">
                  月平均 {report.summary.avgPerMonthInPeriod}名 ・ 約{" "}
                  {report.summary.avgIntervalDaysInPeriod ??
                    report.summary.avgIntervalDaysOverall ??
                    "—"}
                  日に1名（直近1年 {report.summary.recent365DaysCount}名）
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-sky-200/80 p-4 shadow-2xs space-y-1">
                <div className="text-[11px] font-bold text-slate-400">
                  メイン3校 vs サブ学園比率
                </div>
                <div className="text-2xl font-black text-rose-600">
                  {report.summary.mainSharePct}%
                  <span className="text-xs font-bold text-slate-400 mx-1.5">
                    :
                  </span>
                  <span className="text-teal-600">
                    {report.summary.subSharePct}%
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 font-semibold">
                  メイン {report.summary.mainSchoolCount} 名 / サブ{" "}
                  {report.summary.subSchoolCount} 名
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-sky-200/80 p-4 shadow-2xs space-y-1">
                <div className="text-[11px] font-bold text-slate-400">
                  直近の実装状況
                </div>
                <div className="text-lg sm:text-xl font-black text-slate-800 truncate">
                  {report.summary.latestStudentName}
                </div>
                <div className="text-[11px] text-slate-500 font-semibold">
                  最新：{report.summary.latestReleaseLabel} ・ 直近90日で{" "}
                  {report.summary.recent90DaysCount} 名実装
                </div>
              </div>
            </section>

            {/* ==================== TAB 1: YEARLY & MONTHLY PACE ==================== */}
            {activeTab === "pace" && (
              <div className="space-y-5">
                {/* Stacked Annual Pace Visual Bar Chart */}
                <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm sm:text-base font-black text-[#163a63]">
                        年度別の生徒実装数推移
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        棒グラフや各セルをクリックすると、該当年に実装された生徒一覧を確認できます。
                      </p>
                    </div>

                    <div className="inline-flex bg-sky-50 border border-sky-100 p-1 rounded-xl gap-1">
                      {(
                        [
                          ["schoolGroup", "メイン vs サブ"],
                          ["type", "通常 vs 別衣装"],
                          ["availability", "恒常 / 限定 / 配布"],
                        ] as const
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setBarStackMode(mode)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                            barStackMode === mode
                              ? "bg-white text-sky-900 shadow-2xs"
                              : "text-slate-600 hover:text-sky-800"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Legend */}
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-600">
                    {barStackMode === "schoolGroup" && (
                      <>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded bg-[#00aeef]" />
                          メイン3校（ゲヘナ・トリニティ・ミレニアム）
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded bg-emerald-500" />
                          サブ学園（その他全学園）
                        </span>
                      </>
                    )}
                    {barStackMode === "type" && (
                      <>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded bg-[#0284c7]" />
                          通常衣装（新規ネームド等）
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded bg-[#f58a9b]" />
                          別衣装（季節・衣装違い）
                        </span>
                      </>
                    )}
                    {barStackMode === "availability" && (
                      <>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded bg-sky-500" />
                          恒常・アーカイブ
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded bg-rose-500" />
                          期間限定
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded bg-fuchsia-500" />
                          フェス限定
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded bg-emerald-500" />
                          イベント配布
                        </span>
                      </>
                    )}
                  </div>

                  {/* Bar rows */}
                  {(() => {
                    const maxYearTotal = Math.max(
                      1,
                      ...report.yearlyPace.map((y) => y.total)
                    );
                    return (
                      <div className="space-y-2.5">
                        {report.yearlyPace.map((yr) => {
                          const wPct = (val: number) =>
                            `${((val / maxYearTotal) * 100).toFixed(2)}%`;

                          const segments =
                            barStackMode === "schoolGroup"
                              ? [
                                  {
                                    label: "メイン3校",
                                    val: yr.mainSchoolCount,
                                    cls: "bg-[#00aeef]",
                                  },
                                  {
                                    label: "サブ学園",
                                    val: yr.subSchoolCount,
                                    cls: "bg-emerald-500",
                                  },
                                ]
                              : barStackMode === "type"
                                ? [
                                    {
                                      label: "通常衣装",
                                      val: yr.newCharacterCount,
                                      cls: "bg-[#0284c7]",
                                    },
                                    {
                                      label: "別衣装",
                                      val: yr.altCount,
                                      cls: "bg-[#f58a9b]",
                                    },
                                  ]
                                : [
                                    {
                                      label: "恒常",
                                      val: yr.permanentCount,
                                      cls: "bg-sky-500",
                                    },
                                    {
                                      label: "限定",
                                      val: yr.limitedCount,
                                      cls: "bg-rose-500",
                                    },
                                    {
                                      label: "フェス",
                                      val: yr.fesCount,
                                      cls: "bg-fuchsia-500",
                                    },
                                    {
                                      label: "配布",
                                      val: yr.welfareCount,
                                      cls: "bg-emerald-500",
                                    },
                                  ];

                          return (
                            <button
                              key={yr.year}
                              type="button"
                              onClick={() =>
                                openDrawer(
                                  `${yr.year}年の実装生徒（${yr.total}名）`,
                                  yr.students,
                                  `月平均 ${yr.monthlyAvg}名 ・ メイン3校 ${yr.mainSchoolCount}名 / サブ学園 ${yr.subSchoolCount}名`
                                )
                              }
                              className="w-full text-left group flex items-center gap-3 hover:bg-sky-50/70 p-1.5 -mx-1.5 rounded-xl transition cursor-pointer"
                            >
                              <div className="w-16 shrink-0 font-black text-xs text-slate-700">
                                {yr.year}年
                              </div>
                              <div className="flex-1 h-7 bg-slate-100 rounded-lg overflow-hidden flex">
                                {segments.map((seg) =>
                                  seg.val > 0 ? (
                                    <div
                                      key={seg.label}
                                      style={{ width: wPct(seg.val) }}
                                      title={`${seg.label}: ${seg.val}名`}
                                      className={`${seg.cls} h-full flex items-center justify-center text-[10px] font-black text-white transition-all`}
                                    >
                                      {seg.val >= 4 ? seg.val : ""}
                                    </div>
                                  ) : null
                                )}
                              </div>
                              <div className="w-28 shrink-0 text-right">
                                <span className="text-sm font-black text-[#163a63] group-hover:text-[#00aeef]">
                                  {yr.total}名
                                </span>
                                <span className="text-[10.5px] text-slate-400 font-bold ml-1.5">
                                  ({yr.monthlyAvg}/月)
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </section>

                {/* Detailed Yearly Pace Table */}
                <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3 overflow-x-auto">
                  <h2 className="text-sm font-black text-[#163a63]">
                    年度別詳細データ表
                  </h2>
                  <table className="w-full text-xs border-collapse min-w-[680px]">
                    <thead>
                      <tr className="border-b border-sky-100 text-[11px] font-black text-slate-500 text-left">
                        <th className="py-2 pr-3">年</th>
                        <th className="py-2 px-2 text-right">実装数</th>
                        <th className="py-2 px-2 text-right">月平均</th>
                        <th className="py-2 px-2 text-right">通常新規</th>
                        <th className="py-2 px-2 text-right">別衣装</th>
                        <th className="py-2 px-2 text-right">メイン3校</th>
                        <th className="py-2 px-2 text-right">サブ学園</th>
                        <th className="py-2 px-2 text-right">恒常</th>
                        <th className="py-2 px-2 text-right">限定</th>
                        <th className="py-2 px-2 text-right">フェス</th>
                        <th className="py-2 pl-2 text-right">配布</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-semibold">
                      {report.yearlyPace.map((yr) => (
                        <tr
                          key={yr.year}
                          onClick={() =>
                            openDrawer(
                              `${yr.year}年の実装生徒（${yr.total}名）`,
                              yr.students
                            )
                          }
                          className="hover:bg-sky-50/70 cursor-pointer transition"
                        >
                          <td className="py-2 pr-3 font-black text-[#163a63]">
                            {yr.year}年
                            {yr.year === 2021 && periodFilter === "all" && (
                              <span className="ml-1 text-[10px] text-slate-400">
                                (初期45名込)
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-2 text-right font-black">
                            {yr.total}
                          </td>
                          <td className="py-2 px-2 text-right text-[#0284c7]">
                            {yr.monthlyAvg}
                          </td>
                          <td className="py-2 px-2 text-right">
                            {yr.newCharacterCount}
                          </td>
                          <td className="py-2 px-2 text-right text-pink-600">
                            {yr.altCount}
                          </td>
                          <td className="py-2 px-2 text-right text-sky-700">
                            {yr.mainSchoolCount} (
                            {yr.total
                              ? Math.round((yr.mainSchoolCount / yr.total) * 100)
                              : 0}
                            %)
                          </td>
                          <td className="py-2 px-2 text-right text-emerald-700">
                            {yr.subSchoolCount} (
                            {yr.total
                              ? Math.round((yr.subSchoolCount / yr.total) * 100)
                              : 0}
                            %)
                          </td>
                          <td className="py-2 px-2 text-right">
                            {yr.permanentCount}
                          </td>
                          <td className="py-2 px-2 text-right text-rose-600">
                            {yr.limitedCount}
                          </td>
                          <td className="py-2 px-2 text-right text-fuchsia-600">
                            {yr.fesCount}
                          </td>
                          <td className="py-2 pl-2 text-right text-emerald-600">
                            {yr.welfareCount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>

                {/* Year × Month Heatmap Matrix */}
                {monthYearGrid && (
                  <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3 overflow-x-auto">
                    <div>
                      <h2 className="text-sm font-black text-[#163a63]">
                        年 × 月別 実装ヒートマップ
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        周年（1〜2月・7〜8月）や季節イベント月のボリュームが一目で分かります。セルをクリックで該当月の生徒を表示。
                      </p>
                    </div>
                    <table className="w-full text-xs border-collapse min-w-[680px]">
                      <thead>
                        <tr className="text-[11px] text-slate-500 font-black border-b border-sky-100">
                          <th className="py-1.5 pr-2 text-left">年</th>
                          {Array.from({ length: 12 }, (_, i) => i + 1).map(
                            (m) => (
                              <th key={m} className="py-1.5 px-1 text-center">
                                {m}月
                              </th>
                            )
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.years.map((yr) => (
                          <tr key={yr}>
                            <td className="py-1.5 pr-2 font-black text-slate-700">
                              {yr}
                            </td>
                            {Array.from({ length: 12 }, (_, i) => i + 1).map(
                              (m) => {
                                const list =
                                  monthYearGrid.get(`${yr}-${m}`) || [];
                                const count = list.length;
                                const bg =
                                  count === 0
                                    ? "bg-slate-50 text-slate-300"
                                    : count >= 7
                                      ? "bg-[#0284c7] text-white"
                                      : count >= 4
                                        ? "bg-sky-200 text-sky-900"
                                        : "bg-sky-50 text-sky-800";
                                return (
                                  <td key={m} className="p-1 text-center">
                                    <button
                                      type="button"
                                      disabled={count === 0}
                                      onClick={() =>
                                        openDrawer(
                                          `${yr}年${m}月の実装生徒（${count}名）`,
                                          list
                                        )
                                      }
                                      className={`w-full py-1.5 rounded-lg text-[11px] font-black transition ${bg} ${
                                        count > 0
                                          ? "hover:ring-2 hover:ring-[#00aeef] cursor-pointer"
                                          : "cursor-default"
                                      }`}
                                    >
                                      {count || "·"}
                                    </button>
                                  </td>
                                );
                              }
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>
                )}
              </div>
            )}

            {/* ==================== TAB 2: MAIN 3 VS SUB & SCHOOL STATS ==================== */}
            {activeTab === "schools" && (
              <div className="space-y-5">
                {/* Main 3 vs Sub Yearly Trend */}
                <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-4">
                  <div>
                    <h2 className="text-sm sm:text-base font-black text-[#163a63]">
                      メイン学園（ゲヘナ・トリニティ・ミレニアム）vs サブ学園 年度別推移
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      年度ごとのメイン3校（左）とその他サブ学園（右）の割合と実装内訳を確認できます。
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {report.yearlyPace.map((yr) => {
                      const mainPct = yr.total
                        ? Math.round((yr.mainSchoolCount / yr.total) * 100)
                        : 0;
                      const subPct = 100 - mainPct;
                      return (
                        <div
                          key={yr.year}
                          className="rounded-xl border border-slate-200 p-3 space-y-2 bg-slate-50/50"
                        >
                          <div className="flex items-center justify-between text-xs font-black">
                            <span className="text-[#163a63]">
                              {yr.year}年（計 {yr.total}名）
                            </span>
                            <span className="text-[11px]">
                              <span className="text-[#0284c7]">
                                メイン {yr.mainSchoolCount} ({mainPct}%)
                              </span>
                              <span className="text-slate-400 mx-1">/</span>
                              <span className="text-emerald-700">
                                サブ {yr.subSchoolCount} ({subPct}%)
                              </span>
                            </span>
                          </div>
                          <div className="h-3.5 rounded-full overflow-hidden bg-slate-200 flex">
                            <div
                              style={{ width: `${mainPct}%` }}
                              className="bg-[#00aeef] h-full"
                              title={`メイン3校: ${yr.mainSchoolCount}名`}
                            />
                            <div
                              style={{ width: `${subPct}%` }}
                              className="bg-emerald-500 h-full"
                              title={`サブ学園: ${yr.subSchoolCount}名`}
                            />
                          </div>
                          <div className="flex flex-wrap gap-2 text-[10.5px] font-bold text-slate-600">
                            <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                              ゲヘナ {yr.gehennaCount}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                              トリニティ {yr.trinityCount}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200">
                              ミレニアム {yr.millenniumCount}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                              サブ計 {yr.subSchoolCount}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* All Schools Ranking + Interactive Club Drilldown */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <section className="lg:col-span-7 bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3">
                    <h2 className="text-sm font-black text-[#163a63]">
                      学園別 実装人数・サイクル一覧
                    </h2>
                    <div className="space-y-2">
                      {report.schoolStats.map((st) => {
                        const isSelected = activeSchoolStat?.school === st.school;
                        const barCls =
                          SCHOOL_COLORS[st.school] || "bg-slate-400";
                        return (
                          <button
                            key={st.school}
                            type="button"
                            onClick={() => setSelectedSchool(st.school)}
                            className={`w-full text-left p-2.5 rounded-xl border transition cursor-pointer ${
                              isSelected
                                ? "bg-sky-50/90 border-[#00aeef] ring-1 ring-sky-200"
                                : "bg-white border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`px-1.5 py-0.2 rounded text-[9.5px] font-black ${
                                    st.group === "main"
                                      ? "bg-[#00aeef] text-white"
                                      : "bg-emerald-100 text-emerald-800"
                                  }`}
                                >
                                  {st.group === "main" ? "メイン" : "サブ"}
                                </span>
                                <span className="font-black text-slate-800 truncate">
                                  {st.school}
                                </span>
                                <span className="text-[10.5px] text-slate-400 font-semibold">
                                  固有 {st.uniqueBaseCount} / 別衣装 {st.altCount}
                                </span>
                              </div>
                              <div className="font-black text-slate-700 shrink-0">
                                {st.total}名{" "}
                                <span className="text-[10.5px] text-slate-400">
                                  ({st.sharePct}%)
                                </span>
                              </div>
                            </div>
                            <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                style={{ width: `${st.sharePct}%` }}
                                className={`h-full ${barCls}`}
                              />
                            </div>
                            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500">
                              <span>
                                最終実装：{st.lastStudent?.name ?? "—"}（
                                {st.lastStudent?.releaseDateLabel ?? "—"}・
                                {st.elapsedDays ?? "—"}日前）
                              </span>
                              <span>
                                平均波間隔：
                                {st.avgIntervalDays
                                  ? `${st.avgIntervalDays}日`
                                  : "算出不足"}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Selected School Detail Inspector */}
                  {activeSchoolStat && (
                    <section className="lg:col-span-5 bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-4 h-fit lg:sticky lg:top-20">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-sky-100">
                        <div>
                          <span className="text-[10.5px] font-black text-[#0284c7]">
                            {activeSchoolStat.group === "main"
                              ? "メイン3校"
                              : "サブ学園"}
                          </span>
                          <h3 className="text-base font-black text-[#163a63]">
                            {activeSchoolStat.school} 詳細内訳
                          </h3>
                        </div>
                        <span className="px-3 py-1 rounded-full bg-sky-50 text-sky-800 text-xs font-black">
                          計 {activeSchoolStat.total}名
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center text-xs">
                        <div className="rounded-xl bg-slate-50 p-2 border border-slate-100">
                          <div className="text-[10px] text-slate-400 font-bold">
                            恒常・他
                          </div>
                          <div className="font-black text-slate-800">
                            {activeSchoolStat.permanentCount}名
                          </div>
                        </div>
                        <div className="rounded-xl bg-rose-50/70 p-2 border border-rose-100">
                          <div className="text-[10px] text-rose-500 font-bold">
                            限定・フェス
                          </div>
                          <div className="font-black text-rose-700">
                            {activeSchoolStat.limitedFesCount}名
                          </div>
                        </div>
                        <div className="rounded-xl bg-emerald-50/70 p-2 border border-emerald-100">
                          <div className="text-[10px] text-emerald-600 font-bold">
                            配布
                          </div>
                          <div className="font-black text-emerald-700">
                            {activeSchoolStat.welfareCount}名
                          </div>
                        </div>
                      </div>

                      {/* Yearly bar mini for school */}
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-black text-slate-500">
                          年別実装推移
                        </div>
                        <div className="grid grid-cols-6 gap-1.5">
                          {report.years.map((yr) => {
                            const c = activeSchoolStat.byYear[yr] || 0;
                            return (
                              <div
                                key={yr}
                                className="rounded-lg bg-slate-50 border border-slate-200 p-1.5 text-center"
                              >
                                <div className="text-[9.5px] text-slate-400 font-bold">
                                  {yr}
                                </div>
                                <div className="text-xs font-black text-[#163a63]">
                                  {c}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Clubs inside school */}
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-black text-slate-500">
                          部活別人数
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {activeSchoolStat.clubs.map((cl) => (
                            <span
                              key={cl.club}
                              className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10.5px] font-bold"
                            >
                              {cl.club} ({cl.count})
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Students list inside school */}
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-black text-slate-500">
                          実装順一覧（最新順）
                        </div>
                        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-xl">
                          {activeSchoolStat.students.map((s) => (
                            <Link
                              key={s.id}
                              href={`/students?id=${s.id}`}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 hover:bg-sky-50 transition"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={getStudentIconUrl(s.id)}
                                  alt=""
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  className="w-7 h-7 rounded-lg object-cover bg-slate-100 shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-slate-800 truncate">
                                    {s.name}
                                  </div>
                                  <div className="text-[10px] text-slate-400 truncate">
                                    {s.club} ・ {s.releaseDateLabel}
                                  </div>
                                </div>
                              </div>
                              <span
                                className={`px-1.5 py-0.2 rounded-full border text-[9.5px] font-bold shrink-0 ${availabilityChipClass(
                                  s.availability
                                )}`}
                              >
                                {s.availability}
                              </span>
                            </Link>
                          ))}
                        </div>
                      </div>
                    </section>
                  )}
                </div>
              </div>
            )}

            {/* ==================== TAB 3: PREDICTION & TRENDS ==================== */}
            {activeTab === "prediction" && (
              <div className="space-y-5">
                {/* Statistical Probability Forecast Hero (過去の傾向的に次はこれが出る可能性 XX%, XX%, XX%) */}
                <section className="rounded-2xl bg-gradient-to-br from-indigo-950 via-[#163a63] to-sky-900 text-white p-4 sm:p-6 shadow-md space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-sky-200 text-[10px] font-black">
                        <Sparkles className="w-3 h-3 text-amber-300" />
                        STATISTICAL PROBABILITY FORECAST
                      </div>
                      <h2 className="text-base sm:text-lg font-black tracking-tight">
                        過去の傾向から見る「次回実装・次回開催」確率予測
                      </h2>
                      <p className="text-xs text-sky-100/90 leading-relaxed max-w-3xl">
                        {report.prediction.forecast.nextSchoolProbabilities.length >= 3 && (
                          <>
                            次回実装の有力学園は{" "}
                            <strong className="text-amber-300">
                              {report.prediction.forecast.nextSchoolProbabilities
                                .slice(0, 3)
                                .map((x) => `${x.label} (${x.probabilityPct}%)`)
                                .join(" / ")}
                            </strong>
                            。
                          </>
                        )}{" "}
                        {report.prediction.forecast.nextRaidBossProbabilities.length >= 3 && (
                          <>
                            次回総力戦ボスは{" "}
                            <strong className="text-sky-200">
                              {report.prediction.forecast.nextRaidBossProbabilities
                                .slice(0, 3)
                                .map((x) => `${x.label} (${x.probabilityPct}%)`)
                                .join(" / ")}
                            </strong>{" "}
                            の傾向です。
                          </>
                        )}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-xl bg-white/10 border border-white/15 text-[10.5px] font-bold text-sky-100 shrink-0">
                      基準月: {report.prediction.forecast.targetMonth}月傾向反映
                    </span>
                  </div>

                  {/* Top 3 Probability Panels Grid */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
                    {/* 1. Next School Forecast */}
                    <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-black text-amber-300">
                          次回実装「学園」予測 (Top 6)
                        </h3>
                        <span className="text-[10px] text-sky-200/80 font-bold">全校合計100%</span>
                      </div>
                      <div className="space-y-2">
                        {report.prediction.forecast.nextSchoolProbabilities
                          .slice(0, 6)
                          .map((item, idx) => (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() =>
                                item.students &&
                                openDrawer(
                                  `${item.label} 実装生徒（${item.students.length}名）`,
                                  item.students,
                                  `予測確率 ${item.probabilityPct}% ・ ${item.reason}`
                                )
                              }
                              className="w-full text-left space-y-1 hover:bg-white/10 p-1.5 -mx-1.5 rounded-lg transition cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-black text-white truncate">
                                  {idx + 1}. {item.label}
                                </span>
                                <span className="font-black text-amber-300 tabular-nums shrink-0">
                                  {item.probabilityPct.toFixed(1)}%
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                                <div
                                  style={{
                                    width: `${Math.min(100, item.probabilityPct * 2.8)}%`,
                                  }}
                                  className={
                                    idx === 0
                                      ? "h-full bg-amber-400"
                                      : idx === 1
                                        ? "h-full bg-sky-300"
                                        : "h-full bg-sky-400/75"
                                  }
                                />
                              </div>
                              <div className="text-[10px] text-sky-100/75 truncate">
                                {item.reason}
                              </div>
                            </button>
                          ))}
                      </div>
                    </div>

                    {/* 2. Next Total Assault Boss Forecast */}
                    <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-black text-rose-300">
                          次回「総力戦ボス」予測 (Top 6)
                        </h3>
                        <span className="text-[10px] text-sky-200/80 font-bold">全ボス合計100%</span>
                      </div>
                      <div className="space-y-2">
                        {report.prediction.forecast.nextRaidBossProbabilities
                          .slice(0, 6)
                          .map((item, idx) => (
                            <div key={item.key} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-black text-white truncate">
                                  {idx + 1}. {item.label}
                                </span>
                                <span className="font-black text-rose-300 tabular-nums shrink-0">
                                  {item.probabilityPct.toFixed(1)}%
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                                <div
                                  style={{
                                    width: `${Math.min(100, item.probabilityPct * 2.8)}%`,
                                  }}
                                  className={
                                    idx === 0 ? "h-full bg-rose-400" : "h-full bg-rose-300/75"
                                  }
                                />
                              </div>
                              <div className="text-[10px] text-sky-100/75 truncate">
                                {item.reason}
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>

                    {/* 3. Next Grand Assault Boss Forecast */}
                    <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-black text-purple-300">
                          次回「大決戦ボス」予測 (Top 6)
                        </h3>
                        <span className="text-[10px] text-sky-200/80 font-bold">全ボス合計100%</span>
                      </div>
                      <div className="space-y-2">
                        {report.prediction.forecast.nextGrandAssaultBossProbabilities
                          .slice(0, 6)
                          .map((item, idx) => (
                            <div key={item.key} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-black text-white truncate">
                                  {idx + 1}. {item.label}
                                </span>
                                <span className="font-black text-purple-300 tabular-nums shrink-0">
                                  {item.probabilityPct.toFixed(1)}%
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                                <div
                                  style={{
                                    width: `${Math.min(100, item.probabilityPct * 2.8)}%`,
                                  }}
                                  className={
                                    idx === 0 ? "h-full bg-purple-400" : "h-full bg-purple-300/75"
                                  }
                                />
                              </div>
                              <div className="text-[10px] text-sky-100/75 truncate">
                                {item.reason}
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  </div>

                  {/* Secondary 3 Probability Dimensions: Attack Type / Availability & Kind / Next Rerun */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="rounded-xl bg-black/20 border border-white/10 p-3 space-y-2">
                      <div className="text-[11px] font-black text-sky-200">
                        次回実装「攻撃タイプ」確率
                      </div>
                      <div className="space-y-1.5">
                        {report.prediction.forecast.nextBulletProbabilities.map((b) => (
                          <div key={b.key} className="flex items-center gap-2 text-[11px]">
                            <span className="w-10 font-black text-white shrink-0">{b.label}</span>
                            <div className="flex-1 h-2 rounded-full bg-white/15 overflow-hidden">
                              <div
                                style={{ width: `${b.probabilityPct}%` }}
                                className={
                                  b.label === "爆発"
                                    ? "h-full bg-rose-400"
                                    : b.label === "貫通"
                                      ? "h-full bg-amber-400"
                                      : b.label === "神秘"
                                        ? "h-full bg-sky-400"
                                        : "h-full bg-purple-400"
                                }
                              />
                            </div>
                            <span className="w-11 text-right font-black text-sky-100 tabular-nums">
                              {b.probabilityPct.toFixed(1)}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl bg-black/20 border border-white/10 p-3 space-y-2">
                      <div className="text-[11px] font-black text-sky-200">
                        次回実装「募集区分 ＆ 新規/別衣装」確率
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {report.prediction.forecast.nextAvailabilityProbabilities.map((a) => (
                          <span
                            key={a.key}
                            className="px-2 py-0.5 rounded-lg bg-white/10 border border-white/15 text-[10.5px] font-bold text-white"
                          >
                            {a.label}{" "}
                            <strong className="text-amber-300">{a.probabilityPct.toFixed(1)}%</strong>
                          </span>
                        ))}
                      </div>
                      <div className="pt-1 border-t border-white/10 flex items-center gap-2">
                        {report.prediction.forecast.nextKindProbabilities.map((k) => (
                          <div
                            key={k.key}
                            className="flex-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-center"
                          >
                            <div className="text-[10px] text-sky-200">{k.label}</div>
                            <div className="text-sm font-black text-white tabular-nums">
                              {k.probabilityPct.toFixed(1)}%
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl bg-black/20 border border-white/10 p-3 space-y-1.5">
                      <div className="text-[11px] font-black text-emerald-300">
                        次回「復刻イベント」有力候補 (Top 4)
                      </div>
                      <div className="space-y-1.5">
                        {report.prediction.forecast.nextRerunEventProbabilities
                          .slice(0, 4)
                          .map((ev, idx) => (
                            <div key={ev.key} className="text-[10.5px]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-white truncate">
                                  {idx + 1}. {ev.label}
                                </span>
                                <span className="font-black text-emerald-300 tabular-nums shrink-0">
                                  {ev.probabilityPct.toFixed(1)}%
                                </span>
                              </div>
                              <div className="text-[9.5px] text-sky-200/70 truncate">
                                {ev.reason}
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  </div>

                  <p className="text-[10.5px] text-sky-200/80 border-t border-white/10 pt-2.5 leading-relaxed">
                    ※算出モデル：{report.prediction.forecast.methodologyNote}
                  </p>
                </section>

                {/* Insight Bullets */}
                <section className="bg-gradient-to-br from-sky-50 to-white rounded-2xl border border-sky-200 p-4 sm:p-5 shadow-2xs space-y-2.5">
                  <h2 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-[#00aeef]" />
                    現在のデータから見る傾向サマリー
                  </h2>
                  <ul className="space-y-1.5 text-xs text-slate-700 font-medium list-disc pl-5">
                    {report.prediction.bullets.map((b, idx) => (
                      <li key={idx}>{b}</li>
                    ))}
                  </ul>
                </section>

                {/* Availability Cycle Breakdown (恒常・限定・フェス限定・イベント配布) */}
                <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3">
                  <div>
                    <h3 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#00aeef]" />
                      募集区分別（恒常・限定・フェス・配布）実装周期 ＆ 経過日数
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      初期45名と同時開催バナーを整理した「ピックアップ波」ごとの平均周期と最終実装からの経過日数です（クリックで該当生徒一覧）。
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {report.availabilityCycles.map((row) => {
                      const ratio = row.cycleRatio ?? 0;
                      const pct = Math.min(100, Math.round(ratio * 100));
                      const isDue = ratio >= 1;
                      return (
                        <button
                          key={row.availability}
                          type="button"
                          onClick={() =>
                            openDrawer(
                              `${row.availability} 実装生徒（${row.total}名）`,
                              row.students,
                              `全体比 ${row.sharePct}% ・ 直近1年 ${row.recent365Count}名`
                            )
                          }
                          className="text-left rounded-xl border border-slate-200 hover:border-[#00aeef] hover:bg-sky-50/30 p-3 space-y-2 transition cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[11px] font-black ${availabilityChipClass(
                                row.availability
                              )}`}
                            >
                              {row.availability}
                            </span>
                            <span className="text-xs font-black text-slate-800">
                              {row.total}名{" "}
                              <span className="text-[10.5px] font-bold text-slate-400">
                                ({row.sharePct}%)
                              </span>
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              style={{
                                width: `${row.avgIntervalDays ? pct : 0}%`,
                              }}
                              className={`h-full ${
                                isDue ? "bg-rose-500" : "bg-[#00aeef]"
                              }`}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-black text-[#0284c7]">
                              {row.elapsedDays ?? 0}日経過
                            </span>
                            <span className="text-slate-500 font-bold">
                              {row.avgIntervalDays
                                ? `平均 約${row.avgIntervalDays}日`
                                : "データ少"}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-slate-500 truncate">
                            直近：{row.lastStudent?.name ?? "—"} (
                            {row.lastStudent?.releaseDateLabel ?? "—"})
                          </div>
                          <div className="text-[10px] text-slate-400">
                            メイン {row.mainSchoolCount} / サブ{" "}
                            {row.subSchoolCount} ・ 直近1年{" "}
                            {row.recent365Count}名
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Overdue Schools by Release Cycle */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {[
                    {
                      title: "メイン3校 実装サイクル経過度",
                      rows: report.prediction.overdueMainSchools,
                    },
                    {
                      title: "サブ学園 実装サイクル経過度（周期比・未実装日順）",
                      rows: report.prediction.overdueSubSchools,
                    },
                  ].map((panel) => (
                    <section
                      key={panel.title}
                      className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3"
                    >
                      <h3 className="text-sm font-black text-[#163a63]">
                        {panel.title}
                      </h3>
                      <div className="space-y-2.5">
                        {panel.rows.map((st) => {
                          const ratio = st.cycleRatio ?? 0;
                          const pct = Math.min(100, Math.round(ratio * 100));
                          const isDue = ratio >= 1;
                          return (
                            <button
                              key={st.school}
                              type="button"
                              onClick={() =>
                                openDrawer(
                                  `${st.school} 実装生徒（${st.total}名）`,
                                  st.students,
                                  `固有 ${st.uniqueBaseCount}名 / 別衣装 ${st.altCount}名`
                                )
                              }
                              className="w-full text-left rounded-xl border border-slate-200 hover:border-[#00aeef] p-2.5 space-y-1.5 transition cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                  <span className="font-black text-slate-800">
                                    {st.school}
                                  </span>
                                  <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                                    計 {st.total}名（固有 {st.uniqueBaseCount} / 衣装{" "}
                                    {st.altCount}）
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isDue && (
                                    <span className="px-2 py-0.2 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black">
                                      周期到達 ({ratio}x)
                                    </span>
                                  )}
                                  <span className="font-black text-[#0284c7]">
                                    {st.elapsedDays ?? 0}日経過
                                  </span>
                                </div>
                              </div>
                              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  style={{
                                    width: `${st.avgIntervalDays ? pct : Math.min(100, Math.round(((st.elapsedDays || 0) / 365) * 100))}%`,
                                  }}
                                  className={`h-full ${
                                    isDue ? "bg-rose-500" : "bg-[#00aeef]"
                                  }`}
                                />
                              </div>
                              <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                                <span>
                                  直近：{st.lastStudent?.name ?? "—"} (
                                  {st.lastStudent?.releaseDateLabel ?? "—"})
                                </span>
                                <span>
                                  平均間隔：
                                  {st.avgIntervalDays
                                    ? `約 ${st.avgIntervalDays}日`
                                    : "データ少"}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>

                {/* Recent 24 Implementations Sequence */}
                <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-black text-[#163a63]">
                        直近24名の実装リズム（新しい順）
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        メイン3校とサブ学園・通常と別衣装・限定と恒常がどの並びで投入されているかを直接追えます。
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {report.prediction.recentSequence.map((s) => (
                      <Link
                        key={s.id}
                        href={`/students?id=${s.id}`}
                        className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200 hover:border-[#00aeef] hover:bg-sky-50/50 transition"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={getStudentIconUrl(s.id)}
                          alt=""
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-xl object-cover bg-slate-100 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-black text-slate-800 truncate">
                            {s.name}
                          </div>
                          <div className="flex flex-wrap items-center gap-1 mt-0.5">
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9px] font-black ${
                                s.isMainSchool
                                  ? "bg-sky-100 text-sky-800"
                                  : "bg-emerald-100 text-emerald-800"
                              }`}
                            >
                              {s.school}
                            </span>
                            <span
                              className={`px-1.5 py-0.2 rounded border text-[9px] font-bold ${availabilityChipClass(
                                s.availability
                              )}`}
                            >
                              {s.availability}
                            </span>
                            <span className="text-[9.5px] text-slate-400">
                              {s.releaseDateLabel}
                            </span>
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>

                {/* Seasonal / Monthly Historical Pattern */}
                {selectedMonthHistory && (
                  <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-black text-[#163a63]">
                          月別（{selectedSeasonMonth}月）の歴代実装傾向
                        </h2>
                        <p className="text-[11px] text-slate-500">
                          指定した月に過去実装された生徒と季節衣装テーマを表示します（初期45名除く）。
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setSelectedSeasonMonth(m)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                              selectedSeasonMonth === m
                                ? "bg-[#00aeef] text-white"
                                : "bg-sky-50 text-sky-800 hover:bg-sky-100"
                            }`}
                          >
                            {m}月
                          </button>
                        ))}
                      </div>
                    </div>

                    {selectedMonthHistory.themes.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 mr-1">
                          {selectedSeasonMonth}月の主な衣装テーマ：
                        </span>
                        {selectedMonthHistory.themes.map((t) => (
                          <span
                            key={t.theme}
                            className="px-2.5 py-0.5 rounded-full bg-pink-50 text-[#d94d6a] border border-pink-200 text-[11px] font-bold"
                          >
                            {t.theme} ({t.count})
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2 max-h-80 overflow-y-auto">
                      {selectedMonthHistory.students.map((s) => (
                        <Link
                          key={s.id}
                          href={`/students?id=${s.id}`}
                          className="flex items-center gap-2 p-1.5 rounded-xl border border-slate-200 hover:border-[#00aeef] transition"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={getStudentIconUrl(s.id)}
                            alt=""
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-lg object-cover shrink-0 bg-slate-100"
                          />
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-800 truncate">
                              {s.name}
                            </div>
                            <div className="text-[9.5px] text-slate-400">
                              {s.releaseYear}年 ・ {s.school}
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}

                {/* Event Rerun Candidates & Long-Wait No-Alt Students */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3">
                    <div>
                      <h3 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
                        <RefreshCw className="w-4 h-4 text-[#00aeef]" />
                        イベント復刻待ち候補（未復刻・経過日数順）
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        初回開催から180日以上経過し、まだ復刻履歴がないストーリーイベントです。
                      </p>
                    </div>
                    <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                      {report.prediction.eventRerunCandidates.length === 0 ? (
                        <div className="text-xs text-slate-400 py-6 text-center">
                          該当イベントが見つかりませんでした
                        </div>
                      ) : (
                        report.prediction.eventRerunCandidates.map((ev) => (
                          <div
                            key={ev.eventSchaleId}
                            className="rounded-xl border border-slate-200 p-2.5 flex items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-black text-slate-800 truncate">
                                {ev.title}
                              </div>
                              <div className="text-[10.5px] text-slate-400">
                                初回開催終了（{ev.firstEndDateLabel}）から{" "}
                                {ev.elapsedDaysSinceLast} 日経過
                              </div>
                            </div>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black shrink-0 ${
                                ev.elapsedDaysSinceLast >= 350
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-sky-50 text-sky-700"
                              }`}
                            >
                              {ev.elapsedDaysSinceLast}日
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </section>

                  <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3">
                    <div>
                      <h3 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
                        <Flame className="w-4 h-4 text-[#f58a9b]" />
                        別衣装未実装の古参生徒（実装が早い順）
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        まだ別衣装が1着も実装されていないベースキャラクターを古い順に表示します。
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-96 overflow-y-auto pr-1">
                      {report.prediction.noAltLongWaitStudents.map((s) => (
                        <Link
                          key={s.id}
                          href={`/students?id=${s.id}`}
                          className="flex items-center gap-2 p-2 rounded-xl border border-slate-200 hover:border-[#00aeef] transition"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={getStudentIconUrl(s.id)}
                            alt=""
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-lg object-cover shrink-0 bg-slate-100"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-black text-slate-800 truncate">
                              {s.name}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              {s.school} ・ {s.releaseDateLabel}
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </section>
                </div>

                {/* Unimplemented Students (standing sprites exist, not yet playable) */}
                <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
                        <UserPlus className="w-4 h-4 text-[#00aeef]" />
                        プレイアブル未実装の生徒・NPC（立ち絵あり：{filteredUnimplemented.length}名）
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        ストーリーやギャラリーに立ち絵が存在する、未実装キャラクターの一覧です（登場話数が多い順）。
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={unimplQuery}
                          onChange={(e) => setUnimplQuery(e.target.value)}
                          placeholder="名前・所属で絞込..."
                          className="pl-7 pr-2.5 py-1 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#00aeef] text-xs outline-none w-44"
                        />
                      </div>

                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-bold text-slate-600 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={includeSpecialNpcs}
                          onChange={(e) => setIncludeSpecialNpcs(e.target.checked)}
                          className="accent-[#00aeef] w-3.5 h-3.5 cursor-pointer"
                        />
                        <span>特殊NPC・AI・敵勢力も含む</span>
                      </label>

                      <Link
                        href="/gallery?tab=characters"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-[11px] font-bold transition"
                      >
                        <span>ギャラリーで見る</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>

                  {filteredUnimplemented.length === 0 ? (
                    <div className="text-xs text-slate-400 py-8 text-center">
                      条件に一致する未実装キャラクターが見つかりませんでした
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 max-h-[30rem] overflow-y-auto pr-1">
                      {filteredUnimplemented.map((item) => {
                        const sp = item.primarySprite;
                        const firstExpr = sp.expressions?.[0] || "00";
                        const fileName = `${sp.spritePrefix}${sp.spriteSep}${firstExpr}.png`;
                        const fullUrl = getWikiFileUrl(fileName);
                        const thumbUrl = getFastThumbUrl(fullUrl, 120, 58);
                        const wikiFallback = getWikiThumbUrl(fileName, 160);

                        return (
                          <Link
                            key={item.baseName}
                            href={`/gallery?tab=characters&id=${encodeURIComponent(sp.uid)}`}
                            className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200 hover:border-[#00aeef] hover:bg-sky-50/40 transition"
                          >
                            <div className="w-11 h-12 rounded-lg bg-slate-100 border border-slate-200/70 overflow-hidden flex items-center justify-center shrink-0">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={thumbUrl}
                                alt={item.baseName}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="h-full w-auto object-contain"
                                onError={(e) => {
                                  const img = e.currentTarget as HTMLImageElement;
                                  if (
                                    img.src.includes("/thumbs/") ||
                                    img.src.includes("wsrv.nl")
                                  ) {
                                    img.src = wikiFallback;
                                  } else if (img.src !== fullUrl) {
                                    img.src = fullUrl;
                                  }
                                }}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-black text-slate-800 truncate">
                                {item.baseName}
                              </div>
                              <div className="text-[10px] font-bold text-[#0284c7] truncate">
                                {item.affiliation}
                              </div>
                              <div className="text-[10px] text-slate-400 mt-0.5">
                                登場 {item.totalAppearances}話 ・ 立ち絵{" "}
                                {item.variants.length}種
                              </div>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* ==================== TAB 4: COMBAT ATTRIBUTE MATRIX ==================== */}
            {activeTab === "combat" && (
              <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm sm:text-base font-black text-[#163a63]">
                      攻撃タイプ × 防御タイプ 分布マトリクス（計{" "}
                      {combatFilteredStudents.length}名）
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      人数が少ない希少枠（0〜2名）が分かり、セルをクリックで該当生徒一覧を確認できます。
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={combatSquadFilter}
                      onChange={(e) => setCombatSquadFilter(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      <option value="ALL">部隊：すべて</option>
                      <option value="STRIKER">STRIKER</option>
                      <option value="SPECIAL">SPECIAL</option>
                    </select>
                    <select
                      value={combatRoleFilter}
                      onChange={(e) => setCombatRoleFilter(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      <option value="ALL">役割：すべて</option>
                      <option value="アタッカー">アタッカー</option>
                      <option value="タンク">タンク</option>
                      <option value="サポーター">サポーター</option>
                      <option value="ヒーラー">ヒーラー</option>
                      <option value="T.S">T.S</option>
                    </select>
                    <select
                      value={combatSchoolFilter}
                      onChange={(e) => setCombatSchoolFilter(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      <option value="ALL">学園：すべて</option>
                      {MAIN_SCHOOLS.map((sc) => (
                        <option key={sc} value={sc}>
                          {sc}
                        </option>
                      ))}
                      {report.schoolStats
                        .filter((s) => s.group === "sub")
                        .map((s) => (
                          <option key={s.school} value={s.school}>
                            {s.school}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse min-w-[620px]">
                    <thead>
                      <tr>
                        <th className="p-2 text-left text-[11px] font-black text-slate-500 border-b border-sky-100">
                          攻撃 ＼ 防御
                        </th>
                        {ARMORS.map((armor) => (
                          <th
                            key={armor}
                            className="p-2 text-center border-b border-sky-100"
                          >
                            <span
                              className={`px-2.5 py-0.5 rounded-full border text-[11px] font-black ${
                                ARMOR_BADGE[armor] || ""
                              }`}
                            >
                              {armor}
                            </span>
                          </th>
                        ))}
                        <th className="p-2 text-center text-[11px] font-black text-slate-500 border-b border-sky-100">
                          合計
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {BULLETS.map((bullet) => {
                        const rowList = combatFilteredStudents.filter(
                          (s) => s.bulletType === bullet
                        );
                        return (
                          <tr key={bullet}>
                            <td className="p-2">
                              <span
                                className={`px-2.5 py-0.5 rounded-full border text-[11px] font-black ${
                                  BULLET_BADGE[bullet] || ""
                                }`}
                              >
                                {bullet}
                              </span>
                            </td>
                            {ARMORS.map((armor) => {
                              const cellList =
                                combatCells.get(`${bullet}::${armor}`) || [];
                              const count = cellList.length;
                              const isScarce = count > 0 && count <= 2;
                              return (
                                <td key={armor} className="p-1.5 text-center">
                                  <button
                                    type="button"
                                    disabled={count === 0}
                                    onClick={() =>
                                      openDrawer(
                                        `${bullet} × ${armor}（${count}名）`,
                                        cellList
                                      )
                                    }
                                    className={`w-full py-2.5 px-2 rounded-xl border font-black transition ${
                                      count === 0
                                        ? "bg-slate-50 border-slate-100 text-slate-300 cursor-default"
                                        : isScarce
                                          ? "bg-amber-50 border-amber-200 text-amber-800 hover:border-amber-400 cursor-pointer"
                                          : "bg-sky-50/70 border-sky-200 text-[#163a63] hover:border-[#00aeef] cursor-pointer"
                                    }`}
                                  >
                                    <div className="text-sm">{count}名</div>
                                    {isScarce && (
                                      <div className="text-[9px] text-amber-700 font-bold">
                                        希少枠
                                      </div>
                                    )}
                                  </button>
                                </td>
                              );
                            })}
                            <td className="p-2 text-center font-black text-slate-700">
                              {rowList.length}名
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* ==================== TAB 5: COSTUME THEMES ==================== */}
            {activeTab === "costumes" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <section className="lg:col-span-7 bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3">
                  <div>
                    <h2 className="text-sm font-black text-[#163a63]">
                      別衣装・バリエーションテーマ別 実装数ランキング
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      どの衣装テーマが多いか、クリックすると該当生徒一覧を確認できます。
                    </p>
                  </div>
                  <div className="space-y-2">
                    {(() => {
                      const maxT = Math.max(
                        1,
                        ...report.costumeThemes.map((t) => t.count)
                      );
                      return report.costumeThemes.map((t) => {
                        const active = selectedThemeRow?.theme === t.theme;
                        return (
                          <button
                            key={t.theme}
                            type="button"
                            onClick={() => setSelectedTheme(t.theme)}
                            className={`w-full text-left p-2.5 rounded-xl border transition cursor-pointer ${
                              active
                                ? "bg-pink-50/70 border-[#f58a9b] ring-1 ring-pink-200"
                                : "bg-white border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs font-black">
                              <span className="text-slate-800">{t.theme}</span>
                              <span className="text-[#d94d6a]">
                                {t.count}名
                              </span>
                            </div>
                            <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden flex">
                              <div
                                style={{
                                  width: `${(t.count / maxT) * 100}%`,
                                }}
                                className="bg-[#f58a9b] h-full"
                              />
                            </div>
                            <div className="mt-1 flex flex-wrap gap-2 text-[10px] text-slate-500 font-semibold">
                              <span>
                                メイン3校 {t.mainSchoolCount} / サブ{" "}
                                {t.subSchoolCount}
                              </span>
                              <span>
                                恒常 {t.permanentCount} / 限定・フェス{" "}
                                {t.limitedFesCount} / 配布 {t.welfareCount}
                              </span>
                            </div>
                          </button>
                        );
                      });
                    })()}
                  </div>
                </section>

                {selectedThemeRow && (
                  <section className="lg:col-span-5 bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3 h-fit lg:sticky lg:top-20">
                    <div className="flex items-center justify-between pb-2 border-b border-pink-100">
                      <div>
                        <span className="text-[10.5px] font-black text-[#f58a9b]">
                          COSTUME THEME
                        </span>
                        <h3 className="text-base font-black text-[#163a63]">
                          「{selectedThemeRow.theme}」一覧
                        </h3>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-pink-50 text-[#d94d6a] text-xs font-black">
                        {selectedThemeRow.count}名
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 font-semibold">
                      登場年：{selectedThemeRow.years.join("・")}年
                    </div>
                    <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-xl">
                      {selectedThemeRow.students.map((s) => (
                        <Link
                          key={s.id}
                          href={`/students?id=${s.id}`}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 hover:bg-sky-50 transition"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={getStudentIconUrl(s.id)}
                              alt=""
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-lg object-cover bg-slate-100 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-800 truncate">
                                {s.name}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {s.school} ・ {s.releaseDateLabel}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`px-1.5 py-0.2 rounded-full border text-[9.5px] font-bold shrink-0 ${availabilityChipClass(
                              s.availability
                            )}`}
                          >
                            {s.availability}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Drill-down Student List Modal */}
      {drawerTitle && (
        <div
          onClick={() => setDrawerTitle(null)}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-sky-200 overflow-hidden flex flex-col max-h-[85vh]"
          >
            <div className="px-4 py-3 bg-gradient-to-r from-[#163a63] to-[#0284c7] text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-black truncate">{drawerTitle}</h3>
                {drawerSubtitle && (
                  <p className="text-[11px] text-sky-100 truncate">
                    {drawerSubtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDrawerTitle(null)}
                className="p-1 rounded-lg hover:bg-white/10 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2">
              {drawerStudents.map((s) => (
                <Link
                  key={s.id}
                  href={`/students?id=${s.id}`}
                  className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200 hover:border-[#00aeef] hover:bg-sky-50/50 transition"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getStudentIconUrl(s.id)}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-xl object-cover bg-slate-100 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-black text-slate-800 truncate">
                      {s.name}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {s.school} ・ {s.releaseDateLabel}
                    </div>
                    <div className="flex items-center gap-1 mt-0.5">
                      <span
                        className={`px-1.5 py-0.2 rounded-full border text-[9px] font-bold ${availabilityChipClass(
                          s.availability
                        )}`}
                      >
                        {s.availability}
                      </span>
                      <span
                        className={`px-1.5 py-0.2 rounded border text-[9px] font-bold ${
                          BULLET_BADGE[s.bulletType] || ""
                        }`}
                      >
                        {s.bulletType}
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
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
import { isArchivedUnreleasedNpc } from "@/lib/tierListHelpers";
import {
  availabilityChipClass,
  BULLET_BADGE,
  type RawGalleryCharItem,
  type UnimplStudentGroup,
} from "@/components/analytics/shared";

const AnalyticsPredictionTab = dynamic(
  () =>
    import("@/components/analytics/AnalyticsPredictionTab").then(
      (mod) => mod.AnalyticsPredictionTab
    ),
  { ssr: false }
);
const AnalyticsCombatTab = dynamic(
  () =>
    import("@/components/analytics/AnalyticsCombatTab").then(
      (mod) => mod.AnalyticsCombatTab
    ),
  { ssr: false }
);
const AnalyticsCostumesTab = dynamic(
  () =>
    import("@/components/analytics/AnalyticsCostumesTab").then(
      (mod) => mod.AnalyticsCostumesTab
    ),
  { ssr: false }
);
const AnalyticsDrilldownModal = dynamic(
  () =>
    import("@/components/analytics/AnalyticsDrilldownModal").then(
      (mod) => mod.AnalyticsDrilldownModal
    ),
  { ssr: false }
);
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
              <AnalyticsPredictionTab
                report={report}
                filteredUnimplemented={filteredUnimplemented}
                selectedMonthHistory={selectedMonthHistory}
                selectedSeasonMonth={selectedSeasonMonth}
                setSelectedSeasonMonth={setSelectedSeasonMonth}
                unimplQuery={unimplQuery}
                setUnimplQuery={setUnimplQuery}
                includeSpecialNpcs={includeSpecialNpcs}
                setIncludeSpecialNpcs={setIncludeSpecialNpcs}
                openDrawer={openDrawer}
              />
            )}

            {/* ==================== TAB 4: COMBAT ATTRIBUTE MATRIX ==================== */}
            {activeTab === "combat" && (
              <AnalyticsCombatTab
                report={report}
                combatFilteredStudents={combatFilteredStudents}
                combatCells={combatCells}
                combatSquadFilter={combatSquadFilter}
                setCombatSquadFilter={setCombatSquadFilter}
                combatRoleFilter={combatRoleFilter}
                setCombatRoleFilter={setCombatRoleFilter}
                combatSchoolFilter={combatSchoolFilter}
                setCombatSchoolFilter={setCombatSchoolFilter}
                openDrawer={openDrawer}
              />
            )}

            {/* ==================== TAB 5: COSTUME THEMES ==================== */}
            {activeTab === "costumes" && (
              <AnalyticsCostumesTab
                costumeThemes={report.costumeThemes}
                selectedThemeRow={selectedThemeRow}
                onSelectTheme={setSelectedTheme}
              />
            )}
          </>
        )}
      </main>

      {/* Drill-down Student List Modal */}
      {drawerTitle && (
        <AnalyticsDrilldownModal
          title={drawerTitle}
          subtitle={drawerSubtitle}
          students={drawerStudents}
          onClose={() => setDrawerTitle(null)}
        />
      )}
    </div>
  );
}

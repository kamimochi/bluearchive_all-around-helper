import type { ScheduleItem } from "@/types/schedule";
import { getJstParts, isCollabStudent, isNonPickupPoolBanner } from "@/lib/scheduleHelpers";

export interface RawStudentForAnalytics {
  id: number;
  defaultOrder: number;
  name: string;
  baseName: string;
  school: string;
  club: string;
  availability: string;
  isLimitedCode: number;
  squadType: string;
  tacticRole: string;
  position: string;
  bulletType: string;
  armorType: string;
  weaponType: string;
  altCount: number;
}

export interface AnalyzedStudent {
  id: number;
  defaultOrder: number;
  name: string;
  baseName: string;
  school: string;
  club: string;
  availability: string;
  isLimitedCode: number;
  squadType: string;
  tacticRole: string;
  position: string;
  bulletType: string;
  armorType: string;
  weaponType: string;
  altCount: number;
  releaseAt: number;
  releaseYear: number;
  releaseMonth: number;
  releaseDateLabel: string;
  isLaunch: boolean;
  isAlt: boolean;
  isMainSchool: boolean;
  isCollab: boolean;
  costumeTheme: string | null;
}

export interface YearlyPaceRow {
  year: number;
  total: number;
  monthsCount: number;
  monthlyAvg: number;
  avgIntervalDays: number | null;
  newCharacterCount: number;
  altCount: number;
  mainSchoolCount: number;
  subSchoolCount: number;
  gehennaCount: number;
  trinityCount: number;
  millenniumCount: number;
  permanentCount: number;
  limitedCount: number;
  fesCount: number;
  welfareCount: number;
  students: AnalyzedStudent[];
}

export interface SchoolStatRow {
  school: string;
  group: "main" | "sub";
  total: number;
  sharePct: number;
  uniqueBaseCount: number;
  altCount: number;
  limitedFesCount: number;
  welfareCount: number;
  permanentCount: number;
  byYear: Record<number, number>;
  lastStudent: AnalyzedStudent | null;
  elapsedDays: number | null;
  avgIntervalDays: number | null;
  cycleRatio: number | null;
  clubs: { club: string; count: number }[];
  students: AnalyzedStudent[];
}

export type AnniversaryMilestoneKey =
  | "0_launch"
  | "0_post"
  | "0.5"
  | "1"
  | "1.5"
  | "2"
  | "2.5"
  | "3"
  | "3.5"
  | "4"
  | "4.5"
  | "5"
  | "5.5"
  | "now";

export interface AnniversaryMilestoneMeta {
  key: AnniversaryMilestoneKey;
  unix: number;
  shortLabel: string;
  startLabel?: string;
  endLabel?: string;
  includeLaunch?: boolean;
}

export const ANNIVERSARY_MILESTONES: AnniversaryMilestoneMeta[] = [
  {
    key: "0_launch",
    unix: Math.floor(Date.parse("2021-02-04T00:00:00+09:00") / 1000),
    shortLabel: "0周年(初期含む)",
    startLabel: "0周年（初期45名含む / 2021.02〜）",
    includeLaunch: true,
  },
  {
    key: "0_post",
    unix: Math.floor(Date.parse("2021-02-04T00:00:00+09:00") / 1000),
    shortLabel: "0周年(初期除く)",
    startLabel: "0周年（初期45名除く / 2021.02〜）",
    includeLaunch: false,
  },
  {
    key: "0.5",
    unix: Math.floor(Date.parse("2021-07-29T00:00:00+09:00") / 1000),
    shortLabel: "0.5周年",
    startLabel: "0.5周年（2021.07〜）",
    endLabel: "0.5周年まで（〜2021.07）",
  },
  {
    key: "1",
    unix: Math.floor(Date.parse("2022-01-26T00:00:00+09:00") / 1000),
    shortLabel: "1周年",
    startLabel: "1周年（2022.01 ワカモ〜）",
    endLabel: "1周年まで（〜2022.01）",
  },
  {
    key: "1.5",
    unix: Math.floor(Date.parse("2022-07-20T00:00:00+09:00") / 1000),
    shortLabel: "1.5周年",
    startLabel: "1.5周年（2022.07 水着ホシノ〜）",
    endLabel: "1.5周年まで（〜2022.07）",
  },
  {
    key: "2",
    unix: Math.floor(Date.parse("2023-01-24T00:00:00+09:00") / 1000),
    shortLabel: "2周年",
    startLabel: "2周年（2023.01 ミカ〜）",
    endLabel: "2周年まで（〜2023.01）",
  },
  {
    key: "2.5",
    unix: Math.floor(Date.parse("2023-07-24T00:00:00+09:00") / 1000),
    shortLabel: "2.5周年",
    startLabel: "2.5周年（2023.07 水着ハナコ〜）",
    endLabel: "2.5周年まで（〜2023.07）",
  },
  {
    key: "3",
    unix: Math.floor(Date.parse("2024-01-24T00:00:00+09:00") / 1000),
    shortLabel: "3周年",
    startLabel: "3周年（2024.01 ドレスヒナ〜）",
    endLabel: "3周年まで（〜2024.01）",
  },
  {
    key: "3.5",
    unix: Math.floor(Date.parse("2024-07-22T00:00:00+09:00") / 1000),
    shortLabel: "3.5周年",
    startLabel: "3.5周年（2024.07 臨戦ホシノ〜）",
    endLabel: "3.5周年まで（〜2024.07）",
  },
  {
    key: "4",
    unix: Math.floor(Date.parse("2025-01-20T00:00:00+09:00") / 1000),
    shortLabel: "4周年",
    startLabel: "4周年（2025.01 リオ・制服ネル〜）",
    endLabel: "4周年まで（〜2025.01）",
  },
  {
    key: "4.5",
    unix: Math.floor(Date.parse("2025-07-22T00:00:00+09:00") / 1000),
    shortLabel: "4.5周年",
    startLabel: "4.5周年（2025.07 水着ミカ・ナギサ〜）",
    endLabel: "4.5周年まで（〜2025.07）",
  },
  {
    key: "5",
    unix: Math.floor(Date.parse("2026-01-20T00:00:00+09:00") / 1000),
    shortLabel: "5周年",
    startLabel: "5周年（2026.01 臨戦アリス・ケイ〜）",
    endLabel: "5周年まで（〜2026.01）",
  },
  {
    key: "5.5",
    unix: Math.floor(Date.parse("2026-07-29T00:00:00+09:00") / 1000),
    shortLabel: "5.5周年",
    startLabel: "5.5周年（2026.07 水着イロハ・イブキ〜）",
    endLabel: "5.5周年まで（〜2026.07）",
  },
  {
    key: "now",
    unix: Number.POSITIVE_INFINITY,
    shortLabel: "現在",
    endLabel: "現在（最新）まで",
  },
];

export type AnalyticsPeriodFilter =
  | "all"
  | "post_launch"
  | "since_2023"
  | "since_2024"
  | "recent_365"
  | "anniv_range";

export interface EventCycleCandidate {
  eventSchaleId: number;
  title: string;
  bannerUrl?: string;
  firstStartAt: number;
  firstEndAt: number;
  firstEndDateLabel: string;
  latestStartAt: number;
  latestEndAt: number;
  runCount: number;
  elapsedDaysSinceLast: number;
}

export interface AvailabilityCycleRow {
  availability: "恒常" | "限定" | "フェス限定" | "イベント配布";
  total: number;
  sharePct: number;
  recent365Count: number;
  mainSchoolCount: number;
  subSchoolCount: number;
  lastStudent: AnalyzedStudent | null;
  elapsedDays: number | null;
  avgIntervalDays: number | null;
  cycleRatio: number | null;
  students: AnalyzedStudent[];
}

export interface CostumeThemeRow {
  theme: string;
  count: number;
  limitedFesCount: number;
  welfareCount: number;
  permanentCount: number;
  mainSchoolCount: number;
  subSchoolCount: number;
  years: number[];
  students: AnalyzedStudent[];
}

export interface MonthHistoryRow {
  month: number;
  total: number;
  themes: { theme: string; count: number }[];
  students: AnalyzedStudent[];
}

export interface ProbabilityForecastItem {
  key: string;
  label: string;
  probabilityPct: number;
  reason: string;
  subInfo?: string;
  accent?: string;
  studentId?: number;
  students?: AnalyzedStudent[];
}

export interface NextReleaseProbabilityForecast {
  targetMonth: number;
  nextSchoolProbabilities: ProbabilityForecastItem[];
  nextRaidBossProbabilities: ProbabilityForecastItem[];
  nextGrandAssaultBossProbabilities: ProbabilityForecastItem[];
  nextBulletProbabilities: ProbabilityForecastItem[];
  nextAvailabilityProbabilities: ProbabilityForecastItem[];
  nextKindProbabilities: ProbabilityForecastItem[];
  nextRerunEventProbabilities: ProbabilityForecastItem[];
  methodologyNote: string;
}

export interface FullAnalyticsReport {
  students: AnalyzedStudent[];
  years: number[];
  referenceNowUnix: number;
  periodFilter: AnalyticsPeriodFilter;
  periodLabel: string;
  summary: {
    totalCount: number;
    launchCount: number;
    postLaunchCount: number;
    uniqueBaseCount: number;
    altCount: number;
    mainSchoolCount: number;
    subSchoolCount: number;
    mainSharePct: number;
    subSharePct: number;
    avgPerYearPostLaunch: number;
    avgPerYearInPeriod: number;
    avgPerMonthInPeriod: number;
    avgPerMonthRecent12m: number;
    recent90DaysCount: number;
    recent365DaysCount: number;
    avgIntervalDaysOverall: number | null;
    avgIntervalDaysInPeriod: number | null;
    latestReleaseLabel: string;
    latestStudentName: string;
  };
  yearlyPace: YearlyPaceRow[];
  schoolStats: SchoolStatRow[];
  availabilityCycles: AvailabilityCycleRow[];
  mainSchoolComparison: {
    mainTotal: number;
    subTotal: number;
    mainRecent365: number;
    subRecent365: number;
    mainByYear: YearlyPaceRow[];
  };
  prediction: {
    overdueMainSchools: SchoolStatRow[];
    overdueSubSchools: SchoolStatRow[];
    recentSequence: AnalyzedStudent[];
    eventRerunCandidates: EventCycleCandidate[];
    noAltLongWaitStudents: AnalyzedStudent[];
    monthHistory: MonthHistoryRow[];
    bullets: string[];
    forecast: NextReleaseProbabilityForecast;
  };
  costumeThemes: CostumeThemeRow[];
}

export const MAIN_SCHOOLS = ["ゲヘナ", "トリニティ", "ミレニアム"] as const;
const MAIN_SCHOOL_SET = new Set<string>(MAIN_SCHOOLS);

// Blue Archive JP official launch date: 2021-02-04 12:00 JST
const LAUNCH_UNIX = Math.floor(Date.parse("2021-02-04T12:00:00+09:00") / 1000);
const LAUNCH_CUTOFF_ORDER = 44;

const EXCLUDED_RERUN_EVENT_SCHALE_IDS = new Set<number>([
  807, // 初音ミクのスペシャルライブ
  821, // 虚妄のサンクトゥム攻略戦
  822, // アトラ・ハシースの箱舟占領戦
  823, // プレナパテス決戦
  824, // 復旧作業：D.U.シラトリ区
  831, // とある科学の青春記録
  701, // 特殊作戦・デカグラマトン編
  855, // ゲーム開発部のお掃除大作戦！
  858, // ロア追跡作戦（第2弾）※第1弾を「ロア追跡作戦」として代表表示するため除外
  863, // ロア追跡作戦（第3弾）
]);

const EXCLUDED_RERUN_EVENT_TITLES = [
  "初音ミクのスペシャルライブ",
  "虚妄のサンクトゥム攻略戦",
  "アトラ・ハシースの箱舟占領戦",
  "復旧作業：D.U.シラトリ区",
  "プレナパテス決戦",
  "とある科学の青春記録",
  "特殊作戦・デカグラマトン編",
  "ゲーム開発部のお掃除大作戦",
];

const PERIOD_LABELS: Record<AnalyticsPeriodFilter, string> = {
  all: "全期間（初期含む）",
  post_launch: "初期除く全期間",
  since_2023: "2023年以降",
  since_2024: "2024年以降",
  recent_365: "直近1年間",
  anniv_range: "周年範囲指定",
};

const MILESTONE_BY_KEY = new Map<AnniversaryMilestoneKey, AnniversaryMilestoneMeta>(
  ANNIVERSARY_MILESTONES.map((m) => [m.key, m])
);

function formatShortDateYmd(unixSec: number): string {
  const p = getJstParts(unixSec);
  return `${String(p.year % 100).padStart(2, "0")}/${String(p.month).padStart(2, "0")}/${String(p.day).padStart(2, "0")}`;
}

export function normalizeCostumeTheme(name: string): string | null {
  const m = name.match(/（(.+?)）/);
  if (!m) return null;
  const raw = m[1];
  if (raw.startsWith("水着")) return "水着";
  if (raw.startsWith("臨戦")) return "臨戦";
  return raw;
}

export function isMainSchoolName(school: string): boolean {
  return MAIN_SCHOOL_SET.has(school);
}

function formatDateYmd(unixSec: number): string {
  const p = getJstParts(unixSec);
  return `${p.year}/${String(p.month).padStart(2, "0")}/${String(p.day).padStart(2, "0")}`;
}

function avgDiffDays(timestamps: number[]): number | null {
  if (timestamps.length < 2) return null;
  const sorted = [...timestamps].sort((a, b) => a - b);
  let sum = 0;
  let count = 0;
  for (let i = 1; i < sorted.length; i++) {
    const diff = (sorted[i] - sorted[i - 1]) / 86400;
    if (diff >= 0) {
      sum += diff;
      count++;
    }
  }
  return count > 0 ? sum / count : null;
}

/**
 * Resolves each student's initial release timestamp from launch order,
 * normal pickup banner start times, and neighbor interpolation for welfare students.
 */
export function resolveStudentReleaseMap(
  rawStudents: RawStudentForAnalytics[],
  scheduleItems: ScheduleItem[]
): Map<number, number> {
  const firstGacha = new Map<number, number>();
  for (const item of scheduleItems) {
    if (item.category !== "gacha" || isNonPickupPoolBanner(item) || !item.students?.length) {
      continue;
    }
    for (const ref of item.students) {
      const prev = firstGacha.get(ref.id);
      if (prev === undefined || item.startAt < prev) {
        firstGacha.set(ref.id, item.startAt);
      }
    }
  }

  const sorted = [...rawStudents].sort((a, b) => a.defaultOrder - b.defaultOrder);
  const relMap = new Map<number, number>();

  for (const st of sorted) {
    if (st.defaultOrder <= LAUNCH_CUTOFF_ORDER) {
      relMap.set(st.id, LAUNCH_UNIX);
    } else if (firstGacha.has(st.id)) {
      relMap.set(st.id, firstGacha.get(st.id)!);
    }
  }

  // Interpolate welfare/non-banner students from adjacent defaultOrder students
  for (let i = 0; i < sorted.length; i++) {
    const st = sorted[i];
    if (relMap.has(st.id)) continue;
    let prevTs: number | undefined;
    for (let j = i - 1; j >= 0; j--) {
      if (relMap.has(sorted[j].id)) {
        prevTs = relMap.get(sorted[j].id);
        break;
      }
    }
    let nextTs: number | undefined;
    for (let j = i + 1; j < sorted.length; j++) {
      if (relMap.has(sorted[j].id)) {
        nextTs = relMap.get(sorted[j].id);
        break;
      }
    }
    relMap.set(st.id, prevTs ?? nextTs ?? LAUNCH_UNIX);
  }

  return relMap;
}

export function computeAnalyticsReport(
  rawStudents: RawStudentForAnalytics[],
  scheduleItems: ScheduleItem[],
  options: {
    includeLaunch45?: boolean;
    excludeCollab: boolean;
    periodFilter?: AnalyticsPeriodFilter;
    annivStart?: AnniversaryMilestoneKey;
    annivEnd?: AnniversaryMilestoneKey;
  },
  nowUnix = Math.floor(Date.now() / 1000)
): FullAnalyticsReport {
  const relMap = resolveStudentReleaseMap(rawStudents, scheduleItems);

  // Use the latest known schedule/release date or nowUnix (whichever makes intervals meaningful)
  let maxKnownRelease = LAUNCH_UNIX;
  for (const ts of relMap.values()) {
    if (ts > maxKnownRelease) maxKnownRelease = ts;
  }
  const referenceNowUnix = Math.max(nowUnix, maxKnownRelease);

  const periodFilter: AnalyticsPeriodFilter =
    options.periodFilter ?? (options.includeLaunch45 === false ? "post_launch" : "all");

  const startKey: AnniversaryMilestoneKey = options.annivStart ?? "1";
  const endKey: AnniversaryMilestoneKey = options.annivEnd ?? "now";
  const startMeta = MILESTONE_BY_KEY.get(startKey) ?? ANNIVERSARY_MILESTONES[0];
  const endMeta =
    MILESTONE_BY_KEY.get(endKey) ?? ANNIVERSARY_MILESTONES[ANNIVERSARY_MILESTONES.length - 1];

  const periodLabel =
    periodFilter === "anniv_range"
      ? `${startMeta.shortLabel}〜${endMeta.shortLabel}`
      : PERIOD_LABELS[periodFilter];

  const since2023Unix = Math.floor(Date.parse("2023-01-01T00:00:00+09:00") / 1000);
  const since2024Unix = Math.floor(Date.parse("2024-01-01T00:00:00+09:00") / 1000);
  const recent365Cutoff = referenceNowUnix - 365 * 86400;

  let periodSpanStartUnix = LAUNCH_UNIX;
  let periodSpanEndUnix = referenceNowUnix;
  if (periodFilter === "since_2023") periodSpanStartUnix = since2023Unix;
  else if (periodFilter === "since_2024") periodSpanStartUnix = since2024Unix;
  else if (periodFilter === "recent_365") periodSpanStartUnix = recent365Cutoff;
  else if (periodFilter === "anniv_range") {
    periodSpanStartUnix = startMeta.unix;
    if (endMeta.key !== "now" && Number.isFinite(endMeta.unix)) {
      periodSpanEndUnix = Math.min(referenceNowUnix, Math.max(startMeta.unix, endMeta.unix));
    }
  }

  const enrichedAll: AnalyzedStudent[] = [...rawStudents]
    .sort((a, b) => a.defaultOrder - b.defaultOrder)
    .map((st) => {
      const releaseAt = relMap.get(st.id) ?? LAUNCH_UNIX;
      const p = getJstParts(releaseAt);
      const isLaunch = st.defaultOrder <= LAUNCH_CUTOFF_ORDER;
      const isAlt = st.name !== st.baseName;
      const isCollab = isCollabStudent(st.id, st.school, st.name);
      return {
        ...st,
        releaseAt,
        releaseYear: p.year,
        releaseMonth: p.month,
        releaseDateLabel: formatDateYmd(releaseAt),
        isLaunch,
        isAlt,
        isMainSchool: isMainSchoolName(st.school),
        isCollab,
        costumeTheme: normalizeCostumeTheme(st.name),
      };
    });

  const matchesPeriod = (st: AnalyzedStudent): boolean => {
    if (periodFilter === "all") return true;
    if (periodFilter === "post_launch") return !st.isLaunch;
    if (periodFilter === "since_2023") return !st.isLaunch && st.releaseYear >= 2023;
    if (periodFilter === "since_2024") return !st.isLaunch && st.releaseYear >= 2024;
    if (periodFilter === "anniv_range") {
      if (st.isLaunch && !startMeta.includeLaunch) return false;
      if (st.releaseAt < startMeta.unix) return false;
      if (endMeta.key !== "now" && st.releaseAt >= endMeta.unix) return false;
      return true;
    }
    return !st.isLaunch && st.releaseAt >= recent365Cutoff;
  };

  const filteredStudents = enrichedAll.filter((st) => {
    if (options.excludeCollab && st.isCollab) return false;
    return matchesPeriod(st);
  });

  // Always maintain full non-collab list for certain cross-era comparisons
  const nonLaunchAll = enrichedAll.filter(
    (st) => !st.isLaunch && (!options.excludeCollab || !st.isCollab)
  );

  const yearsSet = new Set<number>();
  for (const st of filteredStudents) yearsSet.add(st.releaseYear);
  const years = [...yearsSet].sort((a, b) => a - b);

  // Yearly pace breakdown
  const maxRefParts = getJstParts(referenceNowUnix);
  const yearlyPace: YearlyPaceRow[] = years.map((yr) => {
    const list = filteredStudents.filter((s) => s.releaseYear === yr);
    let monthsCount = 12;
    if (yr === 2021) monthsCount = 11; // Feb 4 - Dec
    else if (yr === maxRefParts.year) monthsCount = Math.max(1, maxRefParts.month);

    const nonLaunchTimestamps = list
      .filter((s) => !s.isLaunch)
      .map((s) => s.releaseAt);
    const interval = avgDiffDays(nonLaunchTimestamps);

    return {
      year: yr,
      total: list.length,
      monthsCount,
      monthlyAvg: Number((list.length / monthsCount).toFixed(2)),
      avgIntervalDays: interval !== null ? Number(interval.toFixed(1)) : null,
      newCharacterCount: list.filter((s) => !s.isAlt).length,
      altCount: list.filter((s) => s.isAlt).length,
      mainSchoolCount: list.filter((s) => s.isMainSchool).length,
      subSchoolCount: list.filter((s) => !s.isMainSchool).length,
      gehennaCount: list.filter((s) => s.school === "ゲヘナ").length,
      trinityCount: list.filter((s) => s.school === "トリニティ").length,
      millenniumCount: list.filter((s) => s.school === "ミレニアム").length,
      permanentCount: list.filter(
        (s) => s.availability === "恒常" || s.availability === "アーカイブ募集"
      ).length,
      limitedCount: list.filter((s) => s.availability === "限定").length,
      fesCount: list.filter((s) => s.availability === "フェス限定").length,
      welfareCount: list.filter((s) => s.availability === "イベント配布").length,
      students: list,
    };
  });

  // School stats (aggregate counts within period, with fallback cycle metrics when period has <2 waves)
  const totalCount = filteredStudents.length;
  const bySchoolPeriod = new Map<string, AnalyzedStudent[]>();
  for (const st of filteredStudents) {
    const arr = bySchoolPeriod.get(st.school) || [];
    arr.push(st);
    bySchoolPeriod.set(st.school, arr);
  }
  const bySchoolAllPostLaunch = new Map<string, AnalyzedStudent[]>();
  for (const st of nonLaunchAll) {
    const arr = bySchoolAllPostLaunch.get(st.school) || [];
    arr.push(st);
    bySchoolAllPostLaunch.set(st.school, arr);
  }
  const allSchoolNames = new Set<string>([
    ...bySchoolPeriod.keys(),
    ...bySchoolAllPostLaunch.keys(),
  ]);

  const computeWaveDates = (arr: AnalyzedStudent[]) => {
    const dates = arr
      .filter((s) => !s.isLaunch)
      .map((s) => s.releaseAt)
      .sort((a, b) => a - b);
    const waveDates: number[] = [];
    for (const d of dates) {
      if (waveDates.length === 0 || d - waveDates[waveDates.length - 1] >= 14 * 86400) {
        waveDates.push(d);
      }
    }
    return waveDates;
  };

  const schoolStats: SchoolStatRow[] = [...allSchoolNames]
    .map((school) => {
      const list = bySchoolPeriod.get(school) || [];
      const postList = bySchoolAllPostLaunch.get(school) || [];
      const byYear: Record<number, number> = {};
      const clubMap = new Map<string, number>();
      const baseSet = new Set<string>();
      for (const s of list) {
        byYear[s.releaseYear] = (byYear[s.releaseYear] || 0) + 1;
        clubMap.set(s.club || "未所属", (clubMap.get(s.club || "未所属") || 0) + 1);
        baseSet.add(s.baseName);
      }

      const sortedDesc = [...list].sort((a, b) => b.defaultOrder - a.defaultOrder);
      const postSortedDesc = [...postList].sort((a, b) => b.defaultOrder - a.defaultOrder);
      const lastStudent = sortedDesc[0] || postSortedDesc[0] || null;
      const elapsedDays = lastStudent
        ? Math.max(0, Math.floor((referenceNowUnix - lastStudent.releaseAt) / 86400))
        : null;

      const periodWaveDates = computeWaveDates(list);
      const waveDates =
        periodWaveDates.length >= 2 ? periodWaveDates : computeWaveDates(postList);
      const avgInterval = avgDiffDays(waveDates);
      const cycleRatio =
        elapsedDays !== null && avgInterval !== null && avgInterval > 0
          ? Number((elapsedDays / avgInterval).toFixed(2))
          : null;

      return {
        school,
        group: isMainSchoolName(school) ? ("main" as const) : ("sub" as const),
        total: list.length,
        sharePct: totalCount > 0 ? Number(((list.length / totalCount) * 100).toFixed(1)) : 0,
        uniqueBaseCount: baseSet.size,
        altCount: list.filter((s) => s.isAlt).length,
        limitedFesCount: list.filter(
          (s) => s.availability === "限定" || s.availability === "フェス限定"
        ).length,
        welfareCount: list.filter((s) => s.availability === "イベント配布").length,
        permanentCount: list.filter(
          (s) => s.availability === "恒常" || s.availability === "アーカイブ募集"
        ).length,
        byYear,
        lastStudent,
        elapsedDays,
        avgIntervalDays: avgInterval !== null ? Number(avgInterval.toFixed(0)) : null,
        cycleRatio,
        clubs: [...clubMap.entries()]
          .map(([club, count]) => ({ club, count }))
          .sort((a, b) => b.count - a.count),
        students: sortedDesc,
      };
    })
    .filter((row) => row.total > 0 || row.lastStudent !== null)
    .sort((a, b) => b.total - a.total);

  // Availability cycle stats (恒常・限定・フェス限定・イベント配布)
  const AVAILABILITY_CATS = ["恒常", "限定", "フェス限定", "イベント配布"] as const;
  const mapAvailCat = (avail: string): (typeof AVAILABILITY_CATS)[number] | null => {
    if (avail === "アーカイブ募集" || avail === "恒常") return "恒常";
    if (avail === "限定" || avail === "フェス限定" || avail === "イベント配布") return avail;
    return null;
  };
  const availabilityCycles: AvailabilityCycleRow[] = AVAILABILITY_CATS.map((cat) => {
    const list = filteredStudents.filter((s) => mapAvailCat(s.availability) === cat);
    const postList = nonLaunchAll.filter((s) => mapAvailCat(s.availability) === cat);
    const sortedDesc = [...list].sort((a, b) => b.defaultOrder - a.defaultOrder);
    const postSortedDesc = [...postList].sort((a, b) => b.defaultOrder - a.defaultOrder);
    const lastStudent = sortedDesc[0] || postSortedDesc[0] || null;
    const elapsedDays = lastStudent
      ? Math.max(0, Math.floor((referenceNowUnix - lastStudent.releaseAt) / 86400))
      : null;

    const dedupeBannerWaves = (arr: AnalyzedStudent[]) => {
      const ds = arr
        .filter((s) => !s.isLaunch)
        .map((s) => s.releaseAt)
        .sort((a, b) => a - b);
      const waves: number[] = [];
      for (const d of ds) {
        if (waves.length === 0 || d - waves[waves.length - 1] >= 5 * 86400) {
          waves.push(d);
        }
      }
      return waves;
    };

    const periodWaves = dedupeBannerWaves(list);
    const waveDates = periodWaves.length >= 2 ? periodWaves : dedupeBannerWaves(postList);
    const avgInterval = avgDiffDays(waveDates);
    const cycleRatio =
      elapsedDays !== null && avgInterval !== null && avgInterval > 0
        ? Number((elapsedDays / avgInterval).toFixed(2))
        : null;

    return {
      availability: cat,
      total: list.length,
      sharePct: totalCount > 0 ? Number(((list.length / totalCount) * 100).toFixed(1)) : 0,
      recent365Count: postList.filter((s) => s.releaseAt >= recent365Cutoff).length,
      mainSchoolCount: list.filter((s) => s.isMainSchool).length,
      subSchoolCount: list.filter((s) => !s.isMainSchool).length,
      lastStudent,
      elapsedDays,
      avgIntervalDays: avgInterval !== null ? Number(avgInterval.toFixed(0)) : null,
      cycleRatio,
      students: sortedDesc,
    };
  });

  // Summary KPIs
  const uniqueBaseSet = new Set(filteredStudents.map((s) => s.baseName));
  const launchCount = filteredStudents.filter((s) => s.isLaunch).length;
  const postLaunchCount = filteredStudents.filter((s) => !s.isLaunch).length;
  const recent90Cutoff = referenceNowUnix - 90 * 86400;
  const recent365List = nonLaunchAll.filter((s) => s.releaseAt >= recent365Cutoff);
  const recent90List = nonLaunchAll.filter((s) => s.releaseAt >= recent90Cutoff);
  const mainSchoolCount = filteredStudents.filter((s) => s.isMainSchool).length;
  const subSchoolCount = filteredStudents.length - mainSchoolCount;
  const elapsedMonthsSinceLaunch = Math.max(
    1,
    (referenceNowUnix - LAUNCH_UNIX) / (86400 * 30.4375)
  );
  const avgPerYearPostLaunch = Number(
    ((nonLaunchAll.length / elapsedMonthsSinceLaunch) * 12).toFixed(1)
  );
  const elapsedMonthsInPeriod = Math.max(
    1,
    (periodSpanEndUnix - periodSpanStartUnix) / (86400 * 30.4375)
  );
  const periodNonLaunchList = filteredStudents.filter((s) => !s.isLaunch);
  const paceDenominatorCount =
    periodFilter === "all" ? periodNonLaunchList.length : filteredStudents.length;
  const avgPerMonthInPeriod = Number(
    (paceDenominatorCount / elapsedMonthsInPeriod).toFixed(2)
  );
  const avgPerYearInPeriod = Number(
    ((paceDenominatorCount / elapsedMonthsInPeriod) * 12).toFixed(1)
  );
  const overallInterval = avgDiffDays(nonLaunchAll.map((s) => s.releaseAt));
  const periodInterval = avgDiffDays(periodNonLaunchList.map((s) => s.releaseAt));
  const latestStudent =
    filteredStudents.length > 0
      ? filteredStudents[filteredStudents.length - 1]
      : enrichedAll[enrichedAll.length - 1] || null;

  // Prediction insights
  const overdueMainSchools = schoolStats
    .filter((s) => s.group === "main" && s.school !== "その他")
    .sort((a, b) => (b.cycleRatio ?? b.elapsedDays ?? 0) - (a.cycleRatio ?? a.elapsedDays ?? 0));
  const overdueSubSchools = schoolStats
    .filter((s) => s.group === "sub" && s.school !== "その他")
    .sort((a, b) => (b.cycleRatio ?? (b.elapsedDays ?? 0) / 100) - (a.cycleRatio ?? (a.elapsedDays ?? 0) / 100));

  const recentSequence = [...filteredStudents].slice(-24).reverse();

  // Event rerun candidates (only initial run, elapsed >= 180d, no rerun entry yet)
  const eventsBySchaleId = new Map<number, ScheduleItem[]>();
  for (const item of scheduleItems) {
    if (
      item.category !== "event" ||
      !item.eventSchaleId ||
      item.isPermanentAddition
    ) {
      continue;
    }
    const arr = eventsBySchaleId.get(item.eventSchaleId) || [];
    arr.push(item);
    eventsBySchaleId.set(item.eventSchaleId, arr);
  }
  const eventRerunCandidates: EventCycleCandidate[] = [];
  for (const [schaleId, runs] of eventsBySchaleId.entries()) {
    const sortedRuns = [...runs].sort((a, b) => a.startAt - b.startAt);
    const hasRerun = sortedRuns.some((r) => r.isRerun);
    const first = sortedRuns[0];
    if (
      EXCLUDED_RERUN_EVENT_SCHALE_IDS.has(schaleId) ||
      EXCLUDED_RERUN_EVENT_TITLES.some((t) => first.title.includes(t))
    ) {
      continue;
    }
    const latest = sortedRuns[sortedRuns.length - 1];
    const elapsedDays = Math.floor((referenceNowUnix - latest.endAt) / 86400);
    if (!hasRerun && sortedRuns.length === 1 && elapsedDays >= 180) {
      const displayTitle = first.title.replace(/（第1弾）$/, "");
      eventRerunCandidates.push({
        eventSchaleId: schaleId,
        title: displayTitle,
        bannerUrl: first.bannerUrl,
        firstStartAt: first.startAt,
        firstEndAt: first.endAt,
        firstEndDateLabel: formatShortDateYmd(first.endAt),
        latestStartAt: latest.startAt,
        latestEndAt: latest.endAt,
        runCount: sortedRuns.length,
        elapsedDaysSinceLast: elapsedDays,
      });
    }
  }
  eventRerunCandidates.sort((a, b) => b.elapsedDaysSinceLast - a.elapsedDaysSinceLast);

  // Base students without any alt costume, longest waiting
  const noAltLongWaitStudents = [...enrichedAll]
    .filter((s) => !s.isCollab && s.altCount === 0 && !s.isAlt)
    .sort((a, b) => a.releaseAt - b.releaseAt || a.defaultOrder - b.defaultOrder)
    .slice(0, 24);

  // Calendar month history (1..12) across years (non-launch + launch info noted)
  const monthHistory: MonthHistoryRow[] = Array.from({ length: 12 }, (_, idx) => {
    const month = idx + 1;
    const list = nonLaunchAll
      .filter((s) => s.releaseMonth === month)
      .sort((a, b) => b.releaseAt - a.releaseAt);
    const themeMap = new Map<string, number>();
    for (const s of list) {
      if (s.costumeTheme) {
        themeMap.set(s.costumeTheme, (themeMap.get(s.costumeTheme) || 0) + 1);
      }
    }
    return {
      month,
      total: list.length,
      themes: [...themeMap.entries()]
        .map(([theme, count]) => ({ theme, count }))
        .sort((a, b) => b.count - a.count),
      students: list,
    };
  });

  // Costume themes aggregation
  const themeBuckets = new Map<string, AnalyzedStudent[]>();
  for (const st of filteredStudents) {
    if (!st.costumeTheme) continue;
    const arr = themeBuckets.get(st.costumeTheme) || [];
    arr.push(st);
    themeBuckets.set(st.costumeTheme, arr);
  }
  const costumeThemes: CostumeThemeRow[] = [...themeBuckets.entries()]
    .map(([theme, list]) => {
      const sorted = [...list].sort((a, b) => b.releaseAt - a.releaseAt);
      const yrs = [...new Set(list.map((s) => s.releaseYear))].sort((a, b) => a - b);
      return {
        theme,
        count: list.length,
        limitedFesCount: list.filter(
          (s) => s.availability === "限定" || s.availability === "フェス限定"
        ).length,
        welfareCount: list.filter((s) => s.availability === "イベント配布").length,
        permanentCount: list.filter(
          (s) => s.availability === "恒常" || s.availability === "アーカイブ募集"
        ).length,
        mainSchoolCount: list.filter((s) => s.isMainSchool).length,
        subSchoolCount: list.filter((s) => !s.isMainSchool).length,
        years: yrs,
        students: sorted,
      };
    })
    .sort((a, b) => b.count - a.count);

  // Build readable prediction summary bullets based strictly on computed numbers
  const bullets: string[] = [];
  const mainRecent365 = recent365List.filter((s) => s.isMainSchool).length;
  const subRecent365 = recent365List.length - mainRecent365;
  bullets.push(
    `直近1年間（365日）の実装数は計 ${recent365List.length} 名（月平均 ${(recent365List.length / 12).toFixed(1)} 名）で、メイン3校が ${mainRecent365} 名（${recent365List.length ? Math.round((mainRecent365 / recent365List.length) * 100) : 0}%）、サブ学園が ${subRecent365} 名（${recent365List.length ? Math.round((subRecent365 / recent365List.length) * 100) : 0}%）です。`
  );
  if (overdueMainSchools[0]) {
    const topM = overdueMainSchools[0];
    bullets.push(
      `メイン3校の中で最も実装間隔が空いているのは「${topM.school}」（最終：${topM.lastStudent?.name ?? "—"}／${topM.elapsedDays ?? 0}日経過${topM.avgIntervalDays ? `・平均周期 ${topM.avgIntervalDays}日` : ""}）です。`
    );
  }
  if (overdueSubSchools[0]) {
    const topS = overdueSubSchools[0];
    bullets.push(
      `サブ学園でサイクル比・未実装期間が長い学園は「${topS.school}」（最終：${topS.lastStudent?.name ?? "—"}／${topS.elapsedDays ?? 0}日経過${topS.avgIntervalDays ? `・平均周期 ${topS.avgIntervalDays}日` : ""}）です。`
    );
  }
  const latest5 = recentSequence.slice(0, 6);
  const latest5MainCount = latest5.filter((s) => s.isMainSchool).length;
  const latest5NewCount = latest5.filter((s) => !s.isAlt).length;
  bullets.push(
    `直近6名の内訳はメイン3校 ${latest5MainCount} 名・サブ学園 ${6 - latest5MainCount} 名、新規キャラ ${latest5NewCount} 名・別衣装 ${6 - latest5NewCount} 名となっています。`
  );
  if (eventRerunCandidates[0]) {
    const ev = eventRerunCandidates[0];
    bullets.push(
      `未復刻イベントの中で最も経過日数が長いのは「${ev.title}」（終了 ${ev.firstEndDateLabel} から ${ev.elapsedDaysSinceLast} 日経過）です。`
    );
  }

  // --- Statistical Probability Forecasting (based strictly on historical frequencies & cycle pressure) ---
  const normalizeToPct = <T extends { weight: number }>(
    entries: T[]
  ): (T & { probabilityPct: number })[] => {
    const positive = entries.filter((e) => Number.isFinite(e.weight) && e.weight > 0);
    const totalW = positive.reduce((s, e) => s + e.weight, 0);
    if (!positive.length || totalW <= 0) return [];
    const sorted = [...positive].sort((a, b) => b.weight - a.weight);
    const out = sorted.map((e) => ({
      ...e,
      probabilityPct: Number(((e.weight / totalW) * 100).toFixed(1)),
    }));
    const sumPct = Number(out.reduce((s, e) => s + e.probabilityPct, 0).toFixed(1));
    if (out.length > 0 && Math.abs(100 - sumPct) >= 0.05) {
      out[0].probabilityPct = Number(
        Math.max(0.1, out[0].probabilityPct + (100 - sumPct)).toFixed(1)
      );
    }
    return out;
  };

  const targetMonth = getJstParts(referenceNowUnix).month;
  const nextMonth = (targetMonth % 12) + 1;
  const monthTargetStudents = nonLaunchAll.filter((s) => s.releaseMonth === targetMonth);
  const monthNextStudents = nonLaunchAll.filter((s) => s.releaseMonth === nextMonth);
  const seasonalStudents = nonLaunchAll.filter(
    (s) => s.releaseMonth === targetMonth || s.releaseMonth === nextMonth
  );
  const recent180Cutoff = referenceNowUnix - 180 * 86400;
  const recent180List = nonLaunchAll.filter((s) => s.releaseAt >= recent180Cutoff);
  const lastReleasedStudent = nonLaunchAll[nonLaunchAll.length - 1] || null;

  // Empirical consecutive-batch probability (same attribute in back-to-back releases / <=21d window)
  const calcConsecutiveRate = (pred: (s: AnalyzedStudent) => string | boolean): number => {
    if (nonLaunchAll.length < 2) return 0;
    let same = 0;
    for (let i = 1; i < nonLaunchAll.length; i++) {
      if (pred(nonLaunchAll[i]) === pred(nonLaunchAll[i - 1])) same++;
    }
    return same / (nonLaunchAll.length - 1);
  };
  const schoolRepeatRate = calcConsecutiveRate((s) => s.school);

  // 1) Next School Probability Forecast (baseline + seasonal month + 180d trend + consecutive wave + cycle pressure)
  const schoolRaw = schoolStats
    .filter((st) => st.school !== "その他" && st.lastStudent)
    .map((st) => {
      const postList = bySchoolAllPostLaunch.get(st.school) || [];
      const baseRate = (postList.length + 1) / (nonLaunchAll.length + schoolStats.length);
      const elapsed = st.elapsedDays ?? 0;
      const cycle = st.cycleRatio ?? Math.min(2.2, elapsed / 150);
      const mTargetHits = monthTargetStudents.filter((s) => s.school === st.school).length;
      const seasonalHits = seasonalStudents.filter((s) => s.school === st.school).length;
      const seasonalRate =
        seasonalStudents.length > 0
          ? (seasonalHits + 0.5) / (seasonalStudents.length + schoolStats.length * 0.5)
          : baseRate;
      const recent180Hits = recent180List.filter((s) => s.school === st.school).length;
      const recent180Rate =
        recent180List.length > 0
          ? (recent180Hits + 0.35) / (recent180List.length + schoolStats.length * 0.35)
          : baseRate;
      // Allow same-school consecutive event waves instead of heavily penalizing recent releases
      const cooldown =
        elapsed <= 21
          ? 0.58 + Math.min(0.45, schoolRepeatRate * 2.2)
          : elapsed <= 45
            ? 0.82
            : 1.0;
      const isLastSchool = lastReleasedStudent?.school === st.school;
      const consecutiveBonus = isLastSchool ? 0.92 + Math.min(0.4, schoolRepeatRate * 1.5) : 1.0;
      const cycleFactor = 0.45 + Math.min(2.3, Math.pow(Math.max(0.15, cycle), 1.18));
      const weight =
        (baseRate * 0.35 + seasonalRate * 0.3 + recent180Rate * 0.35) *
        cycleFactor *
        cooldown *
        consecutiveBonus;
      return {
        key: st.school,
        label: st.school,
        weight,
        reason: `${elapsed}日経過${st.avgIntervalDays ? ` / 平均約${st.avgIntervalDays}日周期 (${(st.cycleRatio ?? 0).toFixed(2)}x)` : ""}・直近: ${st.lastStudent?.name ?? "—"}`,
        subInfo: `${st.group === "main" ? "メイン3校" : "サブ学園"} ・ 直近半年 ${recent180Hits}名 ・ 過去${targetMonth}月 ${mTargetHits}名`,
        students: st.students,
      };
    });
  const nextSchoolProbabilities: ProbabilityForecastItem[] = normalizeToPct(schoolRaw).map(
    ({ weight: _w, ...rest }) => rest
  );

  // 2) Next Raid / Grand Assault Boss Probability Forecast
  const buildBossForecast = (cat: "total_assault" | "grand_assault"): ProbabilityForecastItem[] => {
    const runs = scheduleItems
      .filter((it) => it.category === cat && it.bossName && it.startAt <= referenceNowUnix)
      .sort((a, b) => a.startAt - b.startAt);
    const byBoss = new Map<string, ScheduleItem[]>();
    for (const r of runs) {
      const name = r.bossName!;
      const arr = byBoss.get(name) || [];
      arr.push(r);
      byBoss.set(name, arr);
    }
    const recentRunCutoff = referenceNowUnix - 400 * 86400;
    const raw = [...byBoss.entries()].map(([bossName, list]) => {
      const last = list[list.length - 1];
      const elapsedDays = Math.max(0, Math.floor((referenceNowUnix - last.startAt) / 86400));
      const avgInt = avgDiffDays(list.map((x) => x.startAt)) ?? 180;
      const ratio = elapsedDays / Math.max(60, avgInt);
      const recentCount = list.filter((x) => x.startAt >= recentRunCutoff).length;
      const cooldown = elapsedDays <= 45 ? 0.12 : elapsedDays <= 90 ? 0.45 : 1.0;
      const frequencyBoost = 0.7 + Math.min(0.8, (list.length / Math.max(1, runs.length)) * 8);
      const recentWeight = recentCount > 0 ? 1.15 : 0.9;
      const weight =
        Math.pow(Math.max(0.2, Math.min(2.8, ratio)), 1.45) *
        frequencyBoost *
        recentWeight *
        cooldown;
      return {
        key: `${cat}-${bossName}`,
        label: bossName,
        weight,
        reason: `前回開催 ${formatShortDateYmd(last.startAt)}（${elapsedDays}日前）・通算${list.length}回・平均約${Math.round(avgInt)}日周期`,
        subInfo: [last.terrain, last.armorType].filter(Boolean).join(" / "),
      };
    });
    return normalizeToPct(raw).map(({ weight: _w, ...rest }) => rest);
  };
  const nextRaidBossProbabilities = buildBossForecast("total_assault");
  const nextGrandAssaultBossProbabilities = buildBossForecast("grand_assault");

  // 3) Next Attack Type Probability Forecast (incorporates 180d momentum trend & consecutive rate)
  const BULLET_ORDER = ["爆発", "貫通", "神秘", "振動"] as const;
  const lastBullet = lastReleasedStudent?.bulletType || "";
  const bulletRaw = BULLET_ORDER.map((bt) => {
    const allList = nonLaunchAll.filter((s) => s.bulletType === bt);
    const rec365 = recent365List.filter((s) => s.bulletType === bt);
    const rec180 = recent180List.filter((s) => s.bulletType === bt);
    const last = allList[allList.length - 1] || null;
    const elapsedDays = last
      ? Math.max(0, Math.floor((referenceNowUnix - last.releaseAt) / 86400))
      : 60;
    const avgInt = avgDiffDays(allList.map((s) => s.releaseAt)) ?? 35;
    const rec180Share = (rec180.length + 0.8) / (recent180List.length + 3.2);
    const rec365Share = (rec365.length + 1) / (recent365List.length + 4);
    const allShare = (allList.length + 1) / (nonLaunchAll.length + 4);
    // Markov P(bt | prevBullet)
    let prevMatch = 0;
    let prevMatchAndNext = 0;
    for (let i = 1; i < nonLaunchAll.length; i++) {
      if (nonLaunchAll[i - 1].bulletType === lastBullet) {
        prevMatch++;
        if (nonLaunchAll[i].bulletType === bt) prevMatchAndNext++;
      }
    }
    const markovShare = prevMatch >= 4 ? (prevMatchAndNext + 0.5) / (prevMatch + 2) : rec365Share;
    const pressure = 0.65 + Math.min(1.5, elapsedDays / Math.max(14, avgInt));
    const weight = (rec180Share * 0.4 + rec365Share * 0.25 + allShare * 0.2 + markovShare * 0.15) * pressure;
    return {
      key: bt,
      label: bt,
      weight,
      reason: `直近半年 ${rec180.length}名・1年 ${rec365.length}名・最終 ${last?.name ?? "—"}（${elapsedDays}日前）`,
      subInfo: `通算 ${allList.length}名`,
      students: [...allList].reverse(),
    };
  });
  const nextBulletProbabilities: ProbabilityForecastItem[] = normalizeToPct(bulletRaw).map(
    ({ weight: _w, ...rest }) => rest
  );

  // 4) Next Availability Category Probability Forecast (strict monthly seasonality + consecutive wave Markov + cycle)
  const lastAvail = lastReleasedStudent?.availability || "恒常";
  const availRaw = availabilityCycles.map((row) => {
    const rec365Share = (row.recent365Count + 0.5) / (recent365List.length + 2);
    const rec180Count = recent180List.filter((s) => s.availability === row.availability).length;
    const rec180Share = (rec180Count + 0.4) / (recent180List.length + 1.6);

    // Monthly seasonality directly computed from historical JP releases (70% current month, 30% next month)
    const mCurHits = monthTargetStudents.filter((s) => s.availability === row.availability).length;
    const mNextHits = monthNextStudents.filter((s) => s.availability === row.availability).length;
    const mCurRate =
      monthTargetStudents.length > 0 ? (mCurHits + 0.15) / (monthTargetStudents.length + 0.6) : rec365Share;
    const mNextRate =
      monthNextStudents.length > 0 ? (mNextHits + 0.15) / (monthNextStudents.length + 0.6) : rec365Share;
    const monthSeasonalRate = mCurRate * 0.72 + mNextRate * 0.28;

    // Markov P(av | prevAv): captures consecutive Limited / Fes / Standard waves
    let prevTotal = 0;
    let prevToAv = 0;
    for (let i = 1; i < nonLaunchAll.length; i++) {
      if (nonLaunchAll[i - 1].availability === lastAvail) {
        prevTotal++;
        if (nonLaunchAll[i].availability === row.availability) prevToAv++;
      }
    }
    const transProb = prevTotal >= 3 ? (prevToAv + 0.3) / (prevTotal + 1.2) : rec365Share;

    const ratio = row.cycleRatio ?? 0.6;
    const pressure = 0.6 + Math.min(1.85, Math.max(0.25, ratio));
    // Give Fes very low off-season baseline when zero historical Fes happened in both targetMonth & nextMonth
    const hasSeasonalFes = row.availability !== "フェス限定" || mCurHits > 0 || mNextHits > 0;
    const fesGate = hasSeasonalFes ? 1.0 : 0.12;

    const blendedPrior =
      monthSeasonalRate * 0.45 +
      transProb * 0.25 +
      rec180Share * 0.18 +
      rec365Share * 0.12;
    const weight = blendedPrior * pressure * fesGate;
    return {
      key: row.availability,
      label: row.availability,
      weight,
      reason: `${row.elapsedDays ?? 0}日経過${row.avgIntervalDays ? ` / 平均約${row.avgIntervalDays}日周期` : ""}・直近半年 ${rec180Count}名`,
      subInfo: `過去${targetMonth}月 ${mCurHits}/${monthTargetStudents.length}名 ・ 連続遷移目安 ${Math.round(transProb * 100)}% ・ 直近: ${row.lastStudent?.name ?? "—"}`,
      students: row.students,
    };
  });
  const nextAvailabilityProbabilities: ProbabilityForecastItem[] = normalizeToPct(availRaw).map(
    ({ weight: _w, ...rest }) => rest
  );

  // 5) Next New Character vs Alt Costume Probability (recent 180d trend + Markov streak + streak-breaker balance)
  const recNew = recent365List.filter((s) => !s.isAlt).length;
  const recAlt = recent365List.length - recNew;
  const rec180New = recent180List.filter((s) => !s.isAlt).length;
  const rec180Alt = recent180List.length - rec180New;
  const allNew = nonLaunchAll.filter((s) => !s.isAlt).length;
  const allAlt = nonLaunchAll.length - allNew;
  const recent6 = nonLaunchAll.slice(-6);
  const recent6New = recent6.filter((s) => !s.isAlt).length;
  const recent6Alt = recent6.length - recent6New;
  const lastWasAlt = Boolean(lastReleasedStudent?.isAlt);

  let sameKindPrev = 0;
  let sameKindToNew = 0;
  for (let i = 1; i < nonLaunchAll.length; i++) {
    if (Boolean(nonLaunchAll[i - 1].isAlt) === lastWasAlt) {
      sameKindPrev++;
      if (!nonLaunchAll[i].isAlt) sameKindToNew++;
    }
  }
  const transToNew = sameKindPrev >= 4 ? (sameKindToNew + 0.5) / (sameKindPrev + 1) : 0.5;
  const transToAlt = 1 - transToNew;

  const newBase =
    (rec180New / Math.max(1, recent180List.length)) * 0.4 +
    (recNew / Math.max(1, recent365List.length)) * 0.3 +
    (allNew / Math.max(1, nonLaunchAll.length)) * 0.15 +
    transToNew * 0.15;
  const altBase =
    (rec180Alt / Math.max(1, recent180List.length)) * 0.4 +
    (recAlt / Math.max(1, recent365List.length)) * 0.3 +
    (allAlt / Math.max(1, nonLaunchAll.length)) * 0.15 +
    transToAlt * 0.15;
  const nextKindProbabilities: ProbabilityForecastItem[] = normalizeToPct([
    {
      key: "new_char",
      label: "完全新規キャラ",
      weight: newBase * (recent6New >= 5 ? 0.82 : recent6Alt >= 5 ? 1.18 : 1.0),
      reason: `直近半年 ${rec180New}/${recent180List.length}名・1年 ${recNew}名 (${Math.round((recNew / Math.max(1, recent365List.length)) * 100)}%)`,
      subInfo: `連続遷移目安 ${Math.round(transToNew * 100)}% ・ 初期除く通算 ${allNew}名`,
    },
    {
      key: "alt_costume",
      label: "既存生徒の別衣装",
      weight: altBase * (recent6Alt >= 5 ? 0.82 : recent6New >= 5 ? 1.18 : 1.0),
      reason: `直近半年 ${rec180Alt}/${recent180List.length}名・1年 ${recAlt}名 (${Math.round((recAlt / Math.max(1, recent365List.length)) * 100)}%)`,
      subInfo: `連続遷移目安 ${Math.round(transToAlt * 100)}% ・ 初期除く通算 ${allAlt}名`,
    },
  ]).map(({ weight: _w, ...rest }) => rest);

  // 6) Next Rerun Event Probability Forecast (peaking near ~365d elapsed window)
  const rerunRaw = eventRerunCandidates.slice(0, 10).map((ev) => {
    const distFromYear = Math.abs(ev.elapsedDaysSinceLast - 375);
    const overdueBonus = ev.elapsedDaysSinceLast >= 350 ? 1.35 : 1.0;
    const weight = Math.exp(-distFromYear / 130) * overdueBonus;
    return {
      key: `rerun-${ev.eventSchaleId}`,
      label: ev.title,
      weight,
      reason: `初回終了 ${ev.firstEndDateLabel} から ${ev.elapsedDaysSinceLast}日経過`,
      subInfo: `復刻目安(約1年)との差 ${ev.elapsedDaysSinceLast - 365 >= 0 ? "+" : ""}${ev.elapsedDaysSinceLast - 365}日`,
    };
  });
  const nextRerunEventProbabilities: ProbabilityForecastItem[] = normalizeToPct(rerunRaw).map(
    ({ weight: _w, ...rest }) => rest
  );

  const forecast: NextReleaseProbabilityForecast = {
    targetMonth,
    nextSchoolProbabilities,
    nextRaidBossProbabilities,
    nextGrandAssaultBossProbabilities,
    nextBulletProbabilities,
    nextAvailabilityProbabilities,
    nextKindProbabilities,
    nextRerunEventProbabilities,
    methodologyNote:
      "過去の全実装履歴・総力戦/大決戦の開催履歴から「基本出現率 × サイクル経過圧 × 月別季節傾向（周年フェス・限定集中月など） × 直近180日トレンド ＆ 前回からの連続実装パターン（マルコフ遷移確率）」を統合スコア化し、合計100%へ正規化した参考予測値です（公式発表・リークではありません）。",
  };

  return {
    students: filteredStudents,
    years,
    referenceNowUnix,
    periodFilter,
    periodLabel,
    summary: {
      totalCount: filteredStudents.length,
      launchCount,
      postLaunchCount,
      uniqueBaseCount: uniqueBaseSet.size,
      altCount: filteredStudents.filter((s) => s.isAlt).length,
      mainSchoolCount,
      subSchoolCount,
      mainSharePct: totalCount > 0 ? Number(((mainSchoolCount / totalCount) * 100).toFixed(1)) : 0,
      subSharePct: totalCount > 0 ? Number(((subSchoolCount / totalCount) * 100).toFixed(1)) : 0,
      avgPerYearPostLaunch,
      avgPerYearInPeriod,
      avgPerMonthInPeriod,
      avgPerMonthRecent12m: Number((recent365List.length / 12).toFixed(2)),
      recent90DaysCount: recent90List.length,
      recent365DaysCount: recent365List.length,
      avgIntervalDaysOverall: overallInterval !== null ? Number(overallInterval.toFixed(1)) : null,
      avgIntervalDaysInPeriod: periodInterval !== null ? Number(periodInterval.toFixed(1)) : null,
      latestReleaseLabel: latestStudent?.releaseDateLabel ?? "—",
      latestStudentName: latestStudent?.name ?? "—",
    },
    yearlyPace,
    schoolStats,
    availabilityCycles,
    mainSchoolComparison: {
      mainTotal: mainSchoolCount,
      subTotal: subSchoolCount,
      mainRecent365,
      subRecent365,
      mainByYear: yearlyPace,
    },
    prediction: {
      overdueMainSchools,
      overdueSubSchools,
      recentSequence,
      eventRerunCandidates: eventRerunCandidates.slice(0, 16),
      noAltLongWaitStudents,
      monthHistory,
      bullets,
      forecast,
    },
    costumeThemes,
  };
}

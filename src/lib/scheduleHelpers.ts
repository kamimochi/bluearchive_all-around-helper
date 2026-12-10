import studentsCatalogRaw from "@/lib/studentsMiniCatalog.json";
import { toR2AssetUrl } from "@/lib/r2Assets";
import { fetchCachedJson, withDataVersion } from "@/lib/clientDataCache";
import type {
  GachaKind,
  ScheduleCatalogData,
  ScheduleCategory,
  ScheduleItem,
  StudentGachaHistorySummary,
} from "@/types/schedule";

let cachedScheduleCatalog: ScheduleCatalogData | null = null;
let scheduleCatalogPromise: Promise<ScheduleCatalogData | null> | null = null;

/** Fetches scheduleCatalog.json (with conditional ETag revalidation) and caches it in-session. */
export async function fetchScheduleCatalog(
  forceRefresh = false
): Promise<ScheduleCatalogData | null> {
  if (forceRefresh) {
    cachedScheduleCatalog = null;
    scheduleCatalogPromise = null;
  }
  if (cachedScheduleCatalog) return cachedScheduleCatalog;
  if (!scheduleCatalogPromise) {
    const fetcher = forceRefresh
      ? fetch(withDataVersion("/data/scheduleCatalog.json"), { cache: "no-cache" }).then((r) =>
          r.ok ? (r.json() as Promise<ScheduleCatalogData>) : null
        )
      : fetchCachedJson<ScheduleCatalogData>("/data/scheduleCatalog.json");
    scheduleCatalogPromise = fetcher
      .then((data) => {
        if (data?.items) {
          cachedScheduleCatalog = data;
          return data;
        }
        scheduleCatalogPromise = null;
        return null;
      })
      .catch(() => {
        scheduleCatalogPromise = null;
        return null;
      });
  }
  return scheduleCatalogPromise;
}

export const CUSTOM_SCHEDULE_STORAGE_KEY = "ba_custom_schedules_v1";

export interface CategoryMeta {
  key: ScheduleCategory;
  label: string;
  shortLabel: string;
  pillBg: string;
  pillText: string;
  dotColor: string;
  barClass: string;
  defaultOn: boolean;
}

export const SCHEDULE_CATEGORY_META: Record<ScheduleCategory, CategoryMeta> = {
  event: {
    key: "event",
    label: "ストーリーイベント",
    shortLabel: "イベント",
    pillBg: "bg-sky-50 border-sky-200",
    pillText: "text-sky-700",
    dotColor: "bg-sky-500",
    barClass: "bg-sky-500 text-white",
    defaultOn: true,
  },
  gacha: {
    key: "gacha",
    label: "ピックアップ募集",
    shortLabel: "ガチャ",
    pillBg: "bg-amber-50 border-amber-200",
    pillText: "text-amber-700",
    dotColor: "bg-amber-500",
    barClass: "bg-amber-500 text-slate-950",
    defaultOn: true,
  },
  total_assault: {
    key: "total_assault",
    label: "総力戦",
    shortLabel: "総力戦",
    pillBg: "bg-rose-50 border-rose-200",
    pillText: "text-rose-700",
    dotColor: "bg-rose-500",
    barClass: "bg-rose-500 text-white",
    defaultOn: true,
  },
  grand_assault: {
    key: "grand_assault",
    label: "大決戦",
    shortLabel: "大決戦",
    pillBg: "bg-violet-50 border-violet-200",
    pillText: "text-violet-700",
    dotColor: "bg-violet-500",
    barClass: "bg-violet-600 text-white",
    defaultOn: true,
  },
  jfd: {
    key: "jfd",
    label: "合同火力演習",
    shortLabel: "合同火力",
    pillBg: "bg-orange-50 border-orange-200",
    pillText: "text-orange-700",
    dotColor: "bg-orange-500",
    barClass: "bg-orange-500 text-white",
    defaultOn: true,
  },
  limit_break: {
    key: "limit_break",
    label: "制約解除決戦",
    shortLabel: "制約解除",
    pillBg: "bg-emerald-50 border-emerald-200",
    pillText: "text-emerald-700",
    dotColor: "bg-emerald-500",
    barClass: "bg-emerald-600 text-white",
    defaultOn: true,
  },
  campaign: {
    key: "campaign",
    label: "ドロップ・経験値キャンペーン",
    shortLabel: "キャンペーン",
    pillBg: "bg-teal-50 border-teal-200",
    pillText: "text-teal-700",
    dotColor: "bg-teal-500",
    barClass: "bg-teal-600 text-white",
    defaultOn: true,
  },
  tactical_challenge: {
    key: "tactical_challenge",
    label: "戦術対抗戦",
    shortLabel: "対抗戦",
    pillBg: "bg-indigo-50 border-indigo-200",
    pillText: "text-indigo-700",
    dotColor: "bg-indigo-500",
    barClass: "bg-indigo-600 text-white",
    defaultOn: true,
  },
  external: {
    key: "external",
    label: "ゲーム外（リアル・グッズ等）",
    shortLabel: "ゲーム外・備考",
    pillBg: "bg-slate-100 border-slate-300",
    pillText: "text-slate-700",
    dotColor: "bg-slate-500",
    barClass: "bg-slate-600 text-white",
    defaultOn: false,
  },
  custom: {
    key: "custom",
    label: "マイ予定メモ",
    shortLabel: "マイ予定",
    pillBg: "bg-cyan-50 border-cyan-200",
    pillText: "text-cyan-700",
    dotColor: "bg-cyan-500",
    barClass: "bg-cyan-600 text-white",
    defaultOn: true,
  },
};

export const SCHEDULE_CATEGORY_ORDER: ScheduleCategory[] = [
  "event",
  "gacha",
  "total_assault",
  "grand_assault",
  "jfd",
  "limit_break",
  "campaign",
  "tactical_challenge",
  "custom",
  "external",
];

/** Returns JST date parts from Unix timestamp in seconds */
export function getJstParts(unixSec: number) {
  const d = new Date(unixSec * 1000 + 9 * 3600 * 1000);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
  };
}

export function toJstDateKey(unixSec: number): string {
  const p = getJstParts(unixSec);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

export function formatJstDate(unixSec?: number | null): string {
  if (!unixSec) return "—";
  const p = getJstParts(unixSec);
  return `${p.year}/${String(p.month).padStart(2, "0")}/${String(p.day).padStart(2, "0")}`;
}

export function formatJstDateTime(unixSec?: number | null): string {
  if (!unixSec) return "—";
  const p = getJstParts(unixSec);
  return `${p.year}/${String(p.month).padStart(2, "0")}/${String(p.day).padStart(2, "0")} ${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

export function dateKeyToUnixStart(dateKey: string): number {
  const ms = Date.parse(`${dateKey}T00:00:00+09:00`);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : 0;
}

export function dateKeyToUnixEnd(dateKey: string): number {
  const ms = Date.parse(`${dateKey}T23:59:59+09:00`);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : 0;
}

export function isNonPickupPoolBanner(item: ScheduleItem): boolean {
  if (item.category !== "gacha") return false;
  if (item.isPermanentPool) return true;
  if (
    item.gachaKind === "select_pickup" ||
    item.gachaKind === "select_limited" ||
    item.gachaKind === "select_fes"
  ) {
    return true;
  }
  const title = item.title || "";
  return title.includes("アーカイブ募集") || title.includes("アンコール募集");
}

export function getGachaKindBadge(
  kind?: GachaKind,
  isRerun?: boolean,
  title?: string
): {
  label: string;
  className: string;
} {
  const safeTitle = title || "";
  if (kind === "select_pickup" || safeTitle.includes("アーカイブ募集")) {
    return {
      label: "アーカイブ募集（PU外）",
      className: "bg-amber-50 text-amber-700 border-amber-200",
    };
  }
  if (
    kind === "select_limited" ||
    kind === "select_fes" ||
    safeTitle.includes("アンコール募集")
  ) {
    return {
      label: "アンコール募集（PU外）",
      className: "bg-indigo-50 text-indigo-700 border-indigo-200",
    };
  }
  if (kind === "fes") {
    return {
      label: isRerun ? "フェス（復刻）" : "周年フェス",
      className: "bg-fuchsia-100 text-fuchsia-700 border-fuchsia-200",
    };
  }
  if (kind === "limited") {
    return {
      label: isRerun ? "限定（復刻）" : "期間限定",
      className: "bg-rose-100 text-rose-700 border-rose-200",
    };
  }
  return {
    label: isRerun ? "恒常PU（復刻）" : "恒常ピックアップ",
    className: "bg-sky-100 text-sky-700 border-sky-200",
  };
}

export interface CampaignTheme {
  cardClass: string;
  badgeClass: string;
  textClass: string;
  barClass: string;
}

export function getCampaignTheme(title: string, tag?: string): CampaignTheme {
  const isTriple = tag === "3倍" || title.includes("3倍");
  const tripleBadge =
    "bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white shadow-2xs";

  if (title.includes("特別依頼")) {
    return {
      cardClass:
        "border-amber-300/90 hover:border-amber-500 bg-amber-50/80 hover:bg-white",
      badgeClass: isTriple ? tripleBadge : "bg-amber-500 text-white",
      textClass: "text-amber-700",
      barClass: "bg-amber-500 text-slate-950",
    };
  }
  if (title.includes("Hard")) {
    return {
      cardClass:
        "border-rose-300/90 hover:border-rose-500 bg-rose-50/75 hover:bg-white",
      badgeClass: isTriple ? tripleBadge : "bg-rose-600 text-white",
      textClass: "text-rose-700",
      barClass: "bg-rose-600 text-white",
    };
  }
  if (title.includes("Normal")) {
    return {
      cardClass:
        "border-sky-300/90 hover:border-sky-500 bg-sky-50/75 hover:bg-white",
      badgeClass: isTriple ? tripleBadge : "bg-[#0284c7] text-white",
      textClass: "text-[#0284c7]",
      barClass: "bg-[#00aeef] text-white",
    };
  }
  if (title.includes("指名手配")) {
    return {
      cardClass:
        "border-emerald-300/90 hover:border-emerald-500 bg-emerald-50/75 hover:bg-white",
      badgeClass: isTriple ? tripleBadge : "bg-emerald-600 text-white",
      textClass: "text-emerald-700",
      barClass: "bg-emerald-600 text-white",
    };
  }
  if (title.includes("学園交流会")) {
    return {
      cardClass:
        "border-violet-300/90 hover:border-violet-500 bg-violet-50/75 hover:bg-white",
      badgeClass: isTriple ? tripleBadge : "bg-violet-600 text-white",
      textClass: "text-violet-700",
      barClass: "bg-violet-600 text-white",
    };
  }
  if (title.includes("スケジュール")) {
    return {
      cardClass:
        "border-pink-300/90 hover:border-pink-500 bg-pink-50/75 hover:bg-white",
      badgeClass: isTriple ? tripleBadge : "bg-[#ec4899] text-white",
      textClass: "text-pink-700",
      barClass: "bg-pink-500 text-white",
    };
  }
  if (title.includes("経験値") || title.includes("EXP")) {
    return {
      cardClass:
        "border-orange-300/90 hover:border-orange-500 bg-orange-50/80 hover:bg-white",
      badgeClass: isTriple ? tripleBadge : "bg-orange-500 text-white",
      textClass: "text-orange-700",
      barClass: "bg-orange-500 text-white",
    };
  }
  return {
    cardClass:
      "border-sky-300/90 hover:border-[#00aeef] bg-sky-50/70 hover:bg-white",
    badgeClass: isTriple ? tripleBadge : "bg-sky-600 text-white",
    textClass: "text-sky-700",
    barClass: "bg-sky-600 text-white",
  };
}

export function getItemBarStyle(item: ScheduleItem): string {
  if (item.category === "campaign") {
    return getCampaignTheme(item.title, item.tag).barClass;
  }
  if (item.category === "custom" && item.color) {
    switch (item.color) {
      case "emerald":
        return "bg-emerald-500 text-white";
      case "rose":
        return "bg-rose-500 text-white";
      case "amber":
        return "bg-amber-500 text-slate-950";
      case "violet":
        return "bg-violet-500 text-white";
      default:
        return "bg-cyan-600 text-white";
    }
  }
  if (item.category === "gacha") {
    if (item.gachaKind === "fes" || item.gachaKind === "select_fes") {
      return "bg-fuchsia-600 text-white";
    }
    if (item.gachaKind === "limited" || item.gachaKind === "select_limited") {
      return "bg-pink-600 text-white";
    }
    return "bg-amber-500 text-slate-950";
  }
  return SCHEDULE_CATEGORY_META[item.category].barClass;
}

export function getStudentIconUrl(studentId: number): string {
  return toR2AssetUrl(`https://schaledb.com/images/student/icon/${studentId}.webp`);
}

const COLLECTION_PORTRAIT_CACHE_BUSTER: Record<number, string> = {
  10154: "?v=2",
  20064: "?v=2",
};

export function getStudentCollectionUrl(studentId: number): string {
  const v = COLLECTION_PORTRAIT_CACHE_BUSTER[studentId] || "";
  return `${toR2AssetUrl(`https://schaledb.com/images/student/collection/${studentId}.webp`)}${v}`;
}

export function getSchedulePrimaryImage(item: ScheduleItem): string | undefined {
  if (item.bannerUrl) return toR2AssetUrl(item.bannerUrl);
  if (item.category === "gacha" && item.students?.length) {
    return getStudentCollectionUrl(item.students[0].id);
  }
  return undefined;
}

export function getScheduleHeadline(item: ScheduleItem): string {
  if (item.category === "gacha" && item.students?.length) {
    const names = item.students.map((s) => s.name).join("・");
    if (item.isPermanentPool) return item.title;
    if (item.gachaKind === "fes" || item.gachaKind === "select_fes") {
      return `${names}（周年フェス）`;
    }
    if (item.isRerun) return `${names}（復刻PU）`;
    return `${names}（ピックアップ）`;
  }
  return item.title;
}

export function formatRemainingBadge(
  startAt: number,
  endAt: number,
  nowUnix: number
): { label: string; tone: "live" | "soon" | "past" } {
  if (endAt < nowUnix) return { label: "終了", tone: "past" };
  if (startAt > nowUnix) {
    const daysUntil = Math.max(1, Math.ceil((startAt - nowUnix) / 86400));
    return { label: `${daysUntil}日後開始`, tone: "soon" };
  }
  const remSec = endAt - nowUnix;
  if (remSec < 86400) {
    const hrs = Math.max(1, Math.floor(remSec / 3600));
    return { label: `あと${hrs}時間`, tone: "live" };
  }
  const days = Math.ceil(remSec / 86400);
  return { label: `残り${days}日`, tone: "live" };
}

export function loadCustomSchedules(): ScheduleItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(CUSTOM_SCHEDULE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && x.id && x.title && x.startAt)
      .map((x) => ({
        ...x,
        category: "custom" as const,
      }));
  } catch {
    return [];
  }
}

export function saveCustomSchedules(items: ScheduleItem[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CUSTOM_SCHEDULE_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

interface RawStudentCatalogEntry {
  id: number;
  name: string;
  school: string;
  isLimitedCode: number;
  availability: string;
  hardStages?: string[];
  shops?: string[];
}

const studentCatalogByIdCache = new Map<number, RawStudentCatalogEntry>(
  (studentsCatalogRaw as RawStudentCatalogEntry[]).map((s) => [s.id, s])
);

export function getStudentElephSources(studentId: number): {
  hardStages: string[];
  shops: string[];
} {
  const entry = studentCatalogByIdCache.get(studentId);
  return {
    hardStages: entry?.hardStages ?? [],
    shops: entry?.shops ?? [],
  };
}

const COLLAB_STUDENT_IDS = new Set([20007, 10079, 10080, 26011]);
const COLLAB_SCHOOLS = new Set(["常盤台中学", "柵川中学"]);

export function isCollabStudent(studentId: number, school?: string, name?: string): boolean {
  return (
    COLLAB_STUDENT_IDS.has(studentId) ||
    (school ? COLLAB_SCHOOLS.has(school) : false) ||
    name === "初音ミク"
  );
}

export function buildStudentGachaHistory(
  gachaItems: ScheduleItem[]
): StudentGachaHistorySummary[] {
  const byStudent = new Map<number, ScheduleItem[]>();
  for (const banner of gachaItems) {
    if (banner.category !== "gacha" || !banner.students?.length) continue;
    const seenInBanner = new Set<number>();
    for (const ref of banner.students) {
      if (seenInBanner.has(ref.id)) continue;
      seenInBanner.add(ref.id);
      const arr = byStudent.get(ref.id) || [];
      arr.push(banner);
      byStudent.set(ref.id, arr);
    }
  }

  const result: StudentGachaHistorySummary[] = [];
  for (const [studentId, banners] of byStudent.entries()) {
    const sortedAll = [...banners].sort((a, b) => b.startAt - a.startAt);
    const normalBanners = sortedAll.filter((b) => !isNonPickupPoolBanner(b));
    const specialPoolBanners = sortedAll.filter((b) => isNonPickupPoolBanner(b));
    if (normalBanners.length === 0) continue;

    const meta = studentCatalogByIdCache.get(studentId);
    const resolvedName =
      meta?.name ||
      normalBanners[0].students?.find((s) => s.id === studentId)?.name ||
      `Student#${studentId}`;
    if (isCollabStudent(studentId, meta?.school, resolvedName)) continue;
    const latest = normalBanners[0];
    const earliest = normalBanners[normalBanners.length - 1];
    const isFesGroup = normalBanners.some((b) => b.gachaKind === "fes");
    const isLimitedGroup =
      isFesGroup ||
      normalBanners.some((b) => b.gachaKind === "limited") ||
      (meta?.isLimitedCode ?? 0) === 1 ||
      (meta?.isLimitedCode ?? 0) === 2;

    const isArchivePool =
      specialPoolBanners.some(
        (b) =>
          b.gachaKind === "select_pickup" ||
          (b.title || "").includes("アーカイブ募集")
      ) || meta?.availability === "アーカイブ募集";
    const isEncorePool = specialPoolBanners.some(
      (b) =>
        b.gachaKind === "select_limited" ||
        b.gachaKind === "select_fes" ||
        (b.title || "").includes("アンコール募集")
    );

    result.push({
      studentId,
      name:
        meta?.name ||
        latest.students?.find((s) => s.id === studentId)?.name ||
        `Student#${studentId}`,
      school: meta?.school || "—",
      isLimitedCode: meta?.isLimitedCode ?? 0,
      availability:
        meta?.availability ||
        (isFesGroup ? "周年限定" : isLimitedGroup ? "期間限定" : "恒常"),
      totalPickups: normalBanners.length,
      isLimitedGroup,
      isFesGroup,
      firstStartAt: earliest.startAt,
      latestStartAt: latest.startAt,
      latestEndAt: latest.endAt,
      latestBannerName: latest.title,
      latestBannerUrl: latest.bannerUrl,
      banners: normalBanners,
      isArchivePool: isArchivePool || undefined,
      isEncorePool: isEncorePool || undefined,
      hardStages: meta?.hardStages?.length ? meta.hardStages : undefined,
      shops: meta?.shops?.length ? meta.shops : undefined,
      specialPoolBanners: specialPoolBanners.length > 0 ? specialPoolBanners : undefined,
    });
  }

  return result;
}

export function isTacticalChallengeItem(item: ScheduleItem): boolean {
  return item.category === "tactical_challenge" || /戦術対抗戦/.test(item.title);
}

export function isStoryAdditionItem(item: ScheduleItem): boolean {
  return Boolean(
    item.isPermanentAddition &&
      /ストーリー|ミニ|グループ|メイン|サイド/.test(item.additionKind || item.title)
  );
}

export function getScheduleCategoryTier(item: ScheduleItem): { tier: number; subRank: number } {
  if (item.category === "custom") return { tier: 10, subRank: 0 };
  if (item.category === "external") return { tier: 10, subRank: 1 };
  if (item.isPermanentAddition) {
    return { tier: 2, subRank: isStoryAdditionItem(item) ? 0 : 1 };
  }
  if (item.category === "event") return { tier: 0, subRank: 0 };
  if (item.category === "gacha") return { tier: 1, subRank: 0 };
  if (item.category === "total_assault") return { tier: 4, subRank: 0 };
  if (item.category === "grand_assault") return { tier: 5, subRank: 0 };
  if (item.category === "jfd") return { tier: 6, subRank: 0 };
  if (item.category === "limit_break") return { tier: 7, subRank: 0 };
  if (item.category === "campaign") return { tier: 8, subRank: 0 };
  if (isTacticalChallengeItem(item)) return { tier: 9, subRank: 0 };
  return { tier: 10, subRank: 1 };
}

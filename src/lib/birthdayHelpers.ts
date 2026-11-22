import { fetchCachedJson } from "@/lib/clientDataCache";
import { getJstParts } from "@/lib/scheduleHelpers";

export interface StudentBirthdayEntry {
  id: number;
  name: string;
  baseName: string;
  school: string;
  month: number; // 1..12
  day: number; // 1..31
  mmdd: string; // "11/23"
  key: string; // "11-23"
}

export interface UpcomingBirthdayEntry extends StudentBirthdayEntry {
  daysUntil: number; // 0 = today (JST)
}

export interface MonthBirthdayGroup {
  day: number;
  key: string;
  mmdd: string;
  students: StudentBirthdayEntry[];
}

interface RawStudentsIndexPayload {
  rows?: unknown[][];
}

let cachedBirthdays: StudentBirthdayEntry[] | null = null;
let birthdaysPromise: Promise<StudentBirthdayEntry[]> | null = null;

/**
 * Loads lightweight student birthday entries from cached `studentsIndex.json`.
 * Deduplicates simultaneous callers and caches the parsed sorted list in-memory.
 */
export async function fetchStudentBirthdays(): Promise<StudentBirthdayEntry[]> {
  if (cachedBirthdays) return cachedBirthdays;
  if (!birthdaysPromise) {
    birthdaysPromise = fetchCachedJson<RawStudentsIndexPayload>("/data/studentsIndex.json")
      .then((payload) => {
        const rows = Array.isArray(payload?.rows) ? payload.rows : [];
        const deduped = new Map<
          string,
          { entry: StudentBirthdayEntry; isNormalCostume: boolean }
        >();

        for (const r of rows) {
          if (!Array.isArray(r)) continue;
          const id = Number(r[0]);
          const name = typeof r[2] === "string" ? r[2] : "";
          const rawBaseName = typeof r[4] === "string" ? r[4].trim() : "";
          const school = typeof r[13] === "string" ? r[13] : "";
          const birthdayShort = typeof r[34] === "string" ? r[34].trim() : "";

          if (!Number.isFinite(id) || !name || !birthdayShort) continue;
          const match = birthdayShort.match(/^(\d{1,2})\/(\d{1,2})$/);
          if (!match) continue;

          const month = Number(match[1]);
          const day = Number(match[2]);
          if (month < 1 || month > 12 || day < 1 || day > 31) continue;

          const mm = String(month).padStart(2, "0");
          const dd = String(day).padStart(2, "0");
          const charKey =
            rawBaseName || name.replace(/[（(][^）)]+[）)]$/, "").trim();
          const dedupKey = `${mm}-${dd}::${charKey}`;
          const isNormalCostume =
            !rawBaseName && !/[（(][^）)]+[）)]$/.test(name);

          const candidate: StudentBirthdayEntry = {
            id,
            name,
            baseName: charKey || name,
            school,
            month,
            day,
            mmdd: `${mm}/${dd}`,
            key: `${mm}-${dd}`,
          };

          const existing = deduped.get(dedupKey);
          if (
            !existing ||
            (isNormalCostume && !existing.isNormalCostume) ||
            (isNormalCostume === existing.isNormalCostume &&
              candidate.id < existing.entry.id)
          ) {
            deduped.set(dedupKey, { entry: candidate, isNormalCostume });
          }
        }

        const entries = Array.from(deduped.values(), (v) => v.entry);
        entries.sort(
          (a, b) => a.month - b.month || a.day - b.day || a.id - b.id
        );

        if (entries.length > 0) {
          cachedBirthdays = entries;
        } else {
          birthdaysPromise = null;
        }
        return entries;
      })
      .catch(() => {
        birthdaysPromise = null;
        return [];
      });
  }
  return birthdaysPromise;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function toSafeBirthdayUtcMs(year: number, month: number, day: number): number {
  const safeDay = month === 2 && day === 29 && !isLeapYear(year) ? 28 : day;
  return Date.UTC(year, month - 1, safeDay);
}

/**
 * Returns today's and upcoming birthdays in JST, expanding gracefully when few
 * birthdays fall inside the initial window and never splitting same-day alts.
 */
export function getUpcomingBirthdays(
  entries: StudentBirthdayEntry[],
  nowUnix: number,
  daysAhead = 14
): UpcomingBirthdayEntry[] {
  if (!entries.length) return [];

  const today = getJstParts(nowUnix);
  const todayUtcMs = Date.UTC(today.year, today.month - 1, today.day);

  const withDiff: UpcomingBirthdayEntry[] = entries.map((entry) => {
    let targetUtcMs = toSafeBirthdayUtcMs(today.year, entry.month, entry.day);
    if (targetUtcMs < todayUtcMs) {
      targetUtcMs = toSafeBirthdayUtcMs(today.year + 1, entry.month, entry.day);
    }
    const daysUntil = Math.round((targetUtcMs - todayUtcMs) / 86400000);
    return {
      ...entry,
      daysUntil,
    };
  });

  withDiff.sort((a, b) => a.daysUntil - b.daysUntil || a.id - b.id);

  const windows = Array.from(
    new Set([Math.max(1, daysAhead), 21, 30])
  ).sort((a, b) => a - b);

  let matched: UpcomingBirthdayEntry[] = [];
  for (const w of windows) {
    matched = withDiff.filter((e) => e.daysUntil <= w);
    if (matched.length >= 5) break;
  }
  if (matched.length === 0) {
    matched = withDiff.slice(0, 8);
  }

  if (matched.length > 12) {
    const cutoffDays = matched[9].daysUntil;
    return matched.filter((e) => e.daysUntil <= cutoffDays);
  }
  return matched;
}

/** Groups birthday entries by zero-padded `"MM-DD"` key. */
export function buildBirthdayMapByKey(
  entries: StudentBirthdayEntry[]
): Map<string, StudentBirthdayEntry[]> {
  const map = new Map<string, StudentBirthdayEntry[]>();
  for (const entry of entries) {
    const list = map.get(entry.key);
    if (list) {
      list.push(entry);
    } else {
      map.set(entry.key, [entry]);
    }
  }
  return map;
}

/** Groups a given calendar month's birthdays sorted by day ASC. */
export function getMonthBirthdayGroups(
  entries: StudentBirthdayEntry[],
  month: number
): MonthBirthdayGroup[] {
  const byDay = new Map<number, MonthBirthdayGroup>();
  for (const entry of entries) {
    if (entry.month !== month) continue;
    const existing = byDay.get(entry.day);
    if (existing) {
      existing.students.push(entry);
    } else {
      byDay.set(entry.day, {
        day: entry.day,
        key: entry.key,
        mmdd: entry.mmdd,
        students: [entry],
      });
    }
  }
  return Array.from(byDay.values()).sort((a, b) => a.day - b.day);
}

/** Returns `HH:MM:SS` remaining until the next 04:00:00 JST daily server reset. */
export function getNextJstResetCountdown(nowMs: number): string {
  const jstMs = nowMs + 9 * 3600 * 1000;
  const jstNow = new Date(jstMs);
  const resetJst = new Date(
    Date.UTC(
      jstNow.getUTCFullYear(),
      jstNow.getUTCMonth(),
      jstNow.getUTCDate(),
      4,
      0,
      0,
      0
    )
  );
  if (jstNow.getUTCHours() >= 4) {
    resetJst.setUTCDate(resetJst.getUTCDate() + 1);
  }
  const diffSec = Math.max(0, Math.floor((resetJst.getTime() - jstMs) / 1000));
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Formats unix seconds into compact `MM/DD HH:MM JST`. */
export function formatJstCompactDateTime(unixSec: number): string {
  const p = getJstParts(unixSec);
  const mm = String(p.month).padStart(2, "0");
  const dd = String(p.day).padStart(2, "0");
  const hh = String(p.hour).padStart(2, "0");
  const min = String(p.minute).padStart(2, "0");
  return `${mm}/${dd} ${hh}:${min} JST`;
}

/** Formats detailed countdown label (`X日Y時間Z分後に終了` / `X日Y時間後に開始`). */
export function formatDetailedCountdown(
  startAt: number,
  endAt: number,
  nowSec: number
): {
  text: string;
  isEndingSoon: boolean;
  status: "live" | "soon" | "past";
} {
  if (startAt <= nowSec && endAt >= nowSec) {
    const diff = Math.max(0, endAt - nowSec);
    const d = Math.floor(diff / 86400);
    const h = Math.floor((diff % 86400) / 3600);
    const m = Math.floor((diff % 3600) / 60);
    const text =
      d > 0
        ? `${d}日${h}時間${m}分後に終了`
        : h > 0
          ? `${h}時間${m}分後に終了`
          : `${Math.max(1, m)}分後に終了`;
    return {
      text,
      isEndingSoon: diff < 86400,
      status: "live",
    };
  }

  if (startAt > nowSec) {
    const diff = startAt - nowSec;
    const d = Math.floor(diff / 86400);
    const h = Math.floor((diff % 86400) / 3600);
    const m = Math.floor((diff % 3600) / 60);
    const text =
      d > 0
        ? `${d}日${h}時間後に開始`
        : h > 0
          ? `${h}時間${m}分後に開始`
          : `${Math.max(1, m)}分後に開始`;
    return {
      text,
      isEndingSoon: false,
      status: "soon",
    };
  }

  return {
    text: "終了済み",
    isEndingSoon: false,
    status: "past",
  };
}

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Cake,
  Calendar,
  CalendarCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  ExternalLink,
  LayoutGrid,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type { ScheduleCategory, ScheduleItem } from "@/types/schedule";
import { ScheduleCoverImage } from "@/components/schedule/ScheduleCoverImage";
import { getFastThumbUrl } from "@/lib/wikiImageUrl";
import { includesHiragana } from "@/lib/searchQueryParser";
import {
  buildBirthdayMapByKey,
  fetchStudentBirthdays,
  getMonthBirthdayGroups,
  type StudentBirthdayEntry,
} from "@/lib/birthdayHelpers";
import {
  formatJstDate,
  formatJstDateTime,
  formatRemainingBadge,
  getCampaignTheme,
  getGachaKindBadge,
  getItemBarStyle,
  getJstParts,
  getScheduleHeadline,
  getSchedulePrimaryImage,
  getStudentIconUrl,
  SCHEDULE_CATEGORY_META,
  SCHEDULE_CATEGORY_ORDER,
  toJstDateKey,
} from "@/lib/scheduleHelpers";

interface ScheduleCalendarViewProps {
  items: ScheduleItem[];
  onOpenEventArchive?: (eventSchaleId: number) => void;
  onQuickAddMemo?: (dateKey: string) => void;
  timelineOnly?: boolean;
}

type ViewSubMode = "gantt" | "cards";

type MonthBand =
  | {
      key: string;
      anchorStart: number;
      kind: "event_group";
      event: ScheduleItem;
      waves: ScheduleItem[][];
      totalGachas: number;
    }
  | {
      key: string;
      anchorStart: number;
      kind: "standalone_gacha";
      gachas: ScheduleItem[];
    }
  | {
      key: string;
      anchorStart: number;
      kind: "misc_row";
      items: ScheduleItem[];
    }
  | {
      key: string;
      anchorStart: number;
      kind: "campaign_group";
      items: ScheduleItem[];
    };

const WINDOW_DAYS = 30;
const JP_WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"] as const;

function getJstDayStartUnix(unixSec: number): number {
  const p = getJstParts(unixSec);
  const key = `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
  return Math.floor(Date.parse(`${key}T00:00:00+09:00`) / 1000);
}

function isTacticalChallengeItem(item: ScheduleItem): boolean {
  return item.category === "tactical_challenge" || /戦術対抗戦/.test(item.title);
}

function isStoryAdditionItem(item: ScheduleItem): boolean {
  return Boolean(
    item.isPermanentAddition &&
      /ストーリー|ミニ|グループ|メイン|サイド/.test(item.additionKind || item.title)
  );
}

function getScheduleCategoryTier(item: ScheduleItem): { tier: number; subRank: number } {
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

/** Groups a year's non-permanent schedules into month bands where Events align cleanly with their Pickup Gachas and follow unified priority rules across all years. */
function buildMonthlyCardBands(
  filteredItems: ScheduleItem[],
  year: number,
  nowUnix: number
): [string, MonthBand[]][] {
  const timed = filteredItems.filter((i) => !i.isPermanentPool);
  const allEvents = timed
    .filter((i) => i.category === "event" && !i.isPermanentAddition)
    .sort((a, b) => b.startAt - a.startAt);

  // Link every timed gacha to its matching Event instance (handling orig vs rerun distinctly by date proximity)
  const linkedByEventId = new Map<string, ScheduleItem[]>();
  const linkedGachaIds = new Set<string>();

  for (const g of timed) {
    if (g.category !== "gacha" || !g.eventSchaleId) continue;
    const candidates = allEvents.filter(
      (ev) =>
        ev.eventSchaleId === g.eventSchaleId &&
        g.startAt >= ev.startAt - 2 * 86400 &&
        g.endAt <= ev.endAt + 3 * 86400
    );
    const chosen =
      candidates.sort(
        (a, b) => Math.abs(a.startAt - g.startAt) - Math.abs(b.startAt - g.startAt)
      )[0] ||
      allEvents.find(
        (ev) =>
          ev.eventSchaleId === g.eventSchaleId &&
          Math.abs(ev.startAt - g.startAt) <= 18 * 86400
      );
    if (chosen) {
      const list = linkedByEventId.get(chosen.id) || [];
      list.push(g);
      linkedByEventId.set(chosen.id, list);
      linkedGachaIds.add(g.id);
    }
  }

  const rawEntries: {
    month: number;
    anchorStart: number;
    bandEndAt: number;
    priorityTier: number;
    subRank: number;
    orderWeight: number;
    band: MonthBand;
  }[] = [];

  for (const ev of allEvents) {
    const p = getJstParts(ev.startAt);
    if (p.year !== year) continue;
    const gachas = (linkedByEventId.get(ev.id) || [])
      .slice()
      .sort((a, b) => a.startAt - b.startAt || a.id.localeCompare(b.id));

    // Split linked gachas into start-date waves (e.g. Week 1 vs Week 2 banners)
    const waves: ScheduleItem[][] = [];
    for (const g of gachas) {
      const lastWave = waves[waves.length - 1];
      if (lastWave && Math.abs(g.startAt - lastWave[0].startAt) <= 36 * 3600) {
        lastWave.push(g);
      } else {
        waves.push([g]);
      }
    }

    const evMaxEnd = Math.max(ev.endAt, ...gachas.map((g) => g.endAt));
    rawEntries.push({
      month: p.month,
      anchorStart: ev.startAt,
      bandEndAt: evMaxEnd,
      priorityTier: 0,
      subRank: 0,
      orderWeight: 0,
      band: {
        key: `evband-${ev.id}`,
        anchorStart: ev.startAt,
        kind: "event_group",
        event: ev,
        waves,
        totalGachas: gachas.length,
      },
    });
  }

  // Group standalone (non-event / void-period) gachas starting in `year` by simultaneous pickup date
  const standaloneGachas = timed
    .filter(
      (i) =>
        i.category === "gacha" &&
        !linkedGachaIds.has(i.id) &&
        getJstParts(i.startAt).year === year
    )
    .sort((a, b) => b.startAt - a.startAt || a.id.localeCompare(b.id));

  let curStandalone: ScheduleItem[] = [];
  const flushStandalone = () => {
    if (!curStandalone.length) return;
    const ordered = curStandalone.slice().reverse(); // oldest/first id left-to-right within same wave
    const p = getJstParts(ordered[0].startAt);
    rawEntries.push({
      month: p.month,
      anchorStart: ordered[0].startAt,
      bandEndAt: Math.max(...ordered.map((g) => g.endAt)),
      priorityTier: 1,
      subRank: 0,
      orderWeight: 1,
      band: {
        key: `sg-${ordered[0].id}`,
        anchorStart: ordered[0].startAt,
        kind: "standalone_gacha",
        gachas: ordered,
      },
    });
    curStandalone = [];
  };
  for (const g of standaloneGachas) {
    if (
      curStandalone.length &&
      Math.abs(curStandalone[0].startAt - g.startAt) <= 36 * 3600 &&
      getJstParts(curStandalone[0].startAt).month === getJstParts(g.startAt).month
    ) {
      curStandalone.push(g);
    } else {
      flushStandalone();
      curStandalone = [g];
    }
  }
  flushStandalone();

  // Remaining items (Story additions, Total Assault, Grand Assault, JFD, Limit Break, Tactical Challenge, External, Custom) in `year`
  const miscItems = timed
    .filter(
      (i) =>
        ((i.category !== "event" && i.category !== "gacha") ||
          Boolean(i.isPermanentAddition)) &&
        getJstParts(i.startAt).year === year
    )
    .sort((a, b) => b.startAt - a.startAt || a.id.localeCompare(b.id));

  for (const m of miscItems) {
    const p = getJstParts(m.startAt);
    const { tier, subRank } = getScheduleCategoryTier(m);
    const isCamp = m.category === "campaign" && !m.isPermanentAddition;
    rawEntries.push({
      month: p.month,
      anchorStart: m.startAt,
      bandEndAt: m.isPermanentAddition ? 0 : m.endAt,
      priorityTier: tier,
      subRank,
      orderWeight: 2,
      band: {
        key: `${isCamp ? "camp" : "misc"}-${m.id}`,
        anchorStart: m.startAt,
        kind: isCamp ? "campaign_group" : "misc_row",
        items: [m],
      },
    });
  }

  // Group into months (12 -> 1), applying unified priority rule and moving ended items below active items in current month
  const nowParts = getJstParts(nowUnix);
  const byMonth = new Map<number, typeof rawEntries>();
  for (const e of rawEntries) {
    const arr = byMonth.get(e.month) || [];
    arr.push(e);
    byMonth.set(e.month, arr);
  }

  const monthsSorted = [...byMonth.keys()].sort((a, b) => b - a);
  return monthsSorted.map((monthNum) => {
    const checkEndedInMonth = year === nowParts.year && monthNum === nowParts.month;
    const entries = (byMonth.get(monthNum) || []).sort((a, b) => {
      const aEnded = checkEndedInMonth && a.bandEndAt > 0 && a.bandEndAt < nowUnix ? 1 : 0;
      const bEnded = checkEndedInMonth && b.bandEndAt > 0 && b.bandEndAt < nowUnix ? 1 : 0;
      return (
        aEnded - bEnded ||
        a.priorityTier - b.priorityTier ||
        a.subRank - b.subRank ||
        b.anchorStart - a.anchorStart ||
        a.orderWeight - b.orderWeight
      );
    });
    const merged: MonthBand[] = [];
    let monthCampaignBand: Extract<MonthBand, { kind: "campaign_group" }> | null = null;
    for (const ent of entries) {
      if (ent.band.kind === "campaign_group") {
        if (!monthCampaignBand) {
          monthCampaignBand = {
            key: `campgrp-${year}-${monthNum}`,
            anchorStart: ent.band.anchorStart,
            kind: "campaign_group",
            items: [...ent.band.items],
          };
          merged.push(monthCampaignBand);
        } else {
          monthCampaignBand.items.push(...ent.band.items);
        }
        continue;
      }
      const prev = merged[merged.length - 1];
      if (ent.band.kind === "misc_row" && prev && prev.kind === "misc_row") {
        prev.items.push(...ent.band.items);
      } else {
        merged.push(ent.band);
      }
    }
    return [`${year}年 ${monthNum}月`, merged];
  });
}

export default function ScheduleCalendarView({
  items,
  onOpenEventArchive,
  onQuickAddMemo,
  timelineOnly = false,
}: ScheduleCalendarViewProps) {
  const nowUnix = Math.floor(Date.now() / 1000);
  const todayParts = getJstParts(nowUnix);
  const todayKey = toJstDateKey(nowUnix);

  const [subMode, setSubMode] = useState<ViewSubMode>("gantt");
  const [windowOffsetDays, setWindowOffsetDays] = useState<number>(0);
  const [selectedItem, setSelectedItem] = useState<ScheduleItem | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [timelineYear, setTimelineYear] = useState<number>(todayParts.year);
  const [birthdays, setBirthdays] = useState<StudentBirthdayEntry[]>([]);
  const [showBirthdays, setShowBirthdays] = useState<boolean>(true);
  const [selectedBirthday, setSelectedBirthday] = useState<{
    key: string;
    mmdd: string;
    month: number;
    day: number;
    students: StudentBirthdayEntry[];
  } | null>(null);
  const [expandedMonthBirthdayKey, setExpandedMonthBirthdayKey] = useState<string | null>(
    null
  );
  const [campaignsExpanded, setCampaignsExpanded] = useState<boolean>(false);
  const [expandedCampaignMonths, setExpandedCampaignMonths] = useState<
    Record<string, boolean>
  >({});
  const [datePickerOpen, setDatePickerOpen] = useState<boolean>(false);
  const [pickerYear, setPickerYear] = useState<number>(todayParts.year);
  const [pickerMonth, setPickerMonth] = useState<number>(todayParts.month);
  const datePickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!datePickerOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        datePickerRef.current &&
        !datePickerRef.current.contains(e.target as Node)
      ) {
        setDatePickerOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDatePickerOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [datePickerOpen]);

  useEffect(() => {
    let cancelled = false;
    fetchStudentBirthdays()
      .then((entries) => {
        if (!cancelled) setBirthdays(entries);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const selectScheduleItem = (item: ScheduleItem | null) => {
    if (item) setSelectedBirthday(null);
    setSelectedItem(item);
  };

  const openBirthdayDetail = (entry: {
    key: string;
    mmdd: string;
    month: number;
    day: number;
    students: StudentBirthdayEntry[];
  }) => {
    setSelectedItem(null);
    setSelectedBirthday((prev) => (prev?.key === entry.key ? null : entry));
  };

  const [enabledCategories, setEnabledCategories] = useState<
    Record<ScheduleCategory, boolean>
  >(() => ({
    event: true,
    gacha: true,
    total_assault: true,
    grand_assault: true,
    jfd: true,
    limit_break: true,
    campaign: true,
    tactical_challenge: true,
    custom: true,
    external: false,
  }));

  const toggleCategory = (cat: ScheduleCategory) => {
    setEnabledCategories((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const setPreset = (mode: "ingame" | "main_only") => {
    if (mode === "main_only") {
      setEnabledCategories({
        event: true,
        gacha: true,
        total_assault: false,
        grand_assault: false,
        jfd: false,
        limit_break: false,
        campaign: false,
        tactical_challenge: false,
        custom: true,
        external: false,
      });
    } else {
      setEnabledCategories({
        event: true,
        gacha: true,
        total_assault: true,
        grand_assault: true,
        jfd: true,
        limit_break: true,
        campaign: true,
        tactical_challenge: true,
        custom: true,
        external: false,
      });
    }
  };

  const hasTacticalChallengeItems = useMemo(
    () =>
      items.some(
        (i) => i.category === "tactical_challenge" || /戦術対抗戦/.test(i.title)
      ),
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim();
    return items.filter((item) => {
      if (!enabledCategories[item.category]) return false;
      if (!q) return true;
      const studentNames = (item.students || []).map((s) => s.name).join(" ");
      return includesHiragana(
        `${item.title} ${item.subTitle || ""} ${item.bossName || ""} ${studentNames} ${item.notes || ""}`,
        q
      );
    });
  }, [items, enabledCategories, searchQuery]);

  const filteredBirthdays = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return birthdays;
    return birthdays.filter((b) =>
      includesHiragana(`${b.name} ${b.baseName} ${b.school}`, q)
    );
  }, [birthdays, searchQuery]);

  const birthdaysByKey = useMemo(
    () => buildBirthdayMapByKey(filteredBirthdays),
    [filteredBirthdays]
  );

  // Spotlight visual cards: active limited-time + imminent upcoming (excluding 2099 permanent pools)
  const spotlightItems = useMemo(() => {
    const timed = items.filter(
      (i) => !i.isPermanentPool && i.category !== "external"
    );
    const live = timed.filter((i) => i.startAt <= nowUnix && i.endAt >= nowUnix);
    const soon = timed
      .filter((i) => i.startAt > nowUnix && i.startAt <= nowUnix + 14 * 86400)
      .sort((a, b) => a.startAt - b.startAt);
    const catWeight: Record<ScheduleCategory, number> = {
      event: 0,
      gacha: 1,
      total_assault: 2,
      grand_assault: 3,
      jfd: 4,
      limit_break: 5,
      campaign: 6,
      tactical_challenge: 7,
      custom: 8,
      external: 9,
    };
    live.sort((a, b) => catWeight[a.category] - catWeight[b.category] || a.endAt - b.endAt);
    return [...live, ...soon].slice(0, 6);
  }, [items, nowUnix]);

  // Rolling 30-day Gantt window (Default: column index 4 [5th from left] = Today)
  const todayDayStartUnix = getJstDayStartUnix(nowUnix);
  const windowStartUnix = todayDayStartUnix + (windowOffsetDays - 4) * 86400;
  const windowEndUnix = windowStartUnix + WINDOW_DAYS * 86400 - 1;

  const openDatePicker = () => {
    if (!datePickerOpen) {
      const startParts = getJstParts(windowStartUnix);
      setPickerYear(startParts.year);
      setPickerMonth(startParts.month);
    }
    setDatePickerOpen((v) => !v);
  };

  const handlePickCalendarDate = (year: number, month: number, day: number) => {
    const targetDayStartUnix = Math.floor(Date.UTC(year, month - 1, day) / 1000) - 9 * 3600;
    const diffDays = Math.round((targetDayStartUnix - todayDayStartUnix) / 86400);
    setWindowOffsetDays(diffDays + 4);
    setDatePickerOpen(false);
  };

  const stepPickerMonth = (delta: number) => {
    let ny = pickerYear;
    let nm = pickerMonth + delta;
    if (nm < 1) {
      ny -= 1;
      nm = 12;
    } else if (nm > 12) {
      ny += 1;
      nm = 1;
    }
    if (ny < 2021) {
      ny = 2021;
      nm = 1;
    } else if (ny > 2027) {
      ny = 2027;
      nm = 12;
    }
    setPickerYear(ny);
    setPickerMonth(nm);
  };

  const windowDays = useMemo(() => {
    return Array.from({ length: WINDOW_DAYS }, (_, i) => {
      const dayUnix = windowStartUnix + i * 86400;
      const parts = getJstParts(dayUnix);
      const wd = new Date(
        Date.UTC(parts.year, parts.month - 1, parts.day)
      ).getUTCDay();
      const key = `${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
      const mmdd = `${String(parts.month).padStart(2, "0")}/${String(parts.day).padStart(2, "0")}`;
      return {
        index: i,
        dayUnix,
        year: parts.year,
        month: parts.month,
        day: parts.day,
        wd,
        key,
        mmdd,
        isToday: dayUnix === todayDayStartUnix,
      };
    });
  }, [windowStartUnix, todayDayStartUnix]);

  const windowBirthdayCount = useMemo(() => {
    let count = 0;
    for (const d of windowDays) {
      count += birthdaysByKey.get(d.key)?.length ?? 0;
    }
    return count;
  }, [windowDays, birthdaysByKey]);

  const {
    ganttEntries,
    campaignRows,
    permLinkedGachaIds,
    eventLinkedGachaIds,
  } = useMemo(() => {
    const visible = filteredItems.filter((item) => {
      if (item.isPermanentPool) return false;
      const startDayUnix = getJstDayStartUnix(item.startAt);
      if (item.isPermanentAddition) {
        return startDayUnix >= windowStartUnix && startDayUnix <= windowEndUnix;
      }
      const endDayUnix = getJstDayStartUnix(item.endAt);
      return endDayUnix >= windowStartUnix && startDayUnix <= windowEndUnix;
    });

    const sortByStart = (a: ScheduleItem, b: ScheduleItem) =>
      getJstDayStartUnix(a.startAt) - getJstDayStartUnix(b.startAt) ||
      a.id.localeCompare(b.id);

    const viewingCurrentWindow =
      todayDayStartUnix >= windowStartUnix && todayDayStartUnix <= windowEndUnix;
    const anchorRefUnix = viewingCurrentWindow
      ? nowUnix
      : windowStartUnix + 4 * 86400 + 12 * 3600;
    const getStatusRank = (item: ScheduleItem): number => {
      if (item.isPermanentAddition) {
        return item.startAt <= anchorRefUnix ? 0 : 1;
      }
      if (item.startAt <= anchorRefUnix && item.endAt >= anchorRefUnix) return 0;
      if (item.startAt > anchorRefUnix) return 1;
      return 2;
    };

    const timedEvents = visible
      .filter((i) => i.category === "event" && !i.isPermanentAddition)
      .sort(sortByStart);
    const gachas = visible.filter((i) => i.category === "gacha").sort(sortByStart);
    const permEvents = visible
      .filter((i) => i.isPermanentAddition && i.additionKind === "イベント常設化")
      .sort(sortByStart);
    const otherPerms = visible
      .filter((i) => i.isPermanentAddition && i.additionKind !== "イベント常設化")
      .sort(sortByStart);
    const campaignRowsList = visible
      .filter((i) => !i.isPermanentAddition && i.category === "campaign")
      .sort(
        (a, b) =>
          getStatusRank(a) - getStatusRank(b) ||
          getJstDayStartUnix(a.startAt) - getJstDayStartUnix(b.startAt) ||
          a.id.localeCompare(b.id)
      );
    const otherTimed = visible
      .filter(
        (i) =>
          !i.isPermanentAddition &&
          i.category !== "event" &&
          i.category !== "gacha" &&
          i.category !== "campaign"
      )
      .sort(sortByStart);

    const consumedGachas = new Set<string>();
    const consumedPerms = new Set<string>();
    const permGachaSet = new Set<string>();
    const eventGachaSet = new Set<string>();

    // Pass 1: Bind all timed gachas that explicitly declare eventSchaleId to their matching Event FIRST
    const eventLinkedGachasMap = new Map<string, ScheduleItem[]>();
    for (const g of gachas) {
      if (!g.eventSchaleId) continue;
      const overlapping = timedEvents.filter(
        (ev) =>
          ev.eventSchaleId === g.eventSchaleId &&
          g.startAt < ev.endAt + 3 * 86400 &&
          g.endAt > ev.startAt - 2 * 86400
      );
      const chosen =
        overlapping.sort(
          (a, b) => Math.abs(a.startAt - g.startAt) - Math.abs(b.startAt - g.startAt)
        )[0] ||
        timedEvents.find(
          (ev) =>
            ev.eventSchaleId === g.eventSchaleId &&
            Math.abs(ev.startAt - g.startAt) <= 18 * 86400
        );
      if (chosen) {
        const list = eventLinkedGachasMap.get(chosen.id) || [];
        list.push(g);
        eventLinkedGachasMap.set(chosen.id, list);
        consumedGachas.add(g.id);
        eventGachaSet.add(g.id);
      }
    }

    // Pass 2: イベント常設化と同日開始のピックアップを紐付ける（eventSchaleId不一致や既紐付けは除外）
    const permLinkedGachasMap = new Map<string, ScheduleItem[]>();
    const pickupLinkedPermEvents: ScheduleItem[] = [];
    const standalonePermEvents: ScheduleItem[] = [];

    for (const permEv of permEvents) {
      const permDay = getJstDayStartUnix(permEv.startAt);
      const sameDayGachas = gachas.filter(
        (g) =>
          !consumedGachas.has(g.id) &&
          (!g.eventSchaleId || g.eventSchaleId === permEv.eventSchaleId) &&
          getJstDayStartUnix(g.startAt) === permDay
      );
      if (sameDayGachas.length > 0) {
        pickupLinkedPermEvents.push(permEv);
        permLinkedGachasMap.set(permEv.id, sameDayGachas);
        for (const g of sameDayGachas) {
          consumedGachas.add(g.id);
          permGachaSet.add(g.id);
        }
      } else {
        standalonePermEvents.push(permEv);
      }
    }

    type GanttEntry =
      | { kind: "item"; item: ScheduleItem }
      | { kind: "campaign_toggle" };

    const groups: {
      endedRank: number;
      tier: number;
      statusRank: number;
      subRank: number;
      anchorDay: number;
      key: string;
      entries: GanttEntry[];
    }[] = [];

    // 1. 最上位: ストーリーイベント＋結びついた全ピックアップ＆期間内常設化（終了済みPUもイベント配下に保持）
    for (const ev of timedEvents) {
      const evStartDay = getJstDayStartUnix(ev.startAt);
      const evEndDay = getJstDayStartUnix(ev.endAt);
      const evStatus = getStatusRank(ev);
      const linkedGachas = [...(eventLinkedGachasMap.get(ev.id) || [])];

      const entries: GanttEntry[] = [
        { kind: "item", item: ev },
        ...linkedGachas.map((g): GanttEntry => ({ kind: "item", item: g })),
      ];

      const enclosedPerms = pickupLinkedPermEvents.filter((p) => {
        if (consumedPerms.has(p.id)) return false;
        const pDay = getJstDayStartUnix(p.startAt);
        return pDay >= evStartDay && pDay <= evEndDay;
      });
      for (const p of enclosedPerms) {
        consumedPerms.add(p.id);
        entries.push({ kind: "item", item: p });
        for (const pg of permLinkedGachasMap.get(p.id) || []) {
          entries.push({ kind: "item", item: pg });
        }
      }

      const hasLiveGacha = linkedGachas.some((g) => getStatusRank(g) === 0);
      const effectiveStatus = evStatus === 0 || hasLiveGacha ? 0 : evStatus;
      const tier = !viewingCurrentWindow ? 0 : effectiveStatus === 0 ? 0 : 9;
      groups.push({
        endedRank: effectiveStatus === 2 ? 1 : 0,
        tier,
        statusRank: effectiveStatus,
        subRank: 0,
        anchorDay: evStartDay,
        key: ev.id,
        entries,
      });
    }

    // 2. イベント外の常設化＋同日PU
    for (const p of pickupLinkedPermEvents) {
      if (consumedPerms.has(p.id)) continue;
      consumedPerms.add(p.id);
      const linkedGachas = permLinkedGachasMap.get(p.id) || [];
      const rows: ScheduleItem[] = [p, ...linkedGachas];
      const hasLiveGacha = linkedGachas.some((g) => getStatusRank(g) === 0);
      const hasUpcomingGacha = linkedGachas.some((g) => getStatusRank(g) === 1);
      const st = hasLiveGacha ? 0 : hasUpcomingGacha ? 1 : getStatusRank(p);
      const tier = !viewingCurrentWindow ? 1 : st === 0 ? 1 : 9;
      groups.push({
        endedRank: st === 2 ? 1 : 0,
        tier,
        statusRank: st,
        subRank: 0,
        anchorDay: getJstDayStartUnix(p.startAt),
        key: p.id,
        entries: rows.map((item) => ({ kind: "item", item })),
      });
    }

    // 3. イベントに紐付かないピックアップ
    for (const g of gachas) {
      if (consumedGachas.has(g.id)) continue;
      const st = getStatusRank(g);
      const tier = !viewingCurrentWindow ? 1 : st === 0 ? 1 : 9;
      groups.push({
        endedRank: st === 2 ? 1 : 0,
        tier,
        statusRank: st,
        subRank: 1,
        anchorDay: getJstDayStartUnix(g.startAt),
        key: g.id,
        entries: [{ kind: "item", item: g }],
      });
    }

    // 4. ストーリー追加（ミニ・グループ・メイン等すべて）＋単独イベント常設化
    for (const perm of [...otherPerms, ...standalonePermEvents]) {
      const anchorDay = getJstDayStartUnix(perm.startAt);
      const st = getStatusRank(perm);
      if (perm.category === "custom" || perm.category === "external") {
        groups.push({
          endedRank: st === 2 ? 1 : 0,
          tier: 10,
          statusRank: st,
          subRank: perm.category === "custom" ? 0 : 1,
          anchorDay,
          key: perm.id,
          entries: [{ kind: "item", item: perm }],
        });
      } else {
        groups.push({
          endedRank: st === 2 ? 1 : 0,
          tier: 2,
          statusRank: st,
          subRank: isStoryAdditionItem(perm) ? 0 : 1,
          anchorDay,
          key: perm.id,
          entries: [{ kind: "item", item: perm }],
        });
      }
    }

    // 5. 総力戦 -> 大決戦 -> 合同火力演習 -> 制約解除決戦 -> 戦術対抗戦 -> その他・備考情報
    for (const item of otherTimed) {
      const st = getStatusRank(item);
      let tier = 10;
      let subRank = 0;

      if (item.category === "total_assault") {
        tier = 4;
      } else if (item.category === "grand_assault") {
        tier = 5;
      } else if (item.category === "jfd") {
        tier = 6;
      } else if (item.category === "limit_break") {
        tier = 7;
      } else if (isTacticalChallengeItem(item)) {
        tier = 9;
      } else if (item.category === "custom") {
        tier = 10;
        subRank = 0;
      } else {
        tier = 10;
        subRank = 1;
      }

      groups.push({
        endedRank: st === 2 ? 1 : 0,
        tier,
        statusRank: st,
        subRank,
        anchorDay: getJstDayStartUnix(item.startAt),
        key: item.id,
        entries: [{ kind: "item", item }],
      });
    }

    // 6. キャンペーンまとめ行（折りたたみ式プルダウン）
    if (campaignRowsList.length > 0) {
      const hasNonEndedCamp = campaignRowsList.some((c) => getStatusRank(c) < 2);
      groups.push({
        endedRank: hasNonEndedCamp ? 0 : 1,
        tier: 8,
        statusRank: campaignRowsList.some((c) => getStatusRank(c) === 0) ? 0 : 1,
        subRank: 0,
        anchorDay: getJstDayStartUnix(campaignRowsList[0].startAt),
        key: "__campaign_toggle__",
        entries: [{ kind: "campaign_toggle" }],
      });
    }

    groups.sort(
      (a, b) =>
        a.endedRank - b.endedRank ||
        a.tier - b.tier ||
        a.statusRank - b.statusRank ||
        a.subRank - b.subRank ||
        a.anchorDay - b.anchorDay ||
        a.key.localeCompare(b.key)
    );

    return {
      ganttEntries: groups.flatMap((g) => g.entries),
      campaignRows: campaignRowsList,
      permLinkedGachaIds: permGachaSet,
      eventLinkedGachaIds: eventGachaSet,
    };
  }, [filteredItems, windowStartUnix, windowEndUnix, todayDayStartUnix, nowUnix]);

  const monthlyCardGroups = useMemo(
    () => buildMonthlyCardBands(filteredItems, timelineYear, nowUnix),
    [filteredItems, timelineYear, nowUnix]
  );

  const externalCount = useMemo(
    () => items.filter((i) => i.category === "external").length,
    [items]
  );

  const availableYears = [2021, 2022, 2023, 2024, 2025, 2026, 2027];
  const todayColIndex = windowDays.findIndex((d) => d.isToday);
  const showTodayLine = todayColIndex >= 0 && todayColIndex < WINDOW_DAYS;
  const todayCenterPct = showTodayLine
    ? ((todayColIndex + 0.5) / WINDOW_DAYS) * 100
    : 0;

  return (
    <div className="space-y-4">
      {/* 1. 開催中＆近日予定 ビジュアルカード */}
      {!timelineOnly && spotlightItems.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs sm:text-sm font-black text-[#153e75] flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              開催中・まもなく開始のスケジュール
            </h2>
            {onQuickAddMemo && (
              <button
                type="button"
                onClick={() => onQuickAddMemo(todayKey)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:bg-sky-50 text-[#0284c7] border border-sky-200 text-[11px] font-bold shadow-2xs transition cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                マイ予定を追加
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {spotlightItems.map((item) => {
              const meta = SCHEDULE_CATEGORY_META[item.category];
              const rem = formatRemainingBadge(item.startAt, item.endAt, nowUnix);
              const imgUrl = getSchedulePrimaryImage(item);
              const headline = getScheduleHeadline(item);
              const isSelected = selectedItem?.id === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectScheduleItem(isSelected ? null : item)}
                  className={`group text-left bg-white rounded-2xl border overflow-hidden shadow-2xs hover:shadow-md transition flex flex-col cursor-pointer ${
                    isSelected
                      ? "border-[#00aeef] ring-2 ring-sky-200"
                      : "border-sky-100 hover:border-sky-300"
                  }`}
                >
                  {/* Picture header */}
                  <div className="relative h-24 w-full bg-gradient-to-r from-sky-100 to-blue-50 overflow-hidden">
                    {imgUrl ? (
                      <ScheduleCoverImage
                        item={item}
                        imgClassName="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        logoPaddingClass="p-1.5"
                        alt={headline}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-sky-400 text-xs font-bold">
                        {meta.label}
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900/50 via-transparent to-transparent" />
                    <div className="absolute top-2 left-2 flex items-center gap-1">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold bg-white/95 ${
                          item.isPermanentAddition
                            ? "text-emerald-700"
                            : meta.pillText
                        } border-white`}
                      >
                        {item.isPermanentAddition
                          ? item.additionKind || "常設追加"
                          : meta.shortLabel}
                      </span>
                    </div>
                    <span
                      className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-black shadow-2xs ${
                        rem.tone === "live"
                          ? "bg-emerald-500 text-white"
                          : "bg-sky-600 text-white"
                      }`}
                    >
                      {rem.label}
                    </span>
                  </div>

                  {/* Compact identity strip */}
                  <div className="px-3.5 py-2.5 flex items-center gap-2.5">
                    {item.students && item.students.length > 0 && (
                      <div className="flex items-center -space-x-1.5 shrink-0">
                        {item.students.slice(0, 3).map((st) => (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            key={st.id}
                            src={getStudentIconUrl(st.id)}
                            alt={st.name}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover border-2 border-white bg-sky-50 shadow-2xs"
                          />
                        ))}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs sm:text-sm font-black text-slate-800 truncate">
                        {headline}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-500">
                        {item.isPermanentAddition ? (
                          <span className="text-emerald-600 font-bold">
                            📌 {formatJstDate(item.startAt).slice(5)} 11:00〜 常設・追加！
                          </span>
                        ) : (
                          <>
                            {formatJstDate(item.startAt).slice(5)} 〜{" "}
                            {formatJstDate(item.endAt).slice(5)}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. コントロール＆フィルタバー（白＋澄んだスカイブルー） */}
      {!timelineOnly && (
      <section className="bg-white rounded-2xl border border-sky-200/80 p-3 sm:p-4 shadow-[0_2px_10px_-3px_rgba(14,165,233,0.08)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Sub-mode switcher: Gantt (default!) | Monthly Cards */}
          <div className="inline-flex bg-sky-50/90 border border-sky-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setSubMode("gantt")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                subMode === "gantt"
                  ? "bg-white text-[#0284c7] shadow-2xs ring-1 ring-sky-200/80"
                  : "text-slate-600 hover:text-sky-800"
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-[#00aeef]" />
              タイムライン帯
            </button>
            <button
              type="button"
              onClick={() => setSubMode("cards")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                subMode === "cards"
                  ? "bg-white text-[#0284c7] shadow-2xs ring-1 ring-sky-200/80"
                  : "text-slate-600 hover:text-sky-800"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#00aeef]" />
              月別カード
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-sky-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="イベント・生徒・ボスで絞込..."
                className="w-full pl-8 pr-7 py-1.5 rounded-full bg-sky-50/60 border border-sky-200/80 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00aeef]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-sky-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setPreset("main_only")}
              className="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200/70 text-[11px] font-bold text-sky-800 cursor-pointer"
            >
              イベ＆ガチャのみ
            </button>
            <button
              type="button"
              onClick={() => setPreset("ingame")}
              className="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200/70 text-[11px] font-bold text-sky-800 cursor-pointer"
            >
              ゲーム内すべて
            </button>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-sky-100">
          {SCHEDULE_CATEGORY_ORDER.map((cat) => {
            if (cat === "tactical_challenge" && !hasTacticalChallengeItems) {
              return null;
            }
            const meta = SCHEDULE_CATEGORY_META[cat];
            const active = enabledCategories[cat];
            return (
              <button
                key={cat}
                type="button"
                onClick={() => toggleCategory(cat)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                  active
                    ? `${meta.pillBg} ${meta.pillText}`
                    : "bg-white border-slate-200 text-slate-400 hover:text-slate-600"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${active ? meta.dotColor : "bg-slate-300"}`}
                />
                <span>{meta.shortLabel}</span>
                {cat === "external" && (
                  <span className="text-[10px] opacity-75">
                    {active ? "ON" : `(${externalCount})`}
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setShowBirthdays((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
              showBirthdays
                ? "bg-pink-50 border-pink-200 text-pink-700"
                : "bg-white border-slate-200 text-slate-400 hover:text-slate-600"
            }`}
          >
            <Cake
              className={`w-3 h-3 ${showBirthdays ? "text-[#ec4899]" : "text-slate-300"}`}
            />
            <span>誕生日</span>
          </button>
        </div>
      </section>
      )}

      {/* 3. Selected Item Detail Drawer (when user clicks any card/bar) */}
      {selectedItem && (
        <section className="bg-white rounded-2xl border border-[#00aeef]/50 p-4 shadow-sm flex flex-col sm:flex-row gap-4 items-start relative">
          <button
            type="button"
            onClick={() => selectScheduleItem(null)}
            className="absolute top-3 right-3 p-1 rounded-full bg-sky-50 text-slate-500 hover:text-slate-800 cursor-pointer"
            title="閉じる"
          >
            <X className="w-4 h-4" />
          </button>

          {getSchedulePrimaryImage(selectedItem) && (
            <div className="relative w-full sm:w-56 h-28 rounded-xl overflow-hidden bg-sky-50 border border-sky-100 shrink-0">
              <ScheduleCoverImage
                item={selectedItem}
                imgClassName="w-full h-full object-cover"
                logoPaddingClass="p-2"
                alt={selectedItem.title}
              />
            </div>
          )}

          <div className="flex-1 min-w-0 space-y-2 pr-6">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                  SCHEDULE_CATEGORY_META[selectedItem.category].pillBg
                } ${SCHEDULE_CATEGORY_META[selectedItem.category].pillText}`}
              >
                {SCHEDULE_CATEGORY_META[selectedItem.category].label}
              </span>
              {selectedItem.category === "gacha" && (
                <span
                  className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                    getGachaKindBadge(
                      selectedItem.gachaKind,
                      selectedItem.isRerun
                    ).className
                  }`}
                >
                  {
                    getGachaKindBadge(
                      selectedItem.gachaKind,
                      selectedItem.isRerun
                    ).label
                  }
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-xs font-bold text-sky-700">
                <Clock className="w-3.5 h-3.5" />
                {selectedItem.isPermanentAddition
                  ? `📌 ${formatJstDateTime(selectedItem.startAt)} 〜 常設解禁（この日から常時追加）`
                  : `${formatJstDateTime(selectedItem.startAt)} 〜 ${formatJstDateTime(
                      selectedItem.endAt
                    )}`}
              </span>
              {selectedItem.isPermanentAddition && (
                <span className="px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 text-[10px] font-black">
                  {selectedItem.additionKind || "常設追加"}
                </span>
              )}
            </div>

            <h3 className="text-sm sm:text-base font-black text-slate-800">
              {getScheduleHeadline(selectedItem)}
            </h3>
            {selectedItem.title !== getScheduleHeadline(selectedItem) && (
              <p className="text-xs text-slate-500">バナー名: {selectedItem.title}</p>
            )}
            {selectedItem.subTitle &&
              selectedItem.category !== "gacha" && (
                <p className="text-xs text-slate-600">{selectedItem.subTitle}</p>
              )}

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {selectedItem.students?.map((st) => (
                <Link
                  key={st.id}
                  href={`/students?id=${st.id}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-xs font-bold text-sky-900 transition"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getStudentIconUrl(st.id)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 rounded-full object-cover bg-white"
                  />
                  <span>{st.name}のデータベースへ</span>
                </Link>
              ))}
              {selectedItem.eventSchaleId && onOpenEventArchive && (
                <button
                  type="button"
                  onClick={() => onOpenEventArchive(selectedItem.eventSchaleId!)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#00aeef] hover:bg-[#0284c7] text-white text-xs font-bold transition cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  ストーリー詳細を見る
                </button>
              )}
              {selectedItem.linkUrl && (
                <a
                  href={selectedItem.linkUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-sky-600 hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  リンクを開く
                </a>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 3b. Selected Birthday Detail Drawer */}
      {selectedBirthday && (
        <section className="bg-white rounded-2xl border border-pink-300/80 p-4 shadow-sm space-y-3 relative">
          <button
            type="button"
            onClick={() => setSelectedBirthday(null)}
            className="absolute top-3 right-3 p-1 rounded-full bg-pink-50 text-slate-500 hover:text-slate-800 cursor-pointer"
            title="閉じる"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 pr-8">
            <span className="w-7 h-7 rounded-xl bg-pink-100 text-pink-600 flex items-center justify-center shrink-0">
              <Cake className="w-4 h-4" />
            </span>
            <h3 className="text-sm sm:text-base font-black text-slate-800">
              {selectedBirthday.month}月{selectedBirthday.day}日の誕生日
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-pink-50 border border-pink-200 text-pink-700 text-[10.5px] font-black">
              {selectedBirthday.students.length}名
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {selectedBirthday.students.map((st) => (
              <Link
                key={st.id}
                href={`/students?id=${st.id}`}
                className="group flex items-center gap-2.5 p-2 rounded-xl border border-pink-100 hover:border-[#f58a9b] bg-pink-50/35 hover:bg-white transition"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getStudentIconUrl(st.id)}
                  alt={st.name}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover border-2 border-white bg-white shadow-2xs shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-black text-slate-800 group-hover:text-[#0284c7] truncate">
                    {st.name}
                  </div>
                  <div className="text-[10.5px] font-semibold text-slate-500 truncate">
                    {st.school || "生徒データベース"}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-pink-300 group-hover:text-[#00aeef] shrink-0" />
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 4. メイン表示エリア */}
      {subMode === "gantt" ? (
        /* Horizontal Continuous Gantt Timeline */
        <section className="bg-white rounded-2xl border border-sky-200/80 shadow-[0_2px_10px_-3px_rgba(14,165,233,0.08)]">
          {/* Rolling 30-day Window Header */}
          <div className="px-4 py-3 bg-sky-50/70 border-b border-sky-100 rounded-t-2xl flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setWindowOffsetDays((d) => d - 30)}
                className="px-2 py-1.5 rounded-lg bg-white border border-sky-200 hover:bg-sky-100 text-sky-700 text-xs font-bold cursor-pointer hidden sm:inline-flex items-center"
                title="1ヶ月前へ"
              >
                « 1ヶ月
              </button>
              <button
                type="button"
                onClick={() => setWindowOffsetDays((d) => d - 7)}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-sky-200 hover:bg-sky-100 text-sky-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                title="1週間前へ"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                1週間前
              </button>

              <div ref={datePickerRef} className="relative">
                <button
                  type="button"
                  onClick={openDatePicker}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border text-xs sm:text-sm font-black text-slate-800 transition cursor-pointer ${
                    datePickerOpen
                      ? "border-[#00aeef] ring-2 ring-sky-200"
                      : "border-sky-200 hover:border-[#00aeef] hover:bg-sky-50/60"
                  }`}
                  title="カレンダーから開始日を選択"
                >
                  <Calendar className="w-3.5 h-3.5 text-[#00aeef] shrink-0" />
                  <span>
                    {formatJstDate(windowStartUnix)} 〜 {formatJstDate(windowEndUnix)}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-sky-500 transition-transform ${
                      datePickerOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {datePickerOpen && (() => {
                  const firstWeekday = new Date(
                    Date.UTC(pickerYear, pickerMonth - 1, 1)
                  ).getUTCDay();
                  const daysInMonth = new Date(
                    Date.UTC(pickerYear, pickerMonth, 0)
                  ).getUTCDate();
                  return (
                    <div className="absolute left-0 top-full mt-1.5 z-50 w-[276px] rounded-2xl bg-white border border-sky-200 shadow-xl p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-1">
                        <button
                          type="button"
                          onClick={() => stepPickerMonth(-1)}
                          className="p-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 cursor-pointer"
                          title="前の月"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <div className="flex items-center gap-1.5">
                          <select
                            value={pickerYear}
                            onChange={(e) => setPickerYear(Number(e.target.value))}
                            className="px-1.5 py-0.5 rounded-lg border border-sky-200 bg-sky-50/60 text-xs font-black text-slate-800 cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#00aeef]"
                          >
                            {availableYears.map((y) => (
                              <option key={y} value={y}>
                                {y}年
                              </option>
                            ))}
                          </select>
                          <select
                            value={pickerMonth}
                            onChange={(e) => setPickerMonth(Number(e.target.value))}
                            className="px-1.5 py-0.5 rounded-lg border border-sky-200 bg-sky-50/60 text-xs font-black text-slate-800 cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#00aeef]"
                          >
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => (
                              <option key={m} value={m}>
                                {m}月
                              </option>
                            ))}
                          </select>
                        </div>
                        <button
                          type="button"
                          onClick={() => stepPickerMonth(1)}
                          className="p-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 cursor-pointer"
                          title="次の月"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-black">
                        {["日", "月", "火", "水", "木", "金", "土"].map((w, idx) => (
                          <div
                            key={w}
                            className={
                              idx === 0
                                ? "text-rose-500"
                                : idx === 6
                                ? "text-sky-600"
                                : "text-slate-400"
                            }
                          >
                            {w}
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-7 gap-1 text-center">
                        {Array.from({ length: firstWeekday }, (_, i) => (
                          <div key={`empty-${i}`} className="h-7" />
                        ))}
                        {Array.from({ length: daysInMonth }, (_, i) => {
                          const day = i + 1;
                          const dayUnix =
                            Math.floor(Date.UTC(pickerYear, pickerMonth - 1, day) / 1000) -
                            9 * 3600;
                          const isToday = dayUnix === todayDayStartUnix;
                          const isWindowStart = dayUnix === windowStartUnix;
                          const inWindow =
                            dayUnix >= windowStartUnix && dayUnix <= windowEndUnix;
                          return (
                            <button
                              key={day}
                              type="button"
                              onClick={() =>
                                handlePickCalendarDate(pickerYear, pickerMonth, day)
                              }
                              className={`h-7 rounded-lg text-[11px] transition cursor-pointer ${
                                isWindowStart
                                  ? "bg-[#00aeef] text-white font-black shadow-2xs"
                                  : inWindow
                                  ? "bg-sky-100/80 text-sky-900 font-bold hover:bg-sky-200/80"
                                  : "text-slate-700 font-semibold hover:bg-sky-50"
                              } ${isToday && !isWindowStart ? "ring-1 ring-[#00aeef] font-black" : ""}`}
                            >
                              {day}
                            </button>
                          );
                        })}
                      </div>

                      <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => {
                            setWindowOffsetDays(0);
                            setDatePickerOpen(false);
                          }}
                          className="text-[11px] font-bold text-[#00aeef] hover:underline cursor-pointer"
                        >
                          今日へ戻る
                        </button>
                        <button
                          type="button"
                          onClick={() => setDatePickerOpen(false)}
                          className="text-[11px] font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          閉じる
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <button
                type="button"
                onClick={() => setWindowOffsetDays(0)}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-black flex items-center gap-1 transition cursor-pointer ${
                  windowOffsetDays === 0
                    ? "bg-sky-100/80 border-sky-300 text-sky-800"
                    : "bg-[#00aeef] hover:bg-[#0284c7] border-[#00aeef] text-white shadow-2xs"
                }`}
                title="今日の位置までタイムラインを戻します"
              >
                <CalendarCheck className="w-3.5 h-3.5" />
                今日に飛ぶ
              </button>
              <button
                type="button"
                onClick={() => setWindowOffsetDays((d) => d + 7)}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-sky-200 hover:bg-sky-100 text-sky-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                title="1週間後へ"
              >
                1週間後
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setWindowOffsetDays((d) => d + 30)}
                className="px-2 py-1.5 rounded-lg bg-white border border-sky-200 hover:bg-sky-100 text-sky-700 text-xs font-bold cursor-pointer hidden sm:inline-flex items-center"
                title="1ヶ月後へ"
              >
                1ヶ月 »
              </button>
            </div>
          </div>

          {ganttEntries.length === 0 && (!showBirthdays || windowBirthdayCount === 0) ? (
            <div className="py-14 text-center text-xs text-slate-400 rounded-b-2xl">
              {formatJstDate(windowStartUnix)} 〜 {formatJstDate(windowEndUnix)}{" "}
              の該当スケジュールはありません。
            </div>
          ) : (
            <div className="overflow-x-auto rounded-b-2xl">
              <div className="min-w-[920px]">
                {/* Day Ruler */}
                <div className="flex border-b border-sky-100 bg-sky-50/40 text-[10px] font-bold text-slate-500">
                  <div className="w-56 sm:w-64 shrink-0 px-3.5 py-2 border-r border-sky-100 flex items-center justify-between">
                    <span>イベント / ガチャ / コンテンツ</span>
                    <span className="text-sky-600">
                      {windowDays[0].month}月
                      {windowDays[WINDOW_DAYS - 1].month !== windowDays[0].month
                        ? `〜${windowDays[WINDOW_DAYS - 1].month}月`
                        : ""}
                    </span>
                  </div>
                  <div
                    className="flex-1 grid relative"
                    style={{
                      gridTemplateColumns: `repeat(${WINDOW_DAYS}, minmax(0, 1fr))`,
                    }}
                  >
                    {windowDays.map((d) => {
                      const label =
                        d.index === 0 || d.day === 1
                          ? `${d.month}/${d.day}`
                          : String(d.day);
                      const wdLabel = JP_WEEKDAYS[d.wd];
                      return (
                        <div
                          key={d.index}
                          className={`py-1.5 text-center border-r border-sky-50 last:border-r-0 leading-tight ${
                            d.isToday
                              ? "bg-[#00aeef] text-white font-black"
                              : d.wd === 0
                                ? "text-rose-500 bg-rose-50/30"
                                : d.wd === 6
                                  ? "text-sky-600 bg-sky-50/50"
                                  : ""
                          }`}
                        >
                          <div>{label}</div>
                          <div
                            className={`text-[8.5px] font-bold ${
                              d.isToday ? "text-sky-100" : "opacity-70"
                            }`}
                          >
                            {wdLabel}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Gantt Rows + Birthday Strip + Single Unbroken Today Line Overlay */}
                <div className="divide-y divide-sky-100/70 relative">
                  {showTodayLine && (
                    <div className="absolute top-0 bottom-0 left-56 sm:left-64 right-0 pointer-events-none z-30">
                      <div
                        className="absolute top-0 bottom-0 w-[2px] -translate-x-1/2 bg-[#00aeef]/80"
                        style={{ left: `${todayCenterPct}%` }}
                      />
                    </div>
                  )}

                  {showBirthdays && windowBirthdayCount > 0 && (
                    <div className="flex items-stretch bg-pink-50/30">
                      <div className="w-56 sm:w-64 shrink-0 px-3 py-1.5 border-r border-sky-100 flex items-center gap-1.5">
                        <Cake className="w-3.5 h-3.5 text-[#ec4899] shrink-0" />
                        <span className="text-[11px] font-black text-pink-800 truncate">
                          生徒の誕生日
                        </span>
                      </div>
                      <div
                        className="flex-1 grid relative"
                        style={{
                          gridTemplateColumns: `repeat(${WINDOW_DAYS}, minmax(0, 1fr))`,
                        }}
                      >
                        {windowDays.map((d) => {
                          const dayStudents = birthdaysByKey.get(d.key) ?? [];
                          const isSelBday = selectedBirthday?.key === d.key;
                          return (
                            <div
                              key={d.index}
                              className={`flex items-center justify-center py-1 border-r border-sky-50/70 last:border-r-0 ${
                                d.isToday ? "bg-sky-100/45" : ""
                              }`}
                            >
                              {dayStudents.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openBirthdayDetail({
                                      key: d.key,
                                      mmdd: d.mmdd,
                                      month: d.month,
                                      day: d.day,
                                      students: dayStudents,
                                    })
                                  }
                                  title={`${d.month}/${d.day} 誕生日: ${dayStudents
                                    .map((s) => s.name)
                                    .join("・")}`}
                                  className="relative z-20 group cursor-pointer"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={getStudentIconUrl(dayStudents[0].id)}
                                    alt={dayStudents[0].name}
                                    loading="lazy"
                                    decoding="async"
                                    referrerPolicy="no-referrer"
                                    className={`w-[22px] h-[22px] sm:w-6 sm:h-6 rounded-full object-cover bg-white transition-transform group-hover:scale-110 ${
                                      isSelBday
                                        ? "ring-2 ring-[#00aeef] border border-white"
                                        : d.isToday
                                          ? "ring-2 ring-[#f58a9b] border border-white"
                                          : "border-2 border-pink-300 shadow-2xs"
                                    }`}
                                  />
                                  {dayStudents.length > 1 && (
                                    <span className="absolute -bottom-1 -right-1 px-1 min-w-[14px] h-[14px] rounded-full bg-[#ec4899] text-white text-[8px] font-black leading-[14px] text-center shadow-2xs border border-white">
                                      +{dayStudents.length - 1}
                                    </span>
                                  )}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {ganttEntries.map((entry) => {
                    if (entry.kind === "campaign_toggle") {
                      const liveCampCount = campaignRows.filter(
                        (c) => c.startAt <= nowUnix && c.endAt >= nowUnix
                      ).length;
                      return (
                        <React.Fragment key="__campaign_group__">
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => setCampaignsExpanded((v) => !v)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setCampaignsExpanded((v) => !v);
                              }
                            }}
                            className="flex items-stretch bg-amber-50/45 hover:bg-amber-50/80 transition cursor-pointer shadow-[inset_4px_0_0_0_#f59e0b]"
                          >
                            <div className="w-56 sm:w-64 shrink-0 px-3 py-2 border-r border-sky-100 flex items-center justify-between gap-2 min-w-0">
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 shrink-0 flex items-center justify-center text-[10px] font-black">
                                  2倍
                                </div>
                                <div className="min-w-0">
                                  <div className="text-xs font-black text-amber-900 truncate">
                                    キャンペーン一覧
                                  </div>
                                  <div className="text-[10px] font-bold text-amber-700/80">
                                    {liveCampCount > 0 ? `開催中 ${liveCampCount}件 / ` : ""}
                                    全{campaignRows.length}件
                                  </div>
                                </div>
                              </div>
                              <span className="p-1 rounded-full bg-white border border-amber-200 text-amber-700 shrink-0">
                                {campaignsExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </span>
                            </div>

                            <div className="flex-1 relative py-2.5 flex items-center overflow-hidden">
                              <div
                                className="absolute inset-0 grid pointer-events-none"
                                style={{
                                  gridTemplateColumns: `repeat(${WINDOW_DAYS}, minmax(0, 1fr))`,
                                }}
                              >
                                {windowDays.map((d) => (
                                  <div
                                    key={d.index}
                                    className={`border-r border-sky-50/70 last:border-r-0 ${
                                      d.isToday ? "bg-sky-100/45" : ""
                                    }`}
                                  />
                                ))}
                              </div>
                              <div className="relative z-10 w-full h-5 mx-2">
                                {campaignRows.slice(0, 12).map((c) => {
                                  const sIdx = Math.max(
                                    0,
                                    Math.min(
                                      WINDOW_DAYS - 1,
                                      Math.round((getJstDayStartUnix(c.startAt) - windowStartUnix) / 86400)
                                    )
                                  );
                                  const eIdx = Math.max(
                                    sIdx,
                                    Math.min(
                                      WINDOW_DAYS - 1,
                                      Math.round((getJstDayStartUnix(c.endAt) - windowStartUnix) / 86400)
                                    )
                                  );
                                  const lPct = (sIdx / WINDOW_DAYS) * 100;
                                  const wPct = ((eIdx - sIdx + 1) / WINDOW_DAYS) * 100;
                                  return (
                                    <div
                                      key={c.id}
                                      className="absolute top-1.5 h-2 rounded-full bg-amber-400/55 border border-amber-500/40"
                                      style={{ left: `${lPct}%`, width: `${wPct}%` }}
                                    />
                                  );
                                })}
                              </div>
                            </div>
                          </div>

                          {campaignsExpanded &&
                            campaignRows.map((item) => {
                              const meta = SCHEDULE_CATEGORY_META[item.category];
                              const rawStartIdx = Math.round(
                                (getJstDayStartUnix(item.startAt) - windowStartUnix) / 86400
                              );
                              const rawEndIdx = Math.round(
                                (getJstDayStartUnix(item.endAt) - windowStartUnix) / 86400
                              );
                              const clampedStartIdx = Math.max(0, Math.min(WINDOW_DAYS - 1, rawStartIdx));
                              const clampedEndIdx = Math.max(clampedStartIdx, Math.min(WINDOW_DAYS - 1, rawEndIdx));
                              const leftPct = (clampedStartIdx / WINDOW_DAYS) * 100;
                              const widthPct = ((clampedEndIdx - clampedStartIdx + 1) / WINDOW_DAYS) * 100;
                              const clippedLeft = rawStartIdx < 0;
                              const clippedRight = rawEndIdx >= WINDOW_DAYS;
                              const rowHeadline = getScheduleHeadline(item);
                              const isSelected = selectedItem?.id === item.id;
                              return (
                                <div
                                  key={item.id}
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => selectScheduleItem(isSelected ? null : item)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      selectScheduleItem(isSelected ? null : item);
                                    }
                                  }}
                                  className={`flex items-stretch transition cursor-pointer shadow-[inset_4px_0_0_0_#fcd34d] ${
                                    isSelected ? "bg-sky-200/70" : "bg-amber-50/20 hover:bg-amber-50/50"
                                  }`}
                                >
                                  <div className="w-56 sm:w-64 shrink-0 pl-5 pr-3 py-1.5 border-r border-sky-100 flex items-center gap-2 min-w-0">
                                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9.5px] font-black shrink-0">
                                      {item.tag || "2倍"}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <div className="text-[11px] font-bold text-slate-700 truncate">
                                        {rowHeadline}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex-1 relative py-2 flex items-center overflow-hidden">
                                    <div
                                      className="absolute inset-0 grid pointer-events-none"
                                      style={{ gridTemplateColumns: `repeat(${WINDOW_DAYS}, minmax(0, 1fr))` }}
                                    >
                                      {windowDays.map((d) => (
                                        <div
                                          key={d.index}
                                          className={`border-r border-sky-50/70 last:border-r-0 ${
                                            d.isToday ? "bg-sky-100/45" : ""
                                          }`}
                                        />
                                      ))}
                                    </div>
                                    <div
                                      className={`relative z-20 h-5 flex items-center px-2 text-[10px] font-bold shadow-2xs transition ${getItemBarStyle(
                                        item
                                      )} ${clippedLeft ? "rounded-l-none" : "rounded-l-full"} ${
                                        clippedRight ? "rounded-r-none" : "rounded-r-full"
                                      }`}
                                      style={{ marginLeft: `${leftPct}%`, width: `${widthPct}%` }}
                                      title={`${rowHeadline} (${formatJstDateTime(item.startAt)} 〜 ${formatJstDateTime(item.endAt)})`}
                                    >
                                      <span className="truncate">
                                        {clippedLeft ? "← " : ""}
                                        {formatJstDate(item.startAt).slice(5)}〜{formatJstDate(item.endAt).slice(5)}
                                        {clippedRight ? " →" : ""}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                        </React.Fragment>
                      );
                    }

                    const item = entry.item;
                    const meta = SCHEDULE_CATEGORY_META[item.category];
                    const rawStartIdx = Math.round(
                      (getJstDayStartUnix(item.startAt) - windowStartUnix) /
                        86400
                    );
                    const rawEndIdx = item.isPermanentAddition
                      ? rawStartIdx + 7
                      : Math.round(
                          (getJstDayStartUnix(item.endAt) - windowStartUnix) /
                            86400
                        );
                    const clampedStartIdx = Math.max(
                      0,
                      Math.min(WINDOW_DAYS - 1, rawStartIdx)
                    );
                    const clampedEndIdx = Math.max(
                      clampedStartIdx,
                      Math.min(WINDOW_DAYS - 1, rawEndIdx)
                    );
                    const leftPct = (clampedStartIdx / WINDOW_DAYS) * 100;
                    const widthPct =
                      ((clampedEndIdx - clampedStartIdx + 1) / WINDOW_DAYS) *
                      100;
                    const clippedLeft = rawStartIdx < 0;
                    const clippedRight =
                      !item.isPermanentAddition && rawEndIdx >= WINDOW_DAYS;

                    const avatarUrl = item.students?.length
                      ? getStudentIconUrl(item.students[0].id)
                      : item.bannerUrl;
                    const rowHeadline = getScheduleHeadline(item);
                    const isSelected = selectedItem?.id === item.id;
                    const isEvent = item.category === "event";
                    const isPermLinkedGacha = permLinkedGachaIds.has(item.id);
                    const isEventLinkedGacha = eventLinkedGachaIds.has(item.id);

                    return (
                      <div
                        key={item.id}
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          selectScheduleItem(isSelected ? null : item)
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            selectScheduleItem(isSelected ? null : item);
                          }
                        }}
                        className={`flex items-stretch transition cursor-pointer ${
                          isSelected
                            ? "bg-sky-200/70"
                            : item.isPermanentAddition
                              ? "bg-emerald-50/55 hover:bg-emerald-50/85 shadow-[inset_4px_0_0_0_#10b981]"
                              : isPermLinkedGacha
                                ? "bg-emerald-50/25 hover:bg-emerald-50/60 shadow-[inset_4px_0_0_0_#34d399]"
                                : isEvent
                                  ? "bg-sky-100/65 hover:bg-sky-100/90 shadow-[inset_4px_0_0_0_#00aeef]"
                                  : isEventLinkedGacha
                                    ? "bg-sky-50/40 hover:bg-sky-50/80 shadow-[inset_4px_0_0_0_#7dd3fc]"
                                    : "hover:bg-sky-50/45 bg-white"
                        }`}
                      >
                        {/* Left Identity Column */}
                        <div className="w-56 sm:w-64 shrink-0 px-3 py-2 border-r border-sky-100 flex items-center gap-2.5 min-w-0">
                          {isEvent && item.bannerUrl ? (
                            <div className="relative w-12 h-8 rounded-lg overflow-hidden border border-sky-200 bg-slate-700 shrink-0">
                              <ScheduleCoverImage
                                item={item}
                                imgClassName="w-full h-full object-cover"
                                logoPaddingClass="p-0.5"
                              />
                            </div>
                          ) : avatarUrl ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={avatarUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              className="w-8 h-8 rounded-xl object-cover border border-sky-100 bg-sky-50 shrink-0"
                            />
                          ) : (
                            <div
                              className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center ${
                                item.isPermanentAddition
                                  ? "bg-emerald-100 text-emerald-700"
                                  : `${meta.pillBg} ${meta.pillText}`
                              } text-[10px] font-black`}
                            >
                              {item.isPermanentAddition
                                ? "常設"
                                : meta.shortLabel.slice(0, 2)}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  item.isPermanentAddition
                                    ? "bg-emerald-500"
                                    : meta.dotColor
                                }`}
                              />
                              <span
                                className={`text-[10px] font-bold ${
                                  item.isPermanentAddition
                                    ? "text-emerald-600"
                                    : "text-slate-400"
                                }`}
                              >
                                {item.isPermanentAddition
                                  ? item.additionKind || "常設追加"
                                  : meta.shortLabel}
                              </span>
                            </div>
                            <div className="text-xs font-bold text-slate-800 truncate">
                              {rowHeadline}
                            </div>
                          </div>
                        </div>

                        {/* Horizontal Period Bar Track */}
                        <div className="flex-1 relative py-2.5 flex items-center overflow-hidden">
                          {/* Subtle background day grid */}
                          <div
                            className="absolute inset-0 grid pointer-events-none"
                            style={{
                              gridTemplateColumns: `repeat(${WINDOW_DAYS}, minmax(0, 1fr))`,
                            }}
                          >
                            {windowDays.map((d) => (
                              <div
                                key={d.index}
                                className={`border-r border-sky-50/70 last:border-r-0 ${
                                  d.isToday ? "bg-sky-100/45" : ""
                                }`}
                              />
                            ))}
                          </div>

                          {item.isPermanentAddition ? (
                            /* Uniform 8-day column milestone bar for all permanent additions */
                            <div
                              className="relative z-20 h-6 flex items-center px-2.5 rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-600 text-white text-[10.5px] font-black shadow-2xs"
                              style={{
                                marginLeft: `${leftPct}%`,
                                width: `${widthPct}%`,
                              }}
                              title={`${rowHeadline} (${formatJstDateTime(item.startAt)}〜 常設解禁)`}
                            >
                              <span className="truncate">
                                📌 {formatJstDate(item.startAt).slice(5)}〜 この日から
                                {item.additionKind || "常設追加"}！ →
                              </span>
                            </div>
                          ) : (
                            /* Continuous Bar */
                            <div
                              className={`relative z-20 h-6 flex items-center px-2.5 text-[10.5px] font-bold shadow-2xs transition ${getItemBarStyle(
                                item
                              )} ${
                                clippedLeft ? "rounded-l-none" : "rounded-l-full"
                              } ${
                                clippedRight ? "rounded-r-none" : "rounded-r-full"
                              }`}
                              style={{
                                marginLeft: `${leftPct}%`,
                                width: `${widthPct}%`,
                              }}
                              title={`${rowHeadline} (${formatJstDateTime(item.startAt)} 〜 ${formatJstDateTime(item.endAt)})`}
                            >
                              <span className="truncate">
                                {clippedLeft ? "← " : ""}
                                {formatJstDate(item.startAt).slice(5)}〜
                                {formatJstDate(item.endAt).slice(5)}
                                {clippedRight ? " →" : ""}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>
      ) : (
        /* Event-Aligned Monthly Cards Timeline */
        <section className="bg-sky-50/45 rounded-2xl border border-sky-200/80 shadow-2xs p-3.5 sm:p-5 space-y-5">
          <div className="bg-white rounded-xl border border-sky-200/75 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
            <div className="flex items-center gap-1.5 flex-wrap">
              {availableYears
                .slice()
                .reverse()
                .map((y) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => setTimelineYear(y)}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                      timelineYear === y
                        ? "bg-[#00aeef] text-white shadow-2xs"
                        : "bg-sky-50 text-sky-800 hover:bg-sky-100"
                    }`}
                  >
                    {y}年
                  </button>
                ))}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {timelineYear !== todayParts.year && (
                <button
                  type="button"
                  onClick={() => setTimelineYear(todayParts.year)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#00aeef] hover:bg-[#0284c7] text-white text-xs font-black shadow-2xs transition cursor-pointer"
                >
                  <CalendarCheck className="w-3.5 h-3.5" />
                  今年に飛ぶ ({todayParts.year}年)
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowBirthdays((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                  showBirthdays
                    ? "bg-pink-50 border-pink-200 text-pink-700 hover:bg-pink-100"
                    : "bg-white border-slate-200 text-slate-400 hover:text-slate-600"
                }`}
              >
                <Cake className="w-3 h-3" />
                <span>誕生日 {showBirthdays ? "ON" : "OFF"}</span>
              </button>
              <span className="text-xs font-bold text-slate-500">
                {timelineYear}年 月別スケジュール（優先順・イベント連動整理）
              </span>
            </div>
          </div>

          {monthlyCardGroups.length === 0 ? (
            <div className="bg-white rounded-2xl border border-sky-100 py-12 text-center text-xs text-slate-400">
              該当する年のスケジュールがありません。
            </div>
          ) : (
            <div className="space-y-6">
              {monthlyCardGroups.map(([monthLabel, bands]) => {
                const mMatch = monthLabel.match(/(\d+)月/);
                const monthNum = mMatch ? Number(mMatch[1]) : 0;
                const monthBirthdays =
                  showBirthdays && monthNum >= 1 && monthNum <= 12
                    ? getMonthBirthdayGroups(filteredBirthdays, monthNum)
                    : [];
                const monthBdayStudentCount = monthBirthdays.reduce(
                  (acc, g) => acc + g.students.length,
                  0
                );
                const expandedGroup = monthBirthdays.find(
                  (g) => expandedMonthBirthdayKey === `${monthLabel}:${g.key}`
                );

                return (
                <div
                  key={monthLabel}
                  className="rounded-2xl bg-white border border-sky-200/90 shadow-xs p-3.5 sm:p-5 space-y-3.5"
                >
                  {/* 明確な月区切りヘッダー */}
                  <div className="flex items-center justify-between gap-3 pb-2.5 border-b-2 border-sky-100">
                    <div className="flex items-center gap-2.5">
                      <span className="w-1.5 h-6 rounded-full bg-[#00aeef]" />
                      <span className="px-3.5 py-1 rounded-xl bg-gradient-to-r from-[#00aeef] to-[#38bdf8] text-white text-sm sm:text-base font-black tracking-wide shadow-2xs">
                        {monthLabel}
                      </span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200/80 text-[11px] font-bold text-sky-800">
                      {bands.length} ブロック
                    </span>
                  </div>

                  {monthBirthdays.length > 0 && (
                    <div className="rounded-xl bg-pink-50/45 border border-pink-200/75 px-3 py-2.5 space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-black text-pink-800">
                        <Cake className="w-3.5 h-3.5 text-[#ec4899]" />
                        <span>
                          {monthNum}月の誕生日（{monthBdayStudentCount}名）
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {monthBirthdays.map((group) => {
                          const isTodayBday =
                            timelineYear === todayParts.year &&
                            monthNum === todayParts.month &&
                            group.day === todayParts.day;
                          const uniqueBaseNames = Array.from(
                            new Set(group.students.map((s) => s.baseName || s.name))
                          );
                          const displayLabel = uniqueBaseNames.join("・");
                          const chipStateKey = `${monthLabel}:${group.key}`;
                          const isExpanded = expandedMonthBirthdayKey === chipStateKey;

                          if (group.students.length === 1) {
                            const st = group.students[0];
                            return (
                              <Link
                                key={group.key}
                                href={`/students?id=${st.id}`}
                                title={`${group.mmdd} ${st.name}（クリックで生徒DBへ）`}
                                className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full border text-[11px] font-bold transition ${
                                  isTodayBday
                                    ? "bg-[#f58a9b] border-[#f58a9b] text-white shadow-2xs"
                                    : "bg-white border-pink-200/80 hover:border-[#f58a9b] text-slate-700 hover:text-[#0284c7]"
                                }`}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={getStudentIconUrl(st.id)}
                                  alt={st.name}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className="w-5 h-5 rounded-full object-cover bg-white shrink-0"
                                />
                                <span className="tabular-nums opacity-80">
                                  {group.mmdd}
                                </span>
                                <span>{st.name}</span>
                              </Link>
                            );
                          }

                          return (
                            <button
                              key={group.key}
                              type="button"
                              onClick={() =>
                                setExpandedMonthBirthdayKey(
                                  isExpanded ? null : chipStateKey
                                )
                              }
                              title={`${group.mmdd} ${group.students
                                .map((s) => s.name)
                                .join("・")}（クリックで一覧表示）`}
                              className={`inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full border text-[11px] font-bold transition cursor-pointer ${
                                isExpanded
                                  ? "bg-pink-600 border-pink-600 text-white shadow-2xs"
                                  : isTodayBday
                                    ? "bg-[#f58a9b] border-[#f58a9b] text-white shadow-2xs"
                                    : "bg-white border-pink-200/80 hover:border-[#f58a9b] text-slate-700"
                              }`}
                            >
                              <div className="flex items-center -space-x-1.5 shrink-0">
                                {group.students.slice(0, 2).map((st) => (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    key={st.id}
                                    src={getStudentIconUrl(st.id)}
                                    alt=""
                                    loading="lazy"
                                    decoding="async"
                                    referrerPolicy="no-referrer"
                                    className="w-5 h-5 rounded-full object-cover border border-white bg-white"
                                  />
                                ))}
                              </div>
                              <span className="tabular-nums opacity-80">
                                {group.mmdd}
                              </span>
                              <span className="truncate max-w-[140px]">
                                {displayLabel}
                              </span>
                              <span
                                className={`px-1 rounded-full text-[9.5px] font-black ${
                                  isExpanded || isTodayBday
                                    ? "bg-white/25 text-white"
                                    : "bg-pink-100 text-pink-700"
                                }`}
                              >
                                ×{group.students.length}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {expandedGroup && (
                        <div className="pt-2 border-t border-pink-200/70 flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-black text-pink-700 tabular-nums">
                            {expandedGroup.mmdd}:
                          </span>
                          {expandedGroup.students.map((st) => (
                            <Link
                              key={st.id}
                              href={`/students?id=${st.id}`}
                              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-xl bg-white hover:bg-sky-50 border border-pink-200/80 hover:border-[#00aeef] text-[11px] font-bold text-slate-800 transition"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={getStudentIconUrl(st.id)}
                                alt={st.name}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="w-5 h-5 rounded-full object-cover bg-white shrink-0"
                              />
                              <span>{st.name}</span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-3">
                    {bands.map((band) => {
                      if (band.kind === "event_group") {
                        const ev = band.event;
                        const evImg = getSchedulePrimaryImage(ev);
                        const evSelected = selectedItem?.id === ev.id;
                        return (
                          <div
                            key={band.key}
                            className="rounded-2xl bg-gradient-to-br from-[#dff1ff] via-[#eff8ff] to-[#e6f7ff] border border-sky-300/85 p-3 sm:p-3.5 space-y-2.5 shadow-2xs"
                          >
                            {/* イベント本体カード（全体スカイブルー塗り） */}
                            <button
                              type="button"
                              onClick={() => selectScheduleItem(evSelected ? null : ev)}
                              className={`w-full text-left rounded-xl bg-gradient-to-r from-[#bae6fd]/85 via-[#dcf2ff] to-[#ecfeff] hover:from-[#93d6fc]/75 border p-2.5 sm:p-3 transition flex flex-col sm:flex-row sm:items-center gap-3 cursor-pointer shadow-2xs ${
                                evSelected
                                  ? "border-[#0284c7] ring-2 ring-sky-300"
                                  : "border-sky-300/90 hover:border-[#00aeef]"
                              }`}
                            >
                              {evImg ? (
                                <div className="relative w-full sm:w-32 h-22 sm:h-18 rounded-xl overflow-hidden bg-slate-700 shrink-0 border border-sky-200 shadow-2xs">
                                  <ScheduleCoverImage
                                    item={ev}
                                    imgClassName="w-full h-full object-cover"
                                    logoPaddingClass="p-1"
                                    alt={ev.title}
                                  />
                                </div>
                              ) : (
                                <div className="w-12 h-12 rounded-lg bg-[#00aeef] text-white font-black text-xs flex items-center justify-center shrink-0">
                                  イベ
                                </div>
                              )}
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="px-2 py-0.5 rounded-full bg-[#00aeef] text-white text-[10px] font-black shadow-2xs">
                                    イベント
                                  </span>
                                  {ev.isRerun && (
                                    <span className="px-2 py-0.5 rounded-full bg-white/90 text-sky-700 border border-sky-200 text-[10px] font-bold">
                                      復刻
                                    </span>
                                  )}
                                  <span className="text-xs font-black text-sky-900">
                                    {formatJstDate(ev.startAt).slice(5)} 〜{" "}
                                    {formatJstDate(ev.endAt).slice(5)}
                                  </span>
                                </div>
                                <h4 className="text-sm font-black text-[#0f355c] leading-snug">
                                  {ev.title}
                                </h4>
                                {ev.subTitle && (
                                  <p className="text-[11px] font-medium text-sky-900/75 truncate">
                                    {ev.subTitle}
                                  </p>
                                )}
                              </div>
                            </button>

                            {/* 連動ピックアップガチャ（開催波ごとに段揃い） */}
                            {band.waves.length > 0 && (
                              <div className="space-y-2 pt-0.5">
                                {band.waves.map((wave, wIdx) => (
                                  <div key={`${band.key}-w${wIdx}`} className="space-y-1.5">
                                    {band.waves.length > 1 && (
                                      <div className="flex items-center gap-1.5 px-1">
                                        <span className="px-2 py-0.5 rounded-full bg-white/85 border border-sky-200 text-[10px] font-black text-sky-800">
                                          第{wIdx + 1}弾 ({formatJstDate(wave[0].startAt).slice(5)}〜)
                                        </span>
                                      </div>
                                    )}
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                                      {wave.map((g) => {
                                        const gImg = getSchedulePrimaryImage(g);
                                        const gHeadline = getScheduleHeadline(g);
                                        const gBadge = getGachaKindBadge(g.gachaKind, g.isRerun);
                                        const isSel = selectedItem?.id === g.id;
                                        return (
                                          <button
                                            key={g.id}
                                            type="button"
                                            onClick={() => selectScheduleItem(isSel ? null : g)}
                                            className={`text-left rounded-xl bg-white/95 hover:bg-white border p-2.5 transition flex gap-2.5 items-center cursor-pointer shadow-2xs ${
                                              isSel
                                                ? "border-[#00aeef] ring-2 ring-sky-200"
                                                : "border-sky-200/80 hover:border-sky-400"
                                            }`}
                                          >
                                            {gImg ? (
                                              /* eslint-disable-next-line @next/next/no-img-element */
                                              <img
                                                src={
                                                  gImg.includes("/wiki/") ||
                                                  gImg.startsWith("https://static.wikitide.net/")
                                                    ? getFastThumbUrl(gImg, 240, 75)
                                                    : gImg
                                                }
                                                alt=""
                                                referrerPolicy="no-referrer"
                                                loading="lazy"
                                                decoding="async"
                                                onError={(e) => {
                                                  if (e.currentTarget.src !== gImg) {
                                                    e.currentTarget.src = gImg;
                                                  }
                                                }}
                                                className="w-24 aspect-[612/288] rounded-lg object-contain bg-slate-900/5 shrink-0 border border-sky-100"
                                              />
                                            ) : null}
                                            <div className="min-w-0 flex-1 space-y-1">
                                              <div className="flex flex-wrap items-center gap-1">
                                                <span
                                                  className={`px-1.5 py-0.5 rounded-full border text-[9.5px] font-bold ${gBadge.className}`}
                                                >
                                                  {gBadge.label}
                                                </span>
                                                <span className="text-[10.5px] font-semibold text-slate-500">
                                                  {formatJstDate(g.startAt).slice(5)}〜
                                                  {formatJstDate(g.endAt).slice(5)}
                                                </span>
                                              </div>
                                              <div className="flex items-center gap-1.5 min-w-0">
                                                {g.students?.[0] && (
                                                  /* eslint-disable-next-line @next/next/no-img-element */
                                                  <img
                                                    src={getStudentIconUrl(g.students[0].id)}
                                                    alt=""
                                                    loading="lazy"
                                                    decoding="async"
                                                    referrerPolicy="no-referrer"
                                                    className="w-5 h-5 rounded-full object-cover border border-sky-200 shrink-0"
                                                  />
                                                )}
                                                <span className="text-xs font-black text-slate-800 truncate">
                                                  {gHeadline}
                                                </span>
                                              </div>
                                            </div>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      }

                      if (band.kind === "standalone_gacha") {
                        const first = band.gachas[0];
                        return (
                          <div
                            key={band.key}
                            className="rounded-2xl bg-amber-50/45 border border-amber-200/80 p-3 space-y-2"
                          >
                            <div className="flex flex-wrap items-center gap-2 px-0.5">
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-black">
                                単独ピックアップ期間
                              </span>
                              <span className="text-[11px] font-bold text-slate-500">
                                {formatJstDate(first.startAt).slice(5)} 〜{" "}
                                {formatJstDate(first.endAt).slice(5)}（{band.gachas.length}件）
                              </span>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                              {band.gachas.map((g) => {
                                const gImg = getSchedulePrimaryImage(g);
                                const gHeadline = getScheduleHeadline(g);
                                const gBadge = getGachaKindBadge(g.gachaKind, g.isRerun);
                                const isSel = selectedItem?.id === g.id;
                                return (
                                  <button
                                    key={g.id}
                                    type="button"
                                    onClick={() => selectScheduleItem(isSel ? null : g)}
                                    className={`text-left rounded-xl bg-white border p-2.5 transition flex gap-2.5 items-center cursor-pointer shadow-2xs ${
                                      isSel
                                        ? "border-[#00aeef] ring-2 ring-sky-200"
                                        : "border-amber-200/70 hover:border-amber-400"
                                    }`}
                                  >
                                    {gImg ? (
                                      /* eslint-disable-next-line @next/next/no-img-element */
                                      <img
                                        src={
                                          gImg.includes("/wiki/") ||
                                          gImg.startsWith("https://static.wikitide.net/")
                                            ? getFastThumbUrl(gImg, 240, 75)
                                            : gImg
                                        }
                                        alt=""
                                        referrerPolicy="no-referrer"
                                        loading="lazy"
                                        decoding="async"
                                        onError={(e) => {
                                          if (e.currentTarget.src !== gImg) {
                                            e.currentTarget.src = gImg;
                                          }
                                        }}
                                        className="w-24 aspect-[612/288] rounded-lg object-contain bg-slate-900/5 shrink-0 border border-amber-100"
                                      />
                                    ) : null}
                                    <div className="min-w-0 flex-1 space-y-1">
                                      <div className="flex flex-wrap items-center gap-1">
                                        <span
                                          className={`px-1.5 py-0.5 rounded-full border text-[9.5px] font-bold ${gBadge.className}`}
                                        >
                                          {gBadge.label}
                                        </span>
                                        <span className="text-[10.5px] font-semibold text-slate-500">
                                          {formatJstDate(g.startAt).slice(5)}〜
                                          {formatJstDate(g.endAt).slice(5)}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        {g.students?.[0] && (
                                          /* eslint-disable-next-line @next/next/no-img-element */
                                          <img
                                            src={getStudentIconUrl(g.students[0].id)}
                                            alt=""
                                            loading="lazy"
                                            decoding="async"
                                            referrerPolicy="no-referrer"
                                            className="w-5 h-5 rounded-full object-cover border border-amber-200 shrink-0"
                                          />
                                        )}
                                        <span className="text-xs font-black text-slate-800 truncate">
                                          {gHeadline}
                                        </span>
                                      </div>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      }

                      if (band.kind === "campaign_group") {
                        const isOpen = Boolean(expandedCampaignMonths[band.key]);
                        const liveCount = band.items.filter(
                          (c) => c.startAt <= nowUnix && c.endAt >= nowUnix
                        ).length;
                        return (
                          <div
                            key={band.key}
                            className="rounded-2xl bg-amber-50/45 border border-amber-200/80 overflow-hidden"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCampaignMonths((prev) => ({
                                  ...prev,
                                  [band.key]: !prev[band.key],
                                }))
                              }
                              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-amber-50/80 transition cursor-pointer"
                            >
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-black shrink-0">
                                  キャンペーン
                                </span>
                                <span className="text-xs font-black text-amber-950">
                                  {liveCount > 0 ? `開催中 ${liveCount}件 · ` : ""}全{band.items.length}件
                                </span>
                                {!isOpen && (
                                  <span className="text-[11px] font-semibold text-amber-800/75 truncate max-w-md">
                                    ({band.items.slice(0, 3).map((c) => c.title).join("・")}
                                    {band.items.length > 3 ? " 他" : ""})
                                  </span>
                                )}
                              </div>
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 shrink-0">
                                <span>{isOpen ? "折りたたむ" : "展開して見る"}</span>
                                {isOpen ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </span>
                            </button>

                            {isOpen && (
                              <div className="p-3 pt-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 border-t border-amber-200/60 bg-white/50">
                                {band.items.map((item) => {
                                  const meta = SCHEDULE_CATEGORY_META[item.category];
                                  const campTheme = getCampaignTheme(item.title, item.tag);
                                  const isSel = selectedItem?.id === item.id;
                                  return (
                                    <button
                                      key={item.id}
                                      type="button"
                                      onClick={() => selectScheduleItem(isSel ? null : item)}
                                      className={`text-left rounded-xl border p-2.5 transition flex gap-2.5 items-center cursor-pointer ${
                                        isSel
                                          ? "border-[#00aeef] ring-2 ring-sky-200 bg-white"
                                          : campTheme?.cardClass || "border-amber-200 bg-white hover:border-amber-400"
                                      }`}
                                    >
                                      {campTheme ? (
                                        <span className={`px-2 py-1 rounded-lg text-[10px] font-black shrink-0 ${campTheme.badgeClass}`}>
                                          {item.tag || "2倍"}
                                        </span>
                                      ) : (
                                        <span className={`w-2 h-8 rounded-full shrink-0 ${meta.dotColor}`} />
                                      )}
                                      <div className="min-w-0 flex-1 space-y-0.5">
                                        <div className="text-[10.5px] font-semibold text-slate-500">
                                          {formatJstDate(item.startAt).slice(5)} 〜 {formatJstDate(item.endAt).slice(5)}
                                        </div>
                                        <div className="text-xs font-black text-slate-800 truncate">
                                          {getScheduleHeadline(item)}
                                        </div>
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      }

                      // Standalone non-event row (総力戦 / 大決戦 / 制約解除 / 合火演 / マイ予定 / ゲーム外)
                      return (
                        <div
                          key={band.key}
                          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5"
                        >
                          {band.items.map((item) => {
                            const meta = SCHEDULE_CATEGORY_META[item.category];
                            const imgUrl = getSchedulePrimaryImage(item);
                            const headline = getScheduleHeadline(item);
                            const isSel = selectedItem?.id === item.id;
                            const campTheme =
                              item.category === "campaign"
                                ? getCampaignTheme(item.title, item.tag)
                                : null;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => selectScheduleItem(isSel ? null : item)}
                                className={`text-left rounded-2xl border p-3 transition flex gap-3 items-center cursor-pointer ${
                                  item.isPermanentAddition
                                    ? isSel
                                      ? "border-emerald-500 ring-2 ring-emerald-200 bg-emerald-50/70"
                                      : "border-emerald-200 bg-emerald-50/35 hover:bg-emerald-50/60"
                                    : campTheme
                                      ? isSel
                                        ? "border-[#00aeef] ring-2 ring-sky-200 bg-white"
                                        : campTheme.cardClass
                                      : isSel
                                        ? "border-[#00aeef] ring-2 ring-sky-200 bg-sky-50/25 hover:bg-white"
                                        : "border-sky-100 hover:border-sky-300 bg-sky-50/25 hover:bg-white"
                                }`}
                              >
                                {imgUrl ? (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={imgUrl}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                    loading="lazy"
                                    decoding="async"
                                    onError={(e) => {
                                      if (
                                        item.bannerUrl &&
                                        e.currentTarget.src !== item.bannerUrl
                                      ) {
                                        e.currentTarget.src = item.bannerUrl;
                                      }
                                    }}
                                    className="w-20 h-14 rounded-xl object-cover bg-sky-50 shrink-0 border border-sky-100"
                                  />
                                ) : campTheme ? (
                                  <span
                                    className={`px-2 py-1 rounded-lg text-[10.5px] font-black shrink-0 ${campTheme.badgeClass}`}
                                  >
                                    {item.tag || "2倍"}
                                  </span>
                                ) : (
                                  <div
                                    className={`w-2.5 h-12 rounded-full shrink-0 ${
                                      item.isPermanentAddition
                                        ? "bg-emerald-500"
                                        : meta.dotColor
                                    }`}
                                  />
                                )}
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {item.isPermanentAddition ? (
                                      <>
                                        <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black">
                                          {item.additionKind || "常設追加"}
                                        </span>
                                        <span className="text-[11px] font-bold text-emerald-700">
                                          📌 {formatJstDate(item.startAt).slice(5)}{" "}
                                          11:00〜 この日から追加！
                                        </span>
                                      </>
                                    ) : (
                                      <>
                                        <span
                                          className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${meta.pillBg} ${meta.pillText}`}
                                        >
                                          {meta.shortLabel}
                                        </span>
                                        <span className="text-[11px] font-semibold text-slate-500">
                                          {formatJstDate(item.startAt).slice(5)} 〜{" "}
                                          {formatJstDate(item.endAt).slice(5)}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                  <h4 className="text-xs sm:text-sm font-black text-slate-800 truncate">
                                    {headline}
                                  </h4>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

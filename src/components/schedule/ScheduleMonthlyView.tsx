"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Cake, CalendarCheck, ChevronDown, ChevronUp } from "lucide-react";
import type { ScheduleItem } from "@/types/schedule";
import { ScheduleCoverImage } from "@/components/schedule/ScheduleCoverImage";
import { getFastThumbUrl } from "@/lib/wikiImageUrl";
import {
  getMonthBirthdayGroups,
  type StudentBirthdayEntry,
} from "@/lib/birthdayHelpers";
import {
  formatJstDate,
  getCampaignTheme,
  getGachaKindBadge,
  getJstParts,
  getScheduleCategoryTier,
  getScheduleHeadline,
  getSchedulePrimaryImage,
  getStudentIconUrl,
  SCHEDULE_CATEGORY_META,
} from "@/lib/scheduleHelpers";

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
    const ordered = curStandalone.slice().reverse();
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

  // Remaining items in `year`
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

  // Group into months (12 -> 1), moving ended items below active items in current month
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

export interface ScheduleMonthlyViewProps {
  filteredItems: ScheduleItem[];
  availableYears: number[];
  timelineYear: number;
  setTimelineYear: (year: number) => void;
  todayYear: number;
  todayMonth: number;
  todayDay: number;
  nowUnix: number;
  showBirthdays: boolean;
  setShowBirthdays: React.Dispatch<React.SetStateAction<boolean>>;
  filteredBirthdays: StudentBirthdayEntry[];
  selectedItemId: string | null;
  selectScheduleItem: (item: ScheduleItem | null) => void;
}

export default function ScheduleMonthlyView({
  filteredItems,
  availableYears,
  timelineYear,
  setTimelineYear,
  todayYear,
  todayMonth,
  todayDay,
  nowUnix,
  showBirthdays,
  setShowBirthdays,
  filteredBirthdays,
  selectedItemId,
  selectScheduleItem,
}: ScheduleMonthlyViewProps) {
  const [expandedMonthBirthdayKey, setExpandedMonthBirthdayKey] = useState<string | null>(
    null
  );
  const [expandedCampaignMonths, setExpandedCampaignMonths] = useState<
    Record<string, boolean>
  >({});

  const monthlyCardGroups = useMemo(
    () => buildMonthlyCardBands(filteredItems, timelineYear, nowUnix),
    [filteredItems, timelineYear, nowUnix]
  );

  return (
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
          {timelineYear !== todayYear && (
            <button
              type="button"
              onClick={() => setTimelineYear(todayYear)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#00aeef] hover:bg-[#0284c7] text-white text-xs font-black shadow-2xs transition cursor-pointer"
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              今年に飛ぶ ({todayYear}年)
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
                          timelineYear === todayYear &&
                          monthNum === todayMonth &&
                          group.day === todayDay;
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
                      const evSelected = selectedItemId === ev.id;
                      return (
                        <div
                          key={band.key}
                          className="rounded-2xl bg-gradient-to-br from-[#dff1ff] via-[#eff8ff] to-[#e6f7ff] border border-sky-300/85 p-3 sm:p-3.5 space-y-2.5 shadow-2xs"
                        >
                          {/* イベント本体カード */}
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

                          {/* 連動ピックアップガチャ */}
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
                                      const isSel = selectedItemId === g.id;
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
                              const isSel = selectedItemId === g.id;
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
                                const isSel = selectedItemId === item.id;
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => selectScheduleItem(isSel ? null : item)}
                                    className={`text-left rounded-xl border p-2.5 transition flex gap-2.5 items-center cursor-pointer ${
                                      isSel
                                        ? "border-[#00aeef] ring-2 ring-sky-200 bg-white"
                                        : campTheme?.cardClass ||
                                          "border-amber-200 bg-white hover:border-amber-400"
                                    }`}
                                  >
                                    {campTheme ? (
                                      <span
                                        className={`px-2 py-1 rounded-lg text-[10px] font-black shrink-0 ${campTheme.badgeClass}`}
                                      >
                                        {item.tag || "2倍"}
                                      </span>
                                    ) : (
                                      <span
                                        className={`w-2 h-8 rounded-full shrink-0 ${meta.dotColor}`}
                                      />
                                    )}
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                      <div className="text-[10.5px] font-semibold text-slate-500">
                                        {formatJstDate(item.startAt).slice(5)} 〜{" "}
                                        {formatJstDate(item.endAt).slice(5)}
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

                    // Standalone non-event row
                    return (
                      <div
                        key={band.key}
                        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5"
                      >
                        {band.items.map((item) => {
                          const meta = SCHEDULE_CATEGORY_META[item.category];
                          const imgUrl = getSchedulePrimaryImage(item);
                          const headline = getScheduleHeadline(item);
                          const isSel = selectedItemId === item.id;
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
                                        📌 {formatJstDate(item.startAt).slice(5)} 11:00〜 この日から追加！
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
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Cake,
  ChevronRight,
  Globe,
  Sparkles,
  Tag,
} from "lucide-react";
import type { ScheduleItem } from "@/types/schedule";
import { ScheduleCoverImage } from "@/components/schedule/ScheduleCoverImage";
import {
  formatRemainingBadge,
  getGachaKindBadge,
  getScheduleHeadline,
  getSchedulePrimaryImage,
  getStudentIconUrl,
  SCHEDULE_CATEGORY_META,
} from "@/lib/scheduleHelpers";
import {
  formatDetailedCountdown,
  formatJstCompactDateTime,
  getUpcomingBirthdays,
  type StudentBirthdayEntry,
} from "@/lib/birthdayHelpers";

interface CurrentEventsDashboardProps {
  scheduleItems: ScheduleItem[];
  birthdays: StudentBirthdayEntry[];
}

function getArmorBadgeClass(armor: string): string {
  if (armor.includes("軽装備")) return "bg-rose-600/95 text-white border-rose-200/50";
  if (armor.includes("重装甲")) return "bg-amber-600/95 text-white border-amber-200/50";
  if (armor.includes("特殊装甲")) return "bg-sky-600/95 text-white border-sky-200/50";
  if (armor.includes("弾力装甲")) return "bg-violet-600/95 text-white border-violet-200/50";
  return "bg-slate-700/90 text-white border-white/30";
}

function getAttackBadgeClass(attack: string): string {
  if (attack.includes("爆発")) return "bg-rose-500/95 text-white border-rose-200/50";
  if (attack.includes("貫通")) return "bg-amber-500/95 text-slate-950 border-amber-200/60";
  if (attack.includes("神秘")) return "bg-sky-500/95 text-white border-sky-200/50";
  if (attack.includes("振動")) return "bg-violet-500/95 text-white border-violet-200/50";
  return "bg-slate-700/90 text-white border-white/30";
}

function formatShortPeriod(startAt: number, endAt: number): string {
  return `${formatJstCompactDateTime(startAt)} - ${formatJstCompactDateTime(endAt)}`;
}

export function CurrentEventsDashboard({
  scheduleItems,
  birthdays,
}: CurrentEventsDashboardProps) {
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [selectedEventIdx, setSelectedEventIdx] = useState<number>(0);
  const [selectedRaidIdx, setSelectedRaidIdx] = useState<number>(0);

  useEffect(() => {
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const nowSec = nowMs !== null ? Math.floor(nowMs / 1000) : null;

  const {
    featureEvents,
    eventsAreUpcoming,
    featureRaids,
    raidIsUpcoming,
    featureLimitBreak,
    limitBreakIsUpcoming,
    featureGachas,
    gachasAreUpcoming,
    featureCampaigns,
    campaignsAreUpcoming,
    activeOthers,
    upcomingBirthdays,
  } = useMemo(() => {
    if (nowSec === null) {
      return {
        featureEvents: [] as ScheduleItem[],
        eventsAreUpcoming: false,
        featureRaids: [] as ScheduleItem[],
        raidIsUpcoming: false,
        featureLimitBreak: null as ScheduleItem | null,
        limitBreakIsUpcoming: false,
        featureGachas: [] as ScheduleItem[],
        gachasAreUpcoming: false,
        featureCampaigns: [] as ScheduleItem[],
        campaignsAreUpcoming: false,
        activeOthers: [] as ScheduleItem[],
        upcomingBirthdays: [],
      };
    }

    const timed = scheduleItems.filter(
      (i) => i.category !== "external" && !i.isPermanentPool && !i.isPermanentAddition
    );

    const activeEvs = timed
      .filter((i) => i.category === "event" && i.startAt <= nowSec && i.endAt >= nowSec)
      .sort((a, b) => a.endAt - b.endAt || a.id.localeCompare(b.id));
    const upcomingEvs = timed
      .filter((i) => i.category === "event" && i.startAt > nowSec)
      .sort((a, b) => a.startAt - b.startAt || a.id.localeCompare(b.id));

    const chosenEvents = activeEvs.length > 0 ? activeEvs : upcomingEvs.slice(0, 2);
    const evUpcoming = activeEvs.length === 0 && upcomingEvs.length > 0;

    // 総力戦 / 大決戦 / 合同火力演習（現在開催中を優先、なければ直近の開催予定を表示）
    const raidFilter = (i: ScheduleItem) =>
      i.category === "total_assault" ||
      i.category === "grand_assault" ||
      i.category === "jfd";
    const raidOrderRank = (c: string) =>
      c === "total_assault" ? 0 : c === "grand_assault" ? 1 : 2;
    const activeRaids = timed
      .filter((i) => raidFilter(i) && i.startAt <= nowSec && i.endAt >= nowSec)
      .sort(
        (a, b) =>
          raidOrderRank(a.category) - raidOrderRank(b.category) ||
          a.endAt - b.endAt ||
          a.id.localeCompare(b.id)
      );
    const upcomingRaids = timed
      .filter((i) => raidFilter(i) && i.startAt > nowSec)
      .sort((a, b) => a.startAt - b.startAt || raidOrderRank(a.category) - raidOrderRank(b.category) || a.id.localeCompare(b.id));

    const chosenRaids =
      activeRaids.length > 0
        ? activeRaids
        : upcomingRaids.length > 0
          ? [upcomingRaids[0]]
          : [];
    const raidUpcoming = activeRaids.length === 0 && chosenRaids.length > 0;

    // 制約解除決戦
    const activeLbs = timed
      .filter((i) => i.category === "limit_break" && i.startAt <= nowSec && i.endAt >= nowSec)
      .sort((a, b) => a.endAt - b.endAt || a.id.localeCompare(b.id));
    const upcomingLbs = timed
      .filter((i) => i.category === "limit_break" && i.startAt > nowSec)
      .sort((a, b) => a.startAt - b.startAt || a.id.localeCompare(b.id));

    const chosenLb = activeLbs[0] ?? upcomingLbs[0] ?? null;
    const lbUpcoming = activeLbs.length === 0 && Boolean(chosenLb);

    // 開催中のピックアップ募集
    const activeGachas = timed
      .filter((i) => i.category === "gacha" && i.startAt <= nowSec && i.endAt >= nowSec)
      .sort((a, b) => b.startAt - a.startAt || a.endAt - b.endAt || a.id.localeCompare(b.id));
    const upcomingGachas = timed
      .filter((i) => i.category === "gacha" && i.startAt > nowSec)
      .sort((a, b) => a.startAt - b.startAt || a.id.localeCompare(b.id));

    const chosenGachas = activeGachas.length > 0 ? activeGachas : upcomingGachas.slice(0, 3);
    const gachaUpcoming = activeGachas.length === 0 && upcomingGachas.length > 0;

    // 開催中キャンペーン（ドロップ量2倍・先生経験値2倍 等）
    const activeCamps = timed
      .filter((i) => i.category === "campaign" && i.startAt <= nowSec && i.endAt >= nowSec)
      .sort((a, b) => a.endAt - b.endAt || a.id.localeCompare(b.id));
    const upcomingCamps = timed
      .filter(
        (i) =>
          i.category === "campaign" &&
          i.startAt > nowSec &&
          i.startAt <= nowSec + 7 * 86400
      )
      .sort((a, b) => a.startAt - b.startAt || a.id.localeCompare(b.id));

    const chosenCamps =
      activeCamps.length > 0 ? activeCamps : upcomingCamps.slice(0, 2);
    const campUpcoming = activeCamps.length === 0 && upcomingCamps.length > 0;

    // その他の開催中コンテンツ（戦術対抗戦・マイ予定など）
    const others = timed
      .filter(
        (i) =>
          i.category !== "event" &&
          i.category !== "gacha" &&
          i.category !== "total_assault" &&
          i.category !== "grand_assault" &&
          i.category !== "jfd" &&
          i.category !== "limit_break" &&
          i.category !== "campaign" &&
          i.startAt <= nowSec &&
          i.endAt >= nowSec
      )
      .sort((a, b) => a.endAt - b.endAt || a.id.localeCompare(b.id));

    const upcomingBdays = getUpcomingBirthdays(birthdays, nowSec, 14);

    return {
      featureEvents: chosenEvents,
      eventsAreUpcoming: evUpcoming,
      featureRaids: chosenRaids,
      raidIsUpcoming: raidUpcoming,
      featureLimitBreak: chosenLb,
      limitBreakIsUpcoming: lbUpcoming,
      featureGachas: chosenGachas,
      gachasAreUpcoming: gachaUpcoming,
      featureCampaigns: chosenCamps,
      campaignsAreUpcoming: campUpcoming,
      activeOthers: others,
      upcomingBirthdays: upcomingBdays,
    };
  }, [scheduleItems, birthdays, nowSec]);

  const safeEventIdx =
    featureEvents.length > 0 ? Math.min(selectedEventIdx, featureEvents.length - 1) : 0;
  const activeEvent = featureEvents[safeEventIdx] ?? null;

  const safeRaidIdx =
    featureRaids.length > 0 ? Math.min(selectedRaidIdx, featureRaids.length - 1) : 0;
  const activeRaid = featureRaids[safeRaidIdx] ?? null;

  const renderFeatureCard = ({
    slotLabel,
    item,
    isUpcoming,
    href,
    isBossCard,
    headerExtra,
  }: {
    slotLabel: string;
    item: ScheduleItem | null;
    isUpcoming: boolean;
    href: string;
    isBossCard?: boolean;
    headerExtra?: React.ReactNode;
  }) => {
    if (!item || nowSec === null) {
      return (
        <div className="rounded-2xl border border-sky-200/70 bg-slate-50/70 p-4 flex flex-col items-center justify-center text-center min-h-[210px]">
          <div className="text-sm font-black text-[#163a63] mb-1.5">{slotLabel}</div>
          <p className="text-xs text-slate-400">
            {nowSec === null ? "読み込み中..." : "現在開催・予定中の期間はありません"}
          </p>
        </div>
      );
    }

    const countdown = formatDetailedCountdown(item.startAt, item.endAt, nowSec);
    const hasImg = Boolean(getSchedulePrimaryImage(item));
    const displayTitle =
      item.category === "jfd"
        ? item.season
          ? `第${item.season}回: ${item.title.replace(/^合同火力演習[・]/, "")}`
          : item.title
        : isBossCard
          ? item.season && item.bossName
            ? `シーズン${item.season}: ${item.bossName}`
            : item.bossName || item.title
          : item.isRerun
            ? item.title.replace(/（復刻）$/, "")
            : item.title;

    const armorParts = item.armorType
      ? item.armorType
          .split(/[\/・]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    return (
      <div className="group rounded-2xl border border-sky-200/80 hover:border-[#00aeef] bg-slate-50/80 hover:bg-white p-3.5 shadow-2xs hover:shadow-md transition flex flex-col items-center text-center">
        {/* Card header */}
        <div className="w-full flex items-center justify-center gap-1.5 min-h-[24px] relative">
          <h3 className="text-sm sm:text-[15px] font-black text-[#163a63] tracking-tight">
            {slotLabel}
          </h3>
          {item.isRerun && !isBossCard && (
            <span className="px-1.5 py-0.5 rounded-md bg-sky-100 text-[#0284c7] border border-sky-200 text-[10px] font-black leading-none">
              復刻
            </span>
          )}
          {isUpcoming && (
            <span className="px-1.5 py-0.5 rounded-md bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10px] font-black leading-none">
              次回予定
            </span>
          )}
          {headerExtra}
        </div>

        {/* Clickable banner & timestamps */}
        <Link href={href} className="w-full flex flex-col items-center mt-2.5 flex-1">
          <div className="w-full aspect-[16/9] rounded-xl overflow-hidden relative bg-slate-800 border border-sky-200/70 shadow-2xs">
            {hasImg ? (
              <ScheduleCoverImage
                item={item}
                imgClassName="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                logoPaddingClass="p-2 pb-7"
                alt={displayTitle}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-sky-100 to-cyan-50 text-sky-700 text-xs font-black px-3">
                {slotLabel}
              </div>
            )}

            {/* Boss attribute & terrain pills (matching reference card badges cleanly) */}
            {isBossCard && (item.attackType || armorParts.length > 0 || item.terrain) && (
              <div className="absolute top-2 left-2 right-2 flex flex-wrap items-center gap-1 pointer-events-none">
                {item.terrain && (
                  <span className="px-1.5 py-0.5 rounded-md bg-slate-900/75 text-white border border-white/25 text-[10px] font-black leading-none shadow-2xs">
                    {item.terrain}
                  </span>
                )}
                {item.attackType && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md border text-[10px] font-black leading-none shadow-2xs ${getAttackBadgeClass(
                      item.attackType
                    )}`}
                  >
                    攻:{item.attackType}
                  </span>
                )}
                {armorParts.map((armor) => (
                  <span
                    key={armor}
                    className={`px-1.5 py-0.5 rounded-md border text-[10px] font-black leading-none shadow-2xs ${getArmorBadgeClass(
                      armor
                    )}`}
                  >
                    {armor}
                  </span>
                ))}
              </div>
            )}

            {/* Frosted bottom title overlay */}
            <div className="absolute inset-x-0 bottom-0 bg-white/90 backdrop-blur-[2px] px-2.5 py-1.5 border-t border-sky-100/80 text-slate-900 text-[11.5px] sm:text-xs font-black leading-snug line-clamp-1">
              {displayTitle}
            </div>
          </div>

          <div className="text-[11px] font-semibold text-slate-600 tabular-nums mt-2.5">
            {formatShortPeriod(item.startAt, item.endAt)}
          </div>
          <div
            className={`text-xs sm:text-[13px] font-black mt-0.5 tabular-nums ${
              countdown.isEndingSoon
                ? "text-rose-600"
                : countdown.status === "soon"
                  ? "text-[#0284c7]"
                  : "text-slate-900"
            }`}
          >
            {countdown.text}
          </div>
        </Link>
      </div>
    );
  };

  return (
    <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-[0_2px_12px_-3px_rgba(14,165,233,0.1)] space-y-5">
      {/* Top Centered Header (Japan / JST only) */}
      <div className="relative flex flex-col items-center text-center gap-1.5">
        <div className="flex items-center justify-center gap-2">
          <Globe className="w-5 h-5 text-[#163a63]" />
          <h2 className="text-base sm:text-lg font-black text-[#163a63] tracking-tight">
            現在のイベント
          </h2>
        </div>

        {/* Quick actions anchored unobtrusively on right on desktop */}
        <div className="flex items-center gap-3 text-xs font-bold md:absolute md:right-0 md:top-0.5">
          <Link href="/events?view=gacha" className="text-amber-600 hover:underline">
            ガチャ履歴
          </Link>
          <Link
            href="/events?view=calendar"
            className="text-[#0284c7] hover:underline flex items-center gap-0.5"
          >
            予定表を開く
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Primary 3-Card Row: イベント | 総力戦 or 大決戦 | 制約解除決戦 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {renderFeatureCard({
          slotLabel: "イベント",
          item: activeEvent,
          isUpcoming: eventsAreUpcoming,
          href: activeEvent?.eventSchaleId
            ? `/events?eventId=${activeEvent.eventSchaleId}`
            : "/events?view=calendar",
          headerExtra:
            featureEvents.length > 1 ? (
              <div className="inline-flex items-center gap-1 ml-1">
                {featureEvents.map((ev, idx) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setSelectedEventIdx(idx)}
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black transition cursor-pointer ${
                      idx === safeEventIdx
                        ? "bg-[#00aeef] text-white"
                        : "bg-white border border-sky-200 text-sky-700 hover:bg-sky-50"
                    }`}
                  >
                    #{idx + 1}
                  </button>
                ))}
              </div>
            ) : null,
        })}

        {renderFeatureCard({
          slotLabel:
            activeRaid?.category === "total_assault"
              ? "総力戦"
              : activeRaid?.category === "grand_assault"
                ? "大決戦"
                : activeRaid?.category === "jfd"
                  ? "合同火力演習"
                  : "総力戦・大決戦・合火演",
          item: activeRaid,
          isUpcoming: raidIsUpcoming,
          href: "/events?view=calendar",
          isBossCard: activeRaid ? activeRaid.category !== "jfd" : true,
          headerExtra:
            featureRaids.length > 1 ? (
              <div className="inline-flex items-center gap-1 ml-1">
                {featureRaids.map((raid, idx) => (
                  <button
                    key={raid.id}
                    type="button"
                    onClick={() => setSelectedRaidIdx(idx)}
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black transition cursor-pointer ${
                      idx === safeRaidIdx
                        ? "bg-[#00aeef] text-white"
                        : "bg-white border border-sky-200 text-sky-700 hover:bg-sky-50"
                    }`}
                  >
                    #{idx + 1}
                  </button>
                ))}
              </div>
            ) : null,
        })}

        {renderFeatureCard({
          slotLabel: "制約解除決戦",
          item: featureLimitBreak,
          isUpcoming: limitBreakIsUpcoming,
          href: "/events?view=calendar",
          isBossCard: true,
        })}
      </div>

      {/* Active Campaigns Strip (ドロップ量2倍・先生経験値2倍 等) */}
      {featureCampaigns.length > 0 && nowSec !== null && (
        <div className="pt-3 border-t border-sky-100 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-teal-600" />
              <h3 className="text-xs sm:text-sm font-black text-[#163a63]">
                {campaignsAreUpcoming
                  ? "近日開始予定のキャンペーン"
                  : "開催中のキャンペーン"}
              </h3>
              {campaignsAreUpcoming && (
                <span className="px-1.5 py-0.5 rounded-md bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10px] font-black leading-none">
                  次回予定
                </span>
              )}
            </div>
            <Link
              href="/events?view=calendar"
              className="text-[11px] font-bold text-[#0284c7] hover:underline flex items-center gap-0.5"
            >
              キャンペーン予定を見る
              <ChevronRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {featureCampaigns.map((camp) => {
              const countdown = formatDetailedCountdown(
                camp.startAt,
                camp.endAt,
                nowSec
              );
              const isTriple = camp.tag === "3倍" || camp.title.includes("3倍");
              return (
                <Link
                  key={camp.id}
                  href="/events?view=calendar"
                  className="group inline-flex flex-wrap sm:flex-nowrap items-center gap-2 px-3 py-2 rounded-xl border border-teal-200/80 hover:border-[#00aeef] bg-teal-50/45 hover:bg-white shadow-2xs transition"
                >
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10.5px] font-black leading-none shrink-0 ${
                      isTriple
                        ? "bg-amber-500 text-white"
                        : "bg-teal-600 text-white"
                    }`}
                  >
                    {camp.tag || "2倍"}
                  </span>
                  <span className="text-xs font-black text-slate-800 group-hover:text-[#0284c7]">
                    {camp.title}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                    {formatJstCompactDateTime(camp.startAt).replace(" JST", "")} -{" "}
                    {formatJstCompactDateTime(camp.endAt).replace(" JST", "")}
                  </span>
                  <span
                    className={`text-[11px] font-black tabular-nums ${
                      countdown.isEndingSoon
                        ? "text-rose-600"
                        : countdown.status === "soon"
                          ? "text-[#0284c7]"
                          : "text-teal-700"
                    }`}
                  >
                    ({countdown.text})
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Pickup Gachas Section */}
      {featureGachas.length > 0 && nowSec !== null && (
        <div className="pt-4 border-t border-sky-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <h3 className="text-xs sm:text-sm font-black text-[#163a63]">
                {gachasAreUpcoming
                  ? "近日開始予定のピックアップ募集"
                  : "開催中のピックアップ募集"}
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-black">
                {featureGachas.length}件
              </span>
            </div>
            <Link
              href="/events?view=gacha"
              className="text-xs font-bold text-amber-600 hover:underline flex items-center gap-0.5"
            >
              全ガチャ・復刻予測を見る
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div
            className={
              featureGachas.length === 1
                ? "grid grid-cols-1 max-w-md mx-auto gap-3"
                : featureGachas.length === 2
                  ? "grid grid-cols-1 sm:grid-cols-2 gap-3"
                  : featureGachas.length === 4
                    ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
                    : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
            }
          >
            {featureGachas.map((item) => {
              const badge = getGachaKindBadge(item.gachaKind, item.isRerun, item.title);
              const rem = formatRemainingBadge(item.startAt, item.endAt, nowSec);
              const countdown = formatDetailedCountdown(item.startAt, item.endAt, nowSec);
              const headline = getScheduleHeadline(item);
              const imgUrl = getSchedulePrimaryImage(item);

              return (
                <Link
                  key={item.id}
                  href="/events?view=gacha"
                  className="group rounded-xl border border-sky-200/80 hover:border-[#00aeef] bg-slate-50/70 hover:bg-white overflow-hidden shadow-2xs hover:shadow-md transition flex flex-col"
                >
                  <div className="relative h-24 bg-gradient-to-r from-amber-50 to-sky-50 overflow-hidden">
                    {imgUrl ? (
                      <ScheduleCoverImage
                        item={item}
                        imgClassName="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        logoPaddingClass="p-1.5"
                        alt={headline}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs font-bold text-amber-700">
                        ピックアップ募集
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900/30 via-transparent to-transparent" />
                    <span
                      className={`absolute top-2 left-2 px-2 py-0.5 rounded-full border text-[10px] font-black shadow-2xs ${badge.className}`}
                    >
                      {badge.label}
                    </span>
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

                  <div className="px-3 py-2.5 flex items-center gap-2.5 flex-1">
                    {item.students && item.students.length > 0 && (
                      <div className="flex items-center -space-x-1.5 shrink-0">
                        {item.students.slice(0, 2).map((st) => (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            key={st.id}
                            src={getStudentIconUrl(st.id)}
                            alt={st.name}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover border-2 border-white bg-white shadow-2xs"
                          />
                        ))}
                      </div>
                    )}
                    <div className="min-w-0 flex-1 text-left">
                      <div className="text-xs font-black text-slate-900 truncate">
                        {headline}
                      </div>
                      <div className="text-[10.5px] font-semibold text-slate-600 tabular-nums mt-0.5 truncate">
                        {formatShortPeriod(item.startAt, item.endAt)}
                      </div>
                      <div
                        className={`text-[11px] font-black tabular-nums mt-0.5 ${
                          countdown.isEndingSoon ? "text-rose-600" : "text-slate-800"
                        }`}
                      >
                        {countdown.text}
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Other Active Contents (合同火力演習 / 戦術対抗戦 / マイ予定 等) */}
      {activeOthers.length > 0 && (
        <div className="pt-3 border-t border-sky-100 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-black text-slate-600 shrink-0">
            その他の開催中コンテンツ：
          </span>
          {activeOthers.map((sub) => {
            const meta = SCHEDULE_CATEGORY_META[sub.category];
            return (
              <Link
                key={sub.id}
                href="/events?view=calendar"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-slate-200 hover:border-[#00aeef] bg-slate-50/70 hover:bg-sky-50 text-[11px] font-bold text-slate-700 transition"
              >
                <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
                <span className="truncate max-w-[200px]">
                  {getScheduleHeadline(sub)}
                </span>
                <span className="text-[10px] text-slate-500 tabular-nums">
                  〜{formatJstCompactDateTime(sub.endAt).replace(" JST", "")}
                </span>
              </Link>
            );
          })}
        </div>
      )}

      {/* Upcoming Birthdays Section */}
      {upcomingBirthdays.length > 0 && (
        <div className="pt-4 border-t border-sky-100 space-y-3">
          <div className="flex items-center justify-center gap-2">
            <Cake className="w-4 h-4 text-[#ec4899]" />
            <h3 className="text-sm sm:text-base font-black text-[#163a63] tracking-tight">
              近日中の誕生日
            </h3>
          </div>

          <div className="rounded-2xl bg-slate-50/80 border border-sky-200/75 px-4 py-4 flex flex-wrap items-start justify-center gap-3.5 sm:gap-5">
            {upcomingBirthdays.map((entry) => {
              const isToday = entry.daysUntil === 0;
              return (
                <Link
                  key={entry.id}
                  href={`/students?id=${entry.id}`}
                  title={`${entry.name}（${entry.month}月${entry.day}日・${
                    isToday ? "今日がお誕生日！" : `${entry.daysUntil}日後`
                  }）`}
                  className="group flex flex-col items-center w-16 sm:w-[72px]"
                >
                  <div
                    className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full overflow-hidden bg-white shadow-xs transition-transform duration-200 group-hover:scale-105 ${
                      isToday
                        ? "ring-2 ring-[#f58a9b] ring-offset-2"
                        : "ring-2 ring-white group-hover:ring-[#00aeef]"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getStudentIconUrl(entry.id)}
                      alt={entry.name}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <span
                    className={`mt-2 px-2.5 py-0.5 rounded-full text-[11px] font-black tabular-nums leading-tight transition ${
                      isToday
                        ? "bg-[#f58a9b] text-white shadow-2xs"
                        : "bg-white border border-sky-200/80 text-slate-800 shadow-2xs group-hover:border-[#00aeef] group-hover:text-[#0284c7]"
                    }`}
                  >
                    {isToday ? `🎉 ${entry.mmdd}` : entry.mmdd}
                  </span>

                  <span className="mt-1 text-[10.5px] font-bold text-slate-600 group-hover:text-[#0284c7] truncate max-w-full text-center">
                    {entry.name}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

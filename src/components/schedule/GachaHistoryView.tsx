"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpDown,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import type {
  ScheduleItem,
  StudentGachaHistorySummary,
} from "@/types/schedule";
import { includesHiragana } from "@/lib/searchQueryParser";
import {
  buildStudentGachaHistory,
  formatJstDate,
  getGachaKindBadge,
  getJstParts,
  getScheduleHeadline,
  getSchedulePrimaryImage,
  getStudentIconUrl,
  isNonPickupPoolBanner,
} from "@/lib/scheduleHelpers";
import { getFastThumbUrl } from "@/lib/wikiImageUrl";
import { toR2AssetUrl } from "@/lib/r2Assets";

interface GachaHistoryViewProps {
  gachaItems: ScheduleItem[];
  onOpenEventArchive?: (eventSchaleId: number) => void;
}

type GachaSubView = "banners" | "students";
type BannerTypeFilter =
  | "all"
  | "limited"
  | "fes"
  | "pickup"
  | "rerun"
  | "archive_encore";
type StudentScopeFilter =
  | "all"
  | "limited"
  | "fes"
  | "long_wait"
  | "hard_drop"
  | "expert_permit";
type StudentSortBy = "wait" | "recent" | "count" | "name";
type SortOrder = "asc" | "desc";

function hasCoinExchange(st: StudentGachaHistorySummary): boolean {
  return Boolean(st.shops?.some((s) => s.includes("コイン")));
}

const SHOP_BADGE_STYLES: Record<string, string> = {
  総力戦コイン: "bg-violet-50 text-violet-700 border-violet-200",
  レア総力戦コイン: "bg-purple-50 text-purple-700 border-purple-200",
  大決戦コイン: "bg-teal-50 text-teal-700 border-teal-200",
  レア大決戦コイン: "bg-emerald-50 text-emerald-700 border-emerald-200",
  戦術対抗戦コイン: "bg-orange-50 text-orange-700 border-orange-200",
  合同火力演習コイン: "bg-cyan-50 text-cyan-700 border-cyan-200",
  熟達証書: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200",
};

const PAGE_SIZE = 42;

export default function GachaHistoryView({
  gachaItems,
  onOpenEventArchive,
}: GachaHistoryViewProps) {
  const nowUnix = Math.floor(Date.now() / 1000);

  const [subView, setSubView] = useState<GachaSubView>("banners");
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<BannerTypeFilter>("all");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [bannerSortOrder, setBannerSortOrder] = useState<SortOrder>("desc");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Student Tracker states
  const [studentScope, setStudentScope] = useState<StudentScopeFilter>("all");
  const [showArchiveEncore, setShowArchiveEncore] = useState(false);
  const [showCoinExchange, setShowCoinExchange] = useState(false);
  const [studentSort, setStudentSort] = useState<StudentSortBy>("wait");
  const [studentSortOrder, setStudentSortOrder] = useState<SortOrder>("desc");
  const [expandedStudentId, setExpandedStudentId] = useState<number | null>(
    null
  );

  const years = useMemo(() => {
    const ys = new Set<number>();
    for (const g of gachaItems) {
      ys.add(getJstParts(g.startAt).year);
    }
    return [...ys].sort((a, b) => b - a);
  }, [gachaItems]);

  const normalBannerCount = useMemo(
    () => gachaItems.filter((g) => !isNonPickupPoolBanner(g)).length,
    [gachaItems]
  );

  const filteredBanners = useMemo(() => {
    const q = searchQuery.trim();
    const list = gachaItems.filter((g) => {
      const isSpecialPool = isNonPickupPoolBanner(g);
      if (typeFilter === "archive_encore") {
        if (!isSpecialPool) return false;
      } else {
        if (isSpecialPool) return false;
      }
      if (yearFilter !== "all") {
        if (String(getJstParts(g.startAt).year) !== yearFilter) return false;
      }
      if (typeFilter === "limited") {
        if (g.gachaKind !== "limited") return false;
      } else if (typeFilter === "fes") {
        if (g.gachaKind !== "fes") return false;
      } else if (typeFilter === "pickup") {
        if (g.gachaKind !== "pickup") return false;
      } else if (typeFilter === "rerun") {
        if (!g.isRerun) return false;
      }
      if (!q) return true;
      const studentsText = (g.students || []).map((s) => s.name).join(" ");
      return includesHiragana(
        `${g.title} ${g.subTitle || ""} ${studentsText} ${g.tag || ""} ${g.notes || ""}`,
        q
      );
    });
    list.sort((a, b) =>
      bannerSortOrder === "desc" ? b.startAt - a.startAt : a.startAt - b.startAt
    );
    return list;
  }, [gachaItems, searchQuery, typeFilter, yearFilter, bannerSortOrder]);

  const studentHistories = useMemo<StudentGachaHistorySummary[]>(
    () => buildStudentGachaHistory(gachaItems),
    [gachaItems]
  );

  const activeTrackedStudentCount = useMemo(
    () =>
      studentHistories.filter(
        (st) =>
          (showArchiveEncore || (!st.isArchivePool && !st.isEncorePool)) &&
          (showCoinExchange || !hasCoinExchange(st))
      ).length,
    [studentHistories, showArchiveEncore, showCoinExchange]
  );

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim();
    const list = studentHistories.filter((st) => {
      if (!showArchiveEncore && (st.isArchivePool || st.isEncorePool)) {
        return false;
      }
      if (!showCoinExchange && hasCoinExchange(st)) {
        return false;
      }
      if (studentScope === "limited" && !st.isLimitedGroup) return false;
      if (studentScope === "fes" && !st.isFesGroup) return false;
      if (studentScope === "long_wait") {
        const elapsedDays = Math.floor((nowUnix - st.latestEndAt) / 86400);
        if (elapsedDays < 365) return false;
      } else if (studentScope === "hard_drop") {
        if (!st.hardStages?.length) return false;
      } else if (studentScope === "expert_permit") {
        if (!st.shops?.includes("熟達証書")) return false;
      }
      if (!q) return true;
      const elephText = [
        ...(st.hardStages || []),
        st.hardStages?.length ? "ハード報酬 hard" : "",
        ...(st.shops || []),
        st.isArchivePool ? "アーカイブ募集" : "",
        st.isEncorePool ? "アンコール募集" : "",
      ].join(" ");
      return includesHiragana(
        `${st.name} ${st.school} ${st.latestBannerName} ${elephText}`,
        q
      );
    });

    const dir = studentSortOrder === "asc" ? 1 : -1;
    list.sort((a, b) => {
      if (studentSort === "wait") {
        // Note: smaller latestEndAt means longer wait (larger elapsedDays)
        return (b.latestEndAt - a.latestEndAt) * dir;
      }
      if (studentSort === "recent") {
        return (a.latestStartAt - b.latestStartAt) * dir;
      }
      if (studentSort === "count") {
        return (
          (a.totalPickups - b.totalPickups) * dir ||
          (a.latestStartAt - b.latestStartAt) * dir
        );
      }
      return a.name.localeCompare(b.name, "ja") * dir;
    });

    return list;
  }, [
    studentHistories,
    studentScope,
    showArchiveEncore,
    showCoinExchange,
    studentSort,
    studentSortOrder,
    searchQuery,
    nowUnix,
  ]);

  const visibleBanners = filteredBanners.slice(0, visibleCount);
  const visibleStudents = filteredStudents.slice(0, visibleCount);
  const listSentinelRef = useRef<HTMLDivElement | null>(null);
  const activeTotalCount =
    subView === "banners" ? filteredBanners.length : filteredStudents.length;

  useEffect(() => {
    const el = listSentinelRef.current;
    if (!el || visibleCount >= activeTotalCount) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleCount((c) => Math.min(c + PAGE_SIZE, activeTotalCount));
        }
      },
      { rootMargin: "400px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [subView, visibleCount, activeTotalCount]);

  return (
    <div className="space-y-4">
      {/* Top Filter & Sub-Mode Header */}
      <section className="bg-white rounded-2xl border border-sky-200/80 p-3 sm:p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex bg-sky-50/90 border border-sky-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setSubView("banners");
                setVisibleCount(PAGE_SIZE);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                subView === "banners"
                  ? "bg-white text-sky-900 shadow-2xs"
                  : "text-slate-600 hover:text-sky-800"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              バナー履歴 ({normalBannerCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setSubView("students");
                setVisibleCount(PAGE_SIZE);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                subView === "students"
                  ? "bg-white text-sky-900 shadow-2xs"
                  : "text-slate-600 hover:text-sky-800"
              }`}
            >
              <Users className="w-3.5 h-3.5 text-[#00aeef]" />
              生徒別・復刻経過日数 ({activeTrackedStudentCount})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleCount(PAGE_SIZE);
                }}
                placeholder="生徒名・ステージ・コイン・バナーで検索..."
                className="w-full pl-8 pr-7 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {subView === "banners" ? (
              <div className="flex items-center gap-1.5">
                <select
                  value={yearFilter}
                  onChange={(e) => {
                    setYearFilter(e.target.value);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <option value="all">全期間 (2021〜)</option>
                  {years.map((y) => (
                    <option key={y} value={String(y)}>
                      {y}年
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setBannerSortOrder((o) => (o === "desc" ? "asc" : "desc"))
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-sky-50 border border-slate-200 text-xs font-bold text-slate-700 inline-flex items-center gap-1 transition cursor-pointer"
                  title="開催日の昇順・降順を切り替え"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-[#00aeef]" />
                  {bannerSortOrder === "desc" ? "降順" : "昇順"}
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <select
                  value={studentSort}
                  onChange={(e) => {
                    const next = e.target.value as StudentSortBy;
                    setStudentSort(next);
                    if (next === "name") setStudentSortOrder("asc");
                    else if (studentSort === "name") setStudentSortOrder("desc");
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <option value="wait">未復刻・経過日数順</option>
                  <option value="recent">直近開催日順</option>
                  <option value="count">ピックアップ回数順</option>
                  <option value="name">50音順</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setStudentSortOrder((o) => (o === "desc" ? "asc" : "desc"))
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-sky-50 border border-slate-200 text-xs font-bold text-slate-700 inline-flex items-center gap-1 transition cursor-pointer"
                  title="昇順・降順を切り替え"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-[#00aeef]" />
                  {studentSortOrder === "desc" ? "降順" : "昇順"}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Sub-Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-sky-100">
          {subView === "banners" ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["all", "すべて（PUのみ）"],
                  ["limited", "期間限定"],
                  ["fes", "周年フェス"],
                  ["pickup", "恒常PU"],
                  ["rerun", "復刻のみ"],
                  ["archive_encore", "アーカイブ・アンコール（PU外）"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setTypeFilter((prev) =>
                      key !== "all" && prev === key ? "all" : key
                    );
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                    typeFilter === key
                      ? "bg-[#00aeef] text-white shadow-2xs"
                      : "bg-sky-50 text-sky-800 hover:bg-sky-100"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["all", "すべての生徒"],
                  ["limited", "限定・フェスのみ"],
                  ["fes", "周年フェスのみ"],
                  ["long_wait", "1年以上未復刻 (365日+)"],
                  ["hard_drop", "ハード報酬あり"],
                  ["expert_permit", "熟達証書あり"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setStudentScope((prev) =>
                      key !== "all" && prev === key ? "all" : key
                    );
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                    studentScope === key
                      ? "bg-[#00aeef] text-white shadow-2xs"
                      : "bg-sky-50 text-sky-800 hover:bg-sky-100"
                  }`}
                >
                  {label}
                </button>
              ))}

              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50/80 border border-amber-200/90 text-[11px] font-bold text-amber-900 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showArchiveEncore}
                  onChange={(e) => {
                    setShowArchiveEncore(e.target.checked);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className="accent-[#00aeef] w-3.5 h-3.5 cursor-pointer"
                />
                <span>アーカイブ・アンコール募集の生徒も表示</span>
              </label>

              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-violet-50/80 border border-violet-200/90 text-[11px] font-bold text-violet-900 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showCoinExchange}
                  onChange={(e) => {
                    setShowCoinExchange(e.target.checked);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className="accent-[#00aeef] w-3.5 h-3.5 cursor-pointer"
                />
                <span>コイン交換ありの生徒も表示</span>
              </label>
            </div>
          )}

          <span className="text-[11px] font-bold text-slate-500">
            該当{" "}
            {subView === "banners"
              ? filteredBanners.length
              : filteredStudents.length}{" "}
            件
          </span>
        </div>
      </section>

      {/* Main Content Grid */}
      {subView === "banners" ? (
        <>
          {visibleBanners.length === 0 ? (
            <div className="bg-white rounded-2xl border border-sky-200/80 p-10 text-center text-xs text-slate-400">
              条件に一致するピックアップ募集が見つかりませんでした。
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {visibleBanners.map((g) => {
                const badge = getGachaKindBadge(
                  g.gachaKind,
                  g.isRerun,
                  g.title
                );
                const isLive = g.startAt <= nowUnix && g.endAt >= nowUnix;
                const coverUrl = getSchedulePrimaryImage(g);
                const headline = getScheduleHeadline(g);
                return (
                  <article
                    key={`${g.id}-${g.startAt}`}
                    className="bg-white rounded-2xl border border-sky-200/80 overflow-hidden shadow-2xs hover:shadow-md hover:border-[#00aeef] transition flex flex-col"
                  >
                    {coverUrl ? (
                      <div className="relative h-32 bg-sky-950/80 overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={
                            coverUrl.includes("/wiki/") ||
                            coverUrl.startsWith("https://static.wikitide.net/")
                              ? getFastThumbUrl(coverUrl, 360, 75)
                              : coverUrl
                          }
                          alt={headline}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            if (e.currentTarget.src !== coverUrl) {
                              e.currentTarget.src = coverUrl;
                            }
                          }}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-transparent" />
                        <div className="absolute top-2 left-2 flex items-center gap-1">
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-black shadow-2xs ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          {isLive && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black">
                              開催中
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="px-3.5 pt-3 flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-black ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        {isLive && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black">
                            開催中
                          </span>
                        )}
                      </div>
                    )}

                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                          <Calendar className="w-3.5 h-3.5 text-[#00aeef]" />
                          <span>
                            {formatJstDate(g.startAt)} 〜{" "}
                            {formatJstDate(g.endAt)}
                          </span>
                        </div>
                        <h3 className="text-sm font-black text-slate-800 leading-snug line-clamp-2">
                          {headline}
                        </h3>
                        {headline !== g.title && (
                          <p className="text-[11px] text-slate-400 truncate">
                            {g.title}
                          </p>
                        )}

                        {g.students && g.students.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {g.students.map((st) => (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => {
                                  setSubView("students");
                                  setSearchQuery(st.name);
                                  setExpandedStudentId(st.id);
                                  setVisibleCount(PAGE_SIZE);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 hover:bg-sky-100 text-[11px] font-bold text-slate-700 hover:text-sky-800 transition cursor-pointer"
                                title={`${st.name} のPU履歴を見る`}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={getStudentIconUrl(st.id)}
                                  alt=""
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className="w-4 h-4 rounded-full object-cover bg-white"
                                />
                                <span>{st.name}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {g.eventSchaleId && onOpenEventArchive && (
                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => onOpenEventArchive(g.eventSchaleId!)}
                            className="text-[11px] font-bold text-sky-600 hover:underline cursor-pointer"
                          >
                            同時期イベントのストーリーへ →
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {filteredBanners.length > visibleCount && (
            <div
              ref={listSentinelRef}
              className="text-center py-3 text-[11px] font-bold text-slate-400"
            >
              スクロールでさらに読み込み中...（残り {filteredBanners.length - visibleCount} 件）
            </div>
          )}
        </>
      ) : (
        /* Student-by-Student Rerun Waiting & Pickup History */
        <>
          {visibleStudents.length === 0 ? (
            <div className="bg-white rounded-2xl border border-sky-200/80 p-10 text-center text-xs text-slate-400">
              一致する生徒が見つかりませんでした。
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleStudents.map((st) => {
                const isActiveNow =
                  st.latestStartAt <= nowUnix && st.latestEndAt >= nowUnix;
                const isUpcoming = st.latestStartAt > nowUnix;
                const elapsedDays = Math.max(
                  0,
                  Math.floor((nowUnix - st.latestEndAt) / 86400)
                );
                const expanded = expandedStudentId === st.studentId;

                return (
                  <div
                    key={st.studentId}
                    className="bg-white rounded-2xl border border-sky-200/80 overflow-hidden shadow-2xs transition"
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        setExpandedStudentId(expanded ? null : st.studentId)
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          setExpandedStudentId(expanded ? null : st.studentId);
                        }
                      }}
                      className="p-3 sm:px-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/80 transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={getStudentIconUrl(st.studentId)}
                          alt={st.name}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-xl object-cover bg-slate-100 border border-slate-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-black text-slate-800 truncate">
                              {st.name}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                              {st.availability}
                            </span>
                            {st.hardStages && st.hardStages.length > 0 && (
                              <span
                                title={`任務ハードドロップ: ${st.hardStages.join(", ")}`}
                                className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold"
                              >
                                ハード: {st.hardStages.join(", ")}
                              </span>
                            )}
                            {st.shops?.map((shop) => (
                              <span
                                key={shop}
                                title={
                                  shop === "熟達証書" && st.isLimitedGroup
                                    ? "熟達証書交換可（※限定・フェス生徒は神名文字のみで未所持解放不可）"
                                    : `${shop}ショップで神名文字交換可`
                                }
                                className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                                  SHOP_BADGE_STYLES[shop] ||
                                  "bg-amber-50 text-amber-700 border-amber-200"
                                }`}
                              >
                                {shop}
                              </span>
                            ))}
                            {st.isArchivePool && (
                              <span
                                title="アーカイブ募集対象（通常ピックアップ回数・経過日数からは除外）"
                                className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold"
                              >
                                アーカイブ（PU外）
                              </span>
                            )}
                            {st.isEncorePool && (
                              <span
                                title="アンコール募集履歴あり（ピックアップ回数・経過日数からは除外）"
                                className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold"
                              >
                                アンコール（PU外）
                              </span>
                            )}
                            <span className="text-[11px] font-semibold text-slate-400">
                              {st.school}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                            最新PU：{formatJstDate(st.latestStartAt)} 〜{" "}
                            {formatJstDate(st.latestEndAt)}「
                            {st.latestBannerName}」
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 sm:gap-3 ml-auto">
                        <div className="text-right">
                          <div className="text-[10px] font-bold text-slate-400">
                            PU回数
                          </div>
                          <div className="text-xs font-black text-slate-700">
                            {st.totalPickups}回
                          </div>
                        </div>

                        <div
                          className={`px-3 py-1 rounded-xl text-xs font-black min-w-[104px] text-center ${
                            isActiveNow
                              ? "bg-emerald-500 text-white"
                              : isUpcoming
                                ? "bg-sky-100 text-sky-700"
                                : elapsedDays >= 540
                                  ? "bg-rose-100 text-rose-700"
                                  : elapsedDays >= 365
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {isActiveNow
                            ? "現在PU中"
                            : isUpcoming
                              ? "開催予定"
                              : `${elapsedDays}日経過`}
                        </div>

                        {expanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                    </div>

                    {expanded && (
                      <div className="px-4 pb-3.5 pt-2 border-t border-slate-100 bg-slate-50/70 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-slate-500">
                            過去のピックアップ開催履歴（{st.banners.length}件）
                          </span>
                          <Link
                            href={`/students?id=${st.studentId}`}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-600 hover:underline"
                          >
                            <ExternalLink className="w-3 h-3" />
                            {st.name}のデータベースへ
                          </Link>
                        </div>

                        {((st.hardStages && st.hardStages.length > 0) ||
                          (st.shops && st.shops.length > 0)) && (
                          <div className="bg-white rounded-xl border border-emerald-200/80 px-3 py-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="font-bold text-slate-600 mr-1">
                              神名文字の常設・交換入手：
                            </span>
                            {st.hardStages && st.hardStages.length > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                                任務ハード（{st.hardStages.join(", ")}）
                              </span>
                            )}
                            {st.shops?.map((shop) => (
                              <span
                                key={shop}
                                className={`px-2 py-0.5 rounded-md border font-bold ${
                                  SHOP_BADGE_STYLES[shop] ||
                                  "bg-amber-50 text-amber-700 border-amber-200"
                                }`}
                              >
                                {shop}
                              </span>
                            ))}
                            {st.shops?.includes("熟達証書") &&
                              st.isLimitedGroup && (
                                <span className="text-[10px] text-fuchsia-700/80 font-medium">
                                  ※限定生徒は熟達証書での神名文字交換のみで未所持解放は不可
                                </span>
                              )}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {st.banners.map((b, i) => {
                            const kBadge = getGachaKindBadge(
                              b.gachaKind,
                              b.isRerun,
                              b.title
                            );
                            return (
                              <div
                                key={`${b.id}-${b.startAt}-${i}`}
                                className="bg-white rounded-xl border border-slate-200 p-2.5 flex items-center gap-2.5"
                              >
                                {b.bannerUrl && (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={
                                      b.bannerUrl.includes("/wiki/") ||
                                      b.bannerUrl.startsWith("https://static.wikitide.net/")
                                        ? getFastThumbUrl(b.bannerUrl, 240, 75)
                                        : toR2AssetUrl(b.bannerUrl)
                                    }
                                    alt=""
                                    loading="lazy"
                                    decoding="async"
                                    referrerPolicy="no-referrer"
                                    onError={(e) => {
                                      const fullBanner = toR2AssetUrl(b.bannerUrl!);
                                      if (e.currentTarget.src !== fullBanner) {
                                        e.currentTarget.src = fullBanner;
                                      }
                                    }}
                                    className="w-20 h-11 rounded-lg object-cover shrink-0 bg-slate-100"
                                  />
                                )}
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className={`px-1.5 py-0.2 rounded border text-[9.5px] font-bold ${kBadge.className}`}
                                    >
                                      {kBadge.label}
                                    </span>
                                  </div>
                                  <div className="text-xs font-bold text-slate-800 truncate">
                                    {b.title}
                                  </div>
                                  <div className="flex items-center gap-1 text-[10.5px] text-slate-500">
                                    <Clock className="w-3 h-3" />
                                    {formatJstDate(b.startAt)} 〜{" "}
                                    {formatJstDate(b.endAt)}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {st.specialPoolBanners &&
                          st.specialPoolBanners.length > 0 && (
                            <div className="bg-amber-50/60 rounded-xl border border-amber-200/70 px-3 py-2 space-y-1">
                              <div className="text-[10.5px] font-bold text-amber-800">
                                アーカイブ・アンコール募集対象（ピックアップ回数・経過日数からは除外）
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {st.specialPoolBanners.map((sb, idx) => (
                                  <span
                                    key={`${sb.id}-${sb.startAt}-${idx}`}
                                    className="px-2 py-0.5 rounded-md bg-white border border-amber-200 text-[10px] font-semibold text-slate-700"
                                  >
                                    {sb.title}（{formatJstDate(sb.startAt)}〜）
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {filteredStudents.length > visibleCount && (
            <div
              ref={listSentinelRef}
              className="text-center py-3 text-[11px] font-bold text-slate-400"
            >
              スクロールでさらに読み込み中...（残り {filteredStudents.length - visibleCount} 名）
            </div>
          )}
        </>
      )}
    </div>
  );
}

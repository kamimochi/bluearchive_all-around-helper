"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { StoryDatabase } from "@/types/story";
import {
  getCachedDb,
  loadStoryDatabaseWithCache,
} from "@/lib/clientDbCache";
import { SchaleHeader } from "@/components/SchaleHeader";

const MomoTalkWindowModal = dynamic(
  () => import("@/components/MomoTalkView").then((m) => m.MomoTalkWindowModal),
  { ssr: false }
);
const BgmJukeboxModal = dynamic(
  () => import("@/components/BgmJukeboxModal").then((m) => m.BgmJukeboxModal),
  { ssr: false }
);
const ScheduleCalendarView = dynamic(
  () => import("@/components/schedule/ScheduleCalendarView"),
  { ssr: false }
);
import { ScheduleCoverImage } from "@/components/schedule/ScheduleCoverImage";
import type { ScheduleCatalogData, ScheduleItem } from "@/types/schedule";
import {
  fetchScheduleCatalog,
  formatJstDate,
  formatRemainingBadge,
  getScheduleHeadline,
  getSchedulePrimaryImage,
  getStudentIconUrl,
  loadCustomSchedules,
  SCHEDULE_CATEGORY_META,
} from "@/lib/scheduleHelpers";
import {
  BookOpen,
  Box,
  Calendar,
  CalendarDays,
  ChevronRight,
  FlaskConical,
  Heart,
  Images,
  MessageCircle,
  Music,
  Play,
  RefreshCw,
  Sparkles,
  Users,
} from "lucide-react";

interface LastReadEpisode {
  id: string;
  title: string;
  episodeNumber: string;
  volume: string;
  category: string;
}

export default function HubPage() {
  const router = useRouter();

  const [passcode, setPasscode] = useState<string>("");

  const [senseiName, setSenseiName] = useState<string>("先生");
  const [lastRead, setLastRead] = useState<LastReadEpisode | null>(null);
  const [db, setDb] = useState<StoryDatabase | null>(null);
  const [loadingMomoTalk, setLoadingMomoTalk] = useState<boolean>(false);
  const [showMomoTalkWindow, setShowMomoTalkWindow] = useState<boolean>(false);
  const [showBgmModal, setShowBgmModal] = useState<boolean>(false);
  const [syncingCache, setSyncingCache] = useState<boolean>(false);
  const [scheduleItems, setScheduleItems] = useState<ScheduleItem[]>([]);
  const [scheduleHighlights, setScheduleHighlights] = useState<ScheduleItem[]>([]);
  const [activeSubSchedules, setActiveSubSchedules] = useState<ScheduleItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetchScheduleCatalog()
      .then((data: ScheduleCatalogData | null) => {
        if (cancelled) return;
        const custom = loadCustomSchedules();
        const merged = [...custom, ...(data?.items || [])];
        setScheduleItems(merged);
        if (!merged.length) return;
        const now = Math.floor(Date.now() / 1000);
        const ingame = merged.filter(
          (i) => i.category !== "external" && !i.isPermanentPool && !i.isPermanentAddition
        );

        // ピックアップガチャを中心に、開催中のイベント・総力戦/大決戦ボスも並べて表示
        const activeGachas = ingame
          .filter((i) => i.category === "gacha" && i.startAt <= now && i.endAt >= now)
          .sort((a, b) => b.startAt - a.startAt || a.endAt - b.endAt || a.id.localeCompare(b.id));

        const activeEvents = ingame
          .filter((i) => i.category === "event" && i.startAt <= now && i.endAt >= now)
          .sort((a, b) => a.endAt - b.endAt);

        const bossRank = (c: string) => (c === "total_assault" ? 0 : 1);
        const activeBosses = ingame
          .filter(
            (i) =>
              (i.category === "total_assault" || i.category === "grand_assault") &&
              i.startAt <= now &&
              i.endAt >= now
          )
          .sort((a, b) => bossRank(a.category) - bossRank(b.category) || a.endAt - b.endAt);

        const otherRank = (c: string) =>
          c === "jfd"
            ? 0
            : c === "limit_break"
              ? 1
              : c === "tactical_challenge"
                ? 2
                : 3;
        const activeOthers = ingame
          .filter(
            (i) =>
              i.category !== "gacha" &&
              i.category !== "event" &&
              i.category !== "total_assault" &&
              i.category !== "grand_assault" &&
              i.startAt <= now &&
              i.endAt >= now
          )
          .sort((a, b) => otherRank(a.category) - otherRank(b.category) || a.endAt - b.endAt);

        let gachaHighlights = activeGachas;
        if (gachaHighlights.length === 0) {
          const upcomingGachas = ingame
            .filter((i) => i.category === "gacha" && i.startAt > now)
            .sort((a, b) => a.startAt - b.startAt);
          if (upcomingGachas.length > 0) {
            gachaHighlights = upcomingGachas.slice(0, 5);
          } else {
            gachaHighlights = ingame.filter((i) => i.category === "gacha").slice(0, 4);
          }
        }

        setScheduleHighlights([...activeEvents, ...gachaHighlights, ...activeBosses]);
        setActiveSubSchedules(activeOthers);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    // 旧URL (/?ep=...) でアクセスされた場合は /story?ep=... へ自動転送
    if (typeof window !== "undefined") {
      const epParam = new URLSearchParams(window.location.search).get("ep");
      if (epParam) {
        router.replace(`/story?ep=${encodeURIComponent(epParam)}`);
        return;
      }
      const savedSensei = localStorage.getItem("ba_story_sensei_name");
      if (savedSensei) setSenseiName(savedSensei);
      const savedLast = localStorage.getItem("ba_last_read_ep");
      if (savedLast) {
        try {
          setLastRead(JSON.parse(savedLast));
        } catch {
          // ignore
        }
      }
    }

    const cached = getCachedDb();
    if (cached.passcode) {
      setPasscode(cached.passcode);
    } else if (typeof window !== "undefined") {
      const savedPass = (localStorage.getItem("ba_story_passcode") || "").trim();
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

  const handleRefreshLocalCache = async () => {
    setSyncingCache(true);
    const res = await loadStoryDatabaseWithCache(passcode, true);
    setSyncingCache(false);
    if (res.status === "ok" && res.db) {
      setDb(res.db);
    } else if (res.message) {
      alert(res.message);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* 上部シャーレ端末ナビゲーションバー */}
      <SchaleHeader
        activePage="hub"
        extraRight={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowBgmModal(true)}
              className="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200/80 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              title="BGMジュークボックス"
            >
              <Music className="w-3.5 h-3.5 text-[#00aeef]" />
              <span className="hidden sm:inline">BGM</span>
            </button>

            <button
              type="button"
              disabled={loadingMomoTalk}
              onClick={handleOpenMomoTalk}
              className="bg-[#f58a9b] hover:bg-[#ec7387] text-white text-xs font-bold px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
              title="MomoTalkを開く"
            >
              <Heart className="w-3.5 h-3.5 fill-current" />
              <span className="hidden sm:inline">
                {loadingMomoTalk ? "読込中..." : "MomoTalk"}
              </span>
            </button>
          </div>
        }
      />

      {/* メインコンテンツ（白×スカイブルー基調のスッキリ構成） */}
      <main className="max-w-7xl w-full mx-auto flex-1 px-3 sm:px-6 py-5 space-y-5">
        {/* 透き通るような明るいウェルカム＆前回の続き */}
        <section className="rounded-2xl bg-gradient-to-r from-[#e0f2fe] via-white to-[#ecfeff] border border-sky-200/85 px-5 py-4 sm:px-6 sm:py-5 shadow-[0_3px_14px_-4px_rgba(14,165,233,0.14)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border border-sky-200 text-[10.5px] font-black text-[#0284c7]">
              <Sparkles className="w-3 h-3 text-[#00aeef]" />
              SCHALE TERMINAL
            </div>
            <h1 className="text-lg sm:text-xl font-black text-[#163a63] tracking-tight">
              おかえりなさい、{senseiName || "先生"}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lastRead ? (
              <Link
                href={`/story?ep=${encodeURIComponent(lastRead.id)}`}
                className="bg-[#00aeef] hover:bg-[#0284c7] text-white font-black text-xs px-4 py-2.5 rounded-xl shadow-[0_3px_10px_-2px_rgba(0,174,239,0.45)] flex items-center gap-2.5 transition"
              >
                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                <div className="text-left min-w-0">
                  <div className="text-[10px] text-sky-100 font-bold leading-none mb-0.5">
                    前回の続きから
                  </div>
                  <div className="truncate max-w-[210px]">
                    {lastRead.episodeNumber}「{lastRead.title}」
                  </div>
                </div>
              </Link>
            ) : (
              <Link
                href="/story"
                className="bg-[#00aeef] hover:bg-[#0284c7] text-white font-black text-xs px-4 py-2.5 rounded-xl shadow-[0_3px_10px_-2px_rgba(0,174,239,0.45)] flex items-center gap-2 transition"
              >
                <BookOpen className="w-4 h-4" />
                ストーリーを開く
              </Link>
            )}

            <button
              type="button"
              disabled={syncingCache}
              onClick={handleRefreshLocalCache}
              className="p-2.5 rounded-xl bg-white hover:bg-sky-50 text-sky-700 border border-sky-200 transition disabled:opacity-50 cursor-pointer"
              title="ストーリーキャッシュを再同期"
            >
              <RefreshCw
                className={`w-4 h-4 ${syncingCache ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        </section>

        {/* メインメニュー（丸角白カード 6枠） */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <Link
            href="/story"
            className="group bg-white rounded-2xl border border-sky-200/80 p-4 shadow-[0_2px_10px_-3px_rgba(14,165,233,0.08)] hover:shadow-md hover:border-[#00aeef] transition flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#0284c7] flex items-center justify-center group-hover:bg-[#00aeef] group-hover:text-white transition-colors">
                <BookOpen className="w-5 h-5" />
              </div>
              <ChevronRight className="w-4 h-4 text-sky-300 group-hover:text-[#00aeef] transition-colors" />
            </div>
            <div>
              <h2 className="font-black text-slate-800 text-sm sm:text-base">
                ストーリー
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                メイン・イベント・絆ストーリー閲覧
              </p>
            </div>
          </Link>

          <div className="group bg-white rounded-2xl border border-sky-200/80 p-4 shadow-[0_2px_10px_-3px_rgba(14,165,233,0.08)] hover:shadow-md hover:border-indigo-400 transition flex flex-col justify-between gap-3">
            <Link href="/events" className="block space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:bg-indigo-500 group-hover:text-white transition-colors">
                  <CalendarDays className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-indigo-200 group-hover:text-indigo-500 transition-colors" />
              </div>
              <div>
                <h2 className="font-black text-slate-800 text-sm sm:text-base">
                  イベント・予定
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                  予定タイムライン・ガチャ履歴・アーカイブ
                </p>
              </div>
            </Link>
            <div className="flex items-center gap-1.5 pt-2 border-t border-sky-100">
              <Link
                href="/events?view=calendar"
                className="px-2.5 py-0.5 rounded-full bg-sky-50 hover:bg-sky-100 text-sky-700 text-[11px] font-bold transition"
              >
                予定表
              </Link>
              <Link
                href="/events?view=gacha"
                className="px-2.5 py-0.5 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-bold transition"
              >
                ガチャ履歴
              </Link>
            </div>
          </div>

          <Link
            href="/students"
            className="group bg-white rounded-2xl border border-sky-200/80 p-4 shadow-[0_2px_10px_-3px_rgba(14,165,233,0.08)] hover:shadow-md hover:border-emerald-400 transition flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:bg-emerald-500 group-hover:text-white transition-colors">
                <Users className="w-5 h-5" />
              </div>
              <ChevronRight className="w-4 h-4 text-emerald-200 group-hover:text-emerald-500 transition-colors" />
            </div>
            <div>
              <h2 className="font-black text-slate-800 text-sm sm:text-base">
                生徒データベース
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                性能検索・表情差分・ボイス・メモロビ
              </p>
            </div>
          </Link>

          <Link
            href="/gallery"
            className="group bg-white rounded-2xl border border-sky-200/80 p-4 shadow-[0_2px_10px_-3px_rgba(14,165,233,0.08)] hover:shadow-md hover:border-cyan-400 transition flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="w-10 h-10 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center group-hover:bg-cyan-500 group-hover:text-white transition-colors">
                <Images className="w-5 h-5" />
              </div>
              <ChevronRight className="w-4 h-4 text-cyan-200 group-hover:text-cyan-500 transition-colors" />
            </div>
            <div>
              <h2 className="font-black text-slate-800 text-sm sm:text-base">
                ギャラリー
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                未実装生徒・スチルCG・モブ敵・背景
              </p>
            </div>
          </Link>

          <Link
            href="/momotalk"
            className="group bg-white rounded-2xl border border-pink-200/80 p-4 shadow-[0_2px_10px_-3px_rgba(244,114,140,0.08)] hover:shadow-md hover:border-[#f58a9b] transition flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="w-10 h-10 rounded-xl bg-pink-50 text-[#e25772] flex items-center justify-center group-hover:bg-[#f58a9b] group-hover:text-white transition-colors">
                <MessageCircle className="w-5 h-5" />
              </div>
              <ChevronRight className="w-4 h-4 text-pink-200 group-hover:text-[#f58a9b] transition-colors" />
            </div>
            <div>
              <h2 className="font-black text-slate-800 text-sm sm:text-base">
                MomoTalk制作
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                発信側・話者・吹き出しを自由設計
              </p>
            </div>
          </Link>

          <div className="group bg-white rounded-2xl border border-sky-200/80 p-4 shadow-[0_2px_10px_-3px_rgba(14,165,233,0.08)] hover:shadow-md hover:border-[#00aeef] transition flex flex-col justify-between gap-3">
            <Link href="/sd-viewer" className="block space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#0284c7] flex items-center justify-center group-hover:bg-[#00aeef] group-hover:text-white transition-colors">
                  <Box className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-sky-200 group-hover:text-[#00aeef] transition-colors" />
              </div>
              <div>
                <h2 className="font-black text-slate-800 text-sm sm:text-base">
                  3D ビューア
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                  全281名SD・激戦ジオラマ・ボス3D・家具3D
                </p>
              </div>
            </Link>
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-sky-100">
              <Link
                href="/sd-viewer?mode=diorama"
                className="px-2 py-0.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10.5px] font-bold transition"
              >
                ジオラマ
              </Link>
              <Link
                href="/sd-viewer?mode=boss"
                className="px-2 py-0.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10.5px] font-bold transition"
              >
                ボス3D
              </Link>
              <Link
                href="/sd-viewer?mode=furniture"
                className="px-2 py-0.5 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 text-[10.5px] font-bold transition"
              >
                家具3D
              </Link>
            </div>
          </div>
        </section>

        {/* 開発中・ラボ機能（データ分析・計算機・ボス図鑑・家具/アイテム図鑑を集約） */}
        <section className="rounded-2xl bg-gradient-to-r from-indigo-50/90 via-white to-sky-50/70 border border-indigo-200/80 px-4 py-3.5 shadow-[0_2px_10px_-3px_rgba(99,102,241,0.1)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <Link href="/lab" className="flex items-center gap-3 group min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-colors shrink-0">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-black text-slate-800 text-sm">
                  開発中・ラボ機能（SCHALE LAB）
                </h2>
              </div>
              <p className="text-[11.5px] text-slate-500 truncate">
                ボス図鑑・家具3D/アイテム図鑑・データ分析＆確率予測・ダメージ＆AP貯蓄計算機
              </p>
            </div>
          </Link>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <Link
              href="/lab?tab=bosses"
              className="px-2.5 py-1 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-black transition"
            >
              ボス図鑑・3D
            </Link>
            <Link
              href="/lab?tab=items"
              className="px-2.5 py-1 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-black transition"
            >
              家具3D・アイテム
            </Link>
            <Link
              href="/analytics"
              className="px-2.5 py-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-[11px] font-black transition"
            >
              データ分析・予測
            </Link>
            <Link
              href="/tools?tab=damage"
              className="px-2.5 py-1 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 text-[11px] font-black transition"
            >
              ダメ計
            </Link>
            <Link
              href="/tools?tab=ap"
              className="px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[11px] font-black transition"
            >
              AP貯蓄
            </Link>
          </div>
        </section>

        {/* 開催中ピックアップ ＆ スケジュール（ガチャ・イベント・総力戦/大決戦） */}
        {(scheduleHighlights.length > 0 || activeSubSchedules.length > 0) && (() => {
          const nowSec = Math.floor(Date.now() / 1000);
          const activePuCount = scheduleHighlights.filter(
            (i) => i.category === "gacha" && i.startAt <= nowSec && i.endAt >= nowSec
          ).length;
          const activeEventCount = scheduleHighlights.filter(
            (i) => i.category === "event"
          ).length;
          const activeBossCount = scheduleHighlights.filter(
            (i) => i.category === "total_assault" || i.category === "grand_assault"
          ).length;

          return (
          <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-[0_2px_10px_-3px_rgba(14,165,233,0.08)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-black text-[#163a63] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#00aeef]" />
                  開催中ピックアップ ＆ スケジュール
                </h2>
                {activePuCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-black">
                    PU {activePuCount}件
                  </span>
                )}
                {activeEventCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-700 text-[10px] font-black">
                    イベント {activeEventCount}件
                  </span>
                )}
                {activeBossCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-black">
                    総力戦・大決戦 {activeBossCount}件
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 text-xs font-bold">
                <Link
                  href="/events?view=gacha"
                  className="text-amber-600 hover:underline"
                >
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

            {scheduleHighlights.length > 0 && (
              <div
                className={
                  scheduleHighlights.length === 3
                    ? "grid grid-cols-1 sm:grid-cols-3 gap-3"
                    : scheduleHighlights.length === 4
                      ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
                      : scheduleHighlights.length === 5
                        ? "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2.5"
                        : scheduleHighlights.length === 6
                          ? "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5"
                          : scheduleHighlights.length >= 7
                            ? "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5"
                            : "grid grid-cols-1 sm:grid-cols-2 gap-3"
                }
              >
                {scheduleHighlights.map((item) => {
                  const meta = SCHEDULE_CATEGORY_META[item.category];
                  const imgUrl = getSchedulePrimaryImage(item);
                  const headline = getScheduleHeadline(item);
                  const rem = formatRemainingBadge(item.startAt, item.endAt, nowSec);
                  const isBoss =
                    item.category === "total_assault" ||
                    item.category === "grand_assault";
                  const targetHref =
                    item.category === "gacha"
                      ? "/events?view=gacha"
                      : item.category === "event" && item.eventSchaleId
                        ? `/events?eventId=${item.eventSchaleId}`
                        : "/events?view=calendar";

                  return (
                    <Link
                      key={item.id}
                      href={targetHref}
                      className="group rounded-2xl border border-sky-100 hover:border-[#00aeef] overflow-hidden bg-sky-50/30 hover:bg-white shadow-2xs hover:shadow-md transition flex flex-col"
                    >
                      {/* バナー画像エリア */}
                      <div className="relative h-22 bg-gradient-to-r from-sky-100 to-cyan-50 overflow-hidden">
                        {imgUrl ? (
                          <ScheduleCoverImage
                            item={item}
                            imgClassName="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            logoPaddingClass="p-1.5"
                            alt={headline}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-sky-500 text-xs font-bold">
                            {meta.shortLabel}
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/40 via-transparent to-transparent" />
                        <span
                          className={`absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/95 ${meta.pillText}`}
                        >
                          {meta.shortLabel}
                        </span>
                        <span
                          className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-black ${
                            rem.tone === "live"
                              ? "bg-emerald-500 text-white"
                              : "bg-sky-600 text-white"
                          }`}
                        >
                          {rem.label}
                        </span>
                      </div>

                      {/* 下段：対象生徒アイコン／ボス詳細＋簡潔名＋開催期間 */}
                      <div className="px-3 py-2 flex items-center gap-2 flex-1">
                        {item.students && item.students.length > 0 && (
                          <div className="flex items-center -space-x-1.5 shrink-0">
                            {item.students.slice(0, 2).map((st) => (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                key={st.id}
                                src={getStudentIconUrl(st.id)}
                                alt={st.name}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="w-7 h-7 rounded-full object-cover border-2 border-white bg-white shadow-2xs"
                              />
                            ))}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-black text-slate-800 truncate">
                            {headline}
                          </div>
                          {isBoss && (item.subTitle || item.attackType) && (
                            <div className="text-[10px] font-bold text-rose-700/90 truncate mt-0.5">
                              {[item.attackType ? `攻撃:${item.attackType}` : "", item.subTitle || ""]
                                .filter(Boolean)
                                .join(" ・ ")}
                            </div>
                          )}
                          <div className="text-[10.5px] font-semibold text-slate-500 mt-0.5">
                            {formatJstDate(item.startAt).slice(5)} 〜{" "}
                            {formatJstDate(item.endAt).slice(5)}
                          </div>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}

            {activeSubSchedules.length > 0 && (
              <div className="pt-2 border-t border-sky-100 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-black text-slate-500 shrink-0">
                  その他の開催中コンテンツ：
                </span>
                {activeSubSchedules.map((sub) => {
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
                      <span className="text-[10px] text-slate-400">
                        〜{formatJstDate(sub.endAt).slice(5)}
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
          );
        })()}

        {/* スケジュール タイムライン（イベント・ピックアップガチャ・総力戦） */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 className="text-sm sm:text-base font-black text-[#163a63] flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#00aeef]" />
              開催スケジュール ＆ タイムライン
            </h2>
            <div className="flex items-center gap-3 text-xs font-bold">
              <Link
                href="/events?view=gacha"
                className="text-amber-600 hover:underline"
              >
                ガチャ履歴・復刻トラッカー
              </Link>
              <Link
                href="/events?view=calendar"
                className="text-[#0284c7] hover:underline flex items-center gap-0.5"
              >
                全画面で開く
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {scheduleItems.length > 0 ? (
            <ScheduleCalendarView
              timelineOnly
              items={scheduleItems}
              onOpenEventArchive={(schaleId) =>
                router.push(`/events?eventId=${schaleId}`)
              }
            />
          ) : (
            <div className="bg-white rounded-2xl border border-sky-200/80 p-8 text-center text-xs text-slate-400">
              スケジュールを読み込み中...
            </div>
          )}
        </section>
      </main>

      {/* MomoTalk専用ウィンドウモーダル */}
      {showMomoTalkWindow && db && (
        <MomoTalkWindowModal
          episodes={db.episodes}
          characters={db.characters}
          senseiName={senseiName}
          onClose={() => setShowMomoTalkWindow(false)}
          onSelectEpisodeToRead={(epId) => {
            setShowMomoTalkWindow(false);
            router.push(`/story?ep=${encodeURIComponent(epId)}`);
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

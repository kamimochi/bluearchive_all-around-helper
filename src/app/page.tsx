"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { StoryDatabase } from "@/types/story";
import eventsCatalogRaw from "@/lib/eventsCatalog.json";
import {
  getCachedDb,
  setCachedDb,
  verifyPasscodeOnly,
  loadStoryDatabaseWithCache,
} from "@/lib/clientDbCache";
import { MomoTalkWindowModal } from "@/components/MomoTalkView";
import { BgmJukeboxModal } from "@/components/BgmJukeboxModal";
import {
  Home,
  BookOpen,
  Calendar,
  Music,
  Heart,
  Users,
  Clock,
  Gamepad2,
  Lock,
  Unlock,
  Play,
  ChevronRight,
  Sparkles,
  Database,
  RefreshCw,
} from "lucide-react";

interface EventCatalogItem {
  schaleId: number;
  orderIndex: number;
  name: string;
  fullTitle: string;
  kind: string;
  storyEventId: number | null;
  mainEpisodePrefix: string | null;
  bgImageUrl: string;
  logoImageUrl: string;
  openJp: number;
  closeJp: number;
  rerunOpenJp: number | null;
  rerunCloseJp: number | null;
  permanentOpenJp: number | null;
}

interface LastReadEpisode {
  id: string;
  title: string;
  episodeNumber: string;
  volume: string;
  category: string;
}

const EVENTS_CATALOG = eventsCatalogRaw as EventCatalogItem[];

export default function HubPage() {
  const router = useRouter();

  const [passcode, setPasscode] = useState<string>("");
  const [inputPasscode, setInputPasscode] = useState<string>("");
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const [senseiName, setSenseiName] = useState<string>("先生");
  const [lastRead, setLastRead] = useState<LastReadEpisode | null>(null);
  const [db, setDb] = useState<StoryDatabase | null>(null);
  const [loadingMomoTalk, setLoadingMomoTalk] = useState<boolean>(false);
  const [showMomoTalkWindow, setShowMomoTalkWindow] = useState<boolean>(false);
  const [showBgmModal, setShowBgmModal] = useState<boolean>(false);
  const [syncingCache, setSyncingCache] = useState<boolean>(false);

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
      if (cached.db) setDb(cached.db);
      setIsUnlocked(true);
      setLoading(false);
      return;
    }

    const savedPass = (localStorage.getItem("ba_story_passcode") || "").trim();
    if (savedPass) {
      setPasscode(savedPass);
      handleAuth(savedPass, true);
    } else {
      setIsUnlocked(false);
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAuth = async (codeToTry: string, isAutoInit = false) => {
    const trimmedCode = codeToTry.trim();
    if (!trimmedCode) {
      setIsUnlocked(false);
      if (!isAutoInit) {
        setAuthError("パスコードを入力してください。");
      }
      setLoading(false);
      return;
    }
    setLoading(true);
    setAuthError(null);
    const status = await verifyPasscodeOnly(trimmedCode);
    if (status === "unauthorized") {
      setIsUnlocked(false);
      localStorage.removeItem("ba_story_passcode");
      if (!isAutoInit) {
        setAuthError("パスコードが正しくありません。");
      }
      setLoading(false);
      return;
    }
    if (status === "error") {
      setAuthError("サーバーとの通信に失敗しました。");
      setLoading(false);
      return;
    }
    setPasscode(trimmedCode);
    setIsUnlocked(true);
    setLoading(false);
  };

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
    }
  };

  const handleRefreshLocalCache = async () => {
    setSyncingCache(true);
    const res = await loadStoryDatabaseWithCache(passcode, true);
    setSyncingCache(false);
    if (res.status === "ok" && res.db) {
      setDb(res.db);
    }
  };

  const latestEvents = [...EVENTS_CATALOG]
    .sort((a, b) => b.orderIndex - a.orderIndex)
    .slice(0, 6);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f3f7fa] text-slate-600">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-sky-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium">読み込み中...</p>
        </div>
      </div>
    );
  }

  if (!isUnlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#e2eef8] via-[#f3f7fa] to-[#dceaf7] p-4">
        <div className="bg-white max-w-md w-full rounded-2xl shadow-xl border border-sky-100 p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-[#428bca] text-white flex items-center justify-center shadow-md">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-800">
              Personal Workspace
            </h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              非公開ワークスペースです。<br />
              アクセスするにはパスコードを入力してください。
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAuth(inputPasscode, false);
            }}
            className="space-y-4"
          >
            <div>
              <input
                type="password"
                value={inputPasscode}
                onChange={(e) => setInputPasscode(e.target.value)}
                placeholder="パスコードを入力..."
                autoFocus
                className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-sky-500 focus:ring-2 focus:ring-sky-200 outline-none text-center text-lg tracking-widest font-mono"
              />
              {authError && (
                <p className="text-xs text-red-500 text-center mt-2 font-medium">
                  {authError}
                </p>
              )}
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#428bca] hover:bg-[#357ebd] text-white font-bold text-sm shadow-sm transition-colors flex items-center justify-center gap-2"
            >
              <Unlock className="w-4 h-4" />
              ロック解除
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#eef3f8]">
      {/* 上部ナビゲーションバー */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 shadow-2xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 min-h-14 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 sm:gap-5">
            <Link href="/" className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg overflow-hidden shadow-xs border border-slate-200/70 flex-shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/app-icon.png"
                  alt="BA"
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <div className="font-bold text-slate-800 text-sm sm:text-base leading-tight">
                  ブルアカ 総合ヘルパー
                </div>
                <div className="text-[10px] text-sky-600 font-semibold tracking-wider uppercase hidden sm:block">
                  SCHALE ALL-AROUND HELPER
                </div>
              </div>
            </Link>

            <nav className="flex items-center gap-1">
              <Link
                href="/"
                className="px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold text-slate-900 bg-slate-100 border-2 border-slate-800 shadow-2xs flex items-center gap-1.5"
              >
                <Home className="w-4 h-4 text-[#428bca]" />
                <span>ホーム</span>
              </Link>
              <Link
                href="/story"
                className="px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors flex items-center gap-1.5"
              >
                <BookOpen className="w-4 h-4 text-slate-500" />
                <span>ストーリー</span>
              </Link>
              <Link
                href="/events"
                className="px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors flex items-center gap-1.5"
              >
                <Calendar className="w-4 h-4 text-slate-500" />
                <span>イベント</span>
              </Link>
              <Link
                href="/students"
                className="px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors flex items-center gap-1.5"
              >
                <Users className="w-4 h-4 text-slate-500" />
                <span>生徒一覧</span>
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBgmModal(true)}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors"
            >
              <Music className="w-3.5 h-3.5 text-[#428bca]" />
              <span>BGM</span>
            </button>

            <button
              type="button"
              disabled={loadingMomoTalk}
              onClick={handleOpenMomoTalk}
              className="bg-[#f58a9b] hover:bg-[#ec7387] text-white text-xs font-black px-3 py-1.5 rounded-lg flex items-center gap-1.5 shadow-2xs transition-colors disabled:opacity-60"
            >
              <Heart className="w-3.5 h-3.5 fill-current" />
              <span className="hidden sm:inline">
                {loadingMomoTalk ? "読込中..." : "MomoTalk"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                localStorage.removeItem("ba_story_passcode");
                setCachedDb(null, "");
                setInputPasscode("");
                setIsUnlocked(false);
              }}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              title="画面をロックする"
            >
              <Lock className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* メインコンテンツ */}
      <main className="max-w-7xl w-full mx-auto flex-1 px-3 sm:px-6 py-6 space-y-7">
        {/* ヒーローバナー ＆ 前回の続きから読む */}
        <section className="relative rounded-2xl overflow-hidden bg-gradient-to-r from-[#1b365d] via-[#27528a] to-[#428bca] text-white p-6 sm:p-8 shadow-md">
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-sky-100 text-xs font-bold backdrop-blur-xs">
                <Sparkles className="w-3.5 h-3.5" />
                SCHALE ALL-AROUND HELPER
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                おかえりなさい、{senseiName || "先生"}！
              </h1>
              <p className="text-xs sm:text-sm text-sky-100/90 leading-relaxed">
                ストーリーリーダー、イベントアーカイブ、BGMジュークボックス、MomoTalkへ素早くアクセスできます。
                ストーリーデータはブラウザ内のIndexedDBに自動キャッシュされ、2回目以降は通信量ゼロで高速起動します。
              </p>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 flex-shrink-0">
              {lastRead ? (
                <Link
                  href={`/story?ep=${encodeURIComponent(lastRead.id)}`}
                  className="bg-white text-[#1b365d] hover:bg-sky-50 font-black text-xs sm:text-sm px-5 py-3 rounded-xl shadow-md flex items-center justify-between gap-3 transition-transform active:scale-95"
                >
                  <div className="text-left min-w-0">
                    <div className="text-[10px] text-sky-600 font-bold">
                      前回の続きから読む
                    </div>
                    <div className="truncate max-w-[220px]">
                      {lastRead.volume} {lastRead.episodeNumber}「{lastRead.title}」
                    </div>
                  </div>
                  <Play className="w-4 h-4 fill-current text-[#428bca] flex-shrink-0" />
                </Link>
              ) : (
                <Link
                  href="/story"
                  className="bg-white text-[#1b365d] hover:bg-sky-50 font-black text-xs sm:text-sm px-5 py-3 rounded-xl shadow-md flex items-center justify-center gap-2 transition-transform active:scale-95"
                >
                  <BookOpen className="w-4 h-4 text-[#428bca]" />
                  ストーリーリーダーを開く
                </Link>
              )}

              <button
                type="button"
                disabled={syncingCache}
                onClick={handleRefreshLocalCache}
                className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                title="クラウド上の最新ストーリーデータをブラウザキャッシュに再同期します"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${syncingCache ? "animate-spin" : ""}`}
                />
                <span>
                  {syncingCache
                    ? "キャッシュ同期中..."
                    : "ストーリーキャッシュを手動更新"}
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* メイン機能ハブ（利用可能な機能） */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-black text-slate-800 flex items-center gap-2">
              <span className="w-2 h-5 rounded-xs bg-[#428bca]" />
              メイン機能メニュー
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {/* 1. ストーリーリーダー */}
            <Link
              href="/story"
              className="group bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs hover:shadow-md hover:border-[#428bca] transition-all flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-xl bg-sky-100 text-[#428bca] flex items-center justify-center group-hover:bg-[#428bca] group-hover:text-white transition-colors">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-black text-slate-800 text-base">
                      ストーリーリーダー
                    </h3>
                    <span className="text-[10px] font-bold bg-sky-100 text-sky-800 px-2 py-0.5 rounded-full">
                      2,568話
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                    メイン・イベント・絆（五十音順）・ミニ・グループ全話を収録。BGM再生・背景スチル・選択肢分岐対応。
                  </p>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-[#428bca]">
                <span>リーダーを開く</span>
                <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </Link>

            {/* 2. 生徒データベース */}
            <Link
              href="/students"
              className="group bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs hover:shadow-md hover:border-emerald-500 transition-all flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-black text-slate-800 text-base">
                      生徒データベース
                    </h3>
                    <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                      全281名
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                    衣装違い数・属性・身長・絵師・声優等の超詳細検索と、性能・固有武器・ボイス・表情差分・動くメモロビ。
                  </p>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-emerald-600">
                <span>生徒一覧を見る</span>
                <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </Link>

            {/* 3. イベント一覧 */}
            <Link
              href="/events"
              className="group bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs hover:shadow-md hover:border-[#428bca] transition-all flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-black text-slate-800 text-base">
                      イベント一覧
                    </h3>
                    <span className="text-[10px] font-bold bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-full">
                      全{EVENTS_CATALOG.length}件
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                    全イベントの公式バナー・開催期間・復刻・常設状況と、本編／後日談／ミニゲーム各話リスト。
                  </p>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-indigo-600">
                <span>イベント一覧を見る</span>
                <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </Link>

            {/* 3. BGMジュークボックス */}
            <button
              type="button"
              onClick={() => setShowBgmModal(true)}
              className="group text-left bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs hover:shadow-md hover:border-[#428bca] transition-all flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center group-hover:bg-amber-500 group-hover:text-white transition-colors">
                  <Music className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-black text-slate-800 text-base">
                      BGMジュークボックス
                    </h3>
                    <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                      356曲
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                    Mitsukiyo・KARUT・Nor等の劇中BGMを曲名検索・作曲者別フィルタ・バックグラウンド連続再生。
                  </p>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 w-full flex items-center justify-between text-xs font-bold text-amber-600">
                <span>プレイヤーを起動</span>
                <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </button>

            {/* 4. MomoTalk アーカイブ */}
            <button
              type="button"
              disabled={loadingMomoTalk}
              onClick={handleOpenMomoTalk}
              className="group text-left bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs hover:shadow-md hover:border-[#f58a9b] transition-all flex flex-col justify-between disabled:opacity-60"
            >
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-xl bg-rose-100 text-[#ec7387] flex items-center justify-center group-hover:bg-[#f58a9b] group-hover:text-white transition-colors">
                  <Heart className="w-5 h-5 fill-current" />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-black text-slate-800 text-base">
                      MomoTalk ビューア
                    </h3>
                    <span className="text-[10px] font-bold bg-rose-100 text-rose-800 px-2 py-0.5 rounded-full">
                      281名対応
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                    ゲーム内そっくりのMomoTalk画面で全生徒のトーク履歴を閲覧し、そのまま絆ストーリーへ移動可能。
                  </p>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 w-full flex items-center justify-between text-xs font-bold text-[#ec7387]">
                <span>
                  {loadingMomoTalk ? "データを準備中..." : "MomoTalkを開く"}
                </span>
                <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </button>
          </div>
        </section>

        {/* 最新イベント クイックアクセス */}
        <section className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-800 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#428bca]" />
              最新イベントアーカイブ
            </h2>
            <Link
              href="/events"
              className="text-xs font-bold text-[#428bca] hover:underline flex items-center gap-0.5"
            >
              全 {EVENTS_CATALOG.length} イベントを見る
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {latestEvents.map((ev) => (
              <Link
                key={ev.schaleId}
                href="/events"
                className="group rounded-lg overflow-hidden border border-slate-200 bg-[#f4f6f9] hover:shadow-md transition-all flex flex-col"
              >
                <div className="relative h-16 w-full overflow-hidden bg-slate-700">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={ev.bgImageUrl}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={ev.logoImageUrl}
                    alt={ev.name}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-contain p-1 drop-shadow-[0_2px_4px_rgba(0,0,0,0.55)]"
                  />
                </div>
                <div className="px-1.5 py-1.5 min-h-[32px] flex items-center justify-center text-center">
                  <span className="text-[11px] font-bold text-slate-800 line-clamp-2 leading-tight">
                    {ev.name}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* 今後の拡張予定モジュール（ロードマップ枠） */}
        <section className="space-y-3">
          <h2 className="text-sm font-black text-slate-700 flex items-center gap-2">
            <Database className="w-4 h-4 text-slate-500" />
            拡張予定モジュール（順次追加枠）
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white/75 rounded-2xl border border-dashed border-slate-300 p-4 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-slate-200/80 text-slate-600 flex items-center justify-center flex-shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-800">
                    スケジュール ＆ ピックアップガチャ履歴
                  </h3>
                  <span className="text-[10px] font-bold bg-slate-200 text-slate-700 px-2 py-0.2 rounded">
                    計画中
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  イベントの開催期間・復刻タイムライン・ピックアップガチャ情報・ゲーム外イベント情報をひと目で確認できるカレンダー。
                </p>
              </div>
            </div>

            <div className="bg-white/75 rounded-2xl border border-dashed border-slate-300 p-4 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-slate-200/80 text-slate-600 flex items-center justify-center flex-shrink-0">
                <Gamepad2 className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-800">
                    ミニゲーム ＆ ランダムクイズ
                  </h3>
                  <span className="text-[10px] font-bold bg-slate-200 text-slate-700 px-2 py-0.2 rounded">
                    計画中
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  セリフ当て・BGMイントロクイズや、ブラックジャック等のミニゲームをブラウザ上で気軽に遊べるコーナー。
                </p>
              </div>
            </div>
          </div>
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
      <BgmJukeboxModal
        open={showBgmModal}
        onClose={() => setShowBgmModal(false)}
      />
    </div>
  );
}

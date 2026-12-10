"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  BookOpen,
  Box,
  CalendarDays,
  Database,
  FlaskConical,
  Home,
  MessageCircle,
  Search,
  Sparkles,
  Users,
} from "lucide-react";

const LazyGlobalCommandPalette = dynamic(
  () =>
    import("./GlobalCommandPalette").then((m) => m.GlobalCommandPalette),
  { ssr: false }
);
const LazyLocalDataBackupModal = dynamic(
  () =>
    import("./LocalDataBackupModal").then((m) => m.LocalDataBackupModal),
  { ssr: false }
);

export type SchalePageId =
  | "hub"
  | "story"
  | "events"
  | "students"
  | "sd-viewer"
  | "gallery"
  | "momotalk"
  | "lab"
  | "tools"
  | "analytics";

interface SchaleHeaderProps {
  activePage: SchalePageId;
  subTitle?: string;
  leftPrefix?: React.ReactNode;
  extraRight?: React.ReactNode;
}

export function SchaleHeader({
  activePage,
  subTitle,
  leftPrefix,
  extraRight,
}: SchaleHeaderProps) {
  const navItems: {
    id: SchalePageId;
    href: string;
    label: string;
    shortLabel: string;
    title: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: "hub",
      href: "/",
      label: "ロビー",
      shortLabel: "ロビー",
      title: "シャーレ統合ロビー",
      icon: Home,
    },
    {
      id: "story",
      href: "/story",
      label: "ストーリー",
      shortLabel: "ストーリー",
      title: "ストーリー閲覧アーカイブ",
      icon: BookOpen,
    },
    {
      id: "events",
      href: "/events",
      label: "イベント・予定",
      shortLabel: "イベント",
      title: "イベントアーカイブ・カレンダー・ガチャ履歴",
      icon: CalendarDays,
    },
    {
      id: "students",
      href: "/students",
      label: "生徒名簿",
      shortLabel: "生徒名簿",
      title: "生徒データベース",
      icon: Users,
    },
    {
      id: "sd-viewer",
      href: "/sd-viewer",
      label: "3Dビューア",
      shortLabel: "3D",
      title: "生徒SD・激戦ジオラマ・ボス3D・家具3Dビューア",
      icon: Box,
    },
    {
      id: "gallery",
      href: "/gallery",
      label: "ギャラリー",
      shortLabel: "ギャラリー",
      title: "スチル・未実装・背景ギャラリー",
      icon: Sparkles,
    },
    {
      id: "momotalk",
      href: "/momotalk",
      label: "MomoTalk制作",
      shortLabel: "MomoTalk",
      title: "オリジナルMomoTalk制作スタジオ",
      icon: MessageCircle,
    },
    {
      id: "lab",
      href: "/lab",
      label: "開発中・ラボ",
      shortLabel: "開発ラボ",
      title: "ボス図鑑3D・家具3D・アイテム・計算機・データ分析",
      icon: FlaskConical,
    },
  ];

  const normalizedActive: SchalePageId =
    activePage === "tools" || activePage === "analytics" ? "lab" : activePage;

  const activeMobileRef = useRef<HTMLAnchorElement | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);

  useEffect(() => {
    activeMobileRef.current?.scrollIntoView({
      inline: "center",
      block: "nearest",
    });
  }, [activePage]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        if (commandOpen) {
          e.preventDefault();
          setCommandOpen(false);
          return;
        }
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          target?.isContentEditable
        ) {
          return;
        }
        e.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commandOpen]);

  return (
    <header className="bg-white/95 border-t-2 border-t-[#00aeef] border-b border-sky-200/80 text-slate-700 sticky top-0 z-30 shadow-[0_2px_10px_-3px_rgba(2,132,199,0.12)]">
      {/* Row 1: Brand + Desktop Center Nav + Right Actions */}
      <div className="px-3 sm:px-5 h-12 lg:h-14 flex items-center justify-between gap-2">
        {/* Left: Brand & Mobile Trigger */}
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          {leftPrefix}

          <Link
            href="/"
            className="flex items-center gap-2 group flex-shrink-0"
            title="シャーレ統合ロビーに戻る"
          >
            <span className="-skew-x-6 inline-flex items-center px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#00aeef] to-[#38bdf8] text-white shadow-[0_2px_6px_rgba(0,174,239,0.3)] group-hover:brightness-105 transition">
              <span className="skew-x-6 text-xs font-black tracking-widest">
                SCHALE
              </span>
            </span>
          </Link>

          {subTitle && (
            <span className="hidden 2xl:inline text-[11px] font-semibold text-sky-700/70 truncate max-w-[200px] border-l border-sky-200 pl-2">
              {subTitle}
            </span>
          )}
        </div>

        {/* Center (Desktop >= lg): Clean Single-Row Scrollable Nav Pills */}
        <nav
          aria-label="メインナビゲーション"
          className="hidden lg:flex items-center gap-1 min-w-0 overflow-x-auto no-scrollbar py-1"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = normalizedActive === item.id;
            return (
              <Link
                key={item.id}
                href={item.href}
                title={item.title}
                className={`relative px-2.5 xl:px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors ${
                  isActive
                    ? "bg-sky-50 text-[#0284c7] ring-1 ring-sky-200/90"
                    : "text-slate-600 hover:bg-sky-50/70 hover:text-sky-900"
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isActive ? "text-[#00aeef]" : "text-slate-400"
                  }`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right: Page Actions */}
        <div className="flex items-center gap-1.5 justify-end flex-shrink-0">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-sky-200/80 bg-sky-50/70 hover:bg-sky-100/80 text-slate-700 text-xs font-bold transition cursor-pointer"
            title="グローバル検索 (Ctrl+K / Cmd+K)"
          >
            <Search className="w-3.5 h-3.5 text-[#00aeef]" />
            <span className="hidden xl:inline text-[11px] text-slate-600">検索</span>
            <kbd className="hidden 2xl:inline-block px-1 py-0.5 rounded bg-white border border-sky-200 text-[9px] font-mono text-slate-400">
              Ctrl K
            </kbd>
          </button>
          <button
            type="button"
            onClick={() => setBackupOpen(true)}
            className="inline-flex items-center justify-center p-1.5 rounded-xl border border-sky-200/80 bg-white hover:bg-sky-50 text-slate-600 hover:text-[#0284c7] transition cursor-pointer"
            title="ローカル保存データのバックアップ・復元 (JSON)"
            aria-label="ローカルデータのバックアップ・復元"
          >
            <Database className="w-3.5 h-3.5" />
          </button>
          {extraRight}
        </div>
      </div>

      {/* Row 2 (Mobile / Tablet < lg): Dedicated Smooth Horizontal-Scroll Navigation Strip */}
      <div className="lg:hidden relative border-t border-sky-100/90 bg-sky-50/45">
        <nav
          aria-label="モバイルナビゲーション"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar overscroll-x-contain touch-pan-x px-2.5 py-1.5 pr-6"
          style={{ WebkitOverflowScrolling: "touch" }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = normalizedActive === item.id;
            return (
              <Link
                key={item.id}
                ref={isActive ? activeMobileRef : undefined}
                href={item.href}
                title={item.title}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 shrink-0 whitespace-nowrap transition-colors ${
                  isActive
                    ? "bg-[#00aeef] text-white shadow-2xs"
                    : "bg-white/90 text-slate-600 border border-sky-100 hover:bg-sky-50"
                }`}
              >
                <Icon
                  className={`w-3 h-3 shrink-0 ${
                    isActive ? "text-white" : "text-[#00aeef]"
                  }`}
                />
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </nav>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-0 bottom-0 w-6 bg-gradient-to-l from-white/95 to-transparent"
        />
      </div>
      <LazyGlobalCommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
      />
      <LazyLocalDataBackupModal
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
      />
    </header>
  );
}

export default SchaleHeader;

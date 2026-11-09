"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { Home, BookOpen, Calendar, Users } from "lucide-react";

interface SchaleHeaderProps {
  activePage: "hub" | "story" | "events" | "students";
  extraRight?: React.ReactNode;
  leftPrefix?: React.ReactNode;
  subTitle?: string;
}

export const SchaleHeader: React.FC<SchaleHeaderProps> = ({
  activePage,
  extraRight,
  leftPrefix,
  subTitle,
}) => {
  useEffect(() => {
    document.documentElement.classList.remove("dark");
  }, []);

  const navItems = [
    { key: "hub", href: "/", label: "ロビー", fullLabel: "シャーレロビー", icon: Home },
    { key: "story", href: "/story", label: "ストーリー", fullLabel: "ストーリー閲覧", icon: BookOpen },
    { key: "events", href: "/events", label: "イベント", fullLabel: "イベント一覧", icon: Calendar },
    { key: "students", href: "/students", label: "生徒名簿", fullLabel: "生徒データベース", icon: Users },
  ] as const;

  return (
    <header className="sticky top-0 z-30 w-full bg-[#162235]/95 backdrop-blur-md text-white border-t-2 border-t-[#00aeef] border-b border-sky-500/30 shadow-[0_4px_20px_rgba(0,0,0,0.22)]">
      <div className="w-full px-3 sm:px-6 min-h-14 py-1.5 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
        {/* Left: Brand Emblem + Wide Flexible Slanted Navigation Tabs (No Scrollbar) */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-4 flex-1 min-w-0">
          {leftPrefix}

          <Link
            href="/"
            className="group flex items-center gap-2.5 shrink-0"
            title="シャーレ メインロビーへ"
          >
            <div className="-skew-x-12 bg-gradient-to-r from-[#00aeef] to-[#0284c7] px-2.5 py-1 rounded-sm shadow-[0_0_12px_rgba(0,174,239,0.45)] group-hover:brightness-110 transition">
              <span className="skew-x-12 block text-xs sm:text-sm font-black tracking-wider text-white italic">
                SCHALE
              </span>
            </div>
            <div className="hidden xl:flex flex-col leading-none">
              <span className="text-[10px] font-black tracking-[0.2em] text-[#38bdf8]">
                ARCHIVE TERMINAL
              </span>
              <span className="text-xs font-bold text-slate-200">
                {subTitle || "シャーレ総合端末"}
              </span>
            </div>
          </Link>

          {/* Diagonal Divider Slash */}
          <div className="hidden sm:block h-6 w-[2px] bg-sky-400/30 -skew-x-12 shrink-0" />

          {/* In-Game Slanted Tabs — stretches horizontally with zero scrollbar */}
          <nav className="flex flex-wrap items-center gap-1.5 sm:gap-2 px-1 py-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  className={`relative -skew-x-12 px-3 sm:px-4 py-1.5 rounded-sm text-xs sm:text-[13px] font-black tracking-wide transition-all shrink-0 flex items-center ${
                    isActive
                      ? "bg-white text-[#0f172a] shadow-[0_0_14px_rgba(0,174,239,0.5)] border-b-2 border-[#00aeef]"
                      : "bg-slate-800/75 hover:bg-slate-700/85 text-slate-200 hover:text-white border border-white/10"
                  }`}
                >
                  <span className="skew-x-12 flex items-center gap-1.5">
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive ? "text-[#0284c7]" : "text-sky-400/85"
                      }`}
                    />
                    <span className="hidden md:inline">{item.fullLabel}</span>
                    <span className="md:hidden">{item.label}</span>
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: Page Actions */}
        {extraRight && (
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {extraRight}
          </div>
        )}
      </div>
    </header>
  );
};

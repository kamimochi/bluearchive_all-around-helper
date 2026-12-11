"use client";

import React from "react";
import {
  BookOpen,
  Filter,
  Layers,
  MapPin,
  Search,
  ShieldAlert,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import {
  GalleryTab,
  PvGroupOption,
  STORY_FILTER_CATEGORIES,
  YonkomaRegionFilter,
  YonkomaSortOrder,
} from "./types";

interface GalleryFilterBarProps {
  activeTab: GalleryTab;
  onTabChange: (tab: GalleryTab) => void;
  counts: {
    characters: number;
    stills: number;
    mobs: number;
    backgrounds: number;
    yonkoma: number;
    yonkomaJp: number;
    yonkomaGlobal: number;
  };
  isSpriteTab: boolean;
  isYonkomaTab: boolean;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  storyCatFilter: string;
  onStoryCatFilterChange: (cat: string) => void;
  locationFilter: string;
  onLocationFilterChange: (loc: string) => void;
  locationOptions: { value: string; label: string }[];
  sortOrder: "name" | "appearances";
  onSortOrderChange: (sort: "name" | "appearances") => void;
  yonkomaRegionFilter: YonkomaRegionFilter;
  onYonkomaRegionFilterChange: (region: YonkomaRegionFilter) => void;
  yonkomaStudentFilter: string;
  onYonkomaStudentFilterChange: (student: string) => void;
  yonkomaStudentOptions: { value: string; label: string }[];
  yonkomaSortOrder: YonkomaSortOrder;
  onYonkomaSortOrderChange: (sort: YonkomaSortOrder) => void;
  charSubFilter: "all" | "unimpl_outfit" | "unimpl_student";
  onCharSubFilterChange: (sub: "all" | "unimpl_outfit" | "unimpl_student") => void;
  mobSubFilter: "all" | "mob_student" | "enemy_boss";
  onMobSubFilterChange: (sub: "all" | "mob_student" | "enemy_boss") => void;
  stillSubFilter: "all" | "still" | "popup" | "pv";
  onStillSubFilterChange: (sub: "all" | "still" | "popup" | "pv") => void;
  pvGroupFilter: string;
  onPvGroupFilterChange: (group: string) => void;
  pvGroupOptions: PvGroupOption[];
  showWounded: boolean;
  onToggleWounded: () => void;
  onResetFilters: () => void;
  activeTotalCount: number;
}

export function GalleryFilterBar({
  activeTab,
  onTabChange,
  counts,
  isSpriteTab,
  isYonkomaTab,
  searchQuery,
  onSearchQueryChange,
  storyCatFilter,
  onStoryCatFilterChange,
  locationFilter,
  onLocationFilterChange,
  locationOptions,
  sortOrder,
  onSortOrderChange,
  yonkomaRegionFilter,
  onYonkomaRegionFilterChange,
  yonkomaStudentFilter,
  onYonkomaStudentFilterChange,
  yonkomaStudentOptions,
  yonkomaSortOrder,
  onYonkomaSortOrderChange,
  charSubFilter,
  onCharSubFilterChange,
  mobSubFilter,
  onMobSubFilterChange,
  stillSubFilter,
  onStillSubFilterChange,
  pvGroupFilter,
  onPvGroupFilterChange,
  pvGroupOptions,
  showWounded,
  onToggleWounded,
  onResetFilters,
  activeTotalCount,
}: GalleryFilterBarProps) {
  const tabs: {
    key: GalleryTab;
    label: string;
    sub: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      key: "characters",
      label: "未実装生徒・衣装",
      sub: counts.characters ? `${counts.characters}件` : "288件",
      icon: Users,
    },
    {
      key: "stills",
      label: "スチル / 1枚絵CG",
      sub: counts.stills ? `${counts.stills.toLocaleString()}枚` : "1,531枚",
      icon: Sparkles,
    },
    {
      key: "mobs",
      label: "モブ生徒・敵/ボス",
      sub: counts.mobs ? `${counts.mobs}件` : "115件",
      icon: ShieldAlert,
    },
    {
      key: "backgrounds",
      label: "背景イラスト",
      sub: counts.backgrounds
        ? `${counts.backgrounds.toLocaleString()}枚`
        : "1,006枚",
      icon: Layers,
    },
    {
      key: "yonkoma",
      label: "4コマ漫画",
      sub: counts.yonkoma ? `${counts.yonkoma.toLocaleString()}件` : "JP・海外",
      icon: BookOpen,
    },
  ];

  return (
    <>
      {/* Mode Switcher Bar */}
      <div className="bg-white/90 border-b border-sky-200/75 px-3 sm:px-6">
        <div className="max-w-7xl mx-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar py-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onTabChange(tab.key)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                  active
                    ? "bg-[#00aeef] text-white shadow-2xs"
                    : "text-slate-600 hover:bg-sky-50 hover:text-sky-800"
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 ${
                    active ? "text-white" : "text-sky-400"
                  }`}
                />
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                    active
                      ? "bg-white/25 text-white"
                      : "bg-sky-50 text-sky-700"
                  }`}
                >
                  {tab.sub}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter & Location ("どこで使われてるか") Controls */}
      <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 pt-4 sm:pt-5">
        <section className="bg-white rounded-2xl border border-sky-200/80 p-3 sm:p-4 shadow-2xs space-y-3">
          {isYonkomaTab ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
              {/* Keyword Search */}
              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchQueryChange(e.target.value)}
                  placeholder="生徒名・話数・話名/内容で検索（ひらがな・苗字・スペースAND対応）..."
                  className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-sky-400 focus:ring-2 focus:ring-sky-100 outline-none text-xs font-medium text-slate-800"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchQueryChange("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Yonkoma Student Filter */}
              <div className="md:col-span-4 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                <select
                  value={yonkomaStudentFilter}
                  onChange={(e) => onYonkomaStudentFilterChange(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-sky-400 outline-none text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <option value="all">登場生徒で絞り込み（すべて）</option>
                  {yonkomaStudentOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Yonkoma Sort Order */}
              <div className="md:col-span-3 flex items-center justify-end gap-1.5">
                <select
                  value={yonkomaSortOrder}
                  onChange={(e) =>
                    onYonkomaSortOrderChange(e.target.value as YonkomaSortOrder)
                  }
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-sky-400 outline-none text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <option value="newest">新しい順（最新話から）</option>
                  <option value="oldest">古い順（第1話から）</option>
                </select>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
              {/* Keyword Search */}
              <div className="md:col-span-4 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchQueryChange(e.target.value)}
                  placeholder={
                    isSpriteTab
                      ? "キャラ名・衣装・所属・登場話で検索..."
                      : "ファイル名・話名・ストーリー名で検索（ひらがな対応）..."
                  }
                  className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-sky-400 focus:ring-2 focus:ring-sky-100 outline-none text-xs font-medium text-slate-800"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchQueryChange("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Story Category Filter */}
              <div className="md:col-span-3 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  value={storyCatFilter}
                  onChange={(e) => onStoryCatFilterChange(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-sky-400 outline-none text-xs font-bold text-slate-700 cursor-pointer"
                >
                  {STORY_FILTER_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Where It Appears */}
              <div className="md:col-span-3 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                <select
                  value={locationFilter}
                  onChange={(e) => onLocationFilterChange(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-sky-400 outline-none text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <option value="all">どこで使われてるか（すべて）</option>
                  {locationOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Sort Order */}
              <div className="md:col-span-2 flex items-center justify-end gap-1.5">
                <select
                  value={sortOrder}
                  onChange={(e) =>
                    onSortOrderChange(e.target.value as "name" | "appearances")
                  }
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-sky-400 outline-none text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <option value="name">50音順（名前順）</option>
                  <option value="appearances">登場回数順</option>
                </select>
              </div>
            </div>
          )}

          {/* Sub-Filter Pills & Result Count */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-1.5">
              {activeTab === "characters" && (
                <>
                  {[
                    { key: "all", label: "すべて" },
                    { key: "unimpl_outfit", label: "未実装衣装違い" },
                    { key: "unimpl_student", label: "未実装生徒・NPC" },
                  ].map((pill) => (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() =>
                        onCharSubFilterChange(
                          pill.key as "all" | "unimpl_outfit" | "unimpl_student"
                        )
                      }
                      className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                        charSubFilter === pill.key
                          ? "bg-sky-500 text-white shadow-2xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </>
              )}

              {activeTab === "mobs" && (
                <>
                  {[
                    { key: "all", label: "すべて" },
                    { key: "mob_student", label: "モブ生徒・住民" },
                    { key: "enemy_boss", label: "敵・ボス・組織" },
                  ].map((pill) => (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() =>
                        onMobSubFilterChange(
                          pill.key as "all" | "mob_student" | "enemy_boss"
                        )
                      }
                      className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                        mobSubFilter === pill.key
                          ? "bg-sky-500 text-white shadow-2xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </>
              )}

              {activeTab === "stills" && (
                <div className="flex flex-wrap items-center gap-1.5 w-full">
                  {(
                    [
                      { id: "all", label: "すべて" },
                      { id: "still", label: "通常スチル" },
                      { id: "popup", label: "ミニスチル（ポップアップ）" },
                      { id: "pv", label: "PVカット集（コマ送り）" },
                    ] as const
                  ).map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => onStillSubFilterChange(pill.id)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer border ${
                        stillSubFilter === pill.id
                          ? "bg-[#00aeef] text-white border-[#00aeef] shadow-2xs"
                          : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-sky-50"
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}

                  {stillSubFilter === "pv" && pvGroupOptions.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 pl-2 ml-1 border-l border-slate-200">
                      <button
                        type="button"
                        onClick={() => onPvGroupFilterChange("all")}
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition cursor-pointer border ${
                          pvGroupFilter === "all"
                            ? "bg-violet-600 text-white border-violet-600"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-violet-50"
                        }`}
                      >
                        全PV
                      </button>
                      {pvGroupOptions.map(({ group, count }) => (
                        <button
                          key={group}
                          type="button"
                          onClick={() => onPvGroupFilterChange(group)}
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition cursor-pointer border ${
                            pvGroupFilter === group
                              ? "bg-violet-600 text-white border-violet-600"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-violet-50"
                          }`}
                        >
                          {group} ({count})
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === "yonkoma" && (
                <>
                  {(
                    [
                      {
                        key: "jp",
                        label: `日本版（ぶるーあーかいぶっ！） (${counts.yonkomaJp})`,
                      },
                      {
                        key: "global",
                        label: `グローバル版（海外4コマ） (${counts.yonkomaGlobal})`,
                      },
                      {
                        key: "all",
                        label: `すべて (${counts.yonkoma})`,
                      },
                    ] as const
                  ).map((pill) => (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => onYonkomaRegionFilterChange(pill.key)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer border ${
                        yonkomaRegionFilter === pill.key
                          ? "bg-[#00aeef] text-white border-[#00aeef] shadow-2xs"
                          : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-sky-50"
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </>
              )}

              {isSpriteTab && (
                <button
                  type="button"
                  onClick={onToggleWounded}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer border ${
                    showWounded
                      ? "bg-rose-500 text-white border-rose-500 shadow-2xs"
                      : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100"
                  }`}
                  title="デフォルトでは(負傷)差分を非表示にしています"
                >
                  {showWounded ? "(負傷) 表示中" : "(負傷) を表示"}
                </button>
              )}

              {(locationFilter !== "all" ||
                storyCatFilter !== "all" ||
                (activeTab === "stills" && stillSubFilter !== "all") ||
                (activeTab === "yonkoma" &&
                  (yonkomaStudentFilter !== "all" ||
                    yonkomaRegionFilter !== "jp")) ||
                searchQuery) && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-100 text-[11px] font-bold transition cursor-pointer"
                >
                  絞り込み解除
                </button>
              )}
            </div>

            <div className="text-[11px] font-bold text-slate-500">
              該当: <span className="text-slate-800">{activeTotalCount}件</span>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

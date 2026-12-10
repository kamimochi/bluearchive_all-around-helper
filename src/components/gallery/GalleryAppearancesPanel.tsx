"use client";

import React from "react";
import Link from "next/link";
import { ChevronRight, MapPin } from "lucide-react";
import {
  EpisodeAppearance,
  STORY_CATEGORY_BADGE,
  STORY_CATEGORY_LABELS,
} from "./types";

interface GalleryAppearancesPanelProps {
  appearances: EpisodeAppearance[];
  showAllEpisodes: boolean;
  onToggleShowAll: () => void;
}

export function GalleryAppearancesPanel({
  appearances,
  showAllEpisodes,
  onToggleShowAll,
}: GalleryAppearancesPanelProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
          <MapPin className="w-4 h-4 text-sky-500" />
          <span>
            どこで使われているか（登場ストーリー：{appearances.length}話）
          </span>
        </h3>
        {appearances.length > 24 && (
          <button
            type="button"
            onClick={onToggleShowAll}
            className="text-xs font-bold text-sky-600 hover:underline cursor-pointer"
          >
            {showAllEpisodes
              ? "一部のみ表示に戻す"
              : `全${appearances.length}話をすべて表示`}
          </button>
        )}
      </div>

      {appearances.length === 0 ? (
        <p className="text-xs text-slate-400 py-2">
          現在の絞り込み条件に一致する登場ストーリーはありません。
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[360px] overflow-y-auto pr-1">
          {(showAllEpisodes ? appearances : appearances.slice(0, 24)).map(
            (ap) => (
              <Link
                key={ap.id}
                href={`/story?ep=${encodeURIComponent(ap.id)}`}
                className="group p-2.5 rounded-xl border border-slate-200/80 hover:border-sky-400 hover:bg-sky-50/40 transition flex items-center justify-between gap-2"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-1.5 py-0.5 rounded-sm text-[9px] font-black border shrink-0 ${
                        STORY_CATEGORY_BADGE[ap.category] ||
                        "bg-slate-100 text-slate-700 border-slate-200"
                      }`}
                    >
                      {STORY_CATEGORY_LABELS[ap.category] || ap.category}
                    </span>
                    <span className="text-[10px] font-bold text-slate-500 truncate">
                      {ap.volume}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-800 truncate">
                    {ap.episodeNumber}「{ap.title}」
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-sky-600 shrink-0" />
              </Link>
            )
          )}
        </div>
      )}
    </div>
  );
}

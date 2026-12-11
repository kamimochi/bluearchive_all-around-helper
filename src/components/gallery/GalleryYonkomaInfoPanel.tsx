"use client";

import React from "react";
import { BookOpen, ExternalLink, Users, X } from "lucide-react";
import { GalleryYonkomaItem } from "./types";

interface GalleryYonkomaInfoPanelProps {
  item: GalleryYonkomaItem;
  selectedStudent: string;
  onSelectStudent: (studentName: string) => void;
}

export function GalleryYonkomaInfoPanel({
  item,
  selectedStudent,
  onSelectStudent,
}: GalleryYonkomaInfoPanelProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-4">
      {/* Formula Post Caption / Episode Summary */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-sky-500" />
            <span>公式ポスト紹介文・エピソード概要</span>
          </h3>
          {item.xUrl && (
            <a
              href={item.xUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 text-slate-700 hover:text-sky-700 border border-slate-200 hover:border-sky-300 text-[11px] font-bold transition"
            >
              <span>公式Xポストを開く</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        {item.caption ? (
          <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed whitespace-pre-line bg-slate-50/80 border border-slate-200/70 rounded-xl p-3">
            {item.caption}
          </p>
        ) : (
          <p className="text-xs text-slate-400 py-1">
            このエピソードの紹介文データはありません。
          </p>
        )}
      </div>

      {/* Featured Students */}
      <div className="space-y-2 pt-3 border-t border-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-black text-slate-700 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-sky-500" />
            <span>登場生徒（クリックで絞り込み）</span>
          </h4>
          {selectedStudent !== "all" && (
            <button
              type="button"
              onClick={() => onSelectStudent("all")}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>生徒絞り込みを解除 ({selectedStudent})</span>
            </button>
          )}
        </div>

        {item.characters.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {item.characters.map((charName) => {
              const isSelected = selectedStudent === charName;
              return (
                <button
                  key={charName}
                  type="button"
                  onClick={() =>
                    onSelectStudent(isSelected ? "all" : charName)
                  }
                  className={`px-2.5 py-1 rounded-full text-xs font-bold border transition cursor-pointer ${
                    isSelected
                      ? "bg-[#00aeef] text-white border-[#00aeef] shadow-2xs"
                      : "bg-sky-50/70 text-sky-800 border-sky-200/80 hover:bg-sky-100"
                  }`}
                  title={
                    isSelected
                      ? `${charName} の絞り込みを解除`
                      : `${charName} が登場する4コマに絞り込む`
                  }
                >
                  {charName}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-[11px] text-slate-400">登場生徒タグ未登録</p>
        )}
      </div>
    </div>
  );
}

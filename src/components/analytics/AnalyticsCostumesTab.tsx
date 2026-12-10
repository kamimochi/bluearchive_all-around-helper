"use client";

import React from "react";
import Link from "next/link";
import { getStudentIconUrl } from "@/lib/scheduleHelpers";
import type { CostumeThemeRow } from "@/lib/analyticsEngine";
import { availabilityChipClass } from "./shared";

interface AnalyticsCostumesTabProps {
  costumeThemes: CostumeThemeRow[];
  selectedThemeRow: CostumeThemeRow | undefined;
  onSelectTheme: (theme: string) => void;
}

export function AnalyticsCostumesTab({
  costumeThemes,
  selectedThemeRow,
  onSelectTheme,
}: AnalyticsCostumesTabProps) {
  const maxT = Math.max(1, ...costumeThemes.map((t) => t.count));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <section className="lg:col-span-7 bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3">
        <div>
          <h2 className="text-sm font-black text-[#163a63]">
            別衣装・バリエーションテーマ別 実装数ランキング
          </h2>
          <p className="text-[11px] text-slate-500">
            どの衣装テーマが多いか、クリックすると該当生徒一覧を確認できます。
          </p>
        </div>
        <div className="space-y-2">
          {costumeThemes.map((t) => {
            const active = selectedThemeRow?.theme === t.theme;
            return (
              <button
                key={t.theme}
                type="button"
                onClick={() => onSelectTheme(t.theme)}
                className={`w-full text-left p-2.5 rounded-xl border transition cursor-pointer ${
                  active
                    ? "bg-pink-50/70 border-[#f58a9b] ring-1 ring-pink-200"
                    : "bg-white border-slate-200 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-black">
                  <span className="text-slate-800">{t.theme}</span>
                  <span className="text-[#d94d6a]">{t.count}名</span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden flex">
                  <div
                    style={{ width: `${(t.count / maxT) * 100}%` }}
                    className="bg-[#f58a9b] h-full"
                  />
                </div>
                <div className="mt-1 flex flex-wrap gap-2 text-[10px] text-slate-500 font-semibold">
                  <span>
                    メイン3校 {t.mainSchoolCount} / サブ {t.subSchoolCount}
                  </span>
                  <span>
                    恒常 {t.permanentCount} / 限定・フェス {t.limitedFesCount} /
                    配布 {t.welfareCount}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {selectedThemeRow && (
        <section className="lg:col-span-5 bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3 h-fit lg:sticky lg:top-20">
          <div className="flex items-center justify-between pb-2 border-b border-pink-100">
            <div>
              <span className="text-[10.5px] font-black text-[#f58a9b]">
                COSTUME THEME
              </span>
              <h3 className="text-base font-black text-[#163a63]">
                「{selectedThemeRow.theme}」一覧
              </h3>
            </div>
            <span className="px-3 py-1 rounded-full bg-pink-50 text-[#d94d6a] text-xs font-black">
              {selectedThemeRow.count}名
            </span>
          </div>
          <div className="text-[11px] text-slate-500 font-semibold">
            登場年：{selectedThemeRow.years.join("・")}年
          </div>
          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-xl">
            {selectedThemeRow.students.map((s) => (
              <Link
                key={s.id}
                href={`/students?id=${s.id}`}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 hover:bg-sky-50 transition"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getStudentIconUrl(s.id)}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-lg object-cover bg-slate-100 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">
                      {s.name}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {s.school} ・ {s.releaseDateLabel}
                    </div>
                  </div>
                </div>
                <span
                  className={`px-1.5 py-0.2 rounded-full border text-[9.5px] font-bold shrink-0 ${availabilityChipClass(
                    s.availability
                  )}`}
                >
                  {s.availability}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

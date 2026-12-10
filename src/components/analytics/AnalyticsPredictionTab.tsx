"use client";

import React from "react";
import Link from "next/link";
import {
  ExternalLink,
  Flame,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  UserPlus,
} from "lucide-react";
import { getStudentIconUrl } from "@/lib/scheduleHelpers";
import {
  getFastThumbUrl,
  getWikiFileUrl,
  getWikiThumbUrl,
} from "@/lib/wikiImageUrl";
import type {
  AnalyzedStudent,
  FullAnalyticsReport,
  MonthHistoryRow,
} from "@/lib/analyticsEngine";
import { availabilityChipClass, type UnimplStudentGroup } from "./shared";

interface AnalyticsPredictionTabProps {
  report: FullAnalyticsReport;
  filteredUnimplemented: UnimplStudentGroup[];
  selectedMonthHistory: MonthHistoryRow | undefined;
  selectedSeasonMonth: number;
  setSelectedSeasonMonth: (month: number) => void;
  unimplQuery: string;
  setUnimplQuery: (q: string) => void;
  includeSpecialNpcs: boolean;
  setIncludeSpecialNpcs: (checked: boolean) => void;
  openDrawer: (
    title: string,
    students: AnalyzedStudent[],
    subtitle?: string
  ) => void;
}

export function AnalyticsPredictionTab({
  report,
  filteredUnimplemented,
  selectedMonthHistory,
  selectedSeasonMonth,
  setSelectedSeasonMonth,
  unimplQuery,
  setUnimplQuery,
  includeSpecialNpcs,
  setIncludeSpecialNpcs,
  openDrawer,
}: AnalyticsPredictionTabProps) {
  return (
    <div className="space-y-5">
      {/* Statistical Probability Forecast Hero */}
      <section className="rounded-2xl bg-gradient-to-br from-indigo-950 via-[#163a63] to-sky-900 text-white p-4 sm:p-6 shadow-md space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-sky-200 text-[10px] font-black">
              <Sparkles className="w-3 h-3 text-amber-300" />
              STATISTICAL PROBABILITY FORECAST
            </div>
            <h2 className="text-base sm:text-lg font-black tracking-tight">
              過去の傾向から見る「次回実装・次回開催」確率予測
            </h2>
            <p className="text-xs text-sky-100/90 leading-relaxed max-w-3xl">
              {report.prediction.forecast.nextSchoolProbabilities.length >= 3 && (
                <>
                  次回実装の有力学園は{" "}
                  <strong className="text-amber-300">
                    {report.prediction.forecast.nextSchoolProbabilities
                      .slice(0, 3)
                      .map((x) => `${x.label} (${x.probabilityPct}%)`)
                      .join(" / ")}
                  </strong>
                  。
                </>
              )}{" "}
              {report.prediction.forecast.nextRaidBossProbabilities.length >= 3 && (
                <>
                  次回総力戦ボスは{" "}
                  <strong className="text-sky-200">
                    {report.prediction.forecast.nextRaidBossProbabilities
                      .slice(0, 3)
                      .map((x) => `${x.label} (${x.probabilityPct}%)`)
                      .join(" / ")}
                  </strong>{" "}
                  の傾向です。
                </>
              )}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-xl bg-white/10 border border-white/15 text-[10.5px] font-bold text-sky-100 shrink-0">
            基準月: {report.prediction.forecast.targetMonth}月傾向反映
          </span>
        </div>

        {/* Top 3 Probability Panels Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          {/* 1. Next School Forecast */}
          <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black text-amber-300">
                次回実装「学園」予測 (Top 6)
              </h3>
              <span className="text-[10px] text-sky-200/80 font-bold">
                全校合計100%
              </span>
            </div>
            <div className="space-y-2">
              {report.prediction.forecast.nextSchoolProbabilities
                .slice(0, 6)
                .map((item, idx) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      item.students &&
                      openDrawer(
                        `${item.label} 実装生徒（${item.students.length}名）`,
                        item.students,
                        `予測確率 ${item.probabilityPct}% ・ ${item.reason}`
                      )
                    }
                    className="w-full text-left space-y-1 hover:bg-white/10 p-1.5 -mx-1.5 rounded-lg transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-black text-white truncate">
                        {idx + 1}. {item.label}
                      </span>
                      <span className="font-black text-amber-300 tabular-nums shrink-0">
                        {item.probabilityPct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                      <div
                        style={{
                          width: `${Math.min(100, item.probabilityPct * 2.8)}%`,
                        }}
                        className={
                          idx === 0
                            ? "h-full bg-amber-400"
                            : idx === 1
                              ? "h-full bg-sky-300"
                              : "h-full bg-sky-400/75"
                        }
                      />
                    </div>
                    <div className="text-[10px] text-sky-100/75 truncate">
                      {item.reason}
                    </div>
                  </button>
                ))}
            </div>
          </div>

          {/* 2. Next Total Assault Boss Forecast */}
          <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black text-rose-300">
                次回「総力戦ボス」予測 (Top 6)
              </h3>
              <span className="text-[10px] text-sky-200/80 font-bold">
                全ボス合計100%
              </span>
            </div>
            <div className="space-y-2">
              {report.prediction.forecast.nextRaidBossProbabilities
                .slice(0, 6)
                .map((item, idx) => (
                  <div key={item.key} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-black text-white truncate">
                        {idx + 1}. {item.label}
                      </span>
                      <span className="font-black text-rose-300 tabular-nums shrink-0">
                        {item.probabilityPct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                      <div
                        style={{
                          width: `${Math.min(100, item.probabilityPct * 2.8)}%`,
                        }}
                        className={
                          idx === 0
                            ? "h-full bg-rose-400"
                            : "h-full bg-rose-300/75"
                        }
                      />
                    </div>
                    <div className="text-[10px] text-sky-100/75 truncate">
                      {item.reason}
                    </div>
                  </div>
                ))}
            </div>
          </div>

          {/* 3. Next Grand Assault Boss Forecast */}
          <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black text-purple-300">
                次回「大決戦ボス」予測 (Top 6)
              </h3>
              <span className="text-[10px] text-sky-200/80 font-bold">
                全ボス合計100%
              </span>
            </div>
            <div className="space-y-2">
              {report.prediction.forecast.nextGrandAssaultBossProbabilities
                .slice(0, 6)
                .map((item, idx) => (
                  <div key={item.key} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-black text-white truncate">
                        {idx + 1}. {item.label}
                      </span>
                      <span className="font-black text-purple-300 tabular-nums shrink-0">
                        {item.probabilityPct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                      <div
                        style={{
                          width: `${Math.min(100, item.probabilityPct * 2.8)}%`,
                        }}
                        className={
                          idx === 0
                            ? "h-full bg-purple-400"
                            : "h-full bg-purple-300/75"
                        }
                      />
                    </div>
                    <div className="text-[10px] text-sky-100/75 truncate">
                      {item.reason}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>

        {/* Secondary 3 Probability Dimensions */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-xl bg-black/20 border border-white/10 p-3 space-y-2">
            <div className="text-[11px] font-black text-sky-200">
              次回実装「攻撃タイプ」確率
            </div>
            <div className="space-y-1.5">
              {report.prediction.forecast.nextBulletProbabilities.map((b) => (
                <div key={b.key} className="flex items-center gap-2 text-[11px]">
                  <span className="w-10 font-black text-white shrink-0">
                    {b.label}
                  </span>
                  <div className="flex-1 h-2 rounded-full bg-white/15 overflow-hidden">
                    <div
                      style={{ width: `${b.probabilityPct}%` }}
                      className={
                        b.label === "爆発"
                          ? "h-full bg-rose-400"
                          : b.label === "貫通"
                            ? "h-full bg-amber-400"
                            : b.label === "神秘"
                              ? "h-full bg-sky-400"
                              : "h-full bg-purple-400"
                      }
                    />
                  </div>
                  <span className="w-11 text-right font-black text-sky-100 tabular-nums">
                    {b.probabilityPct.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-black/20 border border-white/10 p-3 space-y-2">
            <div className="text-[11px] font-black text-sky-200">
              次回実装「募集区分 ＆ 新規/別衣装」確率
            </div>
            <div className="flex flex-wrap gap-1.5">
              {report.prediction.forecast.nextAvailabilityProbabilities.map(
                (a) => (
                  <span
                    key={a.key}
                    className="px-2 py-0.5 rounded-lg bg-white/10 border border-white/15 text-[10.5px] font-bold text-white"
                  >
                    {a.label}{" "}
                    <strong className="text-amber-300">
                      {a.probabilityPct.toFixed(1)}%
                    </strong>
                  </span>
                )
              )}
            </div>
            <div className="pt-1 border-t border-white/10 flex items-center gap-2">
              {report.prediction.forecast.nextKindProbabilities.map((k) => (
                <div
                  key={k.key}
                  className="flex-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-center"
                >
                  <div className="text-[10px] text-sky-200">{k.label}</div>
                  <div className="text-sm font-black text-white tabular-nums">
                    {k.probabilityPct.toFixed(1)}%
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-black/20 border border-white/10 p-3 space-y-1.5">
            <div className="text-[11px] font-black text-emerald-300">
              次回「復刻イベント」有力候補 (Top 4)
            </div>
            <div className="space-y-1.5">
              {report.prediction.forecast.nextRerunEventProbabilities
                .slice(0, 4)
                .map((ev, idx) => (
                  <div key={ev.key} className="text-[10.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white truncate">
                        {idx + 1}. {ev.label}
                      </span>
                      <span className="font-black text-emerald-300 tabular-nums shrink-0">
                        {ev.probabilityPct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="text-[9.5px] text-sky-200/70 truncate">
                      {ev.reason}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>

        <p className="text-[10.5px] text-sky-200/80 border-t border-white/10 pt-2.5 leading-relaxed">
          ※算出モデル：{report.prediction.forecast.methodologyNote}
        </p>
      </section>

      {/* Insight Bullets */}
      <section className="bg-gradient-to-br from-sky-50 to-white rounded-2xl border border-sky-200 p-4 sm:p-5 shadow-2xs space-y-2.5">
        <h2 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
          <TrendingUp className="w-4 h-4 text-[#00aeef]" />
          現在のデータから見る傾向サマリー
        </h2>
        <ul className="space-y-1.5 text-xs text-slate-700 font-medium list-disc pl-5">
          {report.prediction.bullets.map((b, idx) => (
            <li key={idx}>{b}</li>
          ))}
        </ul>
      </section>

      {/* Availability Cycle Breakdown */}
      <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3">
        <div>
          <h3 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#00aeef]" />
            募集区分別（恒常・限定・フェス・配布）実装周期 ＆ 経過日数
          </h3>
          <p className="text-[11px] text-slate-500">
            初期45名と同時開催バナーを整理した「ピックアップ波」ごとの平均周期と最終実装からの経過日数です（クリックで該当生徒一覧）。
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {report.availabilityCycles.map((row) => {
            const ratio = row.cycleRatio ?? 0;
            const pct = Math.min(100, Math.round(ratio * 100));
            const isDue = ratio >= 1;
            return (
              <button
                key={row.availability}
                type="button"
                onClick={() =>
                  openDrawer(
                    `${row.availability} 実装生徒（${row.total}名）`,
                    row.students,
                    `全体比 ${row.sharePct}% ・ 直近1年 ${row.recent365Count}名`
                  )
                }
                className="text-left rounded-xl border border-slate-200 hover:border-[#00aeef] hover:bg-sky-50/30 p-3 space-y-2 transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[11px] font-black ${availabilityChipClass(
                      row.availability
                    )}`}
                  >
                    {row.availability}
                  </span>
                  <span className="text-xs font-black text-slate-800">
                    {row.total}名{" "}
                    <span className="text-[10.5px] font-bold text-slate-400">
                      ({row.sharePct}%)
                    </span>
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    style={{
                      width: `${row.avgIntervalDays ? pct : 0}%`,
                    }}
                    className={`h-full ${
                      isDue ? "bg-rose-500" : "bg-[#00aeef]"
                    }`}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-black text-[#0284c7]">
                    {row.elapsedDays ?? 0}日経過
                  </span>
                  <span className="text-slate-500 font-bold">
                    {row.avgIntervalDays
                      ? `平均 約${row.avgIntervalDays}日`
                      : "データ少"}
                  </span>
                </div>
                <div className="text-[10.5px] text-slate-500 truncate">
                  直近：{row.lastStudent?.name ?? "—"} (
                  {row.lastStudent?.releaseDateLabel ?? "—"})
                </div>
                <div className="text-[10px] text-slate-400">
                  メイン {row.mainSchoolCount} / サブ {row.subSchoolCount} ・
                  直近1年 {row.recent365Count}名
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Overdue Schools by Release Cycle */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[
          {
            title: "メイン3校 実装サイクル経過度",
            rows: report.prediction.overdueMainSchools,
          },
          {
            title: "サブ学園 実装サイクル経過度（周期比・未実装日順）",
            rows: report.prediction.overdueSubSchools,
          },
        ].map((panel) => (
          <section
            key={panel.title}
            className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3"
          >
            <h3 className="text-sm font-black text-[#163a63]">
              {panel.title}
            </h3>
            <div className="space-y-2.5">
              {panel.rows.map((st) => {
                const ratio = st.cycleRatio ?? 0;
                const pct = Math.min(100, Math.round(ratio * 100));
                const isDue = ratio >= 1;
                return (
                  <button
                    key={st.school}
                    type="button"
                    onClick={() =>
                      openDrawer(
                        `${st.school} 実装生徒（${st.total}名）`,
                        st.students,
                        `固有 ${st.uniqueBaseCount}名 / 別衣装 ${st.altCount}名`
                      )
                    }
                    className="w-full text-left rounded-xl border border-slate-200 hover:border-[#00aeef] p-2.5 space-y-1.5 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span className="font-black text-slate-800">
                          {st.school}
                        </span>
                        <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                          計 {st.total}名（固有 {st.uniqueBaseCount} / 衣装{" "}
                          {st.altCount}）
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isDue && (
                          <span className="px-2 py-0.2 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black">
                            周期到達 ({ratio}x)
                          </span>
                        )}
                        <span className="font-black text-[#0284c7]">
                          {st.elapsedDays ?? 0}日経過
                        </span>
                      </div>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        style={{
                          width: `${
                            st.avgIntervalDays
                              ? pct
                              : Math.min(
                                  100,
                                  Math.round(((st.elapsedDays || 0) / 365) * 100)
                                )
                          }%`,
                        }}
                        className={`h-full ${
                          isDue ? "bg-rose-500" : "bg-[#00aeef]"
                        }`}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                      <span>
                        直近：{st.lastStudent?.name ?? "—"} (
                        {st.lastStudent?.releaseDateLabel ?? "—"})
                      </span>
                      <span>
                        平均間隔：
                        {st.avgIntervalDays
                          ? `約 ${st.avgIntervalDays}日`
                          : "データ少"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Recent 24 Implementations Sequence */}
      <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-[#163a63]">
              直近24名の実装リズム（新しい順）
            </h2>
            <p className="text-[11px] text-slate-500">
              メイン3校とサブ学園・通常と別衣装・限定と恒常がどの並びで投入されているかを直接追えます。
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {report.prediction.recentSequence.map((s) => (
            <Link
              key={s.id}
              href={`/students?id=${s.id}`}
              className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200 hover:border-[#00aeef] hover:bg-sky-50/50 transition"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getStudentIconUrl(s.id)}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-xl object-cover bg-slate-100 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-black text-slate-800 truncate">
                  {s.name}
                </div>
                <div className="flex flex-wrap items-center gap-1 mt-0.5">
                  <span
                    className={`px-1.5 py-0.2 rounded text-[9px] font-black ${
                      s.isMainSchool
                        ? "bg-sky-100 text-sky-800"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {s.school}
                  </span>
                  <span
                    className={`px-1.5 py-0.2 rounded border text-[9px] font-bold ${availabilityChipClass(
                      s.availability
                    )}`}
                  >
                    {s.availability}
                  </span>
                  <span className="text-[9.5px] text-slate-400">
                    {s.releaseDateLabel}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Seasonal / Monthly Historical Pattern */}
      {selectedMonthHistory && (
        <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-[#163a63]">
                月別（{selectedSeasonMonth}月）の歴代実装傾向
              </h2>
              <p className="text-[11px] text-slate-500">
                指定した月に過去実装された生徒と季節衣装テーマを表示します（初期45名除く）。
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSelectedSeasonMonth(m)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    selectedSeasonMonth === m
                      ? "bg-[#00aeef] text-white"
                      : "bg-sky-50 text-sky-800 hover:bg-sky-100"
                  }`}
                >
                  {m}月
                </button>
              ))}
            </div>
          </div>

          {selectedMonthHistory.themes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500 mr-1">
                {selectedSeasonMonth}月の主な衣装テーマ：
              </span>
              {selectedMonthHistory.themes.map((t) => (
                <span
                  key={t.theme}
                  className="px-2.5 py-0.5 rounded-full bg-pink-50 text-[#d94d6a] border border-pink-200 text-[11px] font-bold"
                >
                  {t.theme} ({t.count})
                </span>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2 max-h-80 overflow-y-auto">
            {selectedMonthHistory.students.map((s) => (
              <Link
                key={s.id}
                href={`/students?id=${s.id}`}
                className="flex items-center gap-2 p-1.5 rounded-xl border border-slate-200 hover:border-[#00aeef] transition"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getStudentIconUrl(s.id)}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-lg object-cover shrink-0 bg-slate-100"
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-slate-800 truncate">
                    {s.name}
                  </div>
                  <div className="text-[9.5px] text-slate-400">
                    {s.releaseYear}年 ・ {s.school}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Event Rerun Candidates & Long-Wait No-Alt Students */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3">
          <div>
            <h3 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
              <RefreshCw className="w-4 h-4 text-[#00aeef]" />
              イベント復刻待ち候補（未復刻・経過日数順）
            </h3>
            <p className="text-[11px] text-slate-500">
              初回開催から180日以上経過し、まだ復刻履歴がないストーリーイベントです。
            </p>
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {report.prediction.eventRerunCandidates.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">
                該当イベントが見つかりませんでした
              </div>
            ) : (
              report.prediction.eventRerunCandidates.map((ev) => (
                <div
                  key={ev.eventSchaleId}
                  className="rounded-xl border border-slate-200 p-2.5 flex items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-800 truncate">
                      {ev.title}
                    </div>
                    <div className="text-[10.5px] text-slate-400">
                      初回開催終了（{ev.firstEndDateLabel}）から{" "}
                      {ev.elapsedDaysSinceLast} 日経過
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black shrink-0 ${
                      ev.elapsedDaysSinceLast >= 350
                        ? "bg-amber-100 text-amber-800"
                        : "bg-sky-50 text-sky-700"
                    }`}
                  >
                    {ev.elapsedDaysSinceLast}日
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3">
          <div>
            <h3 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-[#f58a9b]" />
              別衣装未実装の古参生徒（実装が早い順）
            </h3>
            <p className="text-[11px] text-slate-500">
              まだ別衣装が1着も実装されていないベースキャラクターを古い順に表示します。
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-96 overflow-y-auto pr-1">
            {report.prediction.noAltLongWaitStudents.map((s) => (
              <Link
                key={s.id}
                href={`/students?id=${s.id}`}
                className="flex items-center gap-2 p-2 rounded-xl border border-slate-200 hover:border-[#00aeef] transition"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getStudentIconUrl(s.id)}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-lg object-cover shrink-0 bg-slate-100"
                />
                <div className="min-w-0">
                  <div className="text-xs font-black text-slate-800 truncate">
                    {s.name}
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">
                    {s.school} ・ {s.releaseDateLabel}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>

      {/* Unimplemented Students */}
      <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
              <UserPlus className="w-4 h-4 text-[#00aeef]" />
              プレイアブル未実装の生徒・NPC（立ち絵あり：
              {filteredUnimplemented.length}名）
            </h3>
            <p className="text-[11px] text-slate-500">
              ストーリーやギャラリーに立ち絵が存在する、未実装キャラクターの一覧です（登場話数が多い順）。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={unimplQuery}
                onChange={(e) => setUnimplQuery(e.target.value)}
                placeholder="名前・所属で絞込..."
                className="pl-7 pr-2.5 py-1 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#00aeef] text-xs outline-none w-44"
              />
            </div>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-bold text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeSpecialNpcs}
                onChange={(e) => setIncludeSpecialNpcs(e.target.checked)}
                className="accent-[#00aeef] w-3.5 h-3.5 cursor-pointer"
              />
              <span>特殊NPC・AI・敵勢力も含む</span>
            </label>

            <Link
              href="/gallery?tab=characters"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-[11px] font-bold transition"
            >
              <span>ギャラリーで見る</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {filteredUnimplemented.length === 0 ? (
          <div className="text-xs text-slate-400 py-8 text-center">
            条件に一致する未実装キャラクターが見つかりませんでした
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 max-h-[30rem] overflow-y-auto pr-1">
            {filteredUnimplemented.map((item) => {
              const sp = item.primarySprite;
              const firstExpr = sp.expressions?.[0] || "00";
              const fileName = `${sp.spritePrefix}${sp.spriteSep}${firstExpr}.png`;
              const fullUrl = getWikiFileUrl(fileName);
              const thumbUrl = getFastThumbUrl(fullUrl, 120, 58);
              const wikiFallback = getWikiThumbUrl(fileName, 160);

              return (
                <Link
                  key={item.baseName}
                  href={`/gallery?tab=characters&id=${encodeURIComponent(sp.uid)}`}
                  className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200 hover:border-[#00aeef] hover:bg-sky-50/40 transition"
                >
                  <div className="w-11 h-12 rounded-lg bg-slate-100 border border-slate-200/70 overflow-hidden flex items-center justify-center shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={thumbUrl}
                      alt={item.baseName}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-full w-auto object-contain"
                      onError={(e) => {
                        const img = e.currentTarget as HTMLImageElement;
                        if (
                          img.src.includes("/thumbs/") ||
                          img.src.includes("wsrv.nl")
                        ) {
                          img.src = wikiFallback;
                        } else if (img.src !== fullUrl) {
                          img.src = fullUrl;
                        }
                      }}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-black text-slate-800 truncate">
                      {item.baseName}
                    </div>
                    <div className="text-[10px] font-bold text-[#0284c7] truncate">
                      {item.affiliation}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      登場 {item.totalAppearances}話 ・ 立ち絵{" "}
                      {item.variants.length}種
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

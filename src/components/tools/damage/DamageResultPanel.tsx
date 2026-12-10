"use client";

import React, { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Pin,
  PinOff,
  TrendingUp,
} from "lucide-react";
import type { DamageCalcBreakdown } from "@/lib/damageCalc";
import type { PinnedComparison } from "./types";

interface DamageResultPanelProps {
  breakdown: DamageCalcBreakdown;
  castCount: number;
  bossHp: number;
  bossLabel: string;
  guaranteedCrit: boolean;
  pinned: PinnedComparison | null;
  onPinCurrent: () => void;
  onClearPin: () => void;
}

function formatDiffBadge(curr: number, prev: number): {
  text: string;
  positive: boolean;
  neutral: boolean;
} {
  const diff = curr - prev;
  if (Math.abs(diff) < 1) {
    return { text: "±0 (0.0%)", positive: false, neutral: true };
  }
  const pct = prev > 0 ? (diff / prev) * 100 : 0;
  const sign = diff > 0 ? "+" : "";
  return {
    text: `${sign}${diff.toLocaleString()} (${sign}${pct.toFixed(1)}%)`,
    positive: diff > 0,
    neutral: false,
  };
}

export function DamageResultPanel({
  breakdown,
  castCount,
  bossHp,
  bossLabel,
  guaranteedCrit,
  pinned,
  onPinCurrent,
  onClearPin,
}: DamageResultPanelProps) {
  const [detailsOpen, setDetailsOpen] = useState(false);

  const safeCasts = Math.max(1, Math.round(castCount || 1));
  const critRange = breakdown.totalCrit;
  const nonCritRange = breakdown.totalNonCrit;
  const expRange = breakdown.totalExpected;

  const maxScale = Math.max(1, critRange.max);
  const critMinPct = Math.max(0, Math.min(100, (critRange.min / maxScale) * 100));
  const critAvgPct = Math.max(0, Math.min(100, (critRange.avg / maxScale) * 100));
  const nonCritMinPct = Math.max(
    0,
    Math.min(100, (nonCritRange.min / maxScale) * 100)
  );
  const nonCritMaxPct = Math.max(
    0,
    Math.min(100, (nonCritRange.max / maxScale) * 100)
  );
  const nonCritAvgPct = Math.max(
    0,
    Math.min(100, (nonCritRange.avg / maxScale) * 100)
  );

  const expectedDiff = pinned
    ? formatDiffBadge(expRange.avg, pinned.expectedAvg)
    : null;
  const critDiff = pinned
    ? formatDiffBadge(critRange.avg, pinned.critAvg)
    : null;

  return (
    <div className="space-y-3">
      {/* Main Expected Damage Card */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950 text-white p-4 shadow-md border border-slate-800">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-extrabold text-sky-300 truncate">
              {bossLabel}
            </span>
            {safeCasts > 1 && (
              <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-200 text-[10px] font-black">
                ×{safeCasts}回
              </span>
            )}
          </div>

          {pinned ? (
            <button
              type="button"
              onClick={onClearPin}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/20 text-amber-200 hover:bg-amber-400/30 text-[10px] font-black transition cursor-pointer shrink-0"
            >
              <PinOff className="w-3 h-3" />
              <span>比較解除</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onPinCurrent}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 text-slate-200 hover:bg-white/20 text-[10px] font-black transition cursor-pointer shrink-0"
            >
              <Pin className="w-3 h-3" />
              <span>比較用に固定</span>
            </button>
          )}
        </div>

        <div className="flex items-baseline justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold text-slate-400">
              期待ダメージ
            </div>
            <div className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums text-white">
              {expRange.avg.toLocaleString()}
            </div>
          </div>

          {breakdown.bossHpPctExpected !== null && (
            <div className="text-right shrink-0">
              <div className="text-[10px] font-bold text-slate-400">
                HP比
              </div>
              <div className="text-lg font-black text-sky-300 tabular-nums">
                {breakdown.bossHpPctExpected}%
              </div>
            </div>
          )}
        </div>

        {/* Boss HP Progress Bar */}
        {bossHp > 0 && breakdown.bossHpPctExpected !== null && (
          <div className="mt-2.5">
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-300 transition-all duration-300"
                style={{
                  width: `${Math.min(100, breakdown.bossHpPctExpected)}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Comparison Diff Banner */}
        {pinned && expectedDiff && critDiff && (
          <div className="mt-3 pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-400 font-bold truncate">
              基準: {pinned.label}
            </span>
            <div className="flex items-center gap-2 font-black tabular-nums">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full ${
                  expectedDiff.neutral
                    ? "bg-white/10 text-slate-300"
                    : expectedDiff.positive
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-rose-500/20 text-rose-300"
                }`}
              >
                <TrendingUp className="w-3 h-3" />
                {expectedDiff.text}
              </span>
            </div>
          </div>
        )}

        {/* Key Metric Pills */}
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          <div className="rounded-xl bg-white/8 px-2.5 py-1.5">
            <div className="text-[10px] font-bold text-slate-400">会心率</div>
            <div className="text-xs font-black text-amber-300 tabular-nums">
              {guaranteedCrit
                ? "100% 確定"
                : `${(breakdown.critRate * 100).toFixed(1)}%`}
            </div>
          </div>
          <div className="rounded-xl bg-white/8 px-2.5 py-1.5">
            <div className="text-[10px] font-bold text-slate-400">会心倍率</div>
            <div className="text-xs font-black text-white tabular-nums">
              ×{breakdown.critDmgMult.toFixed(2)}
            </div>
          </div>
          <div className="rounded-xl bg-white/8 px-2.5 py-1.5">
            <div className="text-[10px] font-bold text-slate-400">防御軽減</div>
            <div className="text-xs font-black text-white tabular-nums">
              -{breakdown.defReductionPct.toFixed(1)}%
            </div>
          </div>
          <div className="rounded-xl bg-white/8 px-2.5 py-1.5">
            <div className="text-[10px] font-bold text-slate-400">
              {breakdown.hitRate < 0.999 ? "命中率" : "撃破目安"}
            </div>
            <div className="text-xs font-black text-white tabular-nums">
              {breakdown.hitRate < 0.999
                ? `${(breakdown.hitRate * 100).toFixed(1)}%`
                : breakdown.castsToKillCritAvg !== null
                ? `会心 ${breakdown.castsToKillCritAvg}発`
                : "-"}
            </div>
          </div>
        </div>
      </div>

      {/* Crit High/Low Range Card */}
      <div className="rounded-2xl bg-[#e6ebf1] border border-slate-200/90 p-3.5 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-black text-slate-800">
            会心発生時のダメージ幅
          </span>
          {critDiff && !critDiff.neutral && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                critDiff.positive
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-rose-100 text-rose-700"
              }`}
            >
              会心平均 {critDiff.text}
            </span>
          )}
        </div>

        {/* Crit Min / Avg / Max */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-white/85 border border-white px-2.5 py-2">
            <div className="text-[10px] font-extrabold text-slate-500">
              下振れ (最小)
            </div>
            <div className="text-sm sm:text-base font-black text-slate-900 tabular-nums mt-0.5">
              {critRange.min.toLocaleString()}
            </div>
            {breakdown.bossHpPctCritMin !== null && (
              <div className="text-[10px] font-bold text-slate-500 tabular-nums">
                {breakdown.bossHpPctCritMin}%
              </div>
            )}
          </div>

          <div className="rounded-xl bg-amber-50/95 border border-amber-200/80 px-2.5 py-2">
            <div className="text-[10px] font-extrabold text-amber-700">
              会心平均
            </div>
            <div className="text-sm sm:text-base font-black text-amber-800 tabular-nums mt-0.5">
              {critRange.avg.toLocaleString()}
            </div>
            {breakdown.bossHpPctCritAvg !== null && (
              <div className="text-[10px] font-bold text-amber-600 tabular-nums">
                {breakdown.bossHpPctCritAvg}%
              </div>
            )}
          </div>

          <div className="rounded-xl bg-orange-50/95 border border-orange-200/80 px-2.5 py-2">
            <div className="text-[10px] font-extrabold text-orange-700">
              上振れ (最大)
            </div>
            <div className="text-sm sm:text-base font-black text-orange-700 tabular-nums mt-0.5">
              {critRange.max.toLocaleString()}
            </div>
            {breakdown.bossHpPctCritMax !== null && (
              <div className="text-[10px] font-bold text-orange-600 tabular-nums">
                {breakdown.bossHpPctCritMax}%
              </div>
            )}
          </div>
        </div>

        {/* Visual Spread Bars */}
        <div className="space-y-2 pt-1">
          <div>
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 mb-1">
              <span>会心</span>
              <span className="tabular-nums">
                安定 {(breakdown.minStability * 100).toFixed(1)}% 〜 100%
              </span>
            </div>
            <div className="relative h-3 rounded-full bg-slate-300/60 overflow-hidden">
              <div
                className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-amber-400 to-orange-500"
                style={{
                  left: `${critMinPct}%`,
                  width: `${Math.max(2, 100 - critMinPct)}%`,
                }}
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-slate-900"
                style={{ left: `${critAvgPct}%` }}
              />
            </div>
          </div>

          {!guaranteedCrit && (
            <div>
              <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 mb-1">
                <span>非会心</span>
                <span className="tabular-nums">
                  {nonCritRange.min.toLocaleString()} /{" "}
                  <strong className="text-slate-800">
                    {nonCritRange.avg.toLocaleString()}
                  </strong>{" "}
                  / {nonCritRange.max.toLocaleString()}
                </span>
              </div>
              <div className="relative h-2.5 rounded-full bg-slate-300/60 overflow-hidden">
                <div
                  className="absolute top-0 bottom-0 rounded-full bg-slate-500"
                  style={{
                    left: `${nonCritMinPct}%`,
                    width: `${Math.max(2, nonCritMaxPct - nonCritMinPct)}%`,
                  }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-white"
                  style={{ left: `${nonCritAvgPct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Multiplier Breakdown Collapsible */}
      <div className="rounded-2xl bg-[#e6ebf1] border border-slate-200/90 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setDetailsOpen((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-black text-slate-800 cursor-pointer"
        >
          <span>倍率内訳</span>
          {detailsOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-600" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-600" />
          )}
        </button>

        {detailsOpen && (
          <div className="px-4 pb-3.5 pt-1 border-t border-slate-300/50 space-y-1.5 text-xs">
            {[
              {
                label: "実効攻撃力",
                val: Math.round(breakdown.effectiveAtk).toLocaleString(),
              },
              {
                label: "属性相性 (特効込)",
                val: `×${breakdown.finalTypeMult.toFixed(2)}`,
              },
              {
                label: "地形適性",
                val: `×${breakdown.terrainMult.toFixed(2)}`,
              },
              {
                label: "防御補正",
                val: `×${breakdown.defMult.toFixed(4)} (実効DEF ${Math.round(
                  breakdown.effectiveEnemyDef
                ).toLocaleString()})`,
              },
              {
                label: "Lv差補正",
                val: `×${breakdown.levelMult.toFixed(2)}`,
              },
              {
                label: "与ダメ倍率",
                val: `×${breakdown.damageBuffMult.toFixed(2)}`,
              },
              {
                label: "被ダメ増加",
                val: `×${breakdown.vulnMult.toFixed(2)}`,
              },
              {
                label: "実効会心値",
                val: `${Math.round(breakdown.effectiveCrit).toLocaleString()} (${(
                  breakdown.critRate * 100
                ).toFixed(1)}%)`,
              },
              {
                label: "安定値平均",
                val: `${(breakdown.avgStability * 100).toFixed(1)}%`,
              },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between py-1 border-b border-slate-200/60 last:border-b-0"
              >
                <span className="font-bold text-slate-600">{row.label}</span>
                <span className="font-black text-slate-900 tabular-nums">
                  {row.val}
                </span>
              </div>
            ))}
            <p className="pt-1.5 text-[10px] leading-relaxed text-slate-500 border-t border-slate-300/60">
              計算式（攻撃力・会心値）: (戦闘前ステータス[装備・PS込] + SP支援 + 固定値バフ − 固定値デバフ) × (100% + 割合バフ − 割合デバフ)
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

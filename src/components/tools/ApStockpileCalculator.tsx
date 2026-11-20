"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CAFE_RANK_SPECS,
  calculateApStockpile,
  HARD_AP_CAP,
  NATURAL_REGEN_PER_HOUR,
} from "@/lib/apCalc";
import { fetchScheduleCatalog } from "@/lib/scheduleHelpers";
import type { ScheduleItem } from "@/types/schedule";
import {
  AlertTriangle,
  BatteryCharging,
  CalendarClock,
  Coffee,
  Coins,
  Gem,
  Info,
  Mail,
  Sparkles,
} from "lucide-react";

function toDateTimeLocalValue(ms: number): string {
  const d = new Date(ms + 9 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(
    d.getUTCDate()
  )}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

function parseDateTimeLocalJst(val: string): number {
  if (!val) return Date.now() + 24 * 3600000;
  const parsed = Date.parse(`${val}:00+09:00`);
  return Number.isFinite(parsed) ? parsed : Date.now() + 24 * 3600000;
}

function formatJstShort(ms: number | null): string {
  if (!ms || !Number.isFinite(ms)) return "—";
  const d = new Date(ms + 9 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${pad(
    d.getUTCHours()
  )}:${pad(d.getUTCMinutes())}`;
}

export function ApStockpileCalculator() {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [targetStr, setTargetStr] = useState<string>(() => {
    const tomorrow = new Date(Date.now() + 24 * 3600 * 1000 + 9 * 3600 * 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${tomorrow.getUTCFullYear()}-${pad(
      tomorrow.getUTCMonth() + 1
    )}-${pad(tomorrow.getUTCDate())}T19:00`;
  });

  const [upcomingEvent, setUpcomingEvent] = useState<ScheduleItem | null>(null);

  const [senseiLevel, setSenseiLevel] = useState(90);
  const [currentAp, setCurrentAp] = useState(240);
  const [currentCafeStored, setCurrentCafeStored] = useState(0);
  const [currentMailboxAp, setCurrentMailboxAp] = useState(0);
  const [cafeRank, setCafeRank] = useState(10);
  const [useCustomCafe, setUseCustomCafe] = useState(false);
  const [customCafeRate, setCustomCafeRate] = useState(30.83);
  const [customCafeCap, setCustomCafeCap] = useState(740);

  const [dailyLoginMorningCount, setDailyLoginMorningCount] = useState(1);
  const [dailyLoginEveningCount, setDailyLoginEveningCount] = useState(1);
  const [dailyPvpTaskCount, setDailyPvpTaskCount] = useState(1);
  const [dailyCircleCount, setDailyCircleCount] = useState(1);
  const [weeklyMissionCount, setWeeklyMissionCount] = useState(1);
  const [apPackDays, setApPackDays] = useState(0);
  const [stoneRefreshesPerDay, setStoneRefreshesPerDay] = useState(3);
  const [stoneActiveDays, setStoneActiveDays] = useState(1);
  const [tacticalBuysPerDay, setTacticalBuysPerDay] = useState(4);
  const [tacticalActiveDays, setTacticalActiveDays] = useState(1);

  useEffect(() => {
    const now = Date.now();
    setNowMs(now);
    fetchScheduleCatalog()
      .then((cat) => {
        if (!cat?.items?.length) return;
        const nowSec = Math.floor(now / 1000);
        const nextEv = cat.items
          .filter(
            (i) =>
              i.category === "event" &&
              !i.isPermanentAddition &&
              i.startAt > nowSec
          )
          .sort((a, b) => a.startAt - b.startAt)[0];
        if (nextEv) setUpcomingEvent(nextEv);
      })
      .catch(() => {});
  }, []);

  const targetMs = useMemo(() => parseDateTimeLocalJst(targetStr), [targetStr]);

  const applyQuickTarget = (mode: "tomorrow4" | "tomorrow19" | "nextWed19") => {
    const baseNow = Date.now();
    setNowMs(baseNow);
    const jstNow = new Date(baseNow + 9 * 3600 * 1000);
    if (mode === "tomorrow4") {
      const t = new Date(
        Date.UTC(
          jstNow.getUTCFullYear(),
          jstNow.getUTCMonth(),
          jstNow.getUTCDate() + 1,
          4,
          0
        ) -
          9 * 3600 * 1000
      );
      setTargetStr(toDateTimeLocalValue(t.getTime()));
    } else if (mode === "tomorrow19") {
      const t = new Date(
        Date.UTC(
          jstNow.getUTCFullYear(),
          jstNow.getUTCMonth(),
          jstNow.getUTCDate() + 1,
          19,
          0
        ) -
          9 * 3600 * 1000
      );
      setTargetStr(toDateTimeLocalValue(t.getTime()));
    } else {
      const wd = jstNow.getUTCDay();
      const deltaDays = (3 - wd + 7) % 7 || 7;
      const t = new Date(
        Date.UTC(
          jstNow.getUTCFullYear(),
          jstNow.getUTCMonth(),
          jstNow.getUTCDate() + deltaDays,
          19,
          0
        ) -
          9 * 3600 * 1000
      );
      setTargetStr(toDateTimeLocalValue(t.getTime()));
    }
  };

  const result = useMemo(
    () =>
      calculateApStockpile({
        nowMs,
        targetMs,
        senseiLevel,
        currentAp,
        currentCafeStored,
        currentMailboxAp,
        cafeRank,
        customCafeRate: useCustomCafe ? customCafeRate : null,
        customCafeCap: useCustomCafe ? customCafeCap : null,
        dailyLoginMorningCount,
        dailyLoginEveningCount,
        dailyPvpTaskCount,
        dailyCircleCount,
        weeklyMissionCount,
        apPackDays,
        stoneRefreshesPerDay,
        stoneActiveDays,
        tacticalBuysPerDay,
        tacticalActiveDays,
      }),
    [
      nowMs,
      targetMs,
      senseiLevel,
      currentAp,
      currentCafeStored,
      currentMailboxAp,
      cafeRank,
      useCustomCafe,
      customCafeRate,
      customCafeCap,
      dailyLoginMorningCount,
      dailyLoginEveningCount,
      dailyPvpTaskCount,
      dailyCircleCount,
      weeklyMissionCount,
      apPackDays,
      stoneRefreshesPerDay,
      stoneActiveDays,
      tacticalBuysPerDay,
      tacticalActiveDays,
    ]
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Summary Result Card */}
        <section className="lg:col-span-5 bg-gradient-to-br from-[#0f2544] via-[#163a63] to-[#124c73] text-white rounded-2xl p-4 sm:p-5 shadow-md space-y-4 lg:sticky lg:top-[88px]">
          <div className="flex items-center justify-between border-b border-white/15 pb-3">
            <div className="flex items-center gap-2">
              <BatteryCharging className="w-5 h-5 text-emerald-300" />
              <div>
                <div className="text-[10px] font-bold text-sky-300 tracking-wider">
                  AP STOCKPILE PLANNER
                </div>
                <h3 className="text-base font-black">イベント開始時の持ち越しAP試算</h3>
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[11px] font-black text-sky-200">
              残り {result.hoursRemaining.toFixed(1)} 時間
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-black/25 border border-white/10 space-y-1">
            <div className="text-[11px] font-bold text-sky-200">
              目標時刻 ({formatJstShort(targetMs)}) に使用可能な最大AP
            </div>
            <div className="text-3xl font-black tracking-tight text-emerald-300">
              {result.totalUsableAtTarget.toLocaleString()}
              <span className="text-xs font-bold text-slate-300 ml-1.5">AP</span>
            </div>
            <div className="text-[11px] text-slate-300 flex flex-wrap gap-x-3 gap-y-0.5 pt-1">
              <span>手持ち: {result.pocketApAtTarget} / {HARD_AP_CAP}</span>
              <span>メール: {result.mailboxApAtTarget.toLocaleString()}</span>
              <span>カフェ回収: {result.cafeClaimAtTarget}</span>
            </div>
          </div>

          {/* Resource Cost Summary */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-white/10 space-y-1">
              <div className="text-[10.5px] font-bold text-sky-200 flex items-center gap-1">
                <Gem className="w-3.5 h-3.5 text-sky-300" />
                青輝石 消費合計
              </div>
              <div className="text-xl font-black text-white">
                {result.stoneCostTotal.toLocaleString()}
                <span className="text-[11px] font-bold text-slate-300 ml-1">石</span>
              </div>
              <div className="text-[10px] text-slate-300">
                +{result.stoneApTotal.toLocaleString()} AP ({stoneRefreshesPerDay}回 × {stoneActiveDays}日)
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white/10 space-y-1">
              <div className="text-[10.5px] font-bold text-amber-200 flex items-center gap-1">
                <Coins className="w-3.5 h-3.5 text-amber-300" />
                対抗戦コイン 消費
              </div>
              <div className="text-xl font-black text-white">
                {result.tacticalCoinsTotal.toLocaleString()}
                <span className="text-[11px] font-bold text-slate-300 ml-1">枚</span>
              </div>
              <div className="text-[10px] text-slate-300">
                +{result.tacticalApTotal.toLocaleString()} AP ({tacticalBuysPerDay}回 × {tacticalActiveDays}日)
              </div>
            </div>
          </div>

          {/* Mailbox 24h Window & Cafe Guidance */}
          <div className="space-y-2 text-[11px] border-t border-white/15 pt-3">
            <div className="flex items-start gap-2 p-2.5 rounded-xl bg-sky-500/20 border border-sky-400/30">
              <Mail className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-black text-sky-200">
                  メール送り込み開始ライン（24時間期限）
                </div>
                <div className="text-white font-bold">
                  {formatJstShort(result.safeMailStartMs)} 以降に上限999超過分をメールへ
                </div>
                <p className="text-[10px] text-sky-100/80 leading-relaxed">
                  手持ち上限(999AP)を超えた受け取り分はメールへ送られ、24時間で期限切れになります。この時刻以降の受け取りなら目標時刻まで消滅しません。
                </p>
              </div>
            </div>

            {result.wastedOverflowBeforeWindow > 0 && (
              <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-500/25 border border-rose-400/40">
                <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                <div className="text-rose-100">
                  <strong>期限切れ注意:</strong> 目標まで26時間以上あるため、石割りや報酬受取は{" "}
                  <strong>{formatJstShort(result.safeMailStartMs)}</strong> 以降へ寄せてください（早期受け取りで約 {result.wastedOverflowBeforeWindow} AP 失効リスク）。
                </div>
              </div>
            )}

            <div className="space-y-1 pt-1">
              {[
                [
                  "自然回復満タン予想",
                  result.naturalFullAtMs
                    ? `${formatJstShort(result.naturalFullAtMs)} (+${result.naturalRegenGained} AP)`
                    : `すでに自然上限 (${result.naturalCap}) 到達`,
                ],
                [
                  "カフェ1号店満タン所要",
                  `${result.cafeFillHours.toFixed(1)}時間 (${result.cafeCap} AP / ${result.cafeRate.toFixed(1)} AP/h)`,
                ],
                [
                  "中間回収カフェAP",
                  `${result.cafeCollectedBeforeTarget.toLocaleString()} AP`,
                ],
                [
                  "デイリー/ウィークリー/パック",
                  `${(result.dailyFixedApTotal + result.weeklyApTotal + result.packApTotal).toLocaleString()} AP`,
                ],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-2 text-slate-200">
                  <span className="text-slate-400">{k}</span>
                  <span className="font-bold text-white">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Right Controls (7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Target Date/Time Card */}
          <section className="bg-white rounded-2xl border border-sky-200/80 p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
                <CalendarClock className="w-4 h-4 text-[#00aeef]" />
                目標時刻（イベント開始・2倍期間など）
              </h3>
              <button
                type="button"
                onClick={() => setNowMs(Date.now())}
                className="text-[11px] font-bold text-[#0284c7] hover:underline cursor-pointer"
              >
                現在時刻を更新
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="datetime-local"
                value={targetStr}
                onChange={(e) => setTargetStr(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-sky-200 bg-sky-50/50 text-xs font-black text-slate-800 outline-none focus:border-[#00aeef]"
              />
              <button
                type="button"
                onClick={() => applyQuickTarget("tomorrow4")}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-sky-50 border border-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer"
              >
                明日 04:00
              </button>
              <button
                type="button"
                onClick={() => applyQuickTarget("tomorrow19")}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-sky-50 border border-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer"
              >
                明日 19:00
              </button>
              <button
                type="button"
                onClick={() => applyQuickTarget("nextWed19")}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-sky-50 border border-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer"
              >
                次回水曜 19:00
              </button>
              {upcomingEvent && (
                <button
                  type="button"
                  onClick={() => setTargetStr(toDateTimeLocalValue(upcomingEvent.startAt * 1000))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#00aeef] hover:bg-[#0284c7] text-white text-[11px] font-black cursor-pointer shadow-2xs"
                >
                  <Sparkles className="w-3 h-3" />
                  次回イベント ({upcomingEvent.title.slice(0, 14)})
                </button>
              )}
            </div>
          </section>

          {/* Current Inventory & Cafe Setup */}
          <section className="bg-white rounded-2xl border border-sky-200/80 p-4 shadow-2xs space-y-3">
            <h3 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
              <Coffee className="w-4 h-4 text-amber-500" />
              現在の所持AP ＆ カフェ1号店設定
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
              <label className="flex flex-col gap-0.5">
                <span className="font-bold text-slate-600">先生Lv (自然上限)</span>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={senseiLevel}
                  onChange={(e) => setSenseiLevel(Number(e.target.value) || 90)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-bold text-xs"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="font-bold text-slate-600">現在の手持ちAP</span>
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={currentAp}
                  onChange={(e) => setCurrentAp(Number(e.target.value) || 0)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-bold text-xs"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="font-bold text-slate-600">現在のカフェ蓄積AP</span>
                <input
                  type="number"
                  min={0}
                  max={740}
                  value={currentCafeStored}
                  onChange={(e) => setCurrentCafeStored(Number(e.target.value) || 0)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-bold text-xs"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="font-bold text-slate-600">既存メールAP合計</span>
                <input
                  type="number"
                  min={0}
                  value={currentMailboxAp}
                  onChange={(e) => setCurrentMailboxAp(Number(e.target.value) || 0)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-bold text-xs"
                />
              </label>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-600">
                  カフェ1号店ランク (快適度MAX時)
                </span>
                <label className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useCustomCafe}
                    onChange={(e) => setUseCustomCafe(e.target.checked)}
                    className="rounded border-slate-300 text-[#00aeef]"
                  />
                  手動で生成量・上限を指定
                </label>
              </div>
              {!useCustomCafe ? (
                <div className="flex flex-wrap gap-1">
                  {CAFE_RANK_SPECS.map((cr) => (
                    <button
                      key={cr.rank}
                      type="button"
                      onClick={() => setCafeRank(cr.rank)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                        cafeRank === cr.rank
                          ? "bg-amber-500 text-slate-950 shadow-2xs"
                          : "bg-slate-100 hover:bg-amber-50 text-slate-700"
                      }`}
                    >
                      R{cr.rank} ({cr.maxCap})
                    </button>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                  <label className="flex flex-col gap-0.5">
                    <span className="font-bold text-slate-600">1時間あたりAP生成量</span>
                    <input
                      type="number"
                      step="0.1"
                      value={customCafeRate}
                      onChange={(e) => setCustomCafeRate(Number(e.target.value) || 0)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-bold text-xs"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="font-bold text-slate-600">カフェ最大蓄積上限</span>
                    <input
                      type="number"
                      value={customCafeCap}
                      onChange={(e) => setCustomCafeCap(Number(e.target.value) || 0)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-bold text-xs"
                    />
                  </label>
                </div>
              )}
              <div className="flex items-center gap-1.5 text-[10.5px] text-slate-500 pt-0.5">
                <Info className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                <span>
                  自然回復速度は {NATURAL_REGEN_PER_HOUR} AP/時（6分に1）、カフェ2号店はクレジット専用でAPは生産されません。
                </span>
              </div>
            </div>
          </section>

          {/* Planned Purchases & Daily Missions */}
          <section className="bg-white rounded-2xl border border-sky-200/80 p-4 shadow-2xs space-y-3">
            <h3 className="text-sm font-black text-[#163a63]">
              期間中に受け取る予定のミッション・石割り・対抗戦ドリンク
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[11px]">
              <label className="flex flex-col gap-0.5">
                <span className="font-bold text-slate-600">デイリー朝ログイン (50AP/回)</span>
                <input
                  type="number"
                  min={0}
                  max={14}
                  value={dailyLoginMorningCount}
                  onChange={(e) => setDailyLoginMorningCount(Number(e.target.value) || 0)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-bold text-xs"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="font-bold text-slate-600">デイリー18時ログイン (50AP/回)</span>
                <input
                  type="number"
                  min={0}
                  max={14}
                  value={dailyLoginEveningCount}
                  onChange={(e) => setDailyLoginEveningCount(Number(e.target.value) || 0)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-bold text-xs"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="font-bold text-slate-600">戦術対抗戦参加ミッション (45AP)</span>
                <input
                  type="number"
                  min={0}
                  max={14}
                  value={dailyPvpTaskCount}
                  onChange={(e) => setDailyPvpTaskCount(Number(e.target.value) || 0)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-bold text-xs"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="font-bold text-slate-600">サークル訪問 (10AP/日)</span>
                <input
                  type="number"
                  min={0}
                  max={14}
                  value={dailyCircleCount}
                  onChange={(e) => setDailyCircleCount(Number(e.target.value) || 0)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-bold text-xs"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="font-bold text-slate-600">ウィークリー受取 (150AP×回数)</span>
                <input
                  type="number"
                  min={0}
                  max={4}
                  value={weeklyMissionCount}
                  onChange={(e) => setWeeklyMissionCount(Number(e.target.value) || 0)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-bold text-xs"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="font-bold text-slate-600">APパッケージ残数 (150AP/日)</span>
                <input
                  type="number"
                  min={0}
                  max={14}
                  value={apPackDays}
                  onChange={(e) => setApPackDays(Number(e.target.value) || 0)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-bold text-xs"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-[11px]">
              <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200 space-y-2">
                <div className="font-black text-sky-900">青輝石 AP回復 (1回 = 120 AP)</div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-0.5">
                    <span className="font-bold text-slate-600">1日あたり回数 (0〜20)</span>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={stoneRefreshesPerDay}
                      onChange={(e) => setStoneRefreshesPerDay(Number(e.target.value) || 0)}
                      className="px-2 py-1 rounded-lg border border-sky-200 bg-white font-bold text-xs"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="font-bold text-slate-600">割る日数</span>
                    <input
                      type="number"
                      min={0}
                      max={14}
                      value={stoneActiveDays}
                      onChange={(e) => setStoneActiveDays(Number(e.target.value) || 0)}
                      className="px-2 py-1 rounded-lg border border-sky-200 bg-white font-bold text-xs"
                    />
                  </label>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                <div className="font-black text-amber-900">戦術対抗戦コイン AP (1回 = 90 AP)</div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-0.5">
                    <span className="font-bold text-slate-600">1日あたり購入 (0〜4回)</span>
                    <input
                      type="number"
                      min={0}
                      max={4}
                      value={tacticalBuysPerDay}
                      onChange={(e) => setTacticalBuysPerDay(Number(e.target.value) || 0)}
                      className="px-2 py-1 rounded-lg border border-amber-200 bg-white font-bold text-xs"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="font-bold text-slate-600">購入日数</span>
                    <input
                      type="number"
                      min={0}
                      max={14}
                      value={tacticalActiveDays}
                      onChange={(e) => setTacticalActiveDays(Number(e.target.value) || 0)}
                      className="px-2 py-1 rounded-lg border border-amber-200 bg-white font-bold text-xs"
                    />
                  </label>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

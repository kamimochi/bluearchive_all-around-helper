"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { toR2AssetUrl } from "@/lib/r2Assets";
import { includesHiragana } from "@/lib/searchQueryParser";
import { fetchCachedJson } from "@/lib/clientDataCache";
import {
  Box,
  Calculator,
  Clock,
  ExternalLink,
  History,
  Loader2,
  Search,
  Shield,
  Skull,
  Sparkles,
  Swords,
  X,
} from "lucide-react";

const Asset3dViewer = dynamic(
  () => import("@/components/Asset3dViewer").then((m) => m.Asset3dViewer),
  { ssr: false }
);

export interface BossEnemyStat {
  id: number;
  name: string;
  rank: string;
  size: string | null;
  level: number;
  hp: number;
  atk: number;
  def: number;
  heal: number;
  accuracy: number;
  dodge: number;
  crit: number;
  critRes: number;
  critDmgPct: number;
  critDmgResPct: number;
  stability: number;
  bulletType: string;
  armorType: string;
}

export interface BossSkillEntry {
  code: string;
  name: string;
  desc: string;
  skillType: string;
  atgCost: number;
  icon: string;
}

export interface BossDifficultyEntry {
  index: number;
  code: string;
  label: string;
  level: number;
  bulletType: string;
  armorType: string;
  primaryEnemy: BossEnemyStat | null;
  enemies: BossEnemyStat[];
  skills: BossSkillEntry[];
}

export interface BossFloorEntry {
  floor: number;
  tier: number;
  level: number;
  bulletType: string;
  armorType: string;
  primaryEnemy: BossEnemyStat | null;
  enemies: BossEnemyStat[];
}

export interface BossModelRef {
  key: string;
  label: string;
  file: string;
  sizeKB: number;
  animCount: number;
}

export interface BossHistoryEntry {
  id: string;
  category: string;
  season?: number;
  startAt: number;
  endAt: number;
  terrain?: string;
  armorType?: string;
}

export interface BossEntry {
  id: string;
  kind: "raid" | "multi_floor";
  schaleId: number;
  devName: string;
  name: string;
  baseName?: string;
  armorType: string;
  bulletTypeNormal: string;
  bulletTypeInsane: string;
  terrains: string[];
  battleDuration: number;
  maxDifficultyLabel: string;
  portraitUrl: string;
  iconUrl?: string;
  models: BossModelRef[];
  difficulties?: BossDifficultyEntry[];
  floors?: BossFloorEntry[];
  tierSkills?: { tier: number; startFloor: number; skills: BossSkillEntry[] }[];
  history: BossHistoryEntry[];
  totalRuns: number;
}

export interface BossCatalogData {
  generatedAt: string;
  raidCount: number;
  mfrCount: number;
  model3dCount: number;
  bosses: BossEntry[];
}

const ARMOR_BADGE: Record<string, string> = {
  軽装備: "bg-rose-50 text-rose-700 border-rose-200",
  重装甲: "bg-amber-50 text-amber-800 border-amber-200",
  特殊装甲: "bg-sky-50 text-sky-700 border-sky-200",
  弾力装甲: "bg-purple-50 text-purple-700 border-purple-200",
  複合装甲: "bg-slate-100 text-slate-700 border-slate-300",
};

const BULLET_BADGE: Record<string, string> = {
  爆発: "bg-rose-50 text-rose-700 border-rose-200",
  貫通: "bg-amber-50 text-amber-800 border-amber-200",
  神秘: "bg-sky-50 text-sky-700 border-sky-200",
  振動: "bg-purple-50 text-purple-700 border-purple-200",
  ノーマル: "bg-slate-100 text-slate-600 border-slate-200",
};

const SKILL_TYPE_LABEL: Record<string, { label: string; cls: string }> = {
  Ex: { label: "EX", cls: "bg-rose-600 text-white" },
  Normal: { label: "NS", cls: "bg-sky-600 text-white" },
  Passive: { label: "PS", cls: "bg-amber-600 text-white" },
  Sub: { label: "SS", cls: "bg-emerald-600 text-white" },
};

function fmtNum(n: number): string {
  return Math.round(n).toLocaleString("ja-JP");
}

function fmtDate(unix: number): string {
  const d = new Date(unix * 1000 + 9 * 3600 * 1000);
  return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String(d.getUTCDate()).padStart(2, "0")}`;
}

export function BossEncyclopediaView({ initialBossId }: { initialBossId?: string }) {
  const [data, setData] = useState<BossCatalogData | null>(null);
  const [loading, setLoading] = useState(true);
  const [kindFilter, setKindFilter] = useState<"all" | "raid" | "multi_floor">("all");
  const [armorFilter, setArmorFilter] = useState<string>("ALL");
  const [query, setQuery] = useState("");
  const [selectedBossId, setSelectedBossId] = useState<string>(initialBossId || "raid-1");
  const [selectedDiffIdx, setSelectedDiffIdx] = useState<number>(5); // Default INSANE
  const [selectedFloor, setSelectedFloor] = useState<number>(99); // Default 99段階
  const [show3d, setShow3d] = useState<boolean>(false);
  const [selectedModelIdx, setSelectedModelIdx] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;
    fetchCachedJson<BossCatalogData>("/data/bossCatalog.json")
      .then((j) => {
        if (cancelled) return;
        setData(j);
        if (j?.bosses?.length) {
          if (initialBossId && j.bosses.some((b) => b.id === initialBossId)) {
            setSelectedBossId(initialBossId);
          } else {
            setSelectedBossId(j.bosses[0].id);
          }
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialBossId]);

  const filteredBosses = useMemo(() => {
    const list = data?.bosses || [];
    const q = query.trim();
    return list.filter((b) => {
      if (kindFilter !== "all" && b.kind !== kindFilter) return false;
      if (armorFilter !== "ALL" && b.armorType !== armorFilter) return false;
      if (q && !includesHiragana(`${b.name} ${b.devName} ${b.armorType} ${b.terrains.join(" ")}`, q)) {
        return false;
      }
      return true;
    });
  }, [data, kindFilter, armorFilter, query]);

  const activeBoss = useMemo(() => {
    const list = data?.bosses || [];
    return list.find((b) => b.id === selectedBossId) || filteredBosses[0] || list[0] || null;
  }, [data, selectedBossId, filteredBosses]);

  useEffect(() => {
    if (!activeBoss) return;
    setSelectedModelIdx(0);
    if (activeBoss.kind === "raid" && activeBoss.difficulties?.length) {
      const maxIdx = activeBoss.difficulties.length - 1;
      setSelectedDiffIdx((prev) => Math.min(prev, maxIdx));
    }
    if (activeBoss.kind === "multi_floor" && activeBoss.floors?.length) {
      setSelectedFloor((prev) => Math.min(Math.max(1, prev), activeBoss.floors!.length));
    }
  }, [activeBoss]);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-sky-200/80 p-12 text-center space-y-2">
        <Loader2 className="w-6 h-6 animate-spin text-[#00aeef] mx-auto" />
        <p className="text-xs font-bold text-slate-500">ボス図鑑データを読み込み中...</p>
      </div>
    );
  }

  if (!data || !activeBoss) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center text-xs font-bold text-rose-600">
        ボス図鑑データの読み込みに失敗しました。
      </div>
    );
  }

  const activeDiff: BossDifficultyEntry | null =
    activeBoss.kind === "raid" && activeBoss.difficulties
      ? activeBoss.difficulties[Math.min(selectedDiffIdx, activeBoss.difficulties.length - 1)] || null
      : null;

  const activeFloorEntry: BossFloorEntry | null =
    activeBoss.kind === "multi_floor" && activeBoss.floors
      ? activeBoss.floors[Math.min(Math.max(0, selectedFloor - 1), activeBoss.floors.length - 1)] || null
      : null;

  const primaryEnemy = activeDiff?.primaryEnemy || activeFloorEntry?.primaryEnemy || null;
  const enemyList = activeDiff?.enemies || activeFloorEntry?.enemies || [];
  const activeBullet = activeDiff?.bulletType || activeFloorEntry?.bulletType || activeBoss.bulletTypeNormal;
  const activeLevel = activeDiff?.level || activeFloorEntry?.level || 90;
  const activeStageLabel =
    activeBoss.kind === "raid"
      ? activeDiff?.label || "Insane"
      : `${activeFloorEntry?.floor || 99}段階 (Tier ${activeFloorEntry?.tier || 4})`;

  const activeSkills: BossSkillEntry[] = (() => {
    if (activeBoss.kind === "raid") return activeDiff?.skills || [];
    const tier = activeFloorEntry?.tier || 1;
    const match =
      activeBoss.tierSkills?.find((ts) => ts.tier === tier) ||
      activeBoss.tierSkills?.[activeBoss.tierSkills.length - 1];
    return match?.skills || [];
  })();

  const defReductionPct = primaryEnemy
    ? ((1 - 5000 / (5000 + 3 * primaryEnemy.def)) * 100).toFixed(1)
    : "0.0";

  const activeModel = activeBoss.models[selectedModelIdx] || activeBoss.models[0] || null;

  const dmgCalcHref = primaryEnemy
    ? `/tools?tab=damage&bossName=${encodeURIComponent(`${activeBoss.name} (${activeStageLabel})`)}&def=${primaryEnemy.def}&armor=${encodeURIComponent(activeBoss.armorType)}&hp=${primaryEnemy.hp}&lv=${activeLevel}&critRes=${primaryEnemy.critRes}&critDmgRes=${primaryEnemy.critDmgResPct}`
    : "/tools?tab=damage";

  return (
    <div className="space-y-4">
      {/* Top Filter Controls */}
      <div className="bg-white rounded-2xl border border-sky-200/80 p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all", label: `すべて (${data.bosses.length})` },
            { id: "raid", label: `総力戦・大決戦 (${data.raidCount})` },
            { id: "multi_floor", label: `制約解除決戦 (${data.mfrCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setKindFilter(tab.id as "all" | "raid" | "multi_floor")}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer ${
                kindFilter === tab.id
                  ? "bg-rose-600 text-white shadow-2xs"
                  : "bg-slate-50 text-slate-600 border border-slate-200 hover:bg-rose-50 hover:text-rose-700"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            {["ALL", "軽装備", "重装甲", "特殊装甲", "弾力装甲"].map((ar) => (
              <button
                key={ar}
                type="button"
                onClick={() => setArmorFilter(ar)}
                className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border transition cursor-pointer ${
                  armorFilter === ar
                    ? "bg-[#163a63] text-white border-[#163a63]"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-sky-50"
                }`}
              >
                {ar === "ALL" ? "全装甲" : ar}
              </button>
            ))}
          </div>

          <div className="relative w-48">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ボス名で検索..."
              className="w-full pl-8 pr-6 py-1 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-400 outline-none text-xs"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Sidebar: Boss Roster */}
        <aside className="lg:col-span-4 bg-white rounded-2xl border border-sky-200/80 shadow-2xs flex flex-col max-h-[340px] lg:max-h-[calc(100vh-210px)] overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-sky-100 flex items-center justify-between">
            <span className="text-xs font-black text-[#163a63] flex items-center gap-1.5">
              <Skull className="w-4 h-4 text-rose-500" />
              収録ボス一覧 ({filteredBosses.length})
            </span>
            <span className="text-[10px] font-bold text-sky-600">
              3Dモデル {data.model3dCount}体収録
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {filteredBosses.map((boss) => {
              const isActive = boss.id === activeBoss.id;
              return (
                <button
                  key={boss.id}
                  type="button"
                  onClick={() => setSelectedBossId(boss.id)}
                  className={`w-full flex items-center gap-2.5 p-2 rounded-xl border text-left transition cursor-pointer ${
                    isActive
                      ? "bg-rose-50/70 border-rose-400 ring-1 ring-rose-300/60"
                      : "bg-white border-slate-100 hover:border-sky-200 hover:bg-sky-50/40"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={toR2AssetUrl(boss.portraitUrl)}
                    alt={boss.name}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-xl object-cover bg-slate-900/10 shrink-0 border border-slate-200"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-black text-slate-800 truncate">
                        {boss.name}
                      </span>
                      {boss.models.length > 0 && (
                        <span className="px-1.5 py-0.2 rounded bg-sky-100 text-sky-700 text-[9px] font-black shrink-0">
                          3D
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        className={`px-1.5 py-0.2 rounded text-[9.5px] font-bold border ${
                          boss.kind === "multi_floor"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {boss.kind === "multi_floor" ? "制約解除" : "総力/大決戦"}
                      </span>
                      <span
                        className={`px-1.5 py-0.2 rounded text-[9.5px] font-bold border ${
                          ARMOR_BADGE[boss.armorType] || "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {boss.armorType}
                      </span>
                      <span className="text-[9.5px] text-slate-400 font-semibold">
                        {boss.maxDifficultyLabel}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Detail Panel */}
        <section className="lg:col-span-8 space-y-4">
          {/* Boss Header Banner + View Mode Toggle */}
          <div className="bg-white rounded-2xl border border-sky-200/80 shadow-2xs overflow-hidden">
            <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-[#163a63] to-slate-800 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={toR2AssetUrl(activeBoss.portraitUrl)}
                  alt={activeBoss.name}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-white/30 bg-slate-800 shrink-0 shadow-md"
                />
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-black">
                      {activeBoss.kind === "multi_floor" ? "制約解除決戦" : "総力戦・大決戦"}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-sky-400/25 text-sky-100 text-[10px] font-black">
                      {activeBoss.maxDifficultyLabel}
                    </span>
                    <span className="text-[10.5px] text-slate-300 font-semibold flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      制限 {Math.floor(activeBoss.battleDuration / 60)}分
                      {activeBoss.battleDuration % 60 > 0 ? `${activeBoss.battleDuration % 60}秒` : ""}
                    </span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-black tracking-tight truncate">
                    {activeBoss.name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="px-2 py-0.5 rounded-lg bg-white/95 text-slate-800 font-black">
                      装甲: {activeBoss.armorType}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-white/15 text-white font-bold">
                      攻撃: {activeBoss.bulletTypeNormal}
                      {activeBoss.bulletTypeInsane !== activeBoss.bulletTypeNormal
                        ? ` → Insane+ ${activeBoss.bulletTypeInsane}`
                        : ""}
                    </span>
                    {activeBoss.terrains.length > 0 && (
                      <span className="px-2 py-0.5 rounded-lg bg-white/15 text-sky-100 font-bold">
                        戦地: {activeBoss.terrains.join(" / ")}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap sm:flex-col items-stretch gap-1.5 shrink-0">
                {activeBoss.models.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShow3d((v) => !v)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      show3d
                        ? "bg-amber-400 text-slate-900 shadow-sm"
                        : "bg-[#00aeef] hover:bg-sky-400 text-white"
                    }`}
                  >
                    <Box className="w-4 h-4" />
                    <span>{show3d ? "3Dモデルを閉じる" : "3Dモデルを鑑賞"}</span>
                  </button>
                )}

                <Link
                  href={dmgCalcHref}
                  className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-black flex items-center justify-center gap-1.5 transition"
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span>ダメ計で試算</span>
                </Link>
              </div>
            </div>

            {/* Embedded Interactive 3D Boss Model Viewer */}
            {show3d && activeModel && (
              <div className="p-3.5 bg-slate-50 border-b border-sky-100 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeBoss.models.map((m, idx) => (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setSelectedModelIdx(idx)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-black transition cursor-pointer ${
                          selectedModelIdx === idx
                            ? "bg-[#00aeef] text-white"
                            : "bg-white border border-slate-200 text-slate-600 hover:bg-sky-50"
                        }`}
                      >
                        {m.label} ({m.animCount > 0 ? `${m.animCount}モーション` : "静止3D"})
                      </button>
                    ))}
                  </div>
                  <Link
                    href={`/sd-viewer?mode=boss&boss=${encodeURIComponent(activeModel.key)}`}
                    className="text-[11px] font-bold text-[#0284c7] hover:underline flex items-center gap-1"
                  >
                    <span>3Dビューアで全画面表示</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
                <div className="h-[430px]">
                  <Asset3dViewer
                    modelFile={activeModel.file}
                    title={activeModel.label}
                    subtitle={`Boss 3D Model (${activeBoss.devName})`}
                    sizeKB={activeModel.sizeKB}
                    kind="boss"
                    defaultTheme="dark"
                  />
                </div>
              </div>
            )}

            {/* Difficulty / Floor Selector */}
            <div className="p-4 border-b border-sky-100 bg-sky-50/40 space-y-2.5">
              {activeBoss.kind === "raid" && activeBoss.difficulties ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-[#163a63]">
                      難易度選択（全 {activeBoss.difficulties.length} 難易度）
                    </span>
                    <span className="text-[11px] font-bold text-slate-500">
                      推奨Lv {activeLevel} ・ 攻撃タイプ:{" "}
                      <span
                        className={`px-1.5 py-0.2 rounded border ${
                          BULLET_BADGE[activeBullet] || "bg-slate-100"
                        }`}
                      >
                        {activeBullet}
                      </span>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeBoss.difficulties.map((d, idx) => {
                      const active = idx === selectedDiffIdx;
                      const tierTone =
                        d.code === "LUNATIC"
                          ? "border-fuchsia-300 text-fuchsia-700"
                          : d.code === "TORMENT"
                            ? "border-rose-300 text-rose-700"
                            : d.code === "INSANE"
                              ? "border-amber-300 text-amber-800"
                              : "border-slate-200 text-slate-700";
                      return (
                        <button
                          key={d.code}
                          type="button"
                          onClick={() => setSelectedDiffIdx(idx)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black border transition cursor-pointer ${
                            active
                              ? "bg-[#163a63] text-white border-[#163a63] shadow-2xs"
                              : `bg-white hover:bg-sky-50 ${tierTone}`
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : activeBoss.floors ? (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-[#163a63]">
                      制約解除決戦 段階選択（1〜{activeBoss.floors.length}段階）
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-emerald-700">
                        現在: {selectedFloor}段階（敵Lv {activeLevel} / 攻撃 {activeBullet}）
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={activeBoss.floors.length}
                        value={selectedFloor}
                        onChange={(e) =>
                          setSelectedFloor(
                            Math.min(
                              activeBoss.floors!.length,
                              Math.max(1, Number(e.target.value) || 1)
                            )
                          )
                        }
                        className="w-16 px-2 py-0.5 rounded-lg border border-sky-200 bg-white text-xs font-black text-center"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 24, 49, 74, 99, 100, 110, 124]
                      .filter((f) => f <= activeBoss.floors!.length)
                      .map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setSelectedFloor(f)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-black border transition cursor-pointer ${
                            selectedFloor === f
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "bg-white text-slate-700 border-slate-200 hover:bg-emerald-50"
                          }`}
                        >
                          {f}段階
                        </button>
                      ))}
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={activeBoss.floors.length}
                    value={selectedFloor}
                    onChange={(e) => setSelectedFloor(Number(e.target.value))}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>
              ) : null}
            </div>

            {/* Primary Boss Stats Grid */}
            {primaryEnemy && (
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black text-[#163a63] flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-[#00aeef]" />
                    主要ステータス — {primaryEnemy.name}（{activeStageLabel}）
                  </h3>
                  <span className="text-[10.5px] font-bold text-slate-500">
                    防御による被ダメ軽減率: <strong className="text-rose-600">{defReductionPct}%</strong>
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { label: "最大HP", value: fmtNum(primaryEnemy.hp), tone: "bg-rose-50/70 border-rose-200 text-rose-800" },
                    { label: "攻撃力", value: fmtNum(primaryEnemy.atk), tone: "bg-amber-50/70 border-amber-200 text-amber-900" },
                    { label: "防御力", value: fmtNum(primaryEnemy.def), tone: "bg-sky-50/70 border-sky-200 text-sky-900" },
                    { label: "会心抵抗値", value: fmtNum(primaryEnemy.critRes), tone: "bg-indigo-50/70 border-indigo-200 text-indigo-900" },
                    { label: "会心ダメ抵抗", value: `${primaryEnemy.critDmgResPct}%`, tone: "bg-slate-50 border-slate-200 text-slate-800" },
                    { label: "命中値 / 回避値", value: `${fmtNum(primaryEnemy.accuracy)} / ${fmtNum(primaryEnemy.dodge)}`, tone: "bg-slate-50 border-slate-200 text-slate-800" },
                    { label: "会心値 / 安定値", value: `${fmtNum(primaryEnemy.crit)} / ${fmtNum(primaryEnemy.stability)}`, tone: "bg-slate-50 border-slate-200 text-slate-800" },
                    { label: "サイズ / Lv", value: `${primaryEnemy.size || "—"} / Lv.${activeLevel}`, tone: "bg-slate-50 border-slate-200 text-slate-800" },
                  ].map((cell) => (
                    <div
                      key={cell.label}
                      className={`rounded-xl border px-3 py-2 ${cell.tone}`}
                    >
                      <div className="text-[10px] font-bold opacity-75">{cell.label}</div>
                      <div className="text-sm font-black tabular-nums mt-0.5">{cell.value}</div>
                    </div>
                  ))}
                </div>

                {/* Additional Enemies / Parts Table */}
                {enemyList.length > 1 && (
                  <div className="pt-2 space-y-1.5">
                    <div className="text-[11px] font-black text-slate-600">
                      同難易度の出現ユニット・部位一覧 ({enemyList.length}体)
                    </div>
                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-left text-[11px] border-collapse">
                        <thead className="bg-slate-50 text-slate-500">
                          <tr>
                            <th className="px-2.5 py-1.5 font-bold">名称</th>
                            <th className="px-2.5 py-1.5 font-bold text-right">HP</th>
                            <th className="px-2.5 py-1.5 font-bold text-right">攻撃力</th>
                            <th className="px-2.5 py-1.5 font-bold text-right">防御力</th>
                            <th className="px-2.5 py-1.5 font-bold text-right">会心抵抗</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {enemyList.map((en, i) => (
                            <tr key={`${en.id}-${i}`} className="hover:bg-sky-50/40">
                              <td className="px-2.5 py-1.5 font-bold text-slate-800">
                                {en.name}
                              </td>
                              <td className="px-2.5 py-1.5 text-right font-mono font-bold text-rose-700">
                                {fmtNum(en.hp)}
                              </td>
                              <td className="px-2.5 py-1.5 text-right font-mono text-slate-700">
                                {fmtNum(en.atk)}
                              </td>
                              <td className="px-2.5 py-1.5 text-right font-mono text-sky-700">
                                {fmtNum(en.def)}
                              </td>
                              <td className="px-2.5 py-1.5 text-right font-mono text-slate-600">
                                {fmtNum(en.critRes)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Boss Skills Panel */}
          <div className="bg-white rounded-2xl border border-sky-200/80 p-4 shadow-2xs space-y-3">
            <h3 className="text-xs sm:text-sm font-black text-[#163a63] flex items-center gap-1.5">
              <Swords className="w-4 h-4 text-rose-500" />
              ボススキル一覧（{activeStageLabel}・全 {activeSkills.length} スキル）
            </h3>
            {activeSkills.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {activeSkills.map((sk) => {
                  const meta = SKILL_TYPE_LABEL[sk.skillType] || {
                    label: sk.skillType,
                    cls: "bg-slate-600 text-white",
                  };
                  return (
                    <div
                      key={sk.code}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-black shrink-0 ${meta.cls}`}>
                            {meta.label}
                          </span>
                          <span className="text-xs font-black text-slate-800 truncate">
                            {sk.name}
                          </span>
                        </div>
                        {sk.atgCost > 0 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 shrink-0">
                            ATG {sk.atgCost}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        {sk.desc || "（説明文なし）"}
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-400">この難易度のスキルデータはありません。</p>
            )}
          </div>

          {/* Past Holding History */}
          {activeBoss.history.length > 0 && (
            <div className="bg-white rounded-2xl border border-sky-200/80 p-4 shadow-2xs space-y-2.5">
              <h3 className="text-xs sm:text-sm font-black text-[#163a63] flex items-center gap-1.5">
                <History className="w-4 h-4 text-[#00aeef]" />
                過去の開催履歴（通算 {activeBoss.totalRuns} 回）
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {activeBoss.history.map((h) => (
                  <div
                    key={h.id}
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 text-[11px] flex items-center gap-1.5"
                  >
                    <span
                      className={`px-1.5 py-0.2 rounded text-[9.5px] font-black ${
                        h.category === "grand_assault"
                          ? "bg-purple-100 text-purple-700"
                          : h.category === "limit_break"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {h.category === "grand_assault"
                        ? "大決戦"
                        : h.category === "limit_break"
                          ? "制約解除"
                          : "総力戦"}
                      {h.season ? ` #${h.season}` : ""}
                    </span>
                    <span className="font-bold text-slate-700">{fmtDate(h.startAt)}</span>
                    {h.terrain && (
                      <span className="text-[10px] text-slate-500">({h.terrain})</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Search,
  Skull,
  SlidersHorizontal,
} from "lucide-react";
import type {
  BossDifficultyEntry,
  BossEnemyStat,
  BossEntry,
  BossFloorEntry,
} from "@/components/lab/BossEncyclopediaView";
import {
  ARMOR_TYPES,
  TERRAIN_KEYS,
  TERRAIN_LABELS,
  type ArmorType,
  type TerrainKey,
} from "@/lib/damageCalc";
import { toR2AssetUrl } from "@/lib/r2Assets";
import { includesHiragana } from "@/lib/searchQueryParser";
import {
  ARMOR_BADGE_CLASS,
  ARMOR_SOLID_CLASS,
  CompactNumInput,
  getTerrainIconUrl,
  type BossTargetState,
} from "./types";

interface BossSelectorPanelProps {
  bosses: BossEntry[];
  state: BossTargetState;
  onChange: React.Dispatch<React.SetStateAction<BossTargetState>>;
  linkedBossName: string | null;
  resolvedEnemy: {
    name: string;
    level: number;
    hp: number;
    def: number;
    critRes: number;
    critDmgResPct: number;
    dodge: number;
    armorType: ArmorType;
  };
}

const MFR_QUICK_FLOORS = [24, 49, 74, 99, 100, 124];

export function BossSelectorPanel({
  bosses,
  state,
  onChange,
  linkedBossName,
  resolvedEnemy,
}: BossSelectorPanelProps) {
  const [open, setOpen] = useState(true);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [showStatsEdit, setShowStatsEdit] = useState(false);

  const selectedBoss = useMemo(
    () => bosses.find((b) => b.id === state.bossId) || bosses[0] || null,
    [bosses, state.bossId]
  );

  const filteredBosses = useMemo(() => {
    if (!query.trim()) return bosses;
    return bosses.filter(
      (b) =>
        includesHiragana(b.name, query) ||
        (b.baseName ? includesHiragana(b.baseName, query) : false)
    );
  }, [bosses, query]);

  const raidBosses = useMemo(
    () => filteredBosses.filter((b) => b.kind === "raid"),
    [filteredBosses]
  );
  const mfrBosses = useMemo(
    () => filteredBosses.filter((b) => b.kind === "multi_floor"),
    [filteredBosses]
  );

  const activeDiff: BossDifficultyEntry | null = useMemo(() => {
    if (!selectedBoss || selectedBoss.kind !== "raid") return null;
    const diffs = selectedBoss.difficulties || [];
    return (
      diffs.find((d) => d.index === state.difficultyIndex) ||
      diffs[diffs.length - 1] ||
      null
    );
  }, [selectedBoss, state.difficultyIndex]);

  const activeFloor: BossFloorEntry | null = useMemo(() => {
    if (!selectedBoss || selectedBoss.kind !== "multi_floor") return null;
    const floors = selectedBoss.floors || [];
    return (
      floors.find((f) => f.floor === state.floorNumber) ||
      floors[floors.length - 1] ||
      null
    );
  }, [selectedBoss, state.floorNumber]);

  const enemies: BossEnemyStat[] = useMemo(() => {
    if (selectedBoss?.kind === "raid") return activeDiff?.enemies || [];
    if (selectedBoss?.kind === "multi_floor") return activeFloor?.enemies || [];
    return [];
  }, [selectedBoss, activeDiff, activeFloor]);

  const selectBoss = (boss: BossEntry) => {
    const defaultDiff =
      boss.kind === "raid" && boss.difficulties?.length
        ? boss.difficulties[Math.min(6, boss.difficulties.length - 1)]
        : null;
    const defaultFloor =
      boss.kind === "multi_floor" && boss.floors?.length
        ? boss.floors[Math.min(98, boss.floors.length - 1)]
        : null;
    const firstTerrain = (boss.terrains?.[0] === "市街地"
      ? "Street"
      : boss.terrains?.[0] === "屋内"
      ? "Indoor"
      : boss.terrains?.[0] === "屋外"
      ? "Outdoor"
      : state.terrain) as TerrainKey;

    onChange((prev) => ({
      ...prev,
      mode: "boss",
      bossId: boss.id,
      difficultyIndex: defaultDiff ? defaultDiff.index : 0,
      floorNumber: defaultFloor ? defaultFloor.floor : 99,
      enemyIndex: 0,
      armorOverride: null,
      terrain: firstTerrain,
    }));
    setPickerOpen(false);
    setQuery("");
  };

  const bossTerrainSet = useMemo(() => {
    const map = new Set<TerrainKey>();
    for (const t of selectedBoss?.terrains || []) {
      if (t === "市街地") map.add("Street");
      if (t === "屋外") map.add("Outdoor");
      if (t === "屋内") map.add("Indoor");
    }
    return map;
  }, [selectedBoss]);

  const minFloor = selectedBoss?.floors?.[0]?.floor ?? 1;
  const maxFloor =
    selectedBoss?.floors?.[selectedBoss.floors.length - 1]?.floor ?? 124;

  const bossIconSrc =
    selectedBoss?.portraitUrl
      ? toR2AssetUrl(selectedBoss.portraitUrl)
      : null;

  return (
    <section
      className={`relative rounded-2xl bg-[#e6ebf1] border border-slate-200/90 shadow-sm overflow-visible ${
        pickerOpen ? "z-30" : "z-10"
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-300/60">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 text-sm font-black text-slate-800 cursor-pointer"
        >
          {open ? (
            <ChevronUp className="w-4 h-4 text-slate-600" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-600" />
          )}
          <span>ボス・敵設定</span>
          <span className="px-2 py-0.5 rounded-full bg-white/80 text-slate-700 text-[11px] font-extrabold">
            {state.mode === "boss" && selectedBoss
              ? `${selectedBoss.name} ${
                  selectedBoss.kind === "raid"
                    ? activeDiff?.label || ""
                    : `${state.floorNumber}段階`
                }`
              : state.customName || "カスタム敵"}
          </span>
        </button>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-full bg-white/70 p-0.5 border border-slate-200/80">
            <button
              type="button"
              onClick={() => onChange((p) => ({ ...p, mode: "boss" }))}
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold transition cursor-pointer ${
                state.mode === "boss"
                  ? "bg-slate-800 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              ボス
            </button>
            <button
              type="button"
              onClick={() => onChange((p) => ({ ...p, mode: "custom" }))}
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold transition cursor-pointer ${
                state.mode === "custom"
                  ? "bg-slate-800 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              カスタム
            </button>
          </div>

          <Link
            href="/lab?tab=boss"
            title="ボス図鑑を開く"
            className="w-7 h-7 rounded-full bg-white/80 border border-slate-200/80 flex items-center justify-center text-slate-600 hover:text-sky-700 transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {open && (
        <div className="p-3.5 sm:p-4 space-y-3">
          {state.mode === "custom" && linkedBossName && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-amber-50/90 border border-amber-200 text-xs font-bold text-amber-800">
              <span>図鑑連携: {linkedBossName}</span>
              <button
                type="button"
                onClick={() => onChange((p) => ({ ...p, mode: "boss" }))}
                className="text-[11px] underline cursor-pointer"
              >
                ボス選択へ
              </button>
            </div>
          )}

          {state.mode === "boss" && selectedBoss ? (
            <>
              {/* Boss Picker Combobox */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPickerOpen((v) => !v)}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-2xl bg-white/90 border border-slate-200/90 hover:border-sky-400 transition cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {bossIconSrc ? (
                      <img
                        src={bossIconSrc}
                        alt={selectedBoss.name}
                        className="w-9 h-9 rounded-xl object-cover bg-slate-800 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-xl bg-slate-800 text-white flex items-center justify-center shrink-0">
                        <Skull className="w-4 h-4" />
                      </div>
                    )}
                    <div className="text-left min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-black text-slate-900 truncate">
                          {selectedBoss.name}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                            ARMOR_BADGE_CLASS[resolvedEnemy.armorType]
                          }`}
                        >
                          {resolvedEnemy.armorType}
                        </span>
                      </div>
                      <div className="text-[11px] font-bold text-slate-500">
                        {selectedBoss.kind === "raid"
                          ? "総力戦 / 大決戦"
                          : "制約解除決戦"}
                      </div>
                    </div>
                  </div>
                  <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                </button>

                {pickerOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setPickerOpen(false)}
                    />
                    <div className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-2xl bg-white border border-slate-200 shadow-2xl p-2.5 max-h-80 overflow-y-auto">
                    <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-full bg-slate-100 mb-2">
                      <Search className="w-3.5 h-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="ボス名で検索"
                        autoFocus
                        className="w-full bg-transparent text-xs font-bold text-slate-800 focus:outline-none"
                      />
                    </div>

                    {raidBosses.length > 0 && (
                      <div className="mb-2">
                        <div className="px-2 py-1 text-[10px] font-black text-slate-400">
                          総力戦・大決戦
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                          {raidBosses.map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => selectBoss(b)}
                              className={`flex items-center gap-2 px-2 py-1.5 rounded-xl text-left transition cursor-pointer ${
                                b.id === selectedBoss.id
                                  ? "bg-sky-50 ring-1 ring-sky-400"
                                  : "hover:bg-slate-50"
                              }`}
                            >
                              <img
                                src={toR2AssetUrl(b.portraitUrl)}
                                alt={b.name}
                                className="w-7 h-7 rounded-lg object-cover bg-slate-800 shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-extrabold text-slate-800 truncate">
                                  {b.name}
                                </div>
                                <div className="text-[10px] font-bold text-slate-500">
                                  {b.armorType}
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {mfrBosses.length > 0 && (
                      <div>
                        <div className="px-2 py-1 text-[10px] font-black text-slate-400">
                          制約解除決戦
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                          {mfrBosses.map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => selectBoss(b)}
                              className={`flex items-center gap-2 px-2 py-1.5 rounded-xl text-left transition cursor-pointer ${
                                b.id === selectedBoss.id
                                  ? "bg-sky-50 ring-1 ring-sky-400"
                                  : "hover:bg-slate-50"
                              }`}
                            >
                              <img
                                src={toR2AssetUrl(b.portraitUrl)}
                                alt={b.name}
                                className="w-7 h-7 rounded-lg object-cover bg-slate-800 shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-extrabold text-slate-800 truncate">
                                  {b.name}
                                </div>
                                <div className="text-[10px] font-bold text-slate-500">
                                  {b.armorType}
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  </>
                )}
              </div>

              {/* Difficulty / Floor Selector */}
              {selectedBoss.kind === "raid" && selectedBoss.difficulties && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedBoss.difficulties.map((d) => {
                    const active = activeDiff?.index === d.index;
                    return (
                      <button
                        key={d.code}
                        type="button"
                        onClick={() =>
                          onChange((p) => ({
                            ...p,
                            difficultyIndex: d.index,
                            enemyIndex: 0,
                          }))
                        }
                        className={`px-2.5 py-1 rounded-full text-[11px] font-black transition cursor-pointer ${
                          active
                            ? "bg-slate-800 text-white shadow-2xs"
                            : "bg-white/80 text-slate-700 hover:bg-white"
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedBoss.kind === "multi_floor" && selectedBoss.floors && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2.5">
                    <input
                      type="range"
                      min={minFloor}
                      max={maxFloor}
                      value={state.floorNumber}
                      onChange={(e) =>
                        onChange((p) => ({
                          ...p,
                          floorNumber: Number(e.target.value),
                          enemyIndex: 0,
                        }))
                      }
                      className="flex-1 accent-slate-800 cursor-pointer"
                    />
                    <span className="px-2.5 py-0.5 rounded-full bg-white text-xs font-black text-slate-900 tabular-nums shrink-0">
                      {state.floorNumber}段階
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {MFR_QUICK_FLOORS.filter(
                      (f) => f >= minFloor && f <= maxFloor
                    ).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() =>
                          onChange((p) => ({
                            ...p,
                            floorNumber: f,
                            enemyIndex: 0,
                          }))
                        }
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold transition cursor-pointer ${
                          state.floorNumber === f
                            ? "bg-slate-800 text-white"
                            : "bg-white/75 text-slate-700 hover:bg-white"
                        }`}
                      >
                        {f}段階
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Multi-part / Target Switcher */}
              {enemies.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {enemies.map((en, idx) => (
                    <button
                      key={`${en.id}-${idx}`}
                      type="button"
                      onClick={() =>
                        onChange((p) => ({ ...p, enemyIndex: idx }))
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                        state.enemyIndex === idx
                          ? "bg-sky-600 text-white"
                          : "bg-white/80 text-slate-700 hover:bg-white"
                      }`}
                    >
                      {en.name}
                      <span className="ml-1 opacity-75">DEF {en.def}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Terrain & Armor Override (for Grand Assault / Mock variations) */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1">
                  {TERRAIN_KEYS.map((t) => {
                    const active = state.terrain === t;
                    const isNative = bossTerrainSet.has(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => onChange((p) => ({ ...p, terrain: t }))}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold transition cursor-pointer ${
                          active
                            ? "bg-slate-800 text-white"
                            : "bg-white/80 text-slate-700 hover:bg-white"
                        }`}
                      >
                        <img
                          src={getTerrainIconUrl(t)}
                          alt={TERRAIN_LABELS[t]}
                          className={`w-3.5 h-3.5 object-contain ${
                            active ? "brightness-200" : "invert opacity-75"
                          }`}
                        />
                        <span>{TERRAIN_LABELS[t]}</span>
                        {isNative && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              active ? "bg-sky-400" : "bg-sky-500"
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {ARMOR_TYPES.filter((a) => a !== "複合装甲").map((armor) => {
                    const active = resolvedEnemy.armorType === armor;
                    return (
                      <button
                        key={armor}
                        type="button"
                        onClick={() =>
                          onChange((p) => ({
                            ...p,
                            armorOverride: armor,
                          }))
                        }
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black transition cursor-pointer ${
                          active
                            ? ARMOR_SOLID_CLASS[armor]
                            : "bg-white/75 text-slate-600 hover:bg-white"
                        }`}
                      >
                        {armor.replace("装甲", "").replace("装備", "")}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            /* Custom Enemy Mode */
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={state.customName}
                  onChange={(e) =>
                    onChange((p) => ({ ...p, customName: e.target.value }))
                  }
                  placeholder="敵の名前"
                  className="flex-1 min-w-[140px] bg-white/90 border border-slate-200 rounded-full px-3 py-1 text-xs font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
                <div className="flex items-center gap-1">
                  {TERRAIN_KEYS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => onChange((p) => ({ ...p, terrain: t }))}
                      className={`px-2 py-1 rounded-full text-[11px] font-extrabold cursor-pointer ${
                        state.terrain === t
                          ? "bg-slate-800 text-white"
                          : "bg-white/80 text-slate-700"
                      }`}
                    >
                      {TERRAIN_LABELS[t]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                {ARMOR_TYPES.map((armor) => (
                  <button
                    key={armor}
                    type="button"
                    onClick={() =>
                      onChange((p) => ({ ...p, customArmor: armor }))
                    }
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-black cursor-pointer ${
                      state.customArmor === armor
                        ? ARMOR_SOLID_CLASS[armor]
                        : "bg-white/80 text-slate-600"
                    }`}
                  >
                    {armor}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Compact Boss Stat Pills */}
          <div className="rounded-xl bg-white/75 border border-white/80 px-3 py-2">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-extrabold text-slate-700 tabular-nums">
                <span>Lv.{resolvedEnemy.level}</span>
                <span>HP {resolvedEnemy.hp.toLocaleString()}</span>
                <span>防御 {resolvedEnemy.def.toLocaleString()}</span>
                <span>会心抵抗 {resolvedEnemy.critRes}</span>
                <span>会心ダメ抵抗 {resolvedEnemy.critDmgResPct}%</span>
                <span>回避 {resolvedEnemy.dodge}</span>
              </div>
              {state.mode === "custom" ? (
                <button
                  type="button"
                  onClick={() => setShowStatsEdit((v) => !v)}
                  className="p-1 rounded-full bg-slate-100 text-slate-600 hover:text-slate-900 cursor-pointer shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>

            {(state.mode === "custom" || showStatsEdit) && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200/70">
                <label className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-600">
                  <span>Lv</span>
                  <CompactNumInput
                    value={state.customLevel}
                    min={1}
                    max={150}
                    onChange={(v) =>
                      onChange((p) => ({ ...p, customLevel: v }))
                    }
                    className="w-16"
                  />
                </label>
                <label className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-600">
                  <span>防御</span>
                  <CompactNumInput
                    value={state.customDef}
                    min={0}
                    onChange={(v) => onChange((p) => ({ ...p, customDef: v }))}
                    className="w-20"
                  />
                </label>
                <label className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-600">
                  <span>会心抵抗</span>
                  <CompactNumInput
                    value={state.customCritRes}
                    min={0}
                    onChange={(v) =>
                      onChange((p) => ({ ...p, customCritRes: v }))
                    }
                    className="w-16"
                  />
                </label>
                <label className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-600">
                  <span>会ダメ抵抗%</span>
                  <CompactNumInput
                    value={state.customCritDmgResPct}
                    min={0}
                    onChange={(v) =>
                      onChange((p) => ({ ...p, customCritDmgResPct: v }))
                    }
                    className="w-16"
                  />
                </label>
                <label className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-600">
                  <span>回避</span>
                  <CompactNumInput
                    value={state.customDodge}
                    min={0}
                    onChange={(v) =>
                      onChange((p) => ({ ...p, customDodge: v }))
                    }
                    className="w-16"
                  />
                </label>
                <label className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-600">
                  <span>HP</span>
                  <CompactNumInput
                    value={state.customHp}
                    min={0}
                    step={100000}
                    onChange={(v) => onChange((p) => ({ ...p, customHp: v }))}
                    className="w-28"
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

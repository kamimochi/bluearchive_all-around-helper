"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Heart,
  Info,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Star,
} from "lucide-react";
import { toR2AssetUrl, toR2MirrorApiUrl } from "@/lib/r2Assets";
import {
  type BuildPresetId,
  type CalculatedStudentStats,
  type StatDetail,
  type StatKey,
  type StudentBuildState,
  type StudentStatInput,
  STAT_META,
  UE_MAX_WEAPON_LEVEL,
  formatStatValue,
  getBuildPreset,
} from "@/lib/studentStatCalc";

export interface StudentSimulatorAltInfo {
  id: number;
  name: string;
  costumeLabel: string;
}

interface StudentStatSimulatorProps {
  student: StudentStatInput & {
    name: string;
    equipment: string[];
    equipmentCodes: string[];
    cover: boolean;
    weapon?: (StudentStatInput["weapon"] & { name: string }) | null;
    gear?: (StudentStatInput["gear"] & { name: string }) | null;
  };
  alts: StudentSimulatorAltInfo[];
  build: StudentBuildState;
  onChangeBuild: (
    updater: (prev: StudentBuildState) => StudentBuildState
  ) => void;
  calculated: CalculatedStudentStats;
}

const STAT_ROWS: [StatKey, StatKey][] = [
  ["MaxHP", "AttackPower"],
  ["DefensePower", "HealPower"],
  ["AccuracyPoint", "DodgePoint"],
  ["CriticalPoint", "CriticalChanceResistPoint"],
  ["CriticalDamageRate", "CriticalDamageResistRate"],
  ["StabilityPoint", "Range"],
  ["OppressionPower", "OppressionResist"],
  ["DefensePenetration", "AmmoCount"],
];

const EQUIP_ICON_CODE: Record<string, string> = {
  帽子: "Hat",
  グローブ: "Gloves",
  シューズ: "Shoes",
  バッグ: "Bag",
  バッジ: "Badge",
  ヘアピン: "Hairpin",
  お守り: "Charm",
  腕時計: "Watch",
  ネックレス: "Necklace",
};

function getStatIconSrc(statCode: string): string {
  return toR2AssetUrl(
    `https://raw.githubusercontent.com/lonqie/SchaleDB/main/images/staticon/Stat_${statCode}.png`
  );
}

function getStatIconFallback(statCode: string): string {
  return `https://raw.githubusercontent.com/lonqie/SchaleDB/main/images/staticon/Stat_${statCode}.png`;
}

function getEquipIconR2(code: string, tier: number): string {
  const safeTier = Math.max(1, Math.min(10, tier));
  return toR2AssetUrl(
    `https://schaledb.com/images/equipment/icon/equipment_icon_${code.toLowerCase()}_tier${safeTier}.webp`
  );
}

function getEquipIconOrigin(code: string, tier: number): string {
  const safeTier = Math.max(1, Math.min(10, tier));
  return toR2MirrorApiUrl(
    `https://schaledb.com/images/equipment/icon/equipment_icon_${code.toLowerCase()}_tier${safeTier}.webp`
  );
}

function getEquipInvenFallback(code: string): string {
  return toR2AssetUrl(`https://schaledb.com/images/ui/Icon_Inven_${code}.png`);
}

function formatBreakdownParts(
  detail: StatDetail,
  isPercentBasis?: boolean
): { label: string; value: string }[] {
  const fmtSigned = (n: number) => {
    const val = isPercentBasis ? n / 100 : n;
    const str = Number.isInteger(val)
      ? Math.abs(val).toLocaleString()
      : Math.abs(val).toFixed(2).replace(/\.?0+$/, "");
    return `${val >= 0 ? "+" : "-"}${str}${isPercentBasis ? "%" : ""}`;
  };
  const fmtBase = (n: number) => {
    const val = isPercentBasis ? n / 100 : n;
    const str = Number.isInteger(val)
      ? val.toLocaleString()
      : val.toFixed(2).replace(/\.?0+$/, "");
    return `${str}${isPercentBasis ? "%" : ""}`;
  };

  const parts: { label: string; value: string }[] = [
    { label: "基礎", value: fmtBase(detail.baseValue) },
  ];
  if (detail.starAndPotentialBonus !== 0) {
    parts.push({ label: "★・解放", value: fmtSigned(detail.starAndPotentialBonus) });
  }
  if (detail.weaponBonus !== 0) {
    parts.push({ label: "固有加算", value: fmtSigned(detail.weaponBonus) });
  }
  if (detail.bondBonus !== 0) {
    parts.push({ label: "絆", value: fmtSigned(detail.bondBonus) });
  }
  if (detail.equipFlat !== 0) {
    parts.push({ label: "装備固定", value: fmtSigned(detail.equipFlat) });
  }
  if (detail.gearFlat !== 0) {
    parts.push({ label: "愛用品", value: fmtSigned(detail.gearFlat) });
  }
  if (detail.passiveFlat !== 0) {
    parts.push({ label: "スキル固定", value: fmtSigned(detail.passiveFlat) });
  }
  const totalCoeff = detail.equipCoeff + detail.passiveCoeff;
  if (Math.abs(totalCoeff) > 1e-6) {
    const pct = (totalCoeff * 100).toFixed(1).replace(/\.0$/, "");
    const coeffLabel =
      Math.abs(detail.equipCoeff) > 1e-6 && Math.abs(detail.passiveCoeff) > 1e-6
        ? "装備+PS倍率"
        : Math.abs(detail.equipCoeff) > 1e-6
          ? "装備倍率"
          : "PS倍率";
    parts.push({ label: coeffLabel, value: `×${(1 + totalCoeff).toFixed(3).replace(/0+$/, "").replace(/\.$/, "")} (+${pct}%)` });
  }
  if (detail.outerBonus !== 0) {
    parts.push({ label: "最終加算", value: fmtSigned(detail.outerBonus) });
  }
  return parts;
}

export function StudentStatSimulator({
  student,
  alts,
  build,
  onChangeBuild,
  calculated,
}: StudentStatSimulatorProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [selectedStatKey, setSelectedStatKey] = useState<StatKey>("AttackPower");
  const [activePreset, setActivePreset] = useState<BuildPresetId | "custom">("ue2");

  const effectivePreset = useMemo<BuildPresetId | "custom">(() => {
    if (activePreset === "custom") return "custom";
    const target = getBuildPreset(activePreset, student);
    const same =
      build.level === target.level &&
      build.star === target.star &&
      build.ueStar === target.ueStar &&
      build.weaponLevel === target.weaponLevel &&
      build.gearTier === target.gearTier &&
      build.bondDefault === target.bondDefault &&
      build.exLv === target.exLv &&
      build.normalLv === target.normalLv &&
      build.passiveLv === target.passiveLv &&
      build.subLv === target.subLv &&
      build.applyPassiveSkill === target.applyPassiveSkill &&
      build.equipTiers[0] === target.equipTiers[0] &&
      build.equipTiers[1] === target.equipTiers[1] &&
      build.equipTiers[2] === target.equipTiers[2] &&
      build.potential.hp === target.potential.hp &&
      build.potential.atk === target.potential.atk &&
      build.potential.heal === target.potential.heal &&
      Object.keys(build.bondOverrides).length === 0;
    return same ? activePreset : "custom";
  }, [activePreset, build, student]);

  const minStar = Math.max(1, Math.min(5, student.starGrade || 3));
  const hasWeapon = Boolean(student.weapon);
  const effUeStar = hasWeapon ? Math.max(0, Math.min(4, build.ueStar)) : 0;
  const effStar = effUeStar >= 1 ? 5 : Math.max(minStar, Math.min(5, build.star));
  const maxWeaponLv = UE_MAX_WEAPON_LEVEL[effUeStar] ?? 0;
  const effWeaponLv =
    effUeStar >= 1
      ? Math.max(1, Math.min(maxWeaponLv, build.weaponLevel || maxWeaponLv))
      : 0;

  const mainBondLv = build.bondOverrides[student.id] ?? build.bondDefault;
  const eqSummary = build.equipTiers
    .map((t) => (t > 0 ? `T${t}` : "-"))
    .join("/");

  const handlePresetChange = (id: BuildPresetId | "custom") => {
    if (id === "custom") return;
    setActivePreset(id);
    onChangeBuild(() => getBuildPreset(id, student));
  };

  const applyCustomBuild = (
    updater: (prev: StudentBuildState) => StudentBuildState
  ) => {
    setActivePreset("custom");
    onChangeBuild(updater);
  };

  const handleClickOrangeStar = (sIdx: number) => {
    const target = Math.max(minStar, sIdx);
    applyCustomBuild((prev) => ({
      ...prev,
      star: target,
      ueStar: 0,
      weaponLevel: 0,
    }));
  };

  const handleClickBlueStar = (ueIdx: number) => {
    if (!hasWeapon) return;
    applyCustomBuild((prev) => {
      const nextCap = UE_MAX_WEAPON_LEVEL[ueIdx] ?? 30;
      const oldCap = UE_MAX_WEAPON_LEVEL[prev.ueStar] ?? 0;
      const nextWeaponLv =
        prev.weaponLevel <= 0 ||
        prev.weaponLevel > nextCap ||
        (oldCap > 0 && prev.weaponLevel === oldCap)
          ? nextCap
          : prev.weaponLevel;
      return {
        ...prev,
        star: 5,
        ueStar: ueIdx,
        weaponLevel: nextWeaponLv,
      };
    });
  };

  const selectedDetail = calculated.stats[selectedStatKey];
  const selectedMeta = STAT_META[selectedStatKey];
  const breakdownParts = useMemo(
    () =>
      selectedDetail
        ? formatBreakdownParts(selectedDetail, selectedMeta.isPercentBasis)
        : [],
    [selectedDetail, selectedMeta.isPercentBasis]
  );

  const skillBadgeLabel =
    effUeStar >= 2 && student.skills?.weaponPassive
      ? `PS+ Lv.${build.passiveLv}`
      : `PS Lv.${build.passiveLv}`;

  const gearDisplay = student.hasGear
    ? build.gearTier > 0
      ? `T${build.gearTier}`
      : "未装備"
    : null;

  return (
    <div className="rounded-2xl bg-[#eef2f6]/90 border border-slate-200/90 overflow-hidden shadow-2xs">
      {/* Slim Header Bar */}
      <div className="px-3.5 sm:px-4 py-2.5 bg-white/80 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Shield className="w-4 h-4 text-sky-500 shrink-0" />
          <h3 className="text-sm font-black text-slate-800 shrink-0">ステータス</h3>
          <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 text-[11px] font-bold text-slate-600 truncate">
            Lv.{build.level} · ★{effStar}
            {effUeStar > 0 ? ` · 固有${effUeStar}(Lv.${effWeaponLv})` : ""} · {eqSummary}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              applyCustomBuild((prev) => ({
                ...prev,
                applyPassiveSkill: !prev.applyPassiveSkill,
              }))
            }
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer flex items-center gap-1 ${
              build.applyPassiveSkill
                ? "bg-sky-600 text-white border-sky-600 shadow-2xs"
                : "bg-white text-slate-500 border-slate-200 hover:border-slate-300"
            }`}
            title="パッシブスキルによる自己ステータス補正の反映を切り替え"
          >
            <Sparkles className="w-3 h-3" />
            <span>{skillBadgeLabel}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowBreakdown((v) => !v)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer flex items-center gap-1 ${
              showBreakdown
                ? "bg-slate-800 text-white border-slate-800"
                : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
            }`}
            title="選択中ステータスの計算内訳を表示"
          >
            <Info className="w-3 h-3" />
            <span>詳細</span>
          </button>

          <select
            value={effectivePreset}
            onChange={(e) =>
              handlePresetChange(e.target.value as BuildPresetId | "custom")
            }
            aria-label="育成プリセット"
            className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-white border border-slate-200 text-slate-700 cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-400"
          >
            {effectivePreset === "custom" && <option value="custom">カスタム</option>}
            <option value="ue2">固有2 Lv.40</option>
            <option value="ue3">固有3 Lv.50</option>
            <option value="star5">★5 T10</option>
            <option value="max">完全体 (固有4)</option>
            <option value="base90">素体 Lv.90</option>
          </select>
        </div>
      </div>

      {/* 2-Column 8-Row Clean Stat Grid */}
      <div className="px-3 sm:px-4 py-2.5 bg-white/40">
        <div className="divide-y divide-slate-200/70">
          {STAT_ROWS.map(([leftKey, rightKey]) => (
            <div
              key={`${leftKey}-${rightKey}`}
              className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-6"
            >
              {[leftKey, rightKey].map((k) => {
                const detail = calculated.stats[k];
                const meta = STAT_META[k];
                const isSelected = showBreakdown && selectedStatKey === k;
                const formatted = formatStatValue(
                  k,
                  detail?.finalValue ?? 0,
                  calculated.ammoCost
                );
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      if (showBreakdown && selectedStatKey === k) {
                        setShowBreakdown(false);
                      } else {
                        setSelectedStatKey(k);
                        setShowBreakdown(true);
                      }
                    }}
                    className={`flex items-center justify-between py-1.5 px-1.5 rounded-lg text-left transition cursor-pointer ${
                      isSelected
                        ? "bg-sky-100/80 ring-1 ring-sky-300"
                        : "hover:bg-white/70"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <img
                        src={getStatIconSrc(meta.iconCode)}
                        alt=""
                        className="w-4 h-4 object-contain brightness-0 opacity-75 shrink-0"
                        onError={(e) => {
                          const img = e.currentTarget as HTMLImageElement;
                          if (!img.dataset.fb) {
                            img.dataset.fb = "1";
                            img.src = getStatIconFallback(meta.iconCode);
                          }
                        }}
                      />
                      <span className="text-xs font-bold text-slate-700 truncate">
                        {meta.label}
                      </span>
                    </span>
                    <span
                      className={`text-sm font-black tabular-nums text-slate-900 shrink-0 ml-2 ${
                        detail?.isBoosted
                          ? "border-b border-dotted border-sky-500/70"
                          : ""
                      }`}
                    >
                      {formatted}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Muted footer for fixed non-scaled traits */}
        <div className="mt-1.5 pt-1.5 border-t border-slate-200/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 font-bold px-1.5">
          <span>
            コスト回復力: <strong className="text-slate-700">{calculated.regenCost}</strong>
          </span>
          <span>
            遮蔽物:{" "}
            <strong className="text-slate-700">
              {student.cover ? "使用する" : "不使用"}
            </strong>
          </span>
        </div>

        {/* Single-line Inline Breakdown Bar (only shown when showBreakdown is true) */}
        {showBreakdown && selectedDetail && (
          <div className="mt-2 px-3 py-2 rounded-xl bg-white border border-sky-200/90 text-xs flex flex-wrap items-center gap-x-2.5 gap-y-1 shadow-2xs">
            <span className="font-black text-sky-700 shrink-0">
              【{selectedMeta.label}】
            </span>
            {breakdownParts.map((part, i) => (
              <span key={part.label} className="inline-flex items-center gap-1 text-slate-600">
                {i > 0 && <span className="text-slate-300">/</span>}
                <span className="text-[11px] font-bold text-slate-500">
                  {part.label}
                </span>
                <span className="font-black tabular-nums text-slate-800">
                  {part.value}
                </span>
              </span>
            ))}
            <span className="ml-auto font-black tabular-nums text-slate-900">
              = {formatStatValue(selectedStatKey, selectedDetail.finalValue, calculated.ammoCost)}
            </span>
          </div>
        )}
      </div>

      {/* Primary Uncluttered Controls (2 slim rows) */}
      <div className="px-3.5 sm:px-4 py-3 bg-[#e5ebf1]/75 border-t border-slate-200/80 space-y-2.5">
        {/* Row 1: Level Slider */}
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={1}
            max={90}
            value={build.level}
            onChange={(e) =>
              applyCustomBuild((prev) => ({
                ...prev,
                level: Math.max(1, Math.min(90, Number(e.target.value) || 1)),
              }))
            }
            aria-label="生徒レベル"
            className="flex-1 h-2 accent-slate-900 cursor-pointer"
          />
          <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-slate-200/90 shadow-2xs text-xs font-black text-slate-900 shrink-0">
            <span>Lv.</span>
            <input
              type="number"
              min={1}
              max={90}
              value={build.level}
              onChange={(e) => {
                const raw = parseInt(e.target.value, 10);
                if (!Number.isNaN(raw)) {
                  applyCustomBuild((prev) => ({
                    ...prev,
                    level: Math.max(1, Math.min(90, raw)),
                  }));
                }
              }}
              className="w-9 text-center bg-transparent focus:outline-none tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              aria-label="生徒レベル数値入力"
            />
          </label>
        </div>

        {/* Row 2: Stars + UE Lv pill + Bond & Drawer Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* 5 Orange Stars + 4 Blue UE Stars */}
            <div className="inline-flex items-center gap-0.5 px-2 py-1 rounded-full bg-white/85 border border-slate-200/80 shadow-2xs">
              {[1, 2, 3, 4, 5].map((s) => {
                const filled = s <= effStar;
                const locked = s < minStar;
                return (
                  <button
                    key={`star-${s}`}
                    type="button"
                    disabled={locked}
                    onClick={() => handleClickOrangeStar(s)}
                    title={`★${s}`}
                    className={`p-0.5 transition ${
                      locked ? "cursor-default opacity-85" : "cursor-pointer hover:scale-110"
                    }`}
                  >
                    <Star
                      className={`w-4 h-4 ${
                        filled
                          ? "fill-amber-400 text-amber-500"
                          : "fill-slate-200 text-slate-300"
                      }`}
                    />
                  </button>
                );
              })}

              {hasWeapon && (
                <>
                  <span className="w-px h-3.5 bg-slate-200 mx-1" />
                  {[1, 2, 3, 4].map((u) => {
                    const active = u <= effUeStar;
                    return (
                      <button
                        key={`ue-${u}`}
                        type="button"
                        onClick={() => handleClickBlueStar(u)}
                        title={`固有武器 ★${u} (上限 Lv.${UE_MAX_WEAPON_LEVEL[u]})`}
                        className="p-0.5 transition cursor-pointer hover:scale-110"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            active
                              ? "fill-sky-400 text-sky-500"
                              : "fill-slate-200 text-slate-300"
                          }`}
                        />
                      </button>
                    );
                  })}
                </>
              )}
            </div>

            {/* Compact Unique Weapon Level Pill */}
            {hasWeapon && effUeStar >= 1 && (
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/90 border border-slate-200/80 text-xs font-black text-slate-800 shadow-2xs">
                <span className="text-[10px] font-bold text-sky-600">固有</span>
                <button
                  type="button"
                  onClick={() =>
                    applyCustomBuild((prev) => ({
                      ...prev,
                      weaponLevel: Math.max(1, effWeaponLv - 1),
                    }))
                  }
                  className="w-4 h-4 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
                  aria-label="固有武器レベルを下げる"
                >
                  -
                </button>
                <input
                  type="number"
                  min={1}
                  max={maxWeaponLv}
                  value={effWeaponLv}
                  onChange={(e) => {
                    const raw = parseInt(e.target.value, 10);
                    if (!Number.isNaN(raw)) {
                      applyCustomBuild((prev) => ({
                        ...prev,
                        weaponLevel: Math.max(1, Math.min(maxWeaponLv, raw)),
                      }));
                    }
                  }}
                  className="w-9 text-center bg-transparent focus:outline-none tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  aria-label="固有武器レベル"
                />
                <button
                  type="button"
                  onClick={() =>
                    applyCustomBuild((prev) => ({
                      ...prev,
                      weaponLevel: Math.min(maxWeaponLv, effWeaponLv + 1),
                    }))
                  }
                  className="w-4 h-4 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
                  aria-label="固有武器レベルを上げる"
                >
                  +
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            {/* Compact Bond Pill */}
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full bg-white/90 border border-slate-200/80 hover:border-pink-300 transition cursor-pointer shadow-2xs"
              title="絆ランク・装備・能力解放を調整"
            >
              <span className="relative w-6 h-6 rounded-full overflow-hidden bg-slate-200 shrink-0">
                <img
                  src={toR2AssetUrl(
                    `https://schaledb.com/images/student/icon/${student.id}.webp`
                  )}
                  alt={student.name}
                  className="w-full h-full object-cover"
                />
              </span>
              <Heart className="w-3 h-3 fill-pink-500 text-pink-500 shrink-0" />
              <span className="text-xs font-black tabular-nums text-slate-800">
                {mainBondLv}
              </span>
            </button>

            {/* Drawer Toggle Button */}
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition cursor-pointer shadow-2xs ${
                drawerOpen
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-200 hover:border-sky-400"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>詳細育成設定</span>
              {!drawerOpen && (
                <span className="hidden md:inline text-[10px] opacity-75 font-semibold">
                  · {eqSummary}
                  {gearDisplay ? `/${gearDisplay}` : ""} · {build.exLv}/{build.normalLv}/{build.passiveLv}/{build.subLv}
                </span>
              )}
              {drawerOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Advanced Build Drawer (Default CLOSED) */}
      {drawerOpen && (
        <div className="p-3.5 sm:p-4 bg-[#f6f8fb] border-t border-slate-200/90 space-y-4 text-xs">
          {/* A. Unique Weapon Level Slider */}
          {hasWeapon && effUeStar >= 1 && (
            <div className="p-3 rounded-xl bg-white border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-black text-slate-800">
                  固有武器レベル（★{effUeStar} / 上限 Lv.{maxWeaponLv}）
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-black text-sky-700 tabular-nums">
                    Lv.{effWeaponLv}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      applyCustomBuild((prev) => ({
                        ...prev,
                        weaponLevel: maxWeaponLv,
                      }))
                    }
                    className="px-2 py-0.5 rounded bg-sky-50 hover:bg-sky-100 text-sky-700 font-bold text-[10px] border border-sky-200 cursor-pointer"
                  >
                    MAX ({maxWeaponLv})
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={1}
                max={maxWeaponLv}
                value={effWeaponLv}
                onChange={(e) =>
                  applyCustomBuild((prev) => ({
                    ...prev,
                    weaponLevel: Math.max(
                      1,
                      Math.min(maxWeaponLv, Number(e.target.value) || 1)
                    ),
                  }))
                }
                className="w-full h-1.5 accent-sky-600 cursor-pointer"
              />
            </div>
          )}

          {/* B. Equipment Tiers (T0-T10) & Beloved Gear */}
          <div className="p-3 rounded-xl bg-white border border-slate-200/80 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-black text-slate-800">通常装備・愛用品</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    applyCustomBuild((prev) => ({
                      ...prev,
                      equipTiers: [10, 10, 10],
                      gearTier: student.hasGear ? 2 : 0,
                    }))
                  }
                  className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px] cursor-pointer"
                >
                  全T10{student.hasGear ? "+愛用品T2" : ""}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyCustomBuild((prev) => ({
                      ...prev,
                      equipTiers: [0, 0, 0],
                      gearTier: 0,
                    }))
                  }
                  className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-500 font-bold text-[10px] cursor-pointer"
                >
                  すべて外す
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(student.equipment || []).map((eqName, slotIdx) => {
                const code =
                  student.equipmentCodes?.[slotIdx] ||
                  EQUIP_ICON_CODE[eqName] ||
                  "Hat";
                const tier = build.equipTiers[slotIdx] ?? 0;
                const displayTier = tier > 0 ? tier : 1;
                return (
                  <label
                    key={`${eqName}-${slotIdx}`}
                    className={`inline-flex items-center gap-1.5 pl-1.5 pr-2 py-1 rounded-xl border transition cursor-pointer ${
                      tier > 0
                        ? "bg-slate-50 border-slate-200"
                        : "bg-slate-50/50 border-dashed border-slate-200 opacity-65"
                    }`}
                  >
                    <img
                      src={getEquipIconR2(code, displayTier)}
                      alt={eqName}
                      className={`w-7 h-7 object-contain shrink-0 ${
                        tier === 0 ? "grayscale opacity-60" : ""
                      }`}
                      onError={(e) => {
                        const img = e.currentTarget as HTMLImageElement;
                        if (!img.dataset.step) {
                          img.dataset.step = "origin";
                          img.src = getEquipIconOrigin(code, displayTier);
                        } else if (img.dataset.step === "origin") {
                          img.dataset.step = "inven";
                          img.src = getEquipInvenFallback(code);
                        }
                      }}
                    />
                    <span className="text-[11px] font-bold text-slate-600">
                      {eqName}
                    </span>
                    <select
                      value={tier}
                      onChange={(e) => {
                        const nextTier = Number(e.target.value);
                        applyCustomBuild((prev) => {
                          const next: [number, number, number] = [
                            ...prev.equipTiers,
                          ] as [number, number, number];
                          next[slotIdx] = nextTier;
                          return { ...prev, equipTiers: next };
                        });
                      }}
                      className="text-xs font-black text-slate-900 bg-transparent focus:outline-none cursor-pointer"
                    >
                      <option value={0}>未装備</option>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((t) => (
                        <option key={t} value={t}>
                          T{t}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })}

              {student.hasGear && student.gear && (
                <label
                  className={`inline-flex items-center gap-1.5 pl-1.5 pr-2 py-1 rounded-xl border transition cursor-pointer ${
                    build.gearTier > 0
                      ? "bg-pink-50/70 border-pink-200"
                      : "bg-slate-50/50 border-dashed border-slate-200 opacity-65"
                  }`}
                >
                  <img
                    src={toR2AssetUrl(
                      `https://schaledb.com/images/gear/icon/${student.id}.webp`
                    )}
                    alt={student.gear.name}
                    className={`w-7 h-7 object-contain rounded-lg shrink-0 ${
                      build.gearTier === 0 ? "grayscale opacity-60" : ""
                    }`}
                  />
                  <span className="text-[11px] font-bold text-pink-700">
                    愛用品
                  </span>
                  <select
                    value={build.gearTier}
                    onChange={(e) =>
                      applyCustomBuild((prev) => ({
                        ...prev,
                        gearTier: Number(e.target.value) as 0 | 1 | 2,
                      }))
                    }
                    className="text-xs font-black text-pink-900 bg-transparent focus:outline-none cursor-pointer"
                  >
                    <option value={0}>未装備</option>
                    <option value={1}>T1</option>
                    <option value={2}>T2</option>
                  </select>
                </label>
              )}
            </div>
          </div>

          {/* C. Bond Rank (with Alts) & Potential (能力解放) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Bond Ranks */}
            <div className="p-3 rounded-xl bg-white border border-slate-200/80 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-black text-slate-800 flex items-center gap-1">
                  <Heart className="w-3.5 h-3.5 fill-pink-500 text-pink-500" />
                  絆ランク
                </span>
                <div className="flex items-center gap-1">
                  {[20, 50].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() =>
                        applyCustomBuild((prev) => ({
                          ...prev,
                          bondDefault: val,
                          bondOverrides: {},
                        }))
                      }
                      className="px-2 py-0.5 rounded bg-pink-50 hover:bg-pink-100 text-pink-700 font-bold text-[10px] border border-pink-200 cursor-pointer"
                    >
                      全{val}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                {alts.map((alt) => {
                  const lv = build.bondOverrides[alt.id] ?? build.bondDefault;
                  return (
                    <div key={alt.id} className="flex items-center gap-2">
                      <img
                        src={toR2AssetUrl(
                          `https://schaledb.com/images/student/icon/${alt.id}.webp`
                        )}
                        alt={alt.name}
                        className="w-6 h-6 rounded-full object-cover bg-slate-100 shrink-0"
                      />
                      <span
                        className="text-[11px] font-bold text-slate-700 w-20 truncate"
                        title={alt.name}
                      >
                        {alt.costumeLabel}
                      </span>
                      <input
                        type="range"
                        min={1}
                        max={50}
                        value={lv}
                        onChange={(e) => {
                          const v = Math.max(
                            1,
                            Math.min(50, Number(e.target.value) || 1)
                          );
                          applyCustomBuild((prev) => ({
                            ...prev,
                            bondOverrides: {
                              ...prev.bondOverrides,
                              [alt.id]: v,
                            },
                          }));
                        }}
                        className="flex-1 h-1.5 accent-pink-500 cursor-pointer"
                      />
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={lv}
                        onChange={(e) => {
                          const raw = parseInt(e.target.value, 10);
                          if (!Number.isNaN(raw)) {
                            applyCustomBuild((prev) => ({
                              ...prev,
                              bondOverrides: {
                                ...prev.bondOverrides,
                                [alt.id]: Math.max(1, Math.min(50, raw)),
                              },
                            }));
                          }
                        }}
                        className="w-11 text-center py-0.5 rounded border border-slate-200 text-xs font-black tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Potential (能力解放) */}
            <div className="p-3 rounded-xl bg-white border border-slate-200/80 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-black text-slate-800">
                  能力解放（★5で解放）
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={effStar < 5}
                    onClick={() =>
                      applyCustomBuild((prev) => ({
                        ...prev,
                        potential: { hp: 0, atk: 0, heal: 0 },
                      }))
                    }
                    className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-600 font-bold text-[10px] cursor-pointer"
                  >
                    全0
                  </button>
                  <button
                    type="button"
                    disabled={effStar < 5}
                    onClick={() =>
                      applyCustomBuild((prev) => ({
                        ...prev,
                        potential: { hp: 25, atk: 25, heal: 25 },
                      }))
                    }
                    className="px-2 py-0.5 rounded bg-amber-50 hover:bg-amber-100 disabled:opacity-40 text-amber-800 font-bold text-[10px] border border-amber-200 cursor-pointer"
                  >
                    全25
                  </button>
                </div>
              </div>

              {effStar < 5 && (
                <p className="text-[11px] text-amber-600 font-bold">
                  ※ 能力解放は★5以上で有効になります
                </p>
              )}

              <div
                className={`space-y-2 ${
                  effStar < 5 ? "opacity-50 pointer-events-none" : ""
                }`}
              >
                {(
                  [
                    {
                      key: "hp",
                      label: "最大HP",
                      wbName: "応用体育WB",
                      icon: "item_icon_workbook_potentialmaxhp",
                    },
                    {
                      key: "atk",
                      label: "攻撃力",
                      wbName: "応用射撃WB",
                      icon: "item_icon_workbook_potentialattack",
                    },
                    {
                      key: "heal",
                      label: "治癒力",
                      wbName: "応用衛生WB",
                      icon: "item_icon_workbook_potentialhealpower",
                    },
                  ] as const
                ).map((p) => {
                  const val = build.potential[p.key];
                  return (
                    <div key={p.key} className="flex items-center gap-2">
                      <img
                        src={toR2AssetUrl(
                          `https://schaledb.com/images/item/icon/${p.icon}.webp`
                        )}
                        alt={p.wbName}
                        title={`${p.wbName} (${p.label})`}
                        className="w-7 h-7 object-contain shrink-0"
                        onError={(e) => {
                          const img = e.currentTarget as HTMLImageElement;
                          if (!img.dataset.fb) {
                            img.dataset.fb = "1";
                            img.src = toR2MirrorApiUrl(
                              `https://schaledb.com/images/item/icon/${p.icon}.webp`
                            );
                          }
                        }}
                      />
                      <div className="w-24 shrink-0 leading-tight">
                        <div className="text-[11px] font-bold text-slate-800 truncate">
                          {p.wbName}
                        </div>
                        <div className="text-[9.5px] font-bold text-slate-400">
                          {p.label}
                        </div>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={25}
                        value={val}
                        onChange={(e) => {
                          const v = Math.max(
                            0,
                            Math.min(25, Number(e.target.value) || 0)
                          );
                          applyCustomBuild((prev) => ({
                            ...prev,
                            potential: { ...prev.potential, [p.key]: v },
                          }));
                        }}
                        className="flex-1 h-1.5 accent-amber-500 cursor-pointer"
                      />
                      <input
                        type="number"
                        min={0}
                        max={25}
                        value={val}
                        onChange={(e) => {
                          const raw = parseInt(e.target.value, 10);
                          if (!Number.isNaN(raw)) {
                            applyCustomBuild((prev) => ({
                              ...prev,
                              potential: {
                                ...prev.potential,
                                [p.key]: Math.max(0, Math.min(25, raw)),
                              },
                            }));
                          }
                        }}
                        className="w-11 text-center py-0.5 rounded border border-slate-200 text-xs font-black tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* D. Skill Levels (synced with Skills tab) */}
          <div className="p-3 rounded-xl bg-white border border-slate-200/80 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-black text-slate-800">
                スキルレベル
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    applyCustomBuild((prev) => ({
                      ...prev,
                      exLv: 1,
                      normalLv: 1,
                      passiveLv: 1,
                      subLv: 1,
                    }))
                  }
                  className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-[10px] cursor-pointer inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  1/1/1/1
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyCustomBuild((prev) => ({
                      ...prev,
                      exLv: 5,
                      normalLv: 10,
                      passiveLv: 10,
                      subLv: 10,
                    }))
                  }
                  className="px-2 py-0.5 rounded bg-sky-50 hover:bg-sky-100 text-sky-700 font-bold text-[10px] border border-sky-200 cursor-pointer"
                >
                  5/10/10/10 (MAX)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(
                [
                  {
                    key: "exLv",
                    label: "EX",
                    max: 5,
                    val: build.exLv,
                    accent: "accent-sky-600",
                  },
                  {
                    key: "normalLv",
                    label: "NS",
                    max: 10,
                    val: build.normalLv,
                    accent: "accent-emerald-600",
                  },
                  {
                    key: "passiveLv",
                    label: "PS",
                    max: 10,
                    val: build.passiveLv,
                    accent: "accent-amber-500",
                  },
                  {
                    key: "subLv",
                    label: "SS",
                    max: 10,
                    val: build.subLv,
                    accent: "accent-purple-600",
                  },
                ] as const
              ).map((sk) => (
                <div key={sk.key} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-600">{sk.label}</span>
                    <span className="font-black text-slate-900 tabular-nums">
                      Lv.{sk.val}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={sk.max}
                    value={sk.val}
                    onChange={(e) => {
                      const v = Math.max(
                        1,
                        Math.min(sk.max, Number(e.target.value) || 1)
                      );
                      applyCustomBuild((prev) => ({ ...prev, [sk.key]: v }));
                    }}
                    className={`w-full h-1.5 ${sk.accent} cursor-pointer`}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

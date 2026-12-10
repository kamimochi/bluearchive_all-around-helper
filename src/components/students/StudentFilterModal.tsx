"use client";

import React from "react";
import { RotateCcw, Search, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { toR2AssetUrl, toR2MirrorApiUrl } from "@/lib/r2Assets";
import {
  analyzeStudentCapabilities,
  PS2_STAT_OPTIONS,
  SKILL_EFFECT_GROUP_META,
  SKILL_EFFECT_META,
  SKILL_EFFECT_ORDER,
  SKILL_SLOT_OPTIONS,
  TARGET_OPTIONS,
  WEAPON_TERRAIN_TRANSITIONS,
  type SkillEffectTag,
  type SkillSlotKey,
  type SkillTargetKey,
} from "@/lib/studentSkillTags";
import {
  ARMOR_BG_HEX,
  AVAILABILITY_FILTER_LABELS,
  BULLET_BG_HEX,
  getAdaptResultIconUrl,
  getEquipmentInvenIconUrl,
  getOopartIconUrl,
  getRoleIconUrl,
  getSchoolIconUrl,
  OOPART_CATALOG,
  type StudentCatalogItem,
} from "./types";

function toggleItem<T>(
  list: T[],
  val: T,
  setter: React.Dispatch<React.SetStateAction<T[]>>
) {
  void list;
  setter((prev) =>
    prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]
  );
}

export interface StudentFilterModalProps {
  studentsCatalog: StudentCatalogItem[];
  filteredCount: number;
  activeFilterCount: number;
  basicFilterCount: number;
  skillFilterCount: number;
  weaponFilterCount: number;
  isFullCatalogLoaded: boolean;
  studentCapabilitiesMap: Map<
    number,
    ReturnType<typeof analyzeStudentCapabilities>
  >;
  onClose: () => void;
  resetAllFilters: () => void;
  filterModalTab: "basic" | "skills" | "weapon";
  setFilterModalTab: React.Dispatch<
    React.SetStateAction<"basic" | "skills" | "weapon">
  >;
  allSchoolEntries: { school: string; schoolCode: string }[];
  allClubs: string[];
  displayedClubs: string[];
  schoolClubSet: Set<string>;
  allWeaponTypes: string[];
  allEquipmentTypes: string[];
  clubFilterQuery: string;
  setClubFilterQuery: (q: string) => void;
  selectedSquadTypes: string[];
  setSelectedSquadTypes: React.Dispatch<React.SetStateAction<string[]>>;
  selectedPositions: string[];
  setSelectedPositions: React.Dispatch<React.SetStateAction<string[]>>;
  selectedRoles: string[];
  setSelectedRoles: React.Dispatch<React.SetStateAction<string[]>>;
  selectedStars: number[];
  setSelectedStars: React.Dispatch<React.SetStateAction<number[]>>;
  selectedAvailabilities: string[];
  setSelectedAvailabilities: React.Dispatch<React.SetStateAction<string[]>>;
  selectedBulletTypes: string[];
  setSelectedBulletTypes: React.Dispatch<React.SetStateAction<string[]>>;
  selectedArmorTypes: string[];
  setSelectedArmorTypes: React.Dispatch<React.SetStateAction<string[]>>;
  selectedWeaponTypes: string[];
  setSelectedWeaponTypes: React.Dispatch<React.SetStateAction<string[]>>;
  selectedEquipments: string[];
  setSelectedEquipments: React.Dispatch<React.SetStateAction<string[]>>;
  filterGear: "all" | "yes" | "no";
  setFilterGear: React.Dispatch<React.SetStateAction<"all" | "yes" | "no">>;
  filterCover: "all" | "yes" | "no";
  setFilterCover: React.Dispatch<React.SetStateAction<"all" | "yes" | "no">>;
  selectedStreetGrades: string[];
  setSelectedStreetGrades: React.Dispatch<React.SetStateAction<string[]>>;
  selectedOutdoorGrades: string[];
  setSelectedOutdoorGrades: React.Dispatch<React.SetStateAction<string[]>>;
  selectedIndoorGrades: string[];
  setSelectedIndoorGrades: React.Dispatch<React.SetStateAction<string[]>>;
  hideCostumeAlts: boolean;
  setHideCostumeAlts: React.Dispatch<React.SetStateAction<boolean>>;
  groupByBaseStudent: boolean;
  setGroupByBaseStudent: React.Dispatch<React.SetStateAction<boolean>>;
  selectedAltCounts: string[];
  setSelectedAltCounts: React.Dispatch<React.SetStateAction<string[]>>;
  selectedSchools: string[];
  setSelectedSchools: React.Dispatch<React.SetStateAction<string[]>>;
  selectedClubs: string[];
  setSelectedClubs: React.Dispatch<React.SetStateAction<string[]>>;
  selectedOoparts: number[];
  setSelectedOoparts: React.Dispatch<React.SetStateAction<number[]>>;
  oopartMatchMode: "or" | "and";
  setOopartMatchMode: React.Dispatch<React.SetStateAction<"or" | "and">>;
  selectedSkillSlots: SkillSlotKey[];
  setSelectedSkillSlots: React.Dispatch<React.SetStateAction<SkillSlotKey[]>>;
  selectedSkillTargets: SkillTargetKey[];
  setSelectedSkillTargets: React.Dispatch<
    React.SetStateAction<SkillTargetKey[]>
  >;
  selectedSkillEffects: SkillEffectTag[];
  setSelectedSkillEffects: React.Dispatch<
    React.SetStateAction<SkillEffectTag[]>
  >;
  skillMatchMode: "and" | "or";
  setSkillMatchMode: React.Dispatch<React.SetStateAction<"and" | "or">>;
  selectedExCosts: string[];
  setSelectedExCosts: React.Dispatch<React.SetStateAction<string[]>>;
  selectedWeaponTransitions: string[];
  setSelectedWeaponTransitions: React.Dispatch<React.SetStateAction<string[]>>;
  selectedWeaponTerrains: ("Street" | "Outdoor" | "Indoor")[];
  setSelectedWeaponTerrains: React.Dispatch<
    React.SetStateAction<("Street" | "Outdoor" | "Indoor")[]>
  >;
  selectedWeaponDeltas: number[];
  setSelectedWeaponDeltas: React.Dispatch<React.SetStateAction<number[]>>;
  selectedWeaponFinalStreet: string[];
  setSelectedWeaponFinalStreet: React.Dispatch<React.SetStateAction<string[]>>;
  selectedWeaponFinalOutdoor: string[];
  setSelectedWeaponFinalOutdoor: React.Dispatch<React.SetStateAction<string[]>>;
  selectedWeaponFinalIndoor: string[];
  setSelectedWeaponFinalIndoor: React.Dispatch<React.SetStateAction<string[]>>;
  selectedPs2ChangeKinds: ("add_new" | "boost_existing")[];
  setSelectedPs2ChangeKinds: React.Dispatch<
    React.SetStateAction<("add_new" | "boost_existing")[]>
  >;
  filterGearNsPlusOnly: boolean;
  setFilterGearNsPlusOnly: React.Dispatch<React.SetStateAction<boolean>>;
  selectedPs2Stats: string[];
  setSelectedPs2Stats: React.Dispatch<React.SetStateAction<string[]>>;
}

export function StudentFilterModal(props: StudentFilterModalProps) {
  const {
    studentsCatalog,
    filteredCount,
    activeFilterCount,
    basicFilterCount,
    skillFilterCount,
    weaponFilterCount,
    isFullCatalogLoaded,
    studentCapabilitiesMap,
    onClose,
    resetAllFilters,
    filterModalTab,
    setFilterModalTab,
    allSchoolEntries,
    allClubs,
    displayedClubs,
    schoolClubSet,
    allWeaponTypes,
    allEquipmentTypes,
    clubFilterQuery,
    setClubFilterQuery,
    selectedSquadTypes,
    setSelectedSquadTypes,
    selectedPositions,
    setSelectedPositions,
    selectedRoles,
    setSelectedRoles,
    selectedStars,
    setSelectedStars,
    selectedAvailabilities,
    setSelectedAvailabilities,
    selectedBulletTypes,
    setSelectedBulletTypes,
    selectedArmorTypes,
    setSelectedArmorTypes,
    selectedWeaponTypes,
    setSelectedWeaponTypes,
    selectedEquipments,
    setSelectedEquipments,
    filterGear,
    setFilterGear,
    filterCover,
    setFilterCover,
    selectedStreetGrades,
    setSelectedStreetGrades,
    selectedOutdoorGrades,
    setSelectedOutdoorGrades,
    selectedIndoorGrades,
    setSelectedIndoorGrades,
    hideCostumeAlts,
    setHideCostumeAlts,
    groupByBaseStudent,
    setGroupByBaseStudent,
    selectedAltCounts,
    setSelectedAltCounts,
    selectedSchools,
    setSelectedSchools,
    selectedClubs,
    setSelectedClubs,
    selectedOoparts,
    setSelectedOoparts,
    oopartMatchMode,
    setOopartMatchMode,
    selectedSkillSlots,
    setSelectedSkillSlots,
    selectedSkillTargets,
    setSelectedSkillTargets,
    selectedSkillEffects,
    setSelectedSkillEffects,
    skillMatchMode,
    setSkillMatchMode,
    selectedExCosts,
    setSelectedExCosts,
    selectedWeaponTransitions,
    setSelectedWeaponTransitions,
    selectedWeaponTerrains,
    setSelectedWeaponTerrains,
    selectedWeaponDeltas,
    setSelectedWeaponDeltas,
    selectedWeaponFinalStreet,
    setSelectedWeaponFinalStreet,
    selectedWeaponFinalOutdoor,
    setSelectedWeaponFinalOutdoor,
    selectedWeaponFinalIndoor,
    setSelectedWeaponFinalIndoor,
    selectedPs2ChangeKinds,
    setSelectedPs2ChangeKinds,
    filterGearNsPlusOnly,
    setFilterGearNsPlusOnly,
    selectedPs2Stats,
    setSelectedPs2Stats,
  } = props;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="生徒詳細絞り込みフィルター"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[1260px] max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-sky-200 flex flex-col overflow-hidden"
      >
        {/* Modal Header + 3-Tab Switcher */}
        <div className="border-b border-sky-100 bg-sky-50/80 shrink-0">
          <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-sm font-black text-[#163a63]">
                <SlidersHorizontal className="w-4 h-4 text-[#00aeef]" />
                詳細絞り込みフィルター
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-white border border-sky-200 text-xs font-black text-[#0284c7]">
                該当 {filteredCount} / {studentsCatalog.length} 人
              </span>
              {activeFilterCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#2b6cb0] text-white text-[10px] font-black">
                  選択中 {activeFilterCount}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 text-xs font-black transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  リセット
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1 px-3.5 py-1 rounded-xl bg-[#00aeef] hover:bg-[#0284c7] text-white text-xs font-black shadow-2xs transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                完了して閉じる
              </button>
            </div>
          </div>

          {/* Modal Section Tabs */}
          <div className="px-4 pb-2 flex flex-wrap items-center gap-1.5">
            {[
              {
                key: "basic" as const,
                label: "基本・学園・部活",
                count: basicFilterCount,
              },
              {
                key: "skills" as const,
                label: "EX / NS / PS / SS 性能絞込",
                count: skillFilterCount,
              },
              {
                key: "weapon" as const,
                label: "固有武器 (★2/★3)・戦地変化",
                count: weaponFilterCount,
              },
            ].map((tb) => {
              const active = filterModalTab === tb.key;
              return (
                <button
                  key={tb.key}
                  type="button"
                  onClick={() => setFilterModalTab(tb.key)}
                  className={`px-3 py-1 rounded-xl text-xs font-black inline-flex items-center gap-1.5 transition cursor-pointer ${
                    active
                      ? "bg-[#163a63] text-white shadow-2xs"
                      : "bg-white text-slate-700 border border-sky-200 hover:bg-sky-100/70"
                  }`}
                >
                  <span>{tb.label}</span>
                  {tb.count > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                        active
                          ? "bg-[#00aeef] text-white"
                          : "bg-sky-100 text-[#0284c7]"
                      }`}
                    >
                      {tb.count}
                    </span>
                  )}
                </button>
              );
            })}
            {!isFullCatalogLoaded &&
              (filterModalTab === "skills" || filterModalTab === "weapon") && (
                <span className="text-[11px] font-bold text-amber-600 ml-2">
                  ※ スキル・固有詳細データ読込中...
                </span>
              )}
          </div>
        </div>

        {filterModalTab === "basic" && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3.5 p-3.5 sm:p-4 overflow-y-auto text-xs">
            {/* Column 1 (4 cols): Role / Star / Availability / Bullet / Armor / Position / Weapon */}
            <div className="lg:col-span-4 space-y-2.5">
              {/* 役割 & ポジション */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <div className="text-[11px] font-black text-slate-700">役割</div>
                  <div className="flex flex-wrap gap-1">
                    {(["STRIKER", "SPECIAL"] as const).map((sq) => {
                      const active = selectedSquadTypes.includes(sq);
                      return (
                        <button
                          key={sq}
                          type="button"
                          onClick={() =>
                            toggleItem(selectedSquadTypes, sq, setSelectedSquadTypes)
                          }
                          className={`px-2.5 py-1 rounded-full text-[11px] font-black italic tracking-wide transition cursor-pointer shadow-2xs ${
                            active
                              ? sq === "STRIKER"
                                ? "bg-[#d92626] text-white ring-2 ring-rose-300"
                                : "bg-[#0073e6] text-white ring-2 ring-sky-300"
                              : sq === "STRIKER"
                                ? "bg-[#eef2f6] hover:bg-slate-200 text-[#d92626]"
                                : "bg-[#eef2f6] hover:bg-slate-200 text-[#0073e6]"
                          }`}
                        >
                          {sq}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-black text-slate-700">ポジション</div>
                  <div className="flex flex-wrap gap-1">
                    {(["FRONT", "MIDDLE", "BACK"] as const).map((pos) => {
                      const active = selectedPositions.includes(pos);
                      return (
                        <button
                          key={pos}
                          type="button"
                          onClick={() =>
                            toggleItem(selectedPositions, pos, setSelectedPositions)
                          }
                          className={`px-2.5 py-1 rounded-full text-[11px] font-black tracking-wide transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                          }`}
                        >
                          {pos}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* クラス */}
              <div className="space-y-1">
                <div className="text-[11px] font-black text-slate-700">クラス</div>
                <div className="flex flex-wrap gap-1">
                  {(["タンク", "アタッカー", "ヒーラー", "サポーター", "T.S"] as const).map(
                    (role) => {
                      const active = selectedRoles.includes(role);
                      return (
                        <button
                          key={role}
                          type="button"
                          onClick={() => toggleItem(selectedRoles, role, setSelectedRoles)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                          }`}
                        >
                          <img
                            src={getRoleIconUrl(role)}
                            alt=""
                            className={`w-3.5 h-3.5 object-contain ${
                              active ? "" : "brightness-0"
                            }`}
                          />
                          <span>{role}</span>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {/* レア度 / 入手方法 */}
              <div className="space-y-1">
                <div className="text-[11px] font-black text-slate-700">
                  レア度 / 入手方法
                </div>
                <div className="flex flex-wrap gap-1">
                  {[1, 2, 3].map((star) => {
                    const active = selectedStars.includes(star);
                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() => toggleItem(selectedStars, star, setSelectedStars)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-black tracking-tight transition cursor-pointer shadow-2xs ${
                          active
                            ? "bg-[#2b6cb0] text-amber-300 ring-2 ring-sky-300"
                            : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                        }`}
                      >
                        {"★".repeat(star)}
                      </button>
                    );
                  })}
                  {AVAILABILITY_FILTER_LABELS.map((av) => {
                    const active = selectedAvailabilities.includes(av.value);
                    return (
                      <button
                        key={av.value}
                        type="button"
                        onClick={() =>
                          toggleItem(
                            selectedAvailabilities,
                            av.value,
                            setSelectedAvailabilities
                          )
                        }
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                          active
                            ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                            : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                        }`}
                      >
                        {av.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 攻撃タイプ */}
              <div className="space-y-1">
                <div className="text-[11px] font-black text-slate-700">
                  攻撃タイプ
                </div>
                <div className="flex flex-wrap gap-1">
                  {(["爆発", "貫通", "神秘", "振動"] as const).map((b) => {
                    const active = selectedBulletTypes.includes(b);
                    return (
                      <button
                        key={b}
                        type="button"
                        onClick={() =>
                          toggleItem(selectedBulletTypes, b, setSelectedBulletTypes)
                        }
                        className={`inline-flex items-center gap-1 pl-1 pr-2.5 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                          active
                            ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                            : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                            BULLET_BG_HEX[b] || "bg-slate-700"
                          }`}
                        >
                          <img
                            src={toR2AssetUrl(
                              "https://schaledb.com/images/ui/Type_Attack.png"
                            )}
                            alt=""
                            className="w-3 h-3 object-contain"
                          />
                        </span>
                        <span>{b}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 防御タイプ */}
              <div className="space-y-1">
                <div className="text-[11px] font-black text-slate-700">
                  防御タイプ
                </div>
                <div className="flex flex-wrap gap-1">
                  {(
                    ["軽装備", "重装甲", "複合装甲", "特殊装甲", "弾力装甲"] as const
                  ).map((ar) => {
                    const active = selectedArmorTypes.includes(ar);
                    return (
                      <button
                        key={ar}
                        type="button"
                        onClick={() =>
                          toggleItem(selectedArmorTypes, ar, setSelectedArmorTypes)
                        }
                        className={`inline-flex items-center gap-1 pl-1 pr-2.5 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                          active
                            ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                            : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                            ARMOR_BG_HEX[ar] || "bg-slate-700"
                          }`}
                        >
                          <img
                            src={toR2AssetUrl(
                              "https://schaledb.com/images/ui/Type_Defense.png"
                            )}
                            alt=""
                            className="w-3 h-3 object-contain"
                          />
                        </span>
                        <span>{ar}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 銃器 */}
              <div className="space-y-1">
                <div className="text-[11px] font-black text-slate-700">
                  銃器 (武器種)
                </div>
                <div className="flex flex-wrap gap-1">
                  {allWeaponTypes.map((wt) => {
                    const active = selectedWeaponTypes.includes(wt);
                    return (
                      <button
                        key={wt}
                        type="button"
                        onClick={() =>
                          toggleItem(selectedWeaponTypes, wt, setSelectedWeaponTypes)
                        }
                        className={`px-2 py-0.5 rounded-full text-[11px] font-black italic transition cursor-pointer shadow-2xs ${
                          active
                            ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                            : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                        }`}
                      >
                        {wt}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Column 2 (3 cols): Equipment / Terrain / Alts / School */}
            <div className="lg:col-span-3 space-y-2.5 lg:border-x lg:border-slate-100 lg:px-3">
              {/* 装備 / 愛用品 / 遮蔽物 */}
              <div className="space-y-1">
                <div className="text-[11px] font-black text-slate-700">
                  装備 / 愛用品 / 遮蔽物
                </div>
                <div className="flex flex-wrap gap-1">
                  {allEquipmentTypes.map((eq) => {
                    const active = selectedEquipments.includes(eq);
                    return (
                      <button
                        key={eq}
                        type="button"
                        onClick={() =>
                          toggleItem(selectedEquipments, eq, setSelectedEquipments)
                        }
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                          active
                            ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                            : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                        }`}
                      >
                        <img
                          src={getEquipmentInvenIconUrl(eq)}
                          alt=""
                          className={`w-3.5 h-3.5 object-contain ${
                            active ? "" : "brightness-0 opacity-85"
                          }`}
                        />
                        <span>{eq}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() =>
                      setFilterGear((v) => (v === "yes" ? "all" : "yes"))
                    }
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                      filterGear === "yes"
                        ? "bg-pink-600 text-white ring-2 ring-pink-300"
                        : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                    }`}
                  >
                    <span>愛用品あり</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFilterCover((v) => (v === "yes" ? "all" : "yes"))
                    }
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                      filterCover === "yes"
                        ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                        : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                    }`}
                  >
                    <img
                      src={toR2AssetUrl(
                        "https://schaledb.com/images/ui/Combat_Icon_Cover_Ally.png"
                      )}
                      alt=""
                      className="w-3.5 h-3.5 object-contain"
                    />
                    <span>遮蔽物</span>
                  </button>
                </div>
              </div>

              {/* 戦地適性 */}
              <div className="space-y-1">
                <div className="text-[11px] font-black text-slate-700">戦地適性</div>
                <div className="space-y-1">
                  {[
                    {
                      key: "Street",
                      label: "市街地",
                      icon: toR2AssetUrl(
                        "https://schaledb.com/images/ui/Terrain_Street.png"
                      ),
                      state: selectedStreetGrades,
                      setter: setSelectedStreetGrades,
                    },
                    {
                      key: "Outdoor",
                      label: "屋外",
                      icon: toR2AssetUrl(
                        "https://schaledb.com/images/ui/Terrain_Outdoor.png"
                      ),
                      state: selectedOutdoorGrades,
                      setter: setSelectedOutdoorGrades,
                    },
                    {
                      key: "Indoor",
                      label: "屋内",
                      icon: toR2AssetUrl(
                        "https://schaledb.com/images/ui/Terrain_Indoor.png"
                      ),
                      state: selectedIndoorGrades,
                      setter: setSelectedIndoorGrades,
                    },
                  ].map((ter) => (
                    <div
                      key={ter.key}
                      className="flex flex-wrap items-center gap-1"
                    >
                      <span
                        className="inline-flex items-center gap-1 w-14 shrink-0 text-[11px] font-bold text-slate-800"
                        title={ter.label}
                      >
                        <img
                          src={ter.icon}
                          alt=""
                          className="w-4 h-4 object-contain brightness-0 opacity-85"
                        />
                        <span>{ter.label}</span>
                      </span>
                      {(["D", "C", "B", "A", "S"] as const).map((g) => {
                        const active = ter.state.includes(g);
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() => toggleItem(ter.state, g, ter.setter)}
                            className={`inline-flex items-center gap-0.5 pl-1 pr-1.5 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                              active
                                ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                                : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                            }`}
                          >
                            <img
                              src={getAdaptResultIconUrl(g)}
                              alt={g}
                              className="w-3.5 h-3.5 object-contain"
                            />
                            <span>{g}</span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              {/* 衣装違いの数 */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1 flex-wrap">
                  <span className="text-[11px] font-black text-slate-700">
                    衣装違いの数
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <label className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-600 cursor-pointer hover:text-slate-900">
                      <input
                        type="checkbox"
                        checked={hideCostumeAlts}
                        onChange={(e) => setHideCostumeAlts(e.target.checked)}
                        className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                      />
                      <span>衣装違い非表示</span>
                    </label>
                    <label className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-600 cursor-pointer hover:text-slate-900">
                      <input
                        type="checkbox"
                        checked={groupByBaseStudent}
                        onChange={(e) =>
                          setGroupByBaseStudent(e.target.checked)
                        }
                        className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                      />
                      <span>同一生徒をまとめる</span>
                    </label>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {[
                    { key: "0", label: "0着" },
                    { key: "1", label: "1着" },
                    { key: "2", label: "2着" },
                    { key: "3+", label: "3着以上" },
                  ].map((item) => {
                    const active = selectedAltCounts.includes(item.key);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() =>
                          toggleItem(
                            selectedAltCounts,
                            item.key,
                            setSelectedAltCounts
                          )
                        }
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                          active
                            ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                            : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 学園 */}
              <div className="space-y-1">
                <div className="text-[11px] font-black text-slate-700">学園</div>
                <div className="flex flex-wrap gap-1">
                  {allSchoolEntries.map(({ school, schoolCode }) => {
                    const active = selectedSchools.includes(school);
                    return (
                      <button
                        key={school}
                        type="button"
                        onClick={() =>
                          toggleItem(selectedSchools, school, setSelectedSchools)
                        }
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                          active
                            ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                            : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                        }`}
                      >
                        <img
                          src={getSchoolIconUrl(schoolCode)}
                          alt=""
                          className={`w-3.5 h-3.5 object-contain ${
                            active ? "" : "brightness-0 opacity-85"
                          }`}
                        />
                        <span>{school}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Column 3 (5 cols): All Clubs */}
            <div className="lg:col-span-5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-black text-slate-700">
                    部活 ({allClubs.length})
                  </span>
                  {schoolClubSet.size > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold">
                      選択学園を先頭表示
                    </span>
                  )}
                  {selectedClubs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedClubs([])}
                      className="text-[10.5px] font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      クリア ({selectedClubs.length})
                    </button>
                  )}
                </div>
                <div className="relative w-40 sm:w-44">
                  <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={clubFilterQuery}
                    onChange={(e) => setClubFilterQuery(e.target.value)}
                    placeholder="部活名で絞込..."
                    className="w-full pl-6 pr-5 py-0.5 rounded-full bg-slate-50 border border-slate-200 text-[11px] text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#00aeef]"
                  />
                  {clubFilterQuery && (
                    <button
                      type="button"
                      onClick={() => setClubFilterQuery("")}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-1 p-2 bg-slate-50/80 rounded-xl border border-slate-200/80">
                {displayedClubs.map((cl) => {
                  const active = selectedClubs.includes(cl);
                  const isSchoolMatch = schoolClubSet.has(cl);
                  return (
                    <button
                      key={cl}
                      type="button"
                      onClick={() =>
                        toggleItem(selectedClubs, cl, setSelectedClubs)
                      }
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                        active
                          ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300 shadow-2xs"
                          : isSchoolMatch
                            ? "bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-300"
                            : "bg-white hover:bg-slate-200 text-slate-800 border border-slate-200/70"
                      }`}
                    >
                      {cl}
                    </button>
                  );
                })}
                {displayedClubs.length === 0 && (
                  <span className="text-[11px] text-slate-400 py-2">
                    該当する部活がありません
                  </span>
                )}
              </div>
            </div>

            {/* Full-width row: 使用するオーパーツ (20種) */}
            <div className="lg:col-span-12 border-t border-slate-100 pt-2.5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-black text-slate-700">
                    使用するオーパーツ ({OOPART_CATALOG.length}種)
                  </span>
                  <div className="inline-flex items-center rounded-full bg-slate-100 p-0.5 border border-slate-200/80">
                    {(["or", "and"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setOopartMatchMode(m)}
                        className={`px-2 py-0.2 rounded-full text-[10px] font-black uppercase transition cursor-pointer ${
                          oopartMatchMode === m
                            ? "bg-[#2b6cb0] text-white shadow-2xs"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        {m === "or" ? "いずれか (OR)" : "両方一致 (AND)"}
                      </button>
                    ))}
                  </div>
                </div>
                {selectedOoparts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedOoparts([])}
                    className="text-[10.5px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    クリア ({selectedOoparts.length})
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1">
                {OOPART_CATALOG.map((oop) => {
                  const active = selectedOoparts.includes(oop.id);
                  return (
                    <button
                      key={oop.id}
                      type="button"
                      onClick={() =>
                        toggleItem(selectedOoparts, oop.id, setSelectedOoparts)
                      }
                      className={`inline-flex items-center gap-1 pl-1 pr-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                        active
                          ? "bg-amber-600 text-white ring-2 ring-amber-300"
                          : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                      }`}
                    >
                      <img
                        src={getOopartIconUrl(oop.icon)}
                        alt=""
                        onError={(e) => {
                          const img = e.currentTarget as HTMLImageElement;
                          if (!img.dataset.fb) {
                            img.dataset.fb = "1";
                            img.src = toR2MirrorApiUrl(
                              `https://schaledb.com/images/item/icon/${oop.icon}.webp`
                            );
                          }
                        }}
                        className="w-4 h-4 object-contain shrink-0"
                      />
                      <span>{oop.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: EX / NS / PS / SS Performance */}
        {filterModalTab === "skills" &&
          (() => {
            const effCounts = new Map<SkillEffectTag, number>();
            const activeSlotsList: SkillSlotKey[] =
              selectedSkillSlots.length > 0
                ? selectedSkillSlots
                : ["ex", "normal", "passive", "sub"];
            for (const tag of SKILL_EFFECT_ORDER) effCounts.set(tag, 0);
            for (const st of studentsCatalog) {
              const cap = studentCapabilitiesMap.get(st.id);
              if (!cap) continue;
              const slotSeen = new Set<SkillEffectTag>();
              for (const s of activeSlotsList) {
                for (const e of cap.slots[s].effects) slotSeen.add(e);
              }
              for (const e of slotSeen)
                effCounts.set(e, (effCounts.get(e) || 0) + 1);
            }

            return (
              <div className="p-3.5 sm:p-4 overflow-y-auto space-y-3 text-xs">
                {/* Row 1: Slot + Target + EX Cost + Match Mode */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 rounded-xl bg-sky-50/60 border border-sky-200/80">
                  <div className="lg:col-span-4 space-y-1.5">
                    <div className="text-[11px] font-black text-slate-800">
                      ① 対象スキル枠{" "}
                      <span className="text-slate-400 font-semibold">
                        (未選択で全枠)
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {SKILL_SLOT_OPTIONS.map((sl) => {
                        const active = selectedSkillSlots.includes(sl.key);
                        return (
                          <button
                            key={sl.key}
                            type="button"
                            onClick={() =>
                              toggleItem(
                                selectedSkillSlots,
                                sl.key,
                                setSelectedSkillSlots
                              )
                            }
                            className={`px-2.5 py-1 rounded-full text-[11px] font-black transition cursor-pointer ${
                              active
                                ? `${sl.badgeCls} ring-2 ring-sky-300 shadow-2xs`
                                : "bg-white hover:bg-slate-100 text-slate-700 border border-slate-200"
                            }`}
                          >
                            {sl.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="lg:col-span-5 space-y-1.5">
                    <div className="text-[11px] font-black text-slate-800">
                      ② 対象 (自分 / 味方 / 敵)
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {TARGET_OPTIONS.map((tgt) => {
                        const active = selectedSkillTargets.includes(tgt.key);
                        return (
                          <button
                            key={tgt.key}
                            type="button"
                            title={tgt.desc}
                            onClick={() =>
                              toggleItem(
                                selectedSkillTargets,
                                tgt.key,
                                setSelectedSkillTargets
                              )
                            }
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                              active
                                ? "bg-indigo-600 text-white ring-2 ring-indigo-300 shadow-2xs"
                                : "bg-white hover:bg-indigo-50 text-slate-800 border border-slate-200"
                            }`}
                          >
                            {tgt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="lg:col-span-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black text-slate-800">
                        ③ EXコスト ＆ 一致条件
                      </span>
                      <div className="inline-flex rounded-lg bg-white border border-slate-200 p-0.5 text-[10px] font-black">
                        {(["and", "or"] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setSkillMatchMode(m)}
                            className={`px-2 py-0.5 rounded-md cursor-pointer ${
                              skillMatchMode === m
                                ? "bg-[#163a63] text-white"
                                : "text-slate-500 hover:text-slate-800"
                            }`}
                          >
                            {m.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {[
                        { key: "2-", label: "2以下" },
                        { key: "3", label: "3" },
                        { key: "4", label: "4" },
                        { key: "5", label: "5" },
                        { key: "6+", label: "6以上" },
                      ].map((cb) => {
                        const active = selectedExCosts.includes(cb.key);
                        return (
                          <button
                            key={cb.key}
                            type="button"
                            onClick={() =>
                              toggleItem(
                                selectedExCosts,
                                cb.key,
                                setSelectedExCosts
                              )
                            }
                            className={`px-2 py-0.5 rounded-full text-[11px] font-black transition cursor-pointer ${
                              active
                                ? "bg-slate-900 text-amber-300 ring-2 ring-amber-300"
                                : "bg-white hover:bg-slate-100 text-slate-700 border border-slate-200"
                            }`}
                          >
                            {cb.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Row 2: 4-Group Structured Effect Tags */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {SKILL_EFFECT_GROUP_META.map((grp) => {
                    const tags = SKILL_EFFECT_ORDER.filter(
                      (k) => SKILL_EFFECT_META[k].group === grp.key
                    );
                    return (
                      <div
                        key={grp.key}
                        className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-2"
                      >
                        <div
                          className={`text-[11px] font-black ${grp.headerCls}`}
                        >
                          {grp.label}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {tags.map((tagKey) => {
                            const meta = SKILL_EFFECT_META[tagKey];
                            const active = selectedSkillEffects.includes(tagKey);
                            const cnt = effCounts.get(tagKey) || 0;
                            return (
                              <button
                                key={tagKey}
                                type="button"
                                onClick={() =>
                                  toggleItem(
                                    selectedSkillEffects,
                                    tagKey,
                                    setSelectedSkillEffects
                                  )
                                }
                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold border transition cursor-pointer inline-flex items-center gap-1 ${
                                  active
                                    ? "bg-[#2b6cb0] text-white border-[#2b6cb0] ring-2 ring-sky-300 shadow-2xs"
                                    : `${meta.pillCls} hover:brightness-95`
                                }`}
                              >
                                <span>{meta.label}</span>
                                <span
                                  className={`text-[9.5px] font-mono ${
                                    active ? "text-sky-200" : "opacity-65"
                                  }`}
                                >
                                  {cnt}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

        {/* Tab 3: Unique Weapon ★2 / ★3 & Terrain Upgrade */}
        {filterModalTab === "weapon" &&
          (() => {
            const transCounts = new Map<string, number>();
            const ps2Counts = new Map<string, number>();
            for (const tr of WEAPON_TERRAIN_TRANSITIONS) transCounts.set(tr, 0);
            for (const stName of PS2_STAT_OPTIONS) ps2Counts.set(stName, 0);
            for (const st of studentsCatalog) {
              const cap = studentCapabilitiesMap.get(st.id);
              if (!cap) continue;
              if (cap.weapon3.transition) {
                transCounts.set(
                  cap.weapon3.transition,
                  (transCounts.get(cap.weapon3.transition) || 0) + 1
                );
              }
              for (const stat of cap.weapon2.allAffectedStats) {
                ps2Counts.set(stat, (ps2Counts.get(stat) || 0) + 1);
              }
            }

            return (
              <div className="p-3.5 sm:p-4 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-3.5 text-xs">
                {/* Left: Weapon ★3 Terrain Transitions & Post-Weapon Grades */}
                <div className="lg:col-span-6 space-y-3 p-3 rounded-xl bg-violet-50/40 border border-violet-200/80">
                  <div className="text-xs font-black text-violet-900 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-violet-600" />
                    固有武器 ★3 解放時：戦地適性の変化詳細
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] font-black text-slate-700">
                      変化パターン別 (強化前 → ★3強化後)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {WEAPON_TERRAIN_TRANSITIONS.map((tr) => {
                        const active = selectedWeaponTransitions.includes(tr);
                        return (
                          <button
                            key={tr}
                            type="button"
                            onClick={() =>
                              toggleItem(
                                selectedWeaponTransitions,
                                tr,
                                setSelectedWeaponTransitions
                              )
                            }
                            className={`px-2.5 py-1 rounded-full text-[11px] font-black transition cursor-pointer inline-flex items-center gap-1 ${
                              active
                                ? "bg-violet-600 text-white ring-2 ring-violet-300 shadow-2xs"
                                : "bg-white hover:bg-violet-100/70 text-slate-800 border border-violet-200"
                            }`}
                          >
                            <span>{tr}</span>
                            <span
                              className={`text-[10px] font-mono ${
                                active ? "text-violet-200" : "text-slate-400"
                              }`}
                            >
                              ({transCounts.get(tr) || 0})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <div className="text-[11px] font-black text-slate-700">
                        強化される戦地
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {(
                          [
                            { key: "Street", label: "市街地" },
                            { key: "Outdoor", label: "屋外" },
                            { key: "Indoor", label: "屋内" },
                          ] as const
                        ).map((wt) => {
                          const active = selectedWeaponTerrains.includes(wt.key);
                          return (
                            <button
                              key={wt.key}
                              type="button"
                              onClick={() =>
                                toggleItem(
                                  selectedWeaponTerrains,
                                  wt.key,
                                  setSelectedWeaponTerrains
                                )
                              }
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                                active
                                  ? "bg-violet-600 text-white ring-2 ring-violet-300"
                                  : "bg-white hover:bg-violet-100 text-slate-800 border border-slate-200"
                              }`}
                            >
                              {wt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="text-[11px] font-black text-slate-700">
                        上昇段階幅
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {[
                          { val: 1, label: "+1段階 (通常)" },
                          { val: 2, label: "+2段階 (D→B / C→A等)" },
                        ].map((dl) => {
                          const active = selectedWeaponDeltas.includes(dl.val);
                          return (
                            <button
                              key={dl.val}
                              type="button"
                              onClick={() =>
                                toggleItem(
                                  selectedWeaponDeltas,
                                  dl.val,
                                  setSelectedWeaponDeltas
                                )
                              }
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                                active
                                  ? "bg-violet-600 text-white ring-2 ring-violet-300"
                                  : "bg-white hover:bg-violet-100 text-slate-800 border border-slate-200"
                              }`}
                            >
                              {dl.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-1 border-t border-violet-200/70">
                    <div className="text-[11px] font-black text-slate-700">
                      固有★3強化後の最終戦地適性 (SS含む)
                    </div>
                    {[
                      {
                        label: "市街地 (後)",
                        state: selectedWeaponFinalStreet,
                        setter: setSelectedWeaponFinalStreet,
                      },
                      {
                        label: "屋外 (後)",
                        state: selectedWeaponFinalOutdoor,
                        setter: setSelectedWeaponFinalOutdoor,
                      },
                      {
                        label: "屋内 (後)",
                        state: selectedWeaponFinalIndoor,
                        setter: setSelectedWeaponFinalIndoor,
                      },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="flex flex-wrap items-center gap-1"
                      >
                        <span className="w-16 text-[11px] font-bold text-slate-700 shrink-0">
                          {row.label}
                        </span>
                        {(["B", "A", "S", "SS"] as const).map((g) => {
                          const active = row.state.includes(g);
                          return (
                            <button
                              key={g}
                              type="button"
                              onClick={() => toggleItem(row.state, g, row.setter)}
                              className={`inline-flex items-center gap-1 pl-1 pr-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                                active
                                  ? "bg-violet-600 text-white ring-2 ring-violet-300"
                                  : "bg-white hover:bg-violet-100 text-slate-800 border border-slate-200"
                              }`}
                            >
                              <img
                                src={getAdaptResultIconUrl(g)}
                                alt={g}
                                className="w-3.5 h-3.5 object-contain"
                              />
                              <span>{g}</span>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right: Weapon ★2 PS+ & 愛用品T2 NS+ Detailed Stat Changes */}
                <div className="lg:col-span-6 space-y-3 p-3 rounded-xl bg-indigo-50/40 border border-indigo-200/80">
                  <div className="text-xs font-black text-indigo-900">
                    固有武器 ★2 (PS+) ＆ 愛用品T2 (NS+) 変化内容
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] font-black text-slate-700">
                      変化タイプ
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          toggleItem(
                            selectedPs2ChangeKinds,
                            "add_new",
                            setSelectedPs2ChangeKinds
                          )
                        }
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                          selectedPs2ChangeKinds.includes("add_new")
                            ? "bg-emerald-600 text-white ring-2 ring-emerald-300"
                            : "bg-white hover:bg-emerald-50 text-slate-800 border border-slate-200"
                        }`}
                      >
                        PS+で新効果を追加
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          toggleItem(
                            selectedPs2ChangeKinds,
                            "boost_existing",
                            setSelectedPs2ChangeKinds
                          )
                        }
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                          selectedPs2ChangeKinds.includes("boost_existing")
                            ? "bg-indigo-600 text-white ring-2 ring-indigo-300"
                            : "bg-white hover:bg-indigo-50 text-slate-800 border border-slate-200"
                        }`}
                      >
                        PSの既存効果を強化
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilterGearNsPlusOnly((v) => !v)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                          filterGearNsPlusOnly
                            ? "bg-pink-600 text-white ring-2 ring-pink-300"
                            : "bg-white hover:bg-pink-50 text-slate-800 border border-slate-200"
                        }`}
                      >
                        愛用品T2 (NS+) 強化あり
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-black text-slate-700">
                      PS+ (固有★2) で追加・強化されるステータス (AND絞込)
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {PS2_STAT_OPTIONS.map((stat) => {
                        const active = selectedPs2Stats.includes(stat);
                        const cnt = ps2Counts.get(stat) || 0;
                        return (
                          <button
                            key={stat}
                            type="button"
                            onClick={() =>
                              toggleItem(
                                selectedPs2Stats,
                                stat,
                                setSelectedPs2Stats
                              )
                            }
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 ${
                              active
                                ? "bg-indigo-600 text-white ring-2 ring-indigo-300 shadow-2xs"
                                : "bg-white hover:bg-indigo-50 text-slate-800 border border-slate-200"
                            }`}
                          >
                            <span>{stat}</span>
                            <span
                              className={`text-[9.5px] font-mono ${
                                active ? "text-indigo-200" : "text-slate-400"
                              }`}
                            >
                              {cnt}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
      </div>
    </div>
  );
}

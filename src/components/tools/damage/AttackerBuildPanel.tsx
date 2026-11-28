"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Heart,
  List,
  MoreVertical,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import {
  ATTACK_TYPES,
  BUFF_COMBO_PRESETS,
  SUPPORTER_BUFF_PRESETS,
  TERRAIN_KEYS,
  TERRAIN_LABELS,
  extractSkillBuffsAtLevel,
  extractSkillPercentages,
  formatBuffEffectsSummary,
  presetToActiveBuff,
  type ActiveBuffEntry,
  type AttackType,
  type BuffEffectsMap,
  type SkillSlotType,
  type TerrainKey,
} from "@/lib/damageCalc";
import { includesHiragana } from "@/lib/searchQueryParser";
import {
  UE_MAX_WEAPON_LEVEL,
  getBuildPreset,
  type BuildPresetId,
  type CalculatedStudentStats,
  type StudentBuildState,
} from "@/lib/studentStatCalc";
import {
  ARMOR_BADGE_CLASS,
  ATTACK_BADGE_CLASS,
  CompactNumInput,
  getAdaptIconUrl,
  getEquipFallbackUrl,
  getEquipIconUrl,
  getGearIconUrl,
  getSkillIconUrl,
  getStatIconUrl,
  getStudentIconUrl,
  getTerrainIconUrl,
  getWbIconUrl,
  type CatalogSkillEntry,
  type CatalogStudent,
  type SpSupportConfig,
} from "./types";

export interface SelfSkillToggles {
  normalBuffEnabled: boolean;
  subBuffEnabled: boolean;
  exBuffEnabled: boolean;
}

interface AttackerBuildPanelProps {
  students: CatalogStudent[];
  studentsById: Map<number, CatalogStudent>;
  selectedStudent: CatalogStudent | null;
  onSelectStudent: (student: CatalogStudent) => void;
  build: StudentBuildState;
  onChangeBuild: React.Dispatch<React.SetStateAction<StudentBuildState>>;
  calculated: CalculatedStudentStats | null;
  terrain: TerrainKey;
  onChangeTerrain: (t: TerrainKey) => void;
  terrainInfo: { index: number; grade: string; boosted: boolean };
  spConfig: SpSupportConfig;
  onChangeSpConfig: React.Dispatch<React.SetStateAction<SpSupportConfig>>;
  spSupportBonus: { hp: number; atk: number; def: number; heal: number };
  skillSlot: SkillSlotType;
  onChangeSkillSlot: (slot: SkillSlotType) => void;
  skillParamIndex: number;
  onChangeSkillParamIndex: (idx: number) => void;
  manualSkillPowerPct: number;
  onChangeManualSkillPowerPct: (val: number) => void;
  extraSkillMult: number;
  onChangeExtraSkillMult: (val: number) => void;
  castCount: number;
  onChangeCastCount: (val: number) => void;
  guaranteedCrit: boolean;
  onChangeGuaranteedCrit: (val: boolean) => void;
  selfToggles: SelfSkillToggles;
  onChangeSelfToggles: React.Dispatch<React.SetStateAction<SelfSkillToggles>>;
  activeBuffs: ActiveBuffEntry[];
  onChangeActiveBuffs: React.Dispatch<React.SetStateAction<ActiveBuffEntry[]>>;
  manualBuff: BuffEffectsMap;
  onChangeManualBuff: React.Dispatch<React.SetStateAction<BuffEffectsMap>>;
  totalActiveBuffCount: number;
}

const EQUIP_TIERS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const PRESET_OPTIONS: { id: BuildPresetId; label: string }[] = [
  { id: "base90", label: "★3 Lv90" },
  { id: "star5", label: "★5 装備T10" },
  { id: "ue2", label: "固有2 (推奨)" },
  { id: "ue3", label: "固有3" },
  { id: "max", label: "完全体 (WBMAX)" },
];

export function AttackerBuildPanel({
  students,
  studentsById,
  selectedStudent,
  onSelectStudent,
  build,
  onChangeBuild,
  calculated,
  terrain,
  onChangeTerrain,
  terrainInfo,
  spConfig,
  onChangeSpConfig,
  spSupportBonus,
  skillSlot,
  onChangeSkillSlot,
  skillParamIndex,
  onChangeSkillParamIndex,
  manualSkillPowerPct,
  onChangeManualSkillPowerPct,
  extraSkillMult,
  onChangeExtraSkillMult,
  castCount,
  onChangeCastCount,
  guaranteedCrit,
  onChangeGuaranteedCrit,
  selfToggles,
  onChangeSelfToggles,
  activeBuffs,
  onChangeActiveBuffs,
  manualBuff,
  onChangeManualBuff,
  totalActiveBuffCount,
}: AttackerBuildPanelProps) {
  // Search & Roster Modal
  const [studentQuery, setStudentQuery] = useState("");
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [rosterAtkFilter, setRosterAtkFilter] = useState<AttackType | "ALL">(
    "ALL"
  );
  const [rosterSquadFilter, setRosterSquadFilter] = useState<
    "ALL" | "STRIKER" | "SPECIAL"
  >("ALL");

  // Collapsible Sections
  const [statusDetailOpen, setStatusDetailOpen] = useState(false);
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const [equipMenuOpen, setEquipMenuOpen] = useState(false);
  const [bondPopoverOpen, setBondPopoverOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(true);
  const [spOpen, setSpOpen] = useState(false);
  const [skillsOpen, setSkillsOpen] = useState(true);
  const [buffsOpen, setBuffsOpen] = useState(true);

  // SP Picker
  const [spSearchIdx, setSpSearchIdx] = useState<0 | 1 | null>(null);
  const [spSearchQuery, setSpSearchQuery] = useState("");

  // Buff Picker & Custom Tools
  const [buffQuery, setBuffQuery] = useState("");
  const [buffDropdownOpen, setBuffDropdownOpen] = useState(false);
  const [comboMenuOpen, setComboMenuOpen] = useState(false);
  const [customBuffOpen, setCustomBuffOpen] = useState(false);

  // Student Search Candidates
  const searchCandidates = useMemo(() => {
    const q = studentQuery.trim();
    if (!q) return students.slice(0, 18);
    return students
      .filter(
        (s) =>
          includesHiragana(s.name, q) ||
          (s.fullRuby && includesHiragana(s.fullRuby, q)) ||
          (s.searchTags && includesHiragana(s.searchTags, q))
      )
      .slice(0, 24);
  }, [students, studentQuery]);

  const rosterStudents = useMemo(() => {
    return students.filter((s) => {
      if (rosterAtkFilter !== "ALL" && s.bulletType !== rosterAtkFilter) {
        return false;
      }
      if (rosterSquadFilter !== "ALL" && s.squadType !== rosterSquadFilter) {
        return false;
      }
      if (studentQuery.trim()) {
        return (
          includesHiragana(s.name, studentQuery) ||
          (s.fullRuby && includesHiragana(s.fullRuby, studentQuery)) ||
          (s.searchTags && includesHiragana(s.searchTags, studentQuery))
        );
      }
      return true;
    });
  }, [students, rosterAtkFilter, rosterSquadFilter, studentQuery]);

  const specialStudents = useMemo(() => {
    const base = students.filter((s) => s.squadType === "SPECIAL");
    if (!spSearchQuery.trim()) return base.slice(0, 30);
    return base
      .filter(
        (s) =>
          includesHiragana(s.name, spSearchQuery) ||
          (s.fullRuby && includesHiragana(s.fullRuby, spSearchQuery))
      )
      .slice(0, 30);
  }, [students, spSearchQuery]);

  const filteredBuffPresets = useMemo(() => {
    const q = buffQuery.trim();
    if (!q) return SUPPORTER_BUFF_PRESETS;
    return SUPPORTER_BUFF_PRESETS.filter(
      (b) =>
        includesHiragana(b.sourceName, q) || includesHiragana(b.skillName, q)
    );
  }, [buffQuery]);

  // Alts for bond popover
  const bondAlts = useMemo(() => {
    if (!selectedStudent?.favorAlts?.length) return [];
    return selectedStudent.favorAlts
      .map((id) => studentsById.get(id))
      .filter((s): s is CatalogStudent => Boolean(s));
  }, [selectedStudent, studentsById]);

  const effStar = build.ueStar > 0 ? 5 : build.star;

  // Star click handler (1..9 stars: 1..5 base, 6..9 UE1..UE4)
  const handleStarTap = (index1to9: number) => {
    if (!selectedStudent) return;
    if (index1to9 <= 5) {
      const targetStar = Math.max(selectedStudent.starGrade || 1, index1to9);
      onChangeBuild((prev) => ({
        ...prev,
        star: targetStar,
        ueStar: 0,
        weaponLevel: 0,
      }));
    } else {
      const targetUe = index1to9 - 5;
      onChangeBuild((prev) => ({
        ...prev,
        star: 5,
        ueStar: targetUe,
        weaponLevel:
          prev.ueStar === targetUe
            ? prev.weaponLevel
            : UE_MAX_WEAPON_LEVEL[targetUe] || 30,
      }));
    }
  };

  // Self Skill Cards Data
  const selfSkillCards = useMemo(() => {
    if (!selectedStudent) return [];
    const cards: {
      key: "passive" | "sub" | "normal" | "ex";
      tag: string;
      skill: CatalogSkillEntry;
      lv: number;
      maxLv: number;
      enabled: boolean;
      hasEffect: boolean;
      labels: { statCode: string; text: string }[];
      onToggle: (v: boolean) => void;
      onChangeLv: (lv: number) => void;
    }[] = [];

    const psSkill =
      build.ueStar >= 2 && selectedStudent.skills.weaponPassive
        ? selectedStudent.skills.weaponPassive
        : selectedStudent.skills.passive;
    if (psSkill) {
      const ex = extractSkillBuffsAtLevel(psSkill, build.passiveLv);
      const baseEx =
        build.ueStar >= 2 &&
        selectedStudent.skills.weaponPassive &&
        selectedStudent.skills.passive
          ? extractSkillBuffsAtLevel(
              selectedStudent.skills.passive,
              build.passiveLv
            )
          : null;
      const mergedLabels = [
        ...(baseEx?.labels || []),
        ...ex.labels,
      ];
      cards.push({
        key: "passive",
        tag: build.ueStar >= 2 && selectedStudent.skills.weaponPassive ? "パッシブ+" : "パッシブ",
        skill: psSkill,
        lv: build.passiveLv,
        maxLv: 10,
        enabled: build.applyPassiveSkill,
        hasEffect: mergedLabels.length > 0,
        labels: mergedLabels,
        onToggle: (v) =>
          onChangeBuild((p) => ({ ...p, applyPassiveSkill: v })),
        onChangeLv: (lv) =>
          onChangeBuild((p) => ({ ...p, passiveLv: lv })),
      });
    }

    if (selectedStudent.skills.sub) {
      const subEx = extractSkillBuffsAtLevel(
        selectedStudent.skills.sub,
        build.subLv
      );
      cards.push({
        key: "sub",
        tag: "サブ",
        skill: selectedStudent.skills.sub,
        lv: build.subLv,
        maxLv: 10,
        enabled: selfToggles.subBuffEnabled,
        hasEffect: subEx.labels.length > 0,
        labels: subEx.labels,
        onToggle: (v) =>
          onChangeSelfToggles((p) => ({ ...p, subBuffEnabled: v })),
        onChangeLv: (lv) => onChangeBuild((p) => ({ ...p, subLv: lv })),
      });
    }

    const nsSkill =
      build.gearTier >= 2 && selectedStudent.skills.gearNormal
        ? selectedStudent.skills.gearNormal
        : selectedStudent.skills.normal;
    if (nsSkill) {
      const nsEx = extractSkillBuffsAtLevel(nsSkill, build.normalLv);
      if (nsEx.labels.length > 0) {
        cards.push({
          key: "normal",
          tag:
            build.gearTier >= 2 && selectedStudent.skills.gearNormal
              ? "ノーマル+"
              : "ノーマル",
          skill: nsSkill,
          lv: build.normalLv,
          maxLv: 10,
          enabled: selfToggles.normalBuffEnabled,
          hasEffect: true,
          labels: nsEx.labels,
          onToggle: (v) =>
            onChangeSelfToggles((p) => ({ ...p, normalBuffEnabled: v })),
          onChangeLv: (lv) =>
            onChangeBuild((p) => ({ ...p, normalLv: lv })),
        });
      }
    }

    if (selectedStudent.skills.ex) {
      const exEx = extractSkillBuffsAtLevel(
        selectedStudent.skills.ex,
        build.exLv
      );
      if (exEx.labels.length > 0) {
        cards.push({
          key: "ex",
          tag: "EXバフ",
          skill: selectedStudent.skills.ex,
          lv: build.exLv,
          maxLv: 5,
          enabled: selfToggles.exBuffEnabled,
          hasEffect: true,
          labels: exEx.labels,
          onToggle: (v) =>
            onChangeSelfToggles((p) => ({ ...p, exBuffEnabled: v })),
          onChangeLv: (lv) => onChangeBuild((p) => ({ ...p, exLv: lv })),
        });
      }
    }

    return cards;
  }, [
    selectedStudent,
    build.ueStar,
    build.passiveLv,
    build.subLv,
    build.normalLv,
    build.exLv,
    build.gearTier,
    build.applyPassiveSkill,
    selfToggles,
    onChangeBuild,
    onChangeSelfToggles,
  ]);

  const activeSkillCount = selfSkillCards.filter(
    (c) => c.hasEffect && c.enabled
  ).length;

  // Damage percentage candidates for selected attack skill slot
  const activeAttackSkill = useMemo(() => {
    if (!selectedStudent) return null;
    if (skillSlot === "ex") return selectedStudent.skills.ex;
    if (skillSlot === "normal") {
      return build.gearTier >= 2 && selectedStudent.skills.gearNormal
        ? selectedStudent.skills.gearNormal
        : selectedStudent.skills.normal;
    }
    return null;
  }, [selectedStudent, skillSlot, build.gearTier]);

  const activeAttackLv =
    skillSlot === "ex"
      ? build.exLv
      : skillSlot === "normal"
      ? build.normalLv
      : 1;

  const skillPctCandidates = useMemo(
    () => extractSkillPercentages(activeAttackSkill, activeAttackLv),
    [activeAttackSkill, activeAttackLv]
  );

  const cycleTerrain = () => {
    const idx = TERRAIN_KEYS.indexOf(terrain);
    onChangeTerrain(TERRAIN_KEYS[(idx + 1) % TERRAIN_KEYS.length]);
  };

  const applyComboPreset = (presetIds: string[]) => {
    const nextList: ActiveBuffEntry[] = [];
    for (const id of presetIds) {
      const found = SUPPORTER_BUFF_PRESETS.find((p) => p.id === id);
      if (found) nextList.push(presetToActiveBuff(found));
    }
    onChangeActiveBuffs(nextList);
    setComboMenuOpen(false);
  };

  const manualBuffSummary = useMemo(
    () => formatBuffEffectsSummary(manualBuff),
    [manualBuff]
  );

  return (
    <div className="space-y-3">
      {/* Top Search & Roster Bar */}
      <div className="relative flex items-center gap-2">
        <div className="relative flex-1">
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#dfe5ec]/90 border border-white/70 shadow-xs">
            <Search className="w-4 h-4 text-slate-500 shrink-0" />
            <input
              type="text"
              value={studentQuery}
              onFocus={() => setSearchDropdownOpen(true)}
              onChange={(e) => {
                setStudentQuery(e.target.value);
                setSearchDropdownOpen(true);
              }}
              placeholder="生徒"
              className="w-full bg-transparent text-sm font-bold text-slate-800 placeholder:text-slate-500 focus:outline-none"
            />
            {studentQuery && (
              <button
                type="button"
                onClick={() => setStudentQuery("")}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {searchDropdownOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setSearchDropdownOpen(false)}
              />
              <div className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-2xl bg-white border border-slate-200 shadow-xl p-2 max-h-72 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1">
                {searchCandidates.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onSelectStudent(s);
                      setStudentQuery("");
                      setSearchDropdownOpen(false);
                    }}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-xl text-left transition cursor-pointer ${
                      s.id === selectedStudent?.id
                        ? "bg-sky-50 ring-1 ring-sky-400"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <img
                      src={getStudentIconUrl(s.id)}
                      alt={s.name}
                      className="w-8 h-8 rounded-lg object-cover bg-slate-200 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-slate-900 truncate">
                        {s.name}
                      </div>
                      <div className="flex items-center gap-1 mt-0.5">
                        <span
                          className={`px-1.5 py-0 rounded text-[9px] font-black ${
                            ATTACK_BADGE_CLASS[s.bulletType]
                          }`}
                        >
                          {s.bulletType}
                        </span>
                        <span className="text-[10px] font-bold text-slate-500">
                          {s.tacticRole}
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setRosterOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#dfe5ec]/90 border border-white/70 text-xs font-black text-slate-800 hover:bg-white transition shadow-xs cursor-pointer shrink-0"
        >
          <List className="w-4 h-4" />
          <span>一覧</span>
        </button>
      </div>

      {/* Main Glass Card: Character Header + Summary + Collapsible Status */}
      {selectedStudent && calculated && (
        <section className="rounded-2xl bg-[#dfe5ec]/85 backdrop-blur-md border border-white/60 shadow-sm p-3.5 sm:p-4 space-y-3">
          {/* Character Header */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={getStudentIconUrl(selectedStudent.id)}
                alt={selectedStudent.name}
                className="w-16 h-16 rounded-2xl object-cover bg-slate-200 border border-white shadow-xs shrink-0"
              />
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-black italic tracking-tight text-slate-900 truncate">
                    {selectedStudent.name}
                  </h2>
                  <Link
                    href={`/students?id=${selectedStudent.id}`}
                    title="生徒DBへ"
                    className="text-slate-400 hover:text-sky-700 shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {/* Row 1 Badges */}
                <div className="flex flex-wrap items-center gap-1">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black italic text-white ${
                      selectedStudent.squadType === "SPECIAL"
                        ? "bg-[#0094d8]"
                        : "bg-rose-600"
                    }`}
                  >
                    {selectedStudent.squadType}
                  </span>
                  {selectedStudent.tacticRole && (
                    <span className="px-2 py-0.5 rounded-full bg-white/80 text-[10px] font-extrabold text-slate-700">
                      {selectedStudent.tacticRole}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full bg-white/80 text-[10px] font-extrabold text-slate-800 tabular-nums">
                    Lv.{build.level}
                  </span>
                </div>

                {/* Row 2 Badges */}
                <div className="flex flex-wrap items-center gap-1">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      ATTACK_BADGE_CLASS[selectedStudent.bulletType]
                    }`}
                  >
                    {selectedStudent.bulletType}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                      ARMOR_BADGE_CLASS[selectedStudent.armorType]
                    }`}
                  >
                    {selectedStudent.armorType}
                  </span>
                  {selectedStudent.weaponType && (
                    <span className="px-2 py-0.5 rounded-full bg-white/80 text-[10px] font-extrabold text-slate-700">
                      {selectedStudent.weaponType}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Right Terrain + Adaptability Widget */}
            <button
              type="button"
              onClick={cycleTerrain}
              title={`${TERRAIN_LABELS[terrain]} (${terrainInfo.grade})`}
              className="flex flex-col items-center gap-1 p-1.5 rounded-xl bg-white/75 border border-white hover:bg-white transition cursor-pointer shrink-0"
            >
              <span className="w-7 h-7 rounded-lg bg-slate-800 flex items-center justify-center">
                <img
                  src={getTerrainIconUrl(terrain)}
                  alt={TERRAIN_LABELS[terrain]}
                  className="w-5 h-5 object-contain"
                />
              </span>
              <img
                src={getAdaptIconUrl(terrainInfo.index)}
                alt={terrainInfo.grade}
                className="w-7 h-7 object-contain"
              />
            </button>
          </div>

          {/* Sub Action Bar */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full bg-white/80 border border-white shadow-2xs">
              <img
                src={getStudentIconUrl(selectedStudent.id)}
                alt={selectedStudent.name}
                className="w-5 h-5 rounded-full object-cover"
              />
              <span className="text-xs font-extrabold text-slate-800">
                {selectedStudent.name}
              </span>
            </div>

            <div className="relative flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStatusDetailOpen((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold transition cursor-pointer ${
                  statusDetailOpen
                    ? "bg-slate-800 text-white"
                    : "bg-white/80 text-slate-700 hover:bg-white"
                }`}
              >
                <Search className="w-3 h-3" />
                <span>詳細</span>
              </button>

              <button
                type="button"
                onClick={() => setPresetMenuOpen((v) => !v)}
                className="w-7 h-7 rounded-full bg-white/80 text-slate-700 hover:bg-white flex items-center justify-center transition cursor-pointer"
              >
                <MoreVertical className="w-3.5 h-3.5" />
              </button>

              {presetMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setPresetMenuOpen(false)}
                  />
                  <div className="absolute right-0 top-full mt-1 z-40 w-44 rounded-xl bg-white border border-slate-200 shadow-lg p-1 space-y-0.5">
                    {PRESET_OPTIONS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          onChangeBuild(getBuildPreset(p.id, selectedStudent));
                          setPresetMenuOpen(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-700 hover:bg-sky-50 hover:text-sky-800 cursor-pointer"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Stat Summary Card */}
          <div className="rounded-xl bg-white/55 border border-white/70 p-3 space-y-2">
            <div className="grid grid-cols-2 gap-x-4 gap-y-2">
              {[
                {
                  key: "MaxHP" as const,
                  label: "最大HP",
                  val: calculated.stats.MaxHP.finalValue + spSupportBonus.hp,
                  hasSp: spSupportBonus.hp > 0,
                },
                {
                  key: "AttackPower" as const,
                  label: "攻撃力",
                  val:
                    calculated.stats.AttackPower.finalValue +
                    spSupportBonus.atk,
                  hasSp: spSupportBonus.atk > 0,
                },
                {
                  key: "DefensePower" as const,
                  label: "防御力",
                  val:
                    calculated.stats.DefensePower.finalValue +
                    spSupportBonus.def,
                  hasSp: spSupportBonus.def > 0,
                },
                {
                  key: "HealPower" as const,
                  label: "治癒力",
                  val:
                    calculated.stats.HealPower.finalValue + spSupportBonus.heal,
                  hasSp: spSupportBonus.heal > 0,
                },
              ].map((row) => (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <img
                      src={getStatIconUrl(row.key)}
                      alt={row.label}
                      className="w-4 h-4 object-contain brightness-0 opacity-75 shrink-0"
                    />
                    <span className="text-xs font-bold text-slate-700 truncate">
                      {row.label}
                    </span>
                  </div>
                  <span
                    className={`text-sm font-black text-slate-900 tabular-nums ${
                      row.hasSp ? "underline decoration-sky-500 decoration-2" : ""
                    }`}
                  >
                    {row.val.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>

            {statusDetailOpen && (
              <div className="pt-2 border-t border-slate-300/60 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                {[
                  {
                    code: "CriticalPoint",
                    label: "会心値",
                    val: calculated.stats.CriticalPoint.finalValue.toLocaleString(),
                  },
                  {
                    code: "CriticalDamageRate",
                    label: "会心ダメ",
                    val: `${(
                      calculated.stats.CriticalDamageRate.finalValue / 100
                    ).toFixed(0)}%`,
                  },
                  {
                    code: "StabilityPoint",
                    label: "安定値",
                    val: calculated.stats.StabilityPoint.finalValue.toLocaleString(),
                  },
                  {
                    code: "AccuracyPoint",
                    label: "命中値",
                    val: calculated.stats.AccuracyPoint.finalValue.toLocaleString(),
                  },
                  {
                    code: "DefensePenetration",
                    label: "防御貫通",
                    val: calculated.stats.DefensePenetration.finalValue.toLocaleString(),
                  },
                  {
                    code: "AttackPower",
                    label: "SP支援攻撃",
                    val: `+${spSupportBonus.atk.toLocaleString()}`,
                  },
                ].map((d) => (
                  <div
                    key={d.label}
                    className="flex items-center justify-between gap-1"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <img
                        src={getStatIconUrl(d.code)}
                        alt={d.label}
                        className="w-3.5 h-3.5 object-contain brightness-0 opacity-60 shrink-0"
                      />
                      <span className="text-[11px] font-bold text-slate-600 truncate">
                        {d.label}
                      </span>
                    </div>
                    <span className="font-extrabold text-slate-900 tabular-nums">
                      {d.val}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Bottom Footer Mini Buff Counter */}
            <div className="pt-1.5 border-t border-slate-300/50 flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span>
                地形 {TERRAIN_LABELS[terrain]} ({terrainInfo.grade})
              </span>
              {totalActiveBuffCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 font-black tabular-nums">
                  <Sparkles className="w-3 h-3" />
                  ×{totalActiveBuffCount}
                </span>
              )}
            </div>
          </div>

          {/* Collapsible Status Section */}
          <div>
            <button
              type="button"
              onClick={() => setStatusOpen((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-black text-slate-800 cursor-pointer"
            >
              {statusOpen ? (
                <ChevronUp className="w-4 h-4 text-slate-600" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-600" />
              )}
              <span>ステータス</span>
            </button>

            {statusOpen && (
              <div className="mt-2.5 space-y-2.5">
                {/* Row 1: Level Slider */}
                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    min={1}
                    max={90}
                    value={build.level}
                    onChange={(e) =>
                      onChangeBuild((p) => ({
                        ...p,
                        level: Number(e.target.value),
                      }))
                    }
                    className="flex-1 h-2 rounded-full accent-slate-900 cursor-pointer"
                  />
                  <div className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-full bg-white/85 border border-white text-xs font-black text-slate-900 tabular-nums shrink-0">
                    <span>Lv.</span>
                    <input
                      type="number"
                      min={1}
                      max={90}
                      value={build.level}
                      onChange={(e) =>
                        onChangeBuild((p) => ({
                          ...p,
                          level: Math.max(
                            1,
                            Math.min(90, Number(e.target.value) || 1)
                          ),
                        }))
                      }
                      className="w-7 bg-transparent text-right focus:outline-none"
                    />
                  </div>
                </div>

                {/* Row 2: Stars (1..9), Weapon Lv, Bond */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {/* 9 Stars Pill */}
                    <div className="inline-flex items-center gap-0.5 px-2 py-1 rounded-full bg-white/85 border border-white">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((idx) => {
                        const isBase = idx <= 5;
                        const active = isBase
                          ? effStar >= idx
                          : build.ueStar >= idx - 5;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleStarTap(idx)}
                            className="cursor-pointer transition-transform hover:scale-110"
                          >
                            <Star
                              className={`w-4 h-4 ${
                                active
                                  ? isBase
                                    ? "fill-amber-400 text-amber-500"
                                    : "fill-sky-400 text-sky-500"
                                  : "fill-slate-300 text-slate-300"
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>

                    {/* Weapon Lv Pill */}
                    {selectedStudent.weapon && (
                      <div
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/85 border border-white ${
                          build.ueStar === 0 ? "opacity-45" : ""
                        }`}
                      >
                        <span className="w-5 h-5 rounded-full bg-[#0094d8] text-white flex items-center justify-center text-[10px] font-black">
                          固
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={UE_MAX_WEAPON_LEVEL[build.ueStar] || 60}
                          disabled={build.ueStar === 0}
                          value={build.weaponLevel}
                          onChange={(e) =>
                            onChangeBuild((p) => ({
                              ...p,
                              weaponLevel: Math.max(
                                0,
                                Math.min(
                                  UE_MAX_WEAPON_LEVEL[p.ueStar] || 60,
                                  Number(e.target.value) || 0
                                )
                              ),
                            }))
                          }
                          className="w-7 bg-transparent text-xs font-black text-slate-900 text-center tabular-nums focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Bond Pill */}
                  <div className="relative">
                    <div className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full bg-white/85 border border-white">
                      <button
                        type="button"
                        onClick={() =>
                          bondAlts.length > 0 &&
                          setBondPopoverOpen((v) => !v)
                        }
                        className={`relative w-6 h-6 rounded-full overflow-hidden shrink-0 ${
                          bondAlts.length > 0 ? "cursor-pointer" : ""
                        }`}
                      >
                        <img
                          src={getStudentIconUrl(selectedStudent.id)}
                          alt={selectedStudent.name}
                          className="w-full h-full object-cover"
                        />
                        <Heart className="w-3 h-3 fill-rose-500 text-white absolute -bottom-0.5 -right-0.5" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={build.bondDefault}
                        onChange={(e) =>
                          onChangeBuild((p) => ({
                            ...p,
                            bondDefault: Math.max(
                              1,
                              Math.min(100, Number(e.target.value) || 1)
                            ),
                          }))
                        }
                        className="w-8 bg-transparent text-xs font-black text-slate-900 text-right tabular-nums focus:outline-none"
                      />
                    </div>

                    {bondPopoverOpen && bondAlts.length > 0 && (
                      <>
                        <div
                          className="fixed inset-0 z-30"
                          onClick={() => setBondPopoverOpen(false)}
                        />
                        <div className="absolute right-0 top-full mt-1 z-40 w-56 rounded-xl bg-white border border-slate-200 shadow-lg p-2.5 space-y-2">
                          <div className="text-[11px] font-black text-slate-700">
                            別衣装の絆ランク
                          </div>
                          {bondAlts.map((alt) => (
                            <div
                              key={alt.id}
                              className="flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <img
                                  src={getStudentIconUrl(alt.id)}
                                  alt={alt.name}
                                  className="w-6 h-6 rounded-full object-cover shrink-0"
                                />
                                <span className="text-[11px] font-bold text-slate-800 truncate">
                                  {alt.name}
                                </span>
                              </div>
                              <CompactNumInput
                                value={
                                  build.bondOverrides[alt.id] ??
                                  build.bondDefault
                                }
                                min={1}
                                max={100}
                                onChange={(v) =>
                                  onChangeBuild((p) => ({
                                    ...p,
                                    bondOverrides: {
                                      ...p.bondOverrides,
                                      [alt.id]: v,
                                    },
                                  }))
                                }
                                className="w-12"
                              />
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Row 3: Equipment Tiers & Gear & Overflow Menu */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(selectedStudent.equipmentCodes || []).map((code, idx) => {
                      const tier = build.equipTiers[idx] ?? 0;
                      return (
                        <div
                          key={`${code}-${idx}`}
                          className="inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded-full bg-white/85 border border-white"
                        >
                          <img
                            src={
                              tier > 0
                                ? getEquipIconUrl(code, tier)
                                : getEquipFallbackUrl(code)
                            }
                            alt={code}
                            onError={(e) => {
                              const img = e.currentTarget as HTMLImageElement;
                              if (!img.dataset.fb) {
                                img.dataset.fb = "1";
                                img.src = getEquipFallbackUrl(code);
                              }
                            }}
                            className="w-5 h-5 object-contain shrink-0"
                          />
                          <select
                            value={tier}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              onChangeBuild((p) => {
                                const next: [number, number, number] = [
                                  ...p.equipTiers,
                                ] as [number, number, number];
                                next[idx] = val;
                                return { ...p, equipTiers: next };
                              });
                            }}
                            className="bg-transparent text-xs font-black text-slate-900 focus:outline-none cursor-pointer"
                          >
                            {EQUIP_TIERS.map((t) => (
                              <option key={t} value={t}>
                                {t === 0 ? "未" : `T${t}`}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}

                    {/* Beloved Gear (愛用品) */}
                    {selectedStudent.hasGear && selectedStudent.gear && (
                      <div className="inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded-full bg-white/85 border border-white">
                        <img
                          src={getGearIconUrl(selectedStudent.id)}
                          alt={selectedStudent.gear.name}
                          className="w-5 h-5 object-contain shrink-0"
                        />
                        <select
                          value={build.gearTier}
                          onChange={(e) =>
                            onChangeBuild((p) => ({
                              ...p,
                              gearTier: Number(e.target.value) as 0 | 1 | 2,
                            }))
                          }
                          className="bg-transparent text-xs font-black text-slate-900 focus:outline-none cursor-pointer"
                        >
                          <option value={0}>T0</option>
                          <option value={1}>T1</option>
                          <option value={2}>T2</option>
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Equip Quick Menu */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setEquipMenuOpen((v) => !v)}
                      className="w-7 h-7 rounded-full bg-white/85 border border-white text-slate-700 hover:bg-white flex items-center justify-center cursor-pointer"
                    >
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>
                    {equipMenuOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-30"
                          onClick={() => setEquipMenuOpen(false)}
                        />
                        <div className="absolute right-0 top-full mt-1 z-40 w-32 rounded-xl bg-white border border-slate-200 shadow-lg p-1 space-y-0.5">
                          {[10, 9, 8, 0].map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => {
                                onChangeBuild((p) => ({
                                  ...p,
                                  equipTiers: [t, t, t],
                                }));
                                setEquipMenuOpen(false);
                              }}
                              className="w-full text-left px-2.5 py-1 rounded-lg text-xs font-bold text-slate-700 hover:bg-sky-50 cursor-pointer"
                            >
                              {t === 0 ? "装備 全て外す" : `装備 全T${t}`}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Row 4: Potential (WB) */}
                <div
                  className={`flex flex-wrap items-center gap-1.5 ${
                    effStar < 5 ? "opacity-45 pointer-events-none" : ""
                  }`}
                >
                  {(
                    [
                      { key: "hp", alt: "体育WB" },
                      { key: "atk", alt: "射撃WB" },
                      { key: "heal", alt: "衛生WB" },
                    ] as const
                  ).map((wb) => (
                    <div
                      key={wb.key}
                      className="inline-flex items-center gap-1 pl-1.5 pr-2 py-0.5 rounded-full bg-white/85 border border-white"
                    >
                      <img
                        src={getWbIconUrl(wb.key)}
                        alt={wb.alt}
                        className="w-5 h-5 object-contain shrink-0"
                      />
                      <input
                        type="number"
                        min={0}
                        max={25}
                        value={build.potential[wb.key]}
                        onChange={(e) => {
                          const v = Math.max(
                            0,
                            Math.min(25, Number(e.target.value) || 0)
                          );
                          onChangeBuild((p) => ({
                            ...p,
                            potential: { ...p.potential, [wb.key]: v },
                          }));
                        }}
                        className="w-7 bg-transparent text-xs font-black text-slate-900 text-right tabular-nums focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Collapsible SP Support Section */}
      <section className="rounded-2xl bg-[#dfe5ec]/85 backdrop-blur-md border border-white/60 shadow-sm p-3.5 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSpOpen((v) => !v)}
            className="flex items-center gap-1.5 text-xs font-black text-slate-800 cursor-pointer"
          >
            {spOpen ? (
              <ChevronUp className="w-4 h-4 text-slate-600" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-600" />
            )}
            <span>SP支援</span>
            <span className="px-2 py-0.5 rounded-full bg-white/80 text-slate-800 text-[11px] font-black tabular-nums">
              攻撃 +{spSupportBonus.atk.toLocaleString()}
            </span>
          </button>

          <div className="inline-flex rounded-full bg-white/70 p-0.5 border border-slate-200/80">
            <button
              type="button"
              onClick={() =>
                onChangeSpConfig((p) => ({ ...p, mode: "auto" }))
              }
              className={`px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${
                spConfig.mode === "auto"
                  ? "bg-slate-800 text-white"
                  : "text-slate-600"
              }`}
            >
              自動
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeSpConfig((p) => ({ ...p, mode: "manual" }))
              }
              className={`px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${
                spConfig.mode === "manual"
                  ? "bg-slate-800 text-white"
                  : "text-slate-600"
              }`}
            >
              手入力
            </button>
          </div>
        </div>

        {spOpen && (
          <div className="mt-3 space-y-2">
            {spConfig.mode === "auto" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 relative">
                {([0, 1] as const).map((slotIdx) => {
                  const slot = spConfig.slots[slotIdx];
                  const spStudent = slot.studentId
                    ? studentsById.get(slot.studentId) || null
                    : null;
                  return (
                    <div
                      key={slotIdx}
                      className="rounded-xl bg-white/75 border border-white p-2 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSpSearchIdx(slotIdx);
                            setSpSearchQuery("");
                          }}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          {spStudent ? (
                            <img
                              src={getStudentIconUrl(spStudent.id)}
                              alt={spStudent.name}
                              className="w-7 h-7 rounded-lg object-cover shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-lg bg-slate-200 flex items-center justify-center text-slate-500 shrink-0">
                              <Plus className="w-3.5 h-3.5" />
                            </div>
                          )}
                          <span className="text-xs font-extrabold text-slate-800 truncate">
                            {spStudent ? spStudent.name : `SP枠 ${slotIdx + 1}`}
                          </span>
                        </button>

                        {spStudent && (
                          <button
                            type="button"
                            onClick={() =>
                              onChangeSpConfig((prev) => {
                                const next = [...prev.slots] as [
                                  typeof prev.slots[0],
                                  typeof prev.slots[1]
                                ];
                                next[slotIdx] = {
                                  ...next[slotIdx],
                                  studentId: null,
                                };
                                return { ...prev, slots: next };
                              })
                            }
                            className="text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {spStudent && (
                        <div className="flex flex-wrap gap-1">
                          {(
                            [
                              { id: "base90", label: "★3" },
                              { id: "ue2", label: "固2" },
                              { id: "ue3", label: "固3" },
                              { id: "max", label: "MAX" },
                            ] as const
                          ).map((pr) => (
                            <button
                              key={pr.id}
                              type="button"
                              onClick={() =>
                                onChangeSpConfig((prev) => {
                                  const next = [...prev.slots] as [
                                    typeof prev.slots[0],
                                    typeof prev.slots[1]
                                  ];
                                  next[slotIdx] = {
                                    ...next[slotIdx],
                                    preset: pr.id,
                                  };
                                  return { ...prev, slots: next };
                                })
                              }
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${
                                slot.preset === pr.id
                                  ? "bg-[#0094d8] text-white"
                                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                              }`}
                            >
                              {pr.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

                {spSearchIdx !== null && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setSpSearchIdx(null)}
                    />
                    <div className="absolute left-0 right-0 top-full mt-1 z-40 rounded-2xl bg-white border border-slate-200 shadow-xl p-2.5 max-h-64 overflow-y-auto">
                      <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-slate-100 mb-2">
                        <Search className="w-3.5 h-3.5 text-slate-400" />
                        <input
                          type="text"
                          value={spSearchQuery}
                          onChange={(e) => setSpSearchQuery(e.target.value)}
                          placeholder="SPECIAL 生徒を検索"
                          autoFocus
                          className="w-full bg-transparent text-xs font-bold focus:outline-none"
                        />
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                        {specialStudents.map((sp) => (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() => {
                              const idx = spSearchIdx;
                              onChangeSpConfig((prev) => {
                                const next = [...prev.slots] as [
                                  typeof prev.slots[0],
                                  typeof prev.slots[1]
                                ];
                                next[idx] = {
                                  ...next[idx],
                                  studentId: sp.id,
                                };
                                return { ...prev, slots: next };
                              });
                              setSpSearchIdx(null);
                            }}
                            className="flex items-center gap-1.5 px-2 py-1 rounded-xl hover:bg-sky-50 text-left cursor-pointer"
                          >
                            <img
                              src={getStudentIconUrl(sp.id)}
                              alt={sp.name}
                              className="w-6 h-6 rounded-full object-cover shrink-0"
                            />
                            <span className="text-[11px] font-bold text-slate-800 truncate">
                              {sp.name}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-white/75 border border-white px-3 py-2">
                <span className="text-xs font-bold text-slate-700">
                  SP支援攻撃力
                </span>
                <CompactNumInput
                  value={spConfig.manualAtk}
                  min={0}
                  onChange={(v) =>
                    onChangeSpConfig((p) => ({ ...p, manualAtk: v }))
                  }
                  className="w-24"
                />
              </div>
            )}
          </div>
        )}
      </section>

      {/* Collapsible Skills Section (Screenshot 2 Style) */}
      <section className="rounded-2xl bg-[#dfe5ec]/85 backdrop-blur-md border border-white/60 shadow-sm p-3.5 sm:p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSkillsOpen((v) => !v)}
            className="flex items-center gap-2 text-xs font-black text-slate-800 cursor-pointer"
          >
            {skillsOpen ? (
              <ChevronUp className="w-4 h-4 text-slate-600" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-600" />
            )}
            <span>スキル</span>
            <span className="px-2 py-0.5 rounded-full bg-white/80 text-slate-700 text-[11px] font-extrabold tabular-nums">
              {activeSkillCount} / {selfSkillCards.length}
            </span>
          </button>
        </div>

        {skillsOpen && (
          <div className="space-y-2.5">
            {/* Attack Skill Multiplier Bar */}
            <div className="rounded-xl bg-white/75 border border-white p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-full bg-slate-200/70 p-0.5">
                  {(
                    [
                      { id: "ex", label: "EX" },
                      { id: "normal", label: "ノーマル" },
                      { id: "basic", label: "通常" },
                      { id: "manual", label: "手動" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => onChangeSkillSlot(tab.id)}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-black transition cursor-pointer ${
                        skillSlot === tab.id
                          ? "bg-slate-800 text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeGuaranteedCrit(!guaranteedCrit)}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-black transition cursor-pointer ${
                      guaranteedCrit
                        ? "bg-amber-500 text-white"
                        : "bg-slate-200/80 text-slate-600 hover:bg-slate-300/80"
                    }`}
                  >
                    確定会心
                  </button>

                  <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-[11px] font-black text-slate-800">
                    <span>回数</span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeCastCount(Math.max(1, castCount - 1))
                      }
                      className="w-4 h-4 rounded-full bg-white text-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      -
                    </button>
                    <span className="w-4 text-center tabular-nums">
                      {castCount}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeCastCount(Math.min(50, castCount + 1))
                      }
                      className="w-4 h-4 rounded-full bg-white text-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* Skill Parameter Selector & Power Input */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1 min-w-0">
                  {activeAttackSkill && (
                    <span className="text-xs font-extrabold text-slate-800 truncate max-w-[180px] mr-1">
                      {activeAttackSkill.name}
                    </span>
                  )}
                  {skillSlot !== "manual" &&
                    skillSlot !== "basic" &&
                    skillPctCandidates.map((pct, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onChangeSkillParamIndex(idx)}
                        className={`px-2 py-0.5 rounded-full text-[11px] font-black tabular-nums cursor-pointer ${
                          skillParamIndex === idx
                            ? "bg-sky-600 text-white"
                            : "bg-slate-200/75 text-slate-700 hover:bg-slate-300/75"
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {skillSlot === "manual" ? (
                    <div className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600">
                      <span>倍率</span>
                      <CompactNumInput
                        value={manualSkillPowerPct}
                        min={0}
                        step={10}
                        onChange={onChangeManualSkillPowerPct}
                        className="w-20"
                      />
                      <span>%</span>
                    </div>
                  ) : null}

                  <div className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600">
                    <span>補正×</span>
                    <CompactNumInput
                      value={extraSkillMult}
                      min={0.1}
                      max={10}
                      step={0.1}
                      onChange={onChangeExtraSkillMult}
                      className="w-14"
                    />
                  </div>
                </div>
              </div>

              {(skillSlot === "ex" || skillSlot === "normal") && (
                <div className="flex items-center gap-2 pt-0.5">
                  <input
                    type="range"
                    min={1}
                    max={skillSlot === "ex" ? 5 : 10}
                    value={activeAttackLv}
                    onChange={(e) => {
                      const lv = Number(e.target.value);
                      onChangeBuild((p) =>
                        skillSlot === "ex"
                          ? { ...p, exLv: lv }
                          : { ...p, normalLv: lv }
                      );
                    }}
                    className="flex-1 h-1.5 accent-slate-800 cursor-pointer"
                  />
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 text-white text-[10px] font-black tabular-nums">
                    Lv.{activeAttackLv}
                  </span>
                </div>
              )}
            </div>

            {/* Self Buff Skill Cards (Screenshot 2 Pattern) */}
            {selfSkillCards.map((card) => {
              const muted = !card.hasEffect || !card.enabled;
              return (
                <div
                  key={card.key}
                  className={`rounded-xl border p-2.5 transition ${
                    muted
                      ? "bg-white/45 border-white/50"
                      : "bg-white/80 border-white shadow-2xs"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {card.skill.icon && (
                      <img
                        src={getSkillIconUrl(card.skill.icon)}
                        alt={card.skill.name}
                        className={`w-10 h-10 rounded-lg object-contain shrink-0 ${
                          !card.hasEffect || !card.enabled
                            ? "grayscale opacity-45"
                            : ""
                        }`}
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-black truncate ${
                            muted ? "text-slate-400" : "text-slate-900"
                          }`}
                        >
                          {card.skill.name}
                        </span>
                        <span
                          className={`text-[10px] font-bold shrink-0 ${
                            muted ? "text-slate-400" : "text-slate-500"
                          }`}
                        >
                          {card.tag}
                        </span>
                      </div>

                      {card.hasEffect ? (
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5">
                          {card.labels.map((lb, idx) => (
                            <span
                              key={idx}
                              className={`inline-flex items-center gap-1 text-[11px] font-extrabold ${
                                muted ? "text-slate-400" : "text-rose-700"
                              }`}
                            >
                              <img
                                src={getStatIconUrl(lb.statCode)}
                                alt=""
                                className={`w-3.5 h-3.5 object-contain ${
                                  muted ? "grayscale opacity-40" : ""
                                }`}
                              />
                              <span>{lb.text}</span>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[11px] italic text-slate-400 mt-0.5">
                          適用可能な効果がありません
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom Toggle + Slider + MAX */}
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!card.hasEffect}
                      onClick={() => card.onToggle(!card.enabled)}
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black transition shrink-0 ${
                        !card.hasEffect
                          ? "bg-slate-200/60 text-slate-400 cursor-not-allowed"
                          : card.enabled
                          ? "bg-slate-800 text-white cursor-pointer"
                          : "bg-slate-200 text-slate-600 cursor-pointer"
                      }`}
                    >
                      <Check className="w-3 h-3" />
                      <span>オン</span>
                    </button>

                    <input
                      type="range"
                      min={1}
                      max={card.maxLv}
                      disabled={!card.hasEffect}
                      value={card.lv}
                      onChange={(e) => card.onChangeLv(Number(e.target.value))}
                      className={`flex-1 h-1.5 accent-slate-900 ${
                        card.hasEffect
                          ? "cursor-pointer"
                          : "opacity-35 cursor-not-allowed"
                      }`}
                    />

                    <button
                      type="button"
                      disabled={!card.hasEffect}
                      onClick={() => card.onChangeLv(card.maxLv)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black italic transition shrink-0 ${
                        !card.hasEffect
                          ? "bg-slate-200/60 text-slate-400 cursor-not-allowed"
                          : card.lv === card.maxLv
                          ? "bg-slate-800 text-white cursor-pointer"
                          : "bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
                      }`}
                    >
                      {card.lv === card.maxLv ? "MAX" : `Lv.${card.lv}`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Collapsible Buff / Debuff Section (Screenshot 2 Style) */}
      <section className="rounded-2xl bg-[#dfe5ec]/85 backdrop-blur-md border border-white/60 shadow-sm p-3.5 sm:p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setBuffsOpen((v) => !v)}
            className="flex items-center gap-2 text-xs font-black text-slate-800 cursor-pointer"
          >
            {buffsOpen ? (
              <ChevronUp className="w-4 h-4 text-slate-600" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-600" />
            )}
            <span>バフ / デバフ</span>
            <span className="px-2 py-0.5 rounded-full bg-white/80 text-slate-700 text-[11px] font-extrabold tabular-nums">
              {activeBuffs.filter((b) => b.enabled).length} /{" "}
              {activeBuffs.length}
            </span>
          </button>

          {activeBuffs.length > 0 && (
            <button
              type="button"
              onClick={() => onChangeActiveBuffs([])}
              className="text-[11px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
            >
              全解除
            </button>
          )}
        </div>

        {buffsOpen && (
          <div className="space-y-2.5">
            {/* Search Combobox + Preset/Custom 2-Icon Pill */}
            <div className="relative flex items-center gap-2">
              <div className="relative flex-1">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/85 border border-white">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={buffQuery}
                    onFocus={() => setBuffDropdownOpen(true)}
                    onChange={(e) => {
                      setBuffQuery(e.target.value);
                      setBuffDropdownOpen(true);
                    }}
                    placeholder="生徒名やスキル名で検索"
                    className="w-full bg-transparent text-xs font-bold text-slate-800 placeholder:text-slate-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setBuffDropdownOpen((v) => !v)}
                    className="text-slate-500 cursor-pointer"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                {buffDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setBuffDropdownOpen(false)}
                    />
                    <div className="absolute left-0 right-0 top-full mt-1 z-40 rounded-2xl bg-white border border-slate-200 shadow-xl p-1.5 max-h-64 overflow-y-auto space-y-0.5">
                      {filteredBuffPresets.map((preset) => {
                        const already = activeBuffs.some(
                          (b) => b.catalogId === preset.id
                        );
                        const summary = formatBuffEffectsSummary(
                          preset.effects,
                          preset.guaranteedCrit
                        );
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              if (already) {
                                onChangeActiveBuffs((prev) =>
                                  prev.filter((b) => b.catalogId !== preset.id)
                                );
                              } else {
                                onChangeActiveBuffs((prev) => [
                                  ...prev,
                                  presetToActiveBuff(preset),
                                ]);
                              }
                              setBuffDropdownOpen(false);
                              setBuffQuery("");
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-left transition cursor-pointer ${
                              already ? "bg-sky-50" : "hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <img
                                src={getStudentIconUrl(preset.studentId)}
                                alt={preset.sourceName}
                                className="w-6 h-6 rounded-full object-cover shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-extrabold text-slate-800 truncate">
                                  {preset.sourceName}{" "}
                                  <span className="text-slate-500 font-bold">
                                    {preset.slotTag}
                                  </span>
                                </div>
                                <div className="text-[10px] font-bold text-sky-700 truncate">
                                  {summary.join(" / ")}
                                </div>
                              </div>
                            </div>
                            {already && (
                              <Check className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              {/* Right 2-Icon Pill (Preset Combos / Custom Tool) */}
              <div className="relative inline-flex items-center rounded-full bg-white/85 border border-white p-0.5 shrink-0">
                <button
                  type="button"
                  title="定番編成"
                  onClick={() => setComboMenuOpen((v) => !v)}
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition cursor-pointer ${
                    comboMenuOpen
                      ? "bg-slate-800 text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="カスタム数値"
                  onClick={() => setCustomBuffOpen((v) => !v)}
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition cursor-pointer ${
                    customBuffOpen || manualBuffSummary.length > 0
                      ? "bg-slate-800 text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Wrench className="w-3.5 h-3.5" />
                </button>

                {comboMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setComboMenuOpen(false)}
                    />
                    <div className="absolute right-0 top-full mt-1.5 z-40 w-64 rounded-2xl bg-white border border-slate-200 shadow-xl p-1.5 space-y-0.5">
                      {BUFF_COMBO_PRESETS.map((combo) => (
                        <button
                          key={combo.id}
                          type="button"
                          onClick={() => applyComboPreset(combo.presetIds)}
                          className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-bold text-slate-700 hover:bg-sky-50 hover:text-sky-800 cursor-pointer"
                        >
                          {combo.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Active Buff Chips */}
            {activeBuffs.length > 0 && (
              <div className="space-y-1.5">
                {activeBuffs.map((b) => {
                  const typeMismatch =
                    Boolean(b.attackTypeOnly) &&
                    selectedStudent &&
                    b.attackTypeOnly !== selectedStudent.bulletType;
                  const summary = formatBuffEffectsSummary(
                    b.effects,
                    b.guaranteedCrit
                  );
                  return (
                    <div
                      key={b.id}
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border transition ${
                        b.enabled && !typeMismatch
                          ? "bg-white/85 border-white"
                          : "bg-white/45 border-white/40 opacity-60"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onChangeActiveBuffs((prev) =>
                            prev.map((x) =>
                              x.id === b.id ? { ...x, enabled: !x.enabled } : x
                            )
                          )
                        }
                        className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={b.enabled}
                          readOnly
                          className="accent-slate-800 rounded pointer-events-none"
                        />
                        {b.studentId && (
                          <img
                            src={getStudentIconUrl(b.studentId)}
                            alt={b.sourceName}
                            className="w-6 h-6 rounded-full object-cover shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-extrabold text-slate-900 truncate">
                              {b.sourceName}
                            </span>
                            <span className="px-1.5 py-0 rounded bg-slate-200/80 text-[9px] font-black text-slate-700">
                              {b.slotTag}
                            </span>
                            {typeMismatch && (
                              <span className="px-1.5 py-0 rounded bg-rose-100 text-[9px] font-black text-rose-700">
                                {b.attackTypeOnly}専用
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-bold text-sky-700 truncate">
                            {summary.join(" / ")}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onChangeActiveBuffs((prev) =>
                            prev.filter((x) => x.id !== b.id)
                          )
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Custom Manual Buff Panel */}
            {customBuffOpen && (
              <div className="rounded-xl bg-white/80 border border-white p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-800">
                    カスタムバフ / デバフ
                  </span>
                  <button
                    type="button"
                    onClick={() => onChangeManualBuff({})}
                    className="text-[10px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
                  >
                    クリア
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(
                    [
                      { key: "atkPct", label: "攻撃力%" },
                      { key: "atkFlat", label: "攻撃固定" },
                      { key: "critPct", label: "会心値%" },
                      { key: "critFlat", label: "会心固定" },
                      { key: "critDmgPct", label: "会心ダメ%" },
                      { key: "exDmgPct", label: "EX与ダメ%" },
                      { key: "dmgPct", label: "その他与ダメ%" },
                      { key: "effAddPct", label: "特効加算%" },
                      { key: "defDebuffPct", label: "防御デバフ%" },
                      { key: "ignoreDefPct", label: "防御無視%" },
                      { key: "defPenFlat", label: "防御貫通" },
                      { key: "enemyVulnPct", label: "被ダメ増加%" },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-600"
                    >
                      <span className="truncate">{item.label}</span>
                      <CompactNumInput
                        value={manualBuff[item.key] || 0}
                        step={item.key.endsWith("Pct") ? 0.5 : 10}
                        onChange={(v) =>
                          onChangeManualBuff((prev) => ({
                            ...prev,
                            [item.key]: v,
                          }))
                        }
                        className="w-16"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Full Roster Picker Modal */}
      {rosterOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                <Search className="w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder="生徒名・ルビで絞り込み"
                  autoFocus
                  className="w-full text-sm font-bold text-slate-800 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setRosterOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRosterAtkFilter("ALL")}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-black cursor-pointer ${
                  rosterAtkFilter === "ALL"
                    ? "bg-slate-800 text-white"
                    : "bg-white text-slate-600 border border-slate-200"
                }`}
              >
                全属性
              </button>
              {ATTACK_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setRosterAtkFilter(t)}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-black cursor-pointer ${
                    rosterAtkFilter === t
                      ? ATTACK_BADGE_CLASS[t]
                      : "bg-white text-slate-600 border border-slate-200"
                  }`}
                >
                  {t}
                </button>
              ))}
              <span className="mx-1 text-slate-300">|</span>
              {(["ALL", "STRIKER", "SPECIAL"] as const).map((sq) => (
                <button
                  key={sq}
                  type="button"
                  onClick={() => setRosterSquadFilter(sq)}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-black cursor-pointer ${
                    rosterSquadFilter === sq
                      ? "bg-[#0094d8] text-white"
                      : "bg-white text-slate-600 border border-slate-200"
                  }`}
                >
                  {sq === "ALL" ? "すべて" : sq}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3 grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2">
              {rosterStudents.map((s) => {
                const active = s.id === selectedStudent?.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onSelectStudent(s);
                      setRosterOpen(false);
                      setStudentQuery("");
                    }}
                    className={`flex flex-col items-center gap-1 p-2 rounded-xl border text-center transition cursor-pointer ${
                      active
                        ? "bg-sky-50 border-sky-400 ring-2 ring-sky-300"
                        : "bg-white border-slate-200 hover:border-sky-300 hover:bg-slate-50"
                    }`}
                  >
                    <div className="relative">
                      <img
                        src={getStudentIconUrl(s.id)}
                        alt={s.name}
                        loading="lazy"
                        className="w-12 h-12 rounded-xl object-cover bg-slate-200"
                      />
                      <span
                        className={`absolute -bottom-1 -right-1 px-1 py-0 rounded text-[8px] font-black ${
                          ATTACK_BADGE_CLASS[s.bulletType]
                        }`}
                      >
                        {s.bulletType.slice(0, 1)}
                      </span>
                    </div>
                    <span className="text-[11px] font-extrabold text-slate-800 line-clamp-1 w-full">
                      {s.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

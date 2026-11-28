"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { StudentStatSimulator } from "@/components/students/StudentStatSimulator";
import {
  BUFF_COMBO_PRESETS,
  SUPPORTER_BUFF_PRESETS,
  extractSkillBuffsAtLevel,
  extractSkillPercentages,
  formatBuffEffectsSummary,
  presetToActiveBuff,
  type ActiveBuffEntry,
  type BuffEffectsMap,
  type SkillSlotType,
} from "@/lib/damageCalc";
import { includesHiragana } from "@/lib/searchQueryParser";
import {
  getBuildPreset,
  type CalculatedStudentStats,
  type StudentBuildState,
} from "@/lib/studentStatCalc";
import {
  CompactNumInput,
  POPULAR_SPECIAL_IDS,
  SKILL_ICON_BG_HEX,
  buildSimulatorAlts,
  getSkillIconUrl,
  getStatIconUrl,
  getStudentIconUrl,
  type CatalogSkillEntry,
  type CatalogStudent,
  type SpSupportConfig,
} from "./types";

export interface SelfSkillToggles {
  normalBuffEnabled: boolean;
  subBuffEnabled: boolean;
  exBuffEnabled: boolean;
}

interface CombatModifiersPanelProps {
  students: CatalogStudent[];
  studentsById: Map<number, CatalogStudent>;
  selectedStudent: CatalogStudent | null;
  build: StudentBuildState;
  onChangeBuild: React.Dispatch<React.SetStateAction<StudentBuildState>>;
  spConfig: SpSupportConfig;
  onChangeSpConfig: React.Dispatch<React.SetStateAction<SpSupportConfig>>;
  spSlotCalculated: [
    CalculatedStudentStats | null,
    CalculatedStudentStats | null
  ];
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
}

function formatSpBuildLabel(build: StudentBuildState): string {
  if (build.ueStar > 0) return `Lv.${build.level} 固${build.ueStar}`;
  return `Lv.${build.level} ★${build.star}`;
}

export function CombatModifiersPanel({
  students,
  studentsById,
  selectedStudent,
  build,
  onChangeBuild,
  spConfig,
  onChangeSpConfig,
  spSlotCalculated,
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
}: CombatModifiersPanelProps) {
  const [skillsOpen, setSkillsOpen] = useState(true);
  const [spOpen, setSpOpen] = useState(true);
  const [buffsOpen, setBuffsOpen] = useState(true);

  const [spSearchIdx, setSpSearchIdx] = useState<0 | 1 | null>(null);
  const [spSearchQuery, setSpSearchQuery] = useState("");
  const [spShowAll, setSpShowAll] = useState(false);
  const [editingSpSlotIdx, setEditingSpSlotIdx] = useState<0 | 1 | null>(null);

  const [buffQuery, setBuffQuery] = useState("");
  const [buffCategory, setBuffCategory] = useState<
    "all" | "buff" | "eff" | "debuff"
  >("all");
  const [buffDropdownOpen, setBuffDropdownOpen] = useState(false);
  const [comboMenuOpen, setComboMenuOpen] = useState(false);
  const [customBuffOpen, setCustomBuffOpen] = useState(false);

  const specialStudents = useMemo(() => {
    const q = spSearchQuery.trim();
    if (!q && !spShowAll) {
      const popular = POPULAR_SPECIAL_IDS.map((id) =>
        studentsById.get(id)
      ).filter(
        (s): s is CatalogStudent => Boolean(s && s.squadType === "SPECIAL")
      );
      if (popular.length > 0) return popular;
    }
    const base = students.filter((s) => s.squadType === "SPECIAL");
    if (!q) return base;
    return base.filter(
      (s) =>
        includesHiragana(s.name, q) ||
        (s.fullRuby && includesHiragana(s.fullRuby, q))
    );
  }, [students, studentsById, spSearchQuery, spShowAll]);

  const filteredBuffPresets = useMemo(() => {
    const q = buffQuery.trim();
    return SUPPORTER_BUFF_PRESETS.filter((b) => {
      if (buffCategory !== "all" && b.category !== buffCategory) return false;
      if (!q) return true;
      return (
        includesHiragana(b.sourceName, q) || includesHiragana(b.skillName, q)
      );
    });
  }, [buffQuery, buffCategory]);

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
      const mergedLabels = [...(baseEx?.labels || []), ...ex.labels];
      cards.push({
        key: "passive",
        tag:
          build.ueStar >= 2 && selectedStudent.skills.weaponPassive
            ? "パッシブ+"
            : "パッシブ",
        skill: psSkill,
        lv: build.passiveLv,
        maxLv: 10,
        enabled: build.applyPassiveSkill,
        hasEffect: mergedLabels.length > 0,
        labels: mergedLabels,
        onToggle: (v) =>
          onChangeBuild((p) => ({ ...p, applyPassiveSkill: v })),
        onChangeLv: (lv) => onChangeBuild((p) => ({ ...p, passiveLv: lv })),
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
          onChangeLv: (lv) => onChangeBuild((p) => ({ ...p, normalLv: lv })),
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

  const skillBgHex = selectedStudent
    ? SKILL_ICON_BG_HEX[selectedStudent.bulletType] || "#334155"
    : "#334155";

  // Editing SP Modal Target
  const editingSpSlot =
    editingSpSlotIdx !== null ? spConfig.slots[editingSpSlotIdx] : null;
  const editingSpStudent =
    editingSpSlot?.studentId
      ? studentsById.get(editingSpSlot.studentId) || null
      : null;
  const editingSpCalc =
    editingSpSlotIdx !== null ? spSlotCalculated[editingSpSlotIdx] : null;
  const editingSpBuild = useMemo(() => {
    if (!editingSpStudent || !editingSpSlot) return null;
    return (
      editingSpSlot.build ||
      getBuildPreset(
        editingSpSlot.preset === "custom" ? "ue2" : editingSpSlot.preset,
        editingSpStudent
      )
    );
  }, [editingSpStudent, editingSpSlot]);

  return (
    <div className="space-y-3">
      {/* Skills Section */}
      <section className="relative z-10 rounded-2xl bg-[#e6ebf1] border border-slate-200/90 shadow-sm p-3.5 space-y-2.5">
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
          <span className="px-2 py-0.5 rounded-full bg-white text-slate-700 text-[11px] font-extrabold tabular-nums">
            {activeSkillCount} / {selfSkillCards.length}
          </span>
        </button>

        {skillsOpen && (
          <div className="space-y-2.5">
            {/* Attack Skill Multiplier Bar */}
            <div className="rounded-xl bg-white/85 border border-white p-2.5 space-y-2">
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
                    <span className="w-5 text-center tabular-nums">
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

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1 min-w-0">
                  {activeAttackSkill && (
                    <div className="flex items-center gap-1.5 mr-1 min-w-0">
                      {activeAttackSkill.icon && (
                        <span
                          className="w-6 h-6 rounded-md p-1 flex items-center justify-center shrink-0"
                          style={{ backgroundColor: skillBgHex }}
                        >
                          <img
                            src={getSkillIconUrl(activeAttackSkill.icon)}
                            alt=""
                            className="w-full h-full object-contain"
                          />
                        </span>
                      )}
                      <span className="text-xs font-extrabold text-slate-800 truncate max-w-[160px]">
                        {activeAttackSkill.name}
                      </span>
                    </div>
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
                  {skillSlot === "manual" && (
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
                  )}

                  <div className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600">
                    <span>補正×</span>
                    <CompactNumInput
                      value={extraSkillMult}
                      min={0.1}
                      max={10}
                      step={0.1}
                      onChange={onChangeExtraSkillMult}
                      className="w-16"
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
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-white text-[10px] font-black tabular-nums">
                    Lv.{activeAttackLv}
                  </span>
                </div>
              )}
            </div>

            {/* Self Buff Skill Cards */}
            {selfSkillCards.map((card) => {
              const muted = !card.hasEffect || !card.enabled;
              return (
                <div
                  key={card.key}
                  className={`rounded-xl border p-2.5 transition ${
                    muted
                      ? "bg-white/55 border-white/60"
                      : "bg-white/90 border-white shadow-2xs"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {card.skill.icon && (
                      <div
                        className={`w-10 h-10 rounded-lg p-1.5 flex items-center justify-center shrink-0 transition ${
                          muted ? "bg-slate-400/80 opacity-60" : "shadow-2xs"
                        }`}
                        style={
                          muted ? undefined : { backgroundColor: skillBgHex }
                        }
                      >
                        <img
                          src={getSkillIconUrl(card.skill.icon)}
                          alt={card.skill.name}
                          className="w-full h-full object-contain"
                        />
                      </div>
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
                                className={`w-3.5 h-3.5 object-contain brightness-0 ${
                                  muted ? "opacity-30" : "opacity-75"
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
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black italic transition shrink-0 ${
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

      {/* SP Support Section */}
      <section
        className={`relative rounded-2xl bg-[#e6ebf1] border border-slate-200/90 shadow-sm p-3.5 ${
          spSearchIdx !== null ? "z-30" : "z-10"
        }`}
      >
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
            <span className="px-2 py-0.5 rounded-full bg-white text-slate-800 text-[11px] font-black tabular-nums">
              攻撃 +{spSupportBonus.atk.toLocaleString()}
            </span>
          </button>

          <div className="inline-flex rounded-full bg-white/80 p-0.5 border border-slate-200/80">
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
          <div className="mt-2.5 space-y-2">
            {spConfig.mode === "auto" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 relative">
                {([0, 1] as const).map((slotIdx) => {
                  const slot = spConfig.slots[slotIdx];
                  const spStudent = slot.studentId
                    ? studentsById.get(slot.studentId) || null
                    : null;
                  const spCalc = spSlotCalculated[slotIdx];
                  const spAtkContrib = spCalc
                    ? Math.floor((spCalc.stats.AttackPower?.finalValue || 0) * 0.1)
                    : 0;
                  const spBuild =
                    spStudent &&
                    (slot.build ||
                      getBuildPreset(
                        slot.preset === "custom" ? "ue2" : slot.preset,
                        spStudent
                      ));

                  return (
                    <div
                      key={slotIdx}
                      className="rounded-xl bg-white/90 border border-white p-2 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSpSearchIdx((prev) =>
                              prev === slotIdx ? null : slotIdx
                            );
                            setSpSearchQuery("");
                            setSpShowAll(false);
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
                                  studentId: null,
                                  preset: "ue2",
                                  build: null,
                                };
                                return { ...prev, slots: next };
                              })
                            }
                            className="text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {spStudent && spBuild && (
                        <>
                          {/* Clickable Build Adjustment Trigger */}
                          <button
                            type="button"
                            onClick={() => setEditingSpSlotIdx(slotIdx)}
                            className="w-full flex items-center justify-between gap-1 px-2 py-1 rounded-lg bg-sky-50/90 hover:bg-sky-100 border border-sky-200/70 text-[10px] font-black text-sky-900 transition cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-1 truncate">
                              <SlidersHorizontal className="w-3 h-3 text-sky-600 shrink-0" />
                              <span>{formatSpBuildLabel(spBuild)}</span>
                            </span>
                            <span className="text-sky-700 tabular-nums shrink-0">
                              攻+{spAtkContrib.toLocaleString()}
                            </span>
                          </button>

                          {/* Quick Preset Buttons */}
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
                                      build: getBuildPreset(pr.id, spStudent),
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
                        </>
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
                    <div className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-2xl bg-white border border-slate-200 shadow-2xl p-2.5">
                      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-full bg-slate-100 mb-2">
                        <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <input
                          type="text"
                          value={spSearchQuery}
                          onChange={(e) => setSpSearchQuery(e.target.value)}
                          placeholder="SPECIAL 生徒を検索"
                          autoFocus
                          className="w-full bg-transparent text-xs font-bold focus:outline-none"
                        />
                        {spSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setSpSearchQuery("")}
                            className="text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      {!spSearchQuery.trim() && (
                        <div className="flex items-center justify-between px-1 mb-1.5">
                          <span className="text-[10px] font-black text-slate-400">
                            {spShowAll ? "全 SPECIAL 生徒" : "よく使う SP"}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSpShowAll((v) => !v)}
                            className="text-[10px] font-black text-sky-600 hover:underline cursor-pointer"
                          >
                            {spShowAll ? "よく使うのみ" : "すべて表示"}
                          </button>
                        </div>
                      )}

                      <div className="max-h-72 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1 pr-1">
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
                                  studentId: sp.id,
                                  preset: "ue2",
                                  build: getBuildPreset("ue2", sp),
                                };
                                return { ...prev, slots: next };
                              });
                              setSpSearchIdx(null);
                            }}
                            className="flex items-center gap-1.5 px-2 py-1.5 rounded-xl hover:bg-sky-50 text-left cursor-pointer"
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
              <div className="flex items-center justify-between gap-2 rounded-xl bg-white/90 border border-white px-3 py-2">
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

      {/* Buff / Debuff Section */}
      <section
        className={`relative rounded-2xl bg-[#e6ebf1] border border-slate-200/90 shadow-sm p-3.5 space-y-2.5 ${
          buffDropdownOpen || comboMenuOpen ? "z-30" : "z-10"
        }`}
      >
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
            <span className="px-2 py-0.5 rounded-full bg-white text-slate-700 text-[11px] font-extrabold tabular-nums">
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
            <div className="relative flex items-center gap-2">
              <div className="relative flex-1">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/95 border border-white">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={buffQuery}
                    onFocus={() => setBuffDropdownOpen(true)}
                    onChange={(e) => {
                      setBuffQuery(e.target.value);
                      setBuffDropdownOpen(true);
                    }}
                    placeholder="よく使うバフ・デバフを検索"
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
                    <div className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-2xl bg-white border border-slate-200 shadow-2xl p-2 space-y-2">
                      {/* Category Pills */}
                      <div className="flex flex-wrap items-center gap-1 px-0.5">
                        {(
                          [
                            { id: "all", label: "すべて" },
                            { id: "buff", label: "バフ" },
                            { id: "eff", label: "特効" },
                            { id: "debuff", label: "防御DOWN" },
                          ] as const
                        ).map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setBuffCategory(cat.id)}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${
                              buffCategory === cat.id
                                ? "bg-slate-800 text-white"
                                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                            }`}
                          >
                            {cat.label}
                          </button>
                        ))}
                      </div>

                      <div className="max-h-64 overflow-y-auto space-y-0.5 pr-0.5">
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
                                    prev.filter(
                                      (b) => b.catalogId !== preset.id
                                    )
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
                    </div>
                  </>
                )}
              </div>

              <div className="relative inline-flex items-center rounded-full bg-white/95 border border-white p-0.5 shrink-0">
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
                    <div className="absolute right-0 top-full mt-1.5 z-40 w-64 rounded-2xl bg-white border border-slate-200 shadow-2xl p-1.5 space-y-0.5">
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
                          ? "bg-white/90 border-white"
                          : "bg-white/50 border-white/50 opacity-60"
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

            {customBuffOpen && (
              <div className="rounded-xl bg-white/90 border border-white p-3 space-y-2">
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
                <div className="grid grid-cols-2 gap-2">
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
                        className="w-18"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* SP Student Build Simulator Modal */}
      {editingSpSlotIdx !== null &&
        editingSpStudent &&
        editingSpBuild &&
        editingSpCalc && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
            onClick={() => setEditingSpSlotIdx(null)}
          >
            <div
              className="bg-[#f4f7fb] rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-white/70"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={getStudentIconUrl(editingSpStudent.id)}
                    alt={editingSpStudent.name}
                    className="w-10 h-10 rounded-xl object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-black text-slate-900 truncate">
                      {editingSpStudent.name}（SP枠 {editingSpSlotIdx + 1}）
                    </div>
                    <div className="text-[11px] font-bold text-sky-700 tabular-nums">
                      支援加算: 攻撃 +
                      {Math.floor(
                        (editingSpCalc.stats.AttackPower?.finalValue || 0) * 0.1
                      ).toLocaleString()}{" "}
                      / HP +
                      {Math.floor(
                        (editingSpCalc.stats.MaxHP?.finalValue || 0) * 0.1
                      ).toLocaleString()}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingSpSlotIdx(null)}
                  className="px-3 py-1 rounded-full bg-slate-800 text-white text-xs font-black cursor-pointer shrink-0"
                >
                  完了
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3 sm:p-4">
                <StudentStatSimulator
                  student={{
                    ...editingSpStudent,
                    cover: Boolean(editingSpStudent.cover),
                  }}
                  alts={buildSimulatorAlts(editingSpStudent, studentsById)}
                  build={editingSpBuild}
                  onChangeBuild={(updater) => {
                    const idx = editingSpSlotIdx;
                    onChangeSpConfig((prev) => {
                      const next = [...prev.slots] as [
                        typeof prev.slots[0],
                        typeof prev.slots[1]
                      ];
                      const cur = next[idx];
                      const base =
                        cur.build ||
                        getBuildPreset(
                          cur.preset === "custom" ? "ue2" : cur.preset,
                          editingSpStudent
                        );
                      next[idx] = {
                        ...cur,
                        preset: "custom",
                        build: updater(base),
                      };
                      return { ...prev, slots: next };
                    });
                  }}
                  calculated={editingSpCalc}
                />
              </div>
            </div>
          </div>
        )}
    </div>
  );
}

import type { CalculatedStudentStats } from "./studentStatCalc";

export type AttackType = "爆発" | "貫通" | "神秘" | "振動" | "分解";
export type ArmorType =
  | "軽装備"
  | "重装甲"
  | "特殊装甲"
  | "弾力装甲"
  | "複合装甲";
export type TerrainKey = "Street" | "Outdoor" | "Indoor";
export type TerrainGrade = "D" | "C" | "B" | "A" | "S" | "SS";
export type SkillSlotType = "ex" | "normal" | "basic" | "manual";

export const ATTACK_TYPES: AttackType[] = ["爆発", "貫通", "神秘", "振動", "分解"];
export const ARMOR_TYPES: ArmorType[] = [
  "軽装備",
  "重装甲",
  "特殊装甲",
  "弾力装甲",
  "複合装甲",
];
export const TERRAIN_KEYS: TerrainKey[] = ["Street", "Outdoor", "Indoor"];
export const TERRAIN_LABELS: Record<TerrainKey, string> = {
  Street: "市街地",
  Outdoor: "屋外",
  Indoor: "屋内",
};
export const TERRAIN_GRADES: TerrainGrade[] = ["D", "C", "B", "A", "S", "SS"];
export const ADAPT_INDEX_TO_GRADE: TerrainGrade[] = ["D", "C", "B", "A", "S", "SS"];

export const TERRAIN_MULTIPLIER: Record<TerrainGrade, number> = {
  D: 0.8,
  C: 0.9,
  B: 1.0,
  A: 1.1,
  S: 1.2,
  SS: 1.3,
};

export const EFFECTIVENESS_MATRIX: Record<
  AttackType,
  Record<ArmorType, number>
> = {
  爆発: {
    軽装備: 2.0,
    重装甲: 1.0,
    特殊装甲: 1.0,
    弾力装甲: 0.5,
    複合装甲: 1.0,
  },
  貫通: {
    軽装備: 0.5,
    重装甲: 2.0,
    特殊装甲: 1.0,
    弾力装甲: 1.0,
    複合装甲: 1.0,
  },
  神秘: {
    軽装備: 1.0,
    重装甲: 0.5,
    特殊装甲: 2.0,
    弾力装甲: 1.0,
    複合装甲: 0.5,
  },
  振動: {
    軽装備: 1.0,
    重装甲: 0.5,
    特殊装甲: 1.5,
    弾力装甲: 2.0,
    複合装甲: 0.5,
  },
  分解: {
    軽装備: 0.5,
    重装甲: 1.5,
    特殊装甲: 1.0,
    弾力装甲: 1.0,
    複合装甲: 2.0,
  },
};

export function resolveStudentTerrainGrade(
  baseAdaptation: number,
  terrain: TerrainKey,
  weapon: { adaptationType?: string; adaptationValue?: number } | null | undefined,
  ueStar: number
): { index: number; grade: TerrainGrade; boosted: boolean } {
  const safeBase = Math.max(0, Math.min(5, Math.round(baseAdaptation || 0)));
  const boosted =
    ueStar >= 3 &&
    Boolean(weapon?.adaptationValue) &&
    weapon?.adaptationType === terrain;
  const bonus = boosted ? Number(weapon?.adaptationValue || 0) : 0;
  const index = Math.max(0, Math.min(5, safeBase + bonus));
  return {
    index,
    grade: ADAPT_INDEX_TO_GRADE[index] || "D",
    boosted,
  };
}

export function calcSpSupportBonus(
  sp1: CalculatedStudentStats | null,
  sp2: CalculatedStudentStats | null
): { hp: number; atk: number; def: number; heal: number } {
  const addFrom = (calc: CalculatedStudentStats | null) => {
    if (!calc) return { hp: 0, atk: 0, def: 0, heal: 0 };
    return {
      hp: Math.floor((calc.stats.MaxHP?.finalValue || 0) * 0.1),
      atk: Math.floor((calc.stats.AttackPower?.finalValue || 0) * 0.1),
      def: Math.floor((calc.stats.DefensePower?.finalValue || 0) * 0.05),
      heal: Math.floor((calc.stats.HealPower?.finalValue || 0) * 0.05),
    };
  };
  const a = addFrom(sp1);
  const b = addFrom(sp2);
  return {
    hp: a.hp + b.hp,
    atk: a.atk + b.atk,
    def: a.def + b.def,
    heal: a.heal + b.heal,
  };
}

export type BuffEffectKind =
  | "atkPct"
  | "atkFlat"
  | "critPct"
  | "critFlat"
  | "critDmgPct"
  | "exDmgPct"
  | "dmgPct"
  | "effAddPct"
  | "defDebuffPct"
  | "defDebuffFlat"
  | "enemyVulnPct"
  | "stabilityFlat"
  | "defPenFlat"
  | "ignoreDefPct"
  | "critResDebuff";

export type BuffEffectsMap = Partial<Record<BuffEffectKind, number>>;

export interface ActiveBuffEntry {
  id: string;
  catalogId?: string;
  studentId?: number;
  sourceName: string;
  skillName: string;
  slotTag: "EX" | "NS" | "PS" | "SS" | "カスタム";
  enabled: boolean;
  attackTypeOnly?: AttackType;
  effects: BuffEffectsMap;
  guaranteedCrit?: boolean;
}

export interface SupporterBuffPreset {
  id: string;
  studentId: number;
  sourceName: string;
  skillName: string;
  slotTag: "EX" | "NS" | "SS";
  category: "buff" | "eff" | "debuff";
  attackTypeOnly?: AttackType;
  effects: BuffEffectsMap;
  guaranteedCrit?: boolean;
}

export const SUPPORTER_BUFF_PRESETS: SupporterBuffPreset[] = [
  {
    id: "kisaki-ex",
    studentId: 20039,
    sourceName: "キサキ",
    skillName: "EX (EX与ダメ)",
    slotTag: "EX",
    category: "buff",
    effects: { exDmgPct: 80.7 },
  },
  {
    id: "ako-ex",
    studentId: 20008,
    sourceName: "アコ",
    skillName: "EX (会心&会心ダメ)",
    slotTag: "EX",
    category: "buff",
    effects: { critPct: 39.5, critDmgPct: 73.3 },
  },
  {
    id: "ako-ss",
    studentId: 20008,
    sourceName: "アコ",
    skillName: "SS (会心ダメ)",
    slotTag: "SS",
    category: "buff",
    effects: { critDmgPct: 17.3 },
  },
  {
    id: "himari-ex",
    studentId: 20020,
    sourceName: "ヒマリ",
    skillName: "EX (攻撃力)",
    slotTag: "EX",
    category: "buff",
    effects: { atkPct: 105 },
  },
  {
    id: "rio-ex",
    studentId: 20041,
    sourceName: "リオ",
    skillName: "EX (攻撃力)",
    slotTag: "EX",
    category: "buff",
    effects: { atkPct: 51.4 },
  },
  {
    id: "rio-ss",
    studentId: 20041,
    sourceName: "リオ",
    skillName: "SS (攻撃力)",
    slotTag: "SS",
    category: "buff",
    effects: { atkPct: 17.3 },
  },
  {
    id: "chare-ex",
    studentId: 10085,
    sourceName: "ハレ（キャンプ）",
    skillName: "EX (攻撃力)",
    slotTag: "EX",
    category: "buff",
    effects: { atkPct: 80.4 },
  },
  {
    id: "chare-ns",
    studentId: 10085,
    sourceName: "ハレ（キャンプ）",
    skillName: "NS (攻撃力)",
    slotTag: "NS",
    category: "buff",
    effects: { atkPct: 24.3 },
  },
  {
    id: "daru-ex",
    studentId: 10089,
    sourceName: "アル（ドレス）",
    skillName: "EX (会心ダメ)",
    slotTag: "EX",
    category: "buff",
    effects: { critDmgPct: 83.4 },
  },
  {
    id: "dako-ex",
    studentId: 10087,
    sourceName: "アコ（ドレス）",
    skillName: "EX (会心&会心ダメ)",
    slotTag: "EX",
    category: "buff",
    effects: { critPct: 19.8, critDmgPct: 57.5 },
  },
  {
    id: "sseia-ex",
    studentId: 10123,
    sourceName: "セイア（水着）",
    skillName: "EX (EX与ダメ)",
    slotTag: "EX",
    category: "buff",
    effects: { exDmgPct: 74.1 },
  },
  {
    id: "nyfuuka-ex",
    studentId: 20022,
    sourceName: "フウカ（正月）",
    skillName: "EX (会心ダメ)",
    slotTag: "EX",
    category: "buff",
    effects: { critDmgPct: 32.1 },
  },
  {
    id: "nyfuuka-ss",
    studentId: 20022,
    sourceName: "フウカ（正月）",
    skillName: "SS (攻撃力)",
    slotTag: "SS",
    category: "buff",
    effects: { atkPct: 17.3 },
  },
  {
    id: "kotama-ex",
    studentId: 26001,
    sourceName: "コタマ",
    skillName: "EX (攻撃力)",
    slotTag: "EX",
    category: "buff",
    effects: { atkPct: 47.4 },
  },
  {
    id: "kotama-ss",
    studentId: 26001,
    sourceName: "コタマ",
    skillName: "SS (攻撃力)",
    slotTag: "SS",
    category: "buff",
    effects: { atkPct: 17.3 },
  },
  {
    id: "skikyou-ss",
    studentId: 20047,
    sourceName: "キキョウ（水着）",
    skillName: "SS (会心ダメ)",
    slotTag: "SS",
    category: "buff",
    effects: { critDmgPct: 17.3 },
  },
  {
    id: "nagisa-ss",
    studentId: 20024,
    sourceName: "ナギサ",
    skillName: "SS (爆発会心ダメ)",
    slotTag: "SS",
    category: "buff",
    attackTypeOnly: "爆発",
    effects: { critDmgPct: 24.2 },
  },
  {
    id: "sshiroko-ns",
    studentId: 20027,
    sourceName: "シロコ（水着）",
    skillName: "NS (会心値)",
    slotTag: "NS",
    category: "buff",
    effects: { critPct: 21.9 },
  },
  {
    id: "shoshino-ex",
    studentId: 10045,
    sourceName: "ホシノ（水着）",
    skillName: "EX (爆発特効&攻撃)",
    slotTag: "EX",
    category: "eff",
    attackTypeOnly: "爆発",
    effects: { atkPct: 38.5, effAddPct: 99 },
  },
  {
    id: "nykayo-ex",
    studentId: 10064,
    sourceName: "カヨコ（正月）",
    skillName: "EX (神秘特効)",
    slotTag: "EX",
    category: "eff",
    attackTypeOnly: "神秘",
    effects: { effAddPct: 92.8 },
  },
  {
    id: "sui-ex",
    studentId: 10073,
    sourceName: "ウイ（水着）",
    skillName: "EX (貫通特効)",
    slotTag: "EX",
    category: "eff",
    attackTypeOnly: "貫通",
    effects: { effAddPct: 70.1 },
  },
  {
    id: "kikyou-ns",
    studentId: 10083,
    sourceName: "キキョウ",
    skillName: "NS (振動特効)",
    slotTag: "NS",
    category: "eff",
    attackTypeOnly: "振動",
    effects: { effAddPct: 40.7 },
  },
  {
    id: "skanna-ex",
    studentId: 10096,
    sourceName: "カンナ（水着）",
    skillName: "EX (防御DOWN)",
    slotTag: "EX",
    category: "debuff",
    effects: { defDebuffPct: 47.8 },
  },
  {
    id: "noa-ex",
    studentId: 10052,
    sourceName: "ノア",
    skillName: "EX (防御DOWN)",
    slotTag: "EX",
    category: "debuff",
    effects: { defDebuffPct: 40.5 },
  },
  {
    id: "nagisa-ex",
    studentId: 20024,
    sourceName: "ナギサ",
    skillName: "EX (防御DOWN)",
    slotTag: "EX",
    category: "debuff",
    effects: { defDebuffPct: 40.2 },
  },
  {
    id: "akane-ex",
    studentId: 13000,
    sourceName: "アカネ",
    skillName: "EX (防御DOWN)",
    slotTag: "EX",
    category: "debuff",
    effects: { defDebuffPct: 37.7 },
  },
  {
    id: "maki-ns",
    studentId: 10007,
    sourceName: "マキ",
    skillName: "NS (防御DOWN)",
    slotTag: "NS",
    category: "debuff",
    effects: { defDebuffPct: 34.8 },
  },
  {
    id: "sshiroko-ex",
    studentId: 20027,
    sourceName: "シロコ（水着）",
    skillName: "EX (防御DOWN)",
    slotTag: "EX",
    category: "debuff",
    effects: { defDebuffPct: 34.2 },
  },
  {
    id: "kasumi-ex",
    studentId: 10078,
    sourceName: "カスミ",
    skillName: "EX (防御DOWN)",
    slotTag: "EX",
    category: "debuff",
    effects: { defDebuffPct: 33.5 },
  },
  {
    id: "mine-ex",
    studentId: 10058,
    sourceName: "ミネ",
    skillName: "EX (防御DOWN・中型)",
    slotTag: "EX",
    category: "debuff",
    effects: { defDebuffPct: 32.5 },
  },
  {
    id: "kikyou-ex",
    studentId: 10083,
    sourceName: "キキョウ",
    skillName: "EX (防御DOWN)",
    slotTag: "EX",
    category: "debuff",
    effects: { defDebuffPct: 28.1 },
  },
  {
    id: "rio-ns",
    studentId: 20041,
    sourceName: "リオ",
    skillName: "NS (防御DOWN)",
    slotTag: "NS",
    category: "debuff",
    effects: { defDebuffPct: 25.5 },
  },
  {
    id: "dako-ns",
    studentId: 10087,
    sourceName: "アコ（ドレス）",
    skillName: "NS (防御DOWN)",
    slotTag: "NS",
    category: "debuff",
    effects: { defDebuffPct: 24.0 },
  },
  {
    id: "shanako-ns",
    studentId: 10074,
    sourceName: "ハナコ（水着）",
    skillName: "NS (防御DOWN)",
    slotTag: "NS",
    category: "debuff",
    effects: { defDebuffPct: 20.7 },
  },
  {
    id: "sazusa-ss",
    studentId: 10021,
    sourceName: "アズサ（水着）",
    skillName: "SS (防御DOWN)",
    slotTag: "SS",
    category: "debuff",
    effects: { defDebuffPct: 15.3 },
  },
];

export interface BuffComboPreset {
  id: string;
  label: string;
  presetIds: string[];
}

export const BUFF_COMBO_PRESETS: BuffComboPreset[] = [
  { id: "kisaki-ako", label: "キサキ + アコ", presetIds: ["kisaki-ex", "ako-ex", "ako-ss"] },
  { id: "himari-ako", label: "ヒマリ + アコ", presetIds: ["himari-ex", "ako-ex", "ako-ss"] },
  { id: "kisaki-chare-ako", label: "キサキ + キャンプハレ + アコ", presetIds: ["kisaki-ex", "chare-ex", "ako-ex", "ako-ss"] },
  { id: "kisaki-rio", label: "キサキ + リオ", presetIds: ["kisaki-ex", "rio-ex", "rio-ss"] },
  { id: "shoshino-kisaki-ako", label: "爆発特効 (水着ホシノ + キサキ + アコ)", presetIds: ["shoshino-ex", "kisaki-ex", "ako-ex", "ako-ss"] },
  { id: "nykayo-kisaki-ako", label: "神秘特効 (正月カヨコ + キサキ + アコ)", presetIds: ["nykayo-ex", "kisaki-ex", "ako-ex", "ako-ss"] },
  { id: "sui-kisaki-ako", label: "貫通特効 (水着ウイ + キサキ + アコ)", presetIds: ["sui-ex", "kisaki-ex", "ako-ex", "ako-ss"] },
  { id: "def-down-set", label: "防御デバフ (アカネ + 水着カンナ)", presetIds: ["akane-ex", "skanna-ex"] },
];

export function presetToActiveBuff(preset: SupporterBuffPreset): ActiveBuffEntry {
  return {
    id: `${preset.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    catalogId: preset.id,
    studentId: preset.studentId,
    sourceName: preset.sourceName,
    skillName: preset.skillName,
    slotTag: preset.slotTag,
    enabled: true,
    attackTypeOnly: preset.attackTypeOnly,
    effects: { ...preset.effects },
    guaranteedCrit: preset.guaranteedCrit,
  };
}

export function extractSkillPercentages(
  skill: { parameters?: string[][] } | null | undefined,
  lv: number
): number[] {
  if (!skill?.parameters || !Array.isArray(skill.parameters)) return [];
  const out: number[] = [];
  for (const row of skill.parameters) {
    if (!Array.isArray(row) || row.length === 0) continue;
    const idx = Math.min(Math.max(lv - 1, 0), row.length - 1);
    const raw = String(row[idx] ?? "");
    if (!raw.includes("%")) continue;
    const num = parseFloat(raw.replace(/[^0-9.\-]/g, ""));
    if (Number.isFinite(num) && num > 0) {
      out.push(num);
    }
  }
  return out;
}

export interface ExtractedSkillBuffResult {
  effects: BuffEffectsMap;
  labels: { statCode: string; text: string }[];
}

export function extractSkillBuffsAtLevel(
  skill: { buffs?: { stat: string; values: number[] }[] } | null | undefined,
  lv: number
): ExtractedSkillBuffResult {
  const effects: BuffEffectsMap = {};
  const labels: { statCode: string; text: string }[] = [];
  if (!skill?.buffs || !Array.isArray(skill.buffs) || skill.buffs.length === 0) {
    return { effects, labels };
  }

  const add = (key: BuffEffectKind, val: number) => {
    effects[key] = (effects[key] || 0) + val;
  };
  const fmtPct = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(1).replace(/\.0$/, "")}%`;
  const fmtFlat = (v: number) => `${v >= 0 ? "+" : ""}${Math.round(v).toLocaleString()}`;

  for (const b of skill.buffs) {
    if (!Array.isArray(b.values) || b.values.length === 0) continue;
    const idx = Math.min(Math.max(lv - 1, 0), b.values.length - 1);
    const rawVal = Number(b.values[idx]) || 0;
    if (rawVal === 0) continue;
    const stat = b.stat;

    if (stat === "AttackPower_Coefficient") {
      const pct = rawVal / 100;
      add("atkPct", pct);
      labels.push({ statCode: "AttackPower", text: `攻撃力 ${fmtPct(pct)}` });
    } else if (stat === "AttackPower_Base" || stat === "AttackPower_BaseOuter") {
      add("atkFlat", rawVal);
      labels.push({ statCode: "AttackPower", text: `攻撃力 ${fmtFlat(rawVal)}` });
    } else if (stat === "CriticalPoint_Coefficient") {
      const pct = rawVal / 100;
      add("critPct", pct);
      labels.push({ statCode: "CriticalPoint", text: `会心値 ${fmtPct(pct)}` });
    } else if (stat === "CriticalPoint_Base" || stat === "CriticalPoint_BaseOuter") {
      add("critFlat", rawVal);
      labels.push({ statCode: "CriticalPoint", text: `会心値 ${fmtFlat(rawVal)}` });
    } else if (
      stat === "CriticalDamageRate_Coefficient" ||
      stat === "CriticalDamageRate_Base"
    ) {
      const pct = rawVal / 100;
      add("critDmgPct", pct);
      labels.push({ statCode: "CriticalDamageRate", text: `会心ダメ ${fmtPct(pct)}` });
    } else if (stat === "StabilityPoint_Base" || stat === "StabilityPoint_BaseOuter") {
      add("stabilityFlat", rawVal);
      labels.push({ statCode: "StabilityPoint", text: `安定値 ${fmtFlat(rawVal)}` });
    } else if (stat === "DefensePenetration_Base" || stat === "DefensePenetration_BaseOuter") {
      add("defPenFlat", rawVal);
      labels.push({ statCode: "DefensePenetration", text: `防御貫通 ${fmtFlat(rawVal)}` });
    } else if (stat.startsWith("Enhance") && stat.endsWith("Rate_Base")) {
      const pct = rawVal / 100;
      add("effAddPct", pct);
      labels.push({ statCode: "AttackPower", text: `特効加算 ${fmtPct(pct)}` });
    }
  }

  return { effects, labels };
}

export function formatBuffEffectsSummary(
  effects: BuffEffectsMap,
  guaranteedCrit?: boolean
): string[] {
  const parts: string[] = [];
  const fPct = (n: number) => `${n >= 0 ? "+" : ""}${Number(n.toFixed(1))}%`;
  const fNum = (n: number) => `${n >= 0 ? "+" : ""}${Math.round(n).toLocaleString()}`;
  if (effects.atkPct) parts.push(`攻撃 ${fPct(effects.atkPct)}`);
  if (effects.atkFlat) parts.push(`攻撃 ${fNum(effects.atkFlat)}`);
  if (effects.critPct) parts.push(`会心 ${fPct(effects.critPct)}`);
  if (effects.critFlat) parts.push(`会心 ${fNum(effects.critFlat)}`);
  if (effects.critDmgPct) parts.push(`会心ダメ ${fPct(effects.critDmgPct)}`);
  if (effects.exDmgPct) parts.push(`EX与ダメ ${fPct(effects.exDmgPct)}`);
  if (effects.dmgPct) parts.push(`与ダメ ${fPct(effects.dmgPct)}`);
  if (effects.effAddPct) parts.push(`特効 ${fPct(effects.effAddPct)}`);
  if (effects.defDebuffPct) parts.push(`防御 -${Number(effects.defDebuffPct.toFixed(1))}%`);
  if (effects.defDebuffFlat) parts.push(`防御 -${Math.round(effects.defDebuffFlat).toLocaleString()}`);
  if (effects.ignoreDefPct) parts.push(`防御無視 ${Number(effects.ignoreDefPct.toFixed(1))}%`);
  if (effects.defPenFlat) parts.push(`防御貫通 ${fNum(effects.defPenFlat)}`);
  if (effects.enemyVulnPct) parts.push(`被ダメ ${fPct(effects.enemyVulnPct)}`);
  if (effects.stabilityFlat) parts.push(`安定 ${fNum(effects.stabilityFlat)}`);
  if (effects.critResDebuff) parts.push(`会心抵抗 -${Math.round(effects.critResDebuff)}`);
  if (guaranteedCrit) parts.push("確定会心");
  return parts;
}

export interface BossPreset {
  id: string;
  name: string;
  difficulty: string;
  armorType: ArmorType;
  level: number;
  defense: number;
  critRes: number;
  critDmgResPct: number;
  hp: number;
  notes?: string;
}

export const BOSS_PRESETS: BossPreset[] = [
  {
    id: "custom",
    name: "カスタム敵",
    difficulty: "自由入力",
    armorType: "重装甲",
    level: 90,
    defense: 1000,
    critRes: 100,
    critDmgResPct: 50,
    hp: 10000000,
  },
];

export interface DamageCalcInput {
  attackerLevel: number;
  preBattleAtk: number;
  spSupportAtk: number;
  atkBuffPct: number;
  atkBuffFlat: number;
  preBattleCrit: number;
  critBuffPct: number;
  critBuffFlat: number;
  preBattleCritDmgPct: number;
  critDmgBuffPct: number;
  preBattleStability: number;
  stabilityBuffFlat: number;
  preBattleAccuracy: number;
  preBattleDefPen: number;
  defPenBuffFlat: number;
  ignoreDefPct: number;
  attackType: AttackType;
  terrainGrade: TerrainGrade;
  skillSlot: SkillSlotType;
  skillPowerPct: number;
  extraSkillMult: number;
  castCount: number;
  guaranteedCrit: boolean;
  exDmgBuffPct: number;
  otherDmgBuffPct: number;
  effAddPct: number;

  // Enemy side
  enemyLevel: number;
  enemyArmor: ArmorType;
  enemyDef: number;
  enemyCritRes: number;
  critResDebuff: number;
  enemyCritDmgResPct: number;
  enemyDodge: number;
  defDebuffPct: number;
  defDebuffFlat: number;
  enemyDmgTakenBuffPct: number;
  bossHp: number;
}

export interface DamageRangeResult {
  min: number;
  avg: number;
  max: number;
}

export interface DamageCalcBreakdown {
  effectiveAtk: number;
  effectiveCrit: number;
  critRate: number;
  critDmgMult: number;
  hitRate: number;
  minStability: number;
  avgStability: number;
  baseTypeMult: number;
  finalTypeMult: number;
  terrainMult: number;
  effectiveEnemyDef: number;
  defMult: number;
  defReductionPct: number;
  levelMult: number;
  appliedExDmgPct: number;
  damageBuffMult: number;
  vulnMult: number;
  nonCrit: DamageRangeResult;
  crit: DamageRangeResult;
  expected: DamageRangeResult;
  totalNonCrit: DamageRangeResult;
  totalCrit: DamageRangeResult;
  totalExpected: DamageRangeResult;
  bossHpPctExpected: number | null;
  bossHpPctCritAvg: number | null;
  bossHpPctCritMin: number | null;
  bossHpPctCritMax: number | null;
  castsToKillExpected: number | null;
  castsToKillCritAvg: number | null;
}

export function calculateBlueArchiveDamage(
  input: DamageCalcInput
): DamageCalcBreakdown {
  // 基本ステータス計算: (基礎値 + 固定値バフ合計 - 固定値デバフ合計) × (100% + 割合バフ合計 - 割合デバフ合計)
  // ※ preBattleAtk には装備・パッシブ補正込みの戦闘前攻撃力が渡され、SP支援を加算した値に固定値バフを先に足してから割合倍率を適用する
  const preBattleTotalAtk =
    Math.max(0, input.preBattleAtk) + Math.max(0, input.spSupportAtk);
  const atkPctMult = Math.max(0.1, 1 + Math.max(-90, input.atkBuffPct) / 100);
  const effectiveAtk = Math.max(
    0,
    (preBattleTotalAtk + input.atkBuffFlat) * atkPctMult
  );

  const effectiveEnemyCritRes = Math.max(
    0,
    input.enemyCritRes - Math.max(0, input.critResDebuff)
  );
  const critPctMult = Math.max(0.1, 1 + Math.max(-90, input.critBuffPct) / 100);
  const effectiveCrit = Math.max(
    0,
    (Math.max(0, input.preBattleCrit) + input.critBuffFlat) * critPctMult -
      effectiveEnemyCritRes
  );
  const critRate = input.guaranteedCrit
    ? 1
    : effectiveCrit / (effectiveCrit + 666.6667);

  const critDmgMult = Math.max(
    1.0,
    (input.preBattleCritDmgPct +
      input.critDmgBuffPct -
      input.enemyCritDmgResPct) /
      100
  );

  const dodgeGap = input.enemyDodge - Math.max(0, input.preBattleAccuracy);
  const hitRate = dodgeGap <= 0 ? 1 : 700 / (dodgeGap + 700);

  const stab = Math.max(0, input.preBattleStability + input.stabilityBuffFlat);
  const minStability = Math.min(1.0, 0.2 + stab / (stab + 1000));
  const avgStability = (minStability + 1.0) / 2;

  const baseTypeMult =
    EFFECTIVENESS_MATRIX[input.attackType]?.[input.enemyArmor] ?? 1.0;
  const finalTypeMult =
    baseTypeMult > 1.0
      ? baseTypeMult + Math.max(0, input.effAddPct) / 100
      : baseTypeMult;

  const terrainMult = TERRAIN_MULTIPLIER[input.terrainGrade] ?? 1.0;

  // BA defense debuff caps at 80%
  const debuffFactor = Math.max(
    0.2,
    1 - Math.min(80, Math.max(0, input.defDebuffPct)) / 100
  );
  const ignoreFactor = Math.max(
    0,
    1 - Math.min(100, Math.max(0, input.ignoreDefPct)) / 100
  );
  const baseDefAfterFlat = Math.max(
    0,
    input.enemyDef - Math.max(0, input.defDebuffFlat)
  );
  const effectiveEnemyDef = Math.max(
    0,
    baseDefAfterFlat * debuffFactor * ignoreFactor -
      Math.max(0, input.preBattleDefPen + input.defPenBuffFlat)
  );
  const defMult = 5000 / (5000 + 3 * effectiveEnemyDef);
  const defReductionPct = (1 - defMult) * 100;

  const lvDiff = input.enemyLevel - input.attackerLevel;
  const levelMult = lvDiff > 0 ? Math.max(0.4, 1 - 0.02 * lvDiff) : 1.0;

  const appliedExDmgPct =
    input.skillSlot === "ex" || input.skillSlot === "manual"
      ? input.exDmgBuffPct
      : 0;
  const damageBuffMult = Math.max(
    0.1,
    1 + (appliedExDmgPct + input.otherDmgBuffPct) / 100
  );
  const vulnMult = Math.max(0.1, 1 + input.enemyDmgTakenBuffPct / 100);

  const skillMult =
    (Math.max(0, input.skillPowerPct) / 100) *
    Math.max(0.01, input.extraSkillMult || 1);

  const coreMax =
    effectiveAtk *
    skillMult *
    finalTypeMult *
    terrainMult *
    defMult *
    levelMult *
    damageBuffMult *
    vulnMult;

  const nonCrit: DamageRangeResult = {
    min: Math.round(coreMax * minStability),
    avg: Math.round(coreMax * avgStability),
    max: Math.round(coreMax),
  };

  const crit: DamageRangeResult = {
    min: Math.round(coreMax * minStability * critDmgMult),
    avg: Math.round(coreMax * avgStability * critDmgMult),
    max: Math.round(coreMax * critDmgMult),
  };

  const expMult = (1 - critRate + critRate * critDmgMult) * hitRate;
  const expected: DamageRangeResult = {
    min: Math.round(coreMax * minStability * expMult),
    avg: Math.round(coreMax * avgStability * expMult),
    max: Math.round(coreMax * expMult),
  };

  const casts = Math.max(1, Math.round(input.castCount || 1));
  const totalNonCrit: DamageRangeResult = {
    min: nonCrit.min * casts,
    avg: nonCrit.avg * casts,
    max: nonCrit.max * casts,
  };
  const totalCrit: DamageRangeResult = {
    min: crit.min * casts,
    avg: crit.avg * casts,
    max: crit.max * casts,
  };
  const totalExpected: DamageRangeResult = {
    min: expected.min * casts,
    avg: expected.avg * casts,
    max: expected.max * casts,
  };

  const toHpPct = (dmg: number) =>
    input.bossHp > 0 ? Number(((dmg / input.bossHp) * 100).toFixed(2)) : null;

  return {
    effectiveAtk,
    effectiveCrit,
    critRate,
    critDmgMult,
    hitRate,
    minStability,
    avgStability,
    baseTypeMult,
    finalTypeMult,
    terrainMult,
    effectiveEnemyDef,
    defMult,
    defReductionPct,
    levelMult,
    appliedExDmgPct,
    damageBuffMult,
    vulnMult,
    nonCrit,
    crit,
    expected,
    totalNonCrit,
    totalCrit,
    totalExpected,
    bossHpPctExpected: toHpPct(totalExpected.avg),
    bossHpPctCritAvg: toHpPct(totalCrit.avg),
    bossHpPctCritMin: toHpPct(totalCrit.min),
    bossHpPctCritMax: toHpPct(totalCrit.max),
    castsToKillExpected:
      input.bossHp > 0 && expected.avg > 0
        ? Math.ceil(input.bossHp / expected.avg)
        : null,
    castsToKillCritAvg:
      input.bossHp > 0 && crit.avg > 0
        ? Math.ceil(input.bossHp / crit.avg)
        : null,
  };
}

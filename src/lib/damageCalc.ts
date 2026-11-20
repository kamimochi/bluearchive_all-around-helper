export type AttackType = "爆発" | "貫通" | "神秘" | "振動" | "分解";
export type ArmorType =
  | "軽装備"
  | "重装甲"
  | "特殊装甲"
  | "弾力装甲"
  | "複合装甲";
export type TerrainGrade = "D" | "C" | "B" | "A" | "S" | "SS";

export const ATTACK_TYPES: AttackType[] = ["爆発", "貫通", "神秘", "振動", "分解"];
export const ARMOR_TYPES: ArmorType[] = [
  "軽装備",
  "重装甲",
  "特殊装甲",
  "弾力装甲",
  "複合装甲",
];
export const TERRAIN_GRADES: TerrainGrade[] = ["D", "C", "B", "A", "S", "SS"];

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
  {
    id: "binah-ins",
    name: "ビナー (INSANE)",
    difficulty: "INSANE",
    armorType: "重装甲",
    level: 85,
    defense: 5000,
    critRes: 500,
    critDmgResPct: 50,
    hp: 7000000,
    notes: "超高防御 (Def 5000)・会心抵抗高め",
  },
  {
    id: "binah-tor",
    name: "ビナー (TORMENT)",
    difficulty: "TORMENT",
    armorType: "重装甲",
    level: 90,
    defense: 5000,
    critRes: 500,
    critDmgResPct: 50,
    hp: 24000000,
  },
  {
    id: "hieronymus-ins",
    name: "ヒエロニムス (INSANE)",
    difficulty: "INSANE",
    armorType: "軽装備",
    level: 80,
    defense: 2900,
    critRes: 100,
    critDmgResPct: 50,
    hp: 11000000,
    notes: "緑聖遺物でさらに被ダメ増加可能",
  },
  {
    id: "goz-ins",
    name: "ゴズ (INSANE)",
    difficulty: "INSANE",
    armorType: "特殊装甲",
    level: 80,
    defense: 100,
    critRes: 100,
    critDmgResPct: 50,
    hp: 19000000,
  },
  {
    id: "peroro-ins",
    name: "ペロロジラ (INSANE)",
    difficulty: "INSANE",
    armorType: "特殊装甲",
    level: 80,
    defense: 1500,
    critRes: 100,
    critDmgResPct: 50,
    hp: 17000000,
  },
  {
    id: "kurokage-ins",
    name: "クロカゲ (INSANE)",
    difficulty: "INSANE",
    armorType: "弾力装甲",
    level: 90,
    defense: 1000,
    critRes: 100,
    critDmgResPct: 50,
    hp: 25000000,
  },
  {
    id: "hod-ins",
    name: "ホド (INSANE)",
    difficulty: "INSANE",
    armorType: "重装甲",
    level: 80,
    defense: 2500,
    critRes: 100,
    critDmgResPct: 50,
    hp: 14000000,
  },
  {
    id: "hovercraft-ins",
    name: "ホバークラフト (INSANE)",
    difficulty: "INSANE",
    armorType: "重装甲",
    level: 87,
    defense: 100,
    critRes: 100,
    critDmgResPct: 50,
    hp: 22000000,
  },
];

export interface DamageCalcInput {
  attackerLevel: number;
  baseAtk: number;
  weaponAtk: number;
  equipFlatAtk: number;
  specialSupportAtk: number;
  bondFlatAtk: number;
  equipAtkPct: number;
  psAtkPct: number;
  atkBuffPct: number;
  atkBuffFlat: number;
  baseCrit: number;
  equipCritFlat: number;
  critBuffPct: number;
  critBuffFlat: number;
  baseCritDmgPct: number; // default 200
  critDmgBuffPct: number;
  stability: number;
  attackType: AttackType;
  terrainGrade: TerrainGrade;
  skillPowerPct: number; // e.g. 1200%
  guaranteedCrit: boolean;
  exDmgBuffPct: number;
  otherDmgBuffPct: number;
  effAddPct: number; // 特効加算 e.g. 99% (S.Hoshino)
  defPenetration: number;
  ignoreDefPct: number;
  castCount: number;

  // Enemy side
  enemyLevel: number;
  enemyArmor: ArmorType;
  enemyDef: number;
  enemyCritRes: number;
  enemyCritDmgResPct: number;
  defDebuffPct: number;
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
  minStability: number;
  avgStability: number;
  baseTypeMult: number;
  finalTypeMult: number;
  terrainMult: number;
  effectiveEnemyDef: number;
  defMult: number;
  levelMult: number;
  damageBuffMult: number;
  vulnMult: number;
  nonCrit: DamageRangeResult;
  crit: DamageRangeResult;
  expected: DamageRangeResult;
  totalExpected: DamageRangeResult;
  bossHpPctAvg: number | null;
}

export function calculateBlueArchiveDamage(
  input: DamageCalcInput
): DamageCalcBreakdown {
  const flatTotalAtk =
    Math.max(0, input.baseAtk) +
    Math.max(0, input.weaponAtk) +
    Math.max(0, input.equipFlatAtk) +
    Math.max(0, input.specialSupportAtk) +
    Math.max(0, input.bondFlatAtk) +
    input.atkBuffFlat;

  const pctMult =
    1 +
    (Math.max(-90, input.equipAtkPct) +
      input.psAtkPct +
      input.atkBuffPct) /
      100;
  const effectiveAtk = Math.max(0, flatTotalAtk * pctMult);

  const effectiveCrit = Math.max(
    0,
    (input.baseCrit + input.equipCritFlat + input.critBuffFlat) *
      (1 + input.critBuffPct / 100) -
      input.enemyCritRes
  );
  const critRate = input.guaranteedCrit
    ? 1
    : effectiveCrit / (effectiveCrit + 666.6667);

  const critDmgMult = Math.max(
    1.0,
    (input.baseCritDmgPct + input.critDmgBuffPct - input.enemyCritDmgResPct) / 100
  );

  const stab = Math.max(0, input.stability);
  const minStability = Math.min(1.0, 0.2 + stab / (stab + 1000));
  const avgStability = (minStability + 1.0) / 2;

  const baseTypeMult =
    EFFECTIVENESS_MATRIX[input.attackType]?.[input.enemyArmor] ?? 1.0;
  // 特効加算 applies to Weak/Effective (or weak-type hits > 1.0)
  const finalTypeMult =
    baseTypeMult > 1.0
      ? baseTypeMult + Math.max(0, input.effAddPct) / 100
      : baseTypeMult;

  const terrainMult = TERRAIN_MULTIPLIER[input.terrainGrade] ?? 1.0;

  const debuffFactor = Math.max(0, 1 - Math.min(99, Math.max(0, input.defDebuffPct)) / 100);
  const ignoreFactor = Math.max(0, 1 - Math.min(100, Math.max(0, input.ignoreDefPct)) / 100);
  const effectiveEnemyDef = Math.max(
    0,
    input.enemyDef * debuffFactor * ignoreFactor - Math.max(0, input.defPenetration)
  );
  const defMult = 5000 / (5000 + 3 * effectiveEnemyDef);

  const lvDiff = input.enemyLevel - input.attackerLevel;
  const levelMult = lvDiff > 0 ? Math.max(0.4, 1 - 0.02 * lvDiff) : 1.0;

  const damageBuffMult = Math.max(
    0.1,
    1 + (input.exDmgBuffPct + input.otherDmgBuffPct) / 100
  );
  const vulnMult = Math.max(0.1, 1 + input.enemyDmgTakenBuffPct / 100);

  const skillMult = Math.max(0, input.skillPowerPct) / 100;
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

  const expMult = 1 - critRate + critRate * critDmgMult;
  const expected: DamageRangeResult = {
    min: Math.round(coreMax * minStability * expMult),
    avg: Math.round(coreMax * avgStability * expMult),
    max: Math.round(coreMax * expMult),
  };

  const casts = Math.max(1, Math.round(input.castCount || 1));
  const totalExpected: DamageRangeResult = {
    min: expected.min * casts,
    avg: expected.avg * casts,
    max: expected.max * casts,
  };

  const bossHpPctAvg =
    input.bossHp > 0
      ? Number(((totalExpected.avg / input.bossHp) * 100).toFixed(2))
      : null;

  return {
    effectiveAtk,
    effectiveCrit,
    critRate,
    critDmgMult,
    minStability,
    avgStability,
    baseTypeMult,
    finalTypeMult,
    terrainMult,
    effectiveEnemyDef,
    defMult,
    levelMult,
    damageBuffMult,
    vulnMult,
    nonCrit,
    crit,
    expected,
    totalExpected,
    bossHpPctAvg,
  };
}

import equipmentStatsRaw from "./equipmentStatsData.json";

export interface SkillBuffEffect {
  stat: string;
  values: number[];
}

export interface StudentBuildState {
  level: number;
  star: number;
  ueStar: number;
  weaponLevel: number;
  equipTiers: [number, number, number];
  gearTier: 0 | 1 | 2;
  bondDefault: number;
  bondOverrides: Record<number, number>;
  potential: { hp: number; atk: number; heal: number };
  exLv: number;
  normalLv: number;
  passiveLv: number;
  subLv: number;
  applyPassiveSkill: boolean;
}

export type StatKey =
  | "MaxHP"
  | "AttackPower"
  | "DefensePower"
  | "HealPower"
  | "AccuracyPoint"
  | "DodgePoint"
  | "CriticalPoint"
  | "CriticalChanceResistPoint"
  | "CriticalDamageRate"
  | "CriticalDamageResistRate"
  | "StabilityPoint"
  | "Range"
  | "OppressionPower"
  | "OppressionResist"
  | "DefensePenetration"
  | "AmmoCount";

export interface StatDetail {
  key: StatKey;
  finalValue: number;
  baseValue: number;
  starAndPotentialBonus: number;
  weaponBonus: number;
  bondBonus: number;
  equipFlat: number;
  gearFlat: number;
  passiveFlat: number;
  equipCoeff: number;
  passiveCoeff: number;
  outerBonus: number;
  isBoosted: boolean;
}

export interface CalculatedStudentStats {
  stats: Record<StatKey, StatDetail>;
  weaponBonus: { hp: number; atk: number; heal: number };
  bondTotal: { hp: number; atk: number; def: number; heal: number };
  ammoCost: number;
  regenCost: number;
  activeTerrainBonus: boolean;
}

export interface StudentStatInput {
  id: number;
  starGrade: number;
  equipmentCodes: string[];
  stats: {
    attack1: number;
    attack100: number;
    hp1: number;
    hp100: number;
    defense1: number;
    defense100: number;
    heal1: number;
    heal100: number;
    defensePenetration1?: number;
    defensePenetration100?: number;
    dodge: number;
    accuracy: number;
    critical: number;
    criticalDamage: number;
    stability: number;
    range: number;
    ammoCount: number;
    ammoCost: number;
    regenCost: number;
  };
  skills: {
    passive: { buffs?: SkillBuffEffect[] } | null;
    weaponPassive: { buffs?: SkillBuffEffect[] } | null;
  };
  weapon: {
    adaptationValue: number;
    attack1: number;
    attack100: number;
    hp1: number;
    hp100: number;
    heal1: number;
    heal100: number;
    statLevelUpType?: string;
  } | null;
  hasGear: boolean;
  gear: {
    rawStatTypes?: string[];
    rawStatValues?: number[];
  } | null;
  favorAlts?: number[];
  favorStatType?: string[];
  favorStatValue?: number[][];
  __isIndexOnly?: boolean;
}

export type BuildPresetId = "base90" | "star5" | "ue2" | "ue3" | "max";

export const UE_MAX_WEAPON_LEVEL = [0, 30, 40, 50, 60] as const;
export const STAR_BONUS_HP = [0, 0.05, 0.12, 0.21, 0.35] as const;
export const STAR_BONUS_ATK = [0, 0.1, 0.22, 0.36, 0.53] as const;
export const STAR_BONUS_HEAL = [0, 0.075, 0.175, 0.295, 0.445] as const;
export const POTENTIAL_PER_LEVEL = 0.002;

type EquipTierEntry = { statTypes: string[]; statValues: number[] };
const EQUIPMENT_STATS_TABLE = equipmentStatsRaw as Record<
  string,
  Record<string, EquipTierEntry>
>;

const STAT_KEYS: StatKey[] = [
  "MaxHP",
  "AttackPower",
  "DefensePower",
  "HealPower",
  "AccuracyPoint",
  "DodgePoint",
  "CriticalPoint",
  "CriticalChanceResistPoint",
  "CriticalDamageRate",
  "CriticalDamageResistRate",
  "StabilityPoint",
  "Range",
  "OppressionPower",
  "OppressionResist",
  "DefensePenetration",
  "AmmoCount",
];

const STAT_KEY_SET = new Set<string>(STAT_KEYS);

export const STAT_META: Record<
  StatKey,
  { label: string; iconCode: string; isPercentBasis?: boolean }
> = {
  MaxHP: { label: "最大HP", iconCode: "MaxHP" },
  AttackPower: { label: "攻撃力", iconCode: "AttackPower" },
  DefensePower: { label: "防御力", iconCode: "DefensePower" },
  HealPower: { label: "治癒力", iconCode: "HealPower" },
  AccuracyPoint: { label: "命中値", iconCode: "AccuracyPoint" },
  DodgePoint: { label: "回避値", iconCode: "DodgePoint" },
  CriticalPoint: { label: "会心値", iconCode: "CriticalPoint" },
  CriticalChanceResistPoint: {
    label: "会心発生抵抗力",
    iconCode: "CriticalChanceResistPoint",
  },
  CriticalDamageRate: {
    label: "会心ダメージ",
    iconCode: "CriticalDamageRate",
    isPercentBasis: true,
  },
  CriticalDamageResistRate: {
    label: "会心ダメージ抵抗率",
    iconCode: "CriticalDamageResistRate",
    isPercentBasis: true,
  },
  StabilityPoint: { label: "安定値", iconCode: "StabilityPoint" },
  Range: { label: "通常攻撃の射程", iconCode: "Range" },
  OppressionPower: { label: "CC強化力", iconCode: "OppressionPower" },
  OppressionResist: { label: "CC抵抗力", iconCode: "OppressionResist" },
  DefensePenetration: { label: "防御貫通値", iconCode: "DefensePenetration" },
  AmmoCount: { label: "装弾数", iconCode: "AmmoCount" },
};

export function calcLevelScale(level: number): number {
  const clamped = Math.max(1, Math.min(100, level));
  return Math.round(((clamped - 1) / 99) * 10000) / 10000;
}

export function calcWeaponScale(
  level: number,
  statLevelUpType?: string
): number {
  if (level <= 0) return 0;
  const clamped = Math.max(1, Math.min(100, level));
  const raw = (clamped - 1) / 99;
  let scaled = raw;
  if (statLevelUpType === "LateBloom") {
    scaled = Math.pow(raw, 1.2);
  } else if (statLevelUpType === "Premature") {
    scaled = Math.pow(raw, 0.8);
  }
  return Math.round(scaled * 10000) / 10000;
}

export function calcBondBonusForStudent(
  statTypes: string[] | undefined,
  statValues: number[][] | undefined,
  bondLv: number
): Record<string, number> {
  const res: Record<string, number> = {};
  if (!Array.isArray(statTypes) || !Array.isArray(statValues) || bondLv <= 1) {
    return res;
  }
  const lv = Math.max(1, Math.min(50, Math.floor(bondLv)));
  for (let l = 2; l <= lv; l++) {
    const idx =
      l <= 5
        ? 0
        : l <= 10
        ? 1
        : l <= 15
        ? 2
        : l <= 20
        ? 3
        : l <= 30
        ? 4
        : l <= 40
        ? 5
        : 6;
    const row = statValues[idx];
    if (!Array.isArray(row)) continue;
    for (let i = 0; i < statTypes.length; i++) {
      const k = statTypes[i];
      res[k] = (res[k] || 0) + (Number(row[i]) || 0);
    }
  }
  return res;
}

export function clampBuildForStudent(
  build: StudentBuildState,
  student: Pick<StudentStatInput, "starGrade" | "hasGear" | "weapon">
): StudentBuildState {
  const minStar = Math.max(1, Math.min(5, student.starGrade || 3));
  const hasWeapon = Boolean(student.weapon);
  const ueStar = hasWeapon ? Math.max(0, Math.min(4, build.ueStar)) : 0;
  const star =
    ueStar >= 1 ? 5 : Math.max(minStar, Math.min(5, build.star || minStar));
  const maxWeaponLv = UE_MAX_WEAPON_LEVEL[ueStar] ?? 0;
  const weaponLevel =
    ueStar >= 1
      ? Math.max(1, Math.min(maxWeaponLv, build.weaponLevel || maxWeaponLv))
      : 0;
  const gearTier: 0 | 1 | 2 = student.hasGear ? build.gearTier : 0;
  return {
    ...build,
    level: Math.max(1, Math.min(90, Math.round(build.level || 90))),
    star,
    ueStar,
    weaponLevel,
    gearTier,
    bondDefault: Math.max(1, Math.min(50, Math.round(build.bondDefault || 1))),
    exLv: Math.max(1, Math.min(5, Math.round(build.exLv || 5))),
    normalLv: Math.max(1, Math.min(10, Math.round(build.normalLv || 10))),
    passiveLv: Math.max(1, Math.min(10, Math.round(build.passiveLv || 10))),
    subLv: Math.max(1, Math.min(10, Math.round(build.subLv || 10))),
  };
}

export function getBuildPreset(
  presetId: BuildPresetId,
  student?: Pick<StudentStatInput, "starGrade" | "hasGear" | "weapon"> | null
): StudentBuildState {
  const minStar = student ? Math.max(1, Math.min(5, student.starGrade || 3)) : 3;
  const hasGear = student ? Boolean(student.hasGear) : true;
  const hasWeapon = student ? Boolean(student.weapon) : true;

  switch (presetId) {
    case "base90":
      return {
        level: 90,
        star: minStar,
        ueStar: 0,
        weaponLevel: 0,
        equipTiers: [0, 0, 0],
        gearTier: 0,
        bondDefault: 1,
        bondOverrides: {},
        potential: { hp: 0, atk: 0, heal: 0 },
        exLv: 1,
        normalLv: 1,
        passiveLv: 1,
        subLv: 1,
        applyPassiveSkill: false,
      };
    case "star5":
      return {
        level: 90,
        star: 5,
        ueStar: 0,
        weaponLevel: 0,
        equipTiers: [10, 10, 10],
        gearTier: hasGear ? 2 : 0,
        bondDefault: 20,
        bondOverrides: {},
        potential: { hp: 0, atk: 0, heal: 0 },
        exLv: 5,
        normalLv: 10,
        passiveLv: 10,
        subLv: 10,
        applyPassiveSkill: true,
      };
    case "ue3":
      return {
        level: 90,
        star: 5,
        ueStar: hasWeapon ? 3 : 0,
        weaponLevel: hasWeapon ? 50 : 0,
        equipTiers: [10, 10, 10],
        gearTier: hasGear ? 2 : 0,
        bondDefault: 20,
        bondOverrides: {},
        potential: { hp: 0, atk: 0, heal: 0 },
        exLv: 5,
        normalLv: 10,
        passiveLv: 10,
        subLv: 10,
        applyPassiveSkill: true,
      };
    case "max":
      return {
        level: 90,
        star: 5,
        ueStar: hasWeapon ? 4 : 0,
        weaponLevel: hasWeapon ? 60 : 0,
        equipTiers: [10, 10, 10],
        gearTier: hasGear ? 2 : 0,
        bondDefault: 50,
        bondOverrides: {},
        potential: { hp: 25, atk: 25, heal: 25 },
        exLv: 5,
        normalLv: 10,
        passiveLv: 10,
        subLv: 10,
        applyPassiveSkill: true,
      };
    case "ue2":
    default:
      return {
        level: 90,
        star: 5,
        ueStar: hasWeapon ? 2 : 0,
        weaponLevel: hasWeapon ? 40 : 0,
        equipTiers: [10, 10, 10],
        gearTier: hasGear ? 2 : 0,
        bondDefault: 20,
        bondOverrides: {},
        potential: { hp: 0, atk: 0, heal: 0 },
        exLv: 5,
        normalLv: 10,
        passiveLv: 10,
        subLv: 10,
        applyPassiveSkill: true,
      };
  }
}

export function formatStatValue(
  key: StatKey,
  finalValue: number,
  ammoCost = 1
): string {
  if (key === "AmmoCount") {
    return `${finalValue} (${ammoCost || 1})`;
  }
  if (key === "CriticalDamageRate" || key === "CriticalDamageResistRate") {
    const pct = finalValue / 100;
    return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(2).replace(/\.?0+$/, "")}%`;
  }
  return Math.round(finalValue).toLocaleString();
}

export function calculateStudentStats(
  student: StudentStatInput,
  allStudentsById: Map<number, StudentStatInput>,
  rawBuild: StudentBuildState
): CalculatedStudentStats {
  const build = clampBuildForStudent(rawBuild, student);
  const lvScale = calcLevelScale(build.level);
  const lerp = (v1: number | undefined, v100: number | undefined) => {
    const a = Number(v1) || 0;
    const b = Number(v100) || 0;
    return Math.round(a + (b - a) * lvScale);
  };

  // Fallback gracefully while index-only catalog row is still upgrading
  const hpLv = student.__isIndexOnly
    ? Number(student.stats.hp100) || 0
    : lerp(student.stats.hp1, student.stats.hp100);
  const atkLv = student.__isIndexOnly
    ? Number(student.stats.attack100) || 0
    : lerp(student.stats.attack1, student.stats.attack100);
  const defLv = student.__isIndexOnly
    ? Number(student.stats.defense100) || 0
    : lerp(student.stats.defense1, student.stats.defense100);
  const healLv = student.__isIndexOnly
    ? Number(student.stats.heal100) || 0
    : lerp(student.stats.heal1, student.stats.heal100);
  const defPenLv = lerp(
    student.stats.defensePenetration1,
    student.stats.defensePenetration100
  );

  const effStar = Math.max(
    1,
    Math.min(5, build.ueStar >= 1 ? 5 : build.star)
  );
  const starIdx = effStar - 1;
  const canPotential = effStar >= 5;
  const potHp = canPotential
    ? Math.max(0, Math.min(25, build.potential.hp)) * POTENTIAL_PER_LEVEL
    : 0;
  const potAtk = canPotential
    ? Math.max(0, Math.min(25, build.potential.atk)) * POTENTIAL_PER_LEVEL
    : 0;
  const potHeal = canPotential
    ? Math.max(0, Math.min(25, build.potential.heal)) * POTENTIAL_PER_LEVEL
    : 0;

  const hpAfterStar = Math.ceil(hpLv * (1 + STAR_BONUS_HP[starIdx] + potHp));
  const atkAfterStar = Math.ceil(
    atkLv * (1 + STAR_BONUS_ATK[starIdx] + potAtk)
  );
  const healAfterStar = Math.ceil(
    healLv * (1 + STAR_BONUS_HEAL[starIdx] + potHeal)
  );

  const baseRaw: Record<StatKey, number> = {
    MaxHP: hpLv,
    AttackPower: atkLv,
    DefensePower: defLv,
    HealPower: healLv,
    AccuracyPoint: Number(student.stats.accuracy) || 0,
    DodgePoint: Number(student.stats.dodge) || 0,
    CriticalPoint: Number(student.stats.critical) || 0,
    CriticalChanceResistPoint: 100,
    CriticalDamageRate: Math.round((Number(student.stats.criticalDamage) || 200) * 100),
    CriticalDamageResistRate: 5000,
    StabilityPoint: Number(student.stats.stability) || 0,
    Range: Number(student.stats.range) || 0,
    OppressionPower: 100,
    OppressionResist: 100,
    DefensePenetration: defPenLv,
    AmmoCount: Number(student.stats.ammoCount) || 0,
  };

  const starAndPotBonus: Partial<Record<StatKey, number>> = {
    MaxHP: hpAfterStar - hpLv,
    AttackPower: atkAfterStar - atkLv,
    HealPower: healAfterStar - healLv,
  };

  // Unique Weapon flat stats
  let wHp = 0;
  let wAtk = 0;
  let wHeal = 0;
  if (build.ueStar >= 1 && build.weaponLevel >= 1 && student.weapon) {
    const wScale = calcWeaponScale(
      build.weaponLevel,
      student.weapon.statLevelUpType
    );
    const wLerp = (v1: number, v100: number) =>
      Math.round((v1 || 0) + ((v100 || 0) - (v1 || 0)) * wScale);
    wHp = wLerp(student.weapon.hp1, student.weapon.hp100);
    wAtk = wLerp(student.weapon.attack1, student.weapon.attack100);
    wHeal = wLerp(student.weapon.heal1, student.weapon.heal100);
  }

  // Bond bonuses (main student + all FavorAlts)
  const bondByStat: Record<string, number> = {};
  const addBondFrom = (st: StudentStatInput) => {
    const bLv = build.bondOverrides[st.id] ?? build.bondDefault;
    const partial = calcBondBonusForStudent(
      st.favorStatType,
      st.favorStatValue,
      bLv
    );
    for (const [k, v] of Object.entries(partial)) {
      bondByStat[k] = (bondByStat[k] || 0) + v;
    }
  };
  addBondFrom(student);
  for (const altId of student.favorAlts || []) {
    const alt = allStudentsById.get(altId);
    if (alt) addBondFrom(alt);
  }

  // Accumulators
  const equipFlat: Record<string, number> = {};
  const gearFlat: Record<string, number> = {};
  const passiveFlat: Record<string, number> = {};
  const equipCoeff: Record<string, number> = {};
  const passiveCoeff: Record<string, number> = {};
  const outerBonus: Record<string, number> = {};

  const applyTaggedModifier = (
    rawStat: string,
    val: number,
    source: "equip" | "gear" | "passive"
  ) => {
    if (rawStat.endsWith("_BaseOuter")) {
      const k = rawStat.slice(0, -"_BaseOuter".length);
      if (STAT_KEY_SET.has(k)) {
        outerBonus[k] = (outerBonus[k] || 0) + val;
      }
      return;
    }
    if (rawStat.endsWith("_Coefficient")) {
      const k = rawStat.slice(0, -"_Coefficient".length);
      if (STAT_KEY_SET.has(k)) {
        const target = source === "passive" ? passiveCoeff : equipCoeff;
        target[k] = (target[k] || 0) + val / 10000;
      }
      return;
    }
    const k = rawStat.endsWith("_Base")
      ? rawStat.slice(0, -"_Base".length)
      : rawStat;
    if (STAT_KEY_SET.has(k)) {
      const target =
        source === "equip"
          ? equipFlat
          : source === "gear"
          ? gearFlat
          : passiveFlat;
      target[k] = (target[k] || 0) + val;
    }
  };

  // Normal Equipment (3 slots)
  const eqCodes = student.equipmentCodes || [];
  for (let i = 0; i < 3; i++) {
    const code = eqCodes[i];
    const tier = build.equipTiers[i] || 0;
    if (!code || tier <= 0) continue;
    const tierData = EQUIPMENT_STATS_TABLE[code]?.[String(tier)];
    if (!tierData) continue;
    for (let j = 0; j < tierData.statTypes.length; j++) {
      applyTaggedModifier(
        tierData.statTypes[j],
        Number(tierData.statValues[j]) || 0,
        "equip"
      );
    }
  }

  // Beloved Gear
  if (student.hasGear && student.gear && build.gearTier >= 1) {
    const gTypes = student.gear.rawStatTypes || [];
    const gVals = student.gear.rawStatValues || [];
    for (let j = 0; j < gTypes.length; j++) {
      applyTaggedModifier(gTypes[j], Number(gVals[j]) || 0, "gear");
    }
  }

  // Passive & WeaponPassive Skills
  if (build.applyPassiveSkill) {
    const applyBuffList = (buffs?: SkillBuffEffect[]) => {
      if (!Array.isArray(buffs)) return;
      for (const b of buffs) {
        if (!Array.isArray(b.values) || b.values.length === 0) continue;
        const idx = Math.min(Math.max(build.passiveLv - 1, 0), b.values.length - 1);
        applyTaggedModifier(b.stat, Number(b.values[idx]) || 0, "passive");
      }
    };
    applyBuffList(student.skills?.passive?.buffs);
    if (build.ueStar >= 2) {
      applyBuffList(student.skills?.weaponPassive?.buffs);
    }
  }

  const weaponBonusMap: Partial<Record<StatKey, number>> = {
    MaxHP: wHp,
    AttackPower: wAtk,
    HealPower: wHeal,
  };

  const statsOut = {} as Record<StatKey, StatDetail>;
  for (const key of STAT_KEYS) {
    const base = baseRaw[key] || 0;
    const sp = starAndPotBonus[key] || 0;
    const wb = weaponBonusMap[key] || 0;
    const bb = bondByStat[key] || 0;
    const ef = equipFlat[key] || 0;
    const gf = gearFlat[key] || 0;
    const pf = passiveFlat[key] || 0;
    const ec = equipCoeff[key] || 0;
    const pc = passiveCoeff[key] || 0;
    const ob = outerBonus[key] || 0;

    const finalValue =
      Math.round((base + sp + wb + bb + ef + gf + pf) * (1 + ec + pc)) + ob;
    const isBoosted =
      sp !== 0 ||
      wb !== 0 ||
      bb !== 0 ||
      ef !== 0 ||
      gf !== 0 ||
      pf !== 0 ||
      ec !== 0 ||
      pc !== 0 ||
      ob !== 0;

    statsOut[key] = {
      key,
      finalValue,
      baseValue: base,
      starAndPotentialBonus: sp,
      weaponBonus: wb,
      bondBonus: bb,
      equipFlat: ef,
      gearFlat: gf,
      passiveFlat: pf,
      equipCoeff: ec,
      passiveCoeff: pc,
      outerBonus: ob,
      isBoosted,
    };
  }

  return {
    stats: statsOut,
    weaponBonus: { hp: wHp, atk: wAtk, heal: wHeal },
    bondTotal: {
      hp: bondByStat.MaxHP || 0,
      atk: bondByStat.AttackPower || 0,
      def: bondByStat.DefensePower || 0,
      heal: bondByStat.HealPower || 0,
    },
    ammoCost: Number(student.stats.ammoCost) || 1,
    regenCost: Number(student.stats.regenCost) || 0,
    activeTerrainBonus:
      build.ueStar >= 3 && Boolean(student.weapon?.adaptationValue),
  };
}

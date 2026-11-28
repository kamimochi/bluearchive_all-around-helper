"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import type {
  BossCatalogData,
  BossEntry,
} from "@/components/lab/BossEncyclopediaView";
import { fetchCachedJson } from "@/lib/clientDataCache";
import {
  ARMOR_TYPES,
  TERRAIN_LABELS,
  calcSpSupportBonus,
  calculateBlueArchiveDamage,
  extractSkillBuffsAtLevel,
  extractSkillPercentages,
  resolveStudentTerrainGrade,
  type ActiveBuffEntry,
  type ArmorType,
  type BuffEffectKind,
  type BuffEffectsMap,
  type SkillSlotType,
} from "@/lib/damageCalc";
import {
  calculateStudentStats,
  getBuildPreset,
  type CalculatedStudentStats,
  type StudentBuildState,
} from "@/lib/studentStatCalc";
import { AttackerBuildPanel } from "./damage/AttackerBuildPanel";
import { BossSelectorPanel } from "./damage/BossSelectorPanel";
import {
  CombatModifiersPanel,
  type SelfSkillToggles,
} from "./damage/CombatModifiersPanel";
import { DamageResultPanel } from "./damage/DamageResultPanel";
import type {
  BossTargetState,
  CatalogStudent,
  PinnedComparison,
  SpSupportConfig,
} from "./damage/types";

let cachedStudentsCatalog: CatalogStudent[] | null = null;
let cachedBossCatalog: BossEntry[] | null = null;

function createFallbackBuild(): StudentBuildState {
  return {
    level: 90,
    star: 5,
    ueStar: 2,
    weaponLevel: 40,
    equipTiers: [10, 10, 10],
    gearTier: 2,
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

function detectGuaranteedCrit(
  student: CatalogStudent | null,
  slot: SkillSlotType
): boolean {
  if (!student || slot !== "ex") return false;
  const desc = student.skills?.ex?.desc || "";
  return /確定.*会心|会心.*確定/.test(desc);
}

export function DamageCalculator({
  initialStudentId,
}: {
  initialStudentId?: number;
}) {
  const [students, setStudents] = useState<CatalogStudent[]>(
    () => cachedStudentsCatalog || []
  );
  const [bosses, setBosses] = useState<BossEntry[]>(
    () => cachedBossCatalog || []
  );
  const [loading, setLoading] = useState(
    () => !cachedStudentsCatalog || !cachedBossCatalog
  );

  const [selectedStudentId, setSelectedStudentId] = useState<number>(
    initialStudentId || 0
  );
  const [build, setBuild] = useState<StudentBuildState>(createFallbackBuild);

  const [spConfig, setSpConfig] = useState<SpSupportConfig>({
    mode: "auto",
    slots: [
      { studentId: null, preset: "ue2", build: null },
      { studentId: null, preset: "ue2", build: null },
    ],
    manualAtk: 0,
  });

  const [skillSlot, setSkillSlot] = useState<SkillSlotType>("ex");
  const [skillParamIndex, setSkillParamIndex] = useState<number>(0);
  const [manualSkillPowerPct, setManualSkillPowerPct] = useState<number>(1000);
  const [extraSkillMult, setExtraSkillMult] = useState<number>(1);
  const [castCount, setCastCount] = useState<number>(1);
  const [guaranteedCrit, setGuaranteedCrit] = useState<boolean>(false);

  const [selfToggles, setSelfToggles] = useState<SelfSkillToggles>({
    normalBuffEnabled: true,
    subBuffEnabled: true,
    exBuffEnabled: true,
  });

  const [activeBuffs, setActiveBuffs] = useState<ActiveBuffEntry[]>([]);
  const [manualBuff, setManualBuff] = useState<BuffEffectsMap>({});

  const [linkedBossName, setLinkedBossName] = useState<string | null>(null);
  const [bossState, setBossState] = useState<BossTargetState>({
    mode: "boss",
    bossId: "raid-1",
    difficultyIndex: 5,
    floorNumber: 99,
    enemyIndex: 0,
    armorOverride: null,
    terrain: "Outdoor",
    customName: "カスタム敵",
    customLevel: 90,
    customDef: 1000,
    customCritRes: 100,
    customCritDmgResPct: 50,
    customDodge: 100,
    customHp: 10000000,
    customArmor: "重装甲",
  });

  const [pinned, setPinned] = useState<PinnedComparison | null>(null);

  // Read URL deep-link params from Boss Encyclopedia
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const bName = sp.get("bossName");
    const bDef = sp.get("def");
    const bArmor = sp.get("armor");
    const bHp = sp.get("hp");
    const bLv = sp.get("lv");
    const bCritRes = sp.get("critRes");
    const bCritDmgRes = sp.get("critDmgRes");
    if (bName || bDef || bHp) {
      setLinkedBossName(bName || "図鑑からの指定敵");
      setBossState((prev) => ({
        ...prev,
        mode: "custom",
        customName: bName || prev.customName,
        customDef:
          bDef && Number.isFinite(Number(bDef)) ? Number(bDef) : prev.customDef,
        customArmor:
          bArmor && ARMOR_TYPES.includes(bArmor as ArmorType)
            ? (bArmor as ArmorType)
            : prev.customArmor,
        customHp:
          bHp && Number.isFinite(Number(bHp)) ? Number(bHp) : prev.customHp,
        customLevel:
          bLv && Number.isFinite(Number(bLv)) ? Number(bLv) : prev.customLevel,
        customCritRes:
          bCritRes && Number.isFinite(Number(bCritRes))
            ? Number(bCritRes)
            : prev.customCritRes,
        customCritDmgResPct:
          bCritDmgRes && Number.isFinite(Number(bCritDmgRes))
            ? Number(bCritDmgRes)
            : prev.customCritDmgResPct,
      }));
    }
  }, []);

  // Load catalogs in parallel
  useEffect(() => {
    let active = true;
    const p1 = cachedStudentsCatalog
      ? Promise.resolve(cachedStudentsCatalog)
      : fetchCachedJson<CatalogStudent[]>("/data/studentsCatalog.json");
    const p2 = cachedBossCatalog
      ? Promise.resolve(cachedBossCatalog)
      : fetchCachedJson<BossCatalogData>("/data/bossCatalog.json").then(
          (d) => d?.bosses || []
        );

    Promise.all([p1, p2])
      .then(([stList, bossList]) => {
        if (!active) return;
        if (Array.isArray(stList) && stList.length > 0) {
          cachedStudentsCatalog = stList;
          setStudents(stList);
        }
        if (Array.isArray(bossList) && bossList.length > 0) {
          cachedBossCatalog = bossList;
          setBosses(bossList);
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const studentsById = useMemo(() => {
    const map = new Map<number, CatalogStudent>();
    for (const s of students) map.set(s.id, s);
    return map;
  }, [students]);

  const applyStudentSelection = (st: CatalogStudent) => {
    setSelectedStudentId(st.id);
    setBuild(getBuildPreset("ue2", st));
    setSkillSlot("ex");
    setSkillParamIndex(0);
    setExtraSkillMult(1);
    setGuaranteedCrit(detectGuaranteedCrit(st, "ex"));
  };

  // Initialize default student after catalog load
  useEffect(() => {
    if (students.length === 0) return;
    if (selectedStudentId === 0 || !studentsById.has(selectedStudentId)) {
      const target =
        (initialStudentId && studentsById.get(initialStudentId)) ||
        studentsById.get(10059) ||
        students[0];
      if (target) applyStudentSelection(target);
    } else if (initialStudentId && selectedStudentId === initialStudentId) {
      const target = studentsById.get(initialStudentId);
      if (target) applyStudentSelection(target);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students, initialStudentId]);

  const selectedStudent = useMemo(
    () =>
      (selectedStudentId ? studentsById.get(selectedStudentId) : null) ||
      students[0] ||
      null,
    [students, studentsById, selectedStudentId]
  );

  // Calculate Attacker Pre-battle Stats via studentStatCalc
  const calculatedStats = useMemo(() => {
    if (!selectedStudent) return null;
    return calculateStudentStats(selectedStudent, studentsById, build);
  }, [selectedStudent, studentsById, build]);

  // Calculate SP Slots & Support Bonus
  const spSlotCalculated = useMemo<
    [CalculatedStudentStats | null, CalculatedStudentStats | null]
  >(() => {
    const calcSlot = (slotIdx: 0 | 1) => {
      const slot = spConfig.slots[slotIdx];
      if (!slot.studentId) return null;
      const st = studentsById.get(slot.studentId);
      if (!st) return null;
      const spBuild =
        slot.build ||
        getBuildPreset(slot.preset === "custom" ? "ue2" : slot.preset, st);
      return calculateStudentStats(st, studentsById, spBuild);
    };
    return [calcSlot(0), calcSlot(1)];
  }, [spConfig.slots, studentsById]);

  const spSupportBonus = useMemo(() => {
    if (spConfig.mode === "manual") {
      return { hp: 0, atk: Math.max(0, spConfig.manualAtk), def: 0, heal: 0 };
    }
    return calcSpSupportBonus(spSlotCalculated[0], spSlotCalculated[1]);
  }, [spConfig.mode, spConfig.manualAtk, spSlotCalculated]);

  // Resolve Terrain Grade (including UE3 adaptation boost)
  const terrainInfo = useMemo(() => {
    if (!selectedStudent) {
      return { index: 2, grade: "B" as const, boosted: false };
    }
    const baseAdapt =
      bossState.terrain === "Street"
        ? selectedStudent.streetAdaptation
        : bossState.terrain === "Outdoor"
        ? selectedStudent.outdoorAdaptation
        : selectedStudent.indoorAdaptation;
    return resolveStudentTerrainGrade(
      baseAdapt,
      bossState.terrain,
      selectedStudent.weapon,
      build.ueStar
    );
  }, [selectedStudent, bossState.terrain, build.ueStar]);

  // Resolve Attack Skill Power %
  const skillPowerPct = useMemo(() => {
    if (skillSlot === "manual") return manualSkillPowerPct;
    if (skillSlot === "basic") return 100;
    if (!selectedStudent) return 0;
    const skillObj =
      skillSlot === "ex"
        ? selectedStudent.skills.ex
        : build.gearTier >= 2 && selectedStudent.skills.gearNormal
        ? selectedStudent.skills.gearNormal
        : selectedStudent.skills.normal;
    const lv = skillSlot === "ex" ? build.exLv : build.normalLv;
    const pcts = extractSkillPercentages(skillObj, lv);
    if (pcts.length === 0) return 100;
    const safeIdx = Math.min(skillParamIndex, pcts.length - 1);
    return pcts[safeIdx] ?? 100;
  }, [
    skillSlot,
    manualSkillPowerPct,
    selectedStudent,
    build.gearTier,
    build.exLv,
    build.normalLv,
    skillParamIndex,
  ]);

  // Aggregate Self Skill Buffs (Normal / Sub / EX; Passive is already in calculatedStats)
  const selfSkillEffects = useMemo<BuffEffectsMap>(() => {
    const agg: BuffEffectsMap = {};
    if (!selectedStudent) return agg;
    const merge = (src: BuffEffectsMap) => {
      for (const [k, v] of Object.entries(src)) {
        const key = k as BuffEffectKind;
        if (typeof v === "number" && v !== 0) {
          agg[key] = (agg[key] || 0) + v;
        }
      }
    };
    if (selfToggles.subBuffEnabled && selectedStudent.skills.sub) {
      merge(
        extractSkillBuffsAtLevel(selectedStudent.skills.sub, build.subLv).effects
      );
    }
    const nsSkill =
      build.gearTier >= 2 && selectedStudent.skills.gearNormal
        ? selectedStudent.skills.gearNormal
        : selectedStudent.skills.normal;
    if (selfToggles.normalBuffEnabled && nsSkill) {
      merge(extractSkillBuffsAtLevel(nsSkill, build.normalLv).effects);
    }
    if (selfToggles.exBuffEnabled && selectedStudent.skills.ex) {
      merge(
        extractSkillBuffsAtLevel(selectedStudent.skills.ex, build.exLv).effects
      );
    }
    return agg;
  }, [
    selectedStudent,
    selfToggles,
    build.subLv,
    build.normalLv,
    build.exLv,
    build.gearTier,
  ]);

  // Aggregate External Buffs + Manual Buffs + Self Skill Buffs
  const combinedBuffs = useMemo(() => {
    const agg: Required<BuffEffectsMap> = {
      atkPct: 0,
      atkFlat: 0,
      critPct: 0,
      critFlat: 0,
      critDmgPct: 0,
      exDmgPct: 0,
      dmgPct: 0,
      effAddPct: 0,
      defDebuffPct: 0,
      defDebuffFlat: 0,
      enemyVulnPct: 0,
      stabilityFlat: 0,
      defPenFlat: 0,
      ignoreDefPct: 0,
      critResDebuff: 0,
    };
    let buffGuaranteedCrit = false;

    const addMap = (m: BuffEffectsMap) => {
      for (const [k, v] of Object.entries(m)) {
        const key = k as BuffEffectKind;
        if (typeof v === "number" && Number.isFinite(v)) {
          agg[key] += v;
        }
      }
    };

    addMap(selfSkillEffects);
    addMap(manualBuff);

    for (const b of activeBuffs) {
      if (!b.enabled) continue;
      if (
        b.attackTypeOnly &&
        selectedStudent &&
        b.attackTypeOnly !== selectedStudent.bulletType
      ) {
        continue;
      }
      addMap(b.effects);
      if (b.guaranteedCrit) buffGuaranteedCrit = true;
    }

    return { agg, buffGuaranteedCrit };
  }, [selfSkillEffects, manualBuff, activeBuffs, selectedStudent]);

  // Resolve Boss / Enemy Target Stats
  const resolvedEnemy = useMemo(() => {
    if (bossState.mode === "custom") {
      return {
        name: bossState.customName || "カスタム敵",
        diffLabel: "",
        level: bossState.customLevel,
        hp: bossState.customHp,
        def: bossState.customDef,
        critRes: bossState.customCritRes,
        critDmgResPct: bossState.customCritDmgResPct,
        dodge: bossState.customDodge,
        armorType: bossState.customArmor,
      };
    }

    const boss =
      bosses.find((b) => b.id === bossState.bossId) || bosses[0] || null;
    if (!boss) {
      return {
        name: "カスタム敵",
        diffLabel: "",
        level: bossState.customLevel,
        hp: bossState.customHp,
        def: bossState.customDef,
        critRes: bossState.customCritRes,
        critDmgResPct: bossState.customCritDmgResPct,
        dodge: bossState.customDodge,
        armorType: bossState.customArmor,
      };
    }

    if (boss.kind === "raid") {
      const diff =
        boss.difficulties?.find((d) => d.index === bossState.difficultyIndex) ||
        boss.difficulties?.[boss.difficulties.length - 1] ||
        null;
      const enemy =
        diff?.enemies?.[bossState.enemyIndex] || diff?.primaryEnemy || null;
      return {
        name: boss.name,
        diffLabel: diff?.label || "",
        level: enemy?.level ?? diff?.level ?? 90,
        hp: enemy?.hp ?? 0,
        def: enemy?.def ?? 100,
        critRes: enemy?.critRes ?? 100,
        critDmgResPct: enemy?.critDmgResPct ?? 50,
        dodge: enemy?.dodge ?? 100,
        armorType:
          bossState.armorOverride ||
          ((enemy?.armorType || diff?.armorType || boss.armorType) as ArmorType),
      };
    }

    const floor =
      boss.floors?.find((f) => f.floor === bossState.floorNumber) ||
      boss.floors?.[boss.floors.length - 1] ||
      null;
    const enemy =
      floor?.enemies?.[bossState.enemyIndex] || floor?.primaryEnemy || null;
    return {
      name: boss.name,
      diffLabel: floor ? `${floor.floor}段階` : "",
      level: enemy?.level ?? floor?.level ?? 90,
      hp: enemy?.hp ?? 0,
      def: enemy?.def ?? 100,
      critRes: enemy?.critRes ?? 100,
      critDmgResPct: enemy?.critDmgResPct ?? 50,
      dodge: enemy?.dodge ?? 100,
      armorType:
        bossState.armorOverride ||
        ((enemy?.armorType || floor?.armorType || boss.armorType) as ArmorType),
    };
  }, [bossState, bosses]);

  const effectiveGuaranteedCrit =
    guaranteedCrit || combinedBuffs.buffGuaranteedCrit;

  const breakdown = useMemo(() => {
    const preAtk = calculatedStats?.stats.AttackPower.finalValue ?? 4000;
    const preCrit = calculatedStats?.stats.CriticalPoint.finalValue ?? 300;
    const preCritDmgPct =
      (calculatedStats?.stats.CriticalDamageRate.finalValue ?? 20000) / 100;
    const preStab = calculatedStats?.stats.StabilityPoint.finalValue ?? 1400;
    const preAcc = calculatedStats?.stats.AccuracyPoint.finalValue ?? 100;
    const preDefPen =
      calculatedStats?.stats.DefensePenetration.finalValue ?? 0;

    return calculateBlueArchiveDamage({
      attackerLevel: build.level,
      preBattleAtk: preAtk,
      spSupportAtk: spSupportBonus.atk,
      atkBuffPct: combinedBuffs.agg.atkPct,
      atkBuffFlat: combinedBuffs.agg.atkFlat,
      preBattleCrit: preCrit,
      critBuffPct: combinedBuffs.agg.critPct,
      critBuffFlat: combinedBuffs.agg.critFlat,
      preBattleCritDmgPct: preCritDmgPct,
      critDmgBuffPct: combinedBuffs.agg.critDmgPct,
      preBattleStability: preStab,
      stabilityBuffFlat: combinedBuffs.agg.stabilityFlat,
      preBattleAccuracy: preAcc,
      preBattleDefPen: preDefPen,
      defPenBuffFlat: combinedBuffs.agg.defPenFlat,
      ignoreDefPct: combinedBuffs.agg.ignoreDefPct,
      attackType: selectedStudent?.bulletType ?? "爆発",
      terrainGrade: terrainInfo.grade,
      skillSlot,
      skillPowerPct,
      extraSkillMult,
      castCount,
      guaranteedCrit: effectiveGuaranteedCrit,
      exDmgBuffPct: combinedBuffs.agg.exDmgPct,
      otherDmgBuffPct: combinedBuffs.agg.dmgPct,
      effAddPct: combinedBuffs.agg.effAddPct,
      enemyLevel: resolvedEnemy.level,
      enemyArmor: resolvedEnemy.armorType,
      enemyDef: resolvedEnemy.def,
      enemyCritRes: resolvedEnemy.critRes,
      critResDebuff: combinedBuffs.agg.critResDebuff,
      enemyCritDmgResPct: resolvedEnemy.critDmgResPct,
      enemyDodge: resolvedEnemy.dodge,
      defDebuffPct: combinedBuffs.agg.defDebuffPct,
      defDebuffFlat: combinedBuffs.agg.defDebuffFlat,
      enemyDmgTakenBuffPct: combinedBuffs.agg.enemyVulnPct,
      bossHp: resolvedEnemy.hp,
    });
  }, [
    calculatedStats,
    build.level,
    spSupportBonus.atk,
    combinedBuffs,
    selectedStudent,
    terrainInfo.grade,
    skillSlot,
    skillPowerPct,
    extraSkillMult,
    castCount,
    effectiveGuaranteedCrit,
    resolvedEnemy,
  ]);

  const bossLabel = `${resolvedEnemy.name}${
    resolvedEnemy.diffLabel ? ` (${resolvedEnemy.diffLabel})` : ""
  } · ${TERRAIN_LABELS[bossState.terrain]}`;

  if (loading && students.length === 0) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500 gap-2 text-sm font-bold">
        <Loader2 className="w-5 h-5 animate-spin text-[#00aeef]" />
        <span>データを読み込み中...</span>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-3.5 items-start">
      {/* Left Column: Student Search, Header & StudentStatSimulator */}
      <div className="xl:col-span-4 space-y-3">
        <AttackerBuildPanel
          students={students}
          studentsById={studentsById}
          selectedStudent={selectedStudent}
          onSelectStudent={applyStudentSelection}
          build={build}
          onChangeBuild={setBuild}
          calculated={calculatedStats}
          terrain={bossState.terrain}
          onChangeTerrain={(t) => setBossState((p) => ({ ...p, terrain: t }))}
          terrainInfo={terrainInfo}
        />
      </div>

      {/* Center Column: Skills, SP Support & Buffs/Debuffs */}
      <div className="xl:col-span-4 space-y-3">
        <CombatModifiersPanel
          students={students}
          studentsById={studentsById}
          selectedStudent={selectedStudent}
          build={build}
          onChangeBuild={setBuild}
          spConfig={spConfig}
          onChangeSpConfig={setSpConfig}
          spSlotCalculated={spSlotCalculated}
          spSupportBonus={spSupportBonus}
          skillSlot={skillSlot}
          onChangeSkillSlot={(slot) => {
            setSkillSlot(slot);
            setSkillParamIndex(0);
            setGuaranteedCrit(detectGuaranteedCrit(selectedStudent, slot));
          }}
          skillParamIndex={skillParamIndex}
          onChangeSkillParamIndex={setSkillParamIndex}
          manualSkillPowerPct={manualSkillPowerPct}
          onChangeManualSkillPowerPct={setManualSkillPowerPct}
          extraSkillMult={extraSkillMult}
          onChangeExtraSkillMult={setExtraSkillMult}
          castCount={castCount}
          onChangeCastCount={setCastCount}
          guaranteedCrit={effectiveGuaranteedCrit}
          onChangeGuaranteedCrit={setGuaranteedCrit}
          selfToggles={selfToggles}
          onChangeSelfToggles={setSelfToggles}
          activeBuffs={activeBuffs}
          onChangeActiveBuffs={setActiveBuffs}
          manualBuff={manualBuff}
          onChangeManualBuff={setManualBuff}
        />
      </div>

      {/* Right Column: Boss Selector + Damage Results */}
      <div className="md:col-span-2 xl:col-span-4 xl:sticky xl:top-16 space-y-3">
        <BossSelectorPanel
          bosses={bosses}
          state={bossState}
          onChange={setBossState}
          linkedBossName={linkedBossName}
          resolvedEnemy={resolvedEnemy}
        />

        <DamageResultPanel
          breakdown={breakdown}
          castCount={castCount}
          bossHp={resolvedEnemy.hp}
          bossLabel={bossLabel}
          guaranteedCrit={effectiveGuaranteedCrit}
          pinned={pinned}
          onPinCurrent={() =>
            setPinned({
              label: `${selectedStudent?.name || "生徒"} Lv.${build.level}`,
              expectedAvg: breakdown.totalExpected.avg,
              critAvg: breakdown.totalCrit.avg,
              critMin: breakdown.totalCrit.min,
              critMax: breakdown.totalCrit.max,
              bossHpPctExpected: breakdown.bossHpPctExpected,
            })
          }
          onClearPin={() => setPinned(null)}
        />
      </div>
    </div>
  );
}

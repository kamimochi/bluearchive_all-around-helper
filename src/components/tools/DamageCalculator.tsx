"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toR2AssetUrl } from "@/lib/r2Assets";
import { includesHiragana } from "@/lib/searchQueryParser";
import { fetchCachedJson } from "@/lib/clientDataCache";
import {
  ARMOR_TYPES,
  ATTACK_TYPES,
  BOSS_PRESETS,
  calculateBlueArchiveDamage,
  TERRAIN_GRADES,
  type ArmorType,
  type AttackType,
  type TerrainGrade,
} from "@/lib/damageCalc";
import {
  Calculator,
  ChevronRight,
  Crosshair,
  Flame,
  RotateCcw,
  Search,
  Sparkles,
  Swords,
  Users,
} from "lucide-react";

interface SlimCatalogStudent {
  id: number;
  name: string;
  fullRuby?: string;
  bulletType: string;
  position: string;
  streetGrade: string;
  outdoorGrade: string;
  indoorGrade: string;
  stats: {
    attack1: number;
    attack100: number;
    critical: number;
    criticalDamage: number;
    stability: number;
  };
  weapon?: {
    attack100?: number;
    adaptationType?: string;
    adaptationValue?: number;
  } | null;
  skills: {
    ex?: { name: string; parameters?: string[][]; desc?: string } | null;
    normal?: { name: string; parameters?: string[][]; desc?: string } | null;
    gearNormal?: { name: string; parameters?: string[][]; desc?: string } | null;
    passive?: { name: string; parameters?: string[][]; desc?: string } | null;
    weaponPassive?: { name: string; parameters?: string[][]; desc?: string } | null;
  };
}

let cachedCatalog: SlimCatalogStudent[] | null = null;

const GRADE_ARRAY: TerrainGrade[] = ["D", "C", "B", "A", "S", "SS"];
const GRADE_IDX: Record<string, number> = { D: 0, C: 1, B: 2, A: 3, S: 4, SS: 5 };

function extractMaxPctFromParam(arr: string[] | undefined): number | null {
  if (!arr || !arr.length) return null;
  const last = String(arr[arr.length - 1] || "");
  const m = last.match(/([\d.]+)\s*%/);
  return m ? Number(m[1]) : null;
}

const RAID_BUFF_PRESETS = [
  { id: "himari", label: "ヒマリ EX (攻撃+105%)", atkPct: 105 },
  { id: "ako", label: "アコ EX (会心値+39.5%/会心ダメ+73.3%)", critPct: 39.5, critDmg: 73.3 },
  { id: "kisaki", label: "キサキ EX (EX与ダメ+80.7%)", exDmgPct: 80.7 },
  { id: "shoshino", label: "水着ホシノ EX (攻撃+38.5%/爆発特効+99%)", atkPct: 38.5, effAddPct: 99 },
  { id: "nykayoko", label: "正月カヨコ EX (神秘特効+92.8%)", effAddPct: 92.8 },
  { id: "chare", label: "キャンプハレ EX (攻撃+80.1%)", atkPct: 80.1 },
  { id: "daru", label: "ドレスアル EX (会心ダメ+91.1%)", critDmg: 91.1 },
  { id: "akane", label: "アカネ EX (防御DOWN 37.7%)", defDebuff: 37.7 },
  { id: "skanna", label: "水着カンナ EX (防御DOWN 47.8%)", defDebuff: 47.8 },
];

export function DamageCalculator({ initialStudentId }: { initialStudentId?: number }) {
  const [students, setStudents] = useState<SlimCatalogStudent[]>(() => cachedCatalog || []);
  const [studentQuery, setStudentQuery] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState<number>(initialStudentId || 0);

  // Attacker fields
  const [attackerLevel, setAttackerLevel] = useState(90);
  const [baseAtk, setBaseAtk] = useState(4200);
  const [weaponAtk, setWeaponAtk] = useState(1400);
  const [equipFlatAtk, setEquipFlatAtk] = useState(0);
  const [specialSupportAtk, setSpecialSupportAtk] = useState(750);
  const [bondFlatAtk, setBondFlatAtk] = useState(250);
  const [equipAtkPct, setEquipAtkPct] = useState(50);
  const [psAtkPct, setPsAtkPct] = useState(26.6);
  const [atkBuffPct, setAtkBuffPct] = useState(0);
  const [atkBuffFlat, setAtkBuffFlat] = useState(0);

  const [baseCrit, setBaseCrit] = useState(250);
  const [equipCritFlat, setEquipCritFlat] = useState(450);
  const [critBuffPct, setCritBuffPct] = useState(0);
  const [critBuffFlat, setCritBuffFlat] = useState(0);
  const [baseCritDmgPct, setBaseCritDmgPct] = useState(200);
  const [critDmgBuffPct, setCritDmgBuffPct] = useState(26.6);
  const [stability, setStability] = useState(1400);

  const [attackType, setAttackType] = useState<AttackType>("爆発");
  const [terrainType, setTerrainType] = useState<"Street" | "Outdoor" | "Indoor">("Street");
  const [terrainGrade, setTerrainGrade] = useState<TerrainGrade>("SS");
  const [skillPowerPct, setSkillPowerPct] = useState(1200);
  const [guaranteedCrit, setGuaranteedCrit] = useState(false);
  const [exDmgBuffPct, setExDmgBuffPct] = useState(0);
  const [otherDmgBuffPct, setOtherDmgBuffPct] = useState(0);
  const [effAddPct, setEffAddPct] = useState(0);
  const [defPenetration, setDefPenetration] = useState(0);
  const [ignoreDefPct, setIgnoreDefPct] = useState(0);
  const [castCount, setCastCount] = useState(1);

  // Enemy fields
  const [bossPresetId, setBossPresetId] = useState("custom");
  const [enemyLevel, setEnemyLevel] = useState(90);
  const [enemyArmor, setEnemyArmor] = useState<ArmorType>("軽装備");
  const [enemyDef, setEnemyDef] = useState(1000);
  const [enemyCritRes, setEnemyCritRes] = useState(100);
  const [enemyCritDmgResPct, setEnemyCritDmgResPct] = useState(50);
  const [defDebuffPct, setDefDebuffPct] = useState(0);
  const [enemyDmgTakenBuffPct, setEnemyDmgTakenBuffPct] = useState(0);
  const [bossHp, setBossHp] = useState(10000000);

  // Quick Raid Buffer Toggles
  const [activePresets, setActivePresets] = useState<string[]>([]);
  const [linkedBossName, setLinkedBossName] = useState<string | null>(null);

  // Accept boss deep-link params from Boss Encyclopedia (/tools?tab=damage&bossName=...&def=...&armor=...&hp=...&lv=...&critRes=...)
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
      setBossPresetId("custom");
      if (bName) setLinkedBossName(bName);
      if (bDef && Number.isFinite(Number(bDef))) setEnemyDef(Number(bDef));
      if (bArmor && ARMOR_TYPES.includes(bArmor as ArmorType)) {
        setEnemyArmor(bArmor as ArmorType);
      }
      if (bHp && Number.isFinite(Number(bHp))) setBossHp(Number(bHp));
      if (bLv && Number.isFinite(Number(bLv))) setEnemyLevel(Number(bLv));
      if (bCritRes && Number.isFinite(Number(bCritRes))) setEnemyCritRes(Number(bCritRes));
      if (bCritDmgRes && Number.isFinite(Number(bCritDmgRes))) setEnemyCritDmgResPct(Number(bCritDmgRes));
    }
  }, []);

  useEffect(() => {
    if (cachedCatalog) return;
    fetchCachedJson<SlimCatalogStudent[]>("/data/studentsCatalog.json")
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          cachedCatalog = data;
          setStudents(data);
        }
      })
      .catch(() => {});
  }, []);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || null,
    [students, selectedStudentId]
  );

  // Auto-populate when student is chosen (or URL param arrives after fetch)
  useEffect(() => {
    if (initialStudentId && students.some((s) => s.id === initialStudentId)) {
      setSelectedStudentId(initialStudentId);
    }
  }, [initialStudentId, students]);

  const applyStudentStats = (st: SlimCatalogStudent, tMode: "Street" | "Outdoor" | "Indoor" = terrainType) => {
    setSelectedStudentId(st.id);
    setAttackerLevel(90);
    setBaseAtk(st.stats.attack100 || 3000);
    setWeaponAtk(st.weapon?.attack100 || 0);
    setBaseCrit(st.stats.critical || 200);
    setBaseCritDmgPct(st.stats.criticalDamage || 200);
    setStability(st.stats.stability || 1000);
    if (ATTACK_TYPES.includes(st.bulletType as AttackType)) {
      setAttackType(st.bulletType as AttackType);
      if (st.bulletType === "爆発") setEnemyArmor("軽装備");
      else if (st.bulletType === "貫通") setEnemyArmor("重装甲");
      else if (st.bulletType === "神秘") setEnemyArmor("特殊装甲");
      else if (st.bulletType === "振動") setEnemyArmor("弾力装甲");
    }

    const baseStr =
      tMode === "Street"
        ? st.streetGrade
        : tMode === "Outdoor"
        ? st.outdoorGrade
        : st.indoorGrade;
    let idx = GRADE_IDX[baseStr] ?? 2;
    if (st.weapon?.adaptationType === tMode) {
      idx = Math.min(5, idx + (st.weapon.adaptationValue || 0));
    }
    setTerrainGrade(GRADE_ARRAY[idx] || "B");

    const exMult = extractMaxPctFromParam(st.skills.ex?.parameters?.[0]);
    if (exMult && exMult > 30) {
      setSkillPowerPct(exMult);
    }

    const psDesc = st.skills.weaponPassive?.desc || st.skills.passive?.desc || "";
    setPsAtkPct(
      /【攻撃力】/.test(psDesc)
        ? extractMaxPctFromParam(st.skills.weaponPassive?.parameters?.[0] || st.skills.passive?.parameters?.[0]) || 26.6
        : 0
    );
    const exDesc = st.skills.ex?.desc || "";
    setGuaranteedCrit(/確定会心|必ず会心/.test(exDesc));
  };

  // Recompute terrain grade when terrainType switches for selectedStudent
  const handleChangeTerrainType = (nextT: "Street" | "Outdoor" | "Indoor") => {
    setTerrainType(nextT);
    if (!selectedStudent) return;
    const baseStr =
      nextT === "Street"
        ? selectedStudent.streetGrade
        : nextT === "Outdoor"
        ? selectedStudent.outdoorGrade
        : selectedStudent.indoorGrade;
    let idx = GRADE_IDX[baseStr] ?? 2;
    if (selectedStudent.weapon?.adaptationType === nextT) {
      idx = Math.min(5, idx + (selectedStudent.weapon.adaptationValue || 0));
    }
    setTerrainGrade(GRADE_ARRAY[idx] || "B");
  };

  const toggleRaidPreset = (id: string) => {
    const next = activePresets.includes(id)
      ? activePresets.filter((x) => x !== id)
      : [...activePresets, id];
    setActivePresets(next);

    let sumAtk = 0;
    let sumCritPct = 0;
    let sumCritDmg = 0;
    let sumExDmg = 0;
    let sumEff = 0;
    let sumDefDebuff = 0;
    for (const pid of next) {
      const p = RAID_BUFF_PRESETS.find((x) => x.id === pid);
      if (!p) continue;
      sumAtk += p.atkPct || 0;
      sumCritPct += p.critPct || 0;
      sumCritDmg += p.critDmg || 0;
      sumExDmg += p.exDmgPct || 0;
      sumEff += p.effAddPct || 0;
      sumDefDebuff += p.defDebuff || 0;
    }
    setAtkBuffPct(Number(sumAtk.toFixed(1)));
    setCritBuffPct(Number(sumCritPct.toFixed(1)));
    setCritDmgBuffPct(Number(sumCritDmg.toFixed(1)));
    setExDmgBuffPct(Number(sumExDmg.toFixed(1)));
    setEffAddPct(Number(sumEff.toFixed(1)));
    setDefDebuffPct(Number(sumDefDebuff.toFixed(1)));
  };

  const handleSelectBossPreset = (id: string) => {
    setBossPresetId(id);
    setLinkedBossName(null);
    const bp = BOSS_PRESETS.find((b) => b.id === id);
    if (!bp) return;
    setEnemyArmor(bp.armorType);
    setEnemyLevel(bp.level);
    setEnemyDef(bp.defense);
    setEnemyCritRes(bp.critRes);
    setEnemyCritDmgResPct(bp.critDmgResPct);
    setBossHp(bp.hp);
  };

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim();
    if (!q) return students.slice(0, 30);
    return students
      .filter((s) => includesHiragana(`${s.name} ${s.fullRuby || ""} ${s.bulletType}`, q))
      .slice(0, 30);
  }, [students, studentQuery]);

  const result = useMemo(
    () =>
      calculateBlueArchiveDamage({
        attackerLevel,
        baseAtk,
        weaponAtk,
        equipFlatAtk,
        specialSupportAtk,
        bondFlatAtk,
        equipAtkPct,
        psAtkPct,
        atkBuffPct,
        atkBuffFlat,
        baseCrit,
        equipCritFlat,
        critBuffPct,
        critBuffFlat,
        baseCritDmgPct,
        critDmgBuffPct,
        stability,
        attackType,
        terrainGrade,
        skillPowerPct,
        guaranteedCrit,
        exDmgBuffPct,
        otherDmgBuffPct,
        effAddPct,
        defPenetration,
        ignoreDefPct,
        castCount,
        enemyLevel,
        enemyArmor,
        enemyDef,
        enemyCritRes,
        enemyCritDmgResPct,
        defDebuffPct,
        enemyDmgTakenBuffPct,
        bossHp,
      }),
    [
      attackerLevel,
      baseAtk,
      weaponAtk,
      equipFlatAtk,
      specialSupportAtk,
      bondFlatAtk,
      equipAtkPct,
      psAtkPct,
      atkBuffPct,
      atkBuffFlat,
      baseCrit,
      equipCritFlat,
      critBuffPct,
      critBuffFlat,
      baseCritDmgPct,
      critDmgBuffPct,
      stability,
      attackType,
      terrainGrade,
      skillPowerPct,
      guaranteedCrit,
      exDmgBuffPct,
      otherDmgBuffPct,
      effAddPct,
      defPenetration,
      ignoreDefPct,
      castCount,
      enemyLevel,
      enemyArmor,
      enemyDef,
      enemyCritRes,
      enemyCritDmgResPct,
      defDebuffPct,
      enemyDmgTakenBuffPct,
      bossHp,
    ]
  );

  const NumField = ({
    label,
    val,
    setVal,
    step = 1,
    min,
    max,
    unit = "",
  }: {
    label: string;
    val: number;
    setVal: (n: number) => void;
    step?: number;
    min?: number;
    max?: number;
    unit?: string;
  }) => (
    <label className="flex flex-col gap-0.5 text-[11px]">
      <span className="font-bold text-slate-600">
        {label}
        {unit ? <span className="text-slate-400 ml-0.5">({unit})</span> : null}
      </span>
      <input
        type="number"
        value={val}
        step={step}
        min={min}
        max={max}
        onChange={(e) => setVal(Number(e.target.value) || 0)}
        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#00aeef] outline-none font-bold text-slate-800 text-xs"
      />
    </label>
  );

  return (
    <div className="space-y-4">
      {/* Top Student Picker + Raid Helper Buff Presets */}
      <section className="bg-white rounded-2xl border border-sky-200/80 p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#00aeef]" />
            生徒ステータス自動読込（任意・全281名）
          </h2>
          {selectedStudent && (
            <Link
              href={`/students?id=${selectedStudent.id}`}
              className="text-xs font-bold text-[#0284c7] hover:underline inline-flex items-center gap-0.5"
            >
              <span>{selectedStudent.name}の詳細を開く</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          <div className="lg:col-span-5 space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                placeholder="生徒名・ひらがなで検索してステータス読込..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#00aeef] outline-none text-xs"
              />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {filteredStudents.map((st) => {
                const active = st.id === selectedStudentId;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => applyStudentStats(st)}
                    className={`shrink-0 flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full border text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? "bg-[#00aeef] text-white border-[#00aeef] shadow-2xs"
                        : "bg-slate-50 hover:bg-sky-50 text-slate-700 border-slate-200"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={toR2AssetUrl(`https://schaledb.com/images/student/icon/${st.id}.webp`)}
                      alt={st.name}
                      loading="lazy"
                      className="w-5 h-5 rounded-full object-cover bg-white"
                    />
                    <span>{st.name}</span>
                  </button>
                );
              })}
            </div>
            {selectedStudent && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {selectedStudent.skills.ex?.parameters?.map((pArr, pIdx) => {
                  const pct = extractMaxPctFromParam(pArr);
                  if (!pct) return null;
                  return (
                    <button
                      key={`ex-${pIdx}`}
                      type="button"
                      onClick={() => setSkillPowerPct(pct)}
                      className="px-2 py-0.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[10.5px] font-bold text-sky-800 cursor-pointer"
                    >
                      EX最大値#{pIdx + 1}: {pct}% をセット
                    </button>
                  );
                })}
                {selectedStudent.skills.normal?.parameters?.map((pArr, pIdx) => {
                  const pct = extractMaxPctFromParam(pArr);
                  if (!pct) return null;
                  return (
                    <button
                      key={`ns-${pIdx}`}
                      type="button"
                      onClick={() => setSkillPowerPct(pct)}
                      className="px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[10.5px] font-bold text-emerald-800 cursor-pointer"
                    >
                      NS最大値#{pIdx + 1}: {pct}% をセット
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 1-Click Buffer Presets */}
          <div className="lg:col-span-7 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black text-slate-700 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                よく使うバフ・デバフ プリセット (複数選択で合算)
              </span>
              {activePresets.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setActivePresets([]);
                    setAtkBuffPct(0);
                    setCritBuffPct(0);
                    setCritDmgBuffPct(0);
                    setExDmgBuffPct(0);
                    setEffAddPct(0);
                    setDefDebuffPct(0);
                  }}
                  className="inline-flex items-center gap-1 text-[10.5px] font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  バフリセット
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {RAID_BUFF_PRESETS.map((pr) => {
                const active = activePresets.includes(pr.id);
                return (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => toggleRaidPreset(pr.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                      active
                        ? "bg-amber-500 text-slate-950 border-amber-500 shadow-2xs"
                        : "bg-slate-50 hover:bg-amber-50 text-slate-700 border-slate-200"
                    }`}
                  >
                    {pr.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Main Grid: Result Highlight + Attacker + Enemy */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Result Summary (Left Sticky / Top on Mobile) */}
        <section className="lg:col-span-5 bg-gradient-to-br from-[#0f2544] via-[#163a63] to-[#1e4e82] text-white rounded-2xl p-4 sm:p-5 shadow-md space-y-4 lg:sticky lg:top-[88px]">
          <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-3">
            <div className="flex items-center gap-2">
              <Calculator className="w-5 h-5 text-[#38bdf8]" />
              <div>
                <div className="text-[10px] font-bold text-sky-300 tracking-wider">
                  DAMAGE SIMULATION
                </div>
                <h3 className="text-base font-black">ダメージ計算結果</h3>
                {linkedBossName && (
                  <div className="text-[10.5px] font-bold text-amber-300 mt-0.5">
                    ボス図鑑より読込: {linkedBossName}
                  </div>
                )}
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white/10 text-xs font-black text-amber-300">
              {castCount > 1 ? `${castCount}回発動 合計` : "1回あたり"}
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-black/25 border border-white/10 space-y-1">
            <div className="text-[11px] font-bold text-sky-200">
              会心期待値ダメージ (会心率 {(result.critRate * 100).toFixed(1)}%)
            </div>
            <div className="text-2xl sm:text-3xl font-black tracking-tight text-amber-300">
              {result.totalExpected.avg.toLocaleString()}
              <span className="text-xs font-bold text-slate-300 ml-1.5">dmg</span>
            </div>
            <div className="text-[11px] text-slate-300">
              乱数幅: {result.totalExpected.min.toLocaleString()} 〜{" "}
              {result.totalExpected.max.toLocaleString()}
              {result.bossHpPctAvg !== null && (
                <span className="ml-2 px-2 py-0.5 rounded-full bg-rose-500/30 text-rose-200 font-bold">
                  ボスHPの {result.bossHpPctAvg}%
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-white/10 space-y-1">
              <div className="text-[10.5px] font-bold text-emerald-300">会心発生時 (CRIT)</div>
              <div className="text-lg font-black">
                {(result.crit.avg * castCount).toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-300">
                {(result.crit.min * castCount).toLocaleString()} 〜{" "}
                {(result.crit.max * castCount).toLocaleString()}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white/10 space-y-1">
              <div className="text-[10.5px] font-bold text-sky-200">非会心時</div>
              <div className="text-lg font-black">
                {(result.nonCrit.avg * castCount).toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-300">
                {(result.nonCrit.min * castCount).toLocaleString()} 〜{" "}
                {(result.nonCrit.max * castCount).toLocaleString()}
              </div>
            </div>
          </div>

          {/* Exact Multiplier Breakdown */}
          <div className="space-y-1.5 text-[11px] border-t border-white/15 pt-3">
            <div className="font-black text-sky-200 mb-1">計算式・倍率内訳</div>
            {[
              ["実効攻撃力", Math.round(result.effectiveAtk).toLocaleString()],
              ["属性相性 (特効加算込)", `×${result.finalTypeMult.toFixed(3)} (基本 ${result.baseTypeMult}x)`],
              ["地形適性倍率", `×${result.terrainMult.toFixed(2)} (${terrainGrade})`],
              [
                "防御倍率",
                `×${result.defMult.toFixed(4)} (実効Def ${Math.round(result.effectiveEnemyDef)})`,
              ],
              ["会心ダメージ倍率", `×${result.critDmgMult.toFixed(3)}`],
              [
                "安定値乱数範囲",
                `${(result.minStability * 100).toFixed(1)}% 〜 100% (平均 ${(result.avgStability * 100).toFixed(1)}%)`,
              ],
              ["レベル差補正", `×${result.levelMult.toFixed(2)}`],
              ["与ダメ/被ダメ増加補正", `×${(result.damageBuffMult * result.vulnMult).toFixed(3)}`],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-2 text-slate-200">
                <span className="text-slate-400">{k}</span>
                <span className="font-mono font-bold text-white">{v}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Parameters Form (Right 7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Attacker Card */}
          <section className="bg-white rounded-2xl border border-sky-200/80 p-4 shadow-2xs space-y-3">
            <h3 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
              <Swords className="w-4 h-4 text-[#00aeef]" />
              攻撃側ステータス・スキル・バフ
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <NumField label="生徒Lv" val={attackerLevel} setVal={setAttackerLevel} min={1} max={90} />
              <NumField label="スキル倍率" val={skillPowerPct} setVal={setSkillPowerPct} step={10} unit="%" />
              <NumField label="発動回数" val={castCount} setVal={setCastCount} min={1} max={50} unit="回" />
              <label className="flex flex-col justify-end pb-1.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={guaranteedCrit}
                    onChange={(e) => setGuaranteedCrit(e.target.checked)}
                    className="rounded border-slate-300 text-[#00aeef]"
                  />
                  確定会心 (ミカ等)
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <span className="text-[11px] font-bold text-slate-600">攻撃タイプ</span>
                <div className="flex flex-wrap gap-1">
                  {ATTACK_TYPES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setAttackType(t)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-black transition cursor-pointer ${
                        attackType === t
                          ? "bg-[#163a63] text-white shadow-2xs"
                          : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-600">戦地適性ランク</span>
                  {selectedStudent && (
                    <div className="flex items-center gap-1">
                      {(["Street", "Outdoor", "Indoor"] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => handleChangeTerrainType(t)}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                            terrainType === t
                              ? "bg-[#00aeef] text-white"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {t === "Street" ? "市街地" : t === "Outdoor" ? "屋外" : "屋内"}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {TERRAIN_GRADES.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setTerrainGrade(g)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-black transition cursor-pointer ${
                        terrainGrade === g
                          ? "bg-[#00aeef] text-white shadow-2xs"
                          : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100">
              <NumField label="基礎攻撃力" val={baseAtk} setVal={setBaseAtk} />
              <NumField label="固有武器攻撃力" val={weaponAtk} setVal={setWeaponAtk} />
              <NumField label="装備攻撃力%" val={equipAtkPct} setVal={setEquipAtkPct} unit="%" />
              <NumField label="SPECIAL支援+絆" val={specialSupportAtk + bondFlatAtk} setVal={(v) => { setSpecialSupportAtk(v); setBondFlatAtk(0); }} />
              <NumField label="PS等 攻撃力%" val={psAtkPct} setVal={setPsAtkPct} step={0.1} unit="%" />
              <NumField label="戦闘中 攻撃バフ%" val={atkBuffPct} setVal={setAtkBuffPct} step={0.1} unit="%" />
              <NumField label="装備+戦闘 攻撃固定" val={equipFlatAtk + atkBuffFlat} setVal={(v) => { setEquipFlatAtk(v); setAtkBuffFlat(0); }} />
              <NumField label="安定値" val={stability} setVal={setStability} />
              <NumField label="基礎会心値" val={baseCrit} setVal={setBaseCrit} />
              <NumField label="装備会心値(腕時計等)" val={equipCritFlat} setVal={setEquipCritFlat} />
              <NumField label="会心値バフ%" val={critBuffPct} setVal={setCritBuffPct} step={0.1} unit="%" />
              <NumField label="会心ダメバフ計" val={critDmgBuffPct} setVal={setCritDmgBuffPct} step={0.1} unit="%" />
              <NumField label="EX与ダメUP%" val={exDmgBuffPct} setVal={setExDmgBuffPct} step={0.1} unit="%" />
              <NumField label="その他与ダメUP%" val={otherDmgBuffPct} setVal={setOtherDmgBuffPct} step={0.1} unit="%" />
              <NumField label="特効加算%" val={effAddPct} setVal={setEffAddPct} step={0.1} unit="%" />
              <NumField label="防御貫通固定値" val={defPenetration} setVal={setDefPenetration} />
            </div>
          </section>

          {/* Enemy / Boss Card */}
          <section className="bg-white rounded-2xl border border-rose-200/80 p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black text-rose-900 flex items-center gap-1.5">
                <Crosshair className="w-4 h-4 text-rose-500" />
                敵・総力戦ボス設定
              </h3>
              <Flame className="w-4 h-4 text-rose-400" />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {BOSS_PRESETS.map((bp) => (
                <button
                  key={bp.id}
                  type="button"
                  onClick={() => handleSelectBossPreset(bp.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                    bossPresetId === bp.id
                      ? "bg-rose-600 text-white border-rose-600 shadow-2xs"
                      : "bg-rose-50/50 hover:bg-rose-50 text-slate-700 border-rose-200"
                  }`}
                >
                  {bp.name}
                </button>
              ))}
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-bold text-slate-600">敵防御タイプ</span>
              <div className="flex flex-wrap gap-1">
                {ARMOR_TYPES.map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() => setEnemyArmor(ar)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-black transition cursor-pointer ${
                      enemyArmor === ar
                        ? "bg-rose-600 text-white shadow-2xs"
                        : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                    }`}
                  >
                    {ar}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <NumField label="敵レベル" val={enemyLevel} setVal={setEnemyLevel} min={1} max={120} />
              <NumField label="敵防御力" val={enemyDef} setVal={setEnemyDef} />
              <NumField label="防御デバフ合計" val={defDebuffPct} setVal={setDefDebuffPct} step={0.1} unit="%" />
              <NumField label="防御無視%(ミカ等)" val={ignoreDefPct} setVal={setIgnoreDefPct} step={1} max={100} unit="%" />
              <NumField label="敵会心抵抗値" val={enemyCritRes} setVal={setEnemyCritRes} />
              <NumField label="敵会心ダメ抵抗" val={enemyCritDmgResPct} setVal={setEnemyCritDmgResPct} unit="%" />
              <NumField label="被ダメ増加デバフ" val={enemyDmgTakenBuffPct} setVal={setEnemyDmgTakenBuffPct} step={0.1} unit="%" />
              <NumField label="比較用 ボス最大HP" val={bossHp} setVal={setBossHp} step={100000} />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

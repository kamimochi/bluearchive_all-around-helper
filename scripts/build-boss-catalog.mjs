import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT_PATH = path.join(ROOT, "public", "data", "bossCatalog.json");
const BOSS_MODEL_CATALOG_PATH = path.join(ROOT, "src", "lib", "bossModelCatalog.json");
const SCHEDULE_PATH = path.join(ROOT, "public", "data", "scheduleCatalog.json");

const DIFF_META = [
  { index: 0, code: "NORMAL", label: "Normal", level: 17 },
  { index: 1, code: "HARD", label: "Hard", level: 25 },
  { index: 2, code: "VERYHARD", label: "VeryHard", level: 35 },
  { index: 3, code: "HARDCORE", label: "Hardcore", level: 50 },
  { index: 4, code: "EXTREME", label: "Extreme", level: 70 },
  { index: 5, code: "INSANE", label: "Insane", level: 80 },
  { index: 6, code: "TORMENT", label: "Torment", level: 90 },
  { index: 7, code: "LUNATIC", label: "Lunatic", level: 90 },
];

const ARMOR_JA = {
  LightArmor: "軽装備",
  HeavyArmor: "重装甲",
  Unarmed: "特殊装甲",
  ElasticArmor: "弾力装甲",
  CompositeArmor: "複合装甲",
  Normal: "ノーマル",
};

const BULLET_JA = {
  Explosion: "爆発",
  Pierce: "貫通",
  Mystic: "神秘",
  Sonic: "振動",
  Chemical: "分解",
  Normal: "ノーマル",
};

const TERRAIN_JA = {
  Street: "市街地",
  Outdoor: "屋外",
  Indoor: "屋内",
};

function interpStat(v1, v100, lv) {
  if (v1 === undefined && v100 === undefined) return 0;
  const a = Number(v1 ?? v100 ?? 0);
  const b = Number(v100 ?? v1 ?? 0);
  if (a === b) return Math.round(b);
  const ratio = Math.max(0, Math.min(1, (lv - 1) / 99));
  return Math.round(a + (b - a) * ratio);
}

function cleanSkillDesc(desc) {
  return String(desc || "")
    .replace(/<[^>]+>/g, "")
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function formatEnemy(e, lv, statChange = null) {
  if (!e) return null;
  const sc = statChange || {};
  const calc = (baseKey, v1, v100) => {
    const base = interpStat(v1, v100, lv);
    const add = Number(sc[`${baseKey}_Base`] || 0);
    const coef = Number(sc[`${baseKey}_Coefficient`] || 0);
    return Math.round((base + add) * (1 + coef / 10000));
  };
  return {
    id: e.Id,
    name: e.Name,
    rank: e.Rank || "Boss",
    size: e.Size || null,
    level: lv,
    hp: calc("MaxHP", e.MaxHP1, e.MaxHP100),
    atk: calc("AttackPower", e.AttackPower1, e.AttackPower100),
    def: calc("DefensePower", e.DefensePower1, e.DefensePower100),
    heal: calc("HealPower", e.HealPower1, e.HealPower100),
    accuracy: Number(e.AccuracyPoint ?? 100),
    dodge: Number(e.DodgePoint ?? 100),
    crit: Number(e.CriticalPoint ?? 200),
    critRes: Number(e.CriticalResistPoint ?? 100),
    critDmgPct: Math.round(Number(e.CriticalDamageRate ?? 20000) / 100),
    critDmgResPct: Math.round(Number(e.CriticalDamageResistRate ?? 5000) / 100),
    stability: Number(e.StabilityPoint ?? 1000),
    bulletType: BULLET_JA[e.BulletType] || e.BulletType || "ノーマル",
    armorType: ARMOR_JA[e.ArmorType] || e.ArmorType || "ノーマル",
  };
}

function resolveSkills(skillCodes, raidSkillsMap) {
  const out = [];
  const seen = new Set();
  for (const code of skillCodes || []) {
    if (!code || seen.has(code)) continue;
    seen.add(code);
    const sk = raidSkillsMap[code];
    if (!sk || !sk.Name) continue;
    out.push({
      code,
      name: sk.Name,
      desc: cleanSkillDesc(sk.Desc),
      skillType: sk.SkillType || "Normal",
      atgCost: Number(sk.ATGCost || 0),
      icon: sk.Icon || "",
    });
  }
  return out;
}

async function main() {
  const [raidsRes, enemiesRes] = await Promise.all([
    fetch("https://schaledb.com/data/jp/raids.min.json"),
    fetch("https://schaledb.com/data/jp/enemies.min.json"),
  ]);
  const raidsData = await raidsRes.json();
  const enemiesData = await enemiesRes.json();
  const enemyMap = new Map(Object.values(enemiesData.Enemies || enemiesData).map((e) => [e.Id, e]));
  const raidSkillsMap = raidsData.RaidSkills || {};

  let bossModels = [];
  if (fs.existsSync(BOSS_MODEL_CATALOG_PATH)) {
    const parsed = JSON.parse(fs.readFileSync(BOSS_MODEL_CATALOG_PATH, "utf8"));
    bossModels = parsed.models || [];
  }
  const modelsByDev = new Map();
  for (const m of bossModels) {
    const arr = modelsByDev.get(m.raidDevName) || [];
    arr.push({
      key: m.key,
      label: m.label,
      file: m.file,
      sizeKB: m.sizeKB,
      animCount: m.animCount || 0,
    });
    modelsByDev.set(m.raidDevName, arr);
  }

  // Load past schedule history per boss name
  const historyByBoss = new Map();
  if (fs.existsSync(SCHEDULE_PATH)) {
    const sc = JSON.parse(fs.readFileSync(SCHEDULE_PATH, "utf8"));
    for (const it of sc.items || []) {
      if (!["total_assault", "grand_assault", "limit_break"].includes(it.category)) continue;
      const bName = it.bossName;
      if (!bName) continue;
      const arr = historyByBoss.get(bName) || [];
      arr.push({
        id: it.id,
        category: it.category,
        season: it.season,
        startAt: it.startAt,
        endAt: it.endAt,
        terrain: it.terrain,
        armorType: it.armorType,
      });
      historyByBoss.set(bName, arr);
    }
  }

  const bosses = [];

  // 1. Total Assault & Grand Assault Bosses (15)
  for (const r of raidsData.Raid || []) {
    const maxDiffJp = Array.isArray(r.MaxDifficulty) ? Number(r.MaxDifficulty[0] ?? 6) : 6;
    const cleanDev = String(r.DevName || "").replace(/^Raid/, "");
    const portraitUrl = `https://schaledb.com/images/raid/Boss_Portrait_${cleanDev}_Lobby.png`;
    const iconUrl = `https://schaledb.com/images/raid/Icon_${r.PathName || cleanDev}.png`;

    const difficulties = [];
    const maxIdx = Math.min((r.EnemyList || []).length - 1, maxDiffJp);
    for (let di = 0; di <= maxIdx; di++) {
      const dm = DIFF_META[di] || { index: di, code: `DIFF_${di}`, label: `Tier ${di + 1}`, level: 90 };
      const enemyIds = r.EnemyList?.[di] || [];
      const enemies = enemyIds
        .map((id) => formatEnemy(enemyMap.get(id), dm.level))
        .filter(Boolean);
      const isInsanePlus = di >= 5;
      const bulletType = isInsanePlus
        ? BULLET_JA[r.BulletTypeInsane || r.BulletType] || "ノーマル"
        : BULLET_JA[r.BulletType] || "ノーマル";
      const armorType = ARMOR_JA[r.ArmorType] || r.ArmorType || "ノーマル";
      const skills = resolveSkills(r.RaidSkillList?.[di] || r.RaidSkillList?.[0] || [], raidSkillsMap);

      difficulties.push({
        index: di,
        code: dm.code,
        label: dm.label,
        level: dm.level,
        bulletType,
        armorType,
        primaryEnemy: enemies[0] || null,
        enemies,
        skills,
      });
    }

    const hist = (historyByBoss.get(r.Name) || []).sort((a, b) => b.startAt - a.startAt);
    bosses.push({
      id: `raid-${r.Id}`,
      kind: "raid",
      schaleId: r.Id,
      devName: r.DevName,
      name: r.Name,
      armorType: ARMOR_JA[r.ArmorType] || r.ArmorType,
      bulletTypeNormal: BULLET_JA[r.BulletType] || r.BulletType,
      bulletTypeInsane: BULLET_JA[r.BulletTypeInsane || r.BulletType] || r.BulletType,
      terrains: (r.Terrain || []).map((t) => TERRAIN_JA[t] || t),
      battleDuration: Number(r.BattleDuration || 240),
      maxDifficultyLabel: DIFF_META[maxIdx]?.label || "Torment",
      portraitUrl,
      iconUrl,
      models: modelsByDev.get(r.DevName) || [],
      difficulties,
      history: hist.slice(0, 20),
      totalRuns: hist.length,
    });
  }

  // 2. Final Restriction Release / MultiFloorRaid (制約解除決戦 - 6 entries, floors 1..124)
  for (const mfr of raidsData.MultiFloorRaid || []) {
    const cleanDev = String(mfr.DevName || "");
    const portraitUrl = `https://schaledb.com/images/raid/Boss_Portrait_${cleanDev}_Lobby.png`;
    const armorJa = ARMOR_JA[mfr.ArmorType] || mfr.ArmorType;
    const startFloors = mfr.DifficultyStartFloor || [1, 25, 50, 75, 100, 125];
    const floors = [];
    const totalFloors = (mfr.RaidFloors || []).length;

    for (let fi = 0; fi < totalFloors; fi++) {
      const floorNum = fi + 1;
      const rf = mfr.RaidFloors[fi];
      let tierIdx = 0;
      for (let t = 0; t < startFloors.length; t++) {
        if (floorNum >= startFloors[t]) tierIdx = t;
      }
      const clampedTier = Math.min(tierIdx, (mfr.EnemyList || []).length - 1);
      const enemyIds = mfr.EnemyList?.[clampedTier] || [];
      const scMap = rf.StatChange || {};
      const enemies = enemyIds
        .map((id) => formatEnemy(enemyMap.get(id), rf.Level || 25, scMap[String(id)] || null))
        .filter(Boolean);
      const bulletRaw = Array.isArray(mfr.BulletType)
        ? mfr.BulletType[clampedTier] || mfr.BulletType[0]
        : mfr.BulletType;

      floors.push({
        floor: floorNum,
        tier: clampedTier + 1,
        level: rf.Level || 25,
        bulletType: BULLET_JA[bulletRaw] || bulletRaw || "ノーマル",
        armorType: armorJa,
        primaryEnemy: enemies[0] || null,
        enemies,
      });
    }

    const tierSkills = (mfr.RaidSkillList || []).map((list, idx) => ({
      tier: idx + 1,
      startFloor: startFloors[idx] || 1,
      skills: resolveSkills(list, raidSkillsMap),
    }));

    const hist = (historyByBoss.get(mfr.Name) || [])
      .filter((h) => !h.armorType || h.armorType === armorJa)
      .sort((a, b) => b.startAt - a.startAt);

    bosses.push({
      id: `mfr-${mfr.Id}`,
      kind: "multi_floor",
      schaleId: mfr.Id,
      devName: mfr.DevName,
      name: `${mfr.Name}（${armorJa}）`,
      baseName: mfr.Name,
      armorType: armorJa,
      bulletTypeNormal: BULLET_JA[Array.isArray(mfr.BulletType) ? mfr.BulletType[0] : mfr.BulletType] || "ノーマル",
      bulletTypeInsane: BULLET_JA[Array.isArray(mfr.BulletType) ? mfr.BulletType[mfr.BulletType.length - 1] : mfr.BulletType] || "ノーマル",
      terrains: (Array.isArray(mfr.Terrain) ? mfr.Terrain : [mfr.Terrain]).filter(Boolean).map((t) => TERRAIN_JA[t] || t),
      battleDuration: Number(mfr.BattleDuration || 240),
      maxDifficultyLabel: `最大 ${totalFloors}段階`,
      portraitUrl,
      models: modelsByDev.get(mfr.DevName) || [],
      floors,
      tierSkills,
      history: hist.slice(0, 15),
      totalRuns: hist.length,
    });
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    raidCount: bosses.filter((b) => b.kind === "raid").length,
    mfrCount: bosses.filter((b) => b.kind === "multi_floor").length,
    model3dCount: bossModels.length,
    bosses,
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload), "utf8");
  const kb = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
  console.log(`Wrote ${OUT_PATH} (${kb} KB): raids=${payload.raidCount}, mfr=${payload.mfrCount}, 3D models=${payload.model3dCount}`);

  // Also emit lightweight 3D model index (~15 KB vs full bossCatalog.json ~1.7 MB) for /sd-viewer
  const seenModels = new Set();
  const flatModels = [];
  for (const b of bosses) {
    const bossBaseName = b.baseName || b.name;
    for (const m of b.models || []) {
      if (seenModels.has(m.key)) continue;
      seenModels.add(m.key);
      const displayLabel =
        bossBaseName && !m.label.includes(bossBaseName)
          ? `${bossBaseName}・${m.label}`
          : m.label;
      flatModels.push({
        key: m.key,
        label: displayLabel,
        bossId: b.id,
        bossName: bossBaseName,
        kind: b.kind,
        armorType: b.armorType,
        portraitUrl: b.portraitUrl,
        file: m.file,
        sizeKB: m.sizeKB,
        animCount: m.animCount,
      });
    }
  }
  const modelsIndexPath = path.join(path.dirname(OUT_PATH), "bossModelsIndex.json");
  fs.writeFileSync(
    modelsIndexPath,
    JSON.stringify({ generatedAt: payload.generatedAt, models: flatModels }),
    "utf8"
  );
  const idxKb = (fs.statSync(modelsIndexPath).size / 1024).toFixed(1);
  console.log(`Wrote ${modelsIndexPath} (${idxKb} KB, ${flatModels.length} models)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

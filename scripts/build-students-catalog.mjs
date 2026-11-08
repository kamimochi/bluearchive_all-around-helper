import fs from "fs";
import path from "path";

async function main() {
  console.log("Fetching SchaleDB localization & Spine Characters.json...");
  const [locRes, spineCharsRes] = await Promise.all([
    fetch("https://schaledb.com/data/jp/localization.min.json"),
    fetch("https://raw.githubusercontent.com/asdfdsa12/BA-Spine-Viewer/main/memorial/Characters.json"),
  ]);

  const loc = await locRes.json();
  const spineCharsData = await spineCharsRes.json();
  const spineChars = spineCharsData.characters || [];

  const studentsRaw = JSON.parse(
    fs.readFileSync("tools_work/jp_tables/students.min.json", "utf8")
  );
  const wikiSpritesRaw = JSON.parse(
    fs.readFileSync("tools_work/jp_tables/wiki_sprites.json", "utf8")
  );
  const bgmCatalog = JSON.parse(
    fs.readFileSync("src/lib/bgmCatalog.json", "utf8")
  );
  const eventsCatalog = JSON.parse(
    fs.readFileSync("src/lib/eventsCatalog.json", "utf8")
  );
  const storiesDb = JSON.parse(
    fs.readFileSync("data/stories.json", "utf8")
  );

  // Map BGM by title (lowercased) and trackNo
  const bgmByTitle = new Map();
  const bgmByNo = new Map();
  for (const t of bgmCatalog.tracks || []) {
    bgmByTitle.set(t.title.toLowerCase(), t);
    bgmByNo.set(t.trackNo, t);
  }

  // Map Spine Characters by lowercased id
  const spineCharByLowerId = new Map();
  for (const c of spineChars) {
    spineCharByLowerId.set(c.id.toLowerCase(), c.id);
  }

  // Manual Spine overrides for special cases
  const manualSpineHomeId = {
    10024: "Shiroko_ridingsuit_home",
    10098: "CH0258_home",
    10099: "CH0258_home",
    10104: "reizyo_home",
    10143: "CH0355_home",
    10144: "CH0355_home",
  };

  // Map Wiki Sprites
  const wikiSpritesByKey = new Map();
  for (const sp of wikiSpritesRaw.sprites || []) {
    if (sp.Id) wikiSpritesByKey.set(sp.Id.toLowerCase(), sp);
    if (sp.Uid) wikiSpritesByKey.set(sp.Uid.toLowerCase(), sp);
  }

  const manualWikiSpriteUid = {
    10024: "shiroko_(riding)",
    10112: "asuna_(school_uniform)",
    26014: "karin_(school_uniform)",
  };

  // Map Bond Episodes per student ID
  const bondEpsByStudentId = new Map();
  for (const ep of storiesDb.episodes || []) {
    if (ep.category === "bond") {
      const m = ep.id.match(/^bond-(\d+)-/);
      if (m) {
        const sid = Number(m[1]);
        if (!bondEpsByStudentId.has(sid)) bondEpsByStudentId.set(sid, []);
        bondEpsByStudentId.get(sid).push({
          id: ep.id,
          title: ep.title,
          episodeNumber: ep.episodeNumber,
        });
      }
    }
  }

  // Compute Base Student Name & Alt Costume Groups
  // Note: Hoshino Battle (10098, 10099) and Shun Swimsuit (10143, 10144) are dual-mode forms of the same costume.
  // When counting distinct alt costumes (衣装違いの数), we count distinct costumes (so 10098 & 10099 count as 1 costume).
  const allStudents = Object.values(studentsRaw);

  function getBaseName(name) {
    return name
      .replace(/[（(].*?[）)]/g, "")
      .replace(/＊テラー$/, "")
      .trim();
  }

  function getCostumeKey(st) {
    // 10098 & 10099 share CH0258; 10143 & 10144 share CH0355
    const devBase = st.DevName.replace(/_0[12]$/, "");
    return `${getBaseName(st.Name)}::${st.Name}::${devBase}`;
  }

  const groupByBaseName = new Map();
  for (const st of allStudents) {
    const base = getBaseName(st.Name);
    if (!groupByBaseName.has(base)) groupByBaseName.set(base, []);
    groupByBaseName.get(base).push(st);
  }

  // Helper to resolve skill markup tags (<b:ATK>, <d:DEF>, <c:Stunned>, <s:...>)
  const tagPrefixMap = {
    b: "Buff_",
    d: "Debuff_",
    c: "CC_",
    s: "Special_",
  };

  function cleanSkillDesc(desc) {
    if (!desc) return "";
    return desc
      .replace(/<([bdcs]):([^=>]+)(?:='([^']+)')?>/g, (_, type, name, custom) => {
        const key = tagPrefixMap[type] + name;
        const label = custom || loc.BuffName?.[key] || loc.BuffNameLong?.[key] || name;
        return `【${label}】`;
      })
      .replace(/<kb:\d+>/g, "")
      .replace(/<b class='[^']+'>(.*?)<\/b>/g, "$1");
  }

  function formatSkill(sk) {
    if (!sk || !sk.Name) return null;
    return {
      name: sk.Name,
      desc: cleanSkillDesc(sk.Desc),
      parameters: sk.Parameters || [],
      cost: sk.Cost || null,
      icon: sk.Icon || "",
    };
  }

  const adaptationGrades = ["D", "C", "B", "A", "S", "SS"];
  const isLimitedLabels = {
    0: "恒常",
    1: "限定",
    2: "イベント配布",
    3: "フェス限定",
    4: "アーカイブ募集",
  };
  const squadTypeLabels = {
    Main: "STRIKER",
    Support: "SPECIAL",
  };
  const tacticRoleLabels = {
    DamageDealer: "アタッカー",
    Tanker: "タンク",
    Healer: "ヒーラー",
    Supporter: "サポーター",
    Vehicle: "T.S",
  };
  const bulletTypeLabels = {
    Explosion: "爆発",
    Pierce: "貫通",
    Mystic: "神秘",
    Sonic: "振動",
    Chemical: "分解",
  };
  const armorTypeLabels = {
    LightArmor: "軽装備",
    HeavyArmor: "重装甲",
    Unarmed: "特殊装甲",
    ElasticArmor: "弾力装甲",
    CompositeArmor: "複合装甲",
  };
  const equipmentLabels = {
    Hat: "帽子",
    Gloves: "グローブ",
    Shoes: "シューズ",
    Bag: "バッグ",
    Badge: "バッジ",
    Hairpin: "ヘアピン",
    Charm: "お守り",
    Watch: "腕時計",
    Necklace: "ネックレス",
  };

  const catalog = [];

  for (const st of allStudents) {
    const baseName = getBaseName(st.Name);
    const sameBaseList = groupByBaseName.get(baseName) || [st];
    const distinctCostumeKeys = new Set(sameBaseList.map(getCostumeKey));
    // altCount: 0 means only 1 costume exists (no alt costumes), 1 means 1 alt costume (2 total), etc.
    const altCount = Math.max(0, distinctCostumeKeys.size - 1);
    const altIds = sameBaseList
      .filter((x) => x.Id !== st.Id)
      .map((x) => x.Id);

    // Display name disambiguation for dual-mode students
    let displayName = st.Name;
    if (st.Id === 10098) displayName = "ホシノ（臨戦・タンク）";
    if (st.Id === 10099) displayName = "ホシノ（臨戦・アタッカー）";
    if (st.Id === 10143) displayName = "シュン（水着・大人）";
    if (st.Id === 10144) displayName = "シュン（水着・幼女）";

    // Spine Home ID
    const devBase = st.DevName.replace(/_0[12]$/, "");
    const c1 = `${st.DevName}_home`.toLowerCase();
    const c2 = `${devBase}_home`.toLowerCase();
    const c3 = `${st.PathName}_home`.toLowerCase();
    const spineHomeId =
      manualSpineHomeId[st.Id] ||
      spineCharByLowerId.get(c1) ||
      spineCharByLowerId.get(c2) ||
      spineCharByLowerId.get(c3) ||
      null;

    // Wiki Sprite Expression Info
    const spEntry =
      (manualWikiSpriteUid[st.Id] && wikiSpritesByKey.get(manualWikiSpriteUid[st.Id])) ||
      wikiSpritesByKey.get(st.DevName.toLowerCase()) ||
      wikiSpritesByKey.get(devBase.toLowerCase()) ||
      wikiSpritesByKey.get(st.PathName.toLowerCase()) ||
      null;

    let spritePrefix = st.DevName;
    let spriteSep = "_";
    let expressions = ["00", "01", "02", "03", "04", "05", "06", "07", "99"];
    let wikiBgFile = null;

    if (spEntry) {
      const sampleFile = (spEntry.Sample || "").replace(/^File:/, "").replace(/\.png$/i, "");
      const exprList = (spEntry.SpriteNames || "00")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      expressions = exprList;

      if (sampleFile.includes("--")) {
        spritePrefix = sampleFile.split("--")[0];
        spriteSep = "--";
      } else {
        // e.g. "Hanae (Christmas) diorama 00" and first expr is "diorama_00"
        const firstExpr = exprList[0] || "00";
        const firstExprSpaced = firstExpr.replace(/_/g, " ");
        if (sampleFile.endsWith(" " + firstExprSpaced)) {
          spritePrefix = sampleFile
            .slice(0, sampleFile.length - firstExprSpaced.length - 1)
            .replace(/\s+/g, "_");
          spriteSep = "_";
        } else {
          spritePrefix = spEntry.Uid || st.DevName;
          spriteSep = "_";
        }
      }
      if (spEntry.Background) {
        wikiBgFile = spEntry.Background.replace(/^File:/, "").replace(/\s+/g, "_");
      }
    }

    // BGM
    const bgmTitle = loc.BGM?.[st.MemoryLobbyBGM] || null;
    const bgmTrack =
      (bgmTitle && bgmByTitle.get(bgmTitle.toLowerCase())) ||
      bgmByNo.get(st.MemoryLobbyBGM) ||
      null;

    // Bond Episodes
    const bondStudentId = st.Id === 10099 ? 10098 : st.Id === 10144 ? 10143 : st.Id;
    const bondEpisodes = bondEpsByStudentId.get(bondStudentId) || [];

    // Appearing Events
    const appearingEvents = eventsCatalog
      .filter((ev) => (ev.featuredStudents || []).includes(st.Name) || (ev.featuredStudents || []).includes(baseName))
      .map((ev) => ({
        schaleId: ev.schaleId,
        name: ev.name,
        storyEventId: ev.storyEventId,
      }));

    // Parse numeric height, age, birthday for sorting/filtering
    const heightCm = parseInt((st.CharHeightMetric || "").replace(/[^\d]/g, ""), 10) || null;
    const ageNum = parseInt((st.CharacterAge || "").replace(/[^\d]/g, ""), 10) || null;
    let birthdaySortVal = 9999;
    if (st.BirthDay && st.BirthDay.includes("/")) {
      const [m, d] = st.BirthDay.split("/").map((n) => parseInt(n, 10));
      if (!isNaN(m) && !isNaN(d)) birthdaySortVal = m * 100 + d;
    }

    const limCode = Array.isArray(st.IsLimited) ? st.IsLimited[0] : st.IsLimited;
    const schoolJp = loc.School?.[st.School] || st.School;
    const schoolLongJp = loc.SchoolLong?.[st.School] || schoolJp;
    const clubJp = loc.Club?.[st.Club] || st.Club;

    const hasGear = Boolean(st.Gear && st.Gear.Name);

    catalog.push({
      id: st.Id,
      defaultOrder: st.DefaultOrder || st.Id,
      pathName: st.PathName,
      devName: st.DevName,
      name: displayName,
      rawName: st.Name,
      baseName,
      familyName: st.FamilyName || "",
      personalName: st.PersonalName || st.Name,
      familyNameRuby: st.FamilyNameRuby || "",
      personalNameRuby: st.PersonalNameRuby || "",
      fullName: `${st.FamilyName || ""}${st.PersonalName || st.Name}`,
      fullRuby: `${st.FamilyNameRuby || ""}${st.PersonalNameRuby || ""}`,
      searchTags: st.SearchTags || [],

      schoolCode: st.School,
      school: schoolJp,
      schoolLong: schoolLongJp,
      clubCode: st.Club,
      club: clubJp,

      starGrade: st.StarGrade,
      isLimitedCode: limCode,
      availability: isLimitedLabels[limCode] || "恒常",

      squadTypeCode: st.SquadType,
      squadType: squadTypeLabels[st.SquadType] || st.SquadType,
      tacticRoleCode: st.TacticRole,
      tacticRole: tacticRoleLabels[st.TacticRole] || st.TacticRole,
      position: (st.Position || "").toUpperCase(),
      bulletTypeCode: st.BulletType,
      bulletType: bulletTypeLabels[st.BulletType] || st.BulletType,
      armorTypeCode: st.ArmorType,
      armorType: armorTypeLabels[st.ArmorType] || st.ArmorType,
      weaponType: st.WeaponType,
      weaponImg: st.WeaponImg,
      cover: Boolean(st.Cover),

      streetAdaptation: st.StreetBattleAdaptation,
      outdoorAdaptation: st.OutdoorBattleAdaptation,
      indoorAdaptation: st.IndoorBattleAdaptation,
      streetGrade: adaptationGrades[st.StreetBattleAdaptation] || "D",
      outdoorGrade: adaptationGrades[st.OutdoorBattleAdaptation] || "D",
      indoorGrade: adaptationGrades[st.IndoorBattleAdaptation] || "D",

      equipmentCodes: st.Equipment || [],
      equipment: (st.Equipment || []).map((e) => equipmentLabels[e] || e),
      collectionBG: st.CollectionBG || "",
      wikiBgFile,

      schoolYear: st.SchoolYear || "不明",
      characterAge: st.CharacterAge || "不明",
      ageNum,
      birthday: st.Birthday || "不明",
      birthdayShort: st.BirthDay || "",
      birthdaySortVal,
      heightMetric: st.CharHeightMetric || "不明",
      heightCm,
      hobby: st.Hobby || "不明",
      cv: st.CharacterVoice || "不明",
      illustrator: st.Illustrator || "不明",
      designer: st.Designer || st.Illustrator || "不明",
      gachaQuote: st.CharacterSSRNew || "",
      profileIntroduction: st.ProfileIntroduction || "",

      stats: {
        attack1: st.AttackPower1,
        attack100: st.AttackPower100,
        hp1: st.MaxHP1,
        hp100: st.MaxHP100,
        defense1: st.DefensePower1,
        defense100: st.DefensePower100,
        heal1: st.HealPower1,
        heal100: st.HealPower100,
        dodge: st.DodgePoint,
        accuracy: st.AccuracyPoint,
        critical: st.CriticalPoint,
        criticalDamage: st.CriticalDamageRate / 100,
        stability: st.StabilityPoint,
        range: st.Range,
        ammoCount: st.AmmoCount,
        ammoCost: st.AmmoCost,
        regenCost: st.RegenCost,
      },

      skills: {
        ex: formatSkill(st.Skills?.Ex),
        normal: formatSkill(st.Skills?.Public),
        gearNormal: formatSkill(st.Skills?.GearPublic),
        passive: formatSkill(st.Skills?.Passive),
        weaponPassive: formatSkill(st.Skills?.WeaponPassive),
        sub: formatSkill(st.Skills?.ExtraPassive),
      },

      weapon: st.Weapon
        ? {
            name: st.Weapon.Name || "",
            desc: st.Weapon.Desc || "",
            adaptationType: st.Weapon.AdaptationType || "",
            adaptationValue: st.Weapon.AdaptationValue || 0,
            attack1: st.Weapon.AttackPower1 || 0,
            attack100: st.Weapon.AttackPower100 || 0,
            hp1: st.Weapon.MaxHP1 || 0,
            hp100: st.Weapon.MaxHP100 || 0,
            heal1: st.Weapon.HealPower1 || 0,
            heal100: st.Weapon.HealPower100 || 0,
          }
        : null,

      hasGear,
      gear: hasGear
        ? {
            name: st.Gear.Name || "",
            desc: st.Gear.Desc || "",
            statTypes: (st.Gear.StatType || []).map((t) => {
              const baseKey = t.replace(/_Base$|_Coefficient$/, "");
              return loc.Stat?.[baseKey] || baseKey;
            }),
            statValues: (st.Gear.StatValue || []).map((v) => (Array.isArray(v) ? v[0] : v)),
          }
        : null,

      altCount,
      altIds,
      spineHomeId,
      spritePrefix,
      spriteSep,
      expressions,
      memoryLobbyBGM: bgmTrack
        ? {
            trackNo: bgmTrack.trackNo,
            title: bgmTrack.title,
            artist: bgmTrack.artist,
            src: bgmTrack.src,
          }
        : null,
      bondStudentId,
      bondEpisodes,
      appearingEvents,
    });
  }

  // Sort by defaultOrder ascending
  catalog.sort((a, b) => a.defaultOrder - b.defaultOrder);

  const outPath = path.join("src", "lib", "studentsCatalog.json");
  fs.writeFileSync(outPath, JSON.stringify(catalog, null, 2), "utf8");
  const publicDir = path.join("public", "data");
  fs.mkdirSync(publicDir, { recursive: true });
  const publicOutPath = path.join(publicDir, "studentsCatalog.json");
  fs.writeFileSync(publicOutPath, JSON.stringify(catalog), "utf8");
  console.log(`Wrote ${catalog.length} students to ${outPath} & ${publicOutPath} (${(fs.statSync(publicOutPath).size / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

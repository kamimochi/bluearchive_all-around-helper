import fs from "fs";
import path from "path";
import { writeStudentsIndex } from "./lib/studentsIndexBuilder.mjs";

async function main() {
  console.log("Fetching SchaleDB localization, equipment & Spine Characters.json...");
  const [locRes, eqRes, spineCharsRes] = await Promise.all([
    fetch("https://schaledb.com/data/jp/localization.min.json"),
    fetch("https://schaledb.com/data/jp/equipment.min.json"),
    fetch("https://raw.githubusercontent.com/asdfdsa12/BA-Spine-Viewer/main/memorial/Characters.json"),
  ]);

  const loc = await locRes.json();
  const eqRaw = await eqRes.json();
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
  const pickupStudentIdsByEventId = new Map();
  try {
    const schedPath = path.join(process.cwd(), "public", "data", "scheduleCatalog.json");
    if (fs.existsSync(schedPath)) {
      const sched = JSON.parse(fs.readFileSync(schedPath, "utf8"));
      for (const item of sched.items || []) {
        if (item.category !== "gacha" || !item.eventSchaleId) continue;
        let set = pickupStudentIdsByEventId.get(item.eventSchaleId);
        if (!set) {
          set = new Set();
          pickupStudentIdsByEventId.set(item.eventSchaleId, set);
        }
        for (const st of item.students || []) {
          if (st?.id) set.add(st.id);
        }
      }
    }
  } catch {
    // optional
  }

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
    10155: "shimiko_(magical)",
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
    const buffs = (sk.Effects || [])
      .filter(
        (e) =>
          e &&
          e.Type === "Buff" &&
          Array.isArray(e.Target) &&
          e.Target.includes("Self") &&
          e.Stat &&
          Array.isArray(e.Value?.[0])
      )
      .map((e) => ({ stat: e.Stat, values: e.Value[0] }));
    return {
      name: sk.Name,
      desc: cleanSkillDesc(sk.Desc),
      parameters: sk.Parameters || [],
      cost: sk.Cost || null,
      icon: sk.Icon || "",
      ...(buffs.length > 0 ? { buffs } : {}),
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

    // Appearing Events (featured story events, welfare events, and pickup gacha events)
    const appearingEvents = eventsCatalog
      .filter((ev) => {
        if ((ev.featuredStudents || []).includes(st.Name) || (ev.featuredStudents || []).includes(baseName)) {
          return true;
        }
        if (ev.welfareStudent?.id === st.Id) return true;
        const puSet = pickupStudentIdsByEventId.get(ev.schaleId);
        return Boolean(puSet && puSet.has(st.Id));
      })
      .sort((a, b) => (b.openJp || 0) - (a.openJp || 0))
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
    const clubFallbacks = {
      AssemblyOfArts: "芸術評議会",
    };
    const clubJp = loc.Club?.[st.Club] || clubFallbacks[st.Club] || st.Club;

    const hasGear = Boolean(st.Gear && st.Gear.Name);

    catalog.push({
      id: st.Id,
      defaultOrder: st.DefaultOrder ?? st.Id,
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
      ooparts: (() => {
        const list = [];
        for (const arr of [...(st.SkillExMaterial || []), ...(st.SkillMaterial || [])]) {
          for (const iid of arr || []) {
            if (iid >= 100 && iid < 1000) {
              const base = Math.floor(iid / 10) * 10;
              if (!list.includes(base)) list.push(base);
            }
          }
        }
        return list;
      })(),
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
        defensePenetration1: st.DefensePenetration1 || 0,
        defensePenetration100: st.DefensePenetration100 || 0,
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
            statLevelUpType: st.Weapon.StatLevelUpType || "Standard",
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
            rawStatTypes: st.Gear.StatType || [],
            rawStatValues: (st.Gear.StatValue || []).map((v) => (Array.isArray(v) ? v[0] : v)),
          }
        : null,

      favorAlts: st.FavorAlts || [],
      favorStatType: st.FavorStatType || [],
      favorStatValue: st.FavorStatValue || [],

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

  // Enrich with Hard Stage drops (SchaleDB stages.min.json) & Shop exchanges (Blue Archive Wiki Shop)
  try {
    const catalogIdSet = new Set(catalog.map((c) => c.id));
    const [stagesRes, shopRes, enStudentsRes] = await Promise.all([
      fetch("https://schaledb.com/data/jp/stages.min.json"),
      fetch("https://bluearchive.wiki/w/api.php?action=query&titles=Shop&prop=revisions&rvprop=content&rvslots=main&format=json"),
      fetch("https://schaledb.com/data/en/students.min.json"),
    ]);

    const hardStagesById = new Map();
    if (stagesRes.ok) {
      const stagesData = await stagesRes.json();
      for (const st of Object.values(stagesData)) {
        if (st?.Category !== "Campaign" || st?.Difficulty !== 1) continue;
        const code = `H${st.Area}-${st.Stage}`;
        for (const r of st.Rewards || []) {
          if (r?.Type === "Item" && r?.RewardType !== "FirstClear" && catalogIdSet.has(r.Id)) {
            if (!hardStagesById.has(r.Id)) hardStagesById.set(r.Id, new Map());
            hardStagesById.get(r.Id).set(code, { area: st.Area, stage: st.Stage, code });
          }
        }
      }
    } else {
      console.warn(`Warning: failed to fetch stages.min.json (${stagesRes.status})`);
    }

    const shopsById = new Map();
    const addShopLabel = (sid, label) => {
      if (!catalogIdSet.has(sid) || !label) return;
      if (!shopsById.has(sid)) shopsById.set(sid, new Set());
      shopsById.get(sid).add(label);
    };

    let enStudentsData = null;
    if (enStudentsRes.ok) {
      enStudentsData = await enStudentsRes.json();
    } else {
      const localEnPath = path.join("tools_work", "jp_tables", "students_en.min.json");
      if (fs.existsSync(localEnPath)) {
        enStudentsData = JSON.parse(fs.readFileSync(localEnPath, "utf8"));
      }
    }

    if (shopRes.ok && enStudentsData) {
      const enByNorm = new Map(
        Object.entries({
          arisu: 10015,
          shirokoriding: 10024,
          shunkid: 10025,
          nerubunnygirl: 10026,
          karinbunnygirl: 10027,
          asunabunnygirl: 10028,
          utahacheerleader: 10051,
          akanebunnygirl: 20019,
          yuukasportswear: 10053,
          marisportswear: 10054,
          hasumisportswear: 16011,
          hasumitrack: 16011,
          arisumaid: 10066,
          tokibunnygirl: 10067,
          kotoricheerleader: 10076,
          harunasportswear: 20030,
          harecamping: 10085,
          kotamacamping: 10084,
          hoshinobattle: 10098,
          shirokoterror: 10100,
          mariidol: 10105,
          sakurakoidol: 10106,
          yuukapajama: 10108,
          noapajama: 10109,
          asunaschooluniform: 10112,
          neruschooluniform: 10111,
          makicamping: 20042,
          riobattle: 10133,
          himaribattle: 20054,
          arisubattle: 10134,
          yuzubattle: 20055,
          eimibattle: 10136,
          koyukipajama: 20056,
          akaneschooluniform: 20057,
        })
      );
      for (const s of Object.values(enStudentsData)) {
        if (s?.Name) enByNorm.set(String(s.Name).toLowerCase().replace(/[^a-z0-9]/g, ""), s.Id);
        if (s?.PathName) enByNorm.set(String(s.PathName).toLowerCase().replace(/[^a-z0-9]/g, ""), s.Id);
      }

      const shopJson = await shopRes.json();
      const pages = Object.values(shopJson?.query?.pages || {});
      const wikitext = pages[0]?.revisions?.[0]?.slots?.main?.["*"] || "";
      const sections = wikitext.split(/(?===[^=]+==)/);
      const unmatched = [];

      for (const sec of sections) {
        const header = sec.split("\n")[0] || "";
        const isTotal = /Total Assault/i.test(header);
        const isGrand = /Grand Assault/i.test(header);
        const isPvp = /Tactical Challenge/i.test(header);
        const isJfd = /Joint Firing Drill/i.test(header);
        const isExpert = /Expert Permit/i.test(header);
        if (!isTotal && !isGrand && !isPvp && !isJfd && !isExpert) continue;

        const rows = sec.split(/\n\|-/);
        for (const row of rows) {
          if (!row.includes("Eleph")) continue;
          const m = row.match(/\[\[([^\]|]+)\|([^\]]*Eleph[^\]]*)\]\]/);
          if (!m) continue;
          const wikiName = m[1].trim();
          const norm = wikiName.toLowerCase().replace(/[^a-z0-9]/g, "");
          const sid = enByNorm.get(norm);
          if (!sid) {
            unmatched.push(`${header.trim()} :: ${wikiName}`);
            continue;
          }
          const coins = [...row.matchAll(/\{\{ItemCard\|([^|}]+)/g)].map((x) => x[1].trim());
          if (isTotal) {
            if (coins.includes("Rare Raid Coin")) addShopLabel(sid, "レア総力戦コイン");
            if (coins.includes("Raid Coin") || !coins.includes("Rare Raid Coin")) addShopLabel(sid, "総力戦コイン");
          } else if (isGrand) {
            if (coins.includes("Rare Elimination Raid Coin")) addShopLabel(sid, "レア大決戦コイン");
            if (coins.includes("Elimination Raid Coin") || !coins.includes("Rare Elimination Raid Coin")) {
              addShopLabel(sid, "大決戦コイン");
            }
          } else if (isPvp) {
            addShopLabel(sid, "戦術対抗戦コイン");
          } else if (isJfd) {
            addShopLabel(sid, "合同火力演習コイン");
          } else if (isExpert) {
            addShopLabel(sid, "熟達証書");
          }
        }
      }
      if (unmatched.length > 0) {
        console.warn("Unmatched Shop Eleph entries:", unmatched);
      }
    } else {
      console.warn(`Warning: failed to fetch Shop wikitext (${shopRes.status})`);
    }

    // Mirror primary dual-mode IDs if secondary isn't separately listed
    for (const [primaryId, secondaryId] of [
      [10098, 10099],
      [10143, 10144],
    ]) {
      if (hardStagesById.has(primaryId) && !hardStagesById.has(secondaryId)) {
        hardStagesById.set(secondaryId, hardStagesById.get(primaryId));
      }
      if (shopsById.has(primaryId) && !shopsById.has(secondaryId)) {
        shopsById.set(secondaryId, shopsById.get(primaryId));
      }
    }

    const SHOP_ORDER = [
      "総力戦コイン",
      "レア総力戦コイン",
      "大決戦コイン",
      "レア大決戦コイン",
      "戦術対抗戦コイン",
      "合同火力演習コイン",
      "熟達証書",
    ];
    for (const entry of catalog) {
      const stMap = hardStagesById.get(entry.id);
      if (stMap && stMap.size > 0) {
        entry.hardStages = Array.from(stMap.values())
          .sort((a, b) => a.area - b.area || a.stage - b.stage)
          .map((x) => x.code);
      }
      const shSet = shopsById.get(entry.id);
      if (shSet && shSet.size > 0) {
        entry.shops = Array.from(shSet).sort((a, b) => SHOP_ORDER.indexOf(a) - SHOP_ORDER.indexOf(b));
      }
    }
    console.log(
      `Enriched Eleph sources: ${hardStagesById.size} Hard stage students, ${shopsById.size} Shop exchange students`
    );
  } catch (err) {
    console.warn("Warning: Eleph source enrichment failed:", err?.message || err);
  }

  // Sort by defaultOrder ascending
  catalog.sort((a, b) => a.defaultOrder - b.defaultOrder);

  const equipCats = ["Hat", "Gloves", "Shoes", "Bag", "Badge", "Hairpin", "Charm", "Watch", "Necklace"];
  const eqStatsOut = Object.fromEntries(equipCats.map((c) => [c, {}]));
  const eqEntries = Array.isArray(eqRaw) ? eqRaw : Object.values(eqRaw || {});
  for (const e of eqEntries) {
    const cat = e?.Category;
    const tier = Number(e?.Tier || 0);
    if (cat && eqStatsOut[cat] && tier >= 1 && Array.isArray(e.StatType) && e.StatType.length > 0) {
      eqStatsOut[cat][String(tier)] = {
        statTypes: e.StatType,
        statValues: (e.StatValue || []).map((v) => (Array.isArray(v) ? v[1] ?? v[0] ?? 0 : v)),
      };
    }
  }
  const eqOutPath = path.join("src", "lib", "equipmentStatsData.json");
  fs.writeFileSync(eqOutPath, JSON.stringify(eqStatsOut), "utf8");
  console.log(`Wrote equipment stats table to ${eqOutPath}`);

  const publicDir = path.join("public", "data");
  fs.mkdirSync(publicDir, { recursive: true });
  const publicOutPath = path.join(publicDir, "studentsCatalog.json");
  fs.writeFileSync(publicOutPath, JSON.stringify(catalog), "utf8");
  const idxRes = writeStudentsIndex(catalog, publicDir);
  const miniCatalog = catalog.map(({ id, name, school, isLimitedCode, availability, hardStages, shops }) => ({
    id,
    name,
    school,
    isLimitedCode,
    availability,
    ...(hardStages?.length ? { hardStages } : {}),
    ...(shops?.length ? { shops } : {}),
  }));
  const miniOutPath = path.join("src", "lib", "studentsMiniCatalog.json");
  fs.writeFileSync(miniOutPath, JSON.stringify(miniCatalog), "utf8");
  console.log(`Wrote ${catalog.length} students to ${publicOutPath} (${(fs.statSync(publicOutPath).size / 1024).toFixed(1)} KB), ${idxRes.indexPath} (${(idxRes.sizeBytes / 1024).toFixed(1)} KB) & ${miniOutPath} (${(fs.statSync(miniOutPath).size / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

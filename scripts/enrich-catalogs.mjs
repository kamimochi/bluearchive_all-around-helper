import fs from "fs";

// 1. BGM カタログの並び順修正（#-3〜#-1 等の負数・null を最下層へ移動 ＆ [[ ]] の除去）
const bgmCatalog = JSON.parse(fs.readFileSync("src/lib/bgmCatalog.json", "utf8"));
for (const t of bgmCatalog.tracks) {
  if (typeof t.title === "string") {
    t.title = t.title.replace(/^\[\[|\]\]$/g, "").trim();
  }
}
for (const entry of Object.values(bgmCatalog.byBgmId || {})) {
  if (entry && typeof entry.title === "string") {
    entry.title = entry.title.replace(/^\[\[|\]\]$/g, "").trim();
  }
}
bgmCatalog.tracks.sort((a, b) => {
  const aPos = typeof a.trackNo === "number" && a.trackNo > 0;
  const bPos = typeof b.trackNo === "number" && b.trackNo > 0;
  if (aPos && !bPos) return -1;
  if (!aPos && bPos) return 1;
  if (aPos && bPos) return a.trackNo - b.trackNo;
  // 両方とも負数または null の場合：#-1, #-2, #-3 の順で末尾に配置
  const aNum = typeof a.trackNo === "number" ? Math.abs(a.trackNo) : 9999;
  const bNum = typeof b.trackNo === "number" ? Math.abs(b.trackNo) : 9999;
  if (aNum !== bNum) return aNum - bNum;
  return String(a.title).localeCompare(String(b.title), "ja");
});
fs.writeFileSync("src/lib/bgmCatalog.json", JSON.stringify(bgmCatalog));
console.log(
  "Updated bgmCatalog.json! First 3 tracks:",
  bgmCatalog.tracks.slice(0, 3).map((t) => `#${t.trackNo} ${t.title}`),
  "Last 5 tracks:",
  bgmCatalog.tracks.slice(-5).map((t) => `#${t.trackNo} ${t.title}`)
);

// 2. イベントカタログの文字化け修正 ＆ 詳細メタデータ（形式・ミニゲーム・配布生徒・学園・開催年）付与
const loc = await fetch("https://schaledb.com/data/jp/localization.min.json").then((r) =>
  r.json()
);
const evs = JSON.parse(fs.readFileSync("tools_work/events.min.json", "utf8"));
const items = JSON.parse(fs.readFileSync("tools_work/items.min.json", "utf8"));
const students = JSON.parse(fs.readFileSync("tools_work/jp_tables/students.min.json", "utf8"));
const epIndex = JSON.parse(fs.readFileSync("public/data/eventsEpisodeIndex.json", "utf8"));
const eventsCatalog = JSON.parse(fs.readFileSync("src/lib/eventsCatalog.json", "utf8"));

// 生徒ID -> 学園名（日本語）マップ
const SCHOOL_JP_MAP = {
  Abydos: "アビドス",
  Gehenna: "ゲヘナ",
  Trinity: "トリニティ",
  Millennium: "ミレニアム",
  Hyakkiyako: "百鬼夜行",
  Shanhaijing: "山海経",
  RedWinter: "レッドウィンター",
  Valkyrie: "ヴァルキューレ",
  SRT: "SRT",
  Arius: "アリウス",
  Highlander: "ハイランダー",
  WildHunt: "ワイルドハント",
  ETC: "その他",
};

const studentSchoolById = new Map();
for (const s of Object.values(students)) {
  const jpSchool = SCHOOL_JP_MAP[s.School] || loc.School?.[s.School] || s.School;
  if (jpSchool && jpSchool !== "その他") {
    studentSchoolById.set(Number(s.Id), jpSchool);
  }
}

// 各イベントの配布生徒マッピング（ステージドロップ + 既知の配布生徒一覧で完全網羅）
const KNOWN_WELFARE_BY_SCHALE_ID = {
  802: { id: 26006, name: "ノドカ" },
  803: { id: 16005, name: "ツルギ（水着）" },
  804: { id: 16006, name: "イズミ（水着）" },
  807: { id: 26007, name: "アヤネ（水着）" }, // 807はミク、814がアヤネ水着（後でステージ報酬からも自動補完）
  808: { id: 16007, name: "トモエ" },
  810: { id: 16008, name: "フブキ" },
  811: { id: 16008, name: "フブキ" },
  813: { id: 16009, name: "ミチル" },
  814: { id: 26007, name: "アヤネ（水着）" },
  815: { id: 26008, name: "シズコ（水着）" },
  817: { id: 16010, name: "ヒビキ（応援団）" },
  818: { id: 16011, name: "ハスミ（体操服）" },
  820: { id: 16012, name: "ジュンコ（正月）" },
  825: { id: 26009, name: "ユズ（メイド）" },
  827: { id: 26010, name: "ミユ（水着）" },
  828: { id: 16013, name: "コハル（水着）" },
  831: { id: 26011, name: "佐天涙子" },
  833: { id: 16014, name: "イブキ" },
  836: { id: 16015, name: "アイリ（バンド）" },
  837: { id: 26012, name: "キリノ（水着）" },
  838: { id: 26013, name: "アツコ（水着）" },
  841: { id: 16016, name: "ミネ（アイドル）" },
  843: { id: 26014, name: "カリン（制服）" },
  846: { id: 16017, name: "アオバ" },
  847: { id: 26015, name: "イチカ（水着）" },
  848: { id: 26016, name: "チアキ（水着）" },
  851: { id: 16018, name: "ラブ" },
  854: { id: 16019, name: "トキ（臨戦）" },
  857: { id: 16020, name: "オトギ" },
  862: { id: 26017, name: "ラナ" },
};
delete KNOWN_WELFARE_BY_SCHALE_ID[807];

// 各イベントのステージ特徴・ドロップアイテム抽出
const stageFeaturesById = {};
for (const ev of eventsCatalog) {
  stageFeaturesById[ev.schaleId] = {
    hasHexa: false,
    hasField: false,
    hasConquest: evs.ConquestMaps.some((m) => m.EventId === ev.schaleId),
    hasPoint: false,
    seasonTags: new Set(),
    welfare: KNOWN_WELFARE_BY_SCHALE_ID[ev.schaleId] || null,
  };
}

for (const st of Object.values(evs.Stages)) {
  const f = stageFeaturesById[st.EventId];
  if (!f) continue;
  if (st.HexaMap) f.hasHexa = true;
  if (st.Field) f.hasField = true;
  for (const r of st.Rewards || []) {
    if (r.Id === 80000 || r.Id === 80020 || items[r.Id]?.Name === "イベントPt") {
      f.hasPoint = true;
    }
    const it = items[r.Id];
    const m = String(it?.Icon || "").match(/_(s\d+)$/);
    if (m) f.seasonTags.add(m[1]);
    const stu = students[r.Id];
    if (!f.welfare && stu && Array.isArray(stu.IsLimited) && stu.IsLimited[0] === 2) {
      f.welfare = { id: Number(stu.Id), name: stu.Name };
    }
  }
}

// シーズンタグ (_s4 等) に紐づく全イベントアイテムの説明文からギミックを判定
const itemsBySeasonTag = {};
for (const it of Object.values(items)) {
  const m = String(it.Icon || "").match(/_(s\d+)$/);
  if (m) {
    if (!itemsBySeasonTag[m[1]]) itemsBySeasonTag[m[1]] = [];
    itemsBySeasonTag[m[1]].push(it);
  }
}

// 既知の主要イベント形式マッピング（アイテム説明文＋ゲーム内ギミック完全対応）
const BOX_GACHA_EVENTS = new Set([802, 804, 808, 814, 819, 825, 831, 836, 840, 844, 846, 850, 856, 860]);
const CARD_SHOP_EVENTS = new Set([806, 812, 813, 826, 829, 835, 842, 849, 859]);
const DICE_RACE_EVENTS = new Set([818, 827, 838, 847, 861, 864]);
const FORTUNE_EVENTS = new Set([809, 820, 839]);
const TREASURE_EVENTS = new Set([828, 834, 848]);
const CONQUEST_EVENTS = new Set([815, 822]);
const WORLD_RAID_EVENTS = new Set([811, 814, 821, 823, 854]);
const MINIGAME_EVENTS = new Set([
  803, // 夏空のウィッシュリスト
  804, // ヒナ委員長のなつやすみっ！（リズムゲーム）
  807, // 初音ミクのスペシャルライブ（リズムゲーム）
  818, // Get Set, Go！
  825, // 白亜の予告状（メイドゲーム）
  827, // RABBIT小隊と消えたエビの謎
  828, // 隠されし遺産を求めて（SRPGミニゲーム）
  833, // 陽ひらくたちの小夜曲（フィールド＆ピアノ）
  836, // -ive aLIVE!（バンド育成ミニゲーム）
  837, // Sheside Outside
  838, // アリウス夏（屋台ミニゲーム）
  841, // Serenade Promenade（アイドル育成）
  842, // 秘密のミッドナイトパーティー（カードバトル）
  843, // Code:BOX（フィールド探索）
  845, // プレイボール！
  847, // 百ヨリ出ズル一輪ノ
  848, // 夏空のやくそく
  851, // 魔法少女ヘヴィキャリバー
  852, // 冬空の文芸復興
  854, // 鋼鉄大陸攻略戦
  855, // ゲーム開発部のお掃除大作戦！
  862, // It's our Engine!
]);

// タイトルの手動補正（文字化け防止・正式名称統一）
const TITLE_OVERRIDES = {
  701: {
    name: "特殊作戦・デカグラマトン編",
    fullTitle: "特殊作戦・デカグラマトン編",
  },
  821: {
    name: "虚妄のサンクトゥム攻略戦",
    fullTitle: "最終編 2章 虚妄のサンクトゥム攻略戦",
  },
  822: {
    name: "アトラ・ハシースの箱舟占領戦",
    fullTitle: "最終編 3章 アトラ・ハシースの箱舟占領戦",
  },
  823: {
    name: "プレナパテス決戦",
    fullTitle: "最終編 4章 プレナパテス決戦",
  },
  854: {
    name: "鋼鉄大陸攻略戦",
    fullTitle: "鋼鉄大陸攻略戦",
  },
  855: {
    name: "ゲーム開発部のお掃除大作戦！",
    fullTitle: "ゲーム開発部のお掃除大作戦！",
  },
  857: {
    name: "ロア追跡作戦（第1弾）",
    fullTitle: "特殊作戦：ロア追跡作戦（第1弾）",
  },
  858: {
    name: "ロア追跡作戦（第2弾）",
    fullTitle: "特殊作戦：ロア追跡作戦（第2弾）",
  },
  860: {
    name: "出航！万魔船　マコト議長の華麗なる避暑",
    fullTitle: "出航！万魔殿 ～マコト総統の華麗なる日常～",
  },
  863: {
    name: "ロア追跡作戦（第3弾）",
    fullTitle: "特殊作戦：ロア追跡作戦（第3弾）",
  },
};

const SCHOOL_EXCLUSIONS = {
  803: ["ゲヘナ"],
  805: ["ヴァルキューレ"],
  808: ["ゲヘナ"],
  821: ["*"],
  822: ["*"],
  823: ["*"],
  824: ["*"],
  837: ["トリニティ"],
  845: ["トリニティ"],
  846: ["ゲヘナ"],
  852: ["トリニティ"],
  853: ["アリウス"],
  862: ["ゲヘナ", "トリニティ"],
};

for (const ev of eventsCatalog) {
  const sid = ev.schaleId;
  const locName = loc.EventName?.[String(sid)];
  if (TITLE_OVERRIDES[sid]) {
    ev.name = TITLE_OVERRIDES[sid].name;
    ev.fullTitle = TITLE_OVERRIDES[sid].fullTitle;
  } else if (locName) {
    ev.name = locName;
    if (!ev.fullTitle || ev.fullTitle.includes("?")) {
      ev.fullTitle = locName;
    }
  }

  const f = stageFeaturesById[sid];
  const eps = epIndex[String(sid)] || [];
  const hasAfterword = eps.some((e) => e.ch === "後日談");
  const hasMinigameStory = eps.some((e) => e.ch === "ミニゲームストーリー");

  // アイテム説明文からも自動補完
  const seasonItems = [...(f?.seasonTags || [])].flatMap(
    (tag) => itemsBySeasonTag[tag] || []
  );
  const seasonDesc = seasonItems.map((i) => `${i.Name} ${i.Desc || ""}`).join(" ");

  const mechanics = new Set();
  if (ev.kind === "event") mechanics.add("ショップ交換");
  if (f?.hasPoint || /イベントPt/.test(seasonDesc)) mechanics.add("ポイント報酬");
  if (BOX_GACHA_EVENTS.has(sid) || /ボックスガチャ|抽選ボックス/.test(seasonDesc)) {
    mechanics.add("ボックスガチャ");
  }
  if (CARD_SHOP_EVENTS.has(sid) || /カードめくり|カードをシャッフル/.test(seasonDesc)) {
    mechanics.add("カードめくり");
  }
  if (DICE_RACE_EVENTS.has(sid) || /サイコロ|ダイス/.test(seasonDesc)) {
    mechanics.add("サイコロラン");
  }
  if (FORTUNE_EVENTS.has(sid) || /おみくじ|運勢/.test(seasonDesc)) {
    mechanics.add("おみくじ");
  }
  if (TREASURE_EVENTS.has(sid) || /宝探し|トレジャー/.test(seasonDesc)) {
    mechanics.add("トレジャー");
  }
  if (CONQUEST_EVENTS.has(sid) || f?.hasConquest) {
    mechanics.add("占領戦");
  }
  if (WORLD_RAID_EVENTS.has(sid)) {
    mechanics.add("連合作戦・レイド");
  }
  if (MINIGAME_EVENTS.has(sid) || hasMinigameStory) {
    mechanics.add("ミニゲーム");
  }
  if (f?.hasField) {
    mechanics.add("フィールド探索");
  }
  if (f?.hasHexa) {
    mechanics.add("集中指揮（パズル）");
  }

  // 登場生徒から学園一覧を抽出
  const schoolCounts = new Map();
  for (const ep of eps) {
    for (const [, cid] of ep.c || []) {
      const sch = studentSchoolById.get(Number(cid));
      if (sch) schoolCounts.set(sch, (schoolCounts.get(sch) || 0) + 1);
    }
  }
  const schools = [...schoolCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([s]) => s);

  const openYear =
    ev.openJp && ev.openJp > 0 && ev.openJp < 4000000000
      ? new Date(ev.openJp * 1000).getFullYear()
      : 2026;

  ev.mechanics = [...mechanics];
  if (sid === 807) {
    ev.bgImageUrl = "https://static.wikitide.net/bluearchivewiki/3/3b/BG_Stage.jpg";
  }
  if (sid === 847 || sid === 862) {
    ev.welfareStudent = null;
  } else if (sid === 848) {
    ev.welfareStudent = { id: 26015, name: "イチカ（水着）" };
  } else if (sid === 860) {
    ev.welfareStudent = { id: 26016, name: "チアキ（水着）" };
  } else if (sid === 864) {
    ev.welfareStudent = { id: 26017, name: "ラナ" };
  } else {
    ev.welfareStudent = f?.welfare || null;
  }
  ev.schools = schools;
  const excl = SCHOOL_EXCLUSIONS[sid];
  if (!excl) {
    ev.searchableSchools = [...schools];
  } else if (excl.includes("*")) {
    ev.searchableSchools = [];
  } else {
    ev.searchableSchools = schools.filter((s) => !excl.includes(s));
  }
  ev.hasAfterword = hasAfterword;
  ev.hasMinigameStory = hasMinigameStory;
  ev.releaseYear = openYear;
  ev.episodeCount = eps.length;
}

fs.writeFileSync("src/lib/eventsCatalog.json", JSON.stringify(eventsCatalog));
console.log("Successfully enriched src/lib/eventsCatalog.json!");
console.log(
  "Check 857, 858, 863:",
  eventsCatalog
    .filter((e) => [857, 858, 863].includes(e.schaleId))
    .map((e) => `${e.schaleId}: ${e.name} / ${e.fullTitle}`)
);

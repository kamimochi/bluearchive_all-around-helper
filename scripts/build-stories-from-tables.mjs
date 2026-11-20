import fs from "fs";
import path from "path";
import zlib from "zlib";
import { writeStoryIndexAndShards } from "./lib/storyShards.mjs";
import {
  convertScenarioRowsToBlocks,
  buildMomoTalkBlocksForSchedule,
  buildCharacterNameLookup,
  buildEventStoryEpisodesForDef,
} from "../src/lib/officialImporter.js";
import {
  MAIN_STORY_HIERARCHY,
  EVENT_STORY_CATALOG,
  MINI_STORY_NAMES,
  GROUP_STORY_NAMES,
} from "../src/lib/storyCatalog.ts";

const TABLES_DIR = path.join(process.cwd(), "tools_work", "jp_tables");
const STORIES_JSON_PATH = path.join(process.cwd(), "data", "stories.json");
const STUDENTS_CSV_PATH = path.join(process.cwd(), "data", "students.csv");
const STATUS_MSG_PATH = path.join(process.cwd(), "src", "lib", "charProfileStatusMessages.json");
const STATUS_MSG_MAP = fs.existsSync(STATUS_MSG_PATH)
  ? JSON.parse(fs.readFileSync(STATUS_MSG_PATH, "utf8"))
  : {};

console.log("Loading JP tables & data/students.csv...");

const charNamesList = JSON.parse(
  fs.readFileSync(path.join(TABLES_DIR, "ScenarioCharacterNameExcel.json"), "utf8")
).data_list;

const charNameMap = buildCharacterNameLookup(charNamesList);

const bgmList = JSON.parse(
  fs.readFileSync(path.join(TABLES_DIR, "BGMExcel.json"), "utf8")
).data_list;
const bgmMap = new Map(bgmList.map((b) => [b.id, b]));

const bgNameList = JSON.parse(
  fs.readFileSync(path.join(TABLES_DIR, "ScenarioBGNameExcel.json"), "utf8")
).data_list;
const bgNameMap = new Map(bgNameList.map((b) => [b.name, b]));

const localizeList = JSON.parse(
  fs.readFileSync(path.join(TABLES_DIR, "LocalizeExcel.json"), "utf8")
).data_list;
const localizeMap = new Map(localizeList.map((l) => [l.key, l.jp || l.kr]));

const favorSchedules = JSON.parse(
  fs.readFileSync(path.join(TABLES_DIR, "AcademyFavorScheduleExcel.json"), "utf8")
).data_list;

const momoRows = JSON.parse(
  fs.readFileSync(path.join(TABLES_DIR, "AcademyMessangerExcel.json"), "utf8")
).data_list;

const modes = JSON.parse(
  fs.readFileSync(path.join(TABLES_DIR, "ScenarioModeExcel.json"), "utf8")
).data_list;

console.log("Indexing ScenarioScriptExcel_0, _1, _2 ...");
const scriptRowsByGroup = new Map();
for (const idx of [0, 1, 2]) {
  const file = path.join(TABLES_DIR, `ScenarioScriptExcel_${idx}.json`);
  if (!fs.existsSync(file)) continue;
  const list = JSON.parse(fs.readFileSync(file, "utf8")).data_list;
  for (const row of list) {
    if (!scriptRowsByGroup.has(row.group_id)) {
      scriptRowsByGroup.set(row.group_id, []);
    }
    scriptRowsByGroup.get(row.group_id).push(row);
  }
}
console.log(`Indexed ${scriptRowsByGroup.size} scenario groups.`);

// 公式丸アイコン（SchaleDB）を使用
const AVATAR_BY_CHAR_ID = {};

// CSV（名前,ID,部活名）をパース
const csvRaw = fs.readFileSync(STUDENTS_CSV_PATH, "utf8");
const csvLines = csvRaw
  .split(/\r?\n/)
  .slice(1)
  .filter((l) => l.trim().length > 0);

const csvStudents = [];
for (const line of csvLines) {
  const parts = line.split(",");
  const name = (parts[0] || "").trim();
  const charId = Number((parts[1] || "").trim());
  const affiliation = (parts[2] || "").trim();
  if (!name || Number.isNaN(charId)) continue;
  csvStudents.push({
    charId,
    name,
    affiliation,
    avatarUrl:
      AVATAR_BY_CHAR_ID[charId] || `https://schaledb.com/images/student/icon/${charId}.webp`,
  });
}

// 絆ストーリー・キャラクター一覧をデフォルトであいうえお順（五十音順）にソート
csvStudents.sort((a, b) => a.name.localeCompare(b.name, "ja"));

console.log(`Loaded ${csvStudents.length} students from data/students.csv (sorted in Gojuon order).`);

// characters 配列を構築（システム用 ??? / アロナ + CSV全278名）
const characters = [
  {
    id: "c-unknown",
    speaker: "???",
    affiliation: "",
    avatarUrl: "",
    statusMessage: "",
  },
  {
    id: "c-arona",
    speaker: "アロナ",
    affiliation: "シッテムの箱",
    avatarUrl: "",
    statusMessage: "先生、お仕事の時間ですよ！",
  },
  ...csvStudents.map((st) => ({
    id: `c-${st.charId}`,
    charId: st.charId,
    speaker: st.name,
    affiliation: st.affiliation,
    avatarUrl: st.avatarUrl,
    statusMessage: STATUS_MSG_MAP[String(st.charId)] || "",
  })),
];

const episodes = [];
const nowIso = new Date().toISOString();

// ============================================================================
// 1. メインストーリー全章（第1部 / 最終編 / 第2部 全パート・全編・全章）
// ============================================================================
let mainCount = 0;
for (const part of MAIN_STORY_HIERARCHY) {
  for (const vol of part.volumes) {
    for (const ch of vol.chapters) {
      const chapterModes = modes
        .filter(
          (m) =>
            m.mode_type === ch.modeType &&
            m.sub_type === ch.subType &&
            m.volume_id === ch.volumeId &&
            m.chapter_id === ch.chapterId &&
            m.front_scenario_group_id?.length > 0
        )
        .sort((a, b) => a.episode_id - b.episode_id);

      for (const m of chapterModes) {
        const epId = `main-m${ch.modeType}-s${ch.subType}-v${ch.volumeId}-c${ch.chapterId}-e${m.episode_id}`;
        const frontRows = [];
        for (const gid of m.front_scenario_group_id || []) {
          frontRows.push(...(scriptRowsByGroup.get(gid) || []));
        }
        if (frontRows.length === 0) continue;

        const frontConverted = convertScenarioRowsToBlocks(
          frontRows,
          charNameMap,
          bgmMap,
          bgNameMap,
          `${epId}-f`
        );

        const blocks = [...frontConverted.blocks];

        if (m.back_scenario_group_id && m.back_scenario_group_id.length > 0) {
          const backRows = [];
          for (const gid of m.back_scenario_group_id) {
            backRows.push(...(scriptRowsByGroup.get(gid) || []));
          }
          if (backRows.length > 0) {
            const backConverted = convertScenarioRowsToBlocks(
              backRows,
              charNameMap,
              bgmMap,
              bgNameMap,
              `${epId}-b`
            );
            if (backConverted.blocks.length > 0) {
              blocks.push({
                id: `${epId}-battle-div`,
                type: "divider",
                label: "⚔️ 戦闘パート終了後",
              });
              blocks.push(...backConverted.blocks);
            }
          }
        }

        const isPrologue = ch.modeType === 6;
        const epNum =
          frontConverted.episodeNumber ||
          (isPrologue ? `プロローグ (${m.episode_id})` : `第${m.episode_id}話`);
        const epTitle =
          frontConverted.episodeTitle ||
          (isPrologue ? `プロローグ（${m.episode_id}）` : `エピソード ${m.episode_id}`);

        episodes.push({
          id: epId,
          category: "main",
          part: part.partTitle,
          volume: vol.volumeTitle,
          chapter: ch.chapterTitle,
          episodeNumber: epNum,
          title: epTitle,
          summary: `${part.partTitle} / ${vol.volumeTitle} / ${ch.chapterTitle}`,
          updatedAt: nowIso,
          blocks,
        });
        mainCount++;
      }
    }
  }
}
console.log(`Built ${mainCount} Main Story episodes.`);

// ============================================================================
// 2. イベントストーリー全56イベント（本編・後日談・ミニゲームストーリー）
// ============================================================================
let eventCount = 0;
for (const evDef of EVENT_STORY_CATALOG) {
  const evEps = buildEventStoryEpisodesForDef(
    evDef,
    scriptRowsByGroup,
    charNameMap,
    bgmMap,
    bgNameMap
  );
  episodes.push(...evEps);
  eventCount += evEps.length;
}
console.log(`Built ${eventCount} Event Story episodes.`);

// ============================================================================
// 3. ミニストーリー全編
// ============================================================================
let miniCount = 0;
for (const [volIdStr, volTitle] of Object.entries(MINI_STORY_NAMES)) {
  const volId = Number(volIdStr);
  const miniModes = modes
    .filter(
      (m) =>
        m.mode_type === 4 &&
        m.sub_type === 1 &&
        m.volume_id === volId &&
        m.front_scenario_group_id?.length > 0
    )
    .sort((a, b) => a.episode_id - b.episode_id);

  for (const m of miniModes) {
    const epId = `mini-v${volId}-e${m.episode_id}`;
    const rows = [];
    for (const gid of m.front_scenario_group_id || []) {
      rows.push(...(scriptRowsByGroup.get(gid) || []));
    }
    if (rows.length === 0) continue;
    const converted = convertScenarioRowsToBlocks(rows, charNameMap, bgmMap, bgNameMap, epId);
    episodes.push({
      id: epId,
      category: "mini",
      volume: volTitle,
      chapter: "ミニストーリー",
      episodeNumber: converted.episodeNumber || `第${m.episode_id}話`,
      title: converted.episodeTitle || `${volTitle} (${m.episode_id})`,
      summary: `ミニストーリー：${volTitle}`,
      updatedAt: nowIso,
      blocks: converted.blocks,
    });
    miniCount++;
  }
}
console.log(`Built ${miniCount} Mini Story episodes.`);

// ============================================================================
// 4. グループストーリー全編
// ============================================================================
let groupCount = 0;
for (const [volIdStr, clubTitle] of Object.entries(GROUP_STORY_NAMES)) {
  const volId = Number(volIdStr);
  const gModes = modes
    .filter(
      (m) =>
        m.mode_type === 2 &&
        m.sub_type === 1 &&
        m.volume_id === volId &&
        m.front_scenario_group_id?.length > 0
    )
    .sort((a, b) => a.episode_id - b.episode_id);

  for (const m of gModes) {
    const epId = `group-v${volId}-e${m.episode_id}`;
    const rows = [];
    for (const gid of m.front_scenario_group_id || []) {
      rows.push(...(scriptRowsByGroup.get(gid) || []));
    }
    if (rows.length === 0) continue;
    const converted = convertScenarioRowsToBlocks(rows, charNameMap, bgmMap, bgNameMap, epId);
    episodes.push({
      id: epId,
      category: "group",
      volume: clubTitle,
      chapter: "グループストーリー",
      episodeNumber: converted.episodeNumber || `第${m.episode_id}話`,
      title: converted.episodeTitle || `${clubTitle} (${m.episode_id})`,
      summary: `グループストーリー：${clubTitle}`,
      updatedAt: nowIso,
      blocks: converted.blocks,
    });
    groupCount++;
  }
}
console.log(`Built ${groupCount} Group Story episodes.`);

// ============================================================================
// 5. CSV全278生徒の絆ストーリー ＆ MomoTalk をID（charId）で完全紐付け
// ============================================================================
let bondEpisodeCount = 0;
for (const st of csvStudents) {
  const stFavorList = favorSchedules
    .filter((f) => f.character_id === st.charId)
    .sort((a, b) => a.order_in_group - b.order_in_group);
  const stMomoRows = momoRows.filter((m) => m.character_id === st.charId);

  let latestStatusMsg = "";

  for (let idx = 0; idx < stFavorList.length; idx++) {
    const fav = stFavorList[idx];
    const prevFav = idx > 0 ? stFavorList[idx - 1] : null;
    const epNumStr = `第${idx + 1}話 (絆ランク${fav.favor_rank})`;
    const locTitle = localizeMap.get(fav.localize_scenario_id) || `絆エピソード ${idx + 1}`;

    const { preMomoBlock, postMomoBlock } = buildMomoTalkBlocksForSchedule(
      st.name,
      st.avatarUrl,
      fav.id,
      prevFav?.id || 0,
      stMomoRows,
      locTitle,
      st.charId
    );

    if (preMomoBlock?.statusMessage && !latestStatusMsg) {
      latestStatusMsg = preMomoBlock.statusMessage;
    }

    const scriptRows = scriptRowsByGroup.get(fav.scenario_sript_group_id) || [];
    const epId = `bond-${st.charId}-ep${idx + 1}`;
    const converted = convertScenarioRowsToBlocks(
      scriptRows,
      charNameMap,
      bgmMap,
      bgNameMap,
      epId
    );

    const blocks = [];
    if (preMomoBlock) {
      blocks.push(preMomoBlock);
    }
    if (converted.blocks.length > 0) {
      blocks.push({
        id: `div-bond-${fav.id}`,
        type: "divider",
        label: `💖 絆ストーリー本編：${converted.episodeTitle || locTitle}`,
      });
      blocks.push(...converted.blocks);
    }
    if (postMomoBlock) {
      blocks.push({
        id: `div-postmomo-${fav.id}`,
        type: "divider",
        label: `🍑 第${idx + 1}話 後日談 MomoTalk`,
      });
      blocks.push(postMomoBlock);
    }

    episodes.push({
      id: epId,
      category: "bond",
      charId: st.charId,
      volume: st.name,
      chapter: st.affiliation ? `絆ストーリー（${st.affiliation}）` : "絆ストーリー",
      episodeNumber: epNumStr,
      title: converted.episodeTitle || locTitle,
      summary: `${st.name}（ID:${st.charId}）のMomoTalkと絆ストーリー第${idx + 1}話`,
      updatedAt: nowIso,
      blocks,
    });
    bondEpisodeCount++;
  }

  // キャラクタープリセットの一言メッセージに反映
  if (latestStatusMsg) {
    const cObj = characters.find((c) => c.charId === st.charId);
    if (cObj) cObj.statusMessage = latestStatusMsg;
  }
}
console.log(`Built ${bondEpisodeCount} Bond Story episodes.`);

const currentDb = fs.existsSync(STORIES_JSON_PATH)
  ? JSON.parse(fs.readFileSync(STORIES_JSON_PATH, "utf8"))
  : { passcode: process.env.BA_PASSCODE || "", assets: [] };

const generatedIds = new Set(episodes.map((e) => e.id));

const updatedDb = {
  passcode: currentDb.passcode || process.env.BA_PASSCODE || "",
  characters,
  assets: [
    {
      id: "bgm-midsummer-cat",
      kind: "bgm",
      title: "Midsummer cat",
      src: "/assets/bgm/Theme_09.ogg",
      duration: "2:18",
    },
    {
      id: "bgm-theme-50",
      kind: "bgm",
      title: "alkaloid_station (Theme 50)",
      src: "/assets/bgm/Theme_50.ogg",
      duration: "1:52",
    },
    ...(currentDb.assets || []).filter(
      (a) => a.id !== "bgm-midsummer-cat" && a.id !== "bgm-theme-50"
    ),
  ],
  episodes: [
    ...episodes,
    // ユーザーが独自に追加したエピソードがあれば保持
    ...(currentDb.episodes || []).filter(
      (e) =>
        !generatedIds.has(e.id) &&
        !/^(main|event|mini|group|bond)-/.test(e.id)
    ),
  ],
};

const jsonStr = JSON.stringify(updatedDb);
fs.writeFileSync(STORIES_JSON_PATH, jsonStr, "utf8");
const gzBuf = zlib.gzipSync(Buffer.from(jsonStr, "utf8"), { level: 9 });
fs.writeFileSync(path.join(process.cwd(), "data", "stories.json.gz"), gzBuf);
writeStoryIndexAndShards(updatedDb);
console.log(
  `Successfully built data/stories.json! Total Episodes: ${updatedDb.episodes.length} (Raw: ${(
    Buffer.byteLength(jsonStr) /
    1024 /
    1024
  ).toFixed(2)} MB, Gzipped: ${(gzBuf.length / 1024 / 1024).toFixed(2)} MB)`
);

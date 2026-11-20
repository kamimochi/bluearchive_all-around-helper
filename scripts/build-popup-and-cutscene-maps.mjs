import fs from "fs";
import path from "path";
import crypto from "crypto";
import { buildCharacterNameLookup } from "../src/lib/officialImporter.js";

function md5Hex(str) {
  return crypto.createHash("md5").update(str).digest("hex");
}

function getWikiFileUrlNode(fileName) {
  const clean = String(fileName || "").trim().replace(/\s+/g, "_");
  const h = md5Hex(clean);
  return `https://static.wikitide.net/bluearchivewiki/${h[0]}/${h.slice(0, 2)}/${encodeURIComponent(clean)}`;
}

async function fetchWikiImagesByPrefix(prefix) {
  const names = [];
  let cont = "";
  while (true) {
    const url =
      `https://bluearchive.wiki/w/api.php?action=query&list=allimages&aiprefix=${encodeURIComponent(prefix)}&ailimit=500&format=json` +
      (cont ? `&aicontinue=${encodeURIComponent(cont)}` : "");
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Wiki API failed for ${prefix}: ${res.status}`);
    const data = await res.json();
    for (const item of data.query?.allimages || []) {
      if (item?.name) names.push(item.name);
    }
    if (data.continue?.aicontinue) {
      cont = data.continue.aicontinue;
    } else {
      break;
    }
  }
  return names;
}

const TIMELINE_META_MAP = {
  "ScCutScene/ScCutScene_13000_01": {
    title: "SDバトル演出：ホシノ vs ヒナ 激戦（前半）",
    description: "列車制御室・砂漠での小鳥遊ホシノと空崎ヒナの直接対決カットシーン",
  },
  "ScCutScene/ScCutScene_13000_02": {
    title: "SDバトル演出：ホシノ vs ヒナ 激戦（後半）",
    description: "盾を構え応戦するホシノと圧倒的火力を放つヒナのリアルタイムSD戦闘演出",
  },
  "ScCutScene/ScCutScene_13000_03": {
    title: "SDバトル演出：対策委員会 突破戦",
    description: "アビドス対策委員会による包囲網突破のSD戦闘カットシーン",
  },
  "ScCutScene/ScCutScene_13000_04": {
    title: "SDバトル演出：アビドス決戦（１）",
    description: "対策委員会メンバー総力戦のSDモーション演出",
  },
  "ScCutScene/ScCutScene_13000_05": {
    title: "SDバトル演出：アビドス決戦（２）",
    description: "クライマックス戦闘のSDモーション演出",
  },
  "ScCutScene/ScCutScene_52000_01": {
    title: "SDバトル演出：百花繚乱 決戦（１）",
    description: "百花繚乱紛争調停委員会によるSDモーション戦闘カットシーン",
  },
  "ScCutScene/ScCutScene_52000_03": {
    title: "SDバトル演出：百花繚乱 決戦（２）",
    description: "百花繚乱クライマックスのSDモーション戦闘カットシーン",
  },
  "ScCutScene/ScCutScene_90002000_01": {
    title: "SDバトル演出：特殊作戦 カットシーン（１）",
    description: "特殊作戦フィールドのリアルタイムSD演出",
  },
  "ScCutScene/ScCutScene_90002000_02": {
    title: "SDバトル演出：特殊作戦 カットシーン（２）",
    description: "特殊作戦クライマックスのリアルタイムSD演出",
  },
};

function extractSpeakersFromRow(row, charNameLookup) {
  const out = [];
  const sc = row.script_kr || "";
  for (const line of sc.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith("#na;")) {
      const sp = trimmed.split(";")[1]?.trim();
      if (sp) out.push(sp);
    } else if (/^[1-5];/.test(trimmed)) {
      const sp = trimmed.split(";")[1]?.trim();
      if (sp) out.push(sp);
    }
  }
  const logMatch = (row.text_jp || "").match(/\[log=([^\]]+)\]/i);
  if (logMatch?.[1]) out.push(logMatch[1].trim());

  const resolvedNames = [];
  for (const raw of out) {
    const res = charNameLookup.resolve(raw);
    const nameJp = (res?.name_jp || "").trim();
    if (
      nameJp &&
      nameJp !== "地の文" &&
      nameJp !== "???" &&
      nameJp !== "？？？" &&
      nameJp !== "先生"
    ) {
      resolvedNames.push(nameJp);
    }
  }
  return resolvedNames;
}

async function main() {
  console.log("1. Fetching WikiTide Popup*, Event01_*, Event03_*, Event04_*, BG_CS_PV* image lists...");
  const [popups, ev01, ev03, ev04, bgCsPv, videoExcelRes] = await Promise.all([
    fetchWikiImagesByPrefix("Popup"),
    fetchWikiImagesByPrefix("Event01_"),
    fetchWikiImagesByPrefix("Event03_"),
    fetchWikiImagesByPrefix("Event04_"),
    fetchWikiImagesByPrefix("BG_CS_PV"),
    fetch("https://raw.githubusercontent.com/arisu-archive/bluearchive-data/japan/ExcelDB/VideoExcel.json").then((r) =>
      r.json()
    ),
  ]);

  const popupImageMap = {};
  for (const fileName of [...popups, ...ev01, ...ev03, ...ev04]) {
    if (!/\.(png|jpg|jpeg|webp)$/i.test(fileName)) continue;
    const baseKey = fileName.replace(/\.(png|jpg|jpeg|webp)$/i, "").toLowerCase();
    if (popupImageMap[baseKey] && fileName.endsWith(".PNG")) continue;
    popupImageMap[baseKey] = {
      fileName,
      url: getWikiFileUrlNode(fileName),
    };
  }

  const wikiPvStills = [];
  const seenPvIds = new Set();
  for (const fileName of bgCsPv) {
    if (!/\.(jpg|jpeg|png|webp)$/i.test(fileName)) continue;
    const id = fileName.replace(/\.(jpg|jpeg|png|webp)$/i, "");
    if (seenPvIds.has(id)) continue;
    seenPvIds.add(id);
    wikiPvStills.push({
      id,
      fileName,
      url: getWikiFileUrlNode(fileName),
    });
  }

  fs.writeFileSync("src/lib/popupImageMap.json", JSON.stringify(popupImageMap, null, 2), "utf8");
  fs.writeFileSync("src/lib/wikiPvStills.json", JSON.stringify(wikiPvStills, null, 2), "utf8");
  console.log(
    `Wrote src/lib/popupImageMap.json (${Object.keys(popupImageMap).length} popups) and src/lib/wikiPvStills.json (${wikiPvStills.length} PV stills).`
  );

  console.log("2. Building cutsceneCatalog.json from ScenarioScriptExcel_0..2 & VideoExcel...");
  const videoList = videoExcelRes.DataList || videoExcelRes.data_list || videoExcelRes;
  const videoById = new Map(videoList.map((v) => [String(v.id), v]));

  const tablesDir = path.join(process.cwd(), "tools_work", "jp_tables");
  const charNamesList = JSON.parse(
    fs.readFileSync(path.join(tablesDir, "ScenarioCharacterNameExcel.json"), "utf8")
  ).data_list;
  const charNameLookup = buildCharacterNameLookup(charNamesList);

  const bgNameList = JSON.parse(
    fs.readFileSync(path.join(tablesDir, "ScenarioBGNameExcel.json"), "utf8")
  ).data_list;
  const bgNameMap = new Map(bgNameList.map((b) => [b.name, b]));

  const studentIdByName = new Map();
  const csvLines = fs
    .readFileSync(path.join(process.cwd(), "data", "students.csv"), "utf8")
    .split(/\r?\n/)
    .slice(1)
    .filter((l) => l.trim());
  for (const line of csvLines) {
    const [name, idStr] = line.split(",");
    const cid = Number((idStr || "").trim());
    const cleanName = (name || "").trim();
    if (cleanName && !Number.isNaN(cid)) {
      studentIdByName.set(cleanName, cid);
      const base = cleanName.replace(/[（(].*?[）)]/g, "").trim();
      if (base && !studentIdByName.has(base)) {
        studentIdByName.set(base, cid);
      }
    }
  }

  const rowsByGroup = new Map();
  for (const idx of [0, 1, 2]) {
    const list = JSON.parse(
      fs.readFileSync(path.join(tablesDir, `ScenarioScriptExcel_${idx}.json`), "utf8")
    ).data_list;
    for (const row of list) {
      if (!rowsByGroup.has(row.group_id)) rowsByGroup.set(row.group_id, []);
      rowsByGroup.get(row.group_id).push(row);
    }
  }

  const IGNORED_BG = new Set(["BG_Black", "BG_White", "BG_Null", "BG_Transparent", "BG_Dummy"]);
  const cutsceneCatalog = {};

  const collectSurroundingMeta = (rows, centerIdx) => {
    const seSet = new Set();
    const keyframeSet = new Set();
    const participantMap = new Map();

    const start = Math.max(0, centerIdx - 12);
    const end = Math.min(rows.length - 1, centerIdx + 12);
    for (let k = start; k <= end; k++) {
      const r = rows[k];
      if (r.sound && r.sound.trim()) {
        seSet.add(r.sound.trim());
      }
      if (r.bg_name && bgNameMap.has(r.bg_name)) {
        const bgInfo = bgNameMap.get(r.bg_name);
        if (bgInfo && bgInfo.bg_type === 1 && bgInfo.bg_file_name) {
          const bgBase = String(bgInfo.bg_file_name).split("/").pop() || "";
          if (bgBase && !IGNORED_BG.has(bgBase)) {
            keyframeSet.add(getWikiFileUrlNode(`${bgBase}.jpg`));
          }
        }
      }
      for (const spName of extractSpeakersFromRow(r, charNameLookup)) {
        const base = spName.replace(/[（(].*?[）)]/g, "").trim();
        const cid = studentIdByName.get(spName) || studentIdByName.get(base);
        const key = cid ? `id-${cid}` : `name-${base}`;
        if (!participantMap.has(key)) {
          participantMap.set(key, {
            name: base || spName,
            ...(cid ? { charId: cid } : {}),
          });
        }
      }
    }

    return {
      seList: Array.from(seSet).slice(0, 6),
      keyframes: Array.from(keyframeSet).slice(0, 3),
      participants: Array.from(participantMap.values()).slice(0, 5),
    };
  };

  for (const [gid, rows] of rowsByGroup.entries()) {
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const sc = `${r.script_kr || ""}\n${r.text_jp || ""}`;

      for (const m of sc.matchAll(/#timeline(?:NS)?;([^\n\r;]+)/gi)) {
        const cutsceneId = m[1].trim();
        const meta = collectSurroundingMeta(rows, i);
        const preset = TIMELINE_META_MAP[cutsceneId] || {
          title: `SDバトル演出 (${cutsceneId.split("/").pop()})`,
          description: "ゲーム内リアルタイムSDモーション演出パート",
        };
        const entry = {
          cutsceneKind: "timeline",
          cutsceneId,
          subKind: "battle_sd",
          title: preset.title,
          description: preset.description,
          ...meta,
        };
        cutsceneCatalog[`${gid}::${cutsceneId}`] = entry;
        if (!cutsceneCatalog[cutsceneId]) cutsceneCatalog[cutsceneId] = entry;
      }

      for (const m of sc.matchAll(/#(video(?:ns2)?);([^\n\r;]+)/gi)) {
        const cutsceneId = m[2].trim();
        const vInfo = videoById.get(cutsceneId);
        const videoPath = vInfo?.video_path?.[0] || "";
        const meta = collectSurroundingMeta(rows, i);

        let subKind = "pv";
        let title = "オープニング / イベントPV演出";
        let description = videoPath
          ? `映像アセット: ${videoPath}`
          : `イベント・プロローグ映像 (#${cutsceneId})`;

        if (videoPath.includes("_SC_Video")) {
          subKind = "sc";
          title = "スペシャル戦闘・イベントカットシーン映像";
          description = `特別アニメーション演出 (${videoPath.split("/").pop()})`;
        } else if (videoPath.includes("_MV_Video")) {
          subKind = "mv";
          title = "クライマックス挿入歌ムービー (MV)";
          description = `ボーカル楽曲・スペシャルアニメーション演出 (${videoPath.split("/").pop()})`;
        } else if (videoPath.includes("_ED_Video")) {
          subKind = "ed";
          title = "エンディングムービー (ED)";
          description = `エンディングスタッフロール＆特別演出 (${videoPath.split("/").pop()})`;
        } else if (videoPath.includes("_PV_Video")) {
          subKind = "pv";
          title = "メインストーリー PVムービー";
          description = `ストーリーPVアニメーション (${videoPath.split("/").pop()})`;
        }

        const entry = {
          cutsceneKind: "video",
          cutsceneId,
          subKind,
          title,
          description,
          ...(videoPath ? { videoPath } : {}),
          ...meta,
        };
        cutsceneCatalog[`${gid}::${cutsceneId}`] = entry;
        if (!cutsceneCatalog[cutsceneId]) cutsceneCatalog[cutsceneId] = entry;
      }
    }
  }

  fs.writeFileSync("src/lib/cutsceneCatalog.json", JSON.stringify(cutsceneCatalog, null, 2), "utf8");
  console.log(`Wrote src/lib/cutsceneCatalog.json (${Object.keys(cutsceneCatalog).length} keys).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

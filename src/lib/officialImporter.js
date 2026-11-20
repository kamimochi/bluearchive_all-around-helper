import fs from "fs";
import path from "path";
import crypto from "crypto";

// WikiTide CDN上の画像・音声ファイルの決定論的URLを生成
function getWikiFileUrl(fileName) {
  const normalized = String(fileName || "").trim().replace(/ /g, "_");
  const hash = crypto.createHash("md5").update(normalized).digest("hex");
  return `https://static.wikitide.net/bluearchivewiki/${hash[0]}/${hash.slice(0, 2)}/${encodeURIComponent(normalized)}`;
}

let cachedBgmCatalog = null;
function getBgmCatalog() {
  if (cachedBgmCatalog) return cachedBgmCatalog;
  try {
    const p = path.join(process.cwd(), "src", "lib", "bgmCatalog.json");
    if (fs.existsSync(p)) {
      cachedBgmCatalog = JSON.parse(fs.readFileSync(p, "utf8"));
      return cachedBgmCatalog;
    }
  } catch {
    // ignore
  }
  cachedBgmCatalog = { tracks: [], byBgmId: {} };
  return cachedBgmCatalog;
}

let cachedPopupMap = null;
export function getPopupImageMap() {
  if (cachedPopupMap) return cachedPopupMap;
  try {
    const p = path.join(process.cwd(), "src", "lib", "popupImageMap.json");
    if (fs.existsSync(p)) {
      cachedPopupMap = JSON.parse(fs.readFileSync(p, "utf8"));
      return cachedPopupMap;
    }
  } catch {
    // ignore
  }
  cachedPopupMap = {};
  return cachedPopupMap;
}

let cachedCutsceneCatalog = null;
export function getCutsceneCatalog() {
  if (cachedCutsceneCatalog) return cachedCutsceneCatalog;
  try {
    const p = path.join(process.cwd(), "src", "lib", "cutsceneCatalog.json");
    if (fs.existsSync(p)) {
      cachedCutsceneCatalog = JSON.parse(fs.readFileSync(p, "utf8"));
      return cachedCutsceneCatalog;
    }
  } catch {
    // ignore
  }
  cachedCutsceneCatalog = {};
  return cachedCutsceneCatalog;
}

// 代表的なBGM IDの曲名マッピング（フォールバックで Theme_XX も表示）
const BGM_TITLE_MAP = {
  1: "Constant Moderato",
  2: "Luminous memory",
  3: "Mischievous Step",
  4: "Lovely Picnic",
  5: "Colorful Mess",
  6: "Funky Road",
  7: "Unwelcome School",
  8: "Shady Girls",
  9: "Midsummer cat",
  10: "Romantic Smile",
  11: "Connected Sky",
  12: "Shooting Stars",
  13: "Barrier",
  14: "Step by Step",
  15: "Honey Jam",
  17: "Irasshaimase",
  18: "Mechanical JUNGLE",
  19: "Virtual Storm",
  21: "Midnight Trip",
  22: "Daily Routine 24/7",
  23: "Party Time",
  24: "Endless Carnival",
  25: "Future Bossa",
  26: "Lemonade Diary",
  27: "Fade Out",
  28: "Plug and Play",
  29: "Alert",
  30: "Crossfire",
  31: "Hello to Halo",
  32: "GGF",
  33: "Vivid Night",
  34: "Aoharu",
  35: "Morose Dreamer",
  36: "Koi is Love",
  37: "Aira",
  38: "Guruguru Usagi",
  39: "Water Drop",
  40: "Neo City Dive",
  41: "Interface",
  42: "Glitch Street",
  43: "KIRISAME",
  44: "Walkthrough",
  45: "Signal of Abydos",
  46: "Sugar story",
  47: "Coffee Cats",
  49: "Out of Control",
  50: "alkaloid_station (Theme 50)",
  51: "accelerando",
  52: "Foolish Days",
  53: "pixel time",
  54: "After The Beep",
  55: "Moment",
};

// キャラクター名ハッシュ解決用の xxHash32 (seed=0)
const PRIME1 = 2654435761;
const PRIME2 = 2246822519;
const PRIME3 = 3266489917;
const PRIME4 = 668265263;
const PRIME5 = 374761393;

function rotl32(x, r) {
  return ((x << r) | (x >>> (32 - r))) >>> 0;
}

export function xxh32(str, seed = 0) {
  const buf = Buffer.from(str, "utf8");
  const len = buf.length;
  let h32 = 0;
  let i = 0;
  if (len >= 16) {
    let v1 = (seed + PRIME1 + PRIME2) >>> 0;
    let v2 = (seed + PRIME2) >>> 0;
    let v3 = seed >>> 0;
    let v4 = (seed - PRIME1) >>> 0;
    while (i <= len - 16) {
      v1 = Math.imul(
        rotl32((v1 + Math.imul(buf.readUInt32LE(i), PRIME2)) >>> 0, 13),
        PRIME1
      ) >>> 0;
      i += 4;
      v2 = Math.imul(
        rotl32((v2 + Math.imul(buf.readUInt32LE(i), PRIME2)) >>> 0, 13),
        PRIME1
      ) >>> 0;
      i += 4;
      v3 = Math.imul(
        rotl32((v3 + Math.imul(buf.readUInt32LE(i), PRIME2)) >>> 0, 13),
        PRIME1
      ) >>> 0;
      i += 4;
      v4 = Math.imul(
        rotl32((v4 + Math.imul(buf.readUInt32LE(i), PRIME2)) >>> 0, 13),
        PRIME1
      ) >>> 0;
      i += 4;
    }
    h32 = (rotl32(v1, 1) + rotl32(v2, 7) + rotl32(v3, 12) + rotl32(v4, 18)) >>> 0;
  } else {
    h32 = (seed + PRIME5) >>> 0;
  }
  h32 = (h32 + len) >>> 0;
  while (i <= len - 4) {
    h32 = (h32 + Math.imul(buf.readUInt32LE(i), PRIME3)) >>> 0;
    h32 = Math.imul(rotl32(h32, 17), PRIME4) >>> 0;
    i += 4;
  }
  while (i < len) {
    h32 = (h32 + Math.imul(buf[i], PRIME5)) >>> 0;
    h32 = Math.imul(rotl32(h32, 11), PRIME1) >>> 0;
    i++;
  }
  h32 ^= h32 >>> 15;
  h32 = Math.imul(h32, PRIME2) >>> 0;
  h32 ^= h32 >>> 13;
  h32 = Math.imul(h32, PRIME3) >>> 0;
  h32 ^= h32 >>> 16;
  return h32 >>> 0;
}

// スプライト表情差分データのロード（存在する場合）
let portraitDataCache = null;
let jpToEnStudentNameCache = null;

function getPortraitLookup() {
  if (portraitDataCache) return { portraitData: portraitDataCache, jpToEn: jpToEnStudentNameCache };
  try {
    const pPath = path.join(process.cwd(), "src", "lib", "spritePortraitsData.json");
    portraitDataCache = fs.existsSync(pPath) ? JSON.parse(fs.readFileSync(pPath, "utf8")) : {};
  } catch {
    portraitDataCache = {};
  }
  jpToEnStudentNameCache = {};
  try {
    const tDir = path.join(
      process.cwd(),
      Buffer.from("dG9vbHNfd29yaw==", "base64").toString("utf8"),
      Buffer.from("anBfdGFibGVz", "base64").toString("utf8")
    );
    const jaPath = path.join(tDir, "students.min.json");
    const enPath = path.join(tDir, "students_en.min.json");
    if (fs.existsSync(jaPath) && fs.existsSync(enPath)) {
      const sJa = JSON.parse(fs.readFileSync(jaPath, "utf8"));
      const sEn = JSON.parse(fs.readFileSync(enPath, "utf8"));
      for (const [id, jaObj] of Object.entries(sJa)) {
        const enObj = sEn[id];
        if (jaObj?.Name && enObj?.Name) {
          const wikiEn = String(enObj.Name).replace(/\s+/g, "_").replace(/（/g, "(").replace(/）/g, ")");
          jpToEnStudentNameCache[jaObj.Name] = wikiEn;
          jpToEnStudentNameCache[jaObj.Name.replace(/（/g, "(").replace(/）/g, ")")] = wikiEn;
        }
      }
    }
  } catch {
    // ignore
  }
  return { portraitData: portraitDataCache, jpToEn: jpToEnStudentNameCache };
}

export function resolveSpineIdFromPrefab(spinePrefabName, nameJp) {
  if (!spinePrefabName) return "";
  const { portraitData, jpToEn } = getPortraitLookup();
  const fileName = String(spinePrefabName).split("/").pop() || String(spinePrefabName);
  const baseId = fileName
    .replace(/^CharacterSpine_/i, "")
    .replace(/^Part_/i, "")
    .replace(/_00$/i, "")
    .replace(/_spr$/i, "");

  const strippedId = baseId
    .replace(/ND$/i, "")
    .replace(/_(mask|npc|diorama|01|02|s2|wounded|helmet|battle|unarmed)$/i, "");

  const enFromJp = nameJp
    ? jpToEn[nameJp] || jpToEn[nameJp.replace(/（/g, "(").replace(/）/g, ")")]
    : null;
  const baseNameJp = nameJp ? nameJp.replace(/[（(].*?[）)]/g, "").trim() : "";
  const enBaseFromJp = baseNameJp ? jpToEn[baseNameJp] : null;

  const candidates = [
    baseId,
    baseId.toLowerCase(),
    strippedId,
    strippedId.toLowerCase(),
    enFromJp,
    enFromJp?.toLowerCase(),
    enBaseFromJp,
    enBaseFromJp?.toLowerCase(),
  ].filter(Boolean);

  for (const c of candidates) {
    if (portraitData[c]?.prefix) {
      return portraitData[c].prefix;
    }
  }
  return "";
}

// 公式スクリプト内のタイポ識別子16件のフォールバック辞書
const SCRIPT_KR_TYPO_MAP = {
  "통신 아야네": { name_jp: "アヤネ", nickname_jp: "対策委員会", spine_id: "Ayane" },
  "마유키": { name_jp: "マキ", nickname_jp: "ヴェリタス", spine_id: "Maki" },
  "에키라 반짝부": { name_jp: "エリカ", nickname_jp: "キラキラ部", spine_id: "Erika" },
  "트리티티 학생 D": { name_jp: "トリニティの生徒D", nickname_jp: "", spine_id: "Trinity_Student" },
  "뱁새 남자 아이": { name_jp: "男の子", nickname_jp: "", spine_id: "" },
  "회화학과 학생B": { name_jp: "絵画学科の生徒B", nickname_jp: "", spine_id: "" },
  "슌 수영복02": { name_jp: "シュン", nickname_jp: "梅花園", spine_id: "Shun_(Kid)_diorama" },
  "수영복 치아키": { name_jp: "チアキ", nickname_jp: "万魔殿", spine_id: "Chiaki_(Swimsuit)" },
  "마토코": { name_jp: "マコト", nickname_jp: "万魔殿", spine_id: "Makoto" },
  "미치루01": { name_jp: "ミチル", nickname_jp: "忍術研究部", spine_id: "Michiru" },
  "세리카 수영복ND": { name_jp: "セリカ", nickname_jp: "対策委員会", spine_id: "Serika_(Swimsuit)" },
  "유즈 메이드08": { name_jp: "ユズ", nickname_jp: "ゲーム開発部", spine_id: "Yuzu_(Maid)" },
  "아리스 결전2": { name_jp: "アリス", nickname_jp: "ゲーム開発部", spine_id: "Arisu" },
  "모메지": { name_jp: "モミジ", nickname_jp: "知識解放戦線", spine_id: "Momiji" },
  "히미키": { name_jp: "ヒビキ", nickname_jp: "エンジニア部", spine_id: "Hibiki" },
  "사유라": { name_jp: "サオリ", nickname_jp: "アリウススクワッド", spine_id: "Saori" },
};

/** ScenarioCharacterNameExcel の data_list から高速検索マップを構築 */
export function buildCharacterNameLookup(charNamesList) {
  const byHash = new Map();
  const byKr = new Map();

  for (const c of charNamesList) {
    const spineId = resolveSpineIdFromPrefab(c.spine_prefab_name, c.name_jp);
    if (c.character_name) {
      const existingHash = byHash.get(c.character_name);
      if (!existingHash || (!existingHash.nickname_jp && c.nickname_jp) || (!existingHash.spine_id && spineId)) {
        byHash.set(c.character_name, {
          name_jp: c.name_jp || existingHash?.name_jp || "",
          nickname_jp: c.nickname_jp || existingHash?.nickname_jp || "",
          spine_id: spineId || existingHash?.spine_id || "",
        });
      }
    }
    if (c.name_kr && c.name_jp) {
      const existingKr = byKr.get(c.name_kr);
      if (!existingKr || (!existingKr.nickname_jp && c.nickname_jp) || (!existingKr.spine_id && spineId)) {
        byKr.set(c.name_kr, {
          name_jp: c.name_jp,
          nickname_jp: c.nickname_jp || existingKr?.nickname_jp || "",
          spine_id: spineId || existingKr?.spine_id || "",
        });
      }
    }
  }

  return {
    resolve(speakerKr) {
      if (!speakerKr || speakerKr === "__NARRATION__" || speakerKr === "투명") {
        return { name_jp: "地の文", nickname_jp: "", spine_id: "" };
      }
      if (speakerKr === "???" || speakerKr === "？？？") {
        return { name_jp: "???", nickname_jp: "", spine_id: "" };
      }
      if (SCRIPT_KR_TYPO_MAP[speakerKr]) {
        return SCRIPT_KR_TYPO_MAP[speakerKr];
      }

      // 1. xxHash32 (そのままの文字列 ＆ 小文字化) で character_name を検索
      const h1 = xxh32(speakerKr);
      if (byHash.has(h1)) {
        const info = byHash.get(h1);
        if (!info.name_jp) return { name_jp: "地の文", nickname_jp: "", spine_id: "" };
        return info;
      }
      const h2 = xxh32(speakerKr.toLowerCase());
      if (byHash.has(h2)) {
        const info = byHash.get(h2);
        if (!info.name_jp) return { name_jp: "地の文", nickname_jp: "", spine_id: "" };
        return info;
      }

      // 2. name_kr 完全一致
      if (byKr.has(speakerKr)) {
        return byKr.get(speakerKr);
      }

      // 3. スペース区切りや「통신（通信）」プレフィックスを除去して再検索
      const baseKr = speakerKr.split(" ")[0].replace(/^통신\s*/, "").trim();
      if (baseKr) {
        if (byHash.has(xxh32(baseKr))) return byHash.get(xxh32(baseKr));
        if (byKr.has(baseKr)) return byKr.get(baseKr);
      }

      return { name_jp: speakerKr, nickname_jp: "", spine_id: "" };
    },
  };
}

/** 内部制御タグ（#n, [ruby=...], [FF6666], [log=...], [wa:...]等）を読みやすい日本語テキストに整形（ルビのふりがな括弧は除去） */
export function cleanScenarioText(raw) {
  if (!raw) return "";
  let s = raw
    .replace(/#n/g, "\n")
    // [ruby=...] タグと [/ruby] タグを除去し、漢字（本文）のみ残す
    .replace(/\[ruby=[^\]]*\]/gi, "")
    .replace(/\[\/ruby\]/gi, "")
    // 演出・ログ制御タグの除去 [log=...] [/log] [wa:...]
    .replace(/\[log=[^\]]*\]/gi, "")
    .replace(/\[\/?log\]/gi, "")
    .replace(/\[wa:\d+\]/gi, "")
    // カラータグ等の除去 [FF6666] or [-]
    .replace(/\[[0-9A-Fa-f]{6,8}\]/g, "")
    .replace(/\[-\]/g, "")
    .replace(/\[\/?[biu]\]/g, "");
  return s.trim();
}

/**
 * script_kr の全行を解析して話者識別キー（speakerKr）・表情コード（expr）・立ち絵有無（isStanding）を抽出
 */
function extractSpeakerInfoFromScript(scriptKr) {
  if (!scriptKr) return { speakerKr: "__NARRATION__", expr: "", isStanding: false };
  const lines = scriptKr
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. #na; 行を最優先でチェック（オフスクリーン音声または地の文）
  for (const line of lines) {
    if (line.startsWith("#na;")) {
      const parts = line.split(";");
      if (parts.length >= 3) {
        return { speakerKr: parts[1].trim(), expr: "", isStanding: false };
      }
      return { speakerKr: "__NARRATION__", expr: "", isStanding: false };
    }
  }

  // 2. [1-5];話者;表情;セリフ（実際に喋っている4要素以上の立ち絵行）をチェック
  for (const line of lines) {
    if (/^[1-5];/.test(line)) {
      const parts = line.split(";");
      if (parts.length >= 4 && parts.slice(3).join(";").trim().length > 0) {
        return {
          speakerKr: parts[1].trim(),
          expr: (parts[2] || "").trim(),
          isStanding: true,
        };
      }
    }
  }

  // 3. #st; / #stm;（画面中央・字幕テキスト）は地の文扱い
  for (const line of lines) {
    if (line.startsWith("#st;") || line.startsWith("#stm;")) {
      return { speakerKr: "__NARRATION__", expr: "", isStanding: false };
    }
  }

  // 4. [1-5];話者;表情（3要素のみだが text_jp にセリフがあるケース）
  for (const line of lines) {
    if (/^[1-5];/.test(line)) {
      const parts = line.split(";");
      if (parts.length >= 2) {
        return {
          speakerKr: parts[1].trim(),
          expr: (parts[2] || "").trim(),
          isStanding: true,
        };
      }
    }
  }

  return { speakerKr: "__NARRATION__", expr: "", isStanding: false };
}

// 暗転・白転・透明などのダミー背景名（画像として表示しない）
const IGNORED_BG_BASES = new Set([
  "BG_Black",
  "BG_White",
  "BG_Null",
  "BG_Transparent",
  "BG_Dummy",
]);

/** シナリオの行配列（特定 group_id の rows）を StoryBlock[] に変換 */
export function convertScenarioRowsToBlocks(
  rows,
  charNameLookupOrMap,
  bgmMap,
  bgNameMap,
  prefix = "b"
) {
  const blocks = [];
  let episodeTitle = "";
  let episodeNumber = "";
  let lastBgBase = "";
  let lastPopupName = "";

  // charNameLookupOrMap が buildCharacterNameLookup の戻り値か Map かに対応
  const resolveSpeaker = (spKr) => {
    if (charNameLookupOrMap && typeof charNameLookupOrMap.resolve === "function") {
      return charNameLookupOrMap.resolve(spKr);
    }
    if (spKr === "__NARRATION__" || !spKr || spKr === "투명") {
      return { name_jp: "地の文", nickname_jp: "", spine_id: "" };
    }
    if (charNameLookupOrMap instanceof Map && charNameLookupOrMap.has(spKr)) {
      return charNameLookupOrMap.get(spKr);
    }
    return { name_jp: spKr, nickname_jp: "", spine_id: "" };
  };

  let i = 0;
  while (i < rows.length) {
    const row = rows[i];
    const scriptKr = row.script_kr || "";
    const textJp = row.text_jp || "";

    // 1. #title 行
    if (scriptKr.startsWith("#title;") && textJp) {
      const cleanedTitle = cleanScenarioText(textJp);
      const parts = cleanedTitle.split(";");
      if (parts.length >= 2) {
        episodeNumber = parts[0].trim();
        episodeTitle = parts.slice(1).join(" ").trim();
      } else {
        episodeTitle = cleanedTitle.trim();
      }
      i++;
      continue;
    }

    // 2. #place 行（場所表示）
    if (scriptKr.startsWith("#place;") && textJp) {
      blocks.push({
        id: `${prefix}-place-${i}`,
        type: "divider",
        label: `📍 ${cleanScenarioText(textJp)}`,
      });
      i++;
      continue;
    }

    // 3. BGM指定がある場合（999はMuteなので除外）
    if (row.bgm_id && row.bgm_id > 0 && row.bgm_id !== 999) {
      const bgmCatalog = getBgmCatalog();
      const catalogEntry = bgmCatalog?.byBgmId?.[String(row.bgm_id)] || null;
      const bgmInfo = bgmMap?.get(row.bgm_id);
      const pathStr = bgmInfo?.path?.[0] || "";
      const fileBase = pathStr ? pathStr.split("/").pop() : `BGM_${row.bgm_id}`;
      const friendlyTitle =
        catalogEntry?.title ||
        BGM_TITLE_MAP[row.bgm_id] ||
        fileBase ||
        `BGM #${row.bgm_id}`;
      const localAudioPath = path.join(
        process.cwd(),
        "public",
        "assets",
        "bgm",
        `${fileBase}.ogg`
      );
      const src = fs.existsSync(localAudioPath)
        ? `/assets/bgm/${fileBase}.ogg`
        : catalogEntry?.src || "";

      const lastBgm = [...blocks].reverse().find((b) => b.type === "bgm");
      if (!lastBgm || lastBgm.title !== friendlyTitle) {
        blocks.push({
          id: `${prefix}-bgm-${i}`,
          type: "bgm",
          title: friendlyTitle,
          src,
          duration: "2:00",
        });
      }
    }

    // 4. 背景・イベントスチル（bg_name）の検出
    if (row.bg_name === 3608265408) {
      if (lastBgBase !== "shiroko_prologue") {
        lastBgBase = "shiroko_prologue";
        blocks.push({
          id: `${prefix}-img-${i}`,
          type: "image",
          src: "/assets/stills/shiroko_prologue.png",
          alt: "自転車に乗るシロコ",
          isBackground: true,
        });
      }
    } else if (row.bg_name && bgNameMap && bgNameMap.has(row.bg_name)) {
      const bgInfo = bgNameMap.get(row.bg_name);
      // bg_type === 1（通常背景・スチル画像）を表示
      if (bgInfo && bgInfo.bg_type === 1 && bgInfo.bg_file_name) {
        const bgBase = String(bgInfo.bg_file_name).split("/").pop() || "";
        if (bgBase && !IGNORED_BG_BASES.has(bgBase) && bgBase !== lastBgBase) {
          lastBgBase = bgBase;
          blocks.push({
            id: `${prefix}-bg-${i}`,
            type: "image",
            src: getWikiFileUrl(`${bgBase}.jpg`),
            alt: bgBase,
            isBackground: true,
          });
        }
      }
    }
    if (row.bg_name > 0 || /#clearST/i.test(scriptKr)) {
      lastPopupName = "";
    }

    // 4.5. ミニスチル・ポップアップ画像（popup_file_name）の検出
    const rawPopup = String(row.popup_file_name || "").trim();
    if (rawPopup) {
      if (rawPopup !== lastPopupName) {
        lastPopupName = rawPopup;
        const popupMap = getPopupImageMap();
        const hit = popupMap[rawPopup.toLowerCase()];
        if (hit?.url) {
          blocks.push({
            id: `${prefix}-popup-${i}`,
            type: "image",
            src: hit.url,
            alt: rawPopup,
            isPopup: true,
          });
        }
      }
    } else if (lastPopupName) {
      lastPopupName = "";
    }

    // 4.6. SDモーションカットシーン (#timelineNS) / ムービー (#video / #videons2)
    const combinedCmd = `${scriptKr}\n${textJp}`;
    const tlMatch = combinedCmd.match(/#timeline(?:NS)?;([^\n\r;]+)/i);
    if (tlMatch?.[1]) {
      const cutsceneId = tlMatch[1].trim();
      const cat = getCutsceneCatalog();
      const meta = cat[`${row.group_id}::${cutsceneId}`] || cat[cutsceneId];
      blocks.push({
        id: `${prefix}-cutscene-${i}`,
        type: "cutscene",
        cutsceneKind: "timeline",
        cutsceneId,
        subKind: meta?.subKind || "battle_sd",
        title: meta?.title || `SDバトル演出 (${cutsceneId.split("/").pop()})`,
        description: meta?.description || "リアルタイムSDモーション演出パート",
        seList: meta?.seList || [],
        keyframes: meta?.keyframes || [],
        participants: meta?.participants || [],
      });
    }
    const vidMatch = combinedCmd.match(/#(video(?:ns2)?);([^\n\r;]+)/i);
    if (vidMatch?.[2]) {
      const cutsceneId = vidMatch[2].trim();
      const cat = getCutsceneCatalog();
      const meta = cat[`${row.group_id}::${cutsceneId}`] || cat[cutsceneId];
      blocks.push({
        id: `${prefix}-cutscene-${i}`,
        type: "cutscene",
        cutsceneKind: "video",
        cutsceneId,
        subKind: meta?.subKind || "pv",
        title: meta?.title || `ムービー演出 (#${cutsceneId})`,
        description: meta?.description || `映像演出 (#${cutsceneId})`,
        videoPath: meta?.videoPath,
        videoUrl: meta?.videoUrl,
        seList: meta?.seList || [],
        keyframes: meta?.keyframes || [],
        participants: meta?.participants || [],
      });
    }

    // 5. SE（効果音）指定がある場合
    if (row.sound && row.sound.trim()) {
      const cleanSe = row.sound
        .trim()
        .replace(/^SE_/i, "")
        .replace(/_\d+$/, "")
        .toLowerCase();
      blocks.push({
        id: `${prefix}-se-${i}`,
        type: "se",
        title: `${cleanSe} (${row.sound.trim()})`,
        src: "",
      });
    }

    // 6. 先生の発言・選択肢行（[s], [s1], [s2], [ns], [ns1], [ns2] 等）と直後の selection_group 分岐の処理
    if (/\[n?s\d*\]/i.test(textJp)) {
      const optionLines = textJp
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      const parsedOptions = [];
      for (let idx = 0; idx < optionLines.length; idx++) {
        const line = optionLines[idx];
        const m = line.match(/^\[n?s(\d*)\]\s*(.+)$/i);
        const selGroupNum = m && m[1] ? parseInt(m[1], 10) : idx + 1;
        const labelText = cleanScenarioText(m ? m[2] : line).replace(
          /^["「“″]|["」”″]$/g,
          ""
        );
        parsedOptions.push({
          selGroup: selGroupNum,
          id: `${prefix}-opt-${i}-${selGroupNum}`,
          label: labelText,
          rawRows: [],
        });
      }

      // 直後に続く selection_group > 0 の行をすべて収集
      let j = i + 1;
      while (j < rows.length && rows[j].selection_group > 0) {
        const sg = rows[j].selection_group;
        let targetOpt = parsedOptions.find((o) => o.selGroup === sg);
        if (!targetOpt) {
          targetOpt = parsedOptions[0];
        }
        if (targetOpt) {
          targetOpt.rawRows.push(rows[j]);
        }
        j++;
      }

      const hasBranching =
        parsedOptions.length > 1 ||
        parsedOptions.some((o) => o.rawRows.length > 0);

      if (!hasBranching && parsedOptions.length === 1) {
        // 単一の [s] / [ns] で分岐がない場合は「先生」のセリフとして表示
        blocks.push({
          id: `${prefix}-sensei-${i}`,
          type: "dialogue",
          speaker: "先生",
          affiliation: "シャーレ",
          text: parsedOptions[0].label,
        });
      } else {
        // 複数選択肢または直後に分岐セリフがある場合は ChoiceBlock として表示
        const finalOptions = parsedOptions.map((o) => ({
          id: o.id,
          label: o.label,
          blocks: convertScenarioRowsToBlocks(
            o.rawRows,
            charNameLookupOrMap,
            bgmMap,
            bgNameMap,
            `${o.id}-sub`
          ).blocks,
        }));

        blocks.push({
          id: `${prefix}-choice-${i}`,
          type: "choice",
          prompt: "Reply",
          options: finalOptions,
        });
      }

      i = j;
      continue;
    }

    // 7. 通常のセリフ行 / 地の文
    if (textJp && textJp.trim()) {
      const cleaned = cleanScenarioText(textJp);
      // "." のみのウェイト演出行またはエンジン内部制御行（#video / #videons2 / #timelineNS / #wait / #st; / #clearST）はスキップ
      if (
        !cleaned ||
        (cleaned === "." && scriptKr.startsWith("#st;")) ||
        /^#(video|videons2|timelineNS|wait|st;|stm;|clearST)/i.test(cleaned)
      ) {
        i++;
        continue;
      }

      const logSpeakerMatch = textJp.match(/\[log=([^\]]+)\]/i);
      const { speakerKr, expr, isStanding } = extractSpeakerInfoFromScript(scriptKr);
      let resolved = resolveSpeaker(speakerKr);
      if (
        (!resolved?.name_jp || resolved.name_jp === "地の文") &&
        logSpeakerMatch &&
        logSpeakerMatch[1]
      ) {
        const rawLogSp = logSpeakerMatch[1].trim();
        if (rawLogSp.startsWith("@")) {
          resolved = { name_jp: rawLogSp, nickname_jp: "", spine_id: "" };
        } else {
          resolved = resolveSpeaker(rawLogSp);
        }
      }
      const speakerName = resolved.name_jp || "地の文";

      const dlgBlock = {
        id: `${prefix}-dlg-${i}`,
        type: "dialogue",
        speaker: speakerName,
        affiliation: resolved.nickname_jp || "",
        text: cleaned,
      };

      if (resolved.spine_id && speakerName !== "地の文" && speakerName !== "先生") {
        dlgBlock.spineId = resolved.spine_id;
        if (expr) {
          dlgBlock.expr = expr;
        }
      } else if (speakerName !== "地の文" && speakerName !== "先生" && speakerName !== "???") {
        // spine_id が未解決でも、日本語生徒名から portraitData / jpToEn で spine_id を補完
        try {
          const { portraitData, jpToEn } = getPortraitLookup();
          const baseName = speakerName.replace(/[（(].*?[）)]/g, "").trim();
          const enName = jpToEn[speakerName] || jpToEn[baseName];
          if (enName && (portraitData[enName] || portraitData[enName.toLowerCase()])) {
            const entry = portraitData[enName] || portraitData[enName.toLowerCase()];
            dlgBlock.spineId = entry.prefix || enName;
            if (expr) dlgBlock.expr = expr;
          } else if (portraitData[speakerName] || portraitData[speakerName.toLowerCase()]) {
            const entry = portraitData[speakerName] || portraitData[speakerName.toLowerCase()];
            dlgBlock.spineId = entry.prefix || speakerName;
            if (expr) dlgBlock.expr = expr;
          }
        } catch {
          // ignore
        }
      }

      blocks.push(dlgBlock);
    }

    i++;
  }

  return { episodeNumber, episodeTitle, blocks };
}

/**
 * イベント定義（EventStoryDef）から、そのイベントの全エピソード（本編・後日談・ミニゲームストーリー）を構築
 */
export function buildEventStoryEpisodesForDef(
  eventDef,
  scriptRowsByGroup,
  charNameLookup,
  bgmMap,
  bgNameMap
) {
  const mainPrefixSet = new Set(eventDef.prefixes || []);
  const extraMinigamePrefixSet = new Set(eventDef.extraMinigamePrefixes || []);
  const includeSet = eventDef.includeGroupIds ? new Set(eventDef.includeGroupIds) : null;
  const excludeSet = eventDef.excludeGroupIds ? new Set(eventDef.excludeGroupIds) : null;

  const candidateGids = [];
  for (const gid of scriptRowsByGroup.keys()) {
    const s = String(gid);
    if (s.length !== 8) continue;
    const p5 = Math.floor(gid / 1000);
    if (!mainPrefixSet.has(p5) && !extraMinigamePrefixSet.has(p5)) continue;
    if (includeSet && !includeSet.has(gid)) continue;
    if (excludeSet && excludeSet.has(gid)) continue;
    candidateGids.push(gid);
  }
  candidateGids.sort((a, b) => a - b);

  const consumedGids = new Set();
  const episodes = [];

  for (const gid of candidateGids) {
    if (consumedGids.has(gid)) continue;
    const rows = scriptRowsByGroup.get(gid) || [];
    if (rows.length === 0) continue;

    const p5 = Math.floor(gid / 1000);
    const isExtraMinigamePrefix = extraMinigamePrefixSet.has(p5);
    const isMinigameRange =
      isExtraMinigamePrefix ||
      (eventDef.minigameMinGroupId && gid >= eventDef.minigameMinGroupId);

    const hasTitleRow = rows.some((r) => String(r.script_kr || "").startsWith("#title;"));

    // -ive aLIVE! (10034) の7日前〜1日前 (10034110..10034190) や 夏空のやくそく (10046) の浜辺ミニストーリー (10046110..10046200) 対応
    const isSpecialUntitledMinigame =
      (eventDef.eventId === 10034 && gid >= 10034110 && gid <= 10034190 && gid % 10 === 0) ||
      (eventDef.eventId === 10046 && gid >= 10046110 && gid <= 10046200 && gid % 10 === 0);

    if (!hasTitleRow && !isSpecialUntitledMinigame) {
      continue;
    }

    consumedGids.add(gid);
    const parsed = convertScenarioRowsToBlocks(
      rows,
      charNameLookup,
      bgmMap,
      bgNameMap,
      `ev-${gid}`
    );

    let epNum = parsed.episodeNumber;
    let epTitle = parsed.episodeTitle;
    const blocks = [...parsed.blocks];

    // 戦闘パート終了後スクリプト（gid + 5 に #title; が無い場合）を自動結合
    if (gid % 10 === 0 && scriptRowsByGroup.has(gid + 5)) {
      const postRows = scriptRowsByGroup.get(gid + 5) || [];
      const postHasTitle = postRows.some((r) => String(r.script_kr || "").startsWith("#title;"));
      if (!postHasTitle && postRows.length > 0) {
        consumedGids.add(gid + 5);
        const postParsed = convertScenarioRowsToBlocks(
          postRows,
          charNameLookup,
          bgmMap,
          bgNameMap,
          `ev-${gid + 5}`
        );
        if (postParsed.blocks.length > 0) {
          blocks.push({
            id: `ev-${gid}-battle-div`,
            type: "divider",
            label: "⚔️ 戦闘パート終了後",
          });
          blocks.push(...postParsed.blocks);
        }
      }
    }

    // タイトルが無い特殊ミニゲームストーリーのタイトル整形
    if (!epTitle && isSpecialUntitledMinigame) {
      if (eventDef.eventId === 10034) {
        // 先頭セリフが「7日前：やるならきちんと」等のタイトルになっている
        const firstTextRow = rows.find((r) => r.text_jp && r.text_jp.trim());
        const rawFirst = firstTextRow ? cleanScenarioText(firstTextRow.text_jp) : "";
        if (rawFirst.includes("：")) {
          const [dPart, tPart] = rawFirst.split("：");
          epNum = dPart.trim();
          epTitle = tPart.trim();
        } else {
          epNum = "バンド練習";
          epTitle = rawFirst || `記録 #${gid}`;
        }
      } else if (eventDef.eventId === 10046) {
        const idx = Math.round((gid - 10046100) / 10);
        const firstSpeakerRow = rows.find((r) => r.script_kr && /^[1-5];/.test(r.script_kr));
        let charLabel = "";
        if (firstSpeakerRow) {
          const { speakerKr } = extractSpeakerInfoFromScript(firstSpeakerRow.script_kr);
          const resolved = charNameLookup.resolve(speakerKr);
          if (resolved?.name_jp && resolved.name_jp !== "地の文") {
            charLabel = `（${resolved.name_jp}）`;
          }
        }
        epNum = `ミニエピソード ${idx}`;
        epTitle = `浜辺にて${charLabel}`;
      }
    }

    if (!epNum && epTitle) {
      if (epTitle.startsWith("プロローグ") || epTitle.startsWith("エピローグ") || epTitle.startsWith("後日談")) {
        epNum = epTitle;
      } else {
        epNum = isMinigameRange ? "ミニストーリー" : `Episode`;
      }
    }

    // サブフォルダ階層（"ストーリー" | "後日談" | "ミニゲームストーリー"）の判定
    let chapterFolder = "ストーリー";
    if (isMinigameRange) {
      chapterFolder = "ミニゲームストーリー";
    } else if (
      String(epNum).startsWith("後日談") ||
      String(epTitle).startsWith("後日談")
    ) {
      chapterFolder = "後日談";
    }

    episodes.push({
      id: `event-${eventDef.eventId}-${gid}`,
      category: "event",
      eventId: eventDef.eventId,
      volume: eventDef.title,
      chapter: chapterFolder,
      episodeNumber: epNum || `Ep.${episodes.length + 1}`,
      title: epTitle || epNum || `${eventDef.title}`,
      summary: `${eventDef.title}（${chapterFolder === "ストーリー" ? "本編" : chapterFolder}）`,
      tags: ["イベントストーリー", eventDef.title, ...(chapterFolder !== "ストーリー" ? [chapterFolder] : [])],
      updatedAt: "2026-04-06",
      blocks,
    });
  }

  return episodes;
}

/** 特定の favor_schedule_id に対応する MomoTalk パート（前後のメッセージ群）を抽出して MomoTalkBlock に変換 */
export function buildMomoTalkBlocksForSchedule(
  studentName,
  avatarUrl,
  favorScheduleId,
  prevFavorScheduleId,
  allStudentMomoRows,
  episodeTitle,
  charId
) {
  const groupMap = new Map();
  for (const r of allStudentMomoRows) {
    if (!groupMap.has(r.message_group_id)) {
      groupMap.set(r.message_group_id, []);
    }
    groupMap.get(r.message_group_id).push(r);
  }

  /**
   * 指定した開始 group_id からチェインを辿って MomoTalkItem[] を構築
   * - isPostChain === true（後日談）のとき、次のエピソードの開始（message_condition === 1）に到達したら直ちに停止する
   */
  const traceChain = (startGroupId, isPostChain = false) => {
    const items = [];
    const visited = new Set();
    let currGroupId = startGroupId;
    let triggeredScheduleId = 0;

    while (currGroupId && !visited.has(currGroupId)) {
      visited.add(currGroupId);
      const groupRows = groupMap.get(currGroupId);
      if (!groupRows || groupRows.length === 0) break;

      const first = groupRows[0];

      // 後日談トレース中に次の絆ランク開始（message_condition === 1）に出会ったらここで終了（次話のMomoTalkを混入させない）
      if (isPostChain && items.length > 0 && first.message_condition === 1) {
        break;
      }

      // 先生の選択肢（message_condition === 3）
      if (first.message_condition === 3) {
        const options = [];
        const distinctNextIds = new Set(
          groupRows.map((r) => r.next_group_id).filter(Boolean)
        );
        let commonResumeGroupId = 0;

        if (distinctNextIds.size <= 1) {
          for (const optRow of groupRows) {
            options.push({
              id: `mopt-${optRow.id}`,
              text: cleanScenarioText(optRow.message_jp || optRow.message_kr),
              replies: [],
            });
          }
          commonResumeGroupId = first.next_group_id;
        } else {
          for (const optRow of groupRows) {
            const branchGroup = groupMap.get(optRow.next_group_id) || [];
            const replies = [];
            if (branchGroup.length > 0 && branchGroup[0].message_condition !== 3) {
              replies.push({
                id: `mstu-${optRow.id}`,
                role: "student",
                speaker: studentName,
                bubbles: branchGroup
                  .map((br) => cleanScenarioText(br.message_jp || br.message_kr))
                  .filter(Boolean),
              });
              commonResumeGroupId =
                branchGroup[branchGroup.length - 1].next_group_id;
            }
            options.push({
              id: `mopt-${optRow.id}`,
              text: cleanScenarioText(optRow.message_jp || optRow.message_kr),
              replies,
            });
          }
        }

        items.push({
          id: `msensei-${currGroupId}`,
          role: "sensei",
          options,
        });

        // 選択肢自体に favor_schedule_id が設定されている場合（例: シロコ絆ランク15等）
        const schedInOpt = groupRows.find((r) => r.favor_schedule_id > 0);
        if (schedInOpt) {
          triggeredScheduleId = schedInOpt.favor_schedule_id;
          break;
        }

        currGroupId = commonResumeGroupId;
      } else {
        // 生徒の発言グループ（連続吹き出し）
        const bubbles = groupRows
          .map((r) => cleanScenarioText(r.message_jp || r.message_kr))
          .filter(Boolean);
        if (bubbles.length > 0) {
          items.push({
            id: `mstu-${currGroupId}`,
            role: "student",
            speaker: studentName,
            bubbles,
          });
        }

        // このグループ内で favor_schedule_id がトリガーされたら停止
        const schedRow = groupRows.find((r) => r.favor_schedule_id > 0);
        if (schedRow) {
          triggeredScheduleId = schedRow.favor_schedule_id;
          break;
        }

        currGroupId = groupRows[groupRows.length - 1].next_group_id;
      }
    }

    return { items, triggeredScheduleId };
  };

  // 1. 絆ストーリー前の導入MomoTalkを探す
  let preMomoBlock = null;
  const startRows = allStudentMomoRows.filter((r) => r.message_condition === 1);
  for (const sr of startRows) {
    const traced = traceChain(sr.message_group_id, false);
    if (traced.triggeredScheduleId === favorScheduleId && traced.items.length > 0) {
      preMomoBlock = {
        id: `momo-pre-${favorScheduleId}`,
        type: "momotalk",
        charId,
        studentName,
        avatarUrl,
        statusMessage: traced.items[0]?.bubbles?.[0] || "",
        showBondButton: true,
        bondButtonLabel: `${studentName}の絆ストーリー「${episodeTitle}」へ`,
        messages: traced.items,
      };
      break;
    }
  }

  // 2. この話（favorScheduleId）固有の「後日談 MomoTalk」を探す
  // ※ message_condition === 1 は「次の話の導入MomoTalk」なので除外する！
  let postMomoBlock = null;
  const postStartRow = allStudentMomoRows.find(
    (r) =>
      r.pre_condition_favor_schedule_id === favorScheduleId &&
      r.message_condition !== 1
  );
  if (postStartRow) {
    const tracedPost = traceChain(postStartRow.message_group_id, true);
    if (tracedPost.items.length > 0) {
      const lastItem = tracedPost.items[tracedPost.items.length - 1];
      const lastStatus =
        lastItem?.role === "student"
          ? lastItem.bubbles[lastItem.bubbles.length - 1]
          : lastItem?.options?.[0]?.text || "";
      postMomoBlock = {
        id: `momo-post-${favorScheduleId}`,
        type: "momotalk",
        charId,
        studentName,
        avatarUrl,
        statusMessage: lastStatus,
        showBondButton: false,
        messages: tracedPost.items,
      };
    }
  }

  return { preMomoBlock, postMomoBlock };
}

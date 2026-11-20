import fs from "fs";
import path from "path";
import zlib from "zlib";
import { writeStoryIndexAndShards } from "./lib/storyShards.mjs";

const TABLES_DIR = path.join(process.cwd(), "tools_work", "jp_tables");
const STORIES_JSON_PATH = path.join(process.cwd(), "data", "stories.json");
const STORIES_GZ_PATH = path.join(process.cwd(), "data", "stories.json.gz");

const popupImageMap = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "src", "lib", "popupImageMap.json"), "utf8")
);
const cutsceneCatalog = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "src", "lib", "cutsceneCatalog.json"), "utf8")
);

const modes = JSON.parse(
  fs.readFileSync(path.join(TABLES_DIR, "ScenarioModeExcel.json"), "utf8")
).data_list;
const favorSchedules = JSON.parse(
  fs.readFileSync(path.join(TABLES_DIR, "AcademyFavorScheduleExcel.json"), "utf8")
).data_list;

const scriptRowsByGroup = new Map();
for (const idx of [0, 1, 2]) {
  const file = path.join(TABLES_DIR, `ScenarioScriptExcel_${idx}.json`);
  if (!fs.existsSync(file)) continue;
  const list = JSON.parse(fs.readFileSync(file, "utf8")).data_list;
  for (const row of list) {
    if (!scriptRowsByGroup.has(row.group_id)) scriptRowsByGroup.set(row.group_id, []);
    scriptRowsByGroup.get(row.group_id).push(row);
  }
}

function getTrailingRowIdx(blockId, segPrefix) {
  if (!blockId || !blockId.startsWith(segPrefix + "-")) return null;
  const rest = blockId.slice(segPrefix.length + 1);
  const m = rest.match(/^(?:place|bgm|img|bg|se|sensei|choice|dlg|popup|cutscene)-(\d+)$/);
  return m ? parseInt(m[1], 10) : null;
}

function cleanOldInjected(blocks, segPrefix) {
  const out = [];
  for (const b of blocks || []) {
    if (
      b.id &&
      (b.id.startsWith(`${segPrefix}-popup-`) || b.id.startsWith(`${segPrefix}-cutscene-`))
    ) {
      continue;
    }
    if (b.type === "choice" && Array.isArray(b.options)) {
      b.options = b.options.map((opt) => ({
        ...opt,
        blocks: cleanOldInjected(opt.blocks || [], `${opt.id}-sub`),
      }));
    }
    out.push(b);
  }
  return out;
}

function spliceByRowIdx(blocks, segPrefix, rowIdx, newBlock) {
  let lastSegBlockPos = -1;
  for (let idx = 0; idx < blocks.length; idx++) {
    const bIdx = getTrailingRowIdx(blocks[idx].id, segPrefix);
    if (bIdx !== null) {
      if (bIdx >= rowIdx) {
        blocks.splice(idx, 0, newBlock);
        return true;
      }
      lastSegBlockPos = idx;
    }
  }
  if (lastSegBlockPos >= 0) {
    blocks.splice(lastSegBlockPos + 1, 0, newBlock);
    return true;
  }
  blocks.push(newBlock);
  return true;
}

function extractBlocksFromRows(rows, segPrefix) {
  const additions = []; // { rowIdx, selectionGroup, optSubPrefix?, optSubIdx?, block }
  let lastPopupName = "";

  // Map option sub-indices for selection_group > 0 rows
  let activeChoiceRowIdx = -1;
  const subCounterByGroup = new Map();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const scriptKr = row.script_kr || "";
    const textJp = row.text_jp || "";
    const sg = row.selection_group || 0;

    if (sg === 0) {
      if (/\[n?s\d*\]/i.test(textJp)) {
        activeChoiceRowIdx = i;
        subCounterByGroup.clear();
      } else {
        activeChoiceRowIdx = -1;
        subCounterByGroup.clear();
      }
    }

    let targetPrefix = segPrefix;
    let targetRowIdx = i;
    let choiceInfo = null;

    if (sg > 0 && activeChoiceRowIdx >= 0) {
      const subIdx = subCounterByGroup.get(sg) || 0;
      subCounterByGroup.set(sg, subIdx + 1);
      const optId = `${segPrefix}-opt-${activeChoiceRowIdx}-${sg}`;
      targetPrefix = `${optId}-sub`;
      targetRowIdx = subIdx;
      choiceInfo = { choiceRowIdx: activeChoiceRowIdx, selGroup: sg, optId };
    }

    if (row.bg_name > 0 || /#clearST/i.test(scriptKr)) {
      lastPopupName = "";
    }

    const rawPopup = String(row.popup_file_name || "").trim();
    if (rawPopup) {
      if (rawPopup !== lastPopupName) {
        lastPopupName = rawPopup;
        const hit = popupImageMap[rawPopup.toLowerCase()];
        if (hit?.url) {
          additions.push({
            targetPrefix,
            targetRowIdx,
            choiceInfo,
            block: {
              id: `${targetPrefix}-popup-${targetRowIdx}`,
              type: "image",
              src: hit.url,
              alt: rawPopup,
              isPopup: true,
            },
          });
        }
      }
    } else if (lastPopupName) {
      lastPopupName = "";
    }

    const combinedCmd = `${scriptKr}\n${textJp}`;
    const tlMatch = combinedCmd.match(/#timeline(?:NS)?;([^\n\r;]+)/i);
    if (tlMatch?.[1]) {
      const cutsceneId = tlMatch[1].trim();
      const meta = cutsceneCatalog[`${row.group_id}::${cutsceneId}`] || cutsceneCatalog[cutsceneId];
      additions.push({
        targetPrefix,
        targetRowIdx,
        choiceInfo,
        block: {
          id: `${targetPrefix}-cutscene-${targetRowIdx}`,
          type: "cutscene",
          cutsceneKind: "timeline",
          cutsceneId,
          subKind: meta?.subKind || "battle_sd",
          title: meta?.title || `SDバトル演出 (${cutsceneId.split("/").pop()})`,
          description: meta?.description || "リアルタイムSDモーション演出パート",
          seList: meta?.seList || [],
          keyframes: meta?.keyframes || [],
          participants: meta?.participants || [],
        },
      });
    }

    const vidMatch = combinedCmd.match(/#(video(?:ns2)?);([^\n\r;]+)/i);
    if (vidMatch?.[2]) {
      const cutsceneId = vidMatch[2].trim();
      const meta = cutsceneCatalog[`${row.group_id}::${cutsceneId}`] || cutsceneCatalog[cutsceneId];
      additions.push({
        targetPrefix,
        targetRowIdx,
        choiceInfo,
        block: {
          id: `${targetPrefix}-cutscene-${targetRowIdx}`,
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
        },
      });
    }
  }

  return additions;
}

function getSegmentsForEpisode(ep) {
  const segments = [];

  if (ep.id.startsWith("main-")) {
    const m = ep.id.match(/^main-m(\d+)-s(\d+)-v(\d+)-c(\d+)-e(\d+)$/);
    if (m) {
      const [, mt, st, vi, ch, ei] = m.map(Number);
      const mode = modes.find(
        (x) =>
          x.mode_type === mt &&
          x.sub_type === st &&
          x.volume_id === vi &&
          x.chapter_id === ch &&
          x.episode_id === ei
      );
      if (mode) {
        if (mode.front_scenario_group_id?.length) {
          const frontRows = mode.front_scenario_group_id.flatMap(
            (gid) => scriptRowsByGroup.get(gid) || []
          );
          if (frontRows.length) segments.push({ prefix: `${ep.id}-f`, rows: frontRows });
        }
        if (mode.back_scenario_group_id?.length) {
          const backRows = mode.back_scenario_group_id.flatMap(
            (gid) => scriptRowsByGroup.get(gid) || []
          );
          if (backRows.length) segments.push({ prefix: `${ep.id}-b`, rows: backRows });
        }
      }
    }
  } else if (ep.id.startsWith("event-")) {
    // Detect distinct ev-<gid>-* prefixes inside ep.blocks
    const gidPrefixes = new Map();
    for (const b of ep.blocks || []) {
      const pm = String(b.id || "").match(/^(ev-(\d+))-/);
      if (pm && !gidPrefixes.has(pm[1])) {
        gidPrefixes.set(pm[1], Number(pm[2]));
      }
    }
    for (const [pref, gid] of gidPrefixes.entries()) {
      const rows = scriptRowsByGroup.get(gid) || [];
      if (rows.length) segments.push({ prefix: pref, rows });
    }
  } else if (ep.id.startsWith("mini-")) {
    const m = ep.id.match(/^mini-v(\d+)-e(\d+)$/);
    if (m) {
      const [, vi, ei] = m.map(Number);
      const mode = modes.find(
        (x) => x.mode_type === 4 && x.sub_type === 1 && x.volume_id === vi && x.episode_id === ei
      );
      if (mode?.front_scenario_group_id?.length) {
        const rows = mode.front_scenario_group_id.flatMap(
          (gid) => scriptRowsByGroup.get(gid) || []
        );
        if (rows.length) segments.push({ prefix: ep.id, rows });
      }
    }
  } else if (ep.id.startsWith("group-")) {
    const m = ep.id.match(/^group-v(\d+)-e(\d+)$/);
    if (m) {
      const [, vi, ei] = m.map(Number);
      const mode = modes.find(
        (x) => x.mode_type === 2 && x.sub_type === 1 && x.volume_id === vi && x.episode_id === ei
      );
      if (mode?.front_scenario_group_id?.length) {
        const rows = mode.front_scenario_group_id.flatMap(
          (gid) => scriptRowsByGroup.get(gid) || []
        );
        if (rows.length) segments.push({ prefix: ep.id, rows });
      }
    }
  } else if (ep.id.startsWith("bond-")) {
    const m = ep.id.match(/^bond-(\d+)-ep(\d+)$/);
    if (m) {
      const cid = Number(m[1]);
      const epIdx = Number(m[2]) - 1;
      const list = favorSchedules
        .filter((f) => f.character_id === cid)
        .sort((a, b) => a.order_in_group - b.order_in_group);
      const fav = list[epIdx];
      if (fav) {
        const rows = scriptRowsByGroup.get(fav.scenario_sript_group_id) || [];
        if (rows.length) segments.push({ prefix: ep.id, rows });
      }
    }
  }

  return segments;
}

function main() {
  console.log("Loading data/stories.json...");
  const db = JSON.parse(fs.readFileSync(STORIES_JSON_PATH, "utf8"));

  let injectedPopups = 0;
  let injectedCutscenes = 0;
  let touchedEpisodes = 0;

  for (const ep of db.episodes || []) {
    const segments = getSegmentsForEpisode(ep);
    if (segments.length === 0) continue;

    let modified = false;
    for (const seg of segments) {
      ep.blocks = cleanOldInjected(ep.blocks, seg.prefix);
      const additions = extractBlocksFromRows(seg.rows, seg.prefix);
      if (additions.length === 0) continue;

      modified = true;
      for (const add of additions) {
        if (add.block.type === "cutscene") injectedCutscenes++;
        else if (add.block.isPopup) injectedPopups++;

        if (add.choiceInfo) {
          const choiceBlock = ep.blocks.find(
            (b) => b.id === `${seg.prefix}-choice-${add.choiceInfo.choiceRowIdx}`
          );
          if (choiceBlock && Array.isArray(choiceBlock.options)) {
            const opt =
              choiceBlock.options.find((o) => o.id === add.choiceInfo.optId) ||
              choiceBlock.options[add.choiceInfo.selGroup - 1] ||
              choiceBlock.options[0];
            if (opt) {
              opt.blocks = opt.blocks || [];
              spliceByRowIdx(opt.blocks, add.targetPrefix, add.targetRowIdx, add.block);
              continue;
            }
          }
        }
        spliceByRowIdx(ep.blocks, seg.prefix, add.targetRowIdx, add.block);
      }
    }
    if (modified) touchedEpisodes++;
  }

  console.log(
    `Injected ${injectedPopups} popup blocks and ${injectedCutscenes} cutscene blocks across ${touchedEpisodes} episodes.`
  );

  const jsonStr = JSON.stringify(db);
  fs.writeFileSync(STORIES_JSON_PATH, jsonStr, "utf8");
  fs.writeFileSync(
    STORIES_GZ_PATH,
    zlib.gzipSync(Buffer.from(jsonStr, "utf8"), { level: 9 })
  );
  console.log("Saved data/stories.json and data/stories.json.gz.");

  writeStoryIndexAndShards(db);
}

main();

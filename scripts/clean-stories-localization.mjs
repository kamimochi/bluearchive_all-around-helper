import fs from "fs";
import path from "path";
import zlib from "zlib";
import { buildCharacterNameLookup } from "../src/lib/officialImporter.js";

const TABLES_DIR = path.join(process.cwd(), "tools_work", "jp_tables");
const STORIES_JSON_PATH = path.join(process.cwd(), "data", "stories.json");
const STORIES_GZ_PATH = path.join(process.cwd(), "data", "stories.json.gz");

const ENGINE_COMMAND_RE = /^#(timelineNS|videons2|video|wait|st;|stm;|clearST)/i;
const CONTROL_TAG_RE = /\[log=[^\]]*\]|\[\/?log\]|\[wa:\d+\]/gi;

function cleanTags(str) {
  return String(str || "")
    .replace(/\[log=[^\]]*\]/gi, "")
    .replace(/\[\/?log\]/gi, "")
    .replace(/\[wa:\d+\]/gi, "")
    .trim();
}

function main() {
  console.log("Loading ScenarioCharacterNameExcel.json and data/stories.json...");
  const charNamesList = JSON.parse(
    fs.readFileSync(path.join(TABLES_DIR, "ScenarioCharacterNameExcel.json"), "utf8")
  ).data_list;
  const charLookup = buildCharacterNameLookup(charNamesList);
  const db = JSON.parse(fs.readFileSync(STORIES_JSON_PATH, "utf8"));

  let removedEngineCmds = 0;
  let resolvedLogSpeakers = 0;
  let cleanedTextBlocks = 0;
  let removedEmptyBlocks = 0;
  let cleanedChoiceLabels = 0;

  function processBlocks(blocks) {
    if (!Array.isArray(blocks)) return [];
    const out = [];

    for (const b of blocks) {
      if (b.type === "dialogue") {
        const rawText = String(b.text || "");
        if (ENGINE_COMMAND_RE.test(rawText.trim())) {
          removedEngineCmds++;
          continue;
        }

        const logMatch = rawText.match(/\[log=([^\]]+)\]/i);
        if (logMatch && logMatch[1] && (b.speaker === "地の文" || !b.speaker)) {
          const rawLogSp = logMatch[1].trim();
          if (rawLogSp.startsWith("@")) {
            b.speaker = rawLogSp;
            resolvedLogSpeakers++;
          } else {
            const res = charLookup.resolve(rawLogSp);
            if (res?.name_jp && res.name_jp !== "地の文") {
              b.speaker = res.name_jp;
              if (res.nickname_jp && !b.affiliation) {
                b.affiliation = res.nickname_jp;
              }
              if (res.spine_id && !b.spineId) {
                b.spineId = res.spine_id;
              }
              resolvedLogSpeakers++;
            }
          }
        }

        if (CONTROL_TAG_RE.test(rawText)) {
          cleanedTextBlocks++;
        }
        const cleaned = cleanTags(rawText);
        if (!cleaned) {
          removedEmptyBlocks++;
          continue;
        }
        b.text = cleaned;
        out.push(b);
      } else if (b.type === "choice") {
        const newOptions = (b.options || []).map((opt) => {
          const rawLabel = String(opt.label || "");
          if (CONTROL_TAG_RE.test(rawLabel)) {
            cleanedChoiceLabels++;
          }
          return {
            ...opt,
            label: cleanTags(rawLabel),
            blocks: processBlocks(opt.blocks || []),
          };
        });
        out.push({ ...b, options: newOptions });
      } else {
        out.push(b);
      }
    }

    return out;
  }

  for (const ep of db.episodes || []) {
    ep.blocks = processBlocks(ep.blocks || []);
  }

  // Residual scan verification
  let remainingControlTags = 0;
  let remainingHangul = 0;
  function scanRemaining(blocks) {
    for (const b of blocks || []) {
      if (b.type === "dialogue") {
        if (CONTROL_TAG_RE.test(b.text || "")) remainingControlTags++;
        if (/[\uac00-\ud7af]/.test(`${b.speaker || ""} ${b.text || ""}`)) {
          remainingHangul++;
        }
      } else if (b.type === "choice") {
        for (const o of b.options || []) {
          if (CONTROL_TAG_RE.test(o.label || "")) remainingControlTags++;
          if (/[\uac00-\ud7af]/.test(o.label || "")) remainingHangul++;
          scanRemaining(o.blocks);
        }
      }
    }
  }
  for (const ep of db.episodes || []) {
    scanRemaining(ep.blocks);
  }

  const outJson = JSON.stringify(db);
  fs.writeFileSync(STORIES_JSON_PATH, outJson, "utf8");
  const gz = zlib.gzipSync(Buffer.from(outJson, "utf8"), { level: 9 });
  fs.writeFileSync(STORIES_GZ_PATH, gz);

  console.log({
    removedEngineCmds,
    resolvedLogSpeakers,
    cleanedTextBlocks,
    removedEmptyBlocks,
    cleanedChoiceLabels,
    remainingControlTags,
    remainingHangul,
    gzipMB: (gz.length / 1024 / 1024).toFixed(2),
  });
}

main();

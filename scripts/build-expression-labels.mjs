import fs from "fs";
import path from "path";
import { buildCharacterNameLookup, cleanScenarioText } from "../src/lib/officialImporter.js";

const TABLES_DIR = path.join(process.cwd(), "tools_work", "jp_tables");
const OUTPUT_PATH = path.join(process.cwd(), "src", "lib", "studentExpressionLabels.json");

function extractBaseExprNumber(expr) {
  return String(expr)
    .replace(/^diorama_/, "")
    .replace(/^mask_\d+_/, "")
    .replace(/^S2_/, "");
}

function isS2Expr(expr) {
  return /(?:^|_)S2_/.test(String(expr));
}

function createEmptyStat() {
  return {
    count: 0,
    em: {},
    actions: {},
    dialogueScores: {},
  };
}

function addActionOrEmote(stat, rawTag, weight) {
  const tag = rawTag.trim();
  if (tag.startsWith("em;")) {
    stat.em[tag] = (stat.em[tag] || 0) + weight;
  } else {
    stat.actions[tag] = (stat.actions[tag] || 0) + weight;
  }
}

function scoreDialogueText(stat, text, weight) {
  if (!text) return;
  const ds = stat.dialogueScores;
  const add = (cat, w) => {
    ds[cat] = (ds[cat] || 0) + w * weight;
  };

  if (/！？|\?\!|なっ、|何ですって|嘘でしょ|うそっ|ひぇ|ぎゃ|えっ！？/.test(text)) {
    add("shock", 2.0);
  }
  if (/ちょ、|ま、待って|あわわ|や、やば|ど、どう|ええっ|ひゃっ/.test(text)) {
    add("flustered", 1.8);
  }
  if (/べ、別に|恥ずかし|えへへ|大好き|顔が赤|そ、そんな|ドキドキ/.test(text)) {
    add("shy", 2.0);
  }
  if (/あはは|わーい|やった|最高|うふふふ|きゃっ|すごく嬉/.test(text)) {
    add("joy_high", 1.6);
  }
  if (/ふふ|ありがとう|嬉しい|よろしく|楽し|♪|♡/.test(text)) {
    add("smile", 1.1);
  }
  if (/ふふん|当然|想定内|任せなさい|完璧|さすが私|見せてあげる|どうかしら/.test(text)) {
    add("smug", 1.8);
  }
  if (/許さない|ふざけ|いい加減|うるさい|黙れ|何なの|気が済まない|てめぇ|ぶっ|！！/.test(text)) {
    add("angry", 1.9);
  }
  if (/ぐすっ|ひっく|わーん|くすん|涙|泣/.test(text)) {
    add("cry", 2.2);
  }
  if (/ごめん|すみません|つらい|悲し|寂し|どうして|無理|傷ついた/.test(text)) {
    add("sad", 1.7);
  }
  if (/はぁ……|まったく|やれやれ|本当に……|信じられない/.test(text)) {
    add("sigh", 1.7);
  }
  if (/えっと|うーん|あはは……|困った|まあ……|その……/.test(text)) {
    add("troubled", 1.4);
  }
  if (/[？?]$/.test(text.trim()) || /^え？|^なに？|^どういう/.test(text.trim())) {
    add("question", 1.2);
  }
  if (/行くわよ|行くよ|覚悟|任せて|総員|戦闘|油断|集中|黙って|――/.test(text)) {
    add("serious", 1.6);
  }
  if (/^[…\.。]+$/.test(text.trim()) || /^……[。]?$/.test(text.trim())) {
    add("calm", 1.1);
  }
}

function computeRawScores(stat) {
  const n = Math.max(1, stat.count);
  const em = (k) => (stat.em[k] || 0) / n;
  const act = (k) => (stat.actions[k] || 0) / n;
  const dlg = (k) => (stat.dialogueScores[k] || 0) / n;

  const scores = {
    idea: em("em;[전구]") * 6.5,
    sleepy: em("em;[zzz]") * 6.5,
    down: (act("falldownL") + act("falldownR")) * 5.0,
    pale: em("em;[세로선]") * 6.0,
    shock:
      em("em;[?!]") * 5.2 +
      act("shake") * 2.4 +
      em("em;[!]") * 1.1 +
      dlg("shock") * 1.6,
    flustered:
      em("em;[땀]") * 3.8 +
      act("hophop") * 1.1 +
      act("shake") * 1.0 +
      dlg("flustered") * 1.6,
    shy:
      em("em;[///]") * 6.0 +
      em("em;[하트]") * 5.2 +
      dlg("shy") * 1.9,
    joy_high:
      em("em;[반짝]") * 3.4 +
      em("em;[음표]") * 2.6 +
      act("hophop") * 1.2 +
      act("jump") * 1.1 +
      dlg("joy_high") * 1.5,
    smile:
      em("em;[음표]") * 2.5 +
      em("em;[반짝]") * 2.0 +
      em("em;[재잘]") * 2.3 +
      act("greeting") * 2.0 +
      dlg("smile") * 1.6,
    smug:
      act("greeting") * 1.5 +
      dlg("smug") * 2.6,
    angry:
      em("em;[빠직]") * 6.0 +
      em("em;[스팀]") * 5.4 +
      em("em;[!]") * 1.3 +
      dlg("angry") * 2.1,
    cry:
      em("em;[훌쩍]") * 6.4 +
      dlg("cry") * 2.4,
    sad:
      em("em;[속상함]") * 4.8 +
      em("em;[...]") * 0.8 +
      dlg("sad") * 1.9,
    sigh:
      em("em;[한숨]") * 5.0 +
      act("sig") * 4.4 +
      dlg("sigh") * 1.7,
    troubled:
      em("em;[땀]") * 2.4 +
      em("em;[속상함]") * 1.4 +
      dlg("troubled") * 1.6,
    question:
      em("em;[?]") * 5.0 +
      dlg("question") * 1.7,
    serious:
      em("em;[!]") * 2.6 +
      act("stiff") * 0.9 +
      dlg("serious") * 2.2,
    calm:
      (em("em;…") + em("em;[...]") + em("em;[…]")) * 2.2 +
      dlg("calm") * 1.5,
  };

  const hasStrongEmote =
    em("em;[///]") >= 0.15 ||
    em("em;[하트]") >= 0.15 ||
    em("em;[빠직]") >= 0.15 ||
    em("em;[스팀]") >= 0.15 ||
    em("em;[훌쩍]") >= 0.15 ||
    em("em;[세로선]") >= 0.15 ||
    em("em;[?!]") >= 0.2 ||
    em("em;[?]") >= 0.2 ||
    em("em;[한숨]") >= 0.2 ||
    em("em;[속상함]") >= 0.2 ||
    em("em;[전구]") >= 0.15 ||
    em("em;[zzz]") >= 0.15;

  const sparkleRate = em("em;[반짝]");
  const blushRate = em("em;[///]");

  return { scores, hasStrongEmote, sparkleRate, blushRate };
}

function chooseAccurateLabel(topCat, rawScores, finalScore, extras) {
  // Compound emotional nuances supported by genuine secondary evidence
  if ((topCat === "smile" || topCat === "joy_high") && rawScores.shy >= 0.55) {
    return "照れ笑い";
  }
  if (topCat === "sad" && rawScores.cry >= 0.5) {
    return "涙目";
  }
  if (topCat === "sigh" && rawScores.pale >= 0.45) {
    return "青ざめ";
  }
  if (topCat === "troubled" && rawScores.flustered >= 0.55) {
    return "焦り・困り";
  }
  if (topCat === "shock" && rawScores.flustered >= 0.55) {
    return "動揺";
  }
  if (topCat === "joy_high" && extras.sparkleRate >= 0.28) {
    return "満面の笑顔";
  }

  switch (topCat) {
    case "idea":
      return "閃き";
    case "sleepy":
      return "眠い";
    case "down":
      return "ダウン";
    case "pale":
      return "青ざめ";
    case "shy":
      return extras.blushRate >= 0.35 ? "赤面" : "照れ";
    case "angry":
      return finalScore >= 2.2 ? "激怒" : "怒り";
    case "cry":
      return finalScore >= 2.2 ? "泣き" : "涙目";
    case "shock":
      return finalScore >= 2.0 ? "驚愕" : "驚き";
    case "flustered":
      return "焦り";
    case "joy_high":
      return "喜び";
    case "smile":
      return finalScore >= 1.45 ? "笑顔" : "微笑";
    case "smug":
      return "得意";
    case "sad":
      return finalScore >= 1.7 ? "悲しみ" : "落ち込み";
    case "sigh":
      return "ため息";
    case "troubled":
      return "困り";
    case "question":
      return "疑問";
    case "serious":
      return "真剣";
    case "calm":
      return "思案";
    default:
      return null;
  }
}

function main() {
  console.log("Loading catalogs & JP scenario tables...");
  const students = JSON.parse(
    fs.readFileSync("public/data/studentsCatalog.json", "utf8")
  );
  const galleryChars = JSON.parse(
    fs.readFileSync("public/data/galleryCharacters.json", "utf8")
  );
  const galleryMobs = JSON.parse(
    fs.readFileSync("public/data/galleryMobs.json", "utf8")
  );

  const charNamesList = JSON.parse(
    fs.readFileSync(path.join(TABLES_DIR, "ScenarioCharacterNameExcel.json"), "utf8")
  ).data_list;
  const charLookup = buildCharacterNameLookup(charNamesList);

  const favorSchedules = JSON.parse(
    fs.readFileSync(path.join(TABLES_DIR, "AcademyFavorScheduleExcel.json"), "utf8")
  ).data_list;
  const favGroupToCharId = new Map();
  for (const f of favorSchedules) {
    if (f.scenario_sript_group_id && f.character_id) {
      favGroupToCharId.set(f.scenario_sript_group_id, f.character_id);
    }
  }

  const bySpritePrefix = new Map();
  const byStudentId = new Map();
  const byExactName = new Map();

  for (const st of students) {
    if (st.spritePrefix) bySpritePrefix.set(st.spritePrefix.toLowerCase(), st.name);
    byStudentId.set(st.id, st);
    byExactName.set(st.name, st.name);
  }
  for (const g of [...galleryChars, ...galleryMobs]) {
    if (g.spritePrefix && !bySpritePrefix.has(g.spritePrefix.toLowerCase())) {
      bySpritePrefix.set(g.spritePrefix.toLowerCase(), g.name);
    }
    if (!byExactName.has(g.name)) {
      byExactName.set(g.name, g.name);
    }
  }

  function resolveCharacterTarget(speakerKr, bondCharId) {
    if (!speakerKr || speakerKr === "__NARRATION__" || speakerKr === "투명") {
      return null;
    }
    if (speakerKr === "슌 수영복02") return "シュン（水着・幼女）";

    const res = charLookup.resolve(speakerKr);
    if (!res?.name_jp || res.name_jp === "地の文" || res.name_jp === "先生" || res.name_jp === "???") {
      return null;
    }

    if (bondCharId) {
      const bondSt = byStudentId.get(bondCharId);
      if (bondSt && (bondSt.baseName === res.name_jp || bondSt.name === res.name_jp)) {
        return bondSt.name;
      }
    }

    if (res.spine_id) {
      const spKey = res.spine_id.toLowerCase();
      if (bySpritePrefix.has(spKey)) {
        return bySpritePrefix.get(spKey);
      }
    }

    if (byExactName.has(res.name_jp)) return byExactName.get(res.name_jp);
    return res.name_jp;
  }

  // Accumulate strictly per exact entity (no cross-costume stat mixing)
  const statsByEntity = new Map();
  function getStat(entityName, exprKey) {
    if (!statsByEntity.has(entityName)) statsByEntity.set(entityName, new Map());
    const inner = statsByEntity.get(entityName);
    if (!inner.has(exprKey)) inner.set(exprKey, createEmptyStat());
    return inner.get(exprKey);
  }

  for (const idx of [0, 1, 2]) {
    const file = path.join(TABLES_DIR, `ScenarioScriptExcel_${idx}.json`);
    if (!fs.existsSync(file)) continue;
    const rows = JSON.parse(fs.readFileSync(file, "utf8")).data_list;

    let currentGroupId = null;
    let slotState = {};

    for (const row of rows) {
      if (row.group_id !== currentGroupId) {
        currentGroupId = row.group_id;
        slotState = {};
      }
      if (!row.script_kr) continue;

      const bondCharId = favGroupToCharId.get(row.group_id);
      const cleanedJp = cleanScenarioText(row.text_jp || "");
      const lines = row.script_kr
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      const touchedSlotsOnRow = [];
      const inlineSpeakerSlots = [];
      let naSpeakerEntity = null;

      for (const l of lines) {
        if (l.startsWith("#na;")) {
          const parts = l.split(";");
          if (parts.length >= 2) {
            naSpeakerEntity = resolveCharacterTarget(parts[1].trim(), bondCharId);
          }
          continue;
        }

        const slotMatch = l.match(/^([1-5]);([^;]+);([^;]+)(?:;(.*))?$/);
        if (slotMatch) {
          const slot = slotMatch[1];
          const spKr = slotMatch[2].trim();
          const rawExpr = slotMatch[3].trim();
          const baseNum = extractBaseExprNumber(rawExpr);
          const inlineText = (slotMatch[4] || "").trim();

          const entity = resolveCharacterTarget(spKr, bondCharId);
          if (!entity) continue;

          slotState[slot] = { entity, rawExpr, baseNum };
          touchedSlotsOnRow.push(slot);
          if (inlineText.length > 0) {
            inlineSpeakerSlots.push(slot);
          }

          getStat(entity, baseNum).count += 1;
          if (rawExpr !== baseNum) {
            getStat(entity, rawExpr).count += 1;
          }
        }
      }

      for (const l of lines) {
        const tagMatch = l.match(/^#([1-5]);(.+)$/);
        if (!tagMatch) continue;
        const slot = tagMatch[1];
        const tag = tagMatch[2].trim();
        const active = slotState[slot];
        if (!active) continue;

        const isSameRow = touchedSlotsOnRow.includes(slot);
        const w = isSameRow ? 1.5 : 0.7;
        addActionOrEmote(getStat(active.entity, active.baseNum), tag, w);
        if (active.rawExpr !== active.baseNum) {
          addActionOrEmote(getStat(active.entity, active.rawExpr), tag, w);
        }
      }

      if (cleanedJp) {
        let speakerSlots = [];
        let weight = 0;
        if (inlineSpeakerSlots.length > 0) {
          speakerSlots = inlineSpeakerSlots;
          weight = 1.0;
        } else if (naSpeakerEntity) {
          for (const [sl, info] of Object.entries(slotState)) {
            if (info.entity === naSpeakerEntity) speakerSlots.push(sl);
          }
          weight = 1.0;
        } else if (touchedSlotsOnRow.length === 1) {
          speakerSlots = [touchedSlotsOnRow[0]];
          weight = 0.85;
        }

        for (const sl of speakerSlots) {
          const active = slotState[sl];
          if (!active) continue;
          scoreDialogueText(getStat(active.entity, active.baseNum), cleanedJp, weight);
          if (active.rawExpr !== active.baseNum) {
            scoreDialogueText(getStat(active.entity, active.rawExpr), cleanedJp, weight);
          }
        }
      }
    }
  }

  const allTargets = [];
  const seenNames = new Set();
  for (const item of [...students, ...galleryChars, ...galleryMobs]) {
    if (!seenNames.has(item.name)) {
      seenNames.add(item.name);
      allTargets.push({
        name: item.name,
        expressions: item.expressions || [],
      });
    }
  }

  function assignGroupLabels(entityName, exprList) {
    const entityStats = statsByEntity.get(entityName);
    const result = {};

    const candidates = [];
    for (const expr of exprList) {
      const baseNum = extractBaseExprNumber(expr);
      if (baseNum === "00") {
        result[expr] = "通常";
        continue;
      }
      if (baseNum === "99") {
        result[expr] = "目閉じ";
        continue;
      }

      const stat = entityStats?.get(expr) || entityStats?.get(baseNum);
      if (!stat || stat.count < 1) {
        continue; // No scenario sightings -> keep clean number instead of guessing
      }
      const rawInfo = computeRawScores(stat);
      candidates.push({ expr, baseNum, stat, ...rawInfo });
    }

    if (candidates.length === 0) return result;

    // Compute per-entity baseline averages across expressions for lift normalization
    const catSums = {};
    for (const item of candidates) {
      for (const [cat, val] of Object.entries(item.scores)) {
        catSums[cat] = (catSums[cat] || 0) + val;
      }
    }
    const catMeans = {};
    for (const [cat, sum] of Object.entries(catSums)) {
      catMeans[cat] = sum / candidates.length;
    }

    for (const item of candidates) {
      let bestCat = null;
      let bestFinal = 0;
      let bestRaw = 0;

      for (const [cat, raw] of Object.entries(item.scores)) {
        if (raw <= 0) continue;
        const mean = catMeans[cat] || 0;
        const lift = raw / (mean + 0.08);
        const finalScore = raw * (0.65 + 0.35 * Math.min(lift, 3.0));
        if (finalScore > bestFinal) {
          bestFinal = finalScore;
          bestCat = cat;
          bestRaw = raw;
        }
      }

      // Require clear signal threshold; omit weak guesses
      if (!bestCat || (bestRaw < 0.45 && !item.hasStrongEmote)) {
        continue;
      }

      const label = chooseAccurateLabel(bestCat, item.scores, bestFinal, item);
      if (label) {
        result[item.expr] = label;
      }
    }

    return result;
  }

  const output = {};
  let totalExpressions = 0;
  let totalLabeled = 0;

  for (const target of allTargets) {
    totalExpressions += target.expressions.length;
    const normalExprs = target.expressions.filter((e) => !isS2Expr(e));
    const s2Exprs = target.expressions.filter((e) => isS2Expr(e));

    const normalLabels = assignGroupLabels(target.name, normalExprs);
    const s2Labels = s2Exprs.length > 0 ? assignGroupLabels(target.name, s2Exprs) : {};

    const merged = {};
    for (const expr of target.expressions) {
      if (isS2Expr(expr)) {
        const baseNum = extractBaseExprNumber(expr);
        const exactStat = statsByEntity.get(target.name)?.get(expr);
        if (exactStat && exactStat.count >= 2 && s2Labels[expr]) {
          merged[expr] = s2Labels[expr];
        } else {
          const matchingNormal = normalExprs.find(
            (e) => extractBaseExprNumber(e) === baseNum
          );
          const inherited = matchingNormal ? normalLabels[matchingNormal] : null;
          if (inherited || s2Labels[expr]) {
            merged[expr] = inherited || s2Labels[expr];
          }
        }
      } else if (normalLabels[expr]) {
        merged[expr] = normalLabels[expr];
      }
    }

    const keysCount = Object.keys(merged).length;
    if (keysCount > 0) {
      output[target.name] = merged;
      totalLabeled += keysCount;
    }
  }

  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(output, null, 2), "utf8");
  console.log(
    `Generated ${OUTPUT_PATH} for ${Object.keys(output).length} entries (${totalLabeled} / ${totalExpressions} expressions labeled with high confidence).`
  );

  for (const name of [
    "アル",
    "シロコ",
    "ミカ",
    "ヒフミ",
    "アズサ（水着）",
    "ホシノ（臨戦・タンク）",
    "アオイ",
    "シュン（水着・幼女）",
  ]) {
    console.log(`\n[${name}]`, output[name]);
  }
}

main();

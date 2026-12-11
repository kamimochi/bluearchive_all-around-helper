import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const WIKI_API = "https://bluearchive.wiki/w/api.php";
const USER_AGENT =
  "Mozilla/5.0 (compatible; BAStoryReader/1.0; +https://ba-story-reader.vercel.app)";
const BATCH_SIZE = 50;
const BATCH_DELAY_MS = 80;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "application/json",
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${res.statusText} for ${url}`);
  }
  return res.json();
}

async function fetchAllPagesByPrefix(prefix) {
  const titles = [];
  let apcontinue = null;
  while (true) {
    const params = new URLSearchParams({
      action: "query",
      list: "allpages",
      apnamespace: "6",
      apprefix: prefix,
      aplimit: "500",
      format: "json",
    });
    if (apcontinue) params.set("apcontinue", apcontinue);
    const data = await fetchJson(`${WIKI_API}?${params.toString()}`);
    for (const p of data?.query?.allpages || []) {
      if (p?.title) titles.push(p.title);
    }
    apcontinue = data?.continue?.apcontinue || null;
    if (!apcontinue) break;
    await sleep(BATCH_DELAY_MS);
  }
  return titles;
}

async function fetchCategoryMembers(catTitle) {
  const titles = [];
  let cmcontinue = null;
  while (true) {
    const params = new URLSearchParams({
      action: "query",
      list: "categorymembers",
      cmtitle: catTitle,
      cmnamespace: "6",
      cmlimit: "500",
      format: "json",
    });
    if (cmcontinue) params.set("cmcontinue", cmcontinue);
    const data = await fetchJson(`${WIKI_API}?${params.toString()}`);
    for (const m of data?.query?.categorymembers || []) {
      if (m?.title) titles.push(m.title);
    }
    cmcontinue = data?.continue?.cmcontinue || null;
    if (!cmcontinue) break;
    await sleep(BATCH_DELAY_MS);
  }
  return titles;
}

async function fetchPageDetailsBatch(titles, mode) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += BATCH_SIZE) {
    const chunk = titles.slice(i, i + BATCH_SIZE);
    const params = new URLSearchParams({
      action: "query",
      titles: chunk.join("|"),
      format: "json",
    });
    if (mode === "wikitext") {
      params.set("prop", "revisions");
      params.set("rvprop", "content");
      params.set("rvslots", "main");
    } else if (mode === "categories") {
      params.set("prop", "categories");
      params.set("cllimit", "500");
    }
    const data = await fetchJson(`${WIKI_API}?${params.toString()}`);
    for (const p of Object.values(data?.query?.pages || {})) {
      if (!p || !p.title || p.missing !== undefined) continue;
      if (mode === "wikitext") {
        const text = p.revisions?.[0]?.slots?.main?.["*"] || "";
        out.set(p.title, text);
      } else if (mode === "categories") {
        const cats = (p.categories || []).map((c) => c.title || "");
        out.set(p.title, cats);
      }
    }
    if (i + BATCH_SIZE < titles.length) {
      await sleep(BATCH_DELAY_MS);
    }
  }
  return out;
}

async function fetchPageWikitext(pageTitle) {
  try {
    const params = new URLSearchParams({
      action: "parse",
      page: pageTitle,
      prop: "wikitext",
      format: "json",
    });
    const data = await fetchJson(`${WIKI_API}?${params.toString()}`);
    return data?.parse?.wikitext?.["*"] || "";
  } catch (err) {
    console.warn(`Warning: failed to fetch wikitext for ${pageTitle}: ${err.message}`);
    return "";
  }
}

function cleanWikiCaption(raw) {
  let s = String(raw || "");
  if (!s) return "";
  s = s.replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "").replace(/<ref[^>]*\/>/gi, "");
  for (let i = 0; i < 4; i++) {
    const next = s
      .replace(/\{\{(?:lj|ja)\|([^}]*)\}\}/gi, "$1")
      .replace(/\{\{ruby\|([^|}]+)\|[^}]*\}\}/gi, "$1")
      .replace(/\{\{xlang\|[^}]*\|([^|}]+)\}\}/gi, "$1");
    if (next === s) break;
    s = next;
  }
  s = s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/\[\[File:[^\]]+\]\]/gi, "")
    .replace(/\[\[[^|\]]+\|([^\]]+)\]\]/g, "$1")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[https?:\/\/[^\s\]]+\s*([^\]]*)\]/g, "$1")
    .replace(/'''?/g, "");

  const lines = s
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean);
  const joined = lines.join("\n").trim();
  if (!joined || /^link$/i.test(joined) || /^https?:\/\/\S+$/i.test(joined)) {
    return "";
  }
  return joined;
}

function parseYonkomaMetaFromWikitext(wikitext, isGlobal) {
  const metaMap = new Map();
  if (!wikitext) return metaMap;

  const rows = wikitext.split(/\n\|-\s*\n/);
  for (const row of rows) {
    const files = [...row.matchAll(/\[\[File:([^|\]]+)/gi)].map((m) => m[1].trim());
    if (files.length === 0) continue;

    const xMatch = row.match(
      /https?:\/\/(?:x\.com|twitter\.com)\/[A-Za-z0-9_]+\/status\/\d+/i
    );
    const xUrl = xMatch
      ? xMatch[0].replace(/^http:/i, "https:").replace(/twitter\.com/i, "x.com")
      : undefined;

    const cells = row
      .replace(/^\|\s*/, "")
      .split(/\|\||\n\|/)
      .map((c) => c.trim());

    const textCells = [];
    for (const cell of cells.slice(1)) {
      if (!cell) continue;
      if (/\[\[File:/i.test(cell)) continue;
      if (/^\[?https?:\/\/\S+(?:\s+link)?\]?$/i.test(cell)) continue;
      const cleaned = cleanWikiCaption(cell);
      if (cleaned) textCells.push(cleaned);
    }

    if (
      isGlobal &&
      files.length === 2 &&
      textCells.length >= 2 &&
      /[\s_]2\.[^.]+$/i.test(files[1])
    ) {
      files.forEach((f, idx) => {
        const key = toWikiR2Key(`File:${f}`);
        const c = idx === 0 ? textCells[0] : textCells[1];
        metaMap.set(key, { ...(c ? { c } : {}), ...(xUrl ? { x: xUrl } : {}) });
      });
    } else {
      const c = isGlobal
        ? textCells.slice(0, 2).join("\n")
        : textCells[0] || "";
      for (const f of files) {
        const key = toWikiR2Key(`File:${f}`);
        metaMap.set(key, { ...(c ? { c } : {}), ...(xUrl ? { x: xUrl } : {}) });
      }
    }
  }
  return metaMap;
}

function toWikiR2Key(fileTitle) {
  const clean = fileTitle.replace(/^File:/i, "").replace(/ /g, "_");
  const hash = crypto.createHash("md5").update(clean).digest("hex");
  return `wiki/${hash[0]}/${hash.slice(0, 2)}/${encodeURIComponent(clean)}`;
}

const SYNONYM_RULES = [
  [/\baris\b/g, "arisu"],
  [/\barmed\b/g, "battle"],
  [/\bbunny girl\b/g, "bunny"],
  [/\bsportswear\b/g, "track"],
  [/\bcycling\b/g, "riding"],
  [/\bcheerleader\b/g, "cheer squad"],
  [/\bkid\b/g, "small"],
  [/\bcamping\b/g, "camp"],
  [/\bschool uniform\b/g, "uniform"],
  [/\bpajamas\b/g, "pajama"],
  [/\bhot springs\b/g, "hot spring"],
  [/\bmagical girl\b/g, "magical"],
  [/\bshiroko terror\b/g, "shiroko terror"],
];

function normalizeKey(raw) {
  if (!raw) return "";
  let s = raw
    .replace(/_/g, " ")
    .replace(/[＊*・]/g, " ")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  for (const [re, rep] of SYNONYM_RULES) {
    s = s.replace(re, rep);
  }
  return s.replace(/\s+/g, " ").trim();
}

const EXTRA_BASE_ALIASES = {
  aris: "アリス",
  arisu: "アリス",
  "hatsune miku": "初音ミク",
  miku: "初音ミク",
  "misaka mikoto": "御坂美琴",
  mikoto: "御坂美琴",
  "shokuhou misaki": "食蜂操祈",
  misaki: "美咲",
  "saten ruiko": "佐天涙子",
  ruiko: "佐天涙子",
  "shiroko terror": "シロコ＊テラー",
};

const EXTRA_UNIT_ALIASES = {
  "hatsune miku": ["miku"],
  "misaka mikoto": ["mikoto"],
  "shokuhou misaki": ["shokuhou misaki"],
  "saten ruiko": ["saten ruiko"],
};

function addToMap(map, key, val) {
  if (!key) return;
  let arr = map.get(key);
  if (!arr) {
    arr = [];
    map.set(key, arr);
  }
  if (!arr.includes(val)) arr.push(val);
}

function parseYonkomaLabel(fileTitle) {
  const m = fileTitle.match(/Yonkoma\s+JP\s+0*(\d+)(?:[-_\s]([A-Za-z0-9]+))?/i);
  if (m) {
    return m[2] ? `第${Number(m[1])}話 (${m[2]})` : `第${Number(m[1])}話`;
  }
  return fileTitle.replace(/^File:/i, "").replace(/\.[^.]+$/, "");
}

function parseYonkomaEnLabel(fileTitle) {
  const clean = fileTitle.replace(/^File:/i, "").replace(/\.[^.]+$/, "").trim();
  let m = clean.match(/^Yonkoma\s+0*(\d+)(?:\s+(\d+))?$/i);
  if (m) {
    return m[2] ? `第${Number(m[1])}話 (${m[2]})` : `第${Number(m[1])}話`;
  }
  m = clean.match(/^Yonkoma\s+(.+?)\s+0*(\d+)(?:\s+(\d+))?$/i);
  if (m) {
    return m[3]
      ? `${m[1]} #${Number(m[2])} (${m[3]})`
      : `${m[1]} #${Number(m[2])}`;
  }
  m = clean.match(/^KR\s+Yonkoma\s+(.+?)(?:\s+(\d+))?$/i);
  if (m) {
    return m[2] ? `KR 特別編 ${m[1]} (${m[2]})` : `KR 特別編 ${m[1]}`;
  }
  m = clean.match(/^TH\s+Yonkoma\s+(.+?)\s+0*(\d+)(?:\s+(\d+))?$/i);
  if (m) {
    return m[3]
      ? `TH 特別編 ${m[1]} #${Number(m[2])} (${m[3]})`
      : `TH 特別編 ${m[1]} #${Number(m[2])}`;
  }
  return clean;
}

function compareYonkomaEn(a, b) {
  const cleanA = a.replace(/^File:/i, "").replace(/\.[^.]+$/, "").trim();
  const cleanB = b.replace(/^File:/i, "").replace(/\.[^.]+$/, "").trim();
  const mA = cleanA.match(/^Yonkoma\s+0*(\d+)(?:\s+(\d+))?$/i);
  const mB = cleanB.match(/^Yonkoma\s+0*(\d+)(?:\s+(\d+))?$/i);
  if (mA && mB) {
    const diff = Number(mA[1]) - Number(mB[1]);
    if (diff !== 0) return diff;
    return Number(mA[2] || 0) - Number(mB[2] || 0);
  }
  if (mA) return -1;
  if (mB) return 1;
  return cleanA.localeCompare(cleanB, "en", { numeric: true });
}

function parseAoharuLabel(fileTitle) {
  const m = fileTitle.match(/Aoharu0*(\d+)(?:[-_\s]([A-Za-z0-9]+))?/i);
  if (m) {
    return m[2] ? `#${Number(m[1])}-${m[2]}` : `#${Number(m[1])}`;
  }
  return fileTitle.replace(/^File:/i, "").replace(/\.[^.]+$/, "");
}

function parseFankitLabel(fileTitle) {
  const m = fileTitle.match(/Fankit\s+0*(\d+)(?:[-_\s]([A-Za-z0-9]+))?/i);
  if (m) {
    return m[2]
      ? `ファンキット #${Number(m[1])}-${m[2]}`
      : `ファンキット #${Number(m[1])}`;
  }
  return fileTitle.replace(/^File:/i, "").replace(/\.[^.]+$/, "");
}

function extractBaseCharFromEn(name) {
  if (!name) return "";
  return name.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\*/g, " ").trim();
}

async function main() {
  const rootDir = process.cwd();
  const catalogPath = path.join(rootDir, "public/data/studentsCatalog.json");
  const students = JSON.parse(fs.readFileSync(catalogPath, "utf8"));

  let enStudents = [];
  for (const url of [
    "https://schaledb.com/data/en/students.min.json",
    "https://raw.githubusercontent.com/lonqie/SchaleDB/main/data/en/students.min.json",
  ]) {
    try {
      const data = await fetchJson(url);
      enStudents = Array.isArray(data) ? data : Object.values(data);
      if (enStudents.length > 0) break;
    } catch (e) {
      console.warn(`Warning: failed to load EN students from ${url}: ${e.message}`);
    }
  }
  const enById = new Map(enStudents.map((s) => [s.Id, s]));

  // Map normalized unit key -> student IDs
  const unitKeyToIds = new Map();
  // Map normalized base/category key -> JP baseName(s)
  const charKeyToBaseNames = new Map();

  for (const st of students) {
    const en = enById.get(st.id);
    const unitCandidates = new Set();
    if (st.spritePrefix) unitCandidates.add(st.spritePrefix);
    if (en?.Name) unitCandidates.add(en.Name);
    if (st.pathName) unitCandidates.add(st.pathName);
    if (st.devName && !/^CH\d+$/i.test(st.devName)) {
      unitCandidates.add(st.devName);
    }

    for (const raw of unitCandidates) {
      const k = normalizeKey(raw);
      addToMap(unitKeyToIds, k, st.id);
      if (EXTRA_UNIT_ALIASES[k]) {
        for (const alias of EXTRA_UNIT_ALIASES[k]) {
          addToMap(unitKeyToIds, normalizeKey(alias), st.id);
        }
      }
    }

    // Dual-form special handling: Hoshino Battle (10098/10099) & Shun Swimsuit etc.
    // Also map base character names
    const baseCandidates = new Set();
    if (st.spritePrefix) {
      const spBase = st.spritePrefix.split("_(")[0];
      if (spBase) baseCandidates.add(spBase);
      baseCandidates.add(st.spritePrefix);
    }
    if (en?.Name) {
      baseCandidates.add(extractBaseCharFromEn(en.Name));
      baseCandidates.add(en.Name);
    }
    if (st.devName && !/^CH\d+$/i.test(st.devName)) {
      baseCandidates.add(st.devName.split("_")[0]);
    }

    for (const raw of baseCandidates) {
      const k = normalizeKey(raw);
      if (!k) continue;
      // Avoid mapping "shiroko terror" base back to normal "シロコ" if st.baseName is distinct
      addToMap(charKeyToBaseNames, k, st.baseName);
    }
  }

  for (const [k, baseJp] of Object.entries(EXTRA_BASE_ALIASES)) {
    const norm = normalizeKey(k);
    if (students.some((s) => s.baseName === baseJp)) {
      addToMap(charKeyToBaseNames, norm, baseJp);
    }
  }
  // Ensure "misaki" resolves to Misaki (Arius) unless explicitly "shokuhou misaki"
  charKeyToBaseNames.set("misaki", ["美咲"]);

  console.log("Fetching Card_Jp_* & Card_En_* lists...");
  const cardTitles = await fetchAllPagesByPrefix("Card_Jp_");
  const cardEnTitles = await fetchAllPagesByPrefix("Card_En_");
  console.log(
    `Found ${cardTitles.length} Card_Jp_ and ${cardEnTitles.length} Card_En_ files. Fetching wikitext...`
  );
  const cardWikitexts = await fetchPageDetailsBatch(
    [...cardTitles, ...cardEnTitles],
    "wikitext"
  );

  console.log("Fetching Banner_Jp_* & Banner_En_* lists...");
  const bannerTitles = await fetchAllPagesByPrefix("Banner_Jp_");
  const bannerEnTitles = await fetchAllPagesByPrefix("Banner_En_");
  console.log(
    `Found ${bannerTitles.length} Banner_Jp_ and ${bannerEnTitles.length} Banner_En_ files.`
  );

  console.log("Fetching Category:4-panel_manga_(JP) & Category:4-panel_manga...");
  const yonkomaTitles = await fetchCategoryMembers("Category:4-panel_manga_(JP)");
  const yonkomaJpSet = new Set(yonkomaTitles);
  const allYonkomaTitles = await fetchCategoryMembers("Category:4-panel_manga");
  const yonkomaEnTitles = allYonkomaTitles.filter((t) => !yonkomaJpSet.has(t));
  console.log(
    `Found ${yonkomaTitles.length} Yonkoma JP and ${yonkomaEnTitles.length} Yonkoma Global files. Fetching categories & wikitext...`
  );
  const [yonkomaCats, yonkomaEnCats, yonkomaJpWikitext, yonkomaEnWikitext] =
    await Promise.all([
      fetchPageDetailsBatch(yonkomaTitles, "categories"),
      fetchPageDetailsBatch(yonkomaEnTitles, "categories"),
      fetchPageWikitext("4-Panel_Manga_(JP)"),
      fetchPageWikitext("4-Panel_Manga"),
    ]);
  const yonkomaJpMeta = parseYonkomaMetaFromWikitext(yonkomaJpWikitext, false);
  const yonkomaEnMeta = parseYonkomaMetaFromWikitext(yonkomaEnWikitext, true);

  console.log("Fetching Category:Aoharu_Record_images...");
  const aoharuTitles = await fetchCategoryMembers("Category:Aoharu_Record_images");
  console.log(`Found ${aoharuTitles.length} Aoharu Record files. Fetching categories...`);
  const aoharuCats = await fetchPageDetailsBatch(aoharuTitles, "categories");

  console.log("Fetching Category:Fankit_images...");
  const fankitTitles = await fetchCategoryMembers("Category:Fankit_images");
  console.log(`Found ${fankitTitles.length} Fankit files. Fetching categories...`);
  const fankitCats = await fetchPageDetailsBatch(fankitTitles, "categories");

  const byId = {};
  const ensureById = (id) => {
    const key = String(id);
    if (!byId[key]) byId[key] = { cards: [], banners: [], cardsEn: [], bannersEn: [] };
    return byId[key];
  };

  function resolveUnitIdsFromPrefix(fileTitle, prefixRegex) {
    const rawName = fileTitle
      .replace(/^File:/i, "")
      .replace(prefixRegex, "")
      .replace(/\.[^.]+$/, "")
      .replace(/\s+\d+$/, "")
      .trim();
    const norm = normalizeKey(rawName);
    let ids = unitKeyToIds.get(norm) || [];
    // Handle variants like "Hina (Dress) (alt)" or suffix numbers
    if (ids.length === 0 && rawName.includes("(")) {
      const stripped = rawName.replace(/\([^)]*\)/g, " ").trim();
      const baseIds = unitKeyToIds.get(normalizeKey(stripped));
      // Only fall back if stripped still matches a unique costume? No, avoid polluting base student with alt card unless exact match.
      if (baseIds && norm.includes("default")) ids = baseIds;
    }
    return { rawName, norm, ids };
  }

  const unmatchedCards = [];
  for (const title of cardTitles) {
    const { rawName, ids } = resolveUnitIdsFromPrefix(title, /^Card[_ ]Jp[_ ]/i);
    if (ids.length === 0) {
      unmatchedCards.push(rawName);
      continue;
    }
    const r2Key = toWikiR2Key(title);
    const wikiText = cardWikitexts.get(title) || "";
    const xMatch = wikiText.match(
      /https?:\/\/(?:x\.com|twitter\.com)\/Blue_ArchiveJP\/status\/\d+/i
    );
    const xUrl = xMatch
      ? xMatch[0].replace(/^http:/i, "https:").replace(/twitter\.com/i, "x.com")
      : undefined;

    for (const id of ids) {
      const entry = ensureById(id);
      if (!entry.cards.some((c) => c.k === r2Key)) {
        entry.cards.push(xUrl ? { k: r2Key, x: xUrl } : { k: r2Key });
      }
    }
  }

  const unmatchedCardsEn = [];
  for (const title of cardEnTitles) {
    const { rawName, ids } = resolveUnitIdsFromPrefix(title, /^Card[_ ]En[_ ]/i);
    if (ids.length === 0) {
      unmatchedCardsEn.push(rawName);
      continue;
    }
    const r2Key = toWikiR2Key(title);
    const wikiText = cardWikitexts.get(title) || "";
    const xMatch = wikiText.match(
      /https?:\/\/(?:x\.com|twitter\.com)\/(?:Blue_ArchiveJP|EN_BlueArchive|KR_BlueArchive)\/status\/\d+/i
    );
    const xUrl = xMatch
      ? xMatch[0].replace(/^http:/i, "https:").replace(/twitter\.com/i, "x.com")
      : undefined;

    for (const id of ids) {
      const entry = ensureById(id);
      if (!entry.cardsEn.some((c) => c.k === r2Key)) {
        entry.cardsEn.push(xUrl ? { k: r2Key, x: xUrl } : { k: r2Key });
      }
    }
  }

  const unmatchedBanners = [];
  for (const title of bannerTitles) {
    const { rawName, ids } = resolveUnitIdsFromPrefix(title, /^Banner[_ ]Jp[_ ]/i);
    if (ids.length === 0) {
      unmatchedBanners.push(rawName);
      continue;
    }
    const r2Key = toWikiR2Key(title);
    for (const id of ids) {
      const entry = ensureById(id);
      if (!entry.banners.includes(r2Key)) {
        entry.banners.push(r2Key);
      }
    }
  }

  const unmatchedBannersEn = [];
  for (const title of bannerEnTitles) {
    const { rawName, ids } = resolveUnitIdsFromPrefix(title, /^Banner[_ ]En[_ ]/i);
    if (ids.length === 0) {
      unmatchedBannersEn.push(rawName);
      continue;
    }
    const r2Key = toWikiR2Key(title);
    for (const id of ids) {
      const entry = ensureById(id);
      if (!entry.bannersEn.includes(r2Key)) {
        entry.bannersEn.push(r2Key);
      }
    }
  }

  const byBase = {};
  const ensureByBase = (baseName) => {
    if (!byBase[baseName]) byBase[baseName] = {};
    return byBase[baseName];
  };
  const unmatchedBaseCats = new Set();

  function buildMediaSection(titles, catsMap, parseLabel, byBaseField, sortFn, metaByR2Key) {
    const sorted = [...titles].sort(
      sortFn || ((a, b) => a.localeCompare(b, "en", { numeric: true }))
    );
    const list = sorted.map((title) => {
      const k = toWikiR2Key(title);
      const meta = metaByR2Key?.get(k);
      return {
        k,
        l: parseLabel(title),
        ...(meta?.c ? { c: meta.c } : {}),
        ...(meta?.x ? { x: meta.x } : {}),
      };
    });

    sorted.forEach((title, idx) => {
      const cats = catsMap.get(title) || [];
      const matchedBases = new Set();
      for (const cat of cats) {
        const m = cat.match(/^Category:(.+)\s+images$/i);
        if (!m) continue;
        const catChar = m[1].trim();
        // Skip non-character meta categories if any
        if (/^(Fankit|Aoharu|Banner|Card|Skill|Event|Background|Item)/i.test(catChar)) {
          continue;
        }
        const norm = normalizeKey(catChar);
        const jpBases = charKeyToBaseNames.get(norm);
        if (jpBases && jpBases.length > 0) {
          for (const b of jpBases) matchedBases.add(b);
        } else {
          // Try base before "(" in case category is e.g. "Hoshino (Swimsuit) images"
          const parenBase = normalizeKey(catChar.replace(/\([^)]*\)/g, " ").trim());
          const parentJp = charKeyToBaseNames.get(parenBase);
          if (parentJp && parentJp.length > 0) {
            for (const b of parentJp) matchedBases.add(b);
          } else {
            unmatchedBaseCats.add(catChar);
          }
        }
      }
      for (const baseName of matchedBases) {
        const rec = ensureByBase(baseName);
        if (!rec[byBaseField]) rec[byBaseField] = [];
        if (!rec[byBaseField].includes(idx)) rec[byBaseField].push(idx);
      }
    });

    return list;
  }

  const yonkoma = buildMediaSection(
    yonkomaTitles,
    yonkomaCats,
    parseYonkomaLabel,
    "y",
    undefined,
    yonkomaJpMeta
  );
  const yonkomaEn = buildMediaSection(
    yonkomaEnTitles,
    yonkomaEnCats,
    parseYonkomaEnLabel,
    "ye",
    compareYonkomaEn,
    yonkomaEnMeta
  );
  const aoharu = buildMediaSection(aoharuTitles, aoharuCats, parseAoharuLabel, "a");
  const fankit = buildMediaSection(fankitTitles, fankitCats, parseFankitLabel, "f");

  // Clean up empty arrays in byId
  for (const id of Object.keys(byId)) {
    if (byId[id].cards.length === 0) delete byId[id].cards;
    if (byId[id].banners.length === 0) delete byId[id].banners;
    if (byId[id].cardsEn.length === 0) delete byId[id].cardsEn;
    if (byId[id].bannersEn.length === 0) delete byId[id].bannersEn;
    if (
      !byId[id].cards &&
      !byId[id].banners &&
      !byId[id].cardsEn &&
      !byId[id].bannersEn
    ) {
      delete byId[id];
    }
  }

  // Merge optional manual overrides if present
  const overridesPath = path.join(rootDir, "data/studentMediaOverrides.json");
  if (fs.existsSync(overridesPath)) {
    const ov = JSON.parse(fs.readFileSync(overridesPath, "utf8"));
    if (ov.byId) {
      for (const [id, data] of Object.entries(ov.byId)) {
        const target = ensureById(id);
        if (Array.isArray(data.cards)) {
          target.cards = [...(target.cards || []), ...data.cards];
        }
        if (Array.isArray(data.banners)) {
          target.banners = [...(target.banners || []), ...data.banners];
        }
        if (Array.isArray(data.cardsEn)) {
          target.cardsEn = [...(target.cardsEn || []), ...data.cardsEn];
        }
        if (Array.isArray(data.bannersEn)) {
          target.bannersEn = [...(target.bannersEn || []), ...data.bannersEn];
        }
      }
    }
  }

  // Merge Muse pre-Wiki media from public/data/upcomingMedia.json (automatically superseded once Wiki has matching episode/student media)
  const upcomingMediaPath = path.join(rootDir, "public/data/upcomingMedia.json");
  if (fs.existsSync(upcomingMediaPath)) {
    try {
      const um = JSON.parse(fs.readFileSync(upcomingMediaPath, "utf8"));
      const mediaList = Array.isArray(um?.media) ? um.media : [];
      if (mediaList.length > 0) {
        const normalizeJpName = (s) =>
          String(s || "")
            .replace(/[\s　・＊*]/g, "")
            .replace(/（/g, "(")
            .replace(/）/g, ")")
            .trim();
        const jpNameToStudentId = new Map();
        const jpNameToBaseName = new Map();
        const galleryCharsPath = path.join(rootDir, "public/data/galleryCharacters.json");
        if (fs.existsSync(galleryCharsPath)) {
          try {
            const gChars = JSON.parse(fs.readFileSync(galleryCharsPath, "utf8"));
            if (Array.isArray(gChars)) {
              for (const gc of gChars) {
                if (!gc?.baseName) continue;
                jpNameToBaseName.set(gc.baseName, gc.baseName);
                jpNameToBaseName.set(normalizeJpName(gc.baseName), gc.baseName);
                if (gc.name) {
                  jpNameToBaseName.set(gc.name, gc.baseName);
                  jpNameToBaseName.set(normalizeJpName(gc.name), gc.baseName);
                }
              }
            }
          } catch {
            // ignore optional galleryCharacters load error
          }
        }
        for (const st of students) {
          if (st.name) {
            jpNameToStudentId.set(st.name, st.id);
            jpNameToStudentId.set(normalizeJpName(st.name), st.id);
          }
          if (st.baseName) {
            jpNameToBaseName.set(st.baseName, st.baseName);
            jpNameToBaseName.set(normalizeJpName(st.baseName), st.baseName);
            if (st.name) {
              jpNameToBaseName.set(st.name, st.baseName);
              jpNameToBaseName.set(normalizeJpName(st.name), st.baseName);
            }
          }
        }
        const resolveJpBases = (item) => {
          const out = new Set();
          const candidates = [
            ...(Array.isArray(item.characters) ? item.characters : []),
            ...(item.studentName ? [item.studentName] : []),
          ];
          for (const rawName of candidates) {
            const cleaned = String(rawName || "").trim();
            if (!cleaned) continue;
            const norm = normalizeJpName(cleaned);
            const stripped = normalizeJpName(cleaned.replace(/[（(][^）)]*[）)]/g, ""));
            const found =
              jpNameToBaseName.get(cleaned) ||
              jpNameToBaseName.get(norm) ||
              jpNameToBaseName.get(stripped);
            if (found) {
              out.add(found);
            } else {
              // Keep unimplemented / named NPC characters so they remain searchable in gallery
              out.add(cleaned);
            }
          }
          return [...out];
        };
        const hasEpisode = (list, epNum, r2Key) => {
          if (list.some((x) => x.k === r2Key)) return true;
          if (!epNum) return false;
          return list.some((x) => {
            const m = String(x.l || "").match(/(?:第|#)\s*0*(\d+)/);
            return m && Number(m[1]) === Number(epNum);
          });
        };

        const sortedMediaList = [...mediaList].sort(
          (a, b) => (Number(a?.episode) || 999999) - (Number(b?.episode) || 999999)
        );
        let mergedMuseCount = 0;
        for (const m of sortedMediaList) {
          if (!m || !m.r2Key || !m.kind) continue;
          const baseNames = resolveJpBases(m);
          const resolveMuseYonkomaCaption = (item) => {
            if (typeof item.notes === "string" && item.notes.trim()) {
              return item.notes.trim();
            }
            const t = typeof item.title === "string" ? item.title.trim() : "";
            if (t && !/^ぶるーあーかいぶっ[！!]?\s*第\d+話$/.test(t)) {
              return t;
            }
            return undefined;
          };
          if (m.kind === "yonkoma_jp") {
            if (hasEpisode(yonkoma, m.episode, m.r2Key)) continue;
            const idx = yonkoma.length;
            const caption = resolveMuseYonkomaCaption(m);
            yonkoma.push({
              k: m.r2Key,
              l: m.episode ? `第${m.episode}話` : m.title || m.id,
              ...(caption ? { c: caption } : {}),
              ...(m.sourceUrl ? { x: m.sourceUrl } : {}),
            });
            for (const b of baseNames) {
              const rec = ensureByBase(b);
              if (!rec.y) rec.y = [];
              if (!rec.y.includes(idx)) rec.y.push(idx);
            }
            mergedMuseCount++;
          } else if (m.kind === "yonkoma_en") {
            if (hasEpisode(yonkomaEn, m.episode, m.r2Key)) continue;
            const idx = yonkomaEn.length;
            const caption = resolveMuseYonkomaCaption(m);
            yonkomaEn.push({
              k: m.r2Key,
              l: m.episode ? `第${m.episode}話` : m.title || m.id,
              ...(caption ? { c: caption } : {}),
              ...(m.sourceUrl ? { x: m.sourceUrl } : {}),
            });
            for (const b of baseNames) {
              const rec = ensureByBase(b);
              if (!rec.ye) rec.ye = [];
              if (!rec.ye.includes(idx)) rec.ye.push(idx);
            }
            mergedMuseCount++;
          } else if (m.kind === "fankit") {
            const label = m.episode ? `ファンキット #${m.episode}` : m.title || "ファンキット";
            if (hasEpisode(fankit, m.episode, m.r2Key) || fankit.some((x) => x.l === label)) {
              continue;
            }
            const idx = fankit.length;
            fankit.push({ k: m.r2Key, l: label });
            for (const b of baseNames) {
              const rec = ensureByBase(b);
              if (!rec.f) rec.f = [];
              if (!rec.f.includes(idx)) rec.f.push(idx);
            }
            mergedMuseCount++;
          } else if (
            m.kind === "card_jp" ||
            m.kind === "card_en" ||
            m.kind === "banner_jp" ||
            m.kind === "banner_en"
          ) {
            const sid =
              m.studentId ||
              (m.studentName
                ? jpNameToStudentId.get(m.studentName) ||
                  jpNameToStudentId.get(normalizeJpName(m.studentName))
                : undefined);
            if (!sid) continue;
            const target = ensureById(sid);
            if (m.kind === "card_jp") {
              if (target.cards && target.cards.length > 0) continue;
              target.cards = [m.sourceUrl ? { k: m.r2Key, x: m.sourceUrl } : { k: m.r2Key }];
            } else if (m.kind === "card_en") {
              if (target.cardsEn && target.cardsEn.length > 0) continue;
              target.cardsEn = [m.sourceUrl ? { k: m.r2Key, x: m.sourceUrl } : { k: m.r2Key }];
            } else if (m.kind === "banner_jp") {
              if (target.banners && target.banners.length > 0) continue;
              target.banners = [m.r2Key];
            } else if (m.kind === "banner_en") {
              if (target.bannersEn && target.bannersEn.length > 0) continue;
              target.bannersEn = [m.r2Key];
            }
            mergedMuseCount++;
          }
        }
        if (mergedMuseCount > 0) {
          console.log(`Merged ${mergedMuseCount} pre-Wiki Muse media item(s) from upcomingMedia.json.`);
        }
      }
    } catch (err) {
      console.warn(`Could not merge public/data/upcomingMedia.json: ${err.message}`);
    }
  }

  const outPath = path.join(rootDir, "public/data/studentMediaCatalog.json");
  const nextComparable = { byId, yonkoma, yonkomaEn, aoharu, fankit, byBase };
  if (fs.existsSync(outPath)) {
    try {
      const prev = JSON.parse(fs.readFileSync(outPath, "utf8"));
      const prevComparable = {
        byId: prev.byId,
        yonkoma: prev.yonkoma,
        yonkomaEn: prev.yonkomaEn,
        aoharu: prev.aoharu,
        fankit: prev.fankit,
        byBase: prev.byBase,
      };
      if (JSON.stringify(prevComparable) === JSON.stringify(nextComparable)) {
        console.log("No student media content changes detected; keeping existing studentMediaCatalog.json.");
        return;
      }
      console.log(
        `Student media diff: byId ${Object.keys(prev.byId || {}).length}->${Object.keys(byId).length}, YonkomaJP ${(prev.yonkoma || []).length}->${yonkoma.length}, YonkomaEN ${(prev.yonkomaEn || []).length}->${yonkomaEn.length}, Aoharu ${(prev.aoharu || []).length}->${aoharu.length}, Fankit ${(prev.fankit || []).length}->${fankit.length}`
      );
    } catch {
      // Proceed to overwrite malformed previous file
    }
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    byId,
    yonkoma,
    yonkomaEn,
    aoharu,
    fankit,
    byBase,
  };

  fs.writeFileSync(outPath, JSON.stringify(payload), "utf8");
  const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);

  const idsWithCards = Object.values(byId).filter((v) => v.cards?.length).length;
  const idsWithBanners = Object.values(byId).filter((v) => v.banners?.length).length;
  const idsWithCardsEn = Object.values(byId).filter((v) => v.cardsEn?.length).length;
  const idsWithBannersEn = Object.values(byId).filter((v) => v.bannersEn?.length).length;
  const cardXLinks = Object.values(byId).reduce(
    (acc, v) => acc + (v.cards || []).filter((c) => Boolean(c.x)).length,
    0
  );
  const cardEnXLinks = Object.values(byId).reduce(
    (acc, v) => acc + (v.cardsEn || []).filter((c) => Boolean(c.x)).length,
    0
  );

  console.log("=== Student Media Catalog Build Summary ===");
  console.log(`Output: ${outPath} (${sizeKb} KB)`);
  console.log(`Total catalog students: ${students.length}`);
  console.log(`JP Intro cards: ${idsWithCards} (X URLs: ${cardXLinks}), PU banners: ${idsWithBanners}`);
  console.log(`Global Intro cards: ${idsWithCardsEn} (X URLs: ${cardEnXLinks}), PU banners: ${idsWithBannersEn}`);
  console.log(
    `Yonkoma JP: ${yonkoma.length}, Yonkoma Global: ${yonkomaEn.length}, Aoharu: ${aoharu.length}, Fankit: ${fankit.length}`
  );
  console.log(`Base characters with comics/fankit: ${Object.keys(byBase).length}`);
  if (unmatchedCards.length > 0) {
    console.log(`Unmatched Card_Jp (${unmatchedCards.length}):`, unmatchedCards);
  }
  if (unmatchedCardsEn.length > 0) {
    console.log(`Unmatched Card_En (${unmatchedCardsEn.length}):`, unmatchedCardsEn);
  }
  if (unmatchedBanners.length > 0) {
    console.log(`Unmatched Banner_Jp (${unmatchedBanners.length}):`, unmatchedBanners);
  }
  if (unmatchedBannersEn.length > 0) {
    console.log(`Unmatched Banner_En (${unmatchedBannersEn.length}):`, unmatchedBannersEn);
  }
  if (unmatchedBaseCats.size > 0) {
    console.log(
      `Unmatched character categories (${unmatchedBaseCats.size}):`,
      [...unmatchedBaseCats].slice(0, 40)
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

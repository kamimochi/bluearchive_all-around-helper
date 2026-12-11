import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const TEASERS_PATH = path.join(ROOT, "public", "data", "upcomingTeasers.json");
const MEDIA_PATH = path.join(ROOT, "public", "data", "upcomingMedia.json");
const PRUNE_AFTER_DAYS = 14;
const MAX_PROCESSED_DISCORD_IDS = 500;
const MAX_UNPARSED_INBOX = 30;

const ALLOWED_MEDIA_KINDS = new Set([
  "yonkoma_jp",
  "yonkoma_en",
  "card_jp",
  "card_en",
  "banner_jp",
  "banner_en",
  "fankit",
]);
const ALLOWED_MEDIA_EXTS = new Set(["jpg", "jpeg", "png", "webp", "gif"]);

function loadEnvLocal() {
  const envPath = path.join(ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

const ALLOWED_CATEGORIES = new Set([
  "event",
  "gacha",
  "total_assault",
  "grand_assault",
  "limit_break",
  "jfd",
  "campaign",
  "external",
]);

const ALLOWED_GACHA_KINDS = new Set([
  "pickup",
  "limited",
  "fes",
  "select_pickup",
  "select_limited",
  "select_fes",
]);

const ANNOUNCEMENT_KEYWORDS = [
  "ピックアップ",
  "大決戦",
  "総力戦",
  "合同火力演習",
  "制約解除決戦",
  "復刻",
  "ぶるーあーかいぶっ",
  "ファンキット",
  "メンテナンス",
  "イベント開催",
  "新生徒",
];

function parseArgs(argv) {
  let dryRun = false;
  let payloadFile = "";
  let summaryOut = "";
  for (const arg of argv) {
    if (arg === "--dry-run") dryRun = true;
    else if (arg.startsWith("--payload-file=")) payloadFile = arg.slice("--payload-file=".length).trim();
    else if (arg.startsWith("--summary-out=")) summaryOut = arg.slice("--summary-out=".length).trim();
  }
  return { dryRun, payloadFile, summaryOut };
}

function loadExistingStore() {
  const empty = {
    version: 1,
    updatedAt: null,
    items: [],
    processedDiscordIds: [],
    unparsedInbox: [],
  };
  if (!fs.existsSync(TEASERS_PATH)) return empty;
  try {
    const raw = JSON.parse(fs.readFileSync(TEASERS_PATH, "utf8"));
    const items = Array.isArray(raw?.items)
      ? raw.items
      : Array.isArray(raw?.events)
        ? raw.events
        : Array.isArray(raw)
          ? raw
          : [];
    return {
      version: Number(raw?.version) || 1,
      updatedAt: typeof raw?.updatedAt === "string" ? raw.updatedAt : null,
      items,
      processedDiscordIds: Array.isArray(raw?.processedDiscordIds)
        ? raw.processedDiscordIds.filter((x) => typeof x === "string")
        : [],
      unparsedInbox: Array.isArray(raw?.unparsedInbox) ? raw.unparsedInbox : [],
    };
  } catch (err) {
    console.warn(`[ingest-teasers] Failed to read existing upcomingTeasers.json: ${err.message}`);
    return empty;
  }
}

function loadExistingMediaStore() {
  const empty = { version: 1, updatedAt: null, media: [] };
  if (!fs.existsSync(MEDIA_PATH)) return empty;
  try {
    const raw = JSON.parse(fs.readFileSync(MEDIA_PATH, "utf8"));
    return {
      version: Number(raw?.version) || 1,
      updatedAt: typeof raw?.updatedAt === "string" ? raw.updatedAt : null,
      media: Array.isArray(raw?.media) ? raw.media : [],
    };
  } catch (err) {
    console.warn(`[ingest-teasers] Failed to read existing upcomingMedia.json: ${err.message}`);
    return empty;
  }
}

function extractItemsAndMedia(parsed) {
  const items = [];
  const media = [];
  if (!parsed || typeof parsed !== "object") return { items, media };
  if (Array.isArray(parsed)) {
    for (const el of parsed) {
      if (el && typeof el === "object" && typeof el.kind === "string") {
        media.push(el);
      } else {
        items.push(el);
      }
    }
    return { items, media };
  }
  if (Array.isArray(parsed.items)) items.push(...parsed.items);
  if (Array.isArray(parsed.events)) items.push(...parsed.events);
  if (Array.isArray(parsed.media)) media.push(...parsed.media);
  if (!Array.isArray(parsed.items) && !Array.isArray(parsed.events) && !Array.isArray(parsed.media)) {
    if (typeof parsed.kind === "string") {
      media.push(parsed);
    } else if (typeof parsed.id === "string" || typeof parsed.title === "string") {
      items.push(parsed);
    }
  }
  return { items, media };
}

function inferImageExtension(imageUrl) {
  try {
    const u = new URL(imageUrl);
    const fmt = (u.searchParams.get("format") || "").toLowerCase().trim();
    if (ALLOWED_MEDIA_EXTS.has(fmt)) return fmt;
    const extMatch = u.pathname.toLowerCase().match(/\.([a-z0-9]+)$/);
    if (extMatch && ALLOWED_MEDIA_EXTS.has(extMatch[1])) return extMatch[1];
  } catch {
    // ignore URL parse error; default below
  }
  return "jpg";
}

function validateMediaItem(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, reason: "media item is not an object" };
  }
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  if (!/^[a-zA-Z0-9_-]{3,80}$/.test(id)) {
    return { ok: false, reason: `invalid media id: ${id || "(empty)"}` };
  }
  const kind = typeof raw.kind === "string" ? raw.kind.trim() : "";
  if (!ALLOWED_MEDIA_KINDS.has(kind)) {
    return { ok: false, reason: `unsupported media kind for ${id}: ${kind || "(empty)"}` };
  }
  const imageUrl = typeof raw.imageUrl === "string" ? raw.imageUrl.trim() : "";
  if (!imageUrl || /[\r\n\0]/.test(imageUrl) || !imageUrl.startsWith("https://")) {
    return { ok: false, reason: `disallowed imageUrl protocol for media ${id}` };
  }

  const ext = inferImageExtension(imageUrl);
  const out = {
    id,
    kind,
    imageUrl,
    r2Key: `muse-media/${id}.${ext}`,
  };

  if (raw.episode !== undefined && raw.episode !== null && raw.episode !== "") {
    const ep = Number(raw.episode);
    if (Number.isInteger(ep) && ep > 0) out.episode = ep;
  }
  const title = normalizeOptionalStr(raw.title, 120);
  if (title) out.title = title;
  if (raw.studentId !== undefined && raw.studentId !== null && raw.studentId !== "") {
    const sid = Number(raw.studentId);
    if (Number.isInteger(sid) && sid > 0) out.studentId = sid;
  }
  const studentName = normalizeOptionalStr(raw.studentName, 80);
  if (studentName) out.studentName = studentName;
  if (Array.isArray(raw.characters)) {
    const chars = [];
    for (const c of raw.characters) {
      if (typeof c !== "string") continue;
      const trimmed = c.trim();
      if (trimmed && !chars.includes(trimmed)) {
        chars.push(trimmed.slice(0, 60));
        if (chars.length >= 20) break;
      }
    }
    if (chars.length > 0) out.characters = chars;
  }
  if (raw.sourceUrl !== undefined && raw.sourceUrl !== null && String(raw.sourceUrl).trim() !== "") {
    const srcUrl = String(raw.sourceUrl).trim();
    if (/[\r\n\0]/.test(srcUrl) || !srcUrl.startsWith("https://")) {
      return { ok: false, reason: `disallowed sourceUrl protocol for media ${id}` };
    }
    out.sourceUrl = srcUrl;
  }
  const source = normalizeOptionalStr(raw.source, 60);
  out.source = source || "muse";
  const notes = normalizeOptionalStr(raw.notes, 400);
  if (notes) out.notes = notes;
  return { ok: true, item: out };
}

function isAllowedUrl(url) {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed || /[\r\n\0]/.test(trimmed)) return false;
  return trimmed.startsWith("https://") || trimmed.startsWith("/images/");
}

function normalizeOptionalStr(val, maxLen = 500) {
  if (typeof val !== "string") return undefined;
  const s = val.trim();
  if (!s) return undefined;
  return s.slice(0, maxLen);
}

function validateTeaserItem(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, reason: "not an object" };
  }
  const category = typeof raw.category === "string" && raw.category.trim() ? raw.category.trim() : "event";
  if (!ALLOWED_CATEGORIES.has(category)) {
    return { ok: false, reason: `unsupported category: ${category}` };
  }
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  if (!/^[a-zA-Z0-9_-]{3,80}$/.test(id)) {
    return { ok: false, reason: `invalid id: ${id || "(empty)"}` };
  }
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  if (title.length < 1 || title.length > 120) {
    return { ok: false, reason: `invalid title length for ${id}` };
  }
  const startIso = typeof raw.startIso === "string" ? raw.startIso.trim() : "";
  const endIso = typeof raw.endIso === "string" ? raw.endIso.trim() : "";
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return { ok: false, reason: `invalid startIso/endIso for ${id}` };
  }

  const urlFields = ["bannerUrl", "logoUrl", "linkUrl", "sourceUrl"];
  const normalizedUrls = {};
  for (const field of urlFields) {
    if (raw[field] !== undefined && raw[field] !== null && String(raw[field]).trim() !== "") {
      if (!isAllowedUrl(String(raw[field]))) {
        return { ok: false, reason: `disallowed ${field} protocol for ${id}` };
      }
      normalizedUrls[field] = String(raw[field]).trim();
    }
  }

  let students;
  if (raw.students !== undefined) {
    if (!Array.isArray(raw.students)) {
      return { ok: false, reason: `students must be an array for ${id}` };
    }
    const cleanStudents = [];
    for (const s of raw.students) {
      if (!s || typeof s !== "object") continue;
      const sid = Number(s.id);
      const sname = typeof s.name === "string" ? s.name.trim() : "";
      if (Number.isInteger(sid) && sid > 0 && sname) {
        cleanStudents.push({ id: sid, name: sname.slice(0, 60) });
      }
    }
    if (cleanStudents.length > 0) students = cleanStudents;
  }

  const out = {
    id,
    category,
    title,
    startIso,
    endIso,
  };
  const subTitle = normalizeOptionalStr(raw.subTitle, 200);
  if (subTitle) out.subTitle = subTitle;
  if (raw.isRerun !== undefined) out.isRerun = Boolean(raw.isRerun);
  if (raw.important !== undefined) out.important = Boolean(raw.important);
  if (typeof raw.gachaKind === "string" && ALLOWED_GACHA_KINDS.has(raw.gachaKind.trim())) {
    out.gachaKind = raw.gachaKind.trim();
  }
  if (raw.eventSchaleId !== undefined && Number.isInteger(Number(raw.eventSchaleId)) && Number(raw.eventSchaleId) > 0) {
    out.eventSchaleId = Number(raw.eventSchaleId);
  }
  if (students) out.students = students;
  for (const field of ["terrain", "bossName", "attackType", "armorType", "tag", "notes", "source"]) {
    const val = normalizeOptionalStr(raw[field], field === "notes" ? 800 : 100);
    if (val) out[field] = val;
  }
  Object.assign(out, normalizedUrls);
  return { ok: true, item: out };
}

function collectJsonCodeBlocks(text) {
  const blocks = [];
  if (!text) return blocks;
  const re = /```(?:json)?\s*([\s\S]*?)\s*```/gi;
  let m;
  while ((m = re.exec(text)) !== null) {
    const inner = m[1].trim();
    if (inner) blocks.push(inner);
  }
  return blocks;
}

function isOfficialBaPost(text) {
  if (!text) return false;
  if (/https?:\/\/(?:x\.com|twitter\.com|fxtwitter\.com|vxtwitter\.com)\/(?:Blue_ArchiveJP|EN_BlueArchive)\b/i.test(text)) {
    return true;
  }
  if (/Blue_ArchiveJP|EN_BlueArchive/i.test(text)) {
    return true;
  }
  return ANNOUNCEMENT_KEYWORDS.some((kw) => text.includes(kw));
}

async function fetchDiscordChannelMessages(token, channelId) {
  const url = `https://discord.com/api/v10/channels/${encodeURIComponent(channelId)}/messages?limit=100`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bot ${token}`,
      "User-Agent": "BAStoryReader-Automation/1.0 (+https://ba-story-reader.vercel.app)",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Discord API HTTP ${res.status}: ${body.slice(0, 200)}`);
  }
  const messages = await res.json();
  return Array.isArray(messages) ? messages : [];
}

async function main() {
  loadEnvLocal();
  const { dryRun, payloadFile, summaryOut } = parseArgs(process.argv.slice(2));
  const store = loadExistingStore();
  const mediaStore = loadExistingMediaStore();
  const candidates = [];
  const mediaCandidates = [];
  const summary = {
    addedItems: [],
    updatedItems: [],
    addedMedia: [],
    updatedMedia: [],
    rejectedCount: 0,
    rejectedReasons: [],
    newUnparsedPosts: [],
    discordChecked: false,
    changed: false,
    mediaChanged: false,
  };

  // Input source A (older->newer): Discord notification channel polling
  const discordToken = (process.env.DISCORD_BOT_TOKEN || "").trim();
  const discordChannelId = (process.env.DISCORD_SOURCE_CHANNEL_ID || "").trim();
  const seenDiscordSet = new Set(store.processedDiscordIds);
  const nextProcessedDiscordIds = [...store.processedDiscordIds];
  const nextUnparsedInbox = [...store.unparsedInbox];

  if (discordToken && discordChannelId) {
    summary.discordChecked = true;
    const messages = await fetchDiscordChannelMessages(discordToken, discordChannelId);
    // Process oldest -> newest so order is chronological
    const chronological = [...messages].reverse();
    for (const msg of chronological) {
      const msgId = typeof msg?.id === "string" ? msg.id : "";
      if (!msgId || seenDiscordSet.has(msgId)) continue;

      seenDiscordSet.add(msgId);
      nextProcessedDiscordIds.push(msgId);

      const parts = [];
      if (typeof msg.content === "string" && msg.content.trim()) parts.push(msg.content.trim());
      if (Array.isArray(msg.embeds)) {
        for (const emb of msg.embeds) {
          if (emb?.title) parts.push(String(emb.title));
          if (emb?.description) parts.push(String(emb.description));
          if (emb?.url) parts.push(String(emb.url));
        }
      }
      const combinedText = parts.join("\n").trim();
      if (!combinedText) continue;

      const jsonBlocks = collectJsonCodeBlocks(combinedText);
      let foundStructured = false;
      for (const block of jsonBlocks) {
        try {
          const parsed = JSON.parse(block);
          const { items, media } = extractItemsAndMedia(parsed);
          if (items.length > 0 || media.length > 0) {
            foundStructured = true;
            for (const item of items) candidates.push({ raw: item, defaultSource: "discord-json" });
            for (const m of media) mediaCandidates.push({ raw: m, defaultSource: "discord-json" });
          }
        } catch {
          // Ignore invalid json blocks and fall back to announcement check
        }
      }

      if (!foundStructured && isOfficialBaPost(combinedText)) {
        const snippet = combinedText.replace(/\s+/g, " ").slice(0, 240);
        const urlMatch = combinedText.match(/https?:\/\/(?:x\.com|twitter\.com|fxtwitter\.com|vxtwitter\.com)\/\S+/i);
        const unparsedEntry = {
          messageId: msgId,
          timestamp: msg.timestamp || new Date().toISOString(),
          url: urlMatch ? urlMatch[0] : undefined,
          excerpt: snippet,
        };
        nextUnparsedInbox.push(unparsedEntry);
        summary.newUnparsedPosts.push(unparsedEntry);
      }
    }
  }

  // Input source B (highest precedence): TEASER_PAYLOAD_JSON or --payload-file (supports raw JSON or Markdown with ```json blocks)
  let directPayloadRaw = "";
  if (payloadFile) {
    if (!fs.existsSync(payloadFile)) {
      throw new Error(`Payload file not found: ${payloadFile}`);
    }
    directPayloadRaw = fs.readFileSync(payloadFile, "utf8").trim();
  } else if (process.env.TEASER_PAYLOAD_JSON && process.env.TEASER_PAYLOAD_JSON.trim()) {
    directPayloadRaw = process.env.TEASER_PAYLOAD_JSON.trim();
  }

  if (directPayloadRaw) {
    let parsedAny = false;
    try {
      const parsed = JSON.parse(directPayloadRaw);
      parsedAny = true;
      const { items, media } = extractItemsAndMedia(parsed);
      if (items.length === 0 && media.length === 0) {
        console.warn("[ingest-teasers] TEASER_PAYLOAD_JSON contained 0 items and 0 media entries.");
      }
      for (const item of items) candidates.push({ raw: item, defaultSource: "muse" });
      for (const m of media) mediaCandidates.push({ raw: m, defaultSource: "muse" });
    } catch (directErr) {
      const blocks = collectJsonCodeBlocks(directPayloadRaw);
      for (const block of blocks) {
        try {
          const parsed = JSON.parse(block);
          const { items, media } = extractItemsAndMedia(parsed);
          if (items.length > 0 || media.length > 0) {
            parsedAny = true;
            for (const item of items) candidates.push({ raw: item, defaultSource: "muse" });
            for (const m of media) mediaCandidates.push({ raw: m, defaultSource: "muse" });
          }
        } catch {
          // Skip non-JSON fenced blocks (e.g. prose code blocks)
        }
      }
      if (!parsedAny) {
        throw new Error(`Invalid TEASER_PAYLOAD_JSON: ${directErr.message}`);
      }
    }
  }

  // Merge validated items into store map
  const itemMap = new Map();
  for (const existing of store.items) {
    const v = validateTeaserItem(existing);
    if (v.ok) {
      itemMap.set(v.item.id, v.item);
    }
  }

  for (const { raw, defaultSource } of candidates) {
    const v = validateTeaserItem(raw);
    if (!v.ok) {
      summary.rejectedCount++;
      summary.rejectedReasons.push(v.reason);
      console.warn(`[ingest-teasers] Rejected candidate: ${v.reason}`);
      continue;
    }
    if (!v.item.source && defaultSource) {
      v.item.source = defaultSource;
    }
    const prev = itemMap.get(v.item.id);
    if (!prev) {
      itemMap.set(v.item.id, v.item);
      summary.addedItems.push({ id: v.item.id, category: v.item.category, title: v.item.title });
    } else if (JSON.stringify(prev) !== JSON.stringify(v.item)) {
      itemMap.set(v.item.id, v.item);
      summary.updatedItems.push({ id: v.item.id, category: v.item.category, title: v.item.title });
    }
  }

  // Prune expired (> 14 days past endIso) and clamp history arrays
  const pruneCutoffMs = Date.now() - PRUNE_AFTER_DAYS * 86400 * 1000;
  const nextItems = [...itemMap.values()]
    .filter((it) => Date.parse(it.endIso) >= pruneCutoffMs)
    .sort((a, b) => Date.parse(b.startIso) - Date.parse(a.startIso) || a.id.localeCompare(b.id));

  const trimmedProcessedIds = nextProcessedDiscordIds.slice(-MAX_PROCESSED_DISCORD_IDS);
  const trimmedUnparsedInbox = nextUnparsedInbox.slice(-MAX_UNPARSED_INBOX);

  const prevComparable = {
    version: store.version,
    items: store.items,
    processedDiscordIds: store.processedDiscordIds,
    unparsedInbox: store.unparsedInbox,
  };
  const nextComparable = {
    version: 1,
    items: nextItems,
    processedDiscordIds: trimmedProcessedIds,
    unparsedInbox: trimmedUnparsedInbox,
  };

  summary.changed = JSON.stringify(prevComparable) !== JSON.stringify(nextComparable);

  // Merge validated media entries into mediaMap
  const mediaMap = new Map();
  for (const existing of mediaStore.media) {
    const v = validateMediaItem(existing);
    if (v.ok) {
      mediaMap.set(v.item.id, v.item);
    }
  }

  for (const { raw, defaultSource } of mediaCandidates) {
    const v = validateMediaItem(raw);
    if (!v.ok) {
      summary.rejectedCount++;
      summary.rejectedReasons.push(v.reason);
      console.warn(`[ingest-teasers] Rejected media candidate: ${v.reason}`);
      continue;
    }
    if (!v.item.source && defaultSource) {
      v.item.source = defaultSource;
    }
    const prev = mediaMap.get(v.item.id);
    if (!prev) {
      mediaMap.set(v.item.id, v.item);
      summary.addedMedia.push({ id: v.item.id, kind: v.item.kind, title: v.item.title || v.item.studentName || v.item.id });
    } else if (JSON.stringify(prev) !== JSON.stringify(v.item)) {
      mediaMap.set(v.item.id, v.item);
      summary.updatedMedia.push({ id: v.item.id, kind: v.item.kind, title: v.item.title || v.item.studentName || v.item.id });
    }
  }

  const nextMediaList = [...mediaMap.values()].sort((a, b) => a.id.localeCompare(b.id));
  summary.mediaChanged =
    JSON.stringify({ version: mediaStore.version, media: mediaStore.media }) !==
    JSON.stringify({ version: 1, media: nextMediaList });

  if (summary.changed && !dryRun) {
    const nextStore = {
      version: 1,
      updatedAt: new Date().toISOString(),
      items: nextItems,
      processedDiscordIds: trimmedProcessedIds,
      unparsedInbox: trimmedUnparsedInbox,
    };
    fs.mkdirSync(path.dirname(TEASERS_PATH), { recursive: true });
    fs.writeFileSync(TEASERS_PATH, JSON.stringify(nextStore, null, 2) + "\n", "utf8");
    console.log(
      `[ingest-teasers] Updated ${TEASERS_PATH} (items: ${nextItems.length}, +${summary.addedItems.length} / ~${summary.updatedItems.length}, unparsed: +${summary.newUnparsedPosts.length})`
    );
  } else {
    console.log(
      `[ingest-teasers] ${dryRun ? "[dry-run] " : ""}No schedule teaser changes written (items: ${nextItems.length}, +${summary.addedItems.length} / ~${summary.updatedItems.length}, rejected: ${summary.rejectedCount}, unparsed: +${summary.newUnparsedPosts.length}).`
    );
  }

  if (summary.mediaChanged && !dryRun) {
    const nextMediaStore = {
      version: 1,
      updatedAt: new Date().toISOString(),
      media: nextMediaList,
    };
    fs.mkdirSync(path.dirname(MEDIA_PATH), { recursive: true });
    fs.writeFileSync(MEDIA_PATH, JSON.stringify(nextMediaStore, null, 2) + "\n", "utf8");
    console.log(
      `[ingest-teasers] Updated ${MEDIA_PATH} (media: ${nextMediaList.length}, +${summary.addedMedia.length} / ~${summary.updatedMedia.length})`
    );
  } else {
    console.log(
      `[ingest-teasers] ${dryRun ? "[dry-run] " : ""}No media changes written (media: ${nextMediaList.length}, +${summary.addedMedia.length} / ~${summary.updatedMedia.length}).`
    );
  }

  if (summaryOut) {
    fs.mkdirSync(path.dirname(summaryOut), { recursive: true });
    fs.writeFileSync(summaryOut, JSON.stringify(summary, null, 2), "utf8");
  }
}

main().catch((err) => {
  console.error("[ingest-teasers] Error:", err);
  process.exit(1);
});

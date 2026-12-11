import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const DEFAULT_MAX_UPLOADS = 100;
const MAX_OBJECT_BYTES = 20 * 1024 * 1024; // 20 MB
const USER_AGENT =
  "Mozilla/5.0 (compatible; BAStoryReader-R2Sync/1.0; +https://ba-story-reader.vercel.app)";

const ORIGIN_PREFIXES = [
  { origin: "https://static.wikitide.net/bluearchivewiki/", r2Prefix: "wiki/" },
  { origin: "https://schaledb.com/", r2Prefix: "schaledb/" },
];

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
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function parseArgs(argv) {
  let dryRun = false;
  let scanAll = false;
  let maxUploads = DEFAULT_MAX_UPLOADS;
  let summaryOut = "";
  for (const arg of argv) {
    if (arg === "--dry-run") dryRun = true;
    else if (arg === "--all") scanAll = true;
    else if (arg.startsWith("--max-uploads=")) {
      const n = Number(arg.slice("--max-uploads=".length));
      if (Number.isInteger(n) && n > 0) maxUploads = n;
    } else if (arg.startsWith("--summary-out=")) {
      summaryOut = arg.slice("--summary-out=".length).trim();
    }
  }
  return { dryRun, scanAll, maxUploads, summaryOut };
}

function decodeSegmentSafe(seg) {
  try {
    return decodeURIComponent(seg);
  } catch {
    return seg;
  }
}

function encodeRfc3986(str) {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function encodeRfc3986Segment(seg) {
  return encodeRfc3986(decodeSegmentSafe(seg));
}

function encodeUriPathSegments(key) {
  return key
    .replace(/^\/+/, "")
    .split("/")
    .map((seg) => encodeURIComponent(decodeSegmentSafe(seg)))
    .join("/");
}

function normalizeR2Key(rawKey) {
  return rawKey
    .replace(/^\/+/, "")
    .split("/")
    .map((seg) => decodeSegmentSafe(seg))
    .join("/");
}

function hmacSha256(key, data) {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function sha256Hex(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function buildCanonicalObjectUri(bucketName, objectKey) {
  const cleanKey = objectKey.replace(/^\/+/, "");
  const encodedKey = cleanKey.split("/").map(encodeRfc3986Segment).join("/");
  return `/${encodeRfc3986Segment(bucketName)}/${encodedKey}`;
}

function signS3({
  accountId,
  accessKeyId,
  secretAccessKey,
  bucketName,
  method,
  objectKey,
  payloadHash,
  contentType,
  cacheControl,
}) {
  const host = `${accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = buildCanonicalObjectUri(bucketName, objectKey);
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const region = "auto";
  const service = "s3";

  const headersMap = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (cacheControl) headersMap["cache-control"] = cacheControl;
  if (contentType) headersMap["content-type"] = contentType;

  const headerKeys = Object.keys(headersMap).sort();
  const canonicalHeaders = headerKeys.map((k) => `${k}:${headersMap[k]}\n`).join("");
  const signedHeaders = headerKeys.join(";");

  const canonicalRequest = [
    method,
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256("AWS4" + secretAccessKey, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const sig = hmacSha256(kSigning, stringToSign).toString("hex");

  const auth = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${sig}`;
  const headers = {
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    Authorization: auth,
  };
  if (cacheControl) headers["Cache-Control"] = cacheControl;
  if (contentType) headers["Content-Type"] = contentType;

  return {
    url: `https://${host}${canonicalUri}`,
    headers,
  };
}

function guessContentType(key, upstreamType) {
  const lower = key.toLowerCase();
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (upstreamType && upstreamType !== "application/octet-stream") return upstreamType;
  return "application/octet-stream";
}

function resolveOriginUrl(decodedKey) {
  for (const { origin, r2Prefix } of ORIGIN_PREFIXES) {
    if (decodedKey.startsWith(r2Prefix)) {
      const rest = decodedKey.slice(r2Prefix.length);
      return origin + encodeUriPathSegments(rest);
    }
  }
  return null;
}

function urlToR2Key(urlStr) {
  if (typeof urlStr !== "string") return null;
  for (const { origin, r2Prefix } of ORIGIN_PREFIXES) {
    if (urlStr.startsWith(origin)) {
      return normalizeR2Key(r2Prefix + urlStr.slice(origin.length));
    }
  }
  return null;
}

function readGitHeadFile(relPath) {
  try {
    return execFileSync("git", ["show", `HEAD:${relPath}`], {
      cwd: ROOT,
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return null;
  }
}

function extractMediaCatalogWikiKeys(rawJson) {
  const keys = new Set();
  if (!rawJson) return keys;
  const re = /"(wiki\/[^"]+)"/g;
  let m;
  while ((m = re.exec(rawJson)) !== null) {
    keys.add(normalizeR2Key(m[1]));
  }
  return keys;
}

function extractScheduleOriginKeys(rawJson) {
  const keys = new Set();
  if (!rawJson) return keys;
  const re = /"(https:\/\/(?:static\.wikitide\.net\/bluearchivewiki|schaledb\.com)\/[^"]+)"/g;
  let m;
  while ((m = re.exec(rawJson)) !== null) {
    const k = urlToR2Key(m[1]);
    if (k) keys.add(k);
  }
  return keys;
}

function collectCandidateTasks(scanAll) {
  const taskMap = new Map();
  const addKeyTask = (key) => {
    if (!key || key.startsWith("muse-media/") || taskMap.has(key)) return;
    const originUrl = resolveOriginUrl(key);
    if (originUrl) taskMap.set(key, { key, originUrl });
  };

  const mediaRel = "public/data/studentMediaCatalog.json";
  const mediaAbs = path.join(ROOT, mediaRel);
  if (fs.existsSync(mediaAbs)) {
    const curRaw = fs.readFileSync(mediaAbs, "utf8");
    const curKeys = extractMediaCatalogWikiKeys(curRaw);
    if (scanAll) {
      for (const k of curKeys) addKeyTask(k);
    } else {
      const headRaw = readGitHeadFile(mediaRel);
      if (headRaw !== null && headRaw !== curRaw) {
        const prevKeys = extractMediaCatalogWikiKeys(headRaw);
        for (const k of curKeys) {
          if (!prevKeys.has(k)) addKeyTask(k);
        }
      }
    }
  }

  for (const schedRel of [
    "public/data/scheduleCatalog.json",
    "public/data/upcomingTeasers.json",
  ]) {
    const abs = path.join(ROOT, schedRel);
    if (!fs.existsSync(abs)) continue;
    const curRaw = fs.readFileSync(abs, "utf8");
    const curKeys = extractScheduleOriginKeys(curRaw);
    if (scanAll) {
      for (const k of curKeys) addKeyTask(k);
    } else {
      const headRaw = readGitHeadFile(schedRel);
      if (headRaw !== null && headRaw !== curRaw) {
        const prevKeys = extractScheduleOriginKeys(headRaw);
        for (const k of curKeys) {
          if (!prevKeys.has(k)) addKeyTask(k);
        }
      } else if (headRaw === null) {
        for (const k of curKeys) addKeyTask(k);
      }
    }
  }

  const upcomingMediaAbs = path.join(ROOT, "public/data/upcomingMedia.json");
  if (fs.existsSync(upcomingMediaAbs)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(upcomingMediaAbs, "utf8"));
      const mediaList = Array.isArray(parsed?.media) ? parsed.media : [];
      for (const m of mediaList) {
        if (
          m &&
          typeof m.r2Key === "string" &&
          m.r2Key.startsWith("muse-media/") &&
          typeof m.imageUrl === "string" &&
          m.imageUrl.startsWith("https://")
        ) {
          const cleanKey = normalizeR2Key(m.r2Key);
          if (!taskMap.has(cleanKey)) {
            taskMap.set(cleanKey, { key: cleanKey, originUrl: m.imageUrl.trim() });
          }
        }
      }
    } catch (err) {
      console.warn(`[sync-new-media-r2] Failed to read upcomingMedia.json: ${err.message}`);
    }
  }

  return [...taskMap.values()];
}

async function existsOnPublicR2(publicBaseUrl, key) {
  const url = `${publicBaseUrl}/${encodeUriPathSegments(key)}`;
  try {
    const res = await fetch(url, {
      method: "HEAD",
      signal: AbortSignal.timeout(12000),
    });
    return res.status === 200;
  } catch {
    return false;
  }
}

async function fetchOriginBinary(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "image/*,*/*;q=0.8" },
    redirect: "follow",
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) {
    throw new Error(`Origin HTTP ${res.status}`);
  }
  const lenHeader = Number(res.headers.get("content-length") || 0);
  if (lenHeader > MAX_OBJECT_BYTES) {
    throw new Error(`Origin exceeds 20MB limit (${lenHeader} bytes)`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_OBJECT_BYTES) {
    throw new Error(`Downloaded payload exceeds 20MB limit (${buf.length} bytes)`);
  }
  const ctype = (res.headers.get("content-type") || "").toLowerCase();
  if (ctype.includes("text/html")) {
    throw new Error(`Unexpected text/html response from origin`);
  }
  return { buf, contentType: ctype };
}

async function putR2Object(creds, key, buf, contentType) {
  const signed = signS3({
    ...creds,
    method: "PUT",
    objectKey: key,
    payloadHash: sha256Hex(buf),
    contentType,
    cacheControl: "public, max-age=31536000, immutable",
  });
  const res = await fetch(signed.url, {
    method: "PUT",
    headers: signed.headers,
    body: new Uint8Array(buf),
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) {
    throw new Error(`R2 PUT failed: HTTP ${res.status}`);
  }
}

function writeSummary(summaryOut, summary) {
  if (!summaryOut) return;
  fs.mkdirSync(path.dirname(summaryOut), { recursive: true });
  fs.writeFileSync(summaryOut, JSON.stringify(summary, null, 2), "utf8");
}

async function main() {
  loadEnvLocal();
  const { dryRun, scanAll, maxUploads, summaryOut } = parseArgs(process.argv.slice(2));

  const accountId = (process.env.R2_ACCOUNT_ID || "").trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || "").trim();
  const bucketName = (process.env.R2_BUCKET_NAME || "").trim();
  const publicBaseUrl = (
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
    "https://pub-44491666e4a44d81a755ae3f0e64b83f.r2.dev"
  ).replace(/\/+$/, "");

  const summary = {
    skipped: false,
    dryRun,
    candidatesCount: 0,
    alreadyPresentCount: 0,
    uploadedCount: 0,
    failedCount: 0,
    uploadedKeys: [],
    errors: [],
  };

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    console.log("[sync-new-media-r2] R2 credentials not configured; skipping.");
    summary.skipped = true;
    writeSummary(summaryOut, summary);
    return;
  }

  const candidates = collectCandidateTasks(scanAll);
  summary.candidatesCount = candidates.length;

  if (candidates.length === 0) {
    console.log("[sync-new-media-r2] No new R2 media candidates found.");
    writeSummary(summaryOut, summary);
    return;
  }

  const creds = { accountId, accessKeyId, secretAccessKey, bucketName };
  for (const { key, originUrl } of candidates) {
    if (summary.uploadedCount >= maxUploads) {
      console.log(`[sync-new-media-r2] Reached max uploads limit (${maxUploads}); stopping.`);
      break;
    }

    const exists = await existsOnPublicR2(publicBaseUrl, key);
    if (exists) {
      summary.alreadyPresentCount++;
      continue;
    }

    if (!originUrl) continue;

    if (dryRun) {
      summary.uploadedCount++;
      summary.uploadedKeys.push(key);
      console.log(`[sync-new-media-r2] [dry-run] Would upload ${key} <- ${originUrl}`);
      continue;
    }

    try {
      const { buf, contentType } = await fetchOriginBinary(originUrl);
      const finalType = guessContentType(key, contentType);
      await putR2Object(creds, key, buf, finalType);
      summary.uploadedCount++;
      summary.uploadedKeys.push(key);
      console.log(`[sync-new-media-r2] Uploaded ${key} (${buf.length} bytes)`);
    } catch (err) {
      summary.failedCount++;
      summary.errors.push(`${key}: ${err.message}`);
      console.warn(`[sync-new-media-r2] Failed ${key}: ${err.message}`);
    }
  }

  console.log(
    `[sync-new-media-r2] Done: candidates=${summary.candidatesCount}, existing=${summary.alreadyPresentCount}, uploaded=${summary.uploadedCount}, failed=${summary.failedCount}`
  );
  writeSummary(summaryOut, summary);
}

main().catch((err) => {
  console.error("[sync-new-media-r2] Fatal error:", err);
  process.exit(1);
});

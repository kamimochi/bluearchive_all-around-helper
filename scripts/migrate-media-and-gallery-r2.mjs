import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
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

loadEnvLocal();

const ACCOUNT_ID = (process.env.R2_ACCOUNT_ID || "").trim();
const ACCESS_KEY_ID = (process.env.R2_ACCESS_KEY_ID || "").trim();
const SECRET_ACCESS_KEY = (process.env.R2_SECRET_ACCESS_KEY || "").trim();
const BUCKET_NAME = (process.env.R2_BUCKET_NAME || "ba-story-assets").trim();
const PUBLIC_BASE_URL = (
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
  "https://pub-44491666e4a44d81a755ae3f0e64b83f.r2.dev"
).replace(/\/+$/, "");

if (!ACCOUNT_ID || !ACCESS_KEY_ID || !SECRET_ACCESS_KEY || !BUCKET_NAME) {
  console.error("Missing R2 credentials in .env.local or process.env.");
  process.exit(1);
}

const HARD_CAP_BYTES = 9_200_000_000; // 9.20 GB decimal hard ceiling (< 10 GB R2 free tier)
const CONCURRENCY = 3;
const ORIGIN_DELAY_MS = 120;
const USER_AGENT =
  "Mozilla/5.0 (compatible; BAStoryReader/1.0; +https://ba-story-reader.vercel.app)";

const ORIGIN_PREFIXES = [
  { origin: "https://static.wikitide.net/bluearchivewiki/", r2Prefix: "wiki/" },
  { origin: "https://schaledb.com/", r2Prefix: "schaledb/" },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function hmacSha256(key, data) {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function sha256Hex(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function encodeRfc3986(str) {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function decodeSegmentSafe(seg) {
  try {
    return decodeURIComponent(seg);
  } catch {
    return seg;
  }
}

function normalizeDecodedKey(key) {
  return key.replace(/^\/+/, "").split("/").map(decodeSegmentSafe).join("/");
}

function encodeUriPathSegments(key) {
  return key
    .replace(/^\/+/, "")
    .split("/")
    .map((seg) => encodeURIComponent(decodeSegmentSafe(seg)))
    .join("/");
}

function encodeRfc3986Segment(seg) {
  return encodeRfc3986(decodeSegmentSafe(seg));
}

function buildCanonicalObjectUri(objectKey) {
  const cleanKey = objectKey.replace(/^\/+/, "");
  const encodedKey = cleanKey.split("/").map(encodeRfc3986Segment).join("/");
  return `/${encodeRfc3986Segment(BUCKET_NAME)}/${encodedKey}`;
}

function signS3({
  method,
  canonicalUri,
  queryParams = {},
  payloadHash,
  contentType,
  cacheControl,
}) {
  const host = `${ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const region = "auto";
  const service = "s3";

  const canonicalQuery = Object.keys(queryParams)
    .sort()
    .map((k) => `${encodeRfc3986(k)}=${encodeRfc3986(String(queryParams[k]))}`)
    .join("&");

  const headersMap = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (cacheControl) headersMap["cache-control"] = cacheControl;
  if (contentType) headersMap["content-type"] = contentType;

  const headerKeys = Object.keys(headersMap).sort();
  const canonicalHeaders = headerKeys
    .map((k) => `${k}:${headersMap[k]}\n`)
    .join("");
  const signedHeaders = headerKeys.join(";");

  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQuery,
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

  const kDate = hmacSha256("AWS4" + SECRET_ACCESS_KEY, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const sig = hmacSha256(kSigning, stringToSign).toString("hex");

  const auth = `AWS4-HMAC-SHA256 Credential=${ACCESS_KEY_ID}/${scope}, SignedHeaders=${signedHeaders}, Signature=${sig}`;
  const headers = {
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    Authorization: auth,
  };
  if (cacheControl) headers["Cache-Control"] = cacheControl;
  if (contentType) headers["Content-Type"] = contentType;

  return {
    url: `https://${host}${canonicalUri}${canonicalQuery ? "?" + canonicalQuery : ""}`,
    headers,
  };
}

function decodeXmlEntities(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

async function scanR2Bucket() {
  const existingKeys = new Set();
  let initialBucketBytes = 0;
  let token = "";
  const canonicalUri = `/${encodeRfc3986Segment(BUCKET_NAME)}`;
  const emptyHash = sha256Hex("");

  while (true) {
    const queryParams = { "list-type": "2", "max-keys": "1000" };
    if (token) queryParams["continuation-token"] = token;
    const signed = signS3({
      method: "GET",
      canonicalUri,
      queryParams,
      payloadHash: emptyHash,
    });
    const res = await fetch(signed.url, {
      headers: signed.headers,
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) {
      throw new Error(`ListObjectsV2 failed: HTTP ${res.status}`);
    }
    const xml = await res.text();
    for (const m of xml.matchAll(
      /<Contents>[\s\S]*?<Key>([\s\S]*?)<\/Key>[\s\S]*?<Size>(\d+)<\/Size>[\s\S]*?<\/Contents>/g
    )) {
      const k = normalizeDecodedKey(decodeXmlEntities(m[1]));
      const sz = Number(m[2]) || 0;
      existingKeys.add(k);
      initialBucketBytes += sz;
    }
    const trunc = /<IsTruncated>true<\/IsTruncated>/.test(xml);
    const nextToken = xml.match(
      /<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/
    );
    if (trunc && nextToken) {
      token = decodeXmlEntities(nextToken[1]);
    } else {
      break;
    }
  }
  return { existingKeys, initialBucketBytes };
}

async function headR2Object(key) {
  const canonicalUri = buildCanonicalObjectUri(key);
  const signed = signS3({
    method: "HEAD",
    canonicalUri,
    payloadHash: sha256Hex(""),
  });
  try {
    const res = await fetch(signed.url, {
      method: "HEAD",
      headers: signed.headers,
      signal: AbortSignal.timeout(20000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function putR2Object(key, buf, contentType) {
  const canonicalUri = buildCanonicalObjectUri(key);
  const payloadHash = sha256Hex(buf);
  const signed = signS3({
    method: "PUT",
    canonicalUri,
    payloadHash,
    contentType,
    cacheControl: "public, max-age=31536000, immutable",
  });
  const res = await fetch(signed.url, {
    method: "PUT",
    headers: signed.headers,
    body: new Uint8Array(buf),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) {
    throw new Error(`PUT ${key} failed: HTTP ${res.status}`);
  }
}

function guessContentType(key, upstreamType) {
  const lower = key.toLowerCase();
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (upstreamType && upstreamType !== "application/octet-stream") {
    return upstreamType;
  }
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

async function fetchBufferWithRetry(url) {
  const backoffs = [0, 500, 1500];
  let lastErr = null;
  for (let attempt = 0; attempt < backoffs.length; attempt++) {
    if (backoffs[attempt] > 0) await sleep(backoffs[attempt]);
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "image/*,*/*;q=0.8",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status}`);
        if (res.status === 429 || res.status >= 500) continue;
        throw lastErr;
      }
      const ctype = (res.headers.get("content-type") || "").toLowerCase();
      if (ctype.includes("text/html")) {
        throw new Error(`Unexpected text/html response`);
      }
      const ab = await res.arrayBuffer();
      const buf = Buffer.from(ab);
      if (buf.length <= 100) {
        throw new Error(`Image too small (${buf.length} bytes)`);
      }
      return { buf, contentType: ctype };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("Unknown fetch failure");
}

function collectTargetKeys() {
  const rootDir = process.cwd();
  const keysSet = new Set();

  const addRawKey = (raw) => {
    if (!raw || typeof raw !== "string") return;
    const norm = normalizeDecodedKey(raw);
    if (norm.startsWith("wiki/") || norm.startsWith("schaledb/")) {
      keysSet.add(norm);
    }
  };

  const addFromUrl = (url) => {
    if (!url || typeof url !== "string") return;
    for (const { origin, r2Prefix } of ORIGIN_PREFIXES) {
      if (url.startsWith(origin)) {
        addRawKey(r2Prefix + url.slice(origin.length));
        return;
      }
    }
  };

  const smPath = path.join(rootDir, "public/data/studentMediaCatalog.json");
  const sm = JSON.parse(fs.readFileSync(smPath, "utf8"));
  for (const v of Object.values(sm.byId || {})) {
    for (const c of v.cards || []) addRawKey(c.k);
    for (const b of v.banners || []) addRawKey(b);
    for (const c of v.cardsEn || []) addRawKey(c.k);
    for (const b of v.bannersEn || []) addRawKey(b);
  }
  for (const arr of [sm.yonkoma, sm.yonkomaEn, sm.aoharu, sm.fankit]) {
    for (const item of arr || []) addRawKey(item.k);
  }

  const walkUrls = (node) => {
    if (!node) return;
    if (typeof node === "string") {
      addFromUrl(node);
      return;
    }
    if (Array.isArray(node)) {
      for (const x of node) walkUrls(x);
      return;
    }
    if (typeof node === "object") {
      for (const v of Object.values(node)) walkUrls(v);
    }
  };

  const gsPath = path.join(rootDir, "public/data/galleryStills.json");
  const gbPath = path.join(rootDir, "public/data/galleryBackgrounds.json");
  walkUrls(JSON.parse(fs.readFileSync(gsPath, "utf8")));
  walkUrls(JSON.parse(fs.readFileSync(gbPath, "utf8")));

  return [...keysSet];
}

async function main() {
  const targetKeys = collectTargetKeys();
  console.log(`Target unique images from 3 catalogs: ${targetKeys.length}`);

  console.log("Scanning existing R2 bucket...");
  const { existingKeys, initialBucketBytes } = await scanR2Bucket();
  console.log(
    `Initial R2 bucket: ${existingKeys.size} objects, ${(initialBucketBytes / 1e9).toFixed(3)} GB (decimal) / ${(initialBucketBytes / 1024 ** 3).toFixed(3)} GiB`
  );

  if (initialBucketBytes >= HARD_CAP_BYTES) {
    console.error(
      `ABORT: Initial R2 size (${initialBucketBytes} bytes) already reaches cap (${HARD_CAP_BYTES} bytes).`
    );
    process.exit(1);
  }

  const stats = {
    uploadedFull: 0,
    skippedFull: 0,
    errorFull: 0,
    uploadedThumb: 0,
    skippedThumb: 0,
    errorThumb: 0,
    addedFullBytes: 0,
    addedThumbBytes: 0,
    addedBytes: 0,
    abortedByCap: false,
  };
  const errors = [];
  let cursor = 0;
  let processed = 0;

  function canFit(bytes) {
    return initialBucketBytes + stats.addedBytes + bytes < HARD_CAP_BYTES;
  }

  async function processOne(fullKey) {
    if (stats.abortedByCap) return;
    const thumbKey = `thumbs/w360/${fullKey}.webp`;

    let fullExists = existingKeys.has(fullKey);
    if (!fullExists) {
      fullExists = await headR2Object(fullKey);
      if (fullExists) existingKeys.add(fullKey);
    }

    let thumbExists = existingKeys.has(thumbKey);
    if (!thumbExists) {
      thumbExists = await headR2Object(thumbKey);
      if (thumbExists) existingKeys.add(thumbKey);
    }

    if (fullExists && thumbExists) {
      stats.skippedFull++;
      stats.skippedThumb++;
      return;
    }

    let origBuf = null;
    let origContentType = "";

    if (fullExists) {
      stats.skippedFull++;
      // Download from our own R2 public URL to generate missing thumb without hitting origin
      try {
        const r2Url = `${PUBLIC_BASE_URL}/${encodeUriPathSegments(fullKey)}`;
        const got = await fetchBufferWithRetry(r2Url);
        origBuf = got.buf;
        origContentType = got.contentType;
      } catch (e) {
        stats.errorThumb++;
        errors.push({ key: thumbKey, step: "fetch-r2-for-thumb", reason: e.message });
        return;
      }
    } else {
      const originUrl = resolveOriginUrl(fullKey);
      if (!originUrl) {
        stats.errorFull++;
        errors.push({ key: fullKey, step: "resolve-origin", reason: "No origin match" });
        return;
      }
      try {
        const got = await fetchBufferWithRetry(originUrl);
        origBuf = got.buf;
        origContentType = got.contentType;
        await sleep(ORIGIN_DELAY_MS);
      } catch (e) {
        stats.errorFull++;
        errors.push({ key: fullKey, step: "fetch-origin", reason: `${originUrl} -> ${e.message}` });
        return;
      }

      if (!canFit(origBuf.length)) {
        stats.abortedByCap = true;
        return;
      }

      try {
        const ct = guessContentType(fullKey, origContentType);
        await putR2Object(fullKey, origBuf, ct);
        existingKeys.add(fullKey);
        stats.uploadedFull++;
        stats.addedFullBytes += origBuf.length;
        stats.addedBytes += origBuf.length;
      } catch (e) {
        stats.errorFull++;
        errors.push({ key: fullKey, step: "put-full", reason: e.message });
        return;
      }
    }

    if (thumbExists) {
      stats.skippedThumb++;
      return;
    }

    if (stats.abortedByCap || !origBuf) return;

    try {
      const thumbBuf = await sharp(origBuf, { limitInputPixels: false })
        .rotate()
        .resize({ width: 360, withoutEnlargement: true })
        .webp({ quality: 72 })
        .toBuffer();

      if (!canFit(thumbBuf.length)) {
        stats.abortedByCap = true;
        return;
      }

      await putR2Object(thumbKey, thumbBuf, "image/webp");
      existingKeys.add(thumbKey);
      stats.uploadedThumb++;
      stats.addedThumbBytes += thumbBuf.length;
      stats.addedBytes += thumbBuf.length;
    } catch (e) {
      stats.errorThumb++;
      errors.push({ key: thumbKey, step: "thumb-gen-or-put", reason: e.message });
    }
  }

  async function worker() {
    while (true) {
      if (stats.abortedByCap) break;
      const idx = cursor++;
      if (idx >= targetKeys.length) break;
      await processOne(targetKeys[idx]);
      processed++;
      if (processed % 150 === 0 || processed === targetKeys.length) {
        const curGb = ((initialBucketBytes + stats.addedBytes) / 1e9).toFixed(3);
        console.log(
          `[Progress ${processed}/${targetKeys.length}] full:+${stats.uploadedFull}/skip:${stats.skippedFull}/err:${stats.errorFull} | thumb:+${stats.uploadedThumb}/skip:${stats.skippedThumb}/err:${stats.errorThumb} | R2~${curGb} GB`
        );
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  const finalBytes = initialBucketBytes + stats.addedBytes;
  console.log("\n=== R2 Lossless Migration Summary ===");
  console.log(`Target unique images: ${targetKeys.length}`);
  console.log(`Initial R2 size: ${(initialBucketBytes / 1e9).toFixed(3)} GB (decimal)`);
  console.log(
    `Main images (full): uploaded=${stats.uploadedFull}, skipped=${stats.skippedFull}, errors=${stats.errorFull}, added=${(stats.addedFullBytes / 1e6).toFixed(2)} MB`
  );
  console.log(
    `Thumbnails (w360): uploaded=${stats.uploadedThumb}, skipped=${stats.skippedThumb}, errors=${stats.errorThumb}, added=${(stats.addedThumbBytes / 1e6).toFixed(2)} MB`
  );
  console.log(`Total added: ${(stats.addedBytes / 1e6).toFixed(2)} MB`);
  console.log(
    `Final R2 total size: ${(finalBytes / 1e9).toFixed(3)} GB (decimal) / ${(finalBytes / 1024 ** 3).toFixed(3)} GiB (< 10 GB: ${finalBytes < 10_000_000_000})`
  );
  console.log(`Aborted by 9.2GB cap: ${stats.abortedByCap}`);
  if (errors.length > 0) {
    console.log(`Failed items (${errors.length}):`);
    for (const e of errors.slice(0, 30)) {
      console.log(`  - [${e.step}] ${e.key}: ${e.reason}`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

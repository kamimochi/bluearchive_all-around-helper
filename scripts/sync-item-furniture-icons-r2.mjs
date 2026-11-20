import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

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
    if (!process.env[key]) process.env[key] = val;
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

const hmacSha256 = (k, d) => crypto.createHmac("sha256", k).update(d).digest();
const sha256Hex = (d) => crypto.createHash("sha256").update(d).digest("hex");
const encodeRfc3986 = (s) =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const encodeRfc3986Segment = (seg) => {
  let decoded = seg;
  try {
    decoded = decodeURIComponent(seg);
  } catch {}
  return encodeRfc3986(decoded);
};

function buildCanonicalObjectUri(objectKey) {
  const cleanKey = objectKey.replace(/^\/+/, "");
  const encodedKey = cleanKey.split("/").map(encodeRfc3986Segment).join("/");
  return `/${encodeRfc3986Segment(BUCKET_NAME)}/${encodedKey}`;
}

function signS3Put(key, buf, contentType) {
  const host = `${ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const region = "auto";
  const service = "s3";
  const payloadHash = sha256Hex(buf);
  const canonicalUri = buildCanonicalObjectUri(key);
  const cacheControl = "public, max-age=31536000, immutable";

  const headersMap = {
    "cache-control": cacheControl,
    "content-type": contentType,
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  const headerKeys = Object.keys(headersMap).sort();
  const canonicalHeaders = headerKeys.map((k) => `${k}:${headersMap[k]}\n`).join("");
  const signedHeaders = headerKeys.join(";");

  const canonicalRequest = [
    "PUT",
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");
  const kDate = hmacSha256("AWS4" + SECRET_ACCESS_KEY, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const sig = hmacSha256(kSigning, stringToSign).toString("hex");

  return {
    url: `https://${host}${canonicalUri}`,
    headers: {
      "Cache-Control": cacheControl,
      "Content-Type": contentType,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      Authorization: `AWS4-HMAC-SHA256 Credential=${ACCESS_KEY_ID}/${scope}, SignedHeaders=${signedHeaders}, Signature=${sig}`,
    },
  };
}

async function putR2Object(key, buf, contentType) {
  const signed = signS3Put(key, buf, contentType);
  const res = await fetch(signed.url, {
    method: "PUT",
    headers: signed.headers,
    body: new Uint8Array(buf),
  });
  if (!res.ok) {
    throw new Error(`PUT ${key} HTTP ${res.status}`);
  }
}

function isValidImageBuffer(buf) {
  if (!buf || buf.length < 16) return false;
  // RIFF....WEBP
  if (
    buf.slice(0, 4).toString("ascii") === "RIFF" &&
    buf.slice(8, 12).toString("ascii") === "WEBP"
  ) {
    return true;
  }
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  return false;
}

async function runPool(items, concurrency, worker) {
  let idx = 0;
  async function next() {
    while (idx < items.length) {
      const cur = items[idx++];
      await worker(cur);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, next));
}

async function main() {
  const itemsJson = JSON.parse(fs.readFileSync("public/data/itemsCatalog.json", "utf8"));
  const furnJson = JSON.parse(fs.readFileSync("public/data/furnitureCatalog.json", "utf8"));

  const itemsList = itemsJson.items || [];
  const furnList = furnJson.furniture || [];

  const tasks = [];
  const seenKeys = new Set();

  for (const it of itemsList) {
    if (!it.icon) continue;
    const key = `schaledb/images/item/icon/${it.icon}.webp`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    tasks.push({
      kind: "item",
      icon: it.icon,
      key,
      originUrl: `https://schaledb.com/images/item/icon/${it.icon}.webp`,
    });
  }

  for (const f of furnList) {
    if (!f.icon) continue;
    const key = `schaledb/images/furniture/icon/${f.icon}.webp`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    tasks.push({
      kind: "furniture",
      icon: f.icon,
      key,
      originUrl: `https://schaledb.com/images/furniture/icon/${f.icon}.webp`,
    });
  }

  const stats = {
    itemsTotal: itemsList.length,
    furnTotal: furnList.length,
    uniqueTasks: tasks.length,
    uniqueItemTasks: tasks.filter((t) => t.kind === "item").length,
    uniqueFurnTasks: tasks.filter((t) => t.kind === "furniture").length,
    alreadyCachedOk: 0,
    uploaded: 0,
    repairedFromHtml: 0,
    failed: [],
  };

  let done = 0;
  await runPool(tasks, 16, async (t) => {
    try {
      const r2Url = `${PUBLIC_BASE_URL}/${t.key}`;
      const headRes = await fetch(r2Url, { method: "HEAD" });
      const headCt = (headRes.headers.get("content-type") || "").toLowerCase();
      if (headRes.ok && headCt.startsWith("image/")) {
        stats.alreadyCachedOk++;
        return;
      }
      if (headRes.ok && !headCt.startsWith("image/")) {
        stats.repairedFromHtml++;
      }

      const upRes = await fetch(t.originUrl, {
        headers: { "User-Agent": "BAstory-R2-Sync/1.0" },
      });
      const upCt = (upRes.headers.get("content-type") || "").toLowerCase();
      if (!upRes.ok || !upCt.startsWith("image/")) {
        stats.failed.push({ ...t, reason: `HTTP ${upRes.status} ct=${upCt}` });
        return;
      }
      const buf = Buffer.from(await upRes.arrayBuffer());
      if (!isValidImageBuffer(buf)) {
        stats.failed.push({ ...t, reason: `Invalid image header (${buf.length}B)` });
        return;
      }
      const targetCt = upCt.split(";")[0].trim() || "image/webp";
      await putR2Object(t.key, buf, targetCt);
      stats.uploaded++;
    } catch (err) {
      stats.failed.push({ ...t, reason: String(err?.message || err) });
    } finally {
      done++;
      if (done % 300 === 0 || done === tasks.length) {
        console.log(
          `Progress ${done}/${tasks.length} | cached=${stats.alreadyCachedOk} uploaded=${stats.uploaded} failed=${stats.failed.length}`
        );
      }
    }
  });

  console.log(JSON.stringify(stats, null, 2));
  if (stats.failed.length > 0) {
    process.exitCode = 1;
  }
}

main();

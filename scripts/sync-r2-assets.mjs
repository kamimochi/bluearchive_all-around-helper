import fs from "fs";
import path from "path";
import crypto from "crypto";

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

const ORIGIN_PREFIXES = [
  { origin: "https://schaledb.com/", r2Prefix: "schaledb/" },
  { origin: "https://r2.schaledb.com/", r2Prefix: "r2schaledb/" },
  {
    origin: "https://static.wikitide.net/bluearchivewiki/",
    r2Prefix: "wiki/",
  },
  {
    origin: "https://raw.githubusercontent.com/lonqie/SchaleDB/main/",
    r2Prefix: "gh-schaledb/",
  },
  {
    origin: "https://raw.githubusercontent.com/asdfdsa12/BA-Spine-Viewer/main/",
    r2Prefix: "spine-viewer/",
  },
  {
    origin:
      "https://raw.githubusercontent.com/asdfdsa12/BA-Spine-Viewer-Asset/main/",
    r2Prefix: "spine-assets/",
  },
];

function toR2Key(url) {
  if (!url) return null;
  if (url.startsWith(PUBLIC_BASE_URL + "/")) {
    return url.slice(PUBLIC_BASE_URL.length + 1);
  }
  for (const { origin, r2Prefix } of ORIGIN_PREFIXES) {
    if (url.startsWith(origin)) {
      return r2Prefix + url.slice(origin.length);
    }
  }
  return null;
}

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

function encodeRfc3986Segment(seg) {
  let decoded = seg;
  try {
    decoded = decodeURIComponent(seg);
  } catch {
    // keep raw segment
  }
  return encodeRfc3986(decoded);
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

async function listExistingR2Keys() {
  const existing = new Set();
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
    const res = await fetch(signed.url, { headers: signed.headers });
    if (!res.ok) {
      throw new Error(`ListObjectsV2 failed: HTTP ${res.status}`);
    }
    const xml = await res.text();
    for (const m of xml.matchAll(/<Key>([\s\S]*?)<\/Key>/g)) {
      existing.add(decodeXmlEntities(m[1]));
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
  return existing;
}

function normalizeStoredKey(key) {
  return key
    .split("/")
    .map((seg) => {
      try {
        return decodeURIComponent(seg);
      } catch {
        return seg;
      }
    })
    .join("/");
}

function guessContentType(key, upstreamType) {
  const lower = key.toLowerCase();
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".json")) return "application/json; charset=utf-8";
  if (lower.endsWith(".ogg")) return "audio/ogg";
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (upstreamType && upstreamType !== "application/octet-stream") {
    return upstreamType;
  }
  return "application/octet-stream";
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
  });
  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`PUT ${key} HTTP ${res.status} ${errBody}`);
  }
}

function collectCoreTasks() {
  const tasks = new Map();
  const addUrl = (originUrl, fallbackUrl = null) => {
    const key = toR2Key(originUrl);
    if (!key) return;
    if (!tasks.has(key)) {
      tasks.set(key, { key, originUrl, fallbackUrl });
    }
  };
  const addThumb = (originUrl, widthPx) => {
    const key = toR2Key(originUrl);
    if (!key) return;
    const thumbKey = `thumbs/w${widthPx}/${key}.webp`;
    if (!tasks.has(thumbKey)) {
      tasks.set(thumbKey, {
        key: thumbKey,
        originUrl: `https://wsrv.nl/?url=${encodeURIComponent(
          originUrl
        )}&w=${widthPx}&output=webp&q=70`,
        fallbackUrl: originUrl,
      });
    }
  };

  const students = JSON.parse(
    fs.readFileSync("public/data/studentsCatalog.json", "utf8")
  );
  const equipCodes = new Set([
    "hat",
    "gloves",
    "shoes",
    "bag",
    "badge",
    "hairpin",
    "charm",
    "watch",
    "necklace",
  ]);
  const schoolCodes = new Set(["ETC"]);

  for (const st of students) {
    addUrl(`https://schaledb.com/images/student/icon/${st.id}.webp`);
    addUrl(`https://schaledb.com/images/student/collection/${st.id}.webp`);
    addUrl(`https://schaledb.com/images/student/portrait/${st.id}.webp`);
    addUrl(`https://schaledb.com/images/student/lobby/${st.id}.webp`);
    if (st.schoolCode && !["Sakugawa", "Other"].includes(st.schoolCode)) {
      schoolCodes.add(st.schoolCode);
    }
    if (st.collectionBG) {
      addUrl(`https://schaledb.com/images/background/${st.collectionBG}.jpg`);
    }
    if (st.hasGear) {
      addUrl(`https://schaledb.com/images/gear/icon/${st.id}.webp`);
    }
    if (st.weaponImg) {
      addUrl(`https://schaledb.com/images/weapon/${st.weaponImg}.webp`);
    }
    if (Array.isArray(st.equipmentCodes)) {
      for (const ec of st.equipmentCodes) {
        if (ec) equipCodes.add(String(ec).toLowerCase());
      }
    }
    if (st.skills && typeof st.skills === "object") {
      for (const sk of Object.values(st.skills)) {
        if (sk && typeof sk === "object" && sk.icon) {
          addUrl(`https://schaledb.com/images/skill/${sk.icon}.webp`);
        }
      }
    }
  }

  for (const sc of schoolCodes) {
    addUrl(`https://schaledb.com/images/schoolicon/${sc}.png`);
  }
  for (const ec of equipCodes) {
    addUrl(
      `https://schaledb.com/images/equipment/icon/equipment_icon_${ec}_tier9.webp`
    );
  }

  const staticUiFiles = [
    "https://schaledb.com/images/background/BG_CraftChamber_Night.jpg",
    "https://schaledb.com/images/ui/Type_Attack.png",
    "https://schaledb.com/images/ui/Type_Defense.png",
    "https://schaledb.com/images/ui/Combat_Icon_Cover_Ally.png",
    "https://schaledb.com/images/ui/Terrain_Street.png",
    "https://schaledb.com/images/ui/Terrain_Outdoor.png",
    "https://schaledb.com/images/ui/Terrain_Indoor.png",
    "https://schaledb.com/images/ui/Role_Tanker.png",
    "https://schaledb.com/images/ui/Role_DamageDealer.png",
    "https://schaledb.com/images/ui/Role_Healer.png",
    "https://schaledb.com/images/ui/Role_Supporter.png",
    "https://schaledb.com/images/ui/Role_Vehicle.png",
    "https://schaledb.com/images/ui/Icon_Inven_Hat.png",
    "https://schaledb.com/images/ui/Icon_Inven_Gloves.png",
    "https://schaledb.com/images/ui/Icon_Inven_Shoes.png",
    "https://schaledb.com/images/ui/Icon_Inven_Bag.png",
    "https://schaledb.com/images/ui/Icon_Inven_Badge.png",
    "https://schaledb.com/images/ui/Icon_Inven_Hairpin.png",
    "https://schaledb.com/images/ui/Icon_Inven_Charm.png",
    "https://schaledb.com/images/ui/Icon_Inven_Watch.png",
    "https://schaledb.com/images/ui/Icon_Inven_Necklace.png",
    "https://schaledb.com/data/jp/voice.min.json",
    "https://raw.githubusercontent.com/asdfdsa12/BA-Spine-Viewer/main/memorial/Script.json",
  ];
  for (let i = 0; i <= 5; i++) {
    staticUiFiles.push(`https://schaledb.com/images/ui/Adaptresult${i}.png`);
  }
  const statCodes = [
    "MaxHP",
    "AttackPower",
    "DefensePower",
    "HealPower",
    "AccuracyPoint",
    "DodgePoint",
    "CriticalPoint",
    "CriticalDamageRate",
    "StabilityPoint",
    "Range",
    "AmmoCount",
    "RegenCost",
  ];
  for (const s of statCodes) {
    staticUiFiles.push(
      `https://raw.githubusercontent.com/lonqie/SchaleDB/main/images/staticon/Stat_${s}.png`
    );
  }
  for (const u of staticUiFiles) addUrl(u);

  const events = JSON.parse(
    fs.readFileSync("src/lib/eventsCatalog.json", "utf8")
  );
  for (const ev of events) {
    if (ev.bgImageUrl) {
      addUrl(ev.bgImageUrl);
      if (ev.bgImageUrl.startsWith("https://static.wikitide.net/")) {
        addThumb(ev.bgImageUrl, 360);
      }
    }
    if (ev.logoImageUrl) {
      addUrl(ev.logoImageUrl);
    }
  }

  const sched = JSON.parse(
    fs.readFileSync("public/data/scheduleCatalog.json", "utf8")
  );
  for (const item of sched.items || []) {
    if (item.bannerUrl && item.bannerUrl.startsWith("https://")) {
      addUrl(item.bannerUrl);
      if (item.bannerUrl.startsWith("https://static.wikitide.net/")) {
        addThumb(item.bannerUrl, 220);
        addThumb(item.bannerUrl, 360);
      }
    }
    if (item.logoUrl && item.logoUrl.startsWith("https://")) {
      addUrl(item.logoUrl);
    }
  }

  return Array.from(tasks.values());
}

async function fetchWithRetry(url, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/128.0.0.0 Safari/537.36",
          Accept: "*/*",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(20000),
      });
      if (res.ok) return res;
      if (res.status === 404) return null;
    } catch {
      // retry
    }
    if (attempt < retries) {
      await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
    }
  }
  return null;
}

async function main() {
  const allTasks = collectCoreTasks();
  console.log(`Collected ${allTasks.length} unique core asset keys.`);

  const existing = await listExistingR2Keys();
  console.log(`Existing objects in R2 (${BUCKET_NAME}): ${existing.size}`);

  const pending = allTasks.filter(
    (t) => !existing.has(t.key) && !existing.has(normalizeStoredKey(t.key))
  );
  console.log(`Pending uploads: ${pending.length}`);

  if (pending.length === 0) {
    console.log("All core assets are already synced in R2.");
    return;
  }

  const CONCURRENCY = 25;
  let idx = 0;
  let uploaded = 0;
  let notFound = 0;
  let failed = 0;
  let totalBytes = 0;

  async function worker() {
    while (true) {
      const i = idx++;
      if (i >= pending.length) return;
      const task = pending[i];
      try {
        let res = await fetchWithRetry(task.originUrl);
        if (!res && task.fallbackUrl) {
          res = await fetchWithRetry(task.fallbackUrl);
        }
        if (!res) {
          notFound++;
          continue;
        }
        const arrBuf = await res.arrayBuffer();
        const buf = Buffer.from(arrBuf);
        const ct = guessContentType(task.key, res.headers.get("content-type"));
        await putR2Object(task.key, buf, ct);
        uploaded++;
        totalBytes += buf.length;
        if ((uploaded + notFound + failed) % 200 === 0) {
          console.log(
            `Progress ${uploaded + notFound + failed}/${pending.length}: uploaded=${uploaded}, skipped404=${notFound}, failed=${failed}, mb=${(
              totalBytes /
              (1024 * 1024)
            ).toFixed(2)}`
          );
        }
      } catch (err) {
        failed++;
        if (failed <= 10) {
          console.warn(`Error on ${task.key}:`, err?.message || err);
        }
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  console.log(
    `Done! uploaded=${uploaded}, skipped404=${notFound}, failed=${failed}, totalMB=${(
      totalBytes /
      (1024 * 1024)
    ).toFixed(2)}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

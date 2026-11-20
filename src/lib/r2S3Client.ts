import crypto from "crypto";

const DEFAULT_R2_ACCOUNT_ID = "52f28b986abdabac1c366cc76aca2d6f";
const DEFAULT_R2_BUCKET_NAME = "ba-story-assets";

export function getR2Config() {
  const accountId = (
    process.env.R2_ACCOUNT_ID || DEFAULT_R2_ACCOUNT_ID
  ).trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || "").trim();
  const bucketName = (
    process.env.R2_BUCKET_NAME || DEFAULT_R2_BUCKET_NAME
  ).trim();
  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    configured: Boolean(
      accountId && accessKeyId && secretAccessKey && bucketName
    ),
  };
}

function hmacSha256(key: string | Buffer, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function sha256Hex(data: string | Buffer | Uint8Array): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function encodeRfc3986Segment(seg: string): string {
  let decoded = seg;
  try {
    decoded = decodeURIComponent(seg);
  } catch {
    // keep raw segment if malformed percent-escape
  }
  return encodeURIComponent(decoded).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function buildCanonicalObjectUri(bucketName: string, objectKey: string): string {
  const cleanKey = objectKey.replace(/^\/+/, "");
  const encodedKey = cleanKey.split("/").map(encodeRfc3986Segment).join("/");
  return `/${encodeRfc3986Segment(bucketName)}/${encodedKey}`;
}

function signR2Request(params: {
  method: "HEAD" | "GET" | "PUT";
  canonicalUri: string;
  payloadHash: string;
  contentType?: string;
  cacheControl?: string;
}) {
  const cfg = getR2Config();
  if (!cfg.configured) {
    throw new Error("Cloudflare R2 credentials are not configured.");
  }

  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const region = "auto";
  const service = "s3";

  const headersMap: Record<string, string> = {
    host,
    "x-amz-content-sha256": params.payloadHash,
    "x-amz-date": amzDate,
  };
  if (params.cacheControl) {
    headersMap["cache-control"] = params.cacheControl;
  }
  if (params.contentType) {
    headersMap["content-type"] = params.contentType;
  }

  const headerKeys = Object.keys(headersMap).sort();
  const canonicalHeaders = headerKeys
    .map((k) => `${k}:${headersMap[k]}\n`)
    .join("");
  const signedHeaders = headerKeys.join(";");

  const canonicalRequest = [
    params.method,
    params.canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    params.payloadHash,
  ].join("\n");

  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256("AWS4" + cfg.secretAccessKey, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = hmacSha256(kSigning, stringToSign).toString("hex");

  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const fetchHeaders: Record<string, string> = {
    "x-amz-content-sha256": params.payloadHash,
    "x-amz-date": amzDate,
    Authorization: authorization,
  };
  if (params.cacheControl) fetchHeaders["Cache-Control"] = params.cacheControl;
  if (params.contentType) fetchHeaders["Content-Type"] = params.contentType;

  return {
    url: `https://${host}${params.canonicalUri}`,
    headers: fetchHeaders,
  };
}

export async function headR2Object(key: string): Promise<boolean> {
  const cfg = getR2Config();
  if (!cfg.configured) return false;
  try {
    const canonicalUri = buildCanonicalObjectUri(cfg.bucketName, key);
    const payloadHash = sha256Hex("");
    const signed = signR2Request({
      method: "HEAD",
      canonicalUri,
      payloadHash,
    });
    const res = await fetch(signed.url, {
      method: "HEAD",
      headers: signed.headers,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function putR2Object(
  key: string,
  body: Buffer | Uint8Array,
  contentType: string,
  cacheControl = "public, max-age=31536000, immutable"
): Promise<boolean> {
  const cfg = getR2Config();
  if (!cfg.configured) return false;
  try {
    const canonicalUri = buildCanonicalObjectUri(cfg.bucketName, key);
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
    const payloadHash = sha256Hex(buf);
    const signed = signR2Request({
      method: "PUT",
      canonicalUri,
      payloadHash,
      contentType,
      cacheControl,
    });
    const res = await fetch(signed.url, {
      method: "PUT",
      headers: signed.headers,
      body: new Uint8Array(buf),
    });
    return res.ok;
  } catch {
    return false;
  }
}

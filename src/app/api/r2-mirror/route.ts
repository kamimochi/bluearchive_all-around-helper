import { NextRequest, NextResponse } from "next/server";
import { resolveOriginUrlFromR2Key } from "@/lib/r2Assets";
import { headR2Object, putR2Object } from "@/lib/r2S3Client";
import { getClientIp } from "@/lib/authRateLimit";

export const runtime = "nodejs";
export const maxDuration = 60;

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 60;
const MAX_TRACKED_IPS = 5000;
const rateLimitMap = new Map<string, number[]>();

const MAX_ASSET_BYTES = 20 * 1024 * 1024;
const RECENT_KEY_TTL_MS = 10 * 60_000;
const MAX_RECENT_KEYS = 2000;
const recentR2Keys = new Map<string, number>();

function checkMirrorRateLimit(ip: string): boolean {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  if (rateLimitMap.size > MAX_TRACKED_IPS) {
    for (const [k, list] of rateLimitMap.entries()) {
      const active = list.filter((ts) => ts > cutoff);
      if (active.length === 0) {
        rateLimitMap.delete(k);
      } else {
        rateLimitMap.set(k, active);
      }
    }
  }
  const active = (rateLimitMap.get(ip) || []).filter((ts) => ts > cutoff);
  if (active.length >= RATE_LIMIT_MAX_REQUESTS) {
    rateLimitMap.set(ip, active);
    return false;
  }
  active.push(now);
  rateLimitMap.set(ip, active);
  return true;
}

function hasRecentR2Key(key: string): boolean {
  const exp = recentR2Keys.get(key);
  if (!exp) return false;
  if (Date.now() > exp) {
    recentR2Keys.delete(key);
    return false;
  }
  return true;
}

function markRecentR2Key(key: string): void {
  const now = Date.now();
  if (recentR2Keys.size >= MAX_RECENT_KEYS) {
    for (const [k, exp] of recentR2Keys.entries()) {
      if (exp <= now || recentR2Keys.size >= MAX_RECENT_KEYS) {
        recentR2Keys.delete(k);
      }
    }
  }
  recentR2Keys.set(key, now + RECENT_KEY_TTL_MS);
}

async function readResponseWithLimit(
  res: Response,
  maxBytes: number
): Promise<Buffer | null> {
  if (!res.body) {
    const ab = await res.arrayBuffer();
    if (ab.byteLength > maxBytes) return null;
    return Buffer.from(ab);
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          return null;
        }
        chunks.push(value);
      }
    }
    return Buffer.concat(chunks, total);
  } catch {
    await reader.cancel().catch(() => {});
    throw new Error("Failed to read upstream body");
  }
}

function guessContentType(key: string, upstreamType?: string | null): string {
  const lower = key.toLowerCase();
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".json")) return "application/json; charset=utf-8";
  if (lower.endsWith(".ogg")) return "audio/ogg";
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".atlas")) return "text/plain; charset=utf-8";
  if (lower.endsWith(".skel")) return "application/octet-stream";
  if (upstreamType && upstreamType !== "application/octet-stream") {
    return upstreamType;
  }
  return "application/octet-stream";
}

async function fetchUpstream(url: string): Promise<Response | null> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
        Accept: "*/*",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(25_000),
    });
    return res.ok ? res : null;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const clientIp = getClientIp(req);
  if (!checkMirrorRateLimit(clientIp)) {
    return NextResponse.json(
      { error: "Too many mirror requests" },
      {
        status: 429,
        headers: {
          "Retry-After": "60",
          "Cache-Control": "no-store",
        },
      }
    );
  }

  const key = (req.nextUrl.searchParams.get("key") || "").replace(/^\/+/, "");
  const resolved = resolveOriginUrlFromR2Key(key);
  if (!resolved) {
    return NextResponse.json(
      { error: "Invalid R2 mirror key" },
      { status: 400 }
    );
  }

  const isImageKey = /\.(webp|png|jpe?g|gif|svg|avif)$/i.test(key);
  const isHtmlRes = (r: Response | null) =>
    !!r && isImageKey && (r.headers.get("content-type") || "").toLowerCase().includes("text/html");

  let upstreamRes = await fetchUpstream(resolved.primaryUrl);
  if ((!upstreamRes || isHtmlRes(upstreamRes)) && resolved.fallbackUrl) {
    const fbRes = await fetchUpstream(resolved.fallbackUrl);
    if (fbRes && !isHtmlRes(fbRes)) {
      upstreamRes = fbRes;
    }
  }

  if (!upstreamRes || isHtmlRes(upstreamRes)) {
    return NextResponse.json(
      { error: "Upstream asset not found" },
      { status: 404 }
    );
  }

  const contentLengthHeader = Number(upstreamRes.headers.get("content-length") || "");
  if (Number.isFinite(contentLengthHeader) && contentLengthHeader > MAX_ASSET_BYTES) {
    await upstreamRes.body?.cancel().catch(() => {});
    return NextResponse.json(
      { error: "Upstream asset too large" },
      { status: 413, headers: { "Cache-Control": "no-store" } }
    );
  }

  const buf = await readResponseWithLimit(upstreamRes, MAX_ASSET_BYTES);
  if (!buf) {
    return NextResponse.json(
      { error: "Upstream asset too large" },
      { status: 413, headers: { "Cache-Control": "no-store" } }
    );
  }

  const contentType = guessContentType(
    key,
    upstreamRes.headers.get("content-type")
  );

  // Skip redundant R2 writes when key already exists; downgrade Cache-Control if write-through fails
  const alreadyInR2 = hasRecentR2Key(key) || (await headR2Object(key));
  let persistedToR2 = alreadyInR2;
  if (!alreadyInR2) {
    persistedToR2 = await putR2Object(key, buf, contentType);
  }
  if (persistedToR2) {
    markRecentR2Key(key);
  }

  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": persistedToR2
        ? "public, max-age=31536000, immutable"
        : "public, max-age=300",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

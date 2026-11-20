import { NextRequest, NextResponse } from "next/server";
import { resolveOriginUrlFromR2Key } from "@/lib/r2Assets";
import { putR2Object } from "@/lib/r2S3Client";

export const runtime = "nodejs";
export const maxDuration = 60;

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
    });
    return res.ok ? res : null;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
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

  const arrBuf = await upstreamRes.arrayBuffer();
  const buf = Buffer.from(arrBuf);
  const contentType = guessContentType(
    key,
    upstreamRes.headers.get("content-type")
  );

  // Write-through to Cloudflare R2 so subsequent requests serve directly from R2
  await putR2Object(key, buf, contentType);

  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

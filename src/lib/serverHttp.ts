import { NextResponse } from "next/server";
import zlib from "zlib";
import { promisify } from "util";

const gzip = promisify(zlib.gzip);
const gunzip = promisify(zlib.gunzip);

/** gzip 圧縮されたリクエストボディも透過的に JSON として読む */
export async function readJsonBody<T = unknown>(req: Request): Promise<T> {
  const buffer = Buffer.from(await req.arrayBuffer());
  const encoding = (req.headers.get("content-encoding") || "").toLowerCase();
  const raw = encoding.includes("gzip")
    ? await gunzip(buffer)
    : buffer;
  const text = raw.toString("utf-8");
  return JSON.parse(text || "{}") as T;
}

/** 大きめの JSON を gzip 圧縮して返す（Vercel の 4.5MB 制限対策） */
export async function gzipJsonResponse(
  data: unknown,
  init?: { status?: number; headers?: Record<string, string> }
): Promise<NextResponse> {
  const compressed = await gzip(Buffer.from(JSON.stringify(data), "utf-8"), {
    level: 9,
  });
  return new NextResponse(new Uint8Array(compressed), {
    status: init?.status ?? 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Encoding": "gzip",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      ...(init?.headers || {}),
    },
  });
}

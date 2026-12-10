import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { verifyRequestPasscode } from "@/lib/cloudStore";
import {
  checkAuthBlock,
  clearAuthFailures,
  createAuthRateLimitResponse,
  getClientIp,
  recordAuthFailure,
} from "@/lib/authRateLimit";

export const runtime = "nodejs";

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

const KIND_CONFIG: Record<
  string,
  { folder: string; allowedExts: Set<string>; allowedMimes: Set<string> }
> = {
  image: {
    folder: "stills",
    allowedExts: new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]),
    allowedMimes: new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]),
  },
  avatar: {
    folder: "avatars",
    allowedExts: new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]),
    allowedMimes: new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]),
  },
  bgm: {
    folder: "bgm",
    allowedExts: new Set([".mp3", ".ogg", ".wav", ".m4a"]),
    allowedMimes: new Set([
      "audio/mpeg",
      "audio/mp3",
      "audio/ogg",
      "audio/wav",
      "audio/x-wav",
      "audio/mp4",
      "audio/x-m4a",
      "audio/aac",
    ]),
  },
  se: {
    folder: "se",
    allowedExts: new Set([".mp3", ".ogg", ".wav", ".m4a"]),
    allowedMimes: new Set([
      "audio/mpeg",
      "audio/mp3",
      "audio/ogg",
      "audio/wav",
      "audio/x-wav",
      "audio/mp4",
      "audio/x-m4a",
      "audio/aac",
    ]),
  },
};

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const authBlock = checkAuthBlock(clientIp);
    if (authBlock.blocked) {
      return createAuthRateLimitResponse(authBlock.retryAfterSec);
    }
    if (!(await verifyRequestPasscode(req))) {
      const failResult = recordAuthFailure(clientIp);
      if (failResult.blocked) {
        return createAuthRateLimitResponse(failResult.retryAfterSec);
      }
      return NextResponse.json(
        { error: "パスコードが正しくありません。" },
        { status: 401 }
      );
    }
    clearAuthFailures(clientIp);

    if (process.env.VERCEL) {
      return NextResponse.json(
        {
          error:
            "本番環境（読み取り専用ファイルシステム）ではローカルファイルアップロードは利用できません。",
        },
        { status: 501 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const kind = ((formData.get("kind") as string) || "image").trim();

    if (!file) {
      return NextResponse.json({ error: "ファイルが選択されていません。" }, { status: 400 });
    }

    const kindCfg = KIND_CONFIG[kind];
    if (!kindCfg) {
      return NextResponse.json(
        { error: "許可されていないアップロード種別です。" },
        { status: 400 }
      );
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "ファイルサイズが上限（20MB）を超えています。" },
        { status: 413 }
      );
    }

    const baseName = path.basename((file.name || "").replace(/\\/g, "/"));
    const safeName = baseName
      .replace(
        /[^a-zA-Z0-9._\-\u3000-\u303f\u3040-\u309f\u30a0-\u30ff\uff00-\uff9f\u4e00-\u9faf]/g,
        "_"
      )
      .replace(/\.{2,}/g, "_")
      .replace(/^\.+/, "");

    const ext = path.extname(safeName).toLowerCase();
    if (!safeName || !ext || !kindCfg.allowedExts.has(ext)) {
      return NextResponse.json(
        {
          error:
            "許可されていないファイル形式です。対応している拡張子（画像: png/jpg/jpeg/webp/gif、音声: mp3/ogg/wav/m4a）を選択してください。",
        },
        { status: 400 }
      );
    }

    const mime = (file.type || "").split(";")[0].trim().toLowerCase();
    if (mime && !kindCfg.allowedMimes.has(mime)) {
      return NextResponse.json(
        { error: "ファイル種別（MIMEタイプ）が一致しません。" },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buf = Buffer.from(arrayBuffer);
    if (buf.length > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "ファイルサイズが上限（20MB）を超えています。" },
        { status: 413 }
      );
    }

    const targetDir = path.resolve(process.cwd(), "public", "assets", kindCfg.folder);
    await fs.mkdir(targetDir, { recursive: true });

    const filePath = path.resolve(targetDir, safeName);
    if (!filePath.startsWith(targetDir + path.sep)) {
      return NextResponse.json({ error: "不正なファイル名です。" }, { status: 400 });
    }

    await fs.writeFile(filePath, buf);

    const publicUrl = `/assets/${kindCfg.folder}/${safeName}`;
    return NextResponse.json({ ok: true, src: publicUrl, fileName: safeName });
  } catch (error) {
    console.error("File upload error:", error);
    return NextResponse.json(
      { error: "ファイルのアップロードに失敗しました。" },
      { status: 500 }
    );
  }
}

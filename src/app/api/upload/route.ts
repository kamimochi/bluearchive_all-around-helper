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
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const kind = (formData.get("kind") as string) || "image"; // "bgm" | "se" | "image" | "avatar"

    if (!file) {
      return NextResponse.json({ error: "ファイルが選択されていません。" }, { status: 400 });
    }

    const folderMap: Record<string, string> = {
      bgm: "bgm",
      se: "se",
      image: "stills",
      avatar: "avatars",
    };
    const subFolder = folderMap[kind] || "stills";

    // Sanitize filename
    const safeName = file.name.replace(
      /[^a-zA-Z0-9._-\u3000-\u303f\u3040-\u309f\u30a0-\u30ff\uff00-\uff9f\u4e00-\u9faf]/g,
      "_"
    );
    const targetDir = path.join(process.cwd(), "public", "assets", subFolder);
    await fs.mkdir(targetDir, { recursive: true });

    const filePath = path.join(targetDir, safeName);
    const arrayBuffer = await file.arrayBuffer();
    await fs.writeFile(filePath, Buffer.from(arrayBuffer));

    const publicUrl = `/assets/${subFolder}/${safeName}`;
    return NextResponse.json({ ok: true, src: publicUrl, fileName: safeName });
  } catch (error) {
    console.error("File upload error:", error);
    return NextResponse.json(
      { error: "ファイルのアップロードに失敗しました。" },
      { status: 500 }
    );
  }
}

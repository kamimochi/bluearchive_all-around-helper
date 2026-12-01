import { NextRequest, NextResponse } from "next/server";
import type { StoryDatabase } from "@/types/story";
import {
  createSignedDownloadUrl,
  createSignedUploadUrlForDb,
  downloadDbFromCloud,
  getCloudStatus,
  isCloudConfigured,
  pullCloudDbToLocal,
  pushLocalDbToCloud,
  uploadDbToCloud,
  verifyRequestPasscode,
  writeCloudMeta,
} from "@/lib/cloudStore";
import { gzipJsonResponse, readJsonBody } from "@/lib/serverHttp";
import {
  checkAuthBlock,
  clearAuthFailures,
  createAuthRateLimitResponse,
  getClientIp,
  recordAuthFailure,
} from "@/lib/authRateLimit";

export const runtime = "nodejs";
export const maxDuration = 60;

const NOINDEX_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Cache-Control": "no-store",
};

export async function GET(req: NextRequest) {
  const clientIp = getClientIp(req);
  const authBlock = checkAuthBlock(clientIp);
  if (authBlock.blocked) {
    return createAuthRateLimitResponse(
      authBlock.retryAfterSec,
      NOINDEX_HEADERS
    );
  }
  if (!(await verifyRequestPasscode(req))) {
    const failResult = recordAuthFailure(clientIp);
    if (failResult.blocked) {
      return createAuthRateLimitResponse(
        failResult.retryAfterSec,
        NOINDEX_HEADERS
      );
    }
    return NextResponse.json(
      { error: "UNAUTHORIZED", message: "パスコードが正しくありません。" },
      { status: 401, headers: NOINDEX_HEADERS }
    );
  }
  clearAuthFailures(clientIp);
  const status = await getCloudStatus();
  return NextResponse.json(status, { headers: NOINDEX_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const authBlock = checkAuthBlock(clientIp);
    if (authBlock.blocked) {
      return createAuthRateLimitResponse(
        authBlock.retryAfterSec,
        NOINDEX_HEADERS
      );
    }
    if (!(await verifyRequestPasscode(req))) {
      const failResult = recordAuthFailure(clientIp);
      if (failResult.blocked) {
        return createAuthRateLimitResponse(
          failResult.retryAfterSec,
          NOINDEX_HEADERS
        );
      }
      return NextResponse.json(
        { ok: false, error: "パスコードが正しくありません。" },
        { status: 401, headers: NOINDEX_HEADERS }
      );
    }
    clearAuthFailures(clientIp);
    if (!isCloudConfigured()) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Supabaseが未設定です。.env.local に SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY を設定してください。",
        },
        { status: 400, headers: NOINDEX_HEADERS }
      );
    }

    const body = await readJsonBody<{
      action?: string;
      passcode?: string;
      db?: StoryDatabase;
    }>(req).catch(() => ({ action: "status" } as { action?: string; passcode?: string; db?: StoryDatabase }));
    const action = body.action || "status";

    // クライアント直接アップロード用URLの発行（4.5MB制限回避）
    if (action === "get-upload-url") {
      if (body.passcode) {
        await writeCloudMeta({ passcode: body.passcode });
      }
      const signedUploadUrl = await createSignedUploadUrlForDb();
      if (!signedUploadUrl) {
        return NextResponse.json(
          { ok: false, error: "アップロードURLの発行に失敗しました。" },
          { status: 500, headers: NOINDEX_HEADERS }
        );
      }
      return NextResponse.json(
        { ok: true, signedUploadUrl },
        { headers: NOINDEX_HEADERS }
      );
    }

    // クライアント直接ダウンロード用URLの発行（4.5MB制限回避）
    if (action === "get-download-url") {
      // ローカル書き込み可能な環境ならローカルも同時に更新しておく
      if (!process.env.VERCEL) {
        try {
          await pullCloudDbToLocal();
        } catch {
          // ignore
        }
      }
      const signedUrl = await createSignedDownloadUrl();
      if (!signedUrl) {
        return NextResponse.json(
          { ok: false, error: "ダウンロードURLの発行に失敗しました。" },
          { status: 500, headers: NOINDEX_HEADERS }
        );
      }
      return NextResponse.json(
        { ok: true, signedUrl },
        { headers: NOINDEX_HEADERS }
      );
    }

    if (action === "push") {
      const result = body.db
        ? await uploadDbToCloud(body.db)
        : await pushLocalDbToCloud();
      if (!result.ok) {
        return NextResponse.json(
          { ok: false, error: result.error || "アップロードに失敗しました。" },
          { status: 500, headers: NOINDEX_HEADERS }
        );
      }
      const status = await getCloudStatus();
      return NextResponse.json(
        { ok: true, action, size: result.size, status },
        { headers: NOINDEX_HEADERS }
      );
    }

    if (action === "pull") {
      let localWritten = true;
      try {
        await pullCloudDbToLocal();
      } catch {
        localWritten = false;
      }
      const signedUrl = await createSignedDownloadUrl();
      return NextResponse.json(
        { ok: true, action, localWritten, signedUrl },
        { headers: NOINDEX_HEADERS }
      );
    }

    if (action === "download") {
      const db = await downloadDbFromCloud();
      return gzipJsonResponse(db);
    }

    const status = await getCloudStatus();
    return NextResponse.json({ ok: true, status }, { headers: NOINDEX_HEADERS });
  } catch (error) {
    console.error("Cloud sync error:", error);
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "クラウド同期中にエラーが発生しました。",
      },
      { status: 500, headers: NOINDEX_HEADERS }
    );
  }
}

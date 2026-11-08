import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { StoryDatabase } from "@/types/story";
import {
  createSignedDownloadUrl,
  createSignedUploadUrlForDb,
  downloadDbFromCloud,
  isCloudAutoSaveEnabled,
  isCloudConfigured,
  uploadDbToCloud,
  verifyRequestPasscode,
  writeCloudMeta,
  writeLocalDbSafe,
} from "@/lib/cloudStore";
import { gzipJsonResponse, readJsonBody } from "@/lib/serverHttp";

export const runtime = "nodejs";
export const maxDuration = 60;

const DATA_FILE_PATH = path.join(process.cwd(), "data", "stories.json");

const NOINDEX_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Cache-Control": "no-store",
};

async function readDatabase(): Promise<StoryDatabase> {
  try {
    const raw = await fs.readFile(DATA_FILE_PATH, "utf-8");
    return JSON.parse(raw) as StoryDatabase;
  } catch (error) {
    // ローカルに無い場合（Vercel等）や破損時はクラウドから復元
    if (isCloudConfigured()) {
      const db = await downloadDbFromCloud();
      await writeLocalDbSafe(db);
      return db;
    }
    throw error;
  }
}

async function writeDatabase(db: StoryDatabase): Promise<void> {
  await fs.mkdir(path.dirname(DATA_FILE_PATH), { recursive: true });
  await fs.writeFile(DATA_FILE_PATH, JSON.stringify(db), "utf-8");
}

export async function GET(req: NextRequest) {
  try {
    if (!(await verifyRequestPasscode(req))) {
      return NextResponse.json(
        { error: "UNAUTHORIZED", message: "パスコードが正しくありません。" },
        { status: 401, headers: NOINDEX_HEADERS }
      );
    }

    const format = req.nextUrl.searchParams.get("format");

    // 軽量認証チェック用（ハブ画面やイベント一覧など、大容量DB本体が不要なページ向け）
    if (format === "auth") {
      return NextResponse.json({ ok: true }, { headers: NOINDEX_HEADERS });
    }

    const wantPointer = format === "pointer";

    // Vercel 本番環境での pointer 要求時は、Supabase Storage の署名付きURLを優先返却（4.5MB制限を完全回避）
    // ※ローカル環境では常にローカルの最新 data/stories.json を優先して返す
    if (wantPointer && Boolean(process.env.VERCEL) && isCloudConfigured()) {
      const signedUrl = await createSignedDownloadUrl();
      if (signedUrl) {
        const encoded = Buffer.from(signedUrl, "utf-8").toString("base64");
        return NextResponse.json(
          { pointer: true, _p: encoded, signedUrl },
          { headers: NOINDEX_HEADERS }
        );
      }
    }

    // ローカル開発環境では 54MB の JSON.parse + gzip level 9 再圧縮をスキップし、ファイルを直接高速返却
    if (!process.env.VERCEL) {
      try {
        const rawBuf = await fs.readFile(DATA_FILE_PATH);
        return new NextResponse(new Uint8Array(rawBuf), {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            ...NOINDEX_HEADERS,
          },
        });
      } catch {
        // fallback to readDatabase()
      }
    }

    const db = await readDatabase();
    return gzipJsonResponse(db);
  } catch (error) {
    console.error("Failed to read stories.json:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "データの読み込みに失敗しました。" },
      { status: 500, headers: NOINDEX_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!(await verifyRequestPasscode(req))) {
      return NextResponse.json(
        { error: "UNAUTHORIZED", message: "パスコードが正しくありません。" },
        { status: 401, headers: NOINDEX_HEADERS }
      );
    }

    const action = req.nextUrl.searchParams.get("action");

    // 1. 署名付きアップロードURLの発行（Vercelの4.5MBリクエスト制限をバイパスしてクライアントから直接SupabaseへPUTする用）
    if (action === "upload-url") {
      const body = await readJsonBody<{ passcode?: string }>(req).catch(
        () => ({} as { passcode?: string })
      );
      if (body.passcode) {
        await writeCloudMeta({ passcode: body.passcode });
      }
      const signedUploadUrl = await createSignedUploadUrlForDb();
      if (!signedUploadUrl) {
        return NextResponse.json(
          { ok: false, error: "クラウドのアップロードURL発行に失敗しました。" },
          { status: 500, headers: NOINDEX_HEADERS }
        );
      }
      return NextResponse.json(
        {
          ok: true,
          signedUploadUrl,
          isVercel: Boolean(process.env.VERCEL),
        },
        { headers: NOINDEX_HEADERS }
      );
    }

    // 2. クライアントがクラウドへ直接アップロード完了した後にローカルファイルも同期する通知（ローカル開発時のみ）
    if (action === "sync-from-cloud") {
      if (!process.env.VERCEL && isCloudConfigured()) {
        try {
          const db = await downloadDbFromCloud();
          await writeLocalDbSafe(db);
        } catch {
          // ignore on read-only env
        }
      }
      return NextResponse.json({ ok: true }, { headers: NOINDEX_HEADERS });
    }

    // 3. 従来の直接ボディPOST（ローカル開発環境等）
    const currentDb = await readDatabase();
    const body = await readJsonBody<Partial<StoryDatabase>>(req);
    const updatedDb: StoryDatabase = {
      passcode: body.passcode !== undefined ? body.passcode : currentDb.passcode,
      characters: body.characters ?? currentDb.characters,
      assets: body.assets ?? currentDb.assets,
      episodes: body.episodes ?? currentDb.episodes,
    };

    let localError: string | undefined;
    try {
      await writeDatabase(updatedDb);
    } catch (error) {
      localError = error instanceof Error ? error.message : String(error);
      if (!isCloudConfigured()) throw error;
      console.warn("Local save failed, falling back to cloud:", localError);
    }

    let cloudSynced = false;
    let cloudError: string | undefined;
    if (isCloudAutoSaveEnabled()) {
      const cloud = await uploadDbToCloud(updatedDb);
      cloudSynced = cloud.ok;
      cloudError = cloud.error;
      if (!cloud.ok) {
        console.error("Cloud auto-save failed:", cloud.error);
        if (localError) throw new Error(cloud.error || localError);
      }
    } else if (localError) {
      throw new Error(localError);
    }

    return NextResponse.json(
      { ok: true, cloudSynced, cloudError },
      { headers: NOINDEX_HEADERS }
    );
  } catch (error) {
    console.error("Failed to write stories.json:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "データの保存に失敗しました。" },
      { status: 500, headers: NOINDEX_HEADERS }
    );
  }
}

import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import zlib from "zlib";
import { promisify } from "util";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { verifyGithubSessionFromHeaders } from "@/lib/githubAuth";
import type { StoryDatabase } from "@/types/story";

const gzip = promisify(zlib.gzip);
const gunzip = promisify(zlib.gunzip);

export const DATA_FILE_PATH = path.join(process.cwd(), "data", "stories.json");

const BUCKET = process.env.SUPABASE_STORAGE_BUCKET || "ba-story";
const OBJECT_PATH = process.env.SUPABASE_STORAGE_PATH || "stories.json.gz";
const META_PATH = "meta.json";

export interface CloudStatus {
  configured: boolean;
  bucket: string;
  objectPath: string;
  exists: boolean;
  updatedAt?: string;
  size?: number;
  error?: string;
}

/** Supabase の接続情報が env に設定されているか */
export function isCloudConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

/** 保存時にクラウドへ自動アップロードするか */
export function isCloudAutoSaveEnabled(): boolean {
  return isCloudConfigured() && process.env.BA_CLOUD_AUTO_SAVE !== "false";
}

let cachedClient: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (!isCloudConfigured()) {
    throw new Error("Supabase is not configured.");
  }
  if (!cachedClient) {
    cachedClient = createClient(
      process.env.SUPABASE_URL as string,
      process.env.SUPABASE_SERVICE_ROLE_KEY as string,
      {
        auth: { persistSession: false, autoRefreshToken: false },
      }
    );
  }
  return cachedClient;
}

/** バケットが無ければ非公開で自動作成する */
export async function ensureBucketExists(): Promise<void> {
  if (!isCloudConfigured()) return;
  try {
    const client = getClient();
    const { data: buckets } = await client.storage.listBuckets();
    if (!buckets?.some((b) => b.name === BUCKET)) {
      await client.storage.createBucket(BUCKET, { public: false });
    }
  } catch {
    // ignore
  }
}

/** クラウド上の軽量メタデータ（パスコード等）を読む */
export async function readCloudMeta(): Promise<{ passcode?: string } | null> {
  if (!isCloudConfigured()) return null;
  try {
    const { data, error } = await getClient()
      .storage.from(BUCKET)
      .download(META_PATH);
    if (error || !data) return null;
    const text = await data.text();
    return JSON.parse(text) as { passcode?: string };
  } catch {
    return null;
  }
}

/** クラウド上の軽量メタデータ（パスコード等）を更新する */
export async function writeCloudMeta(meta: {
  passcode: string;
}): Promise<void> {
  cachedExpectedPasscode = null;
  if (!isCloudConfigured()) return;
  try {
    await ensureBucketExists();
    const body = Buffer.from(
      JSON.stringify({ ...meta, updatedAt: new Date().toISOString() }),
      "utf-8"
    );
    await getClient().storage.from(BUCKET).upload(META_PATH, body, {
      upsert: true,
      contentType: "application/json",
      cacheControl: "0",
    });
  } catch {
    // ignore
  }
}

let cachedExpectedPasscode: { value: string; expiresAt: number } | null = null;

/** 現在の有効なパスコードを高速に取得する（54MB全体を読まずに検証可能にする） */
export async function resolveExpectedPasscode(): Promise<string> {
  if (cachedExpectedPasscode && Date.now() < cachedExpectedPasscode.expiresAt) {
    return cachedExpectedPasscode.value;
  }

  // 1. ローカル環境ではまずローカルファイルの先頭2KBから "passcode":"..." を高速抽出（0.5ms未満）
  if (!process.env.VERCEL) {
    try {
      const fh = await fs.open(DATA_FILE_PATH, "r");
      try {
        const buf = Buffer.alloc(2048);
        const { bytesRead } = await fh.read(buf, 0, 2048, 0);
        const head = buf.subarray(0, bytesRead).toString("utf-8");
        const m = head.match(/"passcode"\s*:\s*"([^"]*)"/);
        if (m && m[1]) {
          cachedExpectedPasscode = { value: m[1], expiresAt: Date.now() + 60_000 };
          return m[1];
        }
      } finally {
        await fh.close();
      }
    } catch {
      // ignore
    }
  }

  // 2. クラウドの meta.json から確認（Vercel環境・UIからの変更反映）
  if (isCloudConfigured()) {
    const meta = await readCloudMeta();
    if (meta?.passcode) {
      cachedExpectedPasscode = { value: meta.passcode, expiresAt: Date.now() + 60_000 };
      return meta.passcode;
    }
  }

  // 3. ローカルファイルの先頭2KBから抽出（Vercel環境でのフォールバック）
  try {
    const fh = await fs.open(DATA_FILE_PATH, "r");
    try {
      const buf = Buffer.alloc(2048);
      const { bytesRead } = await fh.read(buf, 0, 2048, 0);
      const head = buf.subarray(0, bytesRead).toString("utf-8");
      const m = head.match(/"passcode"\s*:\s*"([^"]*)"/);
      if (m && m[1]) {
        cachedExpectedPasscode = { value: m[1], expiresAt: Date.now() + 60_000 };
        return m[1];
      }
    } finally {
      await fh.close();
    }
  } catch {
    // ignore
  }

  // 4. 環境変数フォールバック
  if (process.env.BA_PASSCODE) return process.env.BA_PASSCODE;

  return "";
}

/** リクエストの GitHub OAuth セッション、またはヘッダー x-passcode を厳密検証する */
export async function verifyRequestPasscode(req: {
  headers: { get(name: string): string | null };
}): Promise<boolean> {
  if (verifyGithubSessionFromHeaders(req.headers)) {
    return true;
  }
  const provided = (req.headers.get("x-passcode") || "").trim();
  if (!provided) return false;
  const expected = await resolveExpectedPasscode();
  if (!expected) return false;
  const providedBuf = Buffer.from(provided, "utf-8");
  const expectedBuf = Buffer.from(expected, "utf-8");
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/** クライアント直接ダウンロード用の署名付きURL（120秒有効）を発行（Vercel 4.5MB制限対策） */
export async function createSignedDownloadUrl(): Promise<string | null> {
  if (!isCloudConfigured()) return null;
  try {
    const { data, error } = await getClient()
      .storage.from(BUCKET)
      .createSignedUrl(OBJECT_PATH, 120);
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  } catch {
    return null;
  }
}

/** クライアント直接アップロード用の署名付きURLを発行（Vercel 4.5MB制限対策） */
export async function createSignedUploadUrlForDb(): Promise<string | null> {
  if (!isCloudConfigured()) return null;
  try {
    await ensureBucketExists();
    const { data, error } = await getClient()
      .storage.from(BUCKET)
      .createSignedUploadUrl(OBJECT_PATH, { upsert: true });
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  } catch {
    return null;
  }
}

export async function getCloudStatus(): Promise<CloudStatus> {
  const base = { bucket: BUCKET, objectPath: OBJECT_PATH };
  if (!isCloudConfigured()) {
    return { configured: false, exists: false, ...base };
  }
  try {
    const fileName = path.basename(OBJECT_PATH);
    const dir = path.dirname(OBJECT_PATH);
    const { data, error } = await getClient()
      .storage.from(BUCKET)
      .list(dir === "." ? "" : dir, { search: fileName, limit: 100 });
    if (error) {
      return { configured: true, exists: false, error: error.message, ...base };
    }
    const hit = (data || []).find((item) => item.name === fileName);
    if (!hit) {
      return { configured: true, exists: false, ...base };
    }
    return {
      configured: true,
      exists: true,
      updatedAt: hit.updated_at || undefined,
      size: (hit.metadata as { size?: number } | null)?.size,
      ...base,
    };
  } catch (error) {
    return {
      configured: true,
      exists: false,
      error: error instanceof Error ? error.message : String(error),
      ...base,
    };
  }
}

/** gzip 圧縮して Supabase Storage にアップロードする */
export async function uploadDbToCloud(
  db: StoryDatabase
): Promise<{ ok: boolean; size: number; error?: string }> {
  if (!isCloudConfigured()) {
    return { ok: false, size: 0, error: "Supabase is not configured." };
  }
  await ensureBucketExists();
  const raw = Buffer.from(JSON.stringify(db), "utf-8");
  const compressed = await gzip(raw, { level: 9 });
  const { error } = await getClient()
    .storage.from(BUCKET)
    .upload(OBJECT_PATH, compressed, {
      upsert: true,
      contentType: "application/gzip",
      cacheControl: "0",
    });
  if (error) {
    return { ok: false, size: compressed.length, error: error.message };
  }
  if (db.passcode) {
    await writeCloudMeta({ passcode: db.passcode });
  }
  return { ok: true, size: compressed.length };
}

/** ローカルの stories.json を読み、クラウドへアップロードする */
export async function pushLocalDbToCloud(): Promise<{
  ok: boolean;
  size: number;
  error?: string;
}> {
  const raw = await fs.readFile(DATA_FILE_PATH, "utf-8");
  const db = JSON.parse(raw) as StoryDatabase;
  return uploadDbToCloud(db);
}

/** クラウドから DB を取得する（ローカルへは書き込まない） */
export async function downloadDbFromCloud(): Promise<StoryDatabase> {
  if (!isCloudConfigured()) {
    throw new Error("Supabase is not configured.");
  }
  const { data, error } = await getClient()
    .storage.from(BUCKET)
    .download(OBJECT_PATH);
  if (error || !data) {
    throw new Error(error?.message || "Cloud database not found.");
  }
  const arrayBuffer = await data.arrayBuffer();
  const raw = await gunzip(Buffer.from(arrayBuffer));
  return JSON.parse(raw.toString("utf-8")) as StoryDatabase;
}

/** クラウドから取得してローカルへ書き込む（既存ファイルは .bak に退避） */
export async function pullCloudDbToLocal(): Promise<StoryDatabase> {
  const db = await downloadDbFromCloud();
  await fs.mkdir(path.dirname(DATA_FILE_PATH), { recursive: true });
  try {
    await fs.copyFile(DATA_FILE_PATH, `${DATA_FILE_PATH}.bak`);
  } catch {
    // 既存ファイルが無い場合は無視
  }
  await fs.writeFile(DATA_FILE_PATH, JSON.stringify(db), "utf-8");
  cachedExpectedPasscode = null;
  return db;
}

/** ローカルへ書き込む。読み取り専用環境（Vercel等）では失敗を握りつぶす */
export async function writeLocalDbSafe(
  db: StoryDatabase
): Promise<{ ok: boolean; error?: string }> {
  try {
    await fs.mkdir(path.dirname(DATA_FILE_PATH), { recursive: true });
    await fs.writeFile(DATA_FILE_PATH, JSON.stringify(db), "utf-8");
    cachedExpectedPasscode = null;
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import zlib from "zlib";
import { promisify } from "util";
import {
  StoryBlock,
  StoryCategory,
  StoryDatabase,
  StoryEpisode,
} from "@/types/story";
import {
  createSignedUploadUrlForDb,
  downloadDbFromCloud,
  isCloudAutoSaveEnabled,
  isCloudConfigured,
  uploadDbToCloud,
  verifyRequestPasscode,
  writeCloudMeta,
  writeLocalDbSafe,
} from "@/lib/cloudStore";
import { readJsonBody } from "@/lib/serverHttp";
import {
  checkAuthBlock,
  clearAuthFailures,
  createAuthRateLimitResponse,
  getClientIp,
  recordAuthFailure,
} from "@/lib/authRateLimit";
import { parseSearchQuery, matchesParsedQuery } from "@/lib/searchQueryParser";
import { EVENT_STORY_CATALOG } from "@/lib/storyCatalog";

const gunzip = promisify(zlib.gunzip);
const gzip = promisify(zlib.gzip);

export const runtime = "nodejs";
export const maxDuration = 60;

const DATA_FILE_PATH = path.join(process.cwd(), "data", "stories.json");
const DATA_GZIP_PATH = path.join(process.cwd(), "data", "stories.json.gz");
const INDEX_GZIP_PATH = path.join(process.cwd(), "data", "stories-index.json.gz");
const SHARDS_DIR = path.join(process.cwd(), "data", "episode-shards");

function getEpisodeShardHex(epId: string): string {
  let h = 2166136261;
  for (let i = 0; i < epId.length; i++) {
    h ^= epId.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h & 0x3f).toString(16).padStart(2, "0");
}

const NOINDEX_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Cache-Control": "no-store",
};

const EVENT_NAME_BY_EVENT_ID = new Map<number, string>(
  EVENT_STORY_CATALOG.map((e) => [e.eventId, e.title])
);

// ============================================================
// サーバー側シングルトンキャッシュ（分割配信用）
// ============================================================
let cachedFullDb: StoryDatabase | null = null;
let cachedEpisodeMap: Map<string, StoryEpisode> | null = null;
let cachedIndexObject: StoryDatabase | null = null;
let cachedIndexJsonGzip: Buffer | null = null;
const cachedShardMap = new Map<string, Record<string, StoryEpisode>>();
let loadPromise: Promise<StoryDatabase> | null = null;
let preferRuntimeDbOverStaticBundle = false;
let cloudDbUpdatedAtMs = 0;

function invalidateServerCaches(): void {
  cachedFullDb = null;
  cachedEpisodeMap = null;
  cachedIndexObject = null;
  cachedIndexJsonGzip = null;
  cachedShardMap.clear();
  loadPromise = null;
}

async function areShardsFresh(): Promise<boolean> {
  if (preferRuntimeDbOverStaticBundle || cachedFullDb) {
    return false;
  }
  try {
    const idxStat = await fs.stat(INDEX_GZIP_PATH);
    if (cloudDbUpdatedAtMs > idxStat.mtimeMs) {
      return false;
    }
    try {
      const jsonStat = await fs.stat(DATA_FILE_PATH);
      return idxStat.mtimeMs >= jsonStat.mtimeMs - 1000;
    } catch {
      // stories.json is excluded in Vercel production deployments
      return true;
    }
  } catch {
    return false;
  }
}

async function loadPrebuiltIndexGzip(): Promise<Buffer | null> {
  if (cachedIndexJsonGzip) return cachedIndexJsonGzip;
  if (!(await areShardsFresh())) return null;
  try {
    const buf = await fs.readFile(INDEX_GZIP_PATH);
    cachedIndexJsonGzip = buf;
    return buf;
  } catch {
    return null;
  }
}

async function loadEpisodeFromShard(epId: string): Promise<StoryEpisode | undefined> {
  if (!epId) return undefined;
  if (cachedEpisodeMap?.has(epId)) return cachedEpisodeMap.get(epId);
  if (!(await areShardsFresh())) return undefined;
  const hex = getEpisodeShardHex(epId);
  let shard = cachedShardMap.get(hex);
  if (!shard) {
    try {
      const gz = await fs.readFile(path.join(SHARDS_DIR, `s${hex}.json.gz`));
      const raw = await gunzip(gz);
      shard = JSON.parse(raw.toString("utf-8")) as Record<string, StoryEpisode>;
      if (cachedShardMap.size >= 24) {
        const oldestKey = cachedShardMap.keys().next().value;
        if (oldestKey) cachedShardMap.delete(oldestKey);
      }
      cachedShardMap.set(hex, shard);
    } catch {
      return undefined;
    }
  }
  return shard[epId];
}

async function hydrateServerCaches(db: StoryDatabase): Promise<StoryDatabase> {
  const epMap = new Map<string, StoryEpisode>();
  const indexEpisodes: StoryEpisode[] = [];

  for (const ep of db.episodes || []) {
    epMap.set(ep.id, ep);
    indexEpisodes.push({
      ...ep,
      // 目次＆MomoTalk用途のみ：ストーリー本編の dialogue / choice / image / bgm ブロックは含めない
      blocks: (ep.blocks || []).filter((b) => b.type === "momotalk"),
    });
  }

  const indexObj: StoryDatabase = {
    passcode: "",
    characters: db.characters || [],
    assets: db.assets || [],
    episodes: indexEpisodes,
  };

  const gzBuf = await gzip(Buffer.from(JSON.stringify(indexObj), "utf-8"), {
    level: 6,
  });

  cachedFullDb = db;
  cachedEpisodeMap = epMap;
  cachedIndexObject = indexObj;
  cachedIndexJsonGzip = gzBuf;
  return db;
}

async function readDatabaseFromDiskOrCloud(): Promise<StoryDatabase> {
  // 0. クラウド同期・Web保存直後はビルド時静的バンドルよりクラウド最新DBを優先
  if (preferRuntimeDbOverStaticBundle && isCloudConfigured()) {
    try {
      const db = await downloadDbFromCloud();
      await writeLocalDbSafe(db);
      return db;
    } catch {
      // fall through to disk/bundle fallback
    }
  }

  // 1. ローカルの非圧縮 stories.json を優先（開発中の編集即時反映用）
  try {
    const raw = await fs.readFile(DATA_FILE_PATH, "utf-8");
    return JSON.parse(raw) as StoryDatabase;
  } catch {
    // continue to .json.gz
  }

  // 2. バンドル済みの data/stories.json.gz を読み込み（Vercel 本番環境での高速ロード）
  try {
    const gz = await fs.readFile(DATA_GZIP_PATH);
    const raw = await gunzip(gz);
    return JSON.parse(raw.toString("utf-8")) as StoryDatabase;
  } catch {
    // continue to cloud
  }

  // 3. クラウド（Supabase Storage）フォールバック
  if (isCloudConfigured()) {
    const db = await downloadDbFromCloud();
    await writeLocalDbSafe(db);
    return db;
  }

  // 4. 最終フォールバック
  return {
    passcode: "",
    characters: [],
    assets: [],
    episodes: [],
  };
}

async function loadServerFullDb(): Promise<StoryDatabase> {
  if (cachedFullDb && cachedEpisodeMap && cachedIndexObject && cachedIndexJsonGzip) {
    return cachedFullDb;
  }
  if (loadPromise) {
    return loadPromise;
  }
  loadPromise = (async () => {
    try {
      const db = await readDatabaseFromDiskOrCloud();
      return await hydrateServerCaches(db);
    } finally {
      loadPromise = null;
    }
  })();
  return loadPromise;
}

// ============================================================
// スクレイピング対策：IP単位スライディングウィンドウ（1分間に50回制限）
// ============================================================
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 50;
const rateLimitMap = new Map<string, number[]>();

function checkRateLimit(ip: string): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;

  if (rateLimitMap.size > 5000) {
    for (const [k, list] of rateLimitMap.entries()) {
      const valid = list.filter((t) => t > cutoff);
      if (valid.length === 0) {
        rateLimitMap.delete(k);
      } else {
        rateLimitMap.set(k, valid);
      }
    }
  }

  const prev = rateLimitMap.get(ip) || [];
  const active = prev.filter((ts) => ts > cutoff);

  if (active.length >= RATE_LIMIT_MAX_REQUESTS) {
    rateLimitMap.set(ip, active);
    return { allowed: false, remaining: 0 };
  }

  active.push(now);
  rateLimitMap.set(ip, active);
  return {
    allowed: true,
    remaining: Math.max(0, RATE_LIMIT_MAX_REQUESTS - active.length),
  };
}

// ============================================================
// サーバー側横断検索（全2,568話から上位80件のみ返却）
// ============================================================
interface ServerSearchHit {
  episodeId: string;
  episodeTitle: string;
  category: StoryCategory;
  volume: string;
  chapter: string;
  episodeNumber: string;
  blockId: string;
  speaker: string;
  text: string;
  isBranch?: string;
  choiceContext?: string;
}

type StorySearchMode = "all" | "dialogue";

function runServerSearch(
  db: StoryDatabase,
  query: string,
  mode: StorySearchMode = "all"
): ServerSearchHit[] {
  const parsed = parseSearchQuery(query);
  if (parsed.length === 0) return [];

  const charNameById = new Map<number, string>();
  for (const c of db.characters || []) {
    if (c.charId && c.speaker) {
      charNameById.set(c.charId, c.speaker);
    }
  }

  const hits: ServerSearchHit[] = [];
  const MAX_HITS = mode === "dialogue" ? 120 : 80;
  const isDialogueOnly = mode === "dialogue";

  for (const ep of db.episodes || []) {
    if (hits.length >= MAX_HITS) break;

    const eventName = ep.eventId
      ? EVENT_NAME_BY_EVENT_ID.get(ep.eventId) || ""
      : "";
    const charName = ep.charId ? charNameByCharIdSafe(charNameById, ep.charId) : "";
    const epMetaText = `${ep.title} ${ep.summary || ""} ${ep.volume} ${ep.chapter} ${ep.episodeNumber} ${eventName} ${charName}`;
    const epHitCountBefore = hits.length;

    const scanBlocks = (blocks: StoryBlock[], branchLabel?: string) => {
      for (const b of blocks) {
        if (hits.length >= MAX_HITS) return;
        if (b.type === "dialogue") {
          const matched = matchesParsedQuery(parsed, {
            text: isDialogueOnly
              ? b.text
              : `${b.text} ${b.speaker} ${b.affiliation || ""} ${epMetaText}`,
            fields: {
              speaker: b.speaker,
              話者: b.speaker,
              char: b.speaker,
              生徒: b.speaker,
              club: b.affiliation || "",
              部活: b.affiliation || "",
              vol: ep.volume,
              volume: ep.volume,
              chapter: ep.chapter,
              category: ep.category,
              event: eventName,
              title: ep.title,
            },
          });
          if (matched) {
            hits.push({
              episodeId: ep.id,
              episodeTitle: ep.title,
              category: ep.category,
              volume: ep.volume,
              chapter: ep.chapter,
              episodeNumber: ep.episodeNumber,
              blockId: b.id,
              speaker: b.affiliation ? `${b.speaker} (${b.affiliation})` : b.speaker,
              text: b.text,
              isBranch: branchLabel,
              choiceContext: branchLabel,
            });
          }
        } else if (b.type === "momotalk") {
          for (const m of b.messages) {
            if (hits.length >= MAX_HITS) break;
            if (m.role === "student") {
              const joined = m.bubbles.join(" / ");
              const matched = matchesParsedQuery(parsed, {
                text: isDialogueOnly
                  ? joined
                  : `${joined} ${m.speaker} MomoTalk ${epMetaText}`,
                fields: {
                  speaker: m.speaker,
                  話者: m.speaker,
                  char: m.speaker,
                  生徒: m.speaker,
                  type: "momotalk",
                  title: ep.title,
                },
              });
              if (matched) {
                hits.push({
                  episodeId: ep.id,
                  episodeTitle: ep.title,
                  category: ep.category,
                  volume: ep.volume,
                  chapter: ep.chapter,
                  episodeNumber: ep.episodeNumber,
                  blockId: b.id,
                  speaker: `🍑 MomoTalk (${m.speaker})`,
                  text: joined,
                });
              }
            } else {
              for (const opt of m.options) {
                if (hits.length >= MAX_HITS) break;
                const matched = matchesParsedQuery(parsed, {
                  text: isDialogueOnly
                    ? opt.text
                    : `${opt.text} 先生 MomoTalk ${epMetaText}`,
                  fields: {
                    speaker: "先生",
                    話者: "先生",
                    type: "momotalk",
                    title: ep.title,
                  },
                });
                if (matched) {
                  hits.push({
                    episodeId: ep.id,
                    episodeTitle: ep.title,
                    category: ep.category,
                    volume: ep.volume,
                    chapter: ep.chapter,
                    episodeNumber: ep.episodeNumber,
                    blockId: b.id,
                    speaker: "🍑 MomoTalk (先生)",
                    text: opt.text,
                  });
                }
                for (const rep of opt.replies || []) {
                  if (hits.length >= MAX_HITS) break;
                  const repJoined = rep.bubbles.join(" / ");
                  const repMatched = matchesParsedQuery(parsed, {
                    text: isDialogueOnly
                      ? repJoined
                      : `${repJoined} ${rep.speaker} MomoTalk ${epMetaText}`,
                    fields: {
                      speaker: rep.speaker,
                      話者: rep.speaker,
                      char: rep.speaker,
                      生徒: rep.speaker,
                      type: "momotalk",
                      title: ep.title,
                    },
                  });
                  if (repMatched) {
                    hits.push({
                      episodeId: ep.id,
                      episodeTitle: ep.title,
                      category: ep.category,
                      volume: ep.volume,
                      chapter: ep.chapter,
                      episodeNumber: ep.episodeNumber,
                      blockId: b.id,
                      speaker: `🍑 MomoTalk (${rep.speaker})`,
                      text: repJoined,
                    });
                  }
                }
              }
            }
          }
        } else if (!isDialogueOnly && (b.type === "bgm" || b.type === "se")) {
          const matched = matchesParsedQuery(parsed, {
            text: `${b.title} ${b.type} ${epMetaText}`,
            fields: {
              bgm: b.type === "bgm" ? b.title : "",
              se: b.type === "se" ? b.title : "",
              type: b.type,
              title: ep.title,
            },
          });
          if (matched) {
            hits.push({
              episodeId: ep.id,
              episodeTitle: ep.title,
              category: ep.category,
              volume: ep.volume,
              chapter: ep.chapter,
              episodeNumber: ep.episodeNumber,
              blockId: b.id,
              speaker: b.type === "bgm" ? "🎵 BGM" : "🔊 SE",
              text: b.title,
              isBranch: branchLabel,
              choiceContext: branchLabel,
            });
          }
        } else if (b.type === "choice") {
          for (const opt of b.options) {
            if (hits.length >= MAX_HITS) break;
            const matched = matchesParsedQuery(parsed, {
              text: isDialogueOnly
                ? opt.label
                : `${opt.label} 選択肢 Reply ${epMetaText}`,
              fields: {
                speaker: "先生",
                話者: "先生",
                type: "choice",
                title: ep.title,
              },
            });
            if (matched) {
              hits.push({
                episodeId: ep.id,
                episodeTitle: ep.title,
                category: ep.category,
                volume: ep.volume,
                chapter: ep.chapter,
                episodeNumber: ep.episodeNumber,
                blockId: b.id,
                speaker: "Reply 選択肢",
                text: opt.label,
              });
            }
            scanBlocks(opt.blocks, `選択肢「${opt.label}」`);
          }
        } else if (!isDialogueOnly && b.type === "cutscene") {
          const matched = matchesParsedQuery(parsed, {
            text: `${b.title} ${b.description || ""} ${b.cutsceneId} ${(b.participants || [])
              .map((p) => p.name)
              .join(" ")} ${epMetaText}`,
            fields: {
              type: "cutscene",
              title: ep.title,
              speaker: (b.participants || []).map((p) => p.name),
            },
          });
          if (matched) {
            hits.push({
              episodeId: ep.id,
              episodeTitle: ep.title,
              category: ep.category,
              volume: ep.volume,
              chapter: ep.chapter,
              episodeNumber: ep.episodeNumber,
              blockId: b.id,
              speaker: "🎬 カットシーン",
              text: b.title,
              isBranch: branchLabel,
              choiceContext: branchLabel,
            });
          }
        }
      }
    };

    scanBlocks(ep.blocks || []);

    // 本文ブロックで1件もヒットせず、タイトル・イベント名・生徒名等でヒットした場合（セリフ単位検索時はスキップ）
    if (!isDialogueOnly && hits.length === epHitCountBefore && hits.length < MAX_HITS) {
      const metaMatched = matchesParsedQuery(parsed, {
        text: epMetaText,
        fields: {
          title: ep.title,
          vol: ep.volume,
          volume: ep.volume,
          chapter: ep.chapter,
          category: ep.category,
          event: eventName,
          char: charName,
          生徒: charName,
        },
      });
      if (metaMatched) {
        hits.push({
          episodeId: ep.id,
          episodeTitle: ep.title,
          category: ep.category,
          volume: ep.volume,
          chapter: ep.chapter,
          episodeNumber: ep.episodeNumber,
          blockId: ep.blocks?.[0]?.id || "top",
          speaker: ep.volume,
          text: ep.summary || `${ep.chapter} / ${ep.title}`,
        });
      }
    }
  }

  return hits;
}

function charNameByCharIdSafe(map: Map<number, string>, charId: number): string {
  return map.get(charId) || "";
}

// ============================================================
// GET /api/stories（分割配信 ＋ レート制限）
// ============================================================
export async function GET(req: NextRequest) {
  try {
    const format = req.nextUrl.searchParams.get("format") || "index";

    if (format === "auth") {
      return NextResponse.json({ ok: true }, { headers: NOINDEX_HEADERS });
    }

    if (format === "pointer") {
      return NextResponse.json(
        {
          error: "BULK_DISABLED",
          message: "DBの一括取得は廃止されました。",
        },
        { status: 400, headers: NOINDEX_HEADERS }
      );
    }

    const clientIp = getClientIp(req);
    const rate = checkRateLimit(clientIp);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "RATE_LIMITED",
          message:
            "アクセス頻度が高すぎます（1分間に50回まで）。少し待ってから再度お試しください。",
        },
        {
          status: 429,
          headers: {
            ...NOINDEX_HEADERS,
            "Retry-After": "60",
            "X-RateLimit-Remaining": "0",
          },
        }
      );
    }

    const rateHeaders = {
      "X-RateLimit-Remaining": String(rate.remaining),
      "X-Robots-Tag": "noindex, nofollow, noarchive",
    };

    // 1. 単一エピソード本文の分割取得（64分割シャードを優先使用）
    if (format === "episode") {
      const id = (req.nextUrl.searchParams.get("id") || "").trim();
      let episode = id ? await loadEpisodeFromShard(id) : undefined;
      if (!episode && id) {
        await loadServerFullDb();
        episode = cachedEpisodeMap?.get(id);
      }
      if (!episode) {
        return NextResponse.json(
          { error: "NOT_FOUND", message: "エピソードが見つかりません。" },
          { status: 404, headers: { ...NOINDEX_HEADERS, ...rateHeaders } }
        );
      }
      return NextResponse.json(
        { episode },
        {
          headers: {
            ...rateHeaders,
            "Cache-Control": "private, max-age=600, stale-while-revalidate=3600",
          },
        }
      );
    }

    // 2. サーバー側検索
    if (format === "search") {
      const q = (req.nextUrl.searchParams.get("q") || "").trim();
      const modeParam = req.nextUrl.searchParams.get("mode");
      const searchMode: StorySearchMode =
        modeParam === "dialogue" ? "dialogue" : "all";
      if (!q) {
        return NextResponse.json(
          { hits: [] },
          { headers: { ...NOINDEX_HEADERS, ...rateHeaders } }
        );
      }
      const fullDb = await loadServerFullDb();
      const hits = runServerSearch(fullDb, q, searchMode);
      return NextResponse.json(
        { hits },
        { headers: { ...NOINDEX_HEADERS, ...rateHeaders } }
      );
    }

    // 3. 目次 ＋ MomoTalk 軽量ペイロード（事前圧縮済み stories-index.json.gz を優先配信）
    let gzIdx = await loadPrebuiltIndexGzip();
    if (!gzIdx) {
      await loadServerFullDb();
      gzIdx = cachedIndexJsonGzip;
    }

    const acceptEncoding = (req.headers.get("accept-encoding") || "").toLowerCase();
    if (acceptEncoding.includes("gzip") && gzIdx) {
      return new NextResponse(new Uint8Array(gzIdx), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Encoding": "gzip",
          "Cache-Control": "private, no-cache",
          ...rateHeaders,
        },
      });
    }

    if (!cachedIndexObject && gzIdx) {
      const rawIdx = await gunzip(gzIdx);
      cachedIndexObject = JSON.parse(rawIdx.toString("utf-8")) as StoryDatabase;
    }

    return NextResponse.json(cachedIndexObject, {
      headers: {
        "Cache-Control": "private, no-cache",
        ...rateHeaders,
      },
    });
  } catch (error) {
    console.error("Failed to serve /api/stories:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "データの読み込みに失敗しました。" },
      { status: 500, headers: NOINDEX_HEADERS }
    );
  }
}

// ============================================================
// POST /api/stories（管理者書き込み・認証必須）
// ============================================================
async function writeDatabase(db: StoryDatabase): Promise<void> {
  await fs.mkdir(path.dirname(DATA_FILE_PATH), { recursive: true });
  await fs.writeFile(DATA_FILE_PATH, JSON.stringify(db), "utf-8");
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
        { error: "UNAUTHORIZED", message: "パスコードが正しくありません。" },
        { status: 401, headers: NOINDEX_HEADERS }
      );
    }
    clearAuthFailures(clientIp);

    const action = req.nextUrl.searchParams.get("action");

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

    if (action === "sync-from-cloud") {
      preferRuntimeDbOverStaticBundle = true;
      cloudDbUpdatedAtMs = Date.now();
      invalidateServerCaches();
      if (isCloudConfigured()) {
        try {
          const db = await downloadDbFromCloud();
          if (!process.env.VERCEL) {
            await writeLocalDbSafe(db);
          }
          await hydrateServerCaches(db);
        } catch {
          // ignore on read-only or temporary cloud failure
        }
      }
      return NextResponse.json({ ok: true }, { headers: NOINDEX_HEADERS });
    }

    const currentDb = await loadServerFullDb();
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

    preferRuntimeDbOverStaticBundle = true;
    cloudDbUpdatedAtMs = Date.now();
    invalidateServerCaches();
    await hydrateServerCaches(updatedDb);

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

import { StoryBlock, StoryCategory, StoryDatabase } from "@/types/story";
import { safeRemoveItem } from "@/lib/safeStorage";

export interface SearchHit {
  episodeId: string;
  episodeTitle: string;
  category?: StoryCategory;
  volume: string;
  chapter?: string;
  episodeNumber: string;
  blockId: string;
  speaker: string;
  text: string;
  isBranch?: string;
  choiceContext?: string;
}

let memoryCachedDb: StoryDatabase | null = null;
let cachedPasscode: string = "";
let currentDbSignature: string = "";

// ブラウザ内の同一セッション中のみ閲覧済みエピソード本文を保持（リロードで破棄・再クリック時の不要な再通信を防止）
const loadedEpisodeBlocksMap = new Map<string, StoryBlock[]>();

const IDB_NAME = "pw_local_cache_v2";
const IDB_STORE = "datasets";
const IDB_CACHE_KEY = "ba_story_index_cache_v10_split";
const IDB_EP_LRU_KEY = "ba_story_ep_lru_v10";
const LEGACY_IDB_KEYS = [
  "core_pack_v2571",
  "ba_story_index_cache_v6_split",
  "ba_story_index_cache_v7_split",
  "ba_story_index_cache_v8_split",
  "ba_story_index_cache_v9_split",
];

let idbPromise: Promise<IDBDatabase | null> | null = null;

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  if (idbPromise) return idbPromise;

  idbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          idbPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          idbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        idbPromise = null;
        resolve(null);
      };
    } catch {
      idbPromise = null;
      resolve(null);
    }
  });
  return idbPromise;
}

function computeDbSignature(db: StoryDatabase | null | undefined): string {
  if (!db) return "";
  const eps = db.episodes || [];
  let maxUpdated = "";
  let hash = 2166136261;
  for (let i = 0; i < eps.length; i++) {
    const ep = eps[i];
    const u = ep.updatedAt || "";
    if (u > maxUpdated) maxUpdated = u;
    const part = `${ep.id}|${ep.title}|${u}|${ep.blocks?.length || 0};`;
    for (let j = 0; j < part.length; j++) {
      hash ^= part.charCodeAt(j);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
  }
  return `${eps.length}:${db.characters?.length || 0}:${db.assets?.length || 0}:${maxUpdated}:${hash.toString(16)}`;
}

async function idbGetIndexDb(): Promise<StoryDatabase | null> {
  const idb = await openIdb();
  if (!idb) return null;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(IDB_STORE, "readonly");
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_CACHE_KEY);
      req.onsuccess = () => resolve((req.result as StoryDatabase) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function stripToIndexOnly(db: StoryDatabase): StoryDatabase {
  return {
    passcode: "",
    characters: db.characters || [],
    assets: db.assets || [],
    episodes: (db.episodes || []).map((ep) => ({
      ...ep,
      blocks: (ep.blocks || []).filter((b) => b.type === "momotalk"),
    })),
  };
}

async function idbSetIndexDb(data: StoryDatabase | null): Promise<void> {
  const idb = await openIdb();
  if (!idb) return;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      for (const oldKey of LEGACY_IDB_KEYS) {
        try {
          store.delete(oldKey);
        } catch {
          // ignore
        }
      }
      if (data === null) {
        store.delete(IDB_CACHE_KEY);
      } else {
        store.put(stripToIndexOnly(data), IDB_CACHE_KEY);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function mergeLoadedBlocksIntoDb(db: StoryDatabase): StoryDatabase {
  if (loadedEpisodeBlocksMap.size === 0) return db;
  return {
    ...db,
    episodes: db.episodes.map((ep) => {
      const loaded = loadedEpisodeBlocksMap.get(ep.id);
      return loaded ? { ...ep, blocks: loaded } : ep;
    }),
  };
}

export function hasEpisodeBlocksLoaded(epId: string): boolean {
  return loadedEpisodeBlocksMap.has(epId);
}

export function getLoadedEpisodeBlocks(epId: string): StoryBlock[] | undefined {
  return loadedEpisodeBlocksMap.get(epId);
}

export function getCachedDb(): { db: StoryDatabase | null; passcode: string } {
  return { db: memoryCachedDb, passcode: cachedPasscode };
}

export function setCachedDb(db: StoryDatabase | null, passcode?: string): void {
  if (!db) {
    currentDbSignature = "";
    memoryCachedDb = null;
    clearEpisodeCaches();
  } else {
    const nextSig = computeDbSignature(db);
    if (currentDbSignature && currentDbSignature !== nextSig) {
      clearEpisodeCaches();
    }
    currentDbSignature = nextSig;
    for (const ep of db.episodes || []) {
      const hasNonMomo = (ep.blocks || []).some((b) => b.type !== "momotalk");
      if (hasNonMomo) {
        loadedEpisodeBlocksMap.set(ep.id, ep.blocks);
      }
    }
    memoryCachedDb = mergeLoadedBlocksIntoDb(db);
  }
  if (typeof passcode === "string") {
    cachedPasscode = passcode;
  }
  void idbSetIndexDb(db);
}

export function clearCachedStoryAuth(): void {
  memoryCachedDb = null;
  cachedPasscode = "";
  currentDbSignature = "";
  clearEpisodeCaches();
  safeRemoveItem("ba_story_passcode");
  void idbSetIndexDb(null);
}

export async function verifyPasscodeOnly(
  _codeToTry = ""
): Promise<"ok" | "unauthorized" | "error"> {
  return "ok";
}

/**
 * 軽量インデックス ＋ MomoTalk データを取得する（ストーリー本文は含まれない分割配信方式）
 */
export async function loadStoryDatabaseWithCache(
  _codeToTry = "",
  forceRefresh = false
): Promise<{
  status: "ok" | "unauthorized" | "error";
  db: StoryDatabase | null;
  message?: string;
}> {
  if (forceRefresh) {
    clearEpisodeCaches();
  } else if (memoryCachedDb) {
    return { status: "ok", db: mergeLoadedBlocksIntoDb(memoryCachedDb) };
  }

  if (!forceRefresh) {
    const fromIdb = await idbGetIndexDb();
    if (
      fromIdb &&
      Array.isArray(fromIdb.episodes) &&
      fromIdb.episodes.length > 0
    ) {
      const localSig = computeDbSignature(fromIdb);
      currentDbSignature = localSig;
      const merged = mergeLoadedBlocksIntoDb(fromIdb);
      memoryCachedDb = merged;
      // バックグラウンドでサーバー側最新チェックサム（話数＋更新日時＋タイトル）を比較・同期
      void fetch("/api/stories?format=index", {
        credentials: "same-origin",
        cache: "no-cache",
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((remoteIndex: StoryDatabase | null) => {
          if (remoteIndex && Array.isArray(remoteIndex.episodes)) {
            const remoteSig = computeDbSignature(remoteIndex);
            if (remoteSig !== localSig) {
              currentDbSignature = remoteSig;
              clearEpisodeCaches();
              memoryCachedDb = remoteIndex;
              void idbSetIndexDb(remoteIndex);
            }
          }
        })
        .catch(() => {
          // ignore background sync error
        });
      return { status: "ok", db: merged };
    }
  }

  try {
    const res = await fetch("/api/stories?format=index", {
      credentials: "same-origin",
      cache: "no-cache",
    });
    if (res.status === 429) {
      return {
        status: "error",
        db: null,
        message:
          "アクセス頻度が高すぎます（1分間に50回制限）。少し待ってから再度お試しください。",
      };
    }
    if (!res.ok) {
      return {
        status: "error",
        db: null,
        message: "ストーリー一覧の取得に失敗しました。",
      };
    }

    const indexDb = (await res.json()) as StoryDatabase;
    const nextSig = computeDbSignature(indexDb);
    if (currentDbSignature && currentDbSignature !== nextSig) {
      clearEpisodeCaches();
    }
    currentDbSignature = nextSig;
    const merged = mergeLoadedBlocksIntoDb(indexDb);
    memoryCachedDb = merged;
    void idbSetIndexDb(indexDb);
    return { status: "ok", db: merged };
  } catch {
    return {
      status: "error",
      db: null,
      message: "サーバーとの通信に失敗しました。",
    };
  }
}

/**
 * 単一エピソードの本文（blocks）をオンデマンドで取得する
 */
interface EpLruEntry {
  blocks: StoryBlock[];
  updatedAt?: string;
}

interface EpLruStore {
  version: string;
  order: string[];
  entries: Record<string, EpLruEntry>;
}

function clearEpisodeCaches(): void {
  loadedEpisodeBlocksMap.clear();
  void idbClearEpLru();
}

async function idbClearEpLru(): Promise<void> {
  const idb = await openIdb();
  if (!idb) return;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(IDB_EP_LRU_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbGetEpLruStore(): Promise<EpLruStore | null> {
  const idb = await openIdb();
  if (!idb) return null;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(IDB_EP_LRU_KEY);
      req.onsuccess = () => {
        const raw = req.result as Partial<EpLruStore> | undefined;
        if (
          raw &&
          typeof raw === "object" &&
          typeof raw.version === "string" &&
          Array.isArray(raw.order) &&
          raw.entries &&
          typeof raw.entries === "object"
        ) {
          resolve(raw as EpLruStore);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSaveEpToLru(
  epId: string,
  blocks: StoryBlock[],
  updatedAt?: string
): Promise<void> {
  const idb = await openIdb();
  if (!idb) return;
  try {
    const existing = await idbGetEpLruStore();
    const versionMatches =
      existing && (!currentDbSignature || existing.version === currentDbSignature);
    const prevEntries = versionMatches ? { ...existing.entries } : {};
    const prevOrder = versionMatches ? existing.order.filter((k) => k !== epId) : [];

    prevOrder.push(epId);
    while (prevOrder.length > 40) {
      const oldest = prevOrder.shift();
      if (oldest) delete prevEntries[oldest];
    }

    const nextEntries: Record<string, EpLruEntry> = {};
    for (const k of prevOrder) {
      if (k === epId) {
        nextEntries[k] = { blocks, updatedAt };
      } else if (prevEntries[k]) {
        nextEntries[k] = prevEntries[k];
      }
    }

    const nextStore: EpLruStore = {
      version: currentDbSignature || existing?.version || "v1",
      order: prevOrder,
      entries: nextEntries,
    };
    const tx = idb.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(nextStore, IDB_EP_LRU_KEY);
  } catch {
    // ignore
  }
}

export async function loadEpisodeBlocks(epId: string): Promise<{
  status: "ok" | "rate_limited" | "error";
  blocks?: StoryBlock[];
  message?: string;
}> {
  const existing = loadedEpisodeBlocksMap.get(epId);
  if (existing) {
    return { status: "ok", blocks: existing };
  }

  const memEp = memoryCachedDb?.episodes?.find((e) => e.id === epId);
  const lruStore = await idbGetEpLruStore();
  if (lruStore && (!currentDbSignature || lruStore.version === currentDbSignature)) {
    const hit = lruStore.entries[epId];
    const updatedMatches =
      !memEp?.updatedAt || !hit?.updatedAt || memEp.updatedAt === hit.updatedAt;
    if (hit && Array.isArray(hit.blocks) && hit.blocks.length > 0 && updatedMatches) {
      loadedEpisodeBlocksMap.set(epId, hit.blocks);
      if (memoryCachedDb) {
        memoryCachedDb = {
          ...memoryCachedDb,
          episodes: memoryCachedDb.episodes.map((ep) =>
            ep.id === epId ? { ...ep, blocks: hit.blocks } : ep
          ),
        };
      }
      return { status: "ok", blocks: hit.blocks };
    }
  }

  try {
    const res = await fetch(
      `/api/stories?format=episode&id=${encodeURIComponent(epId)}`,
      { credentials: "same-origin" }
    );
    if (res.status === 429) {
      return {
        status: "rate_limited",
        message:
          "アクセス頻度が高すぎます（1分間に50回制限）。少し待ってから再度お試しください。",
      };
    }
    if (!res.ok) {
      return {
        status: "error",
        message: "エピソード本文の読み込みに失敗しました。",
      };
    }

    const data = (await res.json()) as {
      episode?: { id: string; updatedAt?: string; blocks?: StoryBlock[] };
    };
    const blocks = data?.episode?.blocks || [];
    const epUpdatedAt = data?.episode?.updatedAt || memEp?.updatedAt;
    loadedEpisodeBlocksMap.set(epId, blocks);
    void idbSaveEpToLru(epId, blocks, epUpdatedAt);

    if (memoryCachedDb) {
      memoryCachedDb = {
        ...memoryCachedDb,
        episodes: memoryCachedDb.episodes.map((ep) =>
          ep.id === epId ? { ...ep, blocks } : ep
        ),
      };
    }

    return { status: "ok", blocks };
  } catch {
    return {
      status: "error",
      message: "エピソード本文の通信中にエラーが発生しました。",
    };
  }
}

/**
 * サーバー側で全2,568話から検索し、上位ヒットのみを受け取る
 */
export async function searchStoriesServer(
  query: string,
  mode: "all" | "dialogue" = "all"
): Promise<{
  status: "ok" | "rate_limited" | "error";
  hits: SearchHit[];
  message?: string;
}> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { status: "ok", hits: [] };
  }

  try {
    const res = await fetch(
      `/api/stories?format=search&q=${encodeURIComponent(trimmed)}&mode=${mode}`,
      { credentials: "same-origin" }
    );
    if (res.status === 429) {
      return {
        status: "rate_limited",
        hits: [],
        message:
          "アクセス頻度が高すぎます（1分間に50回制限）。少し待ってから再度お試しください。",
      };
    }
    if (!res.ok) {
      return {
        status: "error",
        hits: [],
        message: "検索の実行に失敗しました。",
      };
    }
    const data = (await res.json()) as { hits?: SearchHit[] };
    return { status: "ok", hits: data?.hits || [] };
  } catch {
    return {
      status: "error",
      hits: [],
      message: "検索中に通信エラーが発生しました。",
    };
  }
}

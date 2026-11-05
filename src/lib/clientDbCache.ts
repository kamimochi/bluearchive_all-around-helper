import { StoryDatabase } from "@/types/story";
import { fetchAndParseGzipJson } from "@/lib/gzipClient";

let cachedDb: StoryDatabase | null = null;
let cachedPasscode: string = "";

const IDB_NAME = "pw_local_cache_v2";
const IDB_STORE = "datasets";
const IDB_KEY = "core_pack_v2568";

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetDb(): Promise<StoryDatabase | null> {
  const idb = await openIdb();
  if (!idb) return null;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(IDB_STORE, "readonly");
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => resolve((req.result as StoryDatabase) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSetDb(data: StoryDatabase | null): Promise<void> {
  const idb = await openIdb();
  if (!idb) return;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      if (data === null) {
        store.delete(IDB_KEY);
      } else {
        store.put(data, IDB_KEY);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function getCachedDb(): { db: StoryDatabase | null; passcode: string } {
  return { db: cachedDb, passcode: cachedPasscode };
}

export function setCachedDb(db: StoryDatabase | null, passcode?: string): void {
  cachedDb = db;
  if (typeof passcode === "string") {
    cachedPasscode = passcode;
  }
  void idbSetDb(db);
}

/**
 * パスコードのみを高速検証する（大容量DBをダウンロードしない・通信量ほぼゼロ）
 */
export async function verifyPasscodeOnly(
  codeToTry: string
): Promise<"ok" | "unauthorized" | "error"> {
  const trimmed = codeToTry.trim();
  if (!trimmed) return "unauthorized";
  if (cachedPasscode && cachedPasscode === trimmed) return "ok";
  try {
    const res = await fetch("/api/stories?format=auth", {
      headers: { "x-passcode": trimmed },
    });
    if (res.status === 401) return "unauthorized";
    if (!res.ok) return "error";
    cachedPasscode = trimmed;
    if (typeof window !== "undefined") {
      localStorage.setItem("ba_story_passcode", trimmed);
    }
    return "ok";
  } catch {
    return "error";
  }
}

/**
 * ストーリーDBをロードする（メモリキャッシュ ➔ IndexedDBキャッシュ ➔ ネットワークの順で取得）
 * 2回目以降はネットワーク通信0バイトで即座に完了する。
 */
export async function loadStoryDatabaseWithCache(
  codeToTry: string,
  forceRefresh = false
): Promise<{
  status: "ok" | "unauthorized" | "error";
  db: StoryDatabase | null;
}> {
  const trimmed = codeToTry.trim();
  if (!trimmed) return { status: "unauthorized", db: null };

  // 1. メモリキャッシュにある場合
  if (!forceRefresh && cachedDb && cachedPasscode === trimmed) {
    return { status: "ok", db: cachedDb };
  }

  // 2. まず軽量認証を実行し、OKならIndexedDBキャッシュを確認
  if (!forceRefresh) {
    const authStatus = await verifyPasscodeOnly(trimmed);
    if (authStatus === "unauthorized") {
      return { status: "unauthorized", db: null };
    }
    if (authStatus === "ok") {
      const fromIdb = await idbGetDb();
      if (fromIdb && Array.isArray(fromIdb.episodes) && fromIdb.episodes.length > 0) {
        cachedDb = fromIdb;
        cachedPasscode = trimmed;
        return { status: "ok", db: fromIdb };
      }
    }
  }

  // 3. 初回または強制更新時のみサーバー/クラウドからダウンロード
  try {
    const res = await fetch("/api/stories?format=pointer", {
      headers: { "x-passcode": trimmed },
    });
    if (res.status === 401) {
      return { status: "unauthorized", db: null };
    }
    if (!res.ok) {
      return { status: "error", db: null };
    }
    const rawJson = await res.json();
    const pointerUrl = rawJson?._p
      ? atob(rawJson._p)
      : rawJson?.signedUrl || "";
    const data: StoryDatabase =
      rawJson?.pointer && pointerUrl
        ? await fetchAndParseGzipJson<StoryDatabase>(pointerUrl)
        : (rawJson as StoryDatabase);

    cachedDb = data;
    cachedPasscode = trimmed;
    if (typeof window !== "undefined") {
      localStorage.setItem("ba_story_passcode", trimmed);
    }
    void idbSetDb(data);
    return { status: "ok", db: data };
  } catch {
    return { status: "error", db: null };
  }
}

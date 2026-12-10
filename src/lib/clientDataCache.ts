const jsonPromiseCache = new Map<string, Promise<unknown>>();
const DATA_VERSION = (process.env.NEXT_PUBLIC_DATA_VERSION || "").trim();

export function withDataVersion(url: string): string {
  if (!DATA_VERSION || !url.startsWith("/data/")) return url;
  if (/[?&]v=/.test(url)) return url;
  return url.includes("?")
    ? `${url}&v=${encodeURIComponent(DATA_VERSION)}`
    : `${url}?v=${encodeURIComponent(DATA_VERSION)}`;
}

/**
 * Shared in-memory cache for static public JSON endpoints (`/data/*.json`).
 * Deduplicates simultaneous fetches and reuses resolved payloads across route/tab navigation.
 * Failed responses are evicted from cache so callers can recover cleanly on retry.
 */
export function fetchCachedJson<T>(url: string): Promise<T | null> {
  const versionedUrl = withDataVersion(url);
  const existing = jsonPromiseCache.get(versionedUrl);
  if (existing) {
    return existing as Promise<T | null>;
  }
  const promise = fetch(versionedUrl)
    .then(async (res) => {
      if (!res.ok) {
        jsonPromiseCache.delete(versionedUrl);
        return null;
      }
      return (await res.json()) as T;
    })
    .catch(() => {
      jsonPromiseCache.delete(versionedUrl);
      return null;
    });
  jsonPromiseCache.set(versionedUrl, promise);
  return promise;
}

/**
 * Strict variant that throws an Error (including HTTP status) when fetching fails,
 * evicting the failed entry from cache so subsequent attempts can retry.
 */
export function fetchCachedJsonStrict<T>(url: string): Promise<T> {
  const versionedUrl = withDataVersion(url);
  const existing = jsonPromiseCache.get(versionedUrl);
  if (existing) {
    return (existing as Promise<T>).then((val) => {
      if (val === null) {
        jsonPromiseCache.delete(versionedUrl);
        return fetchCachedJsonStrict<T>(url);
      }
      return val;
    });
  }
  const promise = fetch(versionedUrl)
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`${url} HTTP ${res.status}`);
      }
      return (await res.json()) as T;
    })
    .catch((err) => {
      jsonPromiseCache.delete(versionedUrl);
      throw err;
    });
  jsonPromiseCache.set(versionedUrl, promise);
  return promise;
}

const jsonPromiseCache = new Map<string, Promise<unknown>>();

/**
 * Shared in-memory cache for static public JSON endpoints (`/data/*.json`).
 * Deduplicates simultaneous fetches and reuses resolved payloads across route/tab navigation.
 * Failed responses are evicted from cache so callers can recover cleanly on retry.
 */
export function fetchCachedJson<T>(url: string): Promise<T | null> {
  const existing = jsonPromiseCache.get(url);
  if (existing) {
    return existing as Promise<T | null>;
  }
  const promise = fetch(url)
    .then(async (res) => {
      if (!res.ok) {
        jsonPromiseCache.delete(url);
        return null;
      }
      return (await res.json()) as T;
    })
    .catch(() => {
      jsonPromiseCache.delete(url);
      return null;
    });
  jsonPromiseCache.set(url, promise);
  return promise;
}

/**
 * Strict variant that throws an Error (including HTTP status) when fetching fails,
 * evicting the failed entry from cache so subsequent attempts can retry.
 */
export function fetchCachedJsonStrict<T>(url: string): Promise<T> {
  const existing = jsonPromiseCache.get(url);
  if (existing) {
    return (existing as Promise<T>).then((val) => {
      if (val === null) {
        jsonPromiseCache.delete(url);
        return fetchCachedJsonStrict<T>(url);
      }
      return val;
    });
  }
  const promise = fetch(url)
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`${url} HTTP ${res.status}`);
      }
      return (await res.json()) as T;
    })
    .catch((err) => {
      jsonPromiseCache.delete(url);
      throw err;
    });
  jsonPromiseCache.set(url, promise);
  return promise;
}

export interface StudentIntroCardEntry {
  k: string;
  x?: string;
}

export interface StudentMediaItem {
  k: string;
  l: string;
  c?: string;
  x?: string;
}

export interface StudentMediaCatalog {
  generatedAt: string;
  byId: Record<
    string,
    {
      cards?: StudentIntroCardEntry[];
      banners?: string[];
      cardsEn?: StudentIntroCardEntry[];
      bannersEn?: string[];
    }
  >;
  yonkoma: StudentMediaItem[];
  yonkomaEn?: StudentMediaItem[];
  aoharu: StudentMediaItem[];
  fankit: StudentMediaItem[];
  byBase: Record<
    string,
    {
      y?: number[];
      ye?: number[];
      a?: number[];
      f?: number[];
    }
  >;
}

export const STUDENT_MEDIA_CATALOG_URL = "/data/studentMediaCatalog.json?v=5";

let cachedMediaCatalog: StudentMediaCatalog | null = null;
let inflightMediaPromise: Promise<StudentMediaCatalog | null> | null = null;

export function getCachedStudentMediaCatalog(): StudentMediaCatalog | null {
  return cachedMediaCatalog;
}

export async function loadStudentMediaCatalog(): Promise<StudentMediaCatalog | null> {
  if (cachedMediaCatalog) return cachedMediaCatalog;
  if (inflightMediaPromise) return inflightMediaPromise;

  inflightMediaPromise = fetch(STUDENT_MEDIA_CATALOG_URL, {
    cache: "no-cache",
  })
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      let json = (await res.json()) as StudentMediaCatalog;
      // Guard against stale pre-Global CDN/browser cache lacking yonkomaEn
      if (!Array.isArray(json?.yonkomaEn)) {
        const retryRes = await fetch(
          `${STUDENT_MEDIA_CATALOG_URL}&r=${Date.now()}`,
          { cache: "reload" }
        );
        if (retryRes.ok) {
          json = (await retryRes.json()) as StudentMediaCatalog;
        }
      }
      cachedMediaCatalog = json;
      return json;
    })
    .catch((err) => {
      console.error("Failed to load studentMediaCatalog:", err);
      return null;
    })
    .finally(() => {
      inflightMediaPromise = null;
    });

  return inflightMediaPromise;
}

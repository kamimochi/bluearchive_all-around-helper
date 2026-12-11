export const R2_PUBLIC_BASE_URL = (
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
  "https://pub-44491666e4a44d81a755ae3f0e64b83f.r2.dev"
).replace(/\/+$/, "");

const ORIGIN_PREFIXES: { origin: string; r2Prefix: string }[] = [
  { origin: "https://schaledb.com/", r2Prefix: "schaledb/" },
  { origin: "https://r2.schaledb.com/", r2Prefix: "r2schaledb/" },
  {
    origin: "https://static.wikitide.net/bluearchivewiki/",
    r2Prefix: "wiki/",
  },
  {
    origin: "https://raw.githubusercontent.com/lonqie/SchaleDB/main/",
    r2Prefix: "gh-schaledb/",
  },
  {
    origin: "https://raw.githubusercontent.com/asdfdsa12/BA-Spine-Viewer/main/",
    r2Prefix: "spine-viewer/",
  },
  {
    origin:
      "https://raw.githubusercontent.com/asdfdsa12/BA-Spine-Viewer-Asset/main/",
    r2Prefix: "spine-assets/",
  },
];

export function isR2AssetUrl(url: string): boolean {
  return Boolean(url && url.startsWith(R2_PUBLIC_BASE_URL + "/"));
}

const ALLOWED_THUMB_WIDTHS = new Set([160, 220, 360]);

export function normalizeThumbWidthBucket(widthPx = 180): 160 | 220 | 360 {
  if (widthPx <= 180) return 160;
  if (widthPx <= 260) return 220;
  return 360;
}

export function toR2Key(url: string): string | null {
  if (!url) return null;
  if (url.startsWith(R2_PUBLIC_BASE_URL + "/")) {
    return url.slice(R2_PUBLIC_BASE_URL.length + 1);
  }
  if (url.startsWith("/api/r2-mirror?")) {
    try {
      const q = new URL(url, "http://localhost").searchParams.get("key");
      return q ? q.replace(/^\/+/, "") : null;
    } catch {
      return null;
    }
  }
  for (const { origin, r2Prefix } of ORIGIN_PREFIXES) {
    if (url.startsWith(origin)) {
      return r2Prefix + url.slice(origin.length);
    }
  }
  return null;
}

export function toR2AssetUrl(url: string): string {
  if (!url) return url;
  if (
    url.startsWith("/") ||
    url.startsWith("data:") ||
    url.startsWith("blob:")
  ) {
    return url;
  }
  if (url.startsWith(R2_PUBLIC_BASE_URL + "/")) {
    return url;
  }
  const key = toR2Key(url);
  if (!key) return url;
  return `${R2_PUBLIC_BASE_URL}/${key}`;
}

export function toR2ThumbUrl(url: string, widthPx = 180): string {
  if (!url) return url;
  if (
    url.startsWith("/") ||
    url.startsWith("data:") ||
    url.startsWith("blob:")
  ) {
    return url;
  }
  const key = toR2Key(url);
  if (!key) return url;

  if (key.startsWith("thumbs/") || key.startsWith("muse-media/")) {
    return `${R2_PUBLIC_BASE_URL}/${key}`;
  }
  // Small SchaleDB .webp icons/collection cards are already ~5-20KB
  if (
    key.startsWith("schaledb/images/student/icon/") ||
    key.startsWith("schaledb/images/student/collection/")
  ) {
    return `${R2_PUBLIC_BASE_URL}/${key}`;
  }
  const w = normalizeThumbWidthBucket(widthPx);
  return `${R2_PUBLIC_BASE_URL}/thumbs/w${w}/${key}.webp`;
}

export function toR2MirrorApiUrl(urlOrKey: string): string {
  const key = toR2Key(urlOrKey) || urlOrKey.replace(/^\/+/, "");
  return `/api/r2-mirror?key=${encodeURIComponent(key)}`;
}

export interface ResolvedR2Origin {
  primaryUrl: string;
  fallbackUrl?: string;
  isThumb?: boolean;
  thumbWidth?: number;
}

function encodeUriPathSegments(rest: string): string {
  return rest
    .split("/")
    .map((seg) => {
      try {
        return encodeURIComponent(decodeURIComponent(seg));
      } catch {
        return encodeURIComponent(seg);
      }
    })
    .join("/");
}

export function resolveOriginUrlFromR2Key(
  r2Key: string
): ResolvedR2Origin | null {
  if (!r2Key || r2Key.startsWith("/") || r2Key.includes("..")) {
    return null;
  }

  const thumbMatch = r2Key.match(/^thumbs\/w(\d+)\/(.+)\.webp$/);
  if (thumbMatch) {
    const thumbWidth = Number(thumbMatch[1]);
    if (!ALLOWED_THUMB_WIDTHS.has(thumbWidth)) return null;
    const innerKey = thumbMatch[2];
    if (innerKey.startsWith("thumbs/")) return null;
    const innerOrigin = resolveOriginUrlFromR2Key(innerKey);
    if (!innerOrigin) return null;
    return {
      primaryUrl: `https://wsrv.nl/?url=${encodeURIComponent(
        innerOrigin.primaryUrl
      )}&w=${thumbWidth}&output=webp&q=70`,
      fallbackUrl: innerOrigin.primaryUrl,
      isThumb: true,
      thumbWidth,
    };
  }

  if (r2Key.startsWith("r2schaledb/voice/")) {
    const rest = encodeUriPathSegments(r2Key.slice("r2schaledb/voice/".length));
    return {
      primaryUrl: `https://r2.schaledb.com/voice/${rest}`,
      fallbackUrl: `https://schaledb.com/audio/voice/${rest}`,
    };
  }

  for (const { origin, r2Prefix } of ORIGIN_PREFIXES) {
    if (r2Key.startsWith(r2Prefix)) {
      const rest = encodeUriPathSegments(r2Key.slice(r2Prefix.length));
      return { primaryUrl: origin + rest };
    }
  }

  return null;
}

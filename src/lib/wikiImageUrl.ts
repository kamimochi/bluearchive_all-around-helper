import {
  R2_PUBLIC_BASE_URL,
  toR2AssetUrl,
  toR2ThumbUrl,
} from "@/lib/r2Assets";

/**
 * Pure TypeScript UTF-8 MD5 implementation (browser & Node compatible).
 * Used to compute deterministic Wikimedia Commons / WikiTide image shard paths.
 */
export function md5(input: string): string {
  const utf8 = new TextEncoder().encode(input);
  const len = utf8.length;
  const words = new Uint32Array((((len + 8) >>> 6) + 1) << 4);
  for (let i = 0; i < len; i++) {
    words[i >>> 2] |= utf8[i] << ((i & 3) << 3);
  }
  words[len >>> 2] |= 0x80 << ((len & 3) << 3);
  words[words.length - 2] = (len * 8) >>> 0;
  words[words.length - 1] = Math.floor((len * 8) / 0x100000000) >>> 0;

  const K = [
    0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
    0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
    0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
    0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed, 0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
    0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
    0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
    0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
    0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391,
  ];
  const S = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let offset = 0; offset < words.length; offset += 16) {
    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;

    for (let i = 0; i < 64; i++) {
      let F = 0;
      let g = 0;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      const temp = D;
      D = C;
      C = B;
      const sum = (A + F + K[i] + words[offset + g]) >>> 0;
      const rot = ((sum << S[i]) | (sum >>> (32 - S[i]))) >>> 0;
      B = (B + rot) >>> 0;
      A = temp;
    }

    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const toHex = (n: number) =>
    [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

  return toHex(a0) + toHex(b0) + toHex(c0) + toHex(d0);
}

export function getWikiFileUrl(fileName: string): string {
  const cleanName = fileName.trim().replace(/\s+/g, "_");
  const hash = md5(cleanName);
  return toR2AssetUrl(
    `https://static.wikitide.net/bluearchivewiki/${hash[0]}/${hash.slice(0, 2)}/${encodeURIComponent(cleanName)}`
  );
}

/**
 * Lightweight MediaWiki thumbnail generator for Gallery grids (drastically reduces payload size).
 */
export function getWikiThumbUrl(fileName: string, widthPx = 240): string {
  const cleanName = fileName.trim().replace(/\s+/g, "_");
  const hash = md5(cleanName);
  const enc = encodeURIComponent(cleanName);
  return toR2AssetUrl(
    `https://static.wikitide.net/bluearchivewiki/thumb/${hash[0]}/${hash.slice(0, 2)}/${enc}/${widthPx}px-${enc}`
  );
}

const LOCAL_GALLERY_IMG_RE = /^\/images\/gallery\/([^/]+)\.(?:jpg|jpeg|png)$/i;

export function toWikiThumbFromUrl(url: string, widthPx = 320): string {
  if (widthPx <= 400) {
    const localMatch = url.match(LOCAL_GALLERY_IMG_RE);
    if (localMatch) {
      return `/images/gallery/thumbs/${localMatch[1]}.webp`;
    }
  }
  const wikiRawPrefix = "https://static.wikitide.net/bluearchivewiki/";
  const r2WikiPrefix = `${R2_PUBLIC_BASE_URL}/wiki/`;
  let rest = "";
  if (
    url.startsWith(wikiRawPrefix) &&
    !url.startsWith(wikiRawPrefix + "thumb/")
  ) {
    rest = url.slice(wikiRawPrefix.length);
  } else if (
    url.startsWith(r2WikiPrefix) &&
    !url.startsWith(r2WikiPrefix + "thumb/")
  ) {
    rest = url.slice(r2WikiPrefix.length);
  } else {
    return toR2AssetUrl(url);
  }

  const parts = rest.split("/");
  if (parts.length < 3) return toR2AssetUrl(url);
  const encName = parts.slice(2).join("/");
  return `${r2WikiPrefix}thumb/${rest}/${widthPx}px-${encName}`;
}

/**
 * R2-cached low-bandwidth WebP thumbnail URL for fast list scrolling.
 */
export function getFastThumbUrl(
  imageUrl: string,
  widthPx = 180,
  _quality = 58
): string {
  if (!imageUrl) return imageUrl;
  void _quality;
  if (widthPx <= 400) {
    const localMatch = imageUrl.match(LOCAL_GALLERY_IMG_RE);
    if (localMatch) {
      return `/images/gallery/thumbs/${localMatch[1]}.webp`;
    }
  }
  if (imageUrl.startsWith("/")) return imageUrl;
  return toR2ThumbUrl(imageUrl, widthPx);
}

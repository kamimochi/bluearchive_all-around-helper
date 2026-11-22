import type { BondGiftCatalog } from "@/lib/bondCalc";

export interface DetectedGridBounds {
  left: number; // normalized 0..1
  top: number; // normalized 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
  cols: number;
  rows: number;
}

export interface GiftMatchCandidate {
  itemId: number;
  score: number;
}

export interface RecognizedGiftTile {
  tileKey: string;
  row: number;
  col: number;
  cropDataUrl: string;
  matchedItemId: number;
  confidence: number;
  topCandidates: GiftMatchCandidate[];
  quantity: number;
  quantityUncertain: boolean;
  excluded: boolean;
}

export interface MergedRecognizedGift {
  itemId: number;
  quantity: number;
  confidence: number;
  quantityUncertain: boolean;
  occurrences: number;
  consensus: boolean;
  sourceNames: string[];
  sampleCropDataUrl: string;
}

const FP_W = 16;
const FP_H = 13;
const SR_BG: readonly [number, number, number] = [246, 224, 152];
const SSR_BG: readonly [number, number, number] = [224, 184, 245];

// Skip 1px outer card border and bottom-right quantity badge region
const VALID_PTS: readonly [number, number][] = (() => {
  const pts: [number, number][] = [];
  for (let py = 1; py < FP_H - 1; py++) {
    for (let px = 1; px < FP_W - 1; px++) {
      if (py >= 9 && px >= 8) continue;
      pts.push([py, px]);
    }
  }
  return pts;
})();

interface PreparedRefEntry {
  itemId: number;
  rarity: "SR" | "SSR";
  globalNorm: Float32Array;
  channelNorm: Float32Array;
  rawRgb: Float32Array;
}

const decodedFpCache = new Map<string, Uint8Array>();

function decodeFingerprintBase64(fp: string): Uint8Array {
  const cached = decodedFpCache.get(fp);
  if (cached) return cached;
  const bin = atob(fp);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  decodedFpCache.set(fp, bytes);
  return bytes;
}

function normalizeRgbVectors(rgb: Float32Array): {
  globalNorm: Float32Array;
  channelNorm: Float32Array;
} {
  const nPixels = rgb.length / 3;
  let allSum = 0;
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  for (let i = 0; i < rgb.length; i += 3) {
    const r = rgb[i];
    const g = rgb[i + 1];
    const b = rgb[i + 2];
    allSum += r + g + b;
    rSum += r;
    gSum += g;
    bSum += b;
  }
  const allMean = allSum / rgb.length;
  const mr = rSum / nPixels;
  const mg = gSum / nPixels;
  const mb = bSum / nPixels;

  const globalNorm = new Float32Array(rgb.length);
  const channelNorm = new Float32Array(rgb.length);
  let gSq = 0;
  let cSq = 0;

  for (let i = 0; i < rgb.length; i += 3) {
    const gv0 = rgb[i] - allMean;
    const gv1 = rgb[i + 1] - allMean;
    const gv2 = rgb[i + 2] - allMean;
    globalNorm[i] = gv0;
    globalNorm[i + 1] = gv1;
    globalNorm[i + 2] = gv2;
    gSq += gv0 * gv0 + gv1 * gv1 + gv2 * gv2;

    const cv0 = rgb[i] - mr;
    const cv1 = rgb[i + 1] - mg;
    const cv2 = rgb[i + 2] - mb;
    channelNorm[i] = cv0;
    channelNorm[i + 1] = cv1;
    channelNorm[i + 2] = cv2;
    cSq += cv0 * cv0 + cv1 * cv1 + cv2 * cv2;
  }

  const gInv = 1 / (Math.sqrt(gSq) || 1);
  const cInv = 1 / (Math.sqrt(cSq) || 1);
  for (let i = 0; i < rgb.length; i++) {
    globalNorm[i] *= gInv;
    channelNorm[i] *= cInv;
  }
  return { globalNorm, channelNorm };
}

function buildPreparedRefs(catalog: BondGiftCatalog): PreparedRefEntry[] {
  const fpW = catalog.fpW || FP_W;
  const fpH = catalog.fpH || FP_H;
  if (fpW !== FP_W || fpH !== FP_H) {
    return [];
  }

  const rawItems: Array<{ id: number; rarity: "SR" | "SSR"; fp?: string }> = [
    ...catalog.gifts,
    ...catalog.boxes,
  ];
  const entries: PreparedRefEntry[] = [];

  for (const item of rawItems) {
    if (!item.fp) continue;
    const rgba = decodeFingerprintBase64(item.fp);
    if (rgba.length < FP_W * FP_H * 4) continue;

    const [br, bg, bb] = item.rarity === "SR" ? SR_BG : SSR_BG;
    const rawRgb = new Float32Array(VALID_PTS.length * 3);

    for (let k = 0; k < VALID_PTS.length; k++) {
      const [py, px] = VALID_PTS[k];
      const idx = (py * FP_W + px) * 4;
      const rr = rgba[idx];
      const rg = rgba[idx + 1];
      const rb = rgba[idx + 2];
      const ra = rgba[idx + 3] / 255;

      let cr = br;
      let cg = bg;
      let cb = bb;
      if (py >= 10) {
        const t = (py - 9) / 3.5;
        cr = br * (1 - t) + 252 * t;
        cg = bg * (1 - t) + 252 * t;
        cb = bb * (1 - t) + 252 * t;
      }

      rawRgb[k * 3] = rr * ra + cr * (1 - ra);
      rawRgb[k * 3 + 1] = rg * ra + cg * (1 - ra);
      rawRgb[k * 3 + 2] = rb * ra + cb * (1 - ra);
    }

    const { globalNorm, channelNorm } = normalizeRgbVectors(rawRgb);
    entries.push({
      itemId: item.id,
      rarity: item.rarity,
      globalNorm,
      channelNorm,
      rawRgb,
    });
  }

  return entries;
}

function classifyCardPixel(r: number, g: number, b: number): 0 | 1 | 2 {
  // 1 = SR gold card background, 2 = SSR pink/lavender card background
  if (r > 180 && g > 145 && r - b > 26) return 1;
  if (r > 165 && b > 175 && (r + b) * 0.5 - g > 16) return 2;
  return 0;
}

function findBestDenseSpan(
  arr: Float32Array,
  win: number,
  thresh: number
): [number, number] {
  const n = arr.length;
  let bestMass = 0;
  let bestStart = -1;
  let bestEnd = -1;
  let curStart = -1;
  let curMass = 0;

  for (let i = 0; i < n; i++) {
    const s = Math.max(0, i - win);
    const e = Math.min(n - 1, i + win);
    let sum = 0;
    for (let j = s; j <= e; j++) sum += arr[j];
    const avg = sum / (e - s + 1);

    if (avg >= thresh) {
      if (curStart < 0) {
        curStart = i;
        curMass = 0;
      }
      curMass += arr[i];
    } else if (curStart >= 0) {
      if (curMass > bestMass) {
        bestMass = curMass;
        bestStart = curStart;
        bestEnd = i - 1;
      }
      curStart = -1;
    }
  }
  if (curStart >= 0 && curMass > bestMass) {
    bestStart = curStart;
    bestEnd = n - 1;
  }
  return [bestStart, bestEnd];
}

function findSegments(
  arr: Float32Array,
  startIdx: number,
  endIdx: number,
  minFraction: number,
  minLen: number
): Array<[number, number]> {
  let maxVal = 0;
  for (let i = startIdx; i <= endIdx; i++) {
    if (arr[i] > maxVal) maxVal = arr[i];
  }
  if (maxVal <= 0) return [];
  const thresh = maxVal * minFraction;
  const segs: Array<[number, number]> = [];
  let cs = -1;

  for (let i = startIdx; i <= endIdx; i++) {
    if (arr[i] >= thresh) {
      if (cs < 0) cs = i;
    } else if (cs >= 0) {
      if (i - cs >= minLen) segs.push([cs, i - 1]);
      cs = -1;
    }
  }
  if (cs >= 0 && endIdx + 1 - cs >= minLen) {
    segs.push([cs, endIdx]);
  }
  return segs;
}

/**
 * Automatically isolates the SR/SSR gift card grid box and estimates cols/rows,
 * ignoring cyan/white left-hand preview panels and accounting for bottom xN footer strips.
 */
export function autoDetectGiftGrid(imgCanvas: HTMLCanvasElement): DetectedGridBounds {
  const srcW = imgCanvas.width;
  const srcH = imgCanvas.height;
  const fallback: DetectedGridBounds =
    srcW >= srcH * 1.35
      ? { left: 0.534, top: 0.221, width: 0.368, height: 0.585, cols: 5, rows: 4 }
      : { left: 0.04, top: 0.16, width: 0.92, height: 0.72, cols: 5, rows: 4 };

  if (srcW < 40 || srcH < 40) return fallback;

  const scale = Math.min(1, 640 / srcW);
  const w = Math.max(32, Math.round(srcW * scale));
  const h = Math.max(32, Math.round(srcH * scale));

  const work = document.createElement("canvas");
  work.width = w;
  work.height = h;
  const ctx = work.getContext("2d", { willReadFrequently: true });
  if (!ctx) return fallback;
  ctx.drawImage(imgCanvas, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h).data;
  const mask = new Uint8Array(w * h);
  const colCnt = new Float32Array(w);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const cls = classifyCardPixel(imgData[idx], imgData[idx + 1], imgData[idx + 2]);
      if (cls > 0) {
        mask[y * w + x] = cls;
        colCnt[x] += 1;
      }
    }
  }

  let [x0, x1] = findBestDenseSpan(colCnt, 14, h * 0.06);
  if (x0 < 0 || x1 - x0 < w * 0.16) return fallback;

  const rowIn = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    let cnt = 0;
    for (let x = x0; x <= x1; x++) {
      if (mask[y * w + x] > 0) cnt++;
    }
    rowIn[y] = cnt;
  }

  let [y0, y1] = findBestDenseSpan(rowIn, 12, (x1 - x0 + 1) * 0.08);
  if (y0 < 0 || y1 - y0 < h * 0.12) return fallback;

  const colIn = new Float32Array(w);
  for (let x = x0; x <= x1; x++) {
    let cnt = 0;
    for (let y = y0; y <= y1; y++) {
      if (mask[y * w + x] > 0) cnt++;
    }
    colIn[x] = cnt;
  }

  while (x0 < x1 && colIn[x0] < (y1 - y0 + 1) * 0.03) x0++;
  while (x1 > x0 && colIn[x1] < (y1 - y0 + 1) * 0.03) x1--;
  while (y0 < y1 && rowIn[y0] < (x1 - x0 + 1) * 0.04) y0++;
  while (y1 > y0 && rowIn[y1] < (x1 - x0 + 1) * 0.04) y1--;

  const gw = x1 - x0 + 1;
  const gh = y1 - y0 + 1;

  const rowSegs = findSegments(rowIn, y0, y1, 0.12, Math.max(8, Math.floor(gh * 0.07)));
  const rows = Math.min(8, Math.max(1, rowSegs.length || 1));

  const rowPitch =
    rowSegs.length > 1
      ? (rowSegs[rowSegs.length - 1][0] - rowSegs[0][0]) / (rowSegs.length - 1)
      : gh;
  const firstRowY = rowSegs[0]?.[0] ?? y0;
  const lastRowY = rowSegs[rowSegs.length - 1]?.[0] ?? y0;

  // Include bottom white xN footer strip by extending ~96% of rowPitch past lastRowY
  const fullY0 = Math.max(0, firstRowY - rowPitch * 0.04);
  const fullY1 = Math.min(h - 1, lastRowY + rowPitch * 0.96);

  // Sum top 25% of every detected row so column detection isn't broken by slanted cards
  const topX = new Float32Array(w);
  for (const [ry0, ry1] of rowSegs) {
    const bandH = Math.max(2, Math.floor((ry1 - ry0 + 1) * 0.25));
    for (let y = ry0; y < Math.min(h, ry0 + bandH); y++) {
      for (let x = x0; x <= x1; x++) {
        if (mask[y * w + x] > 0) topX[x] += 1;
      }
    }
  }
  const colSegs = findSegments(topX, x0, x1, 0.22, Math.max(10, Math.floor(gw * 0.06)));
  const cols = Math.min(10, Math.max(1, colSegs.length || Math.round(gw / (rowPitch * 1.07)) || 5));

  const colPad = (gw / cols) * 0.03;
  const fullX0 = Math.max(0, x0 - colPad);
  const fullX1 = Math.min(w - 1, x1 + colPad);

  return {
    left: Number((fullX0 / w).toFixed(3)),
    top: Number((fullY0 / h).toFixed(3)),
    width: Number(Math.max(0.12, (fullX1 - fullX0) / w).toFixed(3)),
    height: Number(Math.max(0.12, (fullY1 - fullY0) / h).toFixed(3)),
    cols,
    rows,
  };
}

function detectTileBorderRarity(
  srcCanvas: HTMLCanvasElement,
  tx: number,
  ty: number,
  tw: number,
  th: number
): "SR" | "SSR" | null {
  const sm = document.createElement("canvas");
  sm.width = 16;
  sm.height = 16;
  const ctx = sm.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "medium";
  ctx.drawImage(
    srcCanvas,
    Math.max(0, tx),
    Math.max(0, ty),
    Math.max(4, Math.min(srcCanvas.width - tx, tw)),
    Math.max(4, Math.min(srcCanvas.height - ty, th)),
    0,
    0,
    16,
    16
  );

  const data = ctx.getImageData(0, 0, 16, 16).data;
  let srBorder = 0;
  let ssrBorder = 0;

  for (let py = 0; py < 16; py++) {
    for (let px = 0; px < 16; px++) {
      const isBorder = py <= 3 || ((px <= 2 || px >= 13) && py <= 10);
      if (!isBorder) continue;
      const idx = (py * 16 + px) * 4;
      const cls = classifyCardPixel(data[idx], data[idx + 1], data[idx + 2]);
      if (cls === 1) srBorder++;
      else if (cls === 2) ssrBorder++;
    }
  }

  if (srBorder + ssrBorder < 6) return null;
  return srBorder >= ssrBorder ? "SR" : "SSR";
}

function sampleTileTo18x15(
  srcCanvas: HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number
): Uint8ClampedArray | null {
  const mid = document.createElement("canvas");
  mid.width = 48;
  mid.height = 40;
  const mCtx = mid.getContext("2d", { willReadFrequently: true });
  if (!mCtx) return null;
  mCtx.imageSmoothingEnabled = true;
  mCtx.imageSmoothingQuality = "high";
  mCtx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, 48, 40);

  const out = document.createElement("canvas");
  out.width = 18;
  out.height = 15;
  const oCtx = out.getContext("2d", { willReadFrequently: true });
  if (!oCtx) return null;
  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = "high";
  oCtx.drawImage(mid, 0, 0, 48, 40, 0, 0, 18, 15);
  return oCtx.getImageData(0, 0, 18, 15).data;
}

function scoreSampleAgainstRefs(
  samp18x15: Uint8ClampedArray,
  rarityHint: "SR" | "SSR",
  refs: PreparedRefEntry[]
): GiftMatchCandidate[] {
  const shiftData: Array<{
    globalNorm: Float32Array;
    channelNorm: Float32Array;
    rawRgb: Float32Array;
  }> = [];

  for (let dy = 0; dy <= 2; dy++) {
    for (let dx = 0; dx <= 2; dx++) {
      const rawRgb = new Float32Array(VALID_PTS.length * 3);
      for (let k = 0; k < VALID_PTS.length; k++) {
        const [py, px] = VALID_PTS[k];
        const sIdx = ((py + dy) * 18 + (px + dx)) * 4;
        rawRgb[k * 3] = samp18x15[sIdx];
        rawRgb[k * 3 + 1] = samp18x15[sIdx + 1];
        rawRgb[k * 3 + 2] = samp18x15[sIdx + 2];
      }
      const { globalNorm, channelNorm } = normalizeRgbVectors(rawRgb);
      shiftData.push({ globalNorm, channelNorm, rawRgb });
    }
  }

  const results: GiftMatchCandidate[] = [];
  for (const ref of refs) {
    let bestScore = -2;

    for (const sh of shiftData) {
      let gDot = 0;
      let cDot = 0;
      let l1Sum = 0;
      for (let i = 0; i < sh.rawRgb.length; i++) {
        gDot += sh.globalNorm[i] * ref.globalNorm[i];
        cDot += sh.channelNorm[i] * ref.channelNorm[i];
        l1Sum += Math.abs(sh.rawRgb[i] - ref.rawRgb[i]);
      }
      const meanL1 = l1Sum / sh.rawRgb.length;
      const combined = 0.38 * gDot + 0.32 * cDot + 0.30 * (1 - meanL1 / 128);
      if (combined > bestScore) bestScore = combined;
    }

    if (rarityHint !== ref.rarity) {
      bestScore -= 0.28;
    }

    results.push({ itemId: ref.itemId, score: Number(bestScore.toFixed(4)) });
  }

  results.sort((a, b) => b.score - a.score);
  return results;
}

let tesseractLoadPromise: Promise<TesseractGlobal | null> | null = null;

interface TesseractWorker {
  setParameters?: (params: Record<string, string>) => Promise<unknown>;
  recognize: (
    image: HTMLCanvasElement | string
  ) => Promise<{ data?: { text?: string } }>;
  terminate: () => Promise<unknown>;
}

interface TesseractGlobal {
  createWorker: (lang?: string) => Promise<TesseractWorker>;
}

declare global {
  interface Window {
    Tesseract?: TesseractGlobal;
  }
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-ba-ocr="${src}"]`);
    if (existing) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.dataset.baOcr = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(script);
  });
}

async function ensureTesseractLoaded(): Promise<TesseractGlobal | null> {
  if (typeof window === "undefined") return null;
  if (window.Tesseract) return window.Tesseract;
  if (!tesseractLoadPromise) {
    tesseractLoadPromise = (async () => {
      const urls = [
        "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js",
        "https://unpkg.com/tesseract.js@5/dist/tesseract.min.js",
      ];
      for (const u of urls) {
        try {
          await loadScript(u);
          if (window.Tesseract) return window.Tesseract;
        } catch {
          // try fallback CDN
        }
      }
      tesseractLoadPromise = null;
      return null;
    })();
  }
  return tesseractLoadPromise;
}

interface InkComponent {
  pixels: number[];
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  w: number;
  h: number;
}

/**
 * Extracts crisp upright black-on-white digits from Blue Archive's bottom-right `xN` badge:
 * 1. Isolates neutral dark charcoal text (light strip) or white text (dark badge)
 * 2. Flood-prunes icon strokes bleeding from top/left borders
 * 3. Filters connected components & removes the leading shorter italic `x` glyph
 * 4. Deskews italic slant (+0.20*y) and upscales 3x with clean white padding
 */
function buildCleanedQuantityCanvas(
  srcCanvas: HTMLCanvasElement,
  bx: number,
  by: number,
  bw: number,
  bh: number
): HTMLCanvasElement {
  const cw = Math.max(12, Math.round(bw));
  const ch = Math.max(10, Math.round(bh));

  const work = document.createElement("canvas");
  work.width = cw;
  work.height = ch;
  const wCtx = work.getContext("2d", { willReadFrequently: true });
  if (!wCtx) return work;
  wCtx.drawImage(srcCanvas, bx, by, bw, bh, 0, 0, cw, ch);
  const data = wCtx.getImageData(0, 0, cw, ch).data;

  // Inspect bottom/right footer border to detect light strip vs dark badge
  let borderLumaSum = 0;
  let borderCount = 0;
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      if (y < ch - 2 && x < cw - 2) continue;
      const idx = (y * cw + x) * 4;
      borderLumaSum +=
        0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      borderCount++;
    }
  }
  const lightStrip = borderCount === 0 || borderLumaSum / borderCount >= 145;

  const ink = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const idx = (y * cw + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (lightStrip) {
        if (luma < 155 && sat < 52) ink[y * cw + x] = 1;
      } else {
        if (luma > 185 && sat < 48) ink[y * cw + x] = 1;
      }
    }
  }

  // Prune any connected ink touching top edge (y=0) or left edge (x=0) -> removes bleeding gift art
  const pruneQueue: number[] = [];
  for (let x = 0; x < cw; x++) {
    if (ink[x]) pruneQueue.push(x);
  }
  for (let y = 1; y < ch; y++) {
    if (ink[y * cw]) pruneQueue.push(y * cw);
  }
  while (pruneQueue.length > 0) {
    const pos = pruneQueue.pop()!;
    if (!ink[pos]) continue;
    ink[pos] = 0;
    const cx = pos % cw;
    const cy = Math.floor(pos / cw);
    if (cx + 1 < cw && ink[pos + 1]) pruneQueue.push(pos + 1);
    if (cx - 1 >= 0 && ink[pos - 1]) pruneQueue.push(pos - 1);
    if (cy + 1 < ch && ink[pos + cw]) pruneQueue.push(pos + cw);
    if (cy - 1 >= 0 && ink[pos - cw]) pruneQueue.push(pos - cw);
  }

  // Extract 8-connected components for text isolation
  const visited = new Uint8Array(cw * ch);
  const comps: InkComponent[] = [];
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const startPos = y * cw + x;
      if (!ink[startPos] || visited[startPos]) continue;
      visited[startPos] = 1;
      const q = [startPos];
      const pixels: number[] = [];
      let x0 = x;
      let x1 = x;
      let y0 = y;
      let y1 = y;

      while (q.length > 0) {
        const pos = q.pop()!;
        pixels.push(pos);
        const px = pos % cw;
        const py = Math.floor(pos / cw);
        if (px < x0) x0 = px;
        if (px > x1) x1 = px;
        if (py < y0) y0 = py;
        if (py > y1) y1 = py;

        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = px + dx;
            const ny = py + dy;
            if (nx < 0 || nx >= cw || ny < 0 || ny >= ch) continue;
            const nPos = ny * cw + nx;
            if (ink[nPos] && !visited[nPos]) {
              visited[nPos] = 1;
              q.push(nPos);
            }
          }
        }
      }

      const compW = x1 - x0 + 1;
      const compH = y1 - y0 + 1;
      if (
        pixels.length >= 4 &&
        compH >= Math.max(4, ch * 0.22) &&
        compH <= ch * 0.85 &&
        y1 >= ch * 0.40
      ) {
        comps.push({ pixels, x0, y0, x1, y1, w: compW, h: compH });
      }
    }
  }

  // Drop leading shorter italic `x` prefix before digits so Tesseract sees clean digits only
  let textComps = comps;
  if (comps.length >= 2) {
    textComps = [...comps].sort((a, b) => a.x0 - b.x0);
    const maxH = Math.max(...textComps.map((c) => c.h));
    const minY0 = Math.min(...textComps.map((c) => c.y0));
    const first = textComps[0];
    if (first.h <= maxH * 0.82 && first.y0 >= minY0 + 1) {
      textComps = textComps.slice(1);
    }
  }

  let sx0 = 0;
  let sy0 = 0;
  let sx1 = cw - 1;
  let sy1 = ch - 1;
  const cleanMask = new Uint8Array(cw * ch);

  if (textComps.length > 0) {
    sx0 = cw - 1;
    sy0 = ch - 1;
    sx1 = 0;
    sy1 = 0;
    for (const comp of textComps) {
      if (comp.x0 < sx0) sx0 = comp.x0;
      if (comp.y0 < sy0) sy0 = comp.y0;
      if (comp.x1 > sx1) sx1 = comp.x1;
      if (comp.y1 > sy1) sy1 = comp.y1;
      for (const p of comp.pixels) cleanMask[p] = 1;
    }
  } else {
    for (let i = 0; i < ink.length; i++) cleanMask[i] = ink[i];
  }

  const cropW = Math.max(4, sx1 - sx0 + 1);
  const cropH = Math.max(4, sy1 - sy0 + 1);
  const shear = 0.2;
  const extraW = Math.ceil(cropH * shear) + 2;

  const deskewed = document.createElement("canvas");
  deskewed.width = cropW + extraW;
  deskewed.height = cropH;
  const dCtx = deskewed.getContext("2d");
  if (!dCtx) return deskewed;
  const dImg = dCtx.createImageData(deskewed.width, deskewed.height);
  dImg.data.fill(255);

  for (let y = 0; y < cropH; y++) {
    const shiftX = Math.round(y * shear);
    for (let x = 0; x < cropW; x++) {
      if (!cleanMask[(sy0 + y) * cw + (sx0 + x)]) continue;
      const dx = Math.min(deskewed.width - 1, Math.max(0, x + shiftX));
      const dIdx = (y * deskewed.width + dx) * 4;
      dImg.data[dIdx] = 0;
      dImg.data[dIdx + 1] = 0;
      dImg.data[dIdx + 2] = 0;
      dImg.data[dIdx + 3] = 255;
    }
  }
  dCtx.putImageData(dImg, 0, 0);

  // Upscale 3x with 12px white padding for sharp Tesseract recognition
  const scale = 3;
  const pad = 12;
  const out = document.createElement("canvas");
  out.width = deskewed.width * scale + pad * 2;
  out.height = deskewed.height * scale + pad * 2;
  const oCtx = out.getContext("2d");
  if (!oCtx) return out;
  oCtx.fillStyle = "#ffffff";
  oCtx.fillRect(0, 0, out.width, out.height);
  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = "high";
  oCtx.drawImage(
    deskewed,
    0,
    0,
    deskewed.width,
    deskewed.height,
    pad,
    pad,
    deskewed.width * scale,
    deskewed.height * scale
  );
  return out;
}

export async function analyzeGiftScreenshot(
  imgCanvas: HTMLCanvasElement,
  grid: DetectedGridBounds,
  catalog: BondGiftCatalog,
  onProgress?: (done: number, total: number, phase: string) => void
): Promise<RecognizedGiftTile[]> {
  const ctx = imgCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];

  const refs = buildPreparedRefs(catalog);
  if (refs.length === 0) return [];

  const imgW = imgCanvas.width;
  const imgH = imgCanvas.height;
  const gridLeft = grid.left * imgW;
  const gridTop = grid.top * imgH;
  const tileW = (grid.width * imgW) / Math.max(1, grid.cols);
  const tileH = (grid.height * imgH) / Math.max(1, grid.rows);

  interface RawCandidateTile {
    row: number;
    col: number;
    tx: number;
    ty: number;
    cropDataUrl: string;
    scores: GiftMatchCandidate[];
  }

  const rawTiles: RawCandidateTile[] = [];

  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const tx = gridLeft + c * tileW;
      const ty = gridTop + r * tileH;
      if (tx + tileW * 0.5 > imgW || ty + tileH * 0.5 > imgH) continue;

      const rarHint = detectTileBorderRarity(imgCanvas, tx, ty, tileW, tileH);
      if (!rarHint) continue;

      const iconSx = Math.max(0, tx + tileW * 0.04);
      const iconSy = Math.max(0, ty + tileH * 0.02);
      const iconSw = Math.max(8, Math.min(imgW - iconSx, tileW * 0.92));
      const iconSh = Math.max(8, Math.min(imgH - iconSy, tileH * 0.82));

      const sample = sampleTileTo18x15(imgCanvas, iconSx, iconSy, iconSw, iconSh);
      if (!sample) continue;

      const scores = scoreSampleAgainstRefs(sample, rarHint, refs);

      const preview = document.createElement("canvas");
      preview.width = 56;
      preview.height = 64;
      const pCtx = preview.getContext("2d");
      if (pCtx) {
        pCtx.drawImage(
          imgCanvas,
          Math.max(0, tx),
          Math.max(0, ty),
          Math.max(8, Math.min(imgW - tx, tileW)),
          Math.max(8, Math.min(imgH - ty, tileH)),
          0,
          0,
          56,
          64
        );
      }

      rawTiles.push({
        row: r,
        col: c,
        tx,
        ty,
        cropDataUrl: preview.toDataURL("image/png"),
        scores,
      });
    }
  }

  if (rawTiles.length === 0) return [];

  // Margin-sorted unique assignment within a single screenshot:
  // Blue Archive inventory lists each gift once, so high-margin tiles lock their ID first.
  const assignedItemIds = new Array<number>(rawTiles.length).fill(5000);
  const assignedScores = new Array<number>(rawTiles.length).fill(0);
  const usedIds = new Set<number>();
  const marginOrder = rawTiles
    .map((t, i) => ({
      i,
      margin: (t.scores[0]?.score ?? 0) - (t.scores[1]?.score ?? 0),
    }))
    .sort((a, b) => b.margin - a.margin);

  for (const { i } of marginOrder) {
    const scores = rawTiles[i].scores;
    const hit = scores.find((s) => !usedIds.has(s.itemId)) || scores[0];
    if (hit) {
      usedIds.add(hit.itemId);
      assignedItemIds[i] = hit.itemId;
      assignedScores[i] = hit.score;
    }
  }

  const tiles: RecognizedGiftTile[] = rawTiles.map((rt, idx) => {
    const bestScore = assignedScores[idx];
    // Scores typically range 0.35 (weak) .. 0.90 (exact match)
    const confidence = Math.max(
      10,
      Math.min(99, Math.round(((bestScore - 0.15) / 0.72) * 100))
    );
    return {
      tileKey: `${rt.row}-${rt.col}-${Date.now()}-${idx}`,
      row: rt.row,
      col: rt.col,
      cropDataUrl: rt.cropDataUrl,
      matchedItemId: assignedItemIds[idx],
      confidence,
      topCandidates: rt.scores.slice(0, 4),
      quantity: 1,
      quantityUncertain: true,
      excluded: false,
    };
  });

  onProgress?.(0, rawTiles.length, "OCRエンジン読込中...");
  let worker: TesseractWorker | null = null;
  try {
    const tess = await ensureTesseractLoaded();
    if (tess) {
      worker = await tess.createWorker("eng");
      if (worker.setParameters) {
        try {
          await worker.setParameters({
            tessedit_char_whitelist: "0123456789xX",
            tessedit_pageseg_mode: "7",
          });
        } catch {
          // Proceed with default params
        }
      }

      for (let i = 0; i < rawTiles.length; i++) {
        onProgress?.(
          i,
          rawTiles.length,
          `所持数 OCR 解析中 (${i + 1}/${rawTiles.length})...`
        );
        const rt = rawTiles[i];
        const bx = Math.max(0, rt.tx + tileW * 0.36);
        const by = Math.max(0, rt.ty + tileH * 0.66);
        const bw = Math.max(12, Math.min(imgW - bx, tileW * 0.61));
        const bh = Math.max(10, Math.min(imgH - by, tileH * 0.33));

        const cleanCanvas = buildCleanedQuantityCanvas(imgCanvas, bx, by, bw, bh);
        try {
          const res = await worker.recognize(cleanCanvas);
          const rawText = (res?.data?.text || "").replace(/\s+/g, "");
          const m = rawText.match(/(?:[xX]\s*)?(\d+)/);
          if (m) {
            const parsed = Math.min(9999, Math.max(1, parseInt(m[1], 10)));
            tiles[i].quantity = parsed;
            tiles[i].quantityUncertain = false;
          }
        } catch {
          // Leave quantityUncertain = true
        }
      }
      onProgress?.(rawTiles.length, rawTiles.length, "解析完了");
    }
  } catch {
    // Icon identification still succeeds even if OCR CDN fails
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // Ignore cleanup error
      }
    }
  }

  return tiles;
}

/**
 * Deduplicates recognized gifts across multiple overlapping screenshots by matchedItemId.
 * Picks consensus quantity if multiple screenshots agree, otherwise highest-confidence reading.
 */
export function mergeRecognizedScreenshots(
  screenshots: Array<{ name: string; tiles: RecognizedGiftTile[] }>
): { merged: MergedRecognizedGift[]; duplicateCount: number } {
  const byItem = new Map<
    number,
    Array<{
      tile: RecognizedGiftTile;
      sourceName: string;
    }>
  >();

  for (const sc of screenshots) {
    for (const tile of sc.tiles) {
      if (tile.excluded || tile.quantity <= 0) continue;
      const list = byItem.get(tile.matchedItemId) || [];
      list.push({ tile, sourceName: sc.name });
      byItem.set(tile.matchedItemId, list);
    }
  }

  let duplicateCount = 0;
  const merged: MergedRecognizedGift[] = [];

  for (const [itemId, occurrences] of byItem.entries()) {
    if (occurrences.length > 1) {
      duplicateCount += occurrences.length - 1;
    }

    const qtyVotes = new Map<number, { count: number; maxConf: number }>();
    let bestTile = occurrences[0].tile;

    for (const occ of occurrences) {
      const t = occ.tile;
      const prev = qtyVotes.get(t.quantity) || { count: 0, maxConf: 0 };
      qtyVotes.set(t.quantity, {
        count: prev.count + (t.quantityUncertain ? 0.5 : 1),
        maxConf: Math.max(prev.maxConf, t.confidence),
      });

      const curScore = (t.quantityUncertain ? 0 : 100) + t.confidence;
      const bestScore = (bestTile.quantityUncertain ? 0 : 100) + bestTile.confidence;
      if (curScore > bestScore) {
        bestTile = t;
      }
    }

    let chosenQty = bestTile.quantity;
    let consensus = false;
    if (occurrences.length > 1) {
      const sortedVotes = [...qtyVotes.entries()].sort(
        (a, b) => b[1].count - a[1].count || b[1].maxConf - a[1].maxConf
      );
      if (sortedVotes[0] && sortedVotes[0][1].count >= 1.5) {
        chosenQty = sortedVotes[0][0];
        consensus = true;
      }
    }

    const maxConfidence = Math.max(...occurrences.map((o) => o.tile.confidence));
    const allUncertain =
      !consensus && occurrences.every((o) => o.tile.quantityUncertain);

    merged.push({
      itemId,
      quantity: chosenQty,
      confidence: maxConfidence,
      quantityUncertain: allUncertain,
      occurrences: occurrences.length,
      consensus,
      sourceNames: Array.from(new Set(occurrences.map((o) => o.sourceName))),
      sampleCropDataUrl: bestTile.cropDataUrl,
    });
  }

  merged.sort((a, b) => a.itemId - b.itemId);
  return { merged, duplicateCount };
}

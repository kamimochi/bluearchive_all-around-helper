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
  quantityScore?: number;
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
  weights: Float32Array;
  wSum3: number;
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

function normalizeWeightedRgbVectors(
  rgb: Float32Array,
  weights: Float32Array
): {
  globalNorm: Float32Array;
  channelNorm: Float32Array;
} {
  let wSum = 0;
  for (let k = 0; k < weights.length; k++) wSum += weights[k];
  const safeWSum = wSum || 1;

  let allSum = 0;
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  for (let k = 0; k < weights.length; k++) {
    const w = weights[k];
    const i = k * 3;
    const r = rgb[i];
    const g = rgb[i + 1];
    const b = rgb[i + 2];
    allSum += (r + g + b) * w;
    rSum += r * w;
    gSum += g * w;
    bSum += b * w;
  }
  const allMean = allSum / (safeWSum * 3);
  const mr = rSum / safeWSum;
  const mg = gSum / safeWSum;
  const mb = bSum / safeWSum;

  const globalNorm = new Float32Array(rgb.length);
  const channelNorm = new Float32Array(rgb.length);
  let gSq = 0;
  let cSq = 0;

  for (let k = 0; k < weights.length; k++) {
    const sqw = Math.sqrt(weights[k]);
    const i = k * 3;
    const gv0 = (rgb[i] - allMean) * sqw;
    const gv1 = (rgb[i + 1] - allMean) * sqw;
    const gv2 = (rgb[i + 2] - allMean) * sqw;
    globalNorm[i] = gv0;
    globalNorm[i + 1] = gv1;
    globalNorm[i + 2] = gv2;
    gSq += gv0 * gv0 + gv1 * gv1 + gv2 * gv2;

    const cv0 = (rgb[i] - mr) * sqw;
    const cv1 = (rgb[i + 1] - mg) * sqw;
    const cv2 = (rgb[i + 2] - mb) * sqw;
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
    const weights = new Float32Array(VALID_PTS.length);
    let wSum = 0;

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
      const w = 0.18 + 0.82 * ra;
      weights[k] = w;
      wSum += w;
    }

    const { globalNorm, channelNorm } = normalizeWeightedRgbVectors(rawRgb, weights);
    entries.push({
      itemId: item.id,
      rarity: item.rarity,
      globalNorm,
      channelNorm,
      rawRgb,
      weights,
      wSum3: wSum * 3,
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
  const shiftRawRggs: Float32Array[] = [];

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
      shiftRawRggs.push(rawRgb);
    }
  }

  const results: GiftMatchCandidate[] = [];
  for (const ref of refs) {
    let bestScore = -2;

    for (const rawRgb of shiftRawRggs) {
      const { globalNorm, channelNorm } = normalizeWeightedRgbVectors(
        rawRgb,
        ref.weights
      );
      let gDot = 0;
      let cDot = 0;
      let l1WeightedSum = 0;
      for (let k = 0; k < VALID_PTS.length; k++) {
        const wk = ref.weights[k];
        const i0 = k * 3;
        const i1 = i0 + 1;
        const i2 = i0 + 2;
        gDot +=
          globalNorm[i0] * ref.globalNorm[i0] +
          globalNorm[i1] * ref.globalNorm[i1] +
          globalNorm[i2] * ref.globalNorm[i2];
        cDot +=
          channelNorm[i0] * ref.channelNorm[i0] +
          channelNorm[i1] * ref.channelNorm[i1] +
          channelNorm[i2] * ref.channelNorm[i2];
        l1WeightedSum +=
          (Math.abs(rawRgb[i0] - ref.rawRgb[i0]) +
            Math.abs(rawRgb[i1] - ref.rawRgb[i1]) +
            Math.abs(rawRgb[i2] - ref.rawRgb[i2])) *
          wk;
      }
      const meanL1 = l1WeightedSum / ref.wSum3;
      const combined = 0.38 * gDot + 0.32 * cDot + 0.3 * (1 - meanL1 / 128);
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
    const shiftX = Math.round((cropH - 1 - y) * shear);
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

const BADGE_BW = 80;
const BADGE_BH = 32;
const GLYPH_W = 10;
const GLYPH_H = 14;

type BadgeGlyphKey =
  | "x"
  | "0"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9";

const BADGE_GLYPH_DEFS: Record<BadgeGlyphKey, { ar: number; b64: string }> = {
  x: {
    ar: 0.652,
    b64: "BAEBAAEBAQAAAAABAAECAgAAAQAAAAEAAgIAAAAABwsAAQAAAAEKBDNsMAgEAAAOZmYghZo5BgQKXaxwDFyxm0xPdLV8EgIWgsy1rZJQEAEABUzP7OmiHAEABg5Qve/740EDABBHnbSos//ePANFp5JAHxp797smmKY8DAYFEo7mbFFDBwUEBAQST10=",
  },
  "0": {
    ar: 0.6585,
    b64: "AAAwhquwnFgGAAAonKl5bazsvQoOgpIoBQUiq+4VWLc/AAAAAHj2GV7WKAAAAAA1w3Nc11MAAAAAAJnvnco4AAAAABbJ2cKoMAAAAABb4p/fjh0AAAAAgNVOk/8nAAAAAC7NdXvhUgoAAABfzhU77bYYAAAin2ceB67jqHZ0goUcAAAOUb3czqVMAAA=",
  },
  "1": {
    ar: 0.351,
    b64: "AAAAABgYSlMgIAAABgZCV6mvcnJNTYyMxNLl1lZWgYHFxfv/3L4oKBAQPj6JmMzSamoAAAEBKkHM04uLAAAFBUlh0sxbWwAADw90hsy6NTUAABAQhJPAry4uAAALC2yFq6tVVQAABQVKYcnBXl4AABUVbn3EtDo6AAAQEHaBo5guLgAAAgI4RVVSHR0=",
  },
  "2": {
    ar: 0.6567,
    b64: "AAkdRnCBg1IQAAUsephxcKrblRQilo4pDQ0xttk5O6FDAAAABnbPUxRFHQAAAAAnzaAAAAAAAAACSq6BAAAAAAUGP5yOJwAAAAhMZ5VnFQUAABhrnJZKDwIAABV2r3ZFCQAAAB2IsmYKBAAAAABs7NpuFhEODAoCkP/xuZiTkIROCSVriYmHh4uHYxw=",
  },
  "3": {
    ar: 0.6124,
    b64: "AAEQO09QQCoLAAAcbIB1dZy+mAwec2AsERFJ1PAyQ3IoAgAACYvlTxAdAQAAAAdOsVoAAAAAAAAOXawpBwEAC1Nal7Z7AwAAAAAcI2HHsSUAAAAAAAAPfb9EEzgAAAAAACCWwYjUEQAAAAAnq52D/3cbDg4Wma9ELa3Pq4yMmKhaCQITS5enqZVZCgA=",
  },
  "4": {
    ar: 0.6654,
    b64: "AAAAAAMDXaaTFwAAAAAdVdj/1EIAAAAVZZrr/cMrAAAALHR9q+q5AAAACDE8KSSRvlQACiApEwUnYqVSACpCCRIAMKKOECU6LxAAAEmXfAVShC4MCBVSxo0QfseVi4eKrNXTfhZXWk9dap/VvWsSKiAgHiZ6y4UbEiEVFQcMPb9XAA8oLS0rACpwPgA=",
  },
  "5": {
    ar: 0.6429,
    b64: "ECpvhYSGg3JeBQA824FbXFZTPg0TXYEAAAAAAAAAHV1iDwAAAAAAACtTqlMqJhoAAAAZqP/V09ThyFsAIKSkTyc4jvPXJQUUEQAAAA+46UkAAAAAAAAANfWFAAAAAAAABDaeqWiqEgAAAABYoJiD/HYWERlJk4EyJIbWwpyTp5NQAAAAI3SNfGtAEAA=",
  },
  "6": {
    ar: 0.6404,
    b64: "AABAXn2Hel0YAAAERYuAgo+urToAV7yGKBIajdc4KL1qAAAAAChyGW90cBQAAAAAAAAsdd9YKi5eRDEKg9TubVyPg++HNcppPx4AAAbN/3iGjl0NAAAARuq5Vtg6AAAAACXnmHP6TwAAAABM6WQ07t0zDw82oYQqAGLCy6ijoZlUGgAAKWmNl4ZMFQA=",
  },
  "7": {
    ar: 0.4738,
    b64: "OTs8NkE/RkNLPpyhoJ6tsMnr/+wiKCgtQkJuzfvJAAAAAAAAIpqaeAAAAAAAADlpbCYAAAAAQ2R4LhUAAAAATLS/TwAAAAAHE7efdw0AAAAAMVejcEAAAAAAFjxYkGlHDQAAADV1nm0fAAAAAAB4ur49AAAAAAAAmb2hLAAAAAAAABphiCoAAAAAAAA=",
  },
  "8": {
    ar: 0.6508,
    b64: "AAVSdpKUjGUOAAAkaXZUV3effBQadZEyAAAymK0gM49NAAAADYqVGwBuiiMAAABSuSkAJ5ZgMzMwimgFADOSgkqSv7RLCDmVbwAAAGe8hyyFkzEAAAAAZLRbNdQkAAAAAD2ydk3/UwAAAABNj0o1+ossDx01fl8YGYDLzL25yqIZAAAADjJHRikSAAA=",
  },
  "9": {
    ar: 0.6571,
    b64: "AAAXUHN/bBQAAABluaGLiuC9HQBF4YQAAAB+7G8AW8Q2AAAADH+yRVGvVwAAAAAr2nl4uVoAAAAAgPFqfbVbAAAAH+j/SABQzLl6e4zg7VQAADUAQQlm1cIgAAAAAAAAAGz4AFlAAAAAAB+wYgA73JwvExOBozAAAK7MpneSmEMAAAAAQ4uZpkQAAAA=",
  },
};

interface PreparedGlyphTemplate {
  key: BadgeGlyphKey;
  ar: number;
  vec: Float32Array;
  zones: [number, number, number, number, number, number, number];
}

function computeGlyphZones(
  vec: Float32Array
): [number, number, number, number, number, number, number] {
  const meanZone = (x0: number, x1: number, y0: number, y1: number) => {
    let sum = 0;
    let cnt = 0;
    for (let gy = y0; gy <= y1; gy++) {
      for (let gx = x0; gx <= x1; gx++) {
        sum += vec[gy * GLYPH_W + gx];
        cnt++;
      }
    }
    return sum / Math.max(1, cnt);
  };
  return [
    meanZone(0, 2, 3, 5), // UL: open in 3; closed in 6, 8, 5, 9, 0
    meanZone(0, 2, 8, 10), // LL: open in 3, 5, 9; closed in 6, 8, 0
    meanZone(7, 9, 3, 5), // UR: open in 6, 5; closed in 3, 8, 9, 0
    meanZone(7, 9, 8, 10), // LR: open in 2; closed in 3, 4, 5, 6, 8, 9, 0
    meanZone(3, 6, 5, 8), // MID: open in 0; closed in 3, 5, 6, 8, 9
    meanZone(0, 2, 4, 9), // LW: open left cavity in 3; solid left wall in 8, 6, 0
    meanZone(7, 9, 4, 9), // RW: right wall reference for left/right symmetry ratio
  ];
}

const PREPARED_GLYPH_TEMPLATES: PreparedGlyphTemplate[] = (() => {
  const keys = Object.keys(BADGE_GLYPH_DEFS) as BadgeGlyphKey[];
  return keys.map((key) => {
    const def = BADGE_GLYPH_DEFS[key];
    const bin = atob(def.b64);
    const vec = new Float32Array(GLYPH_W * GLYPH_H);
    let sq = 0;
    for (let i = 0; i < vec.length; i++) {
      const val = i < bin.length ? bin.charCodeAt(i) / 255 : 0;
      vec[i] = val;
      sq += val * val;
    }
    const inv = 1 / (Math.sqrt(sq) || 1);
    for (let i = 0; i < vec.length; i++) vec[i] *= inv;
    return { key, ar: def.ar, vec, zones: computeGlyphZones(vec) };
  });
})();

function buildDeskewedBadgeInk(
  srcCanvas: HTMLCanvasElement,
  tx: number,
  ty: number,
  tw: number,
  th: number
): Float32Array {
  const out = new Float32Array(BADGE_BW * BADGE_BH);
  const work = document.createElement("canvas");
  work.width = BADGE_BW;
  work.height = BADGE_BH;
  const ctx = work.getContext("2d", { willReadFrequently: true });
  if (!ctx) return out;

  const sx = Math.max(0, tx + tw * 0.18);
  const sy = Math.max(0, ty + th * 0.64);
  const sw = Math.max(8, Math.min(srcCanvas.width - sx, tw * 0.8));
  const sh = Math.max(8, Math.min(srcCanvas.height - sy, th * 0.35));

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "medium";
  ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, BADGE_BW, BADGE_BH);

  const data = ctx.getImageData(0, 0, BADGE_BW, BADGE_BH).data;
  const ink = new Float32Array(BADGE_BW * BADGE_BH);
  const white = new Uint8Array(BADGE_BW * BADGE_BH);
  const satArr = new Uint8Array(BADGE_BW * BADGE_BH);

  for (let y = 0; y < BADGE_BH; y++) {
    for (let x = 0; x < BADGE_BW; x++) {
      const pIdx = y * BADGE_BW + x;
      const dIdx = pIdx * 4;
      const r = data[dIdx];
      const g = data[dIdx + 1];
      const b = data[dIdx + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      satArr[pIdx] = sat;
      if (
        (luma > 210 && sat < 40) ||
        (r > 220 && g > 200 && b > 85 && y >= 18)
      ) {
        white[pIdx] = 1;
      }
      if (luma < 175 && sat < 60) {
        let d = Math.max(0, Math.min(1, (175 - luma) / 115));
        if (sat > 35) d *= (60 - sat) / 25;
        ink[pIdx] = d;
      }
    }
  }

  // Prune 4-connected ink anchored to tile borders / scrollbar edge / upper artwork
  const visited = new Uint8Array(BADGE_BW * BADGE_BH);
  const q: number[] = [];
  const seedPos = (y: number, x: number) => {
    const pos = y * BADGE_BW + x;
    if (!visited[pos] && ink[pos] > 0.16) {
      visited[pos] = 1;
      q.push(pos);
    }
  };
  for (let x = 0; x < BADGE_BW; x++) {
    for (const y of [0, 1, 2, BADGE_BH - 2, BADGE_BH - 1]) {
      seedPos(y, x);
    }
  }
  for (let y = 0; y < BADGE_BH; y++) {
    for (const x of [0, 1, 2, BADGE_BW - 2, BADGE_BW - 1]) {
      seedPos(y, x);
    }
  }
  while (q.length > 0) {
    const pos = q.pop()!;
    ink[pos] = 0;
    const cx = pos % BADGE_BW;
    const cy = Math.floor(pos / BADGE_BW);
    if (cx + 1 < BADGE_BW) seedPos(cy, cx + 1);
    if (cx - 1 >= 0) seedPos(cy, cx - 1);
    if (cy + 1 < BADGE_BH) seedPos(cy + 1, cx);
    if (cy - 1 >= 0) seedPos(cy - 1, cx);
  }

  const clean = new Float32Array(BADGE_BW * BADGE_BH);
  const growQ: number[] = [];
  for (let y = 4; y < BADGE_BH - 2; y++) {
    for (let x = 2; x < BADGE_BW - 2; x++) {
      const pos = y * BADGE_BW + x;
      if (ink[pos] <= 0.05) continue;
      let wCnt = 0;
      for (let dy = -4; dy <= 4; dy += 2) {
        const ny = Math.min(BADGE_BH - 1, Math.max(0, y + dy));
        for (let dx = -4; dx <= 4; dx += 2) {
          const nx = Math.min(BADGE_BW - 1, Math.max(0, x + dx));
          if (white[ny * BADGE_BW + nx]) wCnt++;
        }
      }
      if (
        wCnt >= 5 ||
        (y >= 11 &&
          y <= 25 &&
          x >= 26 &&
          x <= 73 &&
          satArr[pos] < 32 &&
          ink[pos] >= 0.28 &&
          wCnt >= 3)
      ) {
        clean[pos] = ink[pos];
        if (y >= 8 && y <= BADGE_BH - 4 && x >= 18 && x <= BADGE_BW - 4) {
          growQ.push(pos);
        }
      }
    }
  }

  // Hysteresis recovery: restore adjacent neutral glyph strokes (e.g. left wall of 8/6)
  while (growQ.length > 0) {
    const pos = growQ.pop()!;
    const cx = pos % BADGE_BW;
    const cy = Math.floor(pos / BADGE_BW);
    for (const [dy, dx] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 18 || nx > BADGE_BW - 4 || ny < 8 || ny > BADGE_BH - 4) continue;
      const npos = ny * BADGE_BW + nx;
      if (clean[npos] > 0) continue;
      if (ink[npos] >= 0.16 && satArr[npos] < 42) {
        clean[npos] = ink[npos];
        growQ.push(npos);
      }
    }
  }

  for (let y = 4; y < BADGE_BH - 3; y++) {
    const shift = Math.round((16 - y) * 0.22);
    for (let x = 0; x < BADGE_BW; x++) {
      const nx = x - shift;
      if (nx >= 0 && nx < BADGE_BW) {
        out[y * BADGE_BW + nx] = clean[y * BADGE_BW + x];
      }
    }
  }

  return out;
}

function classifyBadgeGlyphSpan(
  deskew: Float32Array,
  s: number,
  e: number,
  refY0: number,
  refY1: number,
  allowX: boolean
): { key: BadgeGlyphKey; score: number } {
  const w = Math.max(1, e - s + 1);
  const h = Math.max(1, refY1 - refY0 + 1);
  const ar = w / h;
  const vec = new Float32Array(GLYPH_W * GLYPH_H);
  let sq = 0;

  for (let gy = 0; gy < GLYPH_H; gy++) {
    const sy = refY0 + ((gy + 0.5) * h) / GLYPH_H - 0.5;
    const syc = Math.max(0, Math.min(BADGE_BH - 1, sy));
    const y0 = Math.floor(syc);
    const y1 = Math.min(BADGE_BH - 1, y0 + 1);
    const fy = syc - y0;
    for (let gx = 0; gx < GLYPH_W; gx++) {
      const sx = s + ((gx + 0.5) * w) / GLYPH_W - 0.5;
      const sxc = Math.max(0, Math.min(BADGE_BW - 1, sx));
      const x0 = Math.floor(sxc);
      const x1 = Math.min(BADGE_BW - 1, x0 + 1);
      const fx = sxc - x0;
      const v0 =
        deskew[y0 * BADGE_BW + x0] * (1 - fx) +
        deskew[y0 * BADGE_BW + x1] * fx;
      const v1 =
        deskew[y1 * BADGE_BW + x0] * (1 - fx) +
        deskew[y1 * BADGE_BW + x1] * fx;
      const val = v0 * (1 - fy) + v1 * fy;
      const idx = gy * GLYPH_W + gx;
      vec[idx] = val;
      sq += val * val;
    }
  }
  const inv = 1 / (Math.sqrt(sq) || 1);
  for (let i = 0; i < vec.length; i++) vec[i] *= inv;
  const gz = computeGlyphZones(vec);
  const gRatio = Math.min(1.3, gz[5] / Math.max(0.03, gz[6]));

  let bestKey: BadgeGlyphKey = "1";
  let bestScore = -99;
  for (const tpl of PREPARED_GLYPH_TEMPLATES) {
    if (!allowX && tpl.key === "x") continue;
    let dot = 0;
    for (let i = 0; i < vec.length; i++) dot += vec[i] * tpl.vec[i];
    let sc = dot - Math.abs(ar - tpl.ar) * 0.35;
    if (tpl.key !== "x") {
      const tz = tpl.zones;
      const tRatio = Math.min(1.3, tz[5] / Math.max(0.03, tz[6]));
      const zpen =
        Math.abs(gz[0] - tz[0]) * 1.1 +
        Math.abs(gz[1] - tz[1]) * 1.1 +
        Math.abs(gz[2] - tz[2]) * 1.2 +
        Math.abs(gz[3] - tz[3]) * 1.2 +
        Math.abs(gz[4] - tz[4]) * 0.9 +
        Math.abs(gz[5] - tz[5]) * 2.4 +
        Math.abs(gRatio - tRatio) * 0.14;
      sc -= Math.max(0, zpen - 0.12);
    }
    if (sc > bestScore) {
      bestScore = sc;
      bestKey = tpl.key;
    }
  }
  return { key: bestKey, score: bestScore };
}

function splitWideBadgeSpans(
  spans: Array<[number, number]>,
  colBody: Float32Array
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const [s, e] of spans) {
    let curE = e;
    const pieces: Array<[number, number]> = [];
    let guard = 0;
    while (curE - s + 1 >= 12 && guard < 6) {
      guard++;
      const lo = Math.max(s + 3, curE - 10);
      const hi = curE - 3;
      if (lo > hi) break;
      let bestX = lo;
      let bestVal = colBody[lo];
      for (let x = lo + 1; x <= hi; x++) {
        if (colBody[x] < bestVal) {
          bestVal = colBody[x];
          bestX = x;
        }
      }
      if (bestX + 1 <= curE) {
        pieces.push([bestX + 1, curE]);
      }
      curE = bestX - 1;
    }
    if (curE - s + 1 >= 2) {
      pieces.push([s, curE]);
    }
    pieces.reverse();
    out.push(...pieces);
  }
  return out;
}

function recognizeQuantityOnce(
  srcCanvas: HTMLCanvasElement,
  tx: number,
  ty: number,
  tw: number,
  th: number
): { quantity: number; foundX: boolean; avgScore: number; minScore: number } | null {
  const deskew = buildDeskewedBadgeInk(srcCanvas, tx, ty, tw, th);

  let peakY = 14;
  let bestBandEnergy = -1;
  const rowEnergy = new Float32Array(BADGE_BH);
  for (let y = 0; y < BADGE_BH; y++) {
    let s = 0;
    for (let x = 40; x <= 74; x++) s += deskew[y * BADGE_BW + x];
    rowEnergy[y] = s;
  }
  for (let y = 8; y <= BADGE_BH - 9; y++) {
    let band = 0;
    for (let dy = -3; dy <= 3; dy++) band += rowEnergy[y + dy];
    if (band > bestBandEnergy) {
      bestBandEnergy = band;
      peakY = y;
    }
  }

  const yTop = Math.max(5, peakY - 8);
  const yBot = Math.min(BADGE_BH - 4, peakY + 8);
  const colBody = new Float32Array(BADGE_BW);
  for (let x = 0; x < BADGE_BW; x++) {
    let s = 0;
    for (let y = yTop; y <= yBot; y++) s += deskew[y * BADGE_BW + x];
    colBody[x] = s;
  }

  const spans: Array<[number, number]> = [];
  let cs = -1;
  for (let x = 0; x < BADGE_BW; x++) {
    if (colBody[x] > 0.42) {
      if (cs < 0) cs = x;
    } else if (cs >= 0) {
      if (x - cs >= 2) spans.push([cs, x - 1]);
      cs = -1;
    }
  }
  if (cs >= 0 && BADGE_BW - cs >= 2) spans.push([cs, BADGE_BW - 1]);

  const splitSpans = splitWideBadgeSpans(spans, colBody);
  const validSpans = splitSpans.filter(([s, e]) => e >= 16 && s <= 75);
  if (validSpans.length === 0) return null;

  const [lastS, lastE] = validSpans[validSpans.length - 1];
  let refY0 = yTop;
  let refY1 = yBot;
  const ys: number[] = [];
  const scanTop = Math.max(4, yTop - 2);
  const scanBot = Math.min(BADGE_BH - 3, yBot + 3);
  for (let y = scanTop; y <= scanBot; y++) {
    let rs = 0;
    for (let x = Math.max(0, lastS); x <= Math.min(BADGE_BW - 1, lastE); x++) {
      rs += deskew[y * BADGE_BW + x];
    }
    if (rs > 0.2) ys.push(y);
  }
  if (ys.length > 0) {
    refY0 = ys[0];
    refY1 = ys[ys.length - 1];
  }

  const ones = classifyBadgeGlyphSpan(deskew, lastS, lastE, refY0, refY1, false);
  const digits: string[] = [ones.key];
  const digitScores: number[] = [ones.score];
  let idx = validSpans.length - 2;
  let prevS = lastS;
  let foundX = false;

  while (idx >= 0 && digits.length < 4) {
    const [s, e] = validSpans[idx];
    if (prevS - e > 9) break;

    const single = classifyBadgeGlyphSpan(deskew, s, e, refY0, refY1, true);
    let mergedIsX = false;
    if (
      idx >= 1 &&
      e - validSpans[idx - 1][0] + 1 <= 11 &&
      s - validSpans[idx - 1][1] <= 3
    ) {
      const merged = classifyBadgeGlyphSpan(
        deskew,
        validSpans[idx - 1][0],
        e,
        refY0,
        refY1,
        true
      );
      if (
        merged.key === "x" &&
        merged.score >= 0.25 &&
        merged.score > single.score - 0.02
      ) {
        mergedIsX = true;
      }
    }

    if (
      (single.key === "x" && e - s + 1 <= 11 && single.score >= 0.25) ||
      mergedIsX
    ) {
      foundX = true;
      break;
    }

    const digit = classifyBadgeGlyphSpan(deskew, s, e, refY0, refY1, false);
    digits.push(digit.key);
    digitScores.push(digit.score);
    prevS = s;
    idx--;
  }

  digits.reverse();
  const qty = Math.min(9999, Math.max(1, parseInt(digits.join(""), 10) || 1));
  const minScore = Math.min(...digitScores);
  const meanScore =
    digitScores.reduce((acc, v) => acc + v, 0) / digitScores.length;
  const avgScore = meanScore + (foundX ? 0.08 : -0.15);

  return { quantity: qty, foundX, avgScore, minScore };
}

function recognizeBadgeQuantityFast(
  srcCanvas: HTMLCanvasElement,
  tx: number,
  ty: number,
  tw: number,
  th: number
): { quantity: number; confident: boolean; score: number } | null {
  const baseRes = recognizeQuantityOnce(srcCanvas, tx, ty, tw, th);
  let best =
    baseRes !== null ? { ...baseRes, adjScore: baseRes.avgScore } : null;

  if (!baseRes || !baseRes.foundX || baseRes.minScore < 0.74) {
    for (const [dxOff, dyOff] of [
      [0, -1.5],
      [0, 1.5],
      [-1.5, 0],
      [1.5, 0],
    ] as const) {
      const res = recognizeQuantityOnce(
        srcCanvas,
        tx + dxOff,
        ty + dyOff,
        tw,
        th
      );
      if (!res) continue;
      const adjScore =
        res.avgScore - 0.025 * (Math.abs(dxOff) + Math.abs(dyOff));
      if (!best || adjScore > best.adjScore) {
        best = { ...res, adjScore };
      }
    }
  }

  if (!best) return null;
  const confident =
    (best.foundX && best.minScore >= 0.58) ||
    (best.quantity >= 10 && best.minScore >= 0.68);
  return { quantity: best.quantity, confident, score: best.adjScore };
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

  // Two-pass unique assignment within a single screenshot:
  // Pass 1 locks high-confidence/high-margin anchors; Pass 2 uses neighbor sequence order to resolve lookalikes.
  const assignedItemIds = new Array<number>(rawTiles.length).fill(5000);
  const assignedScores = new Array<number>(rawTiles.length).fill(0);
  const usedIds = new Set<number>();
  const marginOrder = rawTiles
    .map((t, i) => ({
      i,
      topScore: t.scores[0]?.score ?? 0,
      margin: (t.scores[0]?.score ?? 0) - (t.scores[1]?.score ?? 0),
    }))
    .sort((a, b) => b.margin - a.margin);

  const locked = new Array<boolean>(rawTiles.length).fill(false);

  for (const { i, topScore, margin } of marginOrder) {
    if (topScore < 0.63 || margin < 0.045) continue;
    const hit = rawTiles[i].scores.find((s) => !usedIds.has(s.itemId));
    if (hit) {
      usedIds.add(hit.itemId);
      assignedItemIds[i] = hit.itemId;
      assignedScores[i] = hit.score;
      locked[i] = true;
    }
  }

  for (const { i } of marginOrder) {
    if (locked[i]) continue;
    let prevId: number | undefined;
    for (let j = i - 1; j >= 0; j--) {
      if (locked[j]) {
        prevId = assignedItemIds[j];
        break;
      }
    }
    let nextId: number | undefined;
    for (let j = i + 1; j < rawTiles.length; j++) {
      if (locked[j]) {
        nextId = assignedItemIds[j];
        break;
      }
    }

    const scores = rawTiles[i].scores;
    let bestCand: GiftMatchCandidate | undefined;
    let bestAdjScore = -99;
    for (const s of scores.slice(0, 8)) {
      if (usedIds.has(s.itemId)) continue;
      let bonus = 0;
      if (prevId !== undefined && s.itemId > prevId) bonus += 0.055;
      if (nextId !== undefined && s.itemId < nextId) bonus += 0.055;
      if (s.score + bonus > bestAdjScore) {
        bestAdjScore = s.score + bonus;
        bestCand = s;
      }
    }
    if (!bestCand) {
      bestCand = scores.find((s) => !usedIds.has(s.itemId)) || scores[0];
    }
    if (bestCand) {
      usedIds.add(bestCand.itemId);
      assignedItemIds[i] = bestCand.itemId;
      assignedScores[i] = bestCand.score;
      locked[i] = true;
      scores.sort(
        (a, b) =>
          (b.itemId === bestCand!.itemId ? 1 : 0) -
            (a.itemId === bestCand!.itemId ? 1 : 0) || b.score - a.score
      );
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

  // Pass 1: Fast deterministic in-game font template recognizer (instant, 0 network dependency)
  const fallbackIndices: number[] = [];
  for (let i = 0; i < rawTiles.length; i++) {
    const rt = rawTiles[i];
    const fast = recognizeBadgeQuantityFast(imgCanvas, rt.tx, rt.ty, tileW, tileH);
    if (fast) {
      tiles[i].quantity = fast.quantity;
      tiles[i].quantityScore = fast.score;
      if (fast.confident) {
        tiles[i].quantityUncertain = false;
      } else {
        fallbackIndices.push(i);
      }
    } else {
      fallbackIndices.push(i);
    }
  }

  // Pass 2: Tesseract.js fallback ONLY for tiles the template recognizer flagged uncertain
  if (fallbackIndices.length > 0) {
    onProgress?.(0, fallbackIndices.length, "詳細 OCR 補完中...");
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

        for (let k = 0; k < fallbackIndices.length; k++) {
          const i = fallbackIndices[k];
          onProgress?.(
            k,
            fallbackIndices.length,
            `所持数 OCR 補完中 (${k + 1}/${fallbackIndices.length})...`
          );
          const rt = rawTiles[i];
          const bx = Math.max(0, rt.tx + tileW * 0.36);
          const by = Math.max(0, rt.ty + tileH * 0.66);
          const bw = Math.max(12, Math.min(imgW - bx, tileW * 0.61));
          const bh = Math.max(10, Math.min(imgH - by, tileH * 0.33));

          const cleanCanvas = buildCleanedQuantityCanvas(
            imgCanvas,
            bx,
            by,
            bw,
            bh
          );
          try {
            const res = await worker.recognize(cleanCanvas);
            const rawText = (res?.data?.text || "").replace(/\s+/g, "");
            const m = rawText.match(/(?:[xX]\s*)?(\d+)/);
            if (m) {
              const parsed = Math.min(9999, Math.max(1, parseInt(m[1], 10)));
              const keepFast =
                tiles[i].quantity >= 10 &&
                (tiles[i].quantityScore ?? 0) >= 0.55 &&
                parsed < 10;
              if (!keepFast) {
                tiles[i].quantity = parsed;
                tiles[i].quantityUncertain = false;
              }
            }
          } catch {
            // Keep fast fallback estimate with quantityUncertain = true
          }
        }
        onProgress?.(fallbackIndices.length, fallbackIndices.length, "解析完了");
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
  } else {
    onProgress?.(rawTiles.length, rawTiles.length, "解析完了");
  }

  return tiles;
}

/**
 * Aligns overlapping inventory rows across multiple screenshots (preventing border/lookalike
 * splits) and deduplicates gifts by matchedItemId with consensus quantity voting.
 */
export function mergeRecognizedScreenshots(
  screenshots: Array<{ name: string; tiles: RecognizedGiftTile[] }>
): { merged: MergedRecognizedGift[]; duplicateCount: number } {
  const clonedScreens = screenshots.map((sc) => ({
    name: sc.name,
    tiles: sc.tiles.map((t) => ({ ...t })),
  }));

  // Cross-screenshot row overlap alignment: unify lower-confidence mismatches on matching scrolled rows
  for (let a = 0; a < clonedScreens.length; a++) {
    for (let b = a + 1; b < clonedScreens.length; b++) {
      const rowsA = new Map<number, Map<number, RecognizedGiftTile>>();
      const rowsB = new Map<number, Map<number, RecognizedGiftTile>>();
      for (const t of clonedScreens[a].tiles) {
        if (t.excluded || t.quantity <= 0) continue;
        if (!rowsA.has(t.row)) rowsA.set(t.row, new Map());
        rowsA.get(t.row)!.set(t.col, t);
      }
      for (const t of clonedScreens[b].tiles) {
        if (t.excluded || t.quantity <= 0) continue;
        if (!rowsB.has(t.row)) rowsB.set(t.row, new Map());
        rowsB.get(t.row)!.set(t.col, t);
      }

      for (const mapA of rowsA.values()) {
        for (const mapB of rowsB.values()) {
          const sharedCols: Array<[RecognizedGiftTile, RecognizedGiftTile]> = [];
          for (const [col, tA] of mapA.entries()) {
            const tB = mapB.get(col);
            if (tB) sharedCols.push([tA, tB]);
          }
          if (sharedCols.length < 2) continue;

          let exactIdMatches = 0;
          let sameQtyMatches = 0;
          for (const [tA, tB] of sharedCols) {
            if (tA.matchedItemId === tB.matchedItemId) exactIdMatches++;
            if (
              tA.quantity === tB.quantity &&
              !tA.quantityUncertain &&
              !tB.quantityUncertain
            ) {
              sameQtyMatches++;
            }
          }

          if (exactIdMatches >= 2 || (exactIdMatches >= 1 && sameQtyMatches >= 3)) {
            for (const [tA, tB] of sharedCols) {
              if (tA.matchedItemId !== tB.matchedItemId) {
                if (tA.confidence >= tB.confidence) {
                  tB.matchedItemId = tA.matchedItemId;
                } else {
                  tA.matchedItemId = tB.matchedItemId;
                }
              }
            }
          }
        }
      }
    }
  }

  const byItem = new Map<
    number,
    Array<{
      tile: RecognizedGiftTile;
      sourceName: string;
    }>
  >();

  for (const sc of clonedScreens) {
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
      const qtyComposite =
        (t.quantityUncertain ? 0 : 100) +
        Math.round((t.quantityScore ?? 0.7) * 50) +
        t.confidence;
      const prev = qtyVotes.get(t.quantity) || { count: 0, maxConf: 0 };
      qtyVotes.set(t.quantity, {
        count: prev.count + (t.quantityUncertain ? 0.5 : 1),
        maxConf: Math.max(prev.maxConf, qtyComposite),
      });

      const bestComposite =
        (bestTile.quantityUncertain ? 0 : 100) +
        Math.round((bestTile.quantityScore ?? 0.7) * 50) +
        bestTile.confidence;
      if (qtyComposite > bestComposite) {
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

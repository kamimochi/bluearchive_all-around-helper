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

export interface RefFingerprintEntry {
  itemId: number;
  rarity: "SR" | "SSR";
  rgba: Uint8Array;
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

export function buildReferenceFingerprints(
  catalog: BondGiftCatalog
): RefFingerprintEntry[] {
  const entries: RefFingerprintEntry[] = [];
  for (const g of catalog.gifts) {
    if (!g.fp) continue;
    entries.push({
      itemId: g.id,
      rarity: g.rarity,
      rgba: decodeFingerprintBase64(g.fp),
    });
  }
  for (const b of catalog.boxes) {
    if (!b.fp) continue;
    entries.push({
      itemId: b.id,
      rarity: b.rarity,
      rgba: decodeFingerprintBase64(b.fp),
    });
  }
  return entries;
}

function isCardColorPixel(r: number, g: number, b: number): boolean {
  // SR card gold/amber/cream hues
  if (r > 155 && g > 120 && r - b > 22) return true;
  // SSR card pink/magenta/purple hues
  if (r > 140 && b > 140 && (r + b) * 0.5 - g > 14) return true;
  // Bright pale Blue Archive card frame inside inventory list
  if (r > 215 && g > 215 && b > 205 && Math.max(r, g, b) - Math.min(r, g, b) < 30) {
    return true;
  }
  return false;
}

function smoothProfile(arr: Float32Array, radius: number): Float32Array {
  const out = new Float32Array(arr.length);
  for (let i = 0; i < arr.length; i++) {
    let sum = 0;
    let cnt = 0;
    const s = Math.max(0, i - radius);
    const e = Math.min(arr.length - 1, i + radius);
    for (let j = s; j <= e; j++) {
      sum += arr[j];
      cnt++;
    }
    out[i] = cnt > 0 ? sum / cnt : 0;
  }
  return out;
}

function countProjectionPeaks(
  profile: Float32Array,
  startIdx: number,
  endIdx: number,
  minVal: number,
  minDistance: number
): number {
  const peaks: number[] = [];
  let inPeak = false;
  let peakCenter = startIdx;
  let peakMax = -1;

  for (let i = startIdx; i <= endIdx; i++) {
    const v = profile[i];
    if (v >= minVal) {
      if (!inPeak) {
        inPeak = true;
        peakMax = v;
        peakCenter = i;
      } else if (v > peakMax) {
        peakMax = v;
        peakCenter = i;
      }
    } else if (inPeak) {
      if (peaks.length === 0 || peakCenter - peaks[peaks.length - 1] >= minDistance) {
        peaks.push(peakCenter);
      }
      inPeak = false;
    }
  }
  if (inPeak && (peaks.length === 0 || peakCenter - peaks[peaks.length - 1] >= minDistance)) {
    peaks.push(peakCenter);
  }
  return peaks.length;
}

/**
 * Automatically detects the gift grid bounding box and cols/rows count
 * from a Blue Archive inventory or Cafe gift screenshot.
 */
export function autoDetectGiftGrid(imgCanvas: HTMLCanvasElement): DetectedGridBounds {
  const fallback: DetectedGridBounds = {
    left: 0.04,
    top: 0.16,
    width: 0.92,
    height: 0.72,
    cols: 6,
    rows: 3,
  };

  const srcW = imgCanvas.width;
  const srcH = imgCanvas.height;
  if (srcW < 40 || srcH < 40) return fallback;

  const scale = Math.min(1, 480 / srcW);
  const w = Math.max(32, Math.round(srcW * scale));
  const h = Math.max(32, Math.round(srcH * scale));

  const work = document.createElement("canvas");
  work.width = w;
  work.height = h;
  const ctx = work.getContext("2d", { willReadFrequently: true });
  if (!ctx) return fallback;
  ctx.drawImage(imgCanvas, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h).data;
  const rowHits = new Float32Array(h);
  const colHits = new Float32Array(w);

  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (isCardColorPixel(imgData[idx], imgData[idx + 1], imgData[idx + 2])) {
        rowSum++;
      }
    }
    rowHits[y] = rowSum / w;
  }

  const smoothY = smoothProfile(rowHits, 2);
  let yStart = -1;
  let yEnd = -1;
  let bestSpan = 0;
  let curStart = -1;
  for (let y = 0; y < h; y++) {
    if (smoothY[y] >= 0.14) {
      if (curStart < 0) curStart = y;
    } else if (curStart >= 0) {
      if (y - curStart > bestSpan) {
        bestSpan = y - curStart;
        yStart = curStart;
        yEnd = y - 1;
      }
      curStart = -1;
    }
  }
  if (curStart >= 0 && h - curStart > bestSpan) {
    bestSpan = h - curStart;
    yStart = curStart;
    yEnd = h - 1;
  }

  if (yStart < 0 || yEnd - yStart < h * 0.12) {
    return fallback;
  }

  const bandH = yEnd - yStart + 1;
  for (let x = 0; x < w; x++) {
    let colSum = 0;
    for (let y = yStart; y <= yEnd; y++) {
      const idx = (y * w + x) * 4;
      if (isCardColorPixel(imgData[idx], imgData[idx + 1], imgData[idx + 2])) {
        colSum++;
      }
    }
    colHits[x] = colSum / bandH;
  }

  const smoothX = smoothProfile(colHits, 2);
  let xStart = -1;
  let xEnd = -1;
  for (let x = 0; x < w; x++) {
    if (smoothX[x] >= 0.16) {
      if (xStart < 0) xStart = x;
      xEnd = x;
    }
  }

  if (xStart < 0 || xEnd - xStart < w * 0.18) {
    return fallback;
  }

  const boxW = xEnd - xStart + 1;
  const boxH = yEnd - yStart + 1;

  // Estimate column count and row count from gaps inside the detected bounding box
  let estCols = countProjectionPeaks(
    smoothX,
    xStart,
    xEnd,
    0.26,
    Math.max(12, Math.floor(boxW / 14))
  );
  estCols = Math.min(10, Math.max(2, estCols || 6));

  let estRows = countProjectionPeaks(
    smoothY,
    yStart,
    yEnd,
    0.24,
    Math.max(12, Math.floor(boxH / 10))
  );
  estRows = Math.min(8, Math.max(1, estRows || 3));

  // Enforce plausible card tile aspect ratio (~0.80..1.05 width/height in game UI)
  const tileW = boxW / estCols;
  const expectedTileH = tileW * 1.05;
  const ratioBasedRows = Math.max(1, Math.min(8, Math.round(boxH / expectedTileH)));
  const curAspect = tileW / (boxH / estRows);
  if (curAspect < 0.55 || curAspect > 1.55) {
    estRows = ratioBasedRows;
  }

  // Slight outer pad (1%) so border corners aren't clipped
  const left = Math.max(0, xStart / w - 0.008);
  const top = Math.max(0, yStart / h - 0.008);
  const right = Math.min(1, (xEnd + 1) / w + 0.008);
  const bottom = Math.min(1, (yEnd + 1) / h + 0.008);

  return {
    left: Number(left.toFixed(3)),
    top: Number(top.toFixed(3)),
    width: Number(Math.max(0.1, right - left).toFixed(3)),
    height: Number(Math.max(0.1, bottom - top).toFixed(3)),
    cols: estCols,
    rows: estRows,
  };
}

function sampleTileTo8x8(
  srcCanvas: HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number
): Uint8ClampedArray | null {
  // Two-step downscale (32x32 -> 8x8) preserves sharp shape contrast
  const mid = document.createElement("canvas");
  mid.width = 32;
  mid.height = 32;
  const mCtx = mid.getContext("2d", { willReadFrequently: true });
  if (!mCtx) return null;
  mCtx.imageSmoothingEnabled = true;
  mCtx.imageSmoothingQuality = "high";
  mCtx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, 32, 32);

  const tiny = document.createElement("canvas");
  tiny.width = 8;
  tiny.height = 8;
  const tCtx = tiny.getContext("2d", { willReadFrequently: true });
  if (!tCtx) return null;
  tCtx.imageSmoothingEnabled = true;
  tCtx.imageSmoothingQuality = "high";
  tCtx.drawImage(mid, 0, 0, 32, 32, 0, 0, 8, 8);
  return tCtx.getImageData(0, 0, 8, 8).data;
}

function detectTileRarityHint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): "SR" | "SSR" | null {
  const pts = [
    [x + w * 0.1, y + h * 0.14],
    [x + w * 0.9, y + h * 0.14],
    [x + w * 0.12, y + h * 0.72],
    [x + w * 0.88, y + h * 0.72],
  ];
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;
  for (const [px, py] of pts) {
    const rx = Math.min(Math.max(0, Math.round(px)), ctx.canvas.width - 1);
    const ry = Math.min(Math.max(0, Math.round(py)), ctx.canvas.height - 1);
    const d = ctx.getImageData(rx, ry, 1, 1).data;
    rSum += d[0];
    gSum += d[1];
    bSum += d[2];
    count++;
  }
  if (count === 0) return null;
  const r = rSum / count;
  const g = gSum / count;
  const b = bSum / count;

  if (r > 165 && g > 130 && r - b > 28) return "SR";
  if (r > 145 && b > 145 && (r + b) * 0.5 - g > 18) return "SSR";
  return null;
}

function isFlatEmptySample(rgba8x8: Uint8ClampedArray): boolean {
  let sum = 0;
  const lumas = new Float32Array(64);
  for (let i = 0; i < 64; i++) {
    const l =
      0.299 * rgba8x8[i * 4] +
      0.587 * rgba8x8[i * 4 + 1] +
      0.114 * rgba8x8[i * 4 + 2];
    lumas[i] = l;
    sum += l;
  }
  const mean = sum / 64;
  let varSum = 0;
  for (let i = 0; i < 64; i++) {
    const diff = lumas[i] - mean;
    varSum += diff * diff;
  }
  const stdDev = Math.sqrt(varSum / 64);
  return stdDev < 9.5;
}

function matchSampleToCatalog(
  sample8x8: Uint8ClampedArray,
  rarityHint: "SR" | "SSR" | null,
  refs: RefFingerprintEntry[]
): { itemId: number; confidence: number; topCandidates: GiftMatchCandidate[] } {
  // Precompute sample mean RGB over opaque pixels later per ref, or compute fast global mean
  const scores: GiftMatchCandidate[] = [];

  for (const ref of refs) {
    let sampleRMean = 0;
    let sampleGMean = 0;
    let sampleBMean = 0;
    let refRMean = 0;
    let refGMean = 0;
    let refBMean = 0;
    let wTotal = 0;

    for (let i = 0; i < 64; i++) {
      const idx = i * 4;
      const a = ref.rgba[idx + 3];
      if (a < 110) continue;
      const w = a / 255;
      wTotal += w;
      sampleRMean += sample8x8[idx] * w;
      sampleGMean += sample8x8[idx + 1] * w;
      sampleBMean += sample8x8[idx + 2] * w;
      refRMean += ref.rgba[idx] * w;
      refGMean += ref.rgba[idx + 1] * w;
      refBMean += ref.rgba[idx + 2] * w;
    }

    if (wTotal <= 0) continue;
    sampleRMean /= wTotal;
    sampleGMean /= wTotal;
    sampleBMean /= wTotal;
    refRMean /= wTotal;
    refGMean /= wTotal;
    refBMean /= wTotal;

    let rawDist = 0;
    let centeredDist = 0;
    for (let i = 0; i < 64; i++) {
      const idx = i * 4;
      const a = ref.rgba[idx + 3];
      if (a < 110) continue;
      const w = a / 255;

      const drRaw = Math.abs(sample8x8[idx] - ref.rgba[idx]);
      const dgRaw = Math.abs(sample8x8[idx + 1] - ref.rgba[idx + 1]);
      const dbRaw = Math.abs(sample8x8[idx + 2] - ref.rgba[idx + 2]);
      rawDist += ((drRaw + dgRaw + dbRaw) / 3) * w;

      const drCen = Math.abs(sample8x8[idx] - sampleRMean - (ref.rgba[idx] - refRMean));
      const dgCen = Math.abs(sample8x8[idx + 1] - sampleGMean - (ref.rgba[idx + 1] - refGMean));
      const dbCen = Math.abs(sample8x8[idx + 2] - sampleBMean - (ref.rgba[idx + 2] - refBMean));
      centeredDist += ((drCen + dgCen + dbCen) / 3) * w;
    }

    let dist = (0.45 * rawDist + 0.55 * centeredDist) / wTotal;
    if (rarityHint) {
      if (rarityHint === ref.rarity) dist -= 8;
      else dist += 8;
    }
    scores.push({ itemId: ref.itemId, score: Number(dist.toFixed(2)) });
  }

  scores.sort((a, b) => a.score - b.score);
  const best = scores[0];
  const confidence = best
    ? Math.max(5, Math.min(99, Math.round(100 - Math.max(0, best.score) * 1.15)))
    : 0;

  return {
    itemId: best?.itemId ?? 5000,
    confidence,
    topCandidates: scores.slice(0, 3),
  };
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

function buildBinarizedQuantityCanvas(
  srcCanvas: HTMLCanvasElement,
  bx: number,
  by: number,
  bw: number,
  bh: number
): HTMLCanvasElement {
  const pad = 8;
  const scale = 3;
  const outW = Math.max(24, Math.round(bw * scale)) + pad * 2;
  const outH = Math.max(20, Math.round(bh * scale)) + pad * 2;

  const out = document.createElement("canvas");
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext("2d", { willReadFrequently: true });
  if (!ctx) return out;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, outW, outH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(srcCanvas, bx, by, bw, bh, pad, pad, outW - pad * 2, outH - pad * 2);

  const innerW = outW - pad * 2;
  const innerH = outH - pad * 2;
  const img = ctx.getImageData(pad, pad, innerW, innerH);
  const d = img.data;

  // Determine whether badge uses light text on dark strip or dark text on light card
  let edgeLumaSum = 0;
  let edgeCount = 0;
  let minLuma = 255;
  let maxLuma = 0;
  const lumas = new Float32Array(innerW * innerH);

  for (let y = 0; y < innerH; y++) {
    for (let x = 0; x < innerW; x++) {
      const idx = (y * innerW + x) * 4;
      const l = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
      lumas[y * innerW + x] = l;
      if (l < minLuma) minLuma = l;
      if (l > maxLuma) maxLuma = l;
      if (y < 2 || y >= innerH - 2 || x < 2 || x >= innerW - 2) {
        edgeLumaSum += l;
        edgeCount++;
      }
    }
  }

  const edgeMean = edgeCount > 0 ? edgeLumaSum / edgeCount : 128;
  const whiteText = edgeMean < 135;
  const midThreshold = minLuma + (maxLuma - minLuma) * 0.52;

  for (let i = 0; i < lumas.length; i++) {
    const isInk = whiteText ? lumas[i] >= Math.max(150, midThreshold) : lumas[i] <= Math.min(130, midThreshold);
    const val = isInk ? 0 : 255;
    d[i * 4] = val;
    d[i * 4 + 1] = val;
    d[i * 4 + 2] = val;
    d[i * 4 + 3] = 255;
  }

  ctx.putImageData(img, pad, pad);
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

  const refs = buildReferenceFingerprints(catalog);
  if (refs.length === 0) return [];

  const imgW = imgCanvas.width;
  const imgH = imgCanvas.height;
  const gridLeft = grid.left * imgW;
  const gridTop = grid.top * imgH;
  const tileW = (grid.width * imgW) / Math.max(1, grid.cols);
  const tileH = (grid.height * imgH) / Math.max(1, grid.rows);

  const pendingTiles: {
    tile: RecognizedGiftTile;
    qtyRect: { bx: number; by: number; bw: number; bh: number };
  }[] = [];

  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const tx = gridLeft + c * tileW;
      const ty = gridTop + r * tileH;
      if (tx + tileW * 0.5 > imgW || ty + tileH * 0.5 > imgH) continue;

      const iconSx = Math.max(0, tx + tileW * 0.13);
      const iconSy = Math.max(0, ty + tileH * 0.06);
      const iconSw = Math.max(8, Math.min(imgW - iconSx, tileW * 0.74));
      const iconSh = Math.max(8, Math.min(imgH - iconSy, tileH * 0.72));

      const sample = sampleTileTo8x8(imgCanvas, iconSx, iconSy, iconSw, iconSh);
      if (!sample || isFlatEmptySample(sample)) continue;

      const rarityHint = detectTileRarityHint(ctx, tx, ty, tileW, tileH);
      const match = matchSampleToCatalog(sample, rarityHint, refs);

      // Generate small preview thumbnail of the tile for manual verification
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

      const bx = Math.max(0, tx + tileW * 0.28);
      const by = Math.max(0, ty + tileH * 0.62);
      const bw = Math.max(12, Math.min(imgW - bx, tileW * 0.7));
      const bh = Math.max(10, Math.min(imgH - by, tileH * 0.36));

      pendingTiles.push({
        tile: {
          tileKey: `${r}-${c}-${Date.now()}`,
          row: r,
          col: c,
          cropDataUrl: preview.toDataURL("image/png"),
          matchedItemId: match.itemId,
          confidence: match.confidence,
          topCandidates: match.topCandidates,
          quantity: 1,
          quantityUncertain: true,
          excluded: match.confidence < 35,
        },
        qtyRect: { bx, by, bw, bh },
      });
    }
  }

  const nonExcluded = pendingTiles.filter((p) => !p.tile.excluded);
  if (nonExcluded.length === 0) {
    return pendingTiles.map((p) => p.tile);
  }

  onProgress?.(0, nonExcluded.length, "OCRエンジン読込中...");
  let worker: TesseractWorker | null = null;
  try {
    const tess = await ensureTesseractLoaded();
    if (tess) {
      worker = await tess.createWorker("eng");
      if (worker.setParameters) {
        try {
          await worker.setParameters({
            tessedit_char_whitelist: "0123456789xX×",
            tessedit_pageseg_mode: "7",
          });
        } catch {
          // Proceed with default worker params if unsupported
        }
      }

      for (let i = 0; i < nonExcluded.length; i++) {
        const entry = nonExcluded[i];
        onProgress?.(i, nonExcluded.length, `所持数 OCR 解析中 (${i + 1}/${nonExcluded.length})...`);
        const { bx, by, bw, bh } = entry.qtyRect;
        const binCanvas = buildBinarizedQuantityCanvas(imgCanvas, bx, by, bw, bh);
        try {
          const res = await worker.recognize(binCanvas);
          const rawText = (res?.data?.text || "").trim();
          const m = rawText.match(/(\d+)/);
          if (m) {
            const parsed = Math.min(9999, Math.max(1, parseInt(m[1], 10)));
            entry.tile.quantity = parsed;
            entry.tile.quantityUncertain = false;
          }
        } catch {
          // Leave quantity at default 1 with quantityUncertain = true
        }
      }
      onProgress?.(nonExcluded.length, nonExcluded.length, "解析完了");
    }
  } catch {
    // Icon matching succeeded even if OCR CDN fails
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // Ignore termination cleanup errors
      }
    }
  }

  return pendingTiles.map((p) => p.tile);
}

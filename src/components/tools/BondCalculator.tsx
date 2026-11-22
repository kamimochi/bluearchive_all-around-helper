"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toR2AssetUrl } from "@/lib/r2Assets";
import { includesHiragana } from "@/lib/searchQueryParser";
import { fetchCachedJson } from "@/lib/clientDataCache";
import {
  BOND_MAX_RANK,
  clampBondRank,
  evaluateStudentBoxes,
  evaluateStudentGifts,
  getBondExpToNext,
  simulateBondGain,
  type BondGiftCatalog,
  type EvaluatedGift,
} from "@/lib/bondCalc";
import {
  analyzeGiftScreenshot,
  autoDetectGiftGrid,
  type DetectedGridBounds,
  type RecognizedGiftTile,
} from "@/lib/giftScreenshotOcr";
import {
  Camera,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardPaste,
  EyeOff,
  Gift,
  Heart,
  ImagePlus,
  Loader2,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from "lucide-react";

interface SlimBondStudent {
  id: number;
  name: string;
  fullRuby: string;
  school: string;
  club: string;
}

interface UploadedScreenshotItem {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  grid: DetectedGridBounds;
  tiles: RecognizedGiftTile[];
  canvas: HTMLCanvasElement;
}

const INVENTORY_STORAGE_KEY = "ba_bond_gift_inventory_v1";

function loadSavedInventory(): Record<number, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(INVENTORY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<number, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const id = Number(k);
      const count = Math.floor(Number(v));
      if (Number.isFinite(id) && id > 0 && Number.isFinite(count) && count > 0) {
        out[id] = Math.min(99999, count);
      }
    }
    return out;
  } catch {
    return {};
  }
}

function loadImageCanvasFromFile(
  file: File
): Promise<{ canvas: HTMLCanvasElement; dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          reject(new Error("Canvas initialization failed"));
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve({
          canvas,
          dataUrl,
          width: canvas.width,
          height: canvas.height,
        });
      };
      img.onerror = () => reject(new Error("画像の読み込みに失敗しました"));
      img.src = dataUrl;
    };
    reader.onerror = () => reject(new Error("ファイルの読み込みに失敗しました"));
    reader.readAsDataURL(file);
  });
}

export function BondCalculator({ initialStudentId }: { initialStudentId?: number }) {
  const [students, setStudents] = useState<SlimBondStudent[]>([]);
  const [catalog, setCatalog] = useState<BondGiftCatalog | null>(null);
  const [loading, setLoading] = useState(true);

  const [studentQuery, setStudentQuery] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState<number>(
    initialStudentId || 10005
  );

  const [currentRank, setCurrentRank] = useState<number>(1);
  const [currentExpInRank, setCurrentExpInRank] = useState<number>(0);
  const [targetRank, setTargetRank] = useState<number>(50);

  const [inventory, setInventory] = useState<Record<number, number>>(() =>
    loadSavedInventory()
  );
  const [showAllNormalGifts, setShowAllNormalGifts] = useState<boolean>(false);

  // Screenshot OCR panel state
  const [showOcrPanel, setShowOcrPanel] = useState<boolean>(false);
  const [ocrItems, setOcrItems] = useState<UploadedScreenshotItem[]>([]);
  const [activeOcrIdx, setActiveOcrIdx] = useState<number>(0);
  const [ocrProgress, setOcrProgress] = useState<{
    running: boolean;
    done: number;
    total: number;
    phase: string;
  }>({ running: false, done: 0, total: 0, phase: "" });
  const [ocrApplyNotice, setOcrApplyNotice] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchCachedJson<{ rows?: unknown[][] }>("/data/studentsIndex.json"),
      fetchCachedJson<BondGiftCatalog>("/data/bondGiftCatalog.json"),
    ])
      .then(([idxRaw, catData]) => {
        if (cancelled) return;
        const rows: unknown[][] = Array.isArray(idxRaw?.rows) ? idxRaw.rows : [];
        const list: SlimBondStudent[] = rows.map((r) => ({
          id: Number(r[0]),
          name: String(r[2] || ""),
          fullRuby: String(r[6] || ""),
          school: String(r[13] || ""),
          club: String(r[15] || ""),
        }));
        setStudents(list);
        if (catData) setCatalog(catData);
        if (initialStudentId && list.some((s) => s.id === initialStudentId)) {
          setSelectedStudentId(initialStudentId);
        } else if (list.length > 0 && !list.some((s) => s.id === selectedStudentId)) {
          setSelectedStudentId(list[0].id);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialStudentId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const compact: Record<string, number> = {};
      for (const [k, v] of Object.entries(inventory)) {
        if (v > 0) compact[k] = v;
      }
      localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage quota errors
    }
  }, [inventory]);

  const setItemCount = useCallback((itemId: number, nextCount: number) => {
    const safe = Math.min(99999, Math.max(0, Math.floor(nextCount || 0)));
    setInventory((prev) => {
      if (safe === 0) {
        if (!(itemId in prev)) return prev;
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: safe };
    });
  }, []);

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim();
    if (!q) return students;
    return students.filter((st) =>
      includesHiragana(`${st.name} ${st.fullRuby} ${st.school} ${st.club}`, q)
    );
  }, [students, studentQuery]);

  const selectedStudent = useMemo(
    () =>
      students.find((s) => s.id === selectedStudentId) ||
      students[0] ||
      null,
    [students, selectedStudentId]
  );

  const evaluatedGifts = useMemo(() => {
    if (!catalog) return [];
    return evaluateStudentGifts(catalog, selectedStudent?.id || selectedStudentId);
  }, [catalog, selectedStudent, selectedStudentId]);

  const evaluatedBoxes = useMemo(() => {
    if (!catalog) return [];
    return evaluateStudentBoxes(catalog, evaluatedGifts);
  }, [catalog, evaluatedGifts]);

  const itemInfoMap = useMemo(() => {
    const map = new Map<
      number,
      { id: number; name: string; rarity: "SR" | "SSR"; icon: string }
    >();
    for (const g of evaluatedGifts) map.set(g.id, g);
    for (const b of evaluatedBoxes) map.set(b.id, b);
    return map;
  }, [evaluatedGifts, evaluatedBoxes]);

  const allSelectableItems = useMemo(() => {
    if (!catalog) return [];
    return [
      ...catalog.boxes.map((b) => ({
        id: b.id,
        name: `[BOX] ${b.name}`,
        rarity: b.rarity,
      })),
      ...evaluatedGifts.map((g) => ({
        id: g.id,
        name: `${g.name} (+${g.exp})`,
        rarity: g.rarity,
      })),
    ];
  }, [catalog, evaluatedGifts]);

  // EXP Totals & Breakdown
  const expBreakdown = useMemo(() => {
    let normalGiftExp = 0;
    let ssrGiftExp = 0;
    let choiceBoxExp = 0;
    let randomBoxExp = 0;
    let totalItemsUsed = 0;

    for (const g of evaluatedGifts) {
      const cnt = inventory[g.id] || 0;
      if (cnt <= 0) continue;
      totalItemsUsed += cnt;
      const gain = cnt * g.exp;
      if (g.rarity === "SSR") ssrGiftExp += gain;
      else normalGiftExp += gain;
    }

    for (const b of evaluatedBoxes) {
      const cnt = inventory[b.id] || 0;
      if (cnt <= 0) continue;
      totalItemsUsed += cnt;
      const gain = cnt * b.exp;
      if (b.boxKind === "sr_choice") choiceBoxExp += gain;
      else randomBoxExp += gain;
    }

    const totalAddedExp =
      normalGiftExp + ssrGiftExp + choiceBoxExp + randomBoxExp;

    return {
      normalGiftExp,
      ssrGiftExp,
      choiceBoxExp,
      randomBoxExp,
      totalAddedExp,
      totalItemsUsed,
    };
  }, [evaluatedGifts, evaluatedBoxes, inventory]);

  const sim = useMemo(
    () =>
      simulateBondGain(
        currentRank,
        currentExpInRank,
        expBreakdown.totalAddedExp,
        targetRank
      ),
    [currentRank, currentExpInRank, expBreakdown.totalAddedExp, targetRank]
  );

  // Required count cheat-sheet
  const requiredReferenceRows = useMemo(() => {
    const expGap =
      expBreakdown.totalAddedExp > 0 && !sim.targetReached
        ? sim.remainingExpToTarget
        : Math.max(0, sim.targetTotalExp - sim.startTotalExp);
    const hasSuperSr = evaluatedGifts.some(
      (g) => g.rarity === "SR" && g.exp >= 80
    );
    const tiers: { label: string; exp: number; color: string }[] = [
      { label: "大好物(高級/花束)", exp: 240, color: "text-rose-700 bg-rose-50 border-rose-200" },
      { label: "中好物(高級)", exp: 180, color: "text-orange-700 bg-orange-50 border-orange-200" },
      { label: "通常(高級)", exp: 120, color: "text-slate-700 bg-slate-100 border-slate-200" },
      ...(hasSuperSr
        ? [{ label: "特大好物(SR)", exp: 80, color: "text-pink-700 bg-pink-50 border-pink-200" }]
        : []),
      { label: "大好物(SR・選択BOX)", exp: 60, color: "text-amber-800 bg-amber-50 border-amber-200" },
      { label: "小好物(SR)", exp: 40, color: "text-sky-700 bg-sky-50 border-sky-200" },
      { label: "通常(SR・抽選BOX最低)", exp: 20, color: "text-slate-600 bg-slate-50 border-slate-200" },
    ];
    return {
      expGap,
      isShortfall: expBreakdown.totalAddedExp > 0 && !sim.targetReached,
      rows: tiers.map((t) => ({
        ...t,
        count: expGap > 0 ? Math.ceil(expGap / t.exp) : 0,
      })),
    };
  }, [evaluatedGifts, expBreakdown.totalAddedExp, sim]);

  // Group gifts by EXP value for clear inspection
  const giftTierGroups = useMemo(() => {
    const groups: {
      tierKey: string;
      title: string;
      badgeCls: string;
      cardBgCls: string;
      isNormalGroup?: boolean;
      gifts: EvaluatedGift[];
    }[] = [
      {
        tierKey: "super_ssr",
        title: "大好物・高級 (+240 EXP)",
        badgeCls: "bg-rose-600 text-white",
        cardBgCls: "border-rose-200 bg-rose-50/35",
        gifts: evaluatedGifts.filter((g) => g.exp >= 240),
      },
      {
        tierKey: "great_ssr",
        title: "中好物・高級 (+180 EXP)",
        badgeCls: "bg-orange-500 text-white",
        cardBgCls: "border-orange-200 bg-orange-50/35",
        gifts: evaluatedGifts.filter((g) => g.exp === 180),
      },
      {
        tierKey: "super_sr",
        title: "特大好物・通常ギフト (+80 EXP)",
        badgeCls: "bg-pink-600 text-white",
        cardBgCls: "border-pink-200 bg-pink-50/40",
        gifts: evaluatedGifts.filter((g) => g.exp === 80),
      },
      {
        tierKey: "great_sr",
        title: "大好物・通常ギフト (+60 EXP)",
        badgeCls: "bg-amber-500 text-white",
        cardBgCls: "border-amber-200 bg-amber-50/35",
        gifts: evaluatedGifts.filter((g) => g.exp === 60),
      },
      {
        tierKey: "good_sr",
        title: "小好物・通常ギフト (+40 EXP)",
        badgeCls: "bg-sky-500 text-white",
        cardBgCls: "border-sky-200 bg-sky-50/35",
        gifts: evaluatedGifts.filter((g) => g.exp === 40),
      },
      {
        tierKey: "normal_all",
        title: "通常 (+120 / +20 EXP)",
        badgeCls: "bg-slate-500 text-white",
        cardBgCls: "border-slate-200 bg-slate-50/40",
        isNormalGroup: true,
        gifts: evaluatedGifts.filter((g) => g.exp === 120 || g.exp === 20),
      },
    ];
    return groups.filter((grp) => grp.gifts.length > 0);
  }, [evaluatedGifts]);

  // Process uploaded / pasted image files for OCR
  const handleProcessFiles = useCallback(
    async (files: FileList | File[]) => {
      if (!catalog) return;
      const imageFiles = Array.from(files).filter((f) =>
        f.type.startsWith("image/")
      );
      if (imageFiles.length === 0) return;

      setShowOcrPanel(true);
      setOcrApplyNotice("");

      const loaded: UploadedScreenshotItem[] = [];
      for (let i = 0; i < imageFiles.length; i++) {
        const f = imageFiles[i];
        try {
          const { canvas, dataUrl, width, height } = await loadImageCanvasFromFile(f);
          const grid = autoDetectGiftGrid(canvas);
          loaded.push({
            id: `ocr_${Date.now()}_${i}`,
            name: f.name || `スクリーンショット ${i + 1}`,
            dataUrl,
            width,
            height,
            grid,
            tiles: [],
            canvas,
          });
        } catch {
          // Skip invalid image
        }
      }
      if (loaded.length === 0) return;

      setOcrItems((prev) => {
        const startIdx = prev.length;
        setActiveOcrIdx(startIdx);
        return [...prev, ...loaded];
      });

      for (const item of loaded) {
        setOcrProgress({
          running: true,
          done: 0,
          total: item.grid.cols * item.grid.rows,
          phase: `${item.name} を解析中...`,
        });
        const tiles = await analyzeGiftScreenshot(
          item.canvas,
          item.grid,
          catalog,
          (done, total, phase) => {
            setOcrProgress({ running: true, done, total, phase });
          }
        );
        setOcrItems((prev) =>
          prev.map((it) => (it.id === item.id ? { ...it, tiles } : it))
        );
      }

      setOcrProgress({ running: false, done: 0, total: 0, phase: "" });
    },
    [catalog]
  );

  // Support Ctrl+V paste when OCR panel is open
  useEffect(() => {
    if (!showOcrPanel) return;
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      const files = e.clipboardData?.files;
      if (files && files.length > 0) {
        e.preventDefault();
        void handleProcessFiles(files);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [showOcrPanel, handleProcessFiles]);

  const activeOcrItem = ocrItems[activeOcrIdx] || null;

  const updateActiveOcrGrid = (patch: Partial<DetectedGridBounds>) => {
    if (!activeOcrItem) return;
    setOcrItems((prev) =>
      prev.map((it, i) =>
        i === activeOcrIdx ? { ...it, grid: { ...it.grid, ...patch } } : it
      )
    );
  };

  const reanalyzeActiveOcr = async () => {
    if (!activeOcrItem || !catalog) return;
    setOcrProgress({
      running: true,
      done: 0,
      total: activeOcrItem.grid.cols * activeOcrItem.grid.rows,
      phase: "調整した範囲で再解析中...",
    });
    const tiles = await analyzeGiftScreenshot(
      activeOcrItem.canvas,
      activeOcrItem.grid,
      catalog,
      (done, total, phase) => {
        setOcrProgress({ running: true, done, total, phase });
      }
    );
    setOcrItems((prev) =>
      prev.map((it, i) => (i === activeOcrIdx ? { ...it, tiles } : it))
    );
    setOcrProgress({ running: false, done: 0, total: 0, phase: "" });
  };

  const applyOcrResults = (mode: "replace" | "add") => {
    const aggregated: Record<number, number> = {};
    for (const item of ocrItems) {
      for (const tile of item.tiles) {
        if (tile.excluded || tile.quantity <= 0) continue;
        aggregated[tile.matchedItemId] =
          (aggregated[tile.matchedItemId] || 0) + tile.quantity;
      }
    }
    const kindCount = Object.keys(aggregated).length;
    if (kindCount === 0) return;

    if (mode === "replace") {
      setInventory(aggregated);
      setOcrApplyNotice(`${kindCount}種類のアイテム所持数を上書き反映しました`);
    } else {
      setInventory((prev) => {
        const next = { ...prev };
        for (const [idStr, qty] of Object.entries(aggregated)) {
          const id = Number(idStr);
          next[id] = Math.min(99999, (next[id] || 0) + qty);
        }
        return next;
      });
      setOcrApplyNotice(`${kindCount}種類のアイテム所持数を現在の入力へ加算しました`);
    }
    setTimeout(() => setOcrApplyNotice(""), 4000);
  };

  const curRankNeed = getBondExpToNext(currentRank);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200/80 p-10 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-rose-500" />
        <span>好感度・贈り物データを読み込み中...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* SECTION A: Student Selector + Rank Setup + Live Bond Simulation Result */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Student Picker & Rank Settings */}
        <section className="lg:col-span-6 bg-white rounded-2xl border border-rose-200/80 p-4 shadow-2xs space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
              <Users className="w-4 h-4 text-rose-500" />
              生徒・目標ランク設定
            </h2>
            {selectedStudent && (
              <Link
                href={`/students?id=${selectedStudent.id}`}
                className="text-xs font-bold text-[#0284c7] hover:underline inline-flex items-center gap-0.5"
              >
                <span>{selectedStudent.name}の詳細を開く</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>

          {/* Selected Student Badge */}
          {selectedStudent && (
            <div className="flex items-center gap-3 rounded-xl border border-rose-100 bg-rose-50/40 px-3 py-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={toR2AssetUrl(
                  `https://schaledb.com/images/student/icon/${selectedStudent.id}.webp`
                )}
                alt={selectedStudent.name}
                className="w-11 h-11 rounded-xl object-cover bg-white border border-rose-200 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-black text-slate-800 truncate">
                  {selectedStudent.name}
                </div>
                <div className="text-[11px] font-bold text-slate-500 truncate">
                  {selectedStudent.school} ・ {selectedStudent.club}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowOcrPanel((v) => !v)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1.5 border transition cursor-pointer shrink-0 ${
                  showOcrPanel
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-white hover:bg-indigo-50 text-indigo-700 border-indigo-200"
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>画像から一括読込</span>
              </button>
            </div>
          )}

          {/* Student Search & Strip */}
          <div className="space-y-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                placeholder="生徒名・ひらがな・学園・部活で検索..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-rose-400 outline-none text-xs"
              />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {filteredStudents.slice(0, 80).map((st) => {
                const active = st.id === (selectedStudent?.id || selectedStudentId);
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStudentId(st.id)}
                    className={`shrink-0 flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full border text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? "bg-rose-500 text-white border-rose-500 shadow-2xs"
                        : "bg-slate-50 hover:bg-rose-50 text-slate-700 border-slate-200"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={toR2AssetUrl(
                        `https://schaledb.com/images/student/icon/${st.id}.webp`
                      )}
                      alt={st.name}
                      loading="lazy"
                      className="w-5 h-5 rounded-full object-cover bg-white"
                    />
                    <span>{st.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bond Rank & EXP Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-bold text-slate-600 text-[11px]">
                現在の絆ランク (1〜100)
              </span>
              <input
                type="number"
                min={1}
                max={BOND_MAX_RANK}
                value={currentRank}
                onChange={(e) => {
                  const next = clampBondRank(Number(e.target.value) || 1);
                  setCurrentRank(next);
                  const need = getBondExpToNext(next);
                  if (need === 0) setCurrentExpInRank(0);
                  else if (currentExpInRank >= need) setCurrentExpInRank(need - 1);
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-rose-400 outline-none font-black text-slate-800"
              />
            </label>

            <div className="flex flex-col gap-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-600 text-[11px]">
                  現在ゲージEXP {curRankNeed > 0 ? `(/${curRankNeed})` : "(MAX)"}
                </span>
                {curRankNeed > 0 && (
                  <span className="text-[10px] font-mono text-slate-400">
                    {Math.round((sim.startExpInRank / curRankNeed) * 100)}%
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={Math.max(0, curRankNeed - 1)}
                  disabled={curRankNeed <= 0}
                  value={curRankNeed <= 0 ? 0 : currentExpInRank}
                  onChange={(e) =>
                    setCurrentExpInRank(
                      Math.max(
                        0,
                        Math.min(
                          Math.max(0, curRankNeed - 1),
                          Math.floor(Number(e.target.value) || 0)
                        )
                      )
                    )
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-rose-400 outline-none font-bold text-slate-800 disabled:opacity-50"
                />
                {curRankNeed > 0 && (
                  <button
                    type="button"
                    onClick={() => setCurrentExpInRank(Math.floor(curRankNeed * 0.5))}
                    className="px-1.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-rose-50 text-[10px] font-bold text-slate-600 shrink-0 cursor-pointer"
                    title="ゲージ半分を入力"
                  >
                    50%
                  </button>
                )}
              </div>
            </div>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-bold text-slate-600 text-[11px]">
                目標絆ランク (1〜100)
              </span>
              <input
                type="number"
                min={1}
                max={BOND_MAX_RANK}
                value={targetRank}
                onChange={(e) =>
                  setTargetRank(clampBondRank(Number(e.target.value) || 1))
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-rose-400 outline-none font-black text-rose-700"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10.5px] font-bold text-slate-400">目標クイック:</span>
            {[
              { r: 20, label: "20 (メモロビ・愛用品)" },
              { r: 25, label: "25" },
              { r: 30, label: "30" },
              { r: 50, label: "50 (ステ上限)" },
              { r: 100, label: "100 (MAX)" },
            ].map((p) => (
              <button
                key={p.r}
                type="button"
                onClick={() => setTargetRank(p.r)}
                className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border transition cursor-pointer ${
                  targetRank === p.r
                    ? "bg-rose-600 text-white border-rose-600"
                    : "bg-slate-50 hover:bg-rose-50 text-slate-600 border-slate-200"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </section>

        {/* Right: Live Result Summary & Required Gift Table */}
        <section className="lg:col-span-6 bg-white rounded-2xl border border-rose-200/80 p-4 shadow-2xs space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
              <Heart className="w-4 h-4 text-rose-500 fill-rose-500" />
              絆ランク計算結果
            </h2>
            <div className="flex items-center gap-2">
              {expBreakdown.totalItemsUsed > 0 && (
                <button
                  type="button"
                  onClick={() => setInventory({})}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 text-[10.5px] font-bold transition cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>個数リセット</span>
                </button>
              )}
            </div>
          </div>

          {/* Big Result Banner */}
          <div className="rounded-xl bg-gradient-to-r from-rose-50 via-pink-50/70 to-white border border-rose-200/80 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="text-xs font-black text-slate-500">到達ランク</span>
                <span className="text-lg font-black text-slate-600">
                  {sim.startRank}
                </span>
                <span className="text-sm font-black text-rose-400">→</span>
                <span className="text-3xl font-black text-rose-600 tracking-tight">
                  {sim.resultRank}
                </span>
                {sim.rankGain > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-xs font-black">
                    +{sim.rankGain} UP!
                  </span>
                )}
              </div>

              <div className="text-right">
                <div className="text-sm font-black text-[#163a63]">
                  +{expBreakdown.totalAddedExp.toLocaleString()} EXP
                </div>
                <div className="text-[10.5px] font-bold text-slate-500">
                  所持贈り物 {expBreakdown.totalItemsUsed.toLocaleString()} 個投入
                </div>
              </div>
            </div>

            {/* Gauge Progress Bar */}
            <div className="space-y-1">
              <div className="w-full h-2.5 rounded-full bg-rose-100 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 to-pink-500 transition-all duration-300"
                  style={{ width: `${sim.progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-500">
                <span>
                  {sim.resultRank >= BOND_MAX_RANK
                    ? "絆ランク上限 (100) 到達"
                    : `次ランク(${sim.resultRank + 1})まで ${sim.expInResultRank.toLocaleString()} / ${sim.nextRankNeed.toLocaleString()} EXP (${sim.progressPct}%)`}
                </span>
                {sim.targetReached ? (
                  <span className="text-emerald-700 font-black">
                    目標Rank {sim.targetRank} 達成
                    {sim.expSurplus > 0 ? ` (+${sim.expSurplus.toLocaleString()} EXP余裕)` : ""}
                  </span>
                ) : (
                  <span className="text-rose-700 font-black">
                    目標Rank {sim.targetRank} まであと{" "}
                    {sim.remainingExpToTarget.toLocaleString()} EXP
                  </span>
                )}
              </div>
            </div>

            {/* Breakdown Pills */}
            {expBreakdown.totalAddedExp > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5 text-[10px] font-bold">
                {expBreakdown.normalGiftExp > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-white border border-amber-200 text-amber-800">
                    SR贈り物: +{expBreakdown.normalGiftExp.toLocaleString()}
                  </span>
                )}
                {expBreakdown.ssrGiftExp > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-white border border-rose-200 text-rose-700">
                    高級・花束: +{expBreakdown.ssrGiftExp.toLocaleString()}
                  </span>
                )}
                {expBreakdown.choiceBoxExp > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-800">
                    選択BOX: +{expBreakdown.choiceBoxExp.toLocaleString()}
                  </span>
                )}
                {expBreakdown.randomBoxExp > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700">
                    ランダムBOX(最低保証): +{expBreakdown.randomBoxExp.toLocaleString()}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Cheat Sheet for Target Rank */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-black text-slate-600 flex items-center justify-between">
              <span>
                {requiredReferenceRows.isShortfall
                  ? `目標 Rank ${sim.targetRank} までの不足分 (${requiredReferenceRows.expGap.toLocaleString()} EXP) 必要個数目安`
                  : `Rank ${sim.startRank} → 目標 Rank ${sim.targetRank} (${requiredReferenceRows.expGap.toLocaleString()} EXP) 必要個数目安`}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {requiredReferenceRows.rows.map((row) => (
                <div
                  key={row.label}
                  className={`px-2.5 py-1.5 rounded-xl border text-[10.5px] flex items-center justify-between gap-1 ${row.color}`}
                >
                  <span className="font-bold truncate">{row.label}</span>
                  <span className="font-black shrink-0">{row.count.toLocaleString()}個</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* SECTION B: Screenshot Upload + Auto Grid + Icon Match + Quantity OCR Panel */}
      {showOcrPanel && (
        <section className="bg-white rounded-2xl border-2 border-indigo-200 p-4 shadow-2xs space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-indigo-600" />
                贈り物一覧スクリーンショット一括読込（クライアント OCR・無料処理）
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                ゲーム内の贈り物一覧やアイテム持ち物画面のスクショを選択／ドロップ／<kbd className="px-1 py-0.5 bg-slate-100 rounded border border-slate-200 text-[10px]">Ctrl+V</kbd> 貼付すると、アイコン判定＋所持数（×N）を読み取ります。
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowOcrPanel(false)}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
            >
              閉じる
            </button>
          </div>

          {/* Dropzone & Paste Trigger */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files?.length) {
                void handleProcessFiles(e.dataTransfer.files);
              }
            }}
            className="rounded-xl border-2 border-dashed border-indigo-300 bg-indigo-50/40 hover:bg-indigo-50/80 transition p-4 flex flex-col sm:flex-row items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 text-xs text-slate-700">
              <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                <ImagePlus className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <div className="font-black text-slate-800">
                  スクショをドロップ、または複数ページまとめて選択
                </div>
                <div className="text-[11px] text-slate-500 flex items-center gap-1">
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  クリップボード画像をそのまま Ctrl+V で貼り付けも可能です
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleProcessFiles(e.target.files);
                    e.target.value = "";
                  }
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>画像を選択</span>
              </button>
              {ocrItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setOcrItems([]);
                    setActiveOcrIdx(0);
                  }}
                  className="px-2.5 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>クリア</span>
                </button>
              )}
            </div>
          </div>

          {ocrProgress.running && (
            <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3 py-2 flex items-center gap-2.5 text-xs font-bold text-indigo-800">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{ocrProgress.phase}</span>
            </div>
          )}

          {ocrItems.length > 0 && activeOcrItem && (
            <div className="space-y-3">
              {/* Multi-screenshot switcher tabs */}
              {ocrItems.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {ocrItems.map((it, i) => (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => setActiveOcrIdx(i)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        i === activeOcrIdx
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50"
                      }`}
                    >
                      画像{i + 1}: {it.name} ({it.tiles.filter((t) => !t.excluded).length}件)
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* Visual Grid Overlay + Calibration Sliders */}
                <div className="lg:col-span-5 space-y-2">
                  <div className="relative rounded-xl overflow-hidden border border-slate-300 bg-slate-900">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeOcrItem.dataUrl}
                      alt={activeOcrItem.name}
                      className="w-full h-auto block"
                    />
                    {/* Green Grid Overlay */}
                    <div
                      className="absolute pointer-events-none border-2 border-emerald-400 bg-emerald-400/10 grid"
                      style={{
                        left: `${activeOcrItem.grid.left * 100}%`,
                        top: `${activeOcrItem.grid.top * 100}%`,
                        width: `${activeOcrItem.grid.width * 100}%`,
                        height: `${activeOcrItem.grid.height * 100}%`,
                        gridTemplateColumns: `repeat(${activeOcrItem.grid.cols}, minmax(0, 1fr))`,
                        gridTemplateRows: `repeat(${activeOcrItem.grid.rows}, minmax(0, 1fr))`,
                      }}
                    >
                      {Array.from({
                        length: activeOcrItem.grid.cols * activeOcrItem.grid.rows,
                      }).map((_, cellIdx) => (
                        <div
                          key={cellIdx}
                          className="border border-emerald-400/60"
                        />
                      ))}
                    </div>
                  </div>

                  {/* Calibration Controls */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-2 text-[11px]">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex items-center justify-between gap-1 font-bold text-slate-700">
                        <span>列数:</span>
                        <input
                          type="number"
                          min={1}
                          max={12}
                          value={activeOcrItem.grid.cols}
                          onChange={(e) =>
                            updateActiveOcrGrid({
                              cols: Math.min(12, Math.max(1, Number(e.target.value) || 1)),
                            })
                          }
                          className="w-14 px-2 py-0.5 rounded border border-slate-300 bg-white text-center font-black"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-1 font-bold text-slate-700">
                        <span>行数:</span>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={activeOcrItem.grid.rows}
                          onChange={(e) =>
                            updateActiveOcrGrid({
                              rows: Math.min(10, Math.max(1, Number(e.target.value) || 1)),
                            })
                          }
                          className="w-14 px-2 py-0.5 rounded border border-slate-300 bg-white text-center font-black"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                      <label className="flex items-center gap-1.5 text-[10px] font-bold text-slate-600">
                        <span className="w-6">左端</span>
                        <input
                          type="range"
                          min={0}
                          max={0.6}
                          step={0.005}
                          value={activeOcrItem.grid.left}
                          onChange={(e) =>
                            updateActiveOcrGrid({ left: Number(e.target.value) })
                          }
                          className="flex-1 accent-emerald-600"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-[10px] font-bold text-slate-600">
                        <span className="w-6">上端</span>
                        <input
                          type="range"
                          min={0}
                          max={0.6}
                          step={0.005}
                          value={activeOcrItem.grid.top}
                          onChange={(e) =>
                            updateActiveOcrGrid({ top: Number(e.target.value) })
                          }
                          className="flex-1 accent-emerald-600"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-[10px] font-bold text-slate-600">
                        <span className="w-6">横幅</span>
                        <input
                          type="range"
                          min={0.2}
                          max={1}
                          step={0.005}
                          value={activeOcrItem.grid.width}
                          onChange={(e) =>
                            updateActiveOcrGrid({ width: Number(e.target.value) })
                          }
                          className="flex-1 accent-emerald-600"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-[10px] font-bold text-slate-600">
                        <span className="w-6">高さ</span>
                        <input
                          type="range"
                          min={0.15}
                          max={1}
                          step={0.005}
                          value={activeOcrItem.grid.height}
                          onChange={(e) =>
                            updateActiveOcrGrid({ height: Number(e.target.value) })
                          }
                          className="flex-1 accent-emerald-600"
                        />
                      </label>
                    </div>

                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        disabled={ocrProgress.running}
                        onClick={() => void reanalyzeActiveOcr()}
                        className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>この範囲で再解析</span>
                      </button>
                      <button
                        type="button"
                        disabled={ocrProgress.running}
                        onClick={() => {
                          updateActiveOcrGrid(autoDetectGiftGrid(activeOcrItem.canvas));
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-[10.5px] font-bold cursor-pointer"
                      >
                        枠自動再検出
                      </button>
                    </div>
                  </div>
                </div>

                {/* Recognized Tile Edit List */}
                <div className="lg:col-span-7 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-700">
                      認識結果の確認・微調整 ({activeOcrItem.tiles.filter((t) => !t.excluded).length} / {activeOcrItem.tiles.length} タイル有効)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyOcrResults("replace")}
                        className="px-3 py-1.5 rounded-xl bg-[#00aeef] hover:bg-[#0284c7] text-white text-[11px] font-black shadow-2xs cursor-pointer"
                      >
                        上書き反映
                      </button>
                      <button
                        type="button"
                        onClick={() => applyOcrResults("add")}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black shadow-2xs cursor-pointer"
                      >
                        加算反映
                      </button>
                    </div>
                  </div>

                  {ocrApplyNotice && (
                    <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-bold text-emerald-700">
                      ✓ {ocrApplyNotice}
                    </div>
                  )}

                  <div className="max-h-[360px] overflow-y-auto space-y-1.5 pr-1">
                    {activeOcrItem.tiles.length === 0 ? (
                      <div className="text-xs text-slate-400 font-bold py-8 text-center">
                        緑の枠をカードの並びに合わせ、「この範囲で再解析」を押してください
                      </div>
                    ) : (
                      activeOcrItem.tiles.map((tile, tIdx) => {
                        const matched = itemInfoMap.get(tile.matchedItemId);
                        const candidateIds = new Set(tile.topCandidates.map((c) => c.itemId));
                        return (
                          <div
                            key={tile.tileKey}
                            className={`flex items-center gap-2 rounded-xl border p-1.5 text-xs transition ${
                              tile.excluded
                                ? "bg-slate-100/70 border-slate-200 opacity-50"
                                : tile.quantityUncertain || tile.confidence < 60
                                ? "bg-amber-50/50 border-amber-300"
                                : "bg-white border-slate-200"
                            }`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={tile.cropDataUrl}
                              alt=""
                              className="w-9 h-10 rounded object-cover border border-slate-200 shrink-0"
                            />
                            {matched && (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={toR2AssetUrl(
                                  `https://schaledb.com/images/item/icon/${matched.icon}.webp`
                                )}
                                alt={matched.name}
                                className="w-8 h-8 rounded object-contain bg-slate-50 border border-slate-200 shrink-0"
                              />
                            )}
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <select
                                value={tile.matchedItemId}
                                onChange={(e) => {
                                  const nextId = Number(e.target.value);
                                  setOcrItems((prev) =>
                                    prev.map((it, i) =>
                                      i === activeOcrIdx
                                        ? {
                                            ...it,
                                            tiles: it.tiles.map((tl, ti) =>
                                              ti === tIdx
                                                ? { ...tl, matchedItemId: nextId }
                                                : tl
                                            ),
                                          }
                                        : it
                                    )
                                  );
                                }}
                                className="w-full px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-800 outline-none focus:border-indigo-400"
                              >
                                <optgroup label="一致候補 (Top 3)">
                                  {tile.topCandidates.map((cand) => {
                                    const info = itemInfoMap.get(cand.itemId);
                                    if (!info) return null;
                                    return (
                                      <option key={`cand_${cand.itemId}`} value={cand.itemId}>
                                        {info.name}
                                      </option>
                                    );
                                  })}
                                </optgroup>
                                <optgroup label="すべての贈り物・ボックス">
                                  {allSelectableItems
                                    .filter((it) => !candidateIds.has(it.id))
                                    .map((it) => (
                                      <option key={`all_${it.id}`} value={it.id}>
                                        {it.name}
                                      </option>
                                    ))}
                                </optgroup>
                              </select>
                              <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400">
                                <span>一致度 {tile.confidence}%</span>
                                {tile.quantityUncertain && (
                                  <span className="text-amber-600">
                                    ※個数要確認
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <span className="text-[11px] font-bold text-slate-400">×</span>
                              <input
                                type="number"
                                min={0}
                                max={9999}
                                value={tile.quantity}
                                onChange={(e) => {
                                  const q = Math.max(0, Math.floor(Number(e.target.value) || 0));
                                  setOcrItems((prev) =>
                                    prev.map((it, i) =>
                                      i === activeOcrIdx
                                        ? {
                                            ...it,
                                            tiles: it.tiles.map((tl, ti) =>
                                              ti === tIdx
                                                ? { ...tl, quantity: q, quantityUncertain: false }
                                                : tl
                                            ),
                                          }
                                        : it
                                    )
                                  );
                                }}
                                className={`w-14 px-1.5 py-1 rounded-lg border text-center text-xs font-black outline-none ${
                                  tile.quantityUncertain
                                    ? "border-amber-400 bg-amber-50 text-amber-800"
                                    : "border-slate-200 bg-slate-50 text-slate-800"
                                }`}
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setOcrItems((prev) =>
                                    prev.map((it, i) =>
                                      i === activeOcrIdx
                                        ? {
                                            ...it,
                                            tiles: it.tiles.map((tl, ti) =>
                                              ti === tIdx ? { ...tl, excluded: !tl.excluded } : tl
                                            ),
                                          }
                                        : it
                                    )
                                  )
                                }
                                title={tile.excluded ? "対象に戻す" : "このタイルを除外"}
                                className={`p-1.5 rounded-lg border text-xs cursor-pointer ${
                                  tile.excluded
                                    ? "bg-white border-slate-300 text-slate-700"
                                    : "bg-slate-50 border-slate-200 text-slate-400 hover:text-rose-600"
                                }`}
                              >
                                <EyeOff className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* SECTION C: Gift Boxes + Student Affinity Gift List */}
      {/* 1. Gift Boxes Card */}
      <section className="bg-white rounded-2xl border border-emerald-200/80 p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
            <Package className="w-4 h-4 text-emerald-600" />
            贈り物選択ボックス ＆ ランダムボックス
          </h3>
          <span className="text-[11px] font-bold text-slate-500">
            選択BOXは最大好感度へ交換前提 ／ ランダムBOXはハズレ最低保証で計算
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {evaluatedBoxes.map((box) => {
            const count = inventory[box.id] || 0;
            const isChoice = box.boxKind === "sr_choice";
            return (
              <div
                key={box.id}
                className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 transition ${
                  count > 0
                    ? "border-emerald-400 bg-emerald-50/45 shadow-2xs"
                    : "border-slate-200 bg-slate-50/40"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={toR2AssetUrl(
                      `https://schaledb.com/images/item/icon/${box.icon}.webp`
                    )}
                    alt={box.name}
                    className="w-11 h-11 rounded-xl object-contain bg-white border border-slate-200 p-0.5 shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-black text-slate-800 truncate">
                        {box.name}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-black shrink-0 ${
                          isChoice
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-600 text-white"
                        }`}
                      >
                        +{box.exp} EXP
                      </span>
                    </div>
                    <div className="text-[10.5px] font-bold text-slate-500">
                      {box.note}
                    </div>
                    {isChoice && box.bestGift && (
                      <div className="flex items-center gap-1 text-[10px] font-black text-emerald-700 pt-0.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={toR2AssetUrl(
                            `https://schaledb.com/images/item/icon/${box.bestGift.icon}.webp`
                          )}
                          alt=""
                          className="w-4 h-4 rounded object-contain bg-white border border-emerald-200"
                        />
                        <span className="truncate">
                          交換先: {box.bestGift.name} (+{box.bestGift.exp})
                        </span>
                      </div>
                    )}
                    {!isChoice && (
                      <div className="text-[10px] text-slate-400 font-semibold">
                        確率期待値参考: 約{box.expectedAvgExp} EXP/個
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setItemCount(box.id, count - 1)}
                    className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-black text-slate-700 cursor-pointer"
                  >
                    -1
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={99999}
                    value={count}
                    onChange={(e) => setItemCount(box.id, Number(e.target.value))}
                    className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-slate-200 bg-white text-center text-xs font-black text-slate-800 outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setItemCount(box.id, count + 1)}
                    className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:bg-emerald-50 text-xs font-black text-emerald-700 cursor-pointer"
                  >
                    +1
                  </button>
                  <button
                    type="button"
                    onClick={() => setItemCount(box.id, count + 10)}
                    className="px-2 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-xs font-black text-emerald-800 cursor-pointer"
                  >
                    +10
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Student Affinity Gifts List by Tier */}
      <section className="bg-white rounded-2xl border border-sky-200/80 p-4 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
            <Gift className="w-4 h-4 text-rose-500" />
            {selectedStudent?.name || "生徒"} の贈り物好感度一覧（全52種）
          </h3>
          <span className="text-[11px] font-bold text-slate-500">
            入力した個数は生徒を切り替えても保持されます
          </span>
        </div>

        <div className="space-y-4">
          {giftTierGroups.map((group) => {
            const visibleGifts =
              group.isNormalGroup && !showAllNormalGifts
                ? group.gifts.filter((g) => (inventory[g.id] || 0) > 0)
                : group.gifts;
            const hiddenNormalCount =
              group.isNormalGroup && !showAllNormalGifts
                ? group.gifts.length - visibleGifts.length
                : 0;

            return (
              <div key={group.tierKey} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-black ${group.badgeCls}`}
                    >
                      {group.title}
                    </span>
                    <span className="text-[11px] font-bold text-slate-400">
                      {group.gifts.length}種
                    </span>
                  </div>

                  {group.isNormalGroup && (
                    <button
                      type="button"
                      onClick={() => setShowAllNormalGifts((v) => !v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer"
                    >
                      {showAllNormalGifts ? (
                        <>
                          <ChevronUp className="w-3.5 h-3.5" />
                          <span>所持分のみ表示へ折りたたむ</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3.5 h-3.5" />
                          <span>通常贈り物すべて表示（残り{hiddenNormalCount}種）</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {visibleGifts.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 px-3 py-2.5 text-[11px] font-semibold text-slate-400">
                    通常の贈り物は所持数0個のため折りたたまれています（「すべて表示」または画像OCRで入力できます）
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {visibleGifts.map((gift) => {
                      const count = inventory[gift.id] || 0;
                      return (
                        <div
                          key={gift.id}
                          className={`rounded-xl border p-2.5 flex flex-col justify-between gap-2 transition ${
                            count > 0
                              ? "border-rose-400 bg-rose-50/50 ring-1 ring-rose-300/60"
                              : group.cardBgCls
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={toR2AssetUrl(
                                `https://schaledb.com/images/item/icon/${gift.icon}.webp`
                              )}
                              alt={gift.name}
                              loading="lazy"
                              className="w-10 h-10 rounded-lg object-contain bg-white border border-slate-200 p-0.5 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-black text-slate-800 truncate">
                                {gift.name}
                              </div>
                              <div className="flex flex-wrap items-center gap-1 mt-0.5">
                                <span
                                  className={`px-1.5 py-0 rounded text-[9.5px] font-black ${
                                    gift.rarity === "SSR"
                                      ? "bg-pink-100 text-pink-700"
                                      : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  {gift.rarity}
                                </span>
                                <span className="text-[10.5px] font-black text-rose-600">
                                  +{gift.exp} EXP
                                </span>
                                {!gift.craftable && (
                                  <span className="px-1 rounded bg-purple-100 text-purple-700 text-[9px] font-bold">
                                    特別・製造不可
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setItemCount(gift.id, count - 1)}
                              className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-black text-slate-700 cursor-pointer"
                            >
                              -1
                            </button>
                            <input
                              type="number"
                              min={0}
                              max={99999}
                              value={count}
                              onChange={(e) =>
                                setItemCount(gift.id, Number(e.target.value))
                              }
                              className="flex-1 min-w-0 px-1.5 py-0.5 rounded-lg border border-slate-200 bg-white text-center text-xs font-black text-slate-800 outline-none focus:border-rose-400"
                            />
                            <button
                              type="button"
                              onClick={() => setItemCount(gift.id, count + 1)}
                              className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 hover:bg-rose-50 text-[11px] font-black text-rose-700 cursor-pointer"
                            >
                              +1
                            </button>
                            <button
                              type="button"
                              onClick={() => setItemCount(gift.id, count + 10)}
                              className="px-2 py-0.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-[11px] font-black text-rose-800 cursor-pointer"
                            >
                              +10
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-400 pb-4">
        <Sparkles className="w-3.5 h-3.5 text-rose-400" />
        <span>
          絆ランク1〜100必要経験値・生徒好感度タグ（通常/固有/花束）対応済み
        </span>
      </div>
    </div>
  );
}

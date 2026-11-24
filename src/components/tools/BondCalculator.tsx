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
  mergeRecognizedScreenshots,
  type DetectedGridBounds,
  type RecognizedGiftTile,
} from "@/lib/giftScreenshotOcr";
import {
  ArrowUpDown,
  Camera,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardPaste,
  EyeOff,
  Gift,
  Heart,
  ImagePlus,
  Layers,
  Loader2,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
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

const MAIN_SCHOOL_ORDER = [
  "トリニティ",
  "ゲヘナ",
  "ミレニアム",
  "アビドス",
  "百鬼夜行",
  "山海経",
  "レッドウィンター",
  "ヴァルキューレ",
  "アリウス",
  "SRT",
  "シャーレ",
];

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

  // Student DB-style sidebar filters
  const [studentQuery, setStudentQuery] = useState("");
  const [schoolFilter, setSchoolFilter] = useState<string>("ALL");
  const [studentSort, setStudentSort] = useState<"default" | "name">("default");
  const [mobileStudentListOpen, setMobileStudentListOpen] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState<number>(
    initialStudentId || 10005
  );

  const [currentRank, setCurrentRank] = useState<number>(1);
  const [currentExpInRank, setCurrentExpInRank] = useState<number>(0);
  const [targetRank, setTargetRank] = useState<number>(50);
  const [currentRankText, setCurrentRankText] = useState<string>("1");
  const [currentExpText, setCurrentExpText] = useState<string>("0");
  const [targetRankText, setTargetRankText] = useState<string>("50");

  const [inventory, setInventory] = useState<Record<number, number>>(() =>
    loadSavedInventory()
  );
  const [showAllNormalGifts, setShowAllNormalGifts] = useState<boolean>(false);
  const [showRequiredCounts, setShowRequiredCounts] = useState<boolean>(false);

  // Screenshot OCR panel state
  const [showOcrPanel, setShowOcrPanel] = useState<boolean>(false);
  const [ocrSubView, setOcrSubView] = useState<"merged" | "perImage">("merged");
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

  const schoolOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of students) {
      if (!s.school) continue;
      counts.set(s.school, (counts.get(s.school) || 0) + 1);
    }
    return [...counts.keys()].sort((a, b) => {
      const ia = MAIN_SCHOOL_ORDER.indexOf(a);
      const ib = MAIN_SCHOOL_ORDER.indexOf(b);
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      return a.localeCompare(b, "ja");
    });
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim();
    const list = students.filter((st) => {
      if (schoolFilter !== "ALL" && st.school !== schoolFilter) return false;
      if (q && !includesHiragana(`${st.name} ${st.fullRuby} ${st.school} ${st.club}`, q)) {
        return false;
      }
      return true;
    });
    if (studentSort === "name") {
      return [...list].sort((a, b) =>
        (a.fullRuby || a.name).localeCompare(b.fullRuby || b.name, "ja")
      );
    }
    return list;
  }, [students, studentQuery, schoolFilter, studentSort]);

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
      { id: number; name: string; rarity: "SR" | "SSR"; icon: string; exp: number }
    >();
    for (const g of evaluatedGifts) {
      map.set(g.id, {
        id: g.id,
        name: g.name,
        rarity: g.rarity,
        icon: g.icon,
        exp: g.exp,
      });
    }
    for (const b of evaluatedBoxes) {
      map.set(b.id, {
        id: b.id,
        name: b.name,
        rarity: b.rarity,
        icon: b.icon,
        exp: b.exp,
      });
    }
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

  // Deduplicated merged view across all uploaded screenshots
  const mergedOcr = useMemo(
    () => mergeRecognizedScreenshots(ocrItems),
    [ocrItems]
  );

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

  const buildRequiredGiftCards = useMemo(
    () => (expGap: number) => {
      const hasSuperSr = evaluatedGifts.some(
        (g) => g.rarity === "SR" && g.exp >= 80
      );
      const defs: {
        key: string;
        rarity: "SSR" | "SR";
        icon: string;
        exp: number;
        title: string;
      }[] = [
        {
          key: "ssr_240",
          rarity: "SSR",
          icon: "/images/bond/gift-favor-4.png",
          exp: 240,
          title: "SSR 大好物 (+240 EXP)",
        },
        {
          key: "ssr_180",
          rarity: "SSR",
          icon: "/images/bond/gift-favor-3.png",
          exp: 180,
          title: "SSR 中好物 (+180 EXP)",
        },
        {
          key: "ssr_120",
          rarity: "SSR",
          icon: "/images/bond/gift-favor-2.png",
          exp: 120,
          title: "SSR 通常 (+120 EXP)",
        },
        ...(hasSuperSr
          ? [
              {
                key: "sr_80",
                rarity: "SR" as const,
                icon: "/images/bond/gift-favor-4.png",
                exp: 80,
                title: "SR 特大好物 (+80 EXP)",
              },
            ]
          : []),
        {
          key: "sr_60",
          rarity: "SR",
          icon: "/images/bond/gift-favor-3.png",
          exp: 60,
          title: "SR 大好物 (+60 EXP)",
        },
        {
          key: "sr_40",
          rarity: "SR",
          icon: "/images/bond/gift-favor-2.png",
          exp: 40,
          title: "SR 小好物 (+40 EXP)",
        },
        {
          key: "sr_20",
          rarity: "SR",
          icon: "/images/bond/gift-favor-1.png",
          exp: 20,
          title: "SR 通常 (+20 EXP)",
        },
      ];
      return defs.map((t) => ({
        ...t,
        count: expGap > 0 ? Math.ceil(expGap / t.exp) : 0,
      }));
    },
    [evaluatedGifts]
  );

  const shortfallRequiredCards = useMemo(
    () => buildRequiredGiftCards(sim.remainingExpToTarget),
    [buildRequiredGiftCards, sim.remainingExpToTarget]
  );

  const totalTargetGap = Math.max(0, sim.targetTotalExp - sim.startTotalExp);
  const totalRequiredCards = useMemo(
    () => buildRequiredGiftCards(totalTargetGap),
    [buildRequiredGiftCards, totalTargetGap]
  );

  const renderRequiredGiftGrid = (
    cards: {
      key: string;
      rarity: "SSR" | "SR";
      icon: string;
      exp: number;
      title: string;
      count: number;
    }[]
  ) => {
    const ssrCards = cards.filter((c) => c.rarity === "SSR");
    const srCards = cards.filter((c) => c.rarity === "SR");
    const renderTile = (row: (typeof cards)[number]) => (
      <div
        key={row.key}
        title={row.title}
        className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl border shadow-2xs ${
          row.rarity === "SSR"
            ? "bg-gradient-to-br from-purple-100/95 via-fuchsia-100/80 to-pink-100/85 border-purple-300/90 text-purple-950"
            : "bg-gradient-to-br from-amber-100/95 via-yellow-100/85 to-orange-50/90 border-amber-300/90 text-amber-950"
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={row.icon}
            alt=""
            className="w-6 h-5 object-contain shrink-0"
          />
          <div className="flex items-center gap-1 min-w-0">
            <span
              className={`px-1 py-0.5 rounded text-[9px] font-black leading-none shrink-0 ${
                row.rarity === "SSR"
                  ? "bg-purple-600 text-white"
                  : "bg-amber-500 text-white"
              }`}
            >
              {row.rarity}
            </span>
            <span className="text-[10px] font-bold opacity-80 tabular-nums">
              +{row.exp}
            </span>
          </div>
        </div>
        <span className="text-xs sm:text-[13px] font-black tabular-nums shrink-0">
          {row.count.toLocaleString()}個
        </span>
      </div>
    );

    return (
      <div className="space-y-1.5">
        <div className="grid grid-cols-3 gap-1.5">
          {ssrCards.map(renderTile)}
        </div>
        <div
          className={`grid gap-1.5 ${
            srCards.length >= 4
              ? "grid-cols-2 sm:grid-cols-4"
              : "grid-cols-3"
          }`}
        >
          {srCards.map(renderTile)}
        </div>
      </div>
    );
  };

  const giftTierGroups = useMemo(() => {
    const groups: {
      tierKey: string;
      title: string;
      favorIcon: string;
      badgeCls: string;
      cardBgCls: string;
      isNormalGroup?: boolean;
      gifts: EvaluatedGift[];
    }[] = [
      {
        tierKey: "super_ssr",
        title: "大好物・高級 (+240 EXP)",
        favorIcon: "/images/bond/gift-favor-4.png",
        badgeCls: "bg-rose-600 text-white",
        cardBgCls: "border-rose-200 bg-rose-50/35",
        gifts: evaluatedGifts.filter((g) => g.exp >= 240),
      },
      {
        tierKey: "great_ssr",
        title: "中好物・高級 (+180 EXP)",
        favorIcon: "/images/bond/gift-favor-3.png",
        badgeCls: "bg-orange-500 text-white",
        cardBgCls: "border-orange-200 bg-orange-50/35",
        gifts: evaluatedGifts.filter((g) => g.exp === 180),
      },
      {
        tierKey: "super_sr",
        title: "特大好物・通常ギフト (+80 EXP)",
        favorIcon: "/images/bond/gift-favor-4.png",
        badgeCls: "bg-pink-600 text-white",
        cardBgCls: "border-pink-200 bg-pink-50/40",
        gifts: evaluatedGifts.filter((g) => g.exp === 80),
      },
      {
        tierKey: "great_sr",
        title: "大好物・通常ギフト (+60 EXP)",
        favorIcon: "/images/bond/gift-favor-3.png",
        badgeCls: "bg-amber-500 text-white",
        cardBgCls: "border-amber-200 bg-amber-50/35",
        gifts: evaluatedGifts.filter((g) => g.exp === 60),
      },
      {
        tierKey: "good_sr",
        title: "小好物・通常ギフト (+40 EXP)",
        favorIcon: "/images/bond/gift-favor-2.png",
        badgeCls: "bg-sky-500 text-white",
        cardBgCls: "border-sky-200 bg-sky-50/35",
        gifts: evaluatedGifts.filter((g) => g.exp === 40),
      },
      {
        tierKey: "normal_all",
        title: "通常 (+120 / +20 EXP)",
        favorIcon: "/images/bond/gift-favor-1.png",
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

      const knownDataUrls = new Set(ocrItems.map((it) => it.dataUrl));
      let skippedDuplicateCount = 0;

      const loaded: UploadedScreenshotItem[] = [];
      for (let i = 0; i < imageFiles.length; i++) {
        const f = imageFiles[i];
        try {
          const { canvas, dataUrl, width, height } = await loadImageCanvasFromFile(f);
          if (knownDataUrls.has(dataUrl)) {
            skippedDuplicateCount++;
            continue;
          }
          knownDataUrls.add(dataUrl);
          const grid = autoDetectGiftGrid(canvas);
          loaded.push({
            id: `ocr_${Date.now()}_${i}`,
            name: f.name || `画像 ${i + 1}`,
            dataUrl,
            width,
            height,
            grid,
            tiles: [],
            canvas,
          });
        } catch {
          // Skip unreadable image
        }
      }
      if (loaded.length === 0) {
        if (skippedDuplicateCount > 0) {
          setOcrApplyNotice("同じ画像がすでに読み込まれているためスキップしました");
        }
        return;
      }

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
      setOcrSubView("merged");
      if (skippedDuplicateCount > 0) {
        setOcrApplyNotice(
          `すでに読込済みの同一画像 ${skippedDuplicateCount}枚をスキップしました`
        );
      }
    },
    [catalog, ocrItems]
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

  // Update quantity or exclusion across all occurrences of an itemId cleanly (Single Source of Truth)
  const updateMergedItemQty = (itemId: number, qty: number) => {
    const safe = Math.min(9999, Math.max(0, Math.floor(qty || 0)));
    setOcrItems((prev) =>
      prev.map((sc) => ({
        ...sc,
        tiles: sc.tiles.map((tl) =>
          tl.matchedItemId === itemId
            ? { ...tl, quantity: safe, quantityUncertain: false }
            : tl
        ),
      }))
    );
  };

  const excludeMergedItem = (itemId: number) => {
    setOcrItems((prev) =>
      prev.map((sc) => ({
        ...sc,
        tiles: sc.tiles.map((tl) =>
          tl.matchedItemId === itemId ? { ...tl, excluded: true } : tl
        ),
      }))
    );
  };

  const applyMergedOcrResults = (mode: "replace" | "merge") => {
    const entries = mergedOcr.merged;
    if (entries.length === 0) return;

    const dedupMap: Record<number, number> = {};
    for (const m of entries) {
      if (m.quantity > 0) dedupMap[m.itemId] = m.quantity;
    }
    const kindCount = Object.keys(dedupMap).length;
    if (kindCount === 0) return;

    if (mode === "replace") {
      setInventory(dedupMap);
      setOcrApplyNotice(`${kindCount}種類の所持数に入れ替え反映しました`);
    } else {
      setInventory((prev) => ({ ...prev, ...dedupMap }));
      setOcrApplyNotice(`今の入力を残したまま ${kindCount}種類の所持数を反映しました`);
    }
    setTimeout(() => setOcrApplyNotice(""), 4500);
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* LEFT SIDEBAR: Student DB-Style Vertical Grid Picker */}
      <aside className="lg:col-span-4 bg-white rounded-2xl border border-rose-200/80 shadow-2xs overflow-hidden lg:sticky lg:top-20 flex flex-col">
        {/* Mobile Toggle Bar */}
        <button
          type="button"
          onClick={() => setMobileStudentListOpen((v) => !v)}
          className="lg:hidden w-full px-3.5 py-2.5 flex items-center justify-between gap-2 bg-rose-50/70 border-b border-rose-100 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedStudent && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={toR2AssetUrl(
                  `https://schaledb.com/images/student/icon/${selectedStudent.id}.webp`
                )}
                alt={selectedStudent.name}
                className="w-9 h-9 rounded-xl object-cover bg-white border border-rose-200 shrink-0"
              />
            )}
            <div className="min-w-0">
              <div className="text-xs font-black text-slate-800 truncate">
                {selectedStudent?.name || "生徒を選択"}
              </div>
              <div className="text-[10px] font-bold text-slate-500 truncate">
                {selectedStudent ? `${selectedStudent.school} ・ ${selectedStudent.club}` : ""}
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-rose-500 text-white text-[11px] font-black shrink-0">
            <span>{mobileStudentListOpen ? "一覧を閉じる" : "生徒一覧"}</span>
            {mobileStudentListOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </span>
        </button>

        {/* Sidebar Body (always visible on lg+, toggleable on mobile) */}
        <div
          className={`${
            mobileStudentListOpen ? "flex" : "hidden"
          } lg:flex flex-col`}
        >
          <div className="p-3 border-b border-rose-100 space-y-2 bg-gradient-to-b from-rose-50/50 to-white">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#163a63]">
                <Users className="w-4 h-4 text-rose-500" />
                生徒名簿 ({filteredStudents.length} / {students.length}名)
              </span>
              <button
                type="button"
                onClick={() =>
                  setStudentSort((s) => (s === "default" ? "name" : "default"))
                }
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 text-[10.5px] font-bold text-slate-600 cursor-pointer"
                title="並び順を切り替え"
              >
                <ArrowUpDown className="w-3 h-3" />
                <span>{studentSort === "default" ? "実装順" : "50音順"}</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                placeholder="名前・ひらがな・学園・部活で検索..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-rose-400 outline-none text-xs"
              />
            </div>

            {/* Compact School Filter Chips */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar">
              <button
                type="button"
                onClick={() => setSchoolFilter("ALL")}
                className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                  schoolFilter === "ALL"
                    ? "bg-[#163a63] text-white border-[#163a63]"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-rose-50"
                }`}
              >
                すべて
              </button>
              {schoolOptions.map((sch) => (
                <button
                  key={sch}
                  type="button"
                  onClick={() => setSchoolFilter(sch)}
                  className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                    schoolFilter === sch
                      ? "bg-rose-500 text-white border-rose-500"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-rose-50"
                  }`}
                >
                  {sch}
                </button>
              ))}
            </div>
          </div>

          {/* Portrait Card Grid (matches Student DB style) */}
          <div className="p-2.5 grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-3 gap-1.5 max-h-[380px] lg:max-h-[calc(100vh-280px)] overflow-y-auto">
            {filteredStudents.map((st) => {
              const active = st.id === (selectedStudent?.id || selectedStudentId);
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setSelectedStudentId(st.id);
                    setMobileStudentListOpen(false);
                  }}
                  className={`group rounded-xl border p-1.5 flex flex-col items-center text-center gap-1 transition cursor-pointer ${
                    active
                      ? "bg-rose-50 border-rose-500 ring-1 ring-rose-400/70 shadow-2xs"
                      : "bg-white border-slate-200 hover:border-rose-300 hover:bg-rose-50/40"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={toR2AssetUrl(
                      `https://schaledb.com/images/student/icon/${st.id}.webp`
                    )}
                    alt={st.name}
                    loading="lazy"
                    decoding="async"
                    className="w-12 h-12 rounded-xl object-cover bg-slate-50 border border-slate-100"
                  />
                  <div className="w-full min-w-0">
                    <div
                      className={`text-[10.5px] font-black truncate leading-tight ${
                        active ? "text-rose-700" : "text-slate-800"
                      }`}
                    >
                      {st.name}
                    </div>
                    <div className="text-[9px] font-bold text-slate-400 truncate">
                      {st.school}
                    </div>
                  </div>
                </button>
              );
            })}
            {filteredStudents.length === 0 && (
              <div className="col-span-full py-10 text-center text-xs font-bold text-slate-400">
                該当する生徒が見つかりません
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* RIGHT MAIN WORKSPACE */}
      <div className="lg:col-span-8 space-y-4">
        {/* Selected Student Banner + Rank Settings + Result Card */}
        <section className="bg-white rounded-2xl border border-rose-200/80 p-4 shadow-2xs space-y-3.5">
          {/* Student Header & Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {selectedStudent && (
              <div className="flex items-center gap-3 min-w-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={toR2AssetUrl(
                    `https://schaledb.com/images/student/icon/${selectedStudent.id}.webp`
                  )}
                  alt={selectedStudent.name}
                  className="w-12 h-12 rounded-xl object-cover bg-white border border-rose-200 shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-black text-[#163a63] truncate">
                      {selectedStudent.name}
                    </h2>
                    <Link
                      href={`/students?id=${selectedStudent.id}`}
                      className="text-[11px] font-bold text-[#0284c7] hover:underline inline-flex items-center gap-0.5 shrink-0"
                    >
                      <span>詳細</span>
                      <ChevronRight className="w-3 h-3" />
                    </Link>
                  </div>
                  <div className="text-[11px] font-bold text-slate-500 truncate">
                    {selectedStudent.school} ・ {selectedStudent.club}
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowOcrPanel((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 border transition cursor-pointer ${
                  showOcrPanel
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200"
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>画像から一括読込</span>
              </button>

              {expBreakdown.totalItemsUsed > 0 && (
                <button
                  type="button"
                  onClick={() => setInventory({})}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 text-[11px] font-bold transition cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>リセット</span>
                </button>
              )}
            </div>
          </div>

          {/* Rank & Target Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-bold text-slate-600 text-[11px]">
                現在の絆ランク (1〜100)
              </span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={currentRankText}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^\d]/g, "");
                  setCurrentRankText(raw);
                  const next = raw === "" ? 1 : clampBondRank(Number(raw));
                  setCurrentRank(next);
                  const need = getBondExpToNext(next);
                  if (need === 0) {
                    setCurrentExpInRank(0);
                    setCurrentExpText("0");
                  } else if (currentExpInRank >= need) {
                    const capped = need - 1;
                    setCurrentExpInRank(capped);
                    setCurrentExpText(String(capped));
                  }
                }}
                onBlur={() => {
                  const next =
                    currentRankText.trim() === ""
                      ? 1
                      : clampBondRank(Number(currentRankText));
                  setCurrentRank(next);
                  setCurrentRankText(String(next));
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
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  disabled={curRankNeed <= 0}
                  value={curRankNeed <= 0 ? "0" : currentExpText}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/[^\d]/g, "");
                    setCurrentExpText(raw);
                    const clamped =
                      raw === ""
                        ? 0
                        : Math.max(
                            0,
                            Math.min(Math.max(0, curRankNeed - 1), Number(raw))
                          );
                    setCurrentExpInRank(clamped);
                  }}
                  onBlur={() => {
                    const clamped =
                      currentExpText.trim() === ""
                        ? 0
                        : Math.max(
                            0,
                            Math.min(
                              Math.max(0, curRankNeed - 1),
                              Number(currentExpText)
                            )
                          );
                    setCurrentExpInRank(clamped);
                    setCurrentExpText(String(clamped));
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-rose-400 outline-none font-bold text-slate-800 disabled:opacity-50"
                />
                {curRankNeed > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const half = Math.floor(curRankNeed * 0.5);
                      setCurrentExpInRank(half);
                      setCurrentExpText(String(half));
                    }}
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
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={targetRankText}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^\d]/g, "");
                  setTargetRankText(raw);
                  const next = raw === "" ? 1 : clampBondRank(Number(raw));
                  setTargetRank(next);
                }}
                onBlur={() => {
                  const next =
                    targetRankText.trim() === ""
                      ? 1
                      : clampBondRank(Number(targetRankText));
                  setTargetRank(next);
                  setTargetRankText(String(next));
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-rose-400 outline-none font-black text-rose-700"
              />
            </label>
          </div>

          {/* Big Simulation Result Banner */}
          <div className="rounded-xl bg-gradient-to-r from-rose-50 via-pink-50/70 to-white border border-rose-200/80 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <Heart className="w-4 h-4 text-rose-500 fill-rose-500 self-center" />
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

            <div className="space-y-1">
              <div className="w-full h-2.5 rounded-full bg-rose-100 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 to-pink-500 transition-all duration-300"
                  style={{ width: `${sim.progressPct}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-bold text-slate-500">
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

            {expBreakdown.totalAddedExp > 0 &&
              !sim.targetReached &&
              sim.remainingExpToTarget > 0 && (
                <div className="pt-2 border-t border-rose-200/70 space-y-1.5">
                  <div className="text-[10.5px] font-bold text-rose-700">
                    目標まであと {sim.remainingExpToTarget.toLocaleString()} EXP に必要な個数目安
                  </div>
                  {renderRequiredGiftGrid(shortfallRequiredCards)}
                </div>
              )}
          </div>

          {/* Required Count Cheat Sheet (Collapsible) */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowRequiredCounts((v) => !v)}
              aria-expanded={showRequiredCounts}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-100/70 transition cursor-pointer"
            >
              <span className="text-[11px] font-bold text-slate-600">
                {expBreakdown.totalAddedExp > 0 && !sim.targetReached
                  ? `Rank ${sim.startRank} → 目標 Rank ${sim.targetRank} の合計必要個数目安 (${totalTargetGap.toLocaleString()} EXP)`
                  : `Rank ${sim.startRank} → 目標 Rank ${sim.targetRank} (${totalTargetGap.toLocaleString()} EXP) 必要個数目安`}
              </span>
              <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-500 shrink-0">
                <span>{showRequiredCounts ? "閉じる" : "表示"}</span>
                {showRequiredCounts ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </span>
            </button>
            {showRequiredCounts && (
              <div className="px-3 pb-3 pt-2 border-t border-slate-200/70">
                {renderRequiredGiftGrid(totalRequiredCards)}
              </div>
            )}
          </div>
        </section>

        {/* SECTION B: Multi-Screenshot OCR & Deduplication Panel */}
        {showOcrPanel && (
          <section className="bg-white rounded-2xl border-2 border-indigo-200 p-4 shadow-2xs space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-[#163a63] flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-indigo-600" />
                  贈り物一覧スクショ一括読込
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  スクロールした複数枚のスクショをそのまま追加しても、同じ贈り物どうしの重複は自動で統合して1回分だけ反映します。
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

            {/* Upload / Drop / Paste Zone */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files?.length) {
                  void handleProcessFiles(e.dataTransfer.files);
                }
              }}
              className="rounded-xl border-2 border-dashed border-indigo-300 bg-indigo-50/40 hover:bg-indigo-50/80 transition p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 text-xs text-slate-700">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                  <ImagePlus className="w-4 h-4" />
                </div>
                <div className="space-y-0.5">
                  <div className="font-black text-slate-800">
                    複数枚まとめて選択・ドロップ可能
                  </div>
                  <div className="text-[10.5px] text-slate-500 flex items-center gap-1">
                    <ClipboardPaste className="w-3 h-3" />
                    Ctrl+V でクリップボード画像の連続貼り付けもできます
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
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>画像を追加・選択</span>
                </button>
                {ocrItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setOcrItems([]);
                      setActiveOcrIdx(0);
                      setOcrApplyNotice("");
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>全クリア</span>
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

            {ocrItems.length > 0 && (
              <div className="space-y-3">
                {/* Summary & View Mode Switcher + Apply Actions */}
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setOcrSubView("merged")}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 transition cursor-pointer ${
                        ocrSubView === "merged"
                          ? "bg-indigo-600 text-white"
                          : "bg-white text-slate-700 border border-slate-200 hover:bg-indigo-50"
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>統合結果一覧 ({mergedOcr.merged.length}種)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOcrSubView("perImage")}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 transition cursor-pointer ${
                        ocrSubView === "perImage"
                          ? "bg-indigo-600 text-white"
                          : "bg-white text-slate-700 border border-slate-200 hover:bg-indigo-50"
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>画像別の枠調整 ({ocrItems.length}枚)</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyMergedOcrResults("replace")}
                      disabled={mergedOcr.merged.length === 0}
                      title="今の所持数入力をリセットして、読み込んだ内容だけに置き換えます"
                      className="px-3 py-1.5 rounded-xl bg-[#00aeef] hover:bg-[#0284c7] disabled:opacity-40 text-white text-[11px] font-black shadow-2xs cursor-pointer"
                    >
                      読み込んだ内容だけ反映
                    </button>
                    <button
                      type="button"
                      onClick={() => applyMergedOcrResults("merge")}
                      disabled={mergedOcr.merged.length === 0}
                      title="すでに入力済みの他の贈り物は残したまま、読み込んだ贈り物の所持数を反映します"
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[11px] font-black shadow-2xs cursor-pointer"
                    >
                      今の入力を残して追加反映
                    </button>
                  </div>
                </div>

                {ocrApplyNotice && (
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-bold text-emerald-700">
                    ✓ {ocrApplyNotice}
                  </div>
                )}

                {/* SUB-VIEW 1: Deduplicated Merged Inventory Review */}
                {ocrSubView === "merged" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[400px] overflow-y-auto pr-1">
                    {mergedOcr.merged.map((m) => {
                      const info = itemInfoMap.get(m.itemId);
                      if (!info) return null;
                      return (
                        <div
                          key={m.itemId}
                          className={`flex items-center gap-2 rounded-xl border p-2 text-xs ${
                            m.quantityUncertain || m.confidence < 50
                              ? "bg-amber-50/50 border-amber-300"
                              : "bg-white border-slate-200"
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={m.sampleCropDataUrl}
                            alt=""
                            className="w-9 h-10 rounded object-cover border border-slate-200 shrink-0"
                          />
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={toR2AssetUrl(
                              `https://schaledb.com/images/item/icon/${info.icon}.webp`
                            )}
                            alt={info.name}
                            className="w-8 h-8 rounded object-contain bg-slate-50 border border-slate-200 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-black text-slate-800 truncate">
                              {info.name}
                            </div>
                            <div className="flex flex-wrap items-center gap-1 text-[9.5px] font-bold mt-0.5">
                              <span className="text-rose-600">+{info.exp} EXP</span>
                              <span className="text-slate-400">
                                一致度{m.confidence}%
                              </span>
                              {m.quantityUncertain && (
                                <span className="text-amber-600">※個数要確認</span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-[11px] font-bold text-slate-400">
                              ×
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={9999}
                              value={m.quantity}
                              onChange={(e) =>
                                updateMergedItemQty(m.itemId, Number(e.target.value))
                              }
                              className={`w-14 px-1.5 py-1 rounded-lg border text-center text-xs font-black outline-none ${
                                m.quantityUncertain
                                  ? "border-amber-400 bg-amber-50 text-amber-800"
                                  : "border-slate-200 bg-slate-50 text-slate-800"
                              }`}
                            />
                            <button
                              type="button"
                              onClick={() => excludeMergedItem(m.itemId)}
                              title="このアイテムを除外"
                              className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <EyeOff className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {mergedOcr.merged.length === 0 && (
                      <div className="col-span-full py-8 text-center text-xs font-bold text-slate-400">
                        有効な認識アイテムがありません。「画像別の枠調整」から認識枠や候補を確認できます。
                      </div>
                    )}
                  </div>
                )}

                {/* SUB-VIEW 2: Per-Image Grid Overlay & Raw Tile Override */}
                {ocrSubView === "perImage" && activeOcrItem && (
                  <div className="space-y-3">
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
                      {/* Green Grid Overlay & Calibration */}
                      <div className="lg:col-span-6 space-y-2">
                        <div className="relative rounded-xl overflow-hidden border border-slate-300 bg-slate-900">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={activeOcrItem.dataUrl}
                            alt={activeOcrItem.name}
                            className="w-full h-auto block"
                          />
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
                                max={0.75}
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
                                min={0.15}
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

                      {/* Raw Per-Tile Review List */}
                      <div className="lg:col-span-6 space-y-1.5 max-h-[400px] overflow-y-auto pr-1">
                        {activeOcrItem.tiles.map((tile, tIdx) => {
                          const matched = itemInfoMap.get(tile.matchedItemId);
                          const candidateIds = new Set(tile.topCandidates.map((c) => c.itemId));
                          return (
                            <div
                              key={tile.tileKey}
                              className={`flex items-center gap-2 rounded-xl border p-1.5 text-xs ${
                                tile.excluded
                                  ? "bg-slate-100/70 border-slate-200 opacity-50"
                                  : tile.quantityUncertain || tile.confidence < 50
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
                                  <optgroup label="一致候補 (Top 4)">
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
                                    <span className="text-amber-600">※個数要確認</span>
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
                                  className={`w-14 px-1 py-1 rounded-lg border text-center text-xs font-black outline-none ${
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
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* SECTION C1: Gift Boxes */}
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

        {/* SECTION C2: Student Affinity Gifts List */}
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
                    <div className="flex items-center gap-1.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={group.favorIcon}
                        alt=""
                        className="w-5 h-4 object-contain shrink-0"
                      />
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
                      通常の贈り物は所持数0個のため折りたたまれています（「すべて表示」または「画像から一括読込」で入力できます）
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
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
    </div>
  );
}

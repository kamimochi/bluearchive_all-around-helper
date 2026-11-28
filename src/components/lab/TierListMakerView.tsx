"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FolderOpen,
  Layers,
  Maximize2,
  Minimize2,
  Palette,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  SkipForward,
  Sparkles,
  Trash2,
  Undo2,
  X,
  Zap,
} from "lucide-react";
import { includesHiragana } from "@/lib/searchQueryParser";
import { toR2MirrorApiUrl } from "@/lib/r2Assets";
import {
  buildWarmToCoolGradient,
  createDefaultTierListState,
  exportTierListToPng,
  fetchTierCatalogItems,
  interpolateHexGradient,
  isLightHexColor,
  matchesTierScope,
  pickNextCoolColor,
  SCHOOL_ORDER,
  TIER_COLOR_PALETTE,
  TIER_SCOPE_OPTIONS,
  type TierItem,
  type TierListState,
  type TierRow,
  type TierScopeMode,
} from "@/lib/tierListHelpers";

const STORAGE_KEY = "ba_tier_list_v1";
const MAX_UNDO_HISTORY = 30;

type TileSizeMode = "sm" | "md" | "lg";

const TILE_SIZE_CLASSES: Record<
  TileSizeMode,
  { box: string; nameText: string }
> = {
  sm: { box: "w-12 h-12 sm:w-14 sm:h-14", nameText: "text-[9px]" },
  md: { box: "w-14 h-14 sm:w-16 sm:h-16", nameText: "text-[9.5px]" },
  lg: { box: "w-16 h-16 sm:w-20 sm:h-20", nameText: "text-[10.5px]" },
};

function sanitizeTierState(raw: unknown): TierListState | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Partial<TierListState>;
  if (!Array.isArray(obj.tiers) || obj.tiers.length === 0) return null;
  const validScopes = new Set<string>(TIER_SCOPE_OPTIONS.map((o) => o.key));
  const scope: TierScopeMode =
    obj.scope && validScopes.has(obj.scope) ? obj.scope : "impl_all";
  const tiers: TierRow[] = obj.tiers
    .filter((t) => t && typeof t === "object")
    .map((t, idx) => ({
      id: typeof t.id === "string" && t.id ? t.id : `tier-${idx}-${Date.now()}`,
      label: typeof t.label === "string" ? t.label : `T${idx + 1}`,
      color: typeof t.color === "string" ? t.color : "#64748b",
      itemIds: Array.isArray(t.itemIds)
        ? t.itemIds.filter((id): id is string => typeof id === "string")
        : [],
    }));
  if (tiers.length === 0) return null;
  return {
    title: typeof obj.title === "string" ? obj.title : "ブルアカ 生徒ティア表",
    scope,
    tiers,
  };
}

function getItemObjectPosClass(item: TierItem): string {
  if (item.isFullBodyCrop) return "object-[50%_4%]";
  if (item.studentId === 10144) return "object-[50%_78%]";
  return "object-[50%_20%]";
}

function computeDropIndex(
  containerEl: HTMLElement,
  clientX: number,
  clientY: number
): number | null {
  const ghostEl = containerEl.querySelector<HTMLElement>('[data-ghost-tile="true"]');
  if (ghostEl) {
    const gRect = ghostEl.getBoundingClientRect();
    if (
      clientX >= gRect.left - 6 &&
      clientX <= gRect.right + 6 &&
      clientY >= gRect.top - 6 &&
      clientY <= gRect.bottom + 6
    ) {
      return null;
    }
  }

  const tileEls = Array.from(
    containerEl.querySelectorAll<HTMLElement>("[data-tile-id]")
  );
  if (tileEls.length === 0) return 0;

  type TileBox = { globalIdx: number; rect: DOMRect };
  const lines: { top: number; bottom: number; centerY: number; items: TileBox[] }[] =
    [];

  tileEls.forEach((el, globalIdx) => {
    const rect = el.getBoundingClientRect();
    const cy = rect.top + rect.height / 2;
    const lastLine = lines[lines.length - 1];
    if (
      lastLine &&
      Math.abs(cy - lastLine.centerY) < Math.max(16, rect.height * 0.55)
    ) {
      lastLine.items.push({ globalIdx, rect });
      lastLine.top = Math.min(lastLine.top, rect.top);
      lastLine.bottom = Math.max(lastLine.bottom, rect.bottom);
    } else {
      lines.push({
        top: rect.top,
        bottom: rect.bottom,
        centerY: cy,
        items: [{ globalIdx, rect }],
      });
    }
  });

  if (clientY < lines[0].top) return 0;
  const lastLine = lines[lines.length - 1];
  if (clientY > lastLine.bottom) return tileEls.length;

  let chosenLine = lines.find(
    (ln) => clientY >= ln.top - 6 && clientY <= ln.bottom + 6
  );
  if (!chosenLine) {
    chosenLine = lines.reduce((best, cur) =>
      Math.abs(cur.centerY - clientY) < Math.abs(best.centerY - clientY)
        ? cur
        : best
    );
  }

  for (const box of chosenLine.items) {
    if (clientX < box.rect.left + box.rect.width / 2) {
      return box.globalIdx;
    }
  }
  return chosenLine.items[chosenLine.items.length - 1].globalIdx + 1;
}

function TierAvatarImage({
  item,
  className = "",
}: {
  item: TierItem;
  className?: string;
}) {
  const [src, setSrc] = useState(item.imageUrl);
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);

  useEffect(() => {
    setSrc(item.imageUrl);
    setStep(0);
  }, [item.imageUrl]);

  const handleError = () => {
    if (step === 0 && item.fallbackImageUrl && item.fallbackImageUrl !== src) {
      setStep(1);
      setSrc(item.fallbackImageUrl);
    } else if (step <= 1) {
      setStep(2);
      setSrc(toR2MirrorApiUrl(item.fallbackImageUrl || item.imageUrl));
    } else {
      setStep(3);
    }
  };

  if (step === 3) {
    return (
      <div
        className={`w-full h-full flex items-center justify-center bg-slate-200 text-slate-600 font-black text-[10px] p-1 text-center leading-tight ${className}`}
      >
        {item.name.slice(0, 5)}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={item.name}
      draggable={false}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={handleError}
      className={`w-full h-full object-cover select-none ${getItemObjectPosClass(
        item
      )} ${className}`}
    />
  );
}

export function TierListMakerView() {
  const [catalog, setCatalog] = useState<TierItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [state, setState] = useState<TierListState>(() =>
    createDefaultTierListState()
  );
  const [hydrated, setHydrated] = useState(false);
  const [undoStack, setUndoStack] = useState<TierListState[]>([]);

  // UI controls
  const [tileSize, setTileSize] = useState<TileSizeMode>("md");
  const [showNames, setShowNames] = useState<boolean>(false);
  const [fullWidthMode, setFullWidthMode] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [schoolFilter, setSchoolFilter] = useState<string>("all");
  const [showPlacedInPool, setShowPlacedInPool] = useState<boolean>(false);

  // Mobile bottom sheet state
  const [mobileSheetOpen, setMobileSheetOpen] = useState<boolean>(true);

  // Tap-to-assign & Continuous-assign
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [continuousTierId, setContinuousTierId] = useState<string | null>(null);

  // Row settings popover & clear confirmation
  const [editingTierId, setEditingTierId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState<boolean>(false);

  // Pointer-Events Drag & Drop state
  const pointerDragRef = useRef<{
    itemId: string;
    startX: number;
    startY: number;
    active: boolean;
  } | null>(null);
  const floatingCardRef = useRef<HTMLDivElement | null>(null);
  const initialDragPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const suppressClickRef = useRef<boolean>(false);
  const dragInsertRef = useRef<{ tierId: string; index: number } | null>(null);
  const dragOverPoolRef = useRef<boolean>(false);
  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);
  const [dragInsert, setDragInsert] = useState<{
    tierId: string;
    index: number;
  } | null>(null);
  const [dragOverPool, setDragOverPool] = useState<boolean>(false);

  // Export / Import state
  const [exportingPng, setExportingPng] = useState<boolean>(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Speed Sort Modal state
  const [speedSortOpen, setSpeedSortOpen] = useState<boolean>(false);
  const [speedSortRespectSchool, setSpeedSortRespectSchool] =
    useState<boolean>(true);
  const [speedSkippedIds, setSpeedSkippedIds] = useState<string[]>([]);

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
  }, []);

  useEffect(() => {
    if (!statusToast) return;
    const t = window.setTimeout(() => setStatusToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [statusToast]);

  // Load saved state from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = sanitizeTierState(JSON.parse(raw));
        if (parsed) setState(parsed);
      }
    } catch {
      // ignore corrupted storage
    } finally {
      setHydrated(true);
    }
  }, []);

  // Auto-save to localStorage
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota error
    }
  }, [state, hydrated]);

  // Fetch student + NPC catalog
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchTierCatalogItems().then((items) => {
      if (cancelled) return;
      setCatalog(items);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const scopedItems = useMemo(
    () => catalog.filter((item) => matchesTierScope(item, state.scope)),
    [catalog, state.scope]
  );

  const scopedItemMap = useMemo(() => {
    const m = new Map<string, TierItem>();
    for (const item of scopedItems) m.set(item.id, item);
    return m;
  }, [scopedItems]);

  const placedTierByItemId = useMemo(() => {
    const m = new Map<string, TierRow>();
    for (const tier of state.tiers) {
      for (const id of tier.itemIds) {
        if (scopedItemMap.has(id)) {
          m.set(id, tier);
        }
      }
    }
    return m;
  }, [state.tiers, scopedItemMap]);

  const totalPlacedCount = placedTierByItemId.size;
  const totalUnplacedCount = Math.max(0, scopedItems.length - totalPlacedCount);

  // Counts per school (remaining unplaced vs total)
  const schoolStats = useMemo(() => {
    const counts = new Map<string, { total: number; unplaced: number }>();
    for (const item of scopedItems) {
      const cur = counts.get(item.school) || { total: 0, unplaced: 0 };
      cur.total++;
      if (!placedTierByItemId.has(item.id)) cur.unplaced++;
      counts.set(item.school, cur);
    }
    return SCHOOL_ORDER.filter((s) => counts.has(s)).map((s) => ({
      school: s,
      ...counts.get(s)!,
    }));
  }, [scopedItems, placedTierByItemId]);

  useEffect(() => {
    if (
      schoolFilter !== "all" &&
      !schoolStats.some((st) => st.school === schoolFilter)
    ) {
      setSchoolFilter("all");
    }
  }, [schoolFilter, schoolStats]);

  // Ensure continuousTierId remains valid
  useEffect(() => {
    if (
      continuousTierId &&
      !state.tiers.some((t) => t.id === continuousTierId)
    ) {
      setContinuousTierId(null);
    }
  }, [continuousTierId, state.tiers]);

  const filteredPoolItems = useMemo(() => {
    const q = searchQuery.trim();
    return scopedItems.filter((item) => {
      if (!showPlacedInPool && placedTierByItemId.has(item.id)) return false;
      if (schoolFilter !== "all" && item.school !== schoolFilter) return false;
      if (!q) return true;
      return includesHiragana(item.searchText, q);
    });
  }, [
    scopedItems,
    showPlacedInPool,
    placedTierByItemId,
    schoolFilter,
    searchQuery,
  ]);

  const groupedPoolItems = useMemo(() => {
    const groups: { school: string; items: TierItem[] }[] = [];
    const bySchool = new Map<string, TierItem[]>();
    for (const item of filteredPoolItems) {
      const arr = bySchool.get(item.school) || [];
      arr.push(item);
      bySchool.set(item.school, arr);
    }
    for (const s of SCHOOL_ORDER) {
      const arr = bySchool.get(s);
      if (arr && arr.length > 0) {
        groups.push({ school: s, items: arr });
      }
    }
    return groups;
  }, [filteredPoolItems]);

  // Push snapshot & mutate state
  const commitState = useCallback(
    (updater: (prev: TierListState) => TierListState, recordUndo = true) => {
      setState((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        if (recordUndo) {
          setUndoStack((hist) => [
            ...hist.slice(-(MAX_UNDO_HISTORY - 1)),
            prev,
          ]);
        }
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setUndoStack((hist) => {
      if (hist.length === 0) return hist;
      const prev = hist[hist.length - 1];
      setState(prev);
      return hist.slice(0, -1);
    });
  }, []);

  const assignItemToTier = useCallback(
    (itemId: string, targetTierId: string, insertIndex?: number) => {
      commitState((prev) => {
        const nextTiers = prev.tiers.map((tier) => {
          const without = tier.itemIds.filter((id) => id !== itemId);
          if (tier.id !== targetTierId) {
            return without.length === tier.itemIds.length
              ? tier
              : { ...tier, itemIds: without };
          }
          if (typeof insertIndex === "number" && Number.isFinite(insertIndex)) {
            const clamped = Math.max(0, Math.min(insertIndex, without.length));
            const copy = [...without];
            copy.splice(clamped, 0, itemId);
            return { ...tier, itemIds: copy };
          }
          return { ...tier, itemIds: [...without, itemId] };
        });
        return { ...prev, tiers: nextTiers };
      });
    },
    [commitState]
  );

  const removeItemFromTiers = useCallback(
    (itemId: string) => {
      commitState((prev) => ({
        ...prev,
        tiers: prev.tiers.map((t) => ({
          ...t,
          itemIds: t.itemIds.filter((id) => id !== itemId),
        })),
      }));
    },
    [commitState]
  );

  const shiftItemInTier = useCallback(
    (itemId: string, delta: -1 | 1) => {
      commitState((prev) => {
        const nextTiers = prev.tiers.map((tier) => {
          const idx = tier.itemIds.indexOf(itemId);
          if (idx < 0) return tier;
          const nextIdx = idx + delta;
          if (nextIdx < 0 || nextIdx >= tier.itemIds.length) return tier;
          const copy = [...tier.itemIds];
          [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
          return { ...tier, itemIds: copy };
        });
        return { ...prev, tiers: nextTiers };
      });
    },
    [commitState]
  );

  const moveTierRow = useCallback(
    (tierId: string, delta: -1 | 1) => {
      commitState((prev) => {
        const idx = prev.tiers.findIndex((t) => t.id === tierId);
        const nextIdx = idx + delta;
        if (idx < 0 || nextIdx < 0 || nextIdx >= prev.tiers.length) return prev;
        const copy = [...prev.tiers];
        [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
        return { ...prev, tiers: copy };
      });
    },
    [commitState]
  );

  const addTierRow = useCallback(() => {
    commitState((prev) => {
      const nextColor = pickNextCoolColor(prev.tiers.map((t) => t.color));
      const newTier: TierRow = {
        id: `tier-${Date.now().toString(36)}`,
        label: `Tier ${prev.tiers.length + 1}`,
        color: nextColor,
        itemIds: [],
      };
      return { ...prev, tiers: [...prev.tiers, newTier] };
    });
  }, [commitState]);

  const updateTierMeta = useCallback(
    (tierId: string, patch: Partial<Pick<TierRow, "label" | "color">>) => {
      commitState((prev) => ({
        ...prev,
        tiers: prev.tiers.map((t) => (t.id === tierId ? { ...t, ...patch } : t)),
      }));
    },
    [commitState]
  );

  const clearTierRow = useCallback(
    (tierId: string) => {
      commitState((prev) => ({
        ...prev,
        tiers: prev.tiers.map((t) =>
          t.id === tierId ? { ...t, itemIds: [] } : t
        ),
      }));
      setEditingTierId(null);
    },
    [commitState]
  );

  const deleteTierRow = useCallback(
    (tierId: string) => {
      commitState((prev) => {
        if (prev.tiers.length <= 1) return prev;
        return {
          ...prev,
          tiers: prev.tiers.filter((t) => t.id !== tierId),
        };
      });
      setEditingTierId(null);
    },
    [commitState]
  );

  const applyWarmToCoolGradient = useCallback(() => {
    commitState((prev) => {
      const palette = buildWarmToCoolGradient(prev.tiers.length);
      return {
        ...prev,
        tiers: prev.tiers.map((t, idx) => ({
          ...t,
          color: palette[idx] || t.color,
        })),
      };
    });
    showToast("グラデーションを適用しました");
  }, [commitState, showToast]);

  const applyCustomEdgeGradient = useCallback(() => {
    commitState((prev) => {
      if (prev.tiers.length < 3) return prev;
      const startColor = prev.tiers[0].color;
      const endColor = prev.tiers[prev.tiers.length - 1].color;
      const palette = interpolateHexGradient(
        startColor,
        endColor,
        prev.tiers.length
      );
      return {
        ...prev,
        tiers: prev.tiers.map((t, idx) => ({
          ...t,
          color: palette[idx] || t.color,
        })),
      };
    });
    setEditingTierId(null);
    showToast("先頭〜末尾の色でグラデーション補間しました");
  }, [commitState, showToast]);

  const handleTileTap = useCallback(
    (itemId: string) => {
      if (continuousTierId) {
        const currentTier = placedTierByItemId.get(itemId);
        if (currentTier?.id === continuousTierId) {
          removeItemFromTiers(itemId);
        } else {
          assignItemToTier(itemId, continuousTierId);
        }
        return;
      }
      setSelectedId((prev) => (prev === itemId ? null : itemId));
    },
    [
      continuousTierId,
      placedTierByItemId,
      assignItemToTier,
      removeItemFromTiers,
    ]
  );

  // Speed sort queue
  const speedSortCandidates = useMemo(() => {
    const skippedSet = new Set(speedSkippedIds);
    const list = scopedItems.filter((item) => {
      if (placedTierByItemId.has(item.id)) return false;
      if (
        speedSortRespectSchool &&
        schoolFilter !== "all" &&
        item.school !== schoolFilter
      ) {
        return false;
      }
      return true;
    });
    const unskipped = list.filter((it) => !skippedSet.has(it.id));
    if (unskipped.length > 0) return unskipped;
    return list;
  }, [
    scopedItems,
    placedTierByItemId,
    speedSortRespectSchool,
    schoolFilter,
    speedSkippedIds,
  ]);

  const currentSpeedItem = speedSortCandidates[0] || null;
  const speedSortScopeTotal = useMemo(() => {
    return scopedItems.filter(
      (item) =>
        !speedSortRespectSchool ||
        schoolFilter === "all" ||
        item.school === schoolFilter
    ).length;
  }, [scopedItems, speedSortRespectSchool, schoolFilter]);

  const speedSortPlacedInScope = useMemo(() => {
    return scopedItems.filter(
      (item) =>
        placedTierByItemId.has(item.id) &&
        (!speedSortRespectSchool ||
          schoolFilter === "all" ||
          item.school === schoolFilter)
    ).length;
  }, [scopedItems, placedTierByItemId, speedSortRespectSchool, schoolFilter]);

  // Window-level Pointer Events Drag & Drop engine
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = pointerDragRef.current;
      if (!drag) return;

      if (!drag.active) {
        if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) {
          return;
        }
        drag.active = true;
        suppressClickRef.current = true;
        initialDragPosRef.current = { x: e.clientX, y: e.clientY };
        document.body.style.userSelect = "none";
        setDraggingItemId(drag.itemId);
      }

      if (floatingCardRef.current) {
        floatingCardRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%)`;
      }

      const tierZones = document.querySelectorAll<HTMLElement>("[data-tier-zone]");
      let matchedTierZone: HTMLElement | null = null;
      for (const z of tierZones) {
        const r = z.getBoundingClientRect();
        if (
          e.clientX >= r.left &&
          e.clientX <= r.right &&
          e.clientY >= r.top - 4 &&
          e.clientY <= r.bottom + 4
        ) {
          matchedTierZone = z;
          break;
        }
      }

      if (matchedTierZone) {
        const tierId = matchedTierZone.dataset.tierZone || "";
        if (dragOverPoolRef.current) {
          dragOverPoolRef.current = false;
          setDragOverPool(false);
        }
        const nextIndex = computeDropIndex(matchedTierZone, e.clientX, e.clientY);
        if (
          nextIndex !== null &&
          (dragInsertRef.current?.tierId !== tierId ||
            dragInsertRef.current?.index !== nextIndex)
        ) {
          const next = { tierId, index: nextIndex };
          dragInsertRef.current = next;
          setDragInsert(next);
        }
        return;
      }

      if (dragInsertRef.current !== null) {
        dragInsertRef.current = null;
        setDragInsert(null);
      }

      const poolEl = document.querySelector<HTMLElement>('[data-pool-zone="true"]');
      if (poolEl) {
        const pr = poolEl.getBoundingClientRect();
        const overPool =
          e.clientX >= pr.left &&
          e.clientX <= pr.right &&
          e.clientY >= pr.top &&
          e.clientY <= pr.bottom;
        if (dragOverPoolRef.current !== overPool) {
          dragOverPoolRef.current = overPool;
          setDragOverPool(overPool);
        }
      }
    };

    const finishDrag = (commit: boolean) => {
      const drag = pointerDragRef.current;
      pointerDragRef.current = null;
      document.body.style.userSelect = "";
      if (!drag?.active) return;

      const targetInsert = dragInsertRef.current;
      const targetPool = dragOverPoolRef.current;

      if (commit) {
        if (targetInsert) {
          assignItemToTier(drag.itemId, targetInsert.tierId, targetInsert.index);
        } else if (targetPool) {
          removeItemFromTiers(drag.itemId);
        }
      }

      dragInsertRef.current = null;
      dragOverPoolRef.current = false;
      setDraggingItemId(null);
      setDragInsert(null);
      setDragOverPool(false);
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    };

    const onPointerUp = () => finishDrag(true);
    const onPointerCancel = () => finishDrag(false);
    const onWindowBlur = () => finishDrag(false);

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("blur", onWindowBlur);
    return () => {
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("blur", onWindowBlur);
    };
  }, [assignItemToTier, removeItemFromTiers]);

  // Speed Sort Keyboard Shortcuts
  useEffect(() => {
    if (!speedSortOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      if (e.key === "Escape") {
        setSpeedSortOpen(false);
        return;
      }
      if (e.key === "Backspace") {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (
        (e.key === " " || e.key === "ArrowRight") &&
        currentSpeedItem
      ) {
        e.preventDefault();
        setSpeedSkippedIds((prev) => [...prev, currentSpeedItem.id]);
        return;
      }
      const num = Number(e.key);
      if (
        num >= 1 &&
        num <= 9 &&
        currentSpeedItem &&
        state.tiers[num - 1]
      ) {
        e.preventDefault();
        assignItemToTier(currentSpeedItem.id, state.tiers[num - 1].id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    speedSortOpen,
    currentSpeedItem,
    state.tiers,
    assignItemToTier,
    handleUndo,
  ]);

  // Export PNG / JSON / Import JSON
  const handleExportPng = async () => {
    if (exportingPng) return;
    setExportingPng(true);
    try {
      await exportTierListToPng(state, scopedItemMap, showNames);
      showToast("PNG画像をダウンロードしました");
    } catch {
      showToast("PNG書き出しに失敗しました");
    } finally {
      setExportingPng(false);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safe = (state.title || "ba-tier-list")
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "_");
    a.href = url;
    a.download = `${safe || "ba-tier-list"}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 3000);
    showToast("JSONデータを保存しました");
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const txt = await file.text();
      const parsed = sanitizeTierState(JSON.parse(txt));
      if (!parsed) {
        showToast("無効なティア表JSONファイルです");
        return;
      }
      commitState(() => parsed);
      setSelectedId(null);
      showToast("JSONデータを読み込みました");
    } catch {
      showToast("JSONの読み込みに失敗しました");
    }
  };

  const selectedItem = selectedId ? scopedItemMap.get(selectedId) || null : null;
  const selectedCurrentTier = selectedId
    ? placedTierByItemId.get(selectedId) || null
    : null;
  const selectedIdxInTier =
    selectedId && selectedCurrentTier
      ? selectedCurrentTier.itemIds.indexOf(selectedId)
      : -1;

  const sizeCfg = TILE_SIZE_CLASSES[tileSize];

  const renderGhostTile = (item: TierItem, key: string) => (
    <div
      key={key}
      data-ghost-tile="true"
      className={`pointer-events-none rounded-lg overflow-hidden border-2 border-dashed border-[#00aeef]/80 bg-slate-800/40 opacity-45 select-none ${sizeCfg.box}`}
    >
      <TierAvatarImage item={item} />
    </div>
  );

  const renderTile = (
    item: TierItem,
    inTierId: string | null,
    dimmed = false
  ) => {
    const isSelected = selectedId === item.id;
    const isSourceBeingDraggedAway = Boolean(
      inTierId && draggingItemId === item.id
    );

    return (
      <div
        key={`${inTierId || "pool"}-${item.id}`}
        data-tile-id={inTierId ? item.id : undefined}
        onPointerDown={(e) => {
          if (e.pointerType === "touch" || e.button !== 0) return;
          pointerDragRef.current = {
            itemId: item.id,
            startX: e.clientX,
            startY: e.clientY,
            active: false,
          };
        }}
        onClick={() => {
          if (suppressClickRef.current) return;
          handleTileTap(item.id);
        }}
        title={`${item.name}（${item.school}${
          item.club ? ` / ${item.club}` : ""
        }）`}
        className={`relative group rounded-lg overflow-hidden border bg-slate-100 select-none cursor-grab active:cursor-grabbing transition-transform ${
          sizeCfg.box
        } ${
          isSelected
            ? "ring-2 ring-[#00aeef] border-[#00aeef] scale-105 z-10 shadow-md"
            : "border-slate-200/90 hover:border-sky-400 hover:shadow-xs"
        } ${
          isSourceBeingDraggedAway
            ? "opacity-30"
            : dimmed
              ? "opacity-40 grayscale-[35%]"
              : ""
        }`}
      >
        <TierAvatarImage item={item} />

        {dimmed && placedTierByItemId.has(item.id) && (
          <span
            style={{ backgroundColor: placedTierByItemId.get(item.id)!.color }}
            className={`absolute top-0.5 right-0.5 px-1 py-[1px] rounded text-[8px] font-black leading-none shadow-2xs ${
              isLightHexColor(placedTierByItemId.get(item.id)!.color)
                ? "text-slate-900"
                : "text-white"
            }`}
          >
            {placedTierByItemId.get(item.id)!.label}
          </span>
        )}

        {showNames && (
          <div
            className={`absolute inset-x-0 bottom-0 bg-slate-950/75 text-white font-bold px-0.5 py-[1px] text-center truncate leading-tight ${sizeCfg.nameText}`}
          >
            {item.name}
          </div>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-sky-200/80 p-12 flex flex-col items-center justify-center gap-3 text-xs text-slate-500">
        <div className="w-8 h-8 border-3 border-[#00aeef] border-t-transparent rounded-full animate-spin" />
        <span className="font-bold">生徒・NPCカタログを読み込み中...</span>
      </div>
    );
  }

  return (
    <div
      className={`space-y-3 ${
        mobileSheetOpen ? "pb-[48vh] lg:pb-6" : "pb-20 lg:pb-6"
      }`}
    >
      {/* Toast Notification */}
      {statusToast && (
        <div className="fixed top-16 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold shadow-lg border border-slate-700">
          {statusToast}
        </div>
      )}

      {/* Top Controls Header */}
      <section className="bg-white rounded-2xl border border-sky-200/80 p-3 sm:p-4 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          {/* Title & Scope */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={state.title}
                onChange={(e) =>
                  commitState(
                    (prev) => ({ ...prev, title: e.target.value }),
                    false
                  )
                }
                placeholder="ティア表のタイトルを入力..."
                className="w-full min-w-0 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-black text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00aeef]"
              />
            </div>

            <select
              value={state.scope}
              onChange={(e) => {
                const nextScope = e.target.value as TierScopeMode;
                commitState((prev) => ({ ...prev, scope: nextScope }));
                setSelectedId(null);
              }}
              className="px-3 py-1.5 rounded-xl bg-sky-50/80 border border-sky-200 text-xs font-bold text-sky-900 cursor-pointer shrink-0"
              aria-label="対象生徒の範囲"
            >
              {TIER_SCOPE_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSpeedSkippedIds([]);
                setSpeedSortOpen(true);
              }}
              disabled={totalUnplacedCount === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#00aeef] to-teal-500 hover:brightness-105 disabled:opacity-45 text-white text-xs font-black shadow-2xs transition cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>1人ずつ仕分け</span>
            </button>

            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 disabled:opacity-40 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              title="直前の操作を取り消す"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">戻す</span>
            </button>

            <button
              type="button"
              onClick={handleExportPng}
              disabled={exportingPng}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black shadow-2xs transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exportingPng ? "生成中..." : "PNG保存"}</span>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-sky-50 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              title="JSONファイルとして書き出し"
            >
              <FileJson className="w-3.5 h-3.5 text-sky-600" />
              <span className="hidden md:inline">JSON保存</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-sky-50 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              title="JSONファイルを読み込み"
            >
              <FolderOpen className="w-3.5 h-3.5 text-amber-600" />
              <span className="hidden md:inline">読込</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportJson}
              className="hidden"
            />
          </div>
        </div>

        {/* Secondary Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            {/* Tile Size */}
            <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg">
              {(
                [
                  ["sm", "小"],
                  ["md", "中"],
                  ["lg", "大"],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTileSize(k)}
                  className={`px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${
                    tileSize === k
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowNames((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-bold transition cursor-pointer ${
                showNames
                  ? "bg-sky-50 border-sky-200 text-sky-800"
                  : "bg-slate-50 border-slate-200 text-slate-600"
              }`}
            >
              {showNames ? (
                <Eye className="w-3 h-3" />
              ) : (
                <EyeOff className="w-3 h-3" />
              )}
              <span>名前 {showNames ? "ON" : "OFF"}</span>
            </button>

            <button
              type="button"
              onClick={() => setFullWidthMode((v) => !v)}
              className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-sky-50 font-bold text-slate-700 cursor-pointer"
            >
              {fullWidthMode ? (
                <Minimize2 className="w-3 h-3" />
              ) : (
                <Maximize2 className="w-3 h-3" />
              )}
              <span>{fullWidthMode ? "2ペイン表示に戻す" : "表を広く表示"}</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            {!confirmClearAll ? (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>配置を全解除</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-300 px-2 py-0.5 rounded-lg">
                <span className="font-bold text-rose-800">すべて戻す?</span>
                <button
                  type="button"
                  onClick={() => {
                    commitState((prev) => ({
                      ...prev,
                      tiers: prev.tiers.map((t) => ({ ...t, itemIds: [] })),
                    }));
                    setSelectedId(null);
                    setConfirmClearAll(false);
                    showToast("すべての配置を解除しました");
                  }}
                  className="px-2 py-0.5 rounded bg-rose-600 text-white font-black cursor-pointer"
                >
                  実行
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-1.5 py-0.5 rounded text-slate-600 font-bold hover:bg-white cursor-pointer"
                >
                  キャンセル
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Main 2-Pane Area */}
      <div
        className={`grid gap-4 items-start ${
          fullWidthMode
            ? "grid-cols-1"
            : "grid-cols-1 lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_440px]"
        }`}
      >
        {/* LEFT PANE: TIER TABLE */}
        <section className="space-y-2 min-w-0">
          {state.tiers.map((tier, tIdx) => {
            const placedItems = tier.itemIds
              .map((id) => scopedItemMap.get(id))
              .filter((x): x is TierItem => Boolean(x));
            const lightBg = isLightHexColor(tier.color);
            const isOverRow = dragInsert?.tierId === tier.id;
            const isEditing = editingTierId === tier.id;
            const ghostItem =
              isOverRow && draggingItemId
                ? scopedItemMap.get(draggingItemId) || null
                : null;
            const displayItems = ghostItem
              ? placedItems.filter((it) => it.id !== ghostItem.id)
              : placedItems;
            const insertAt =
              isOverRow && dragInsert
                ? Math.max(0, Math.min(dragInsert.index, displayItems.length))
                : displayItems.length;

            return (
              <div
                key={tier.id}
                className={`relative rounded-2xl border bg-slate-900 overflow-visible shadow-2xs transition ${
                  isOverRow
                    ? "border-[#00aeef] ring-2 ring-[#00aeef]/40"
                    : "border-slate-700/80"
                }`}
              >
                <div className="flex min-h-[76px] sm:min-h-[84px]">
                  {/* Tier Badge & Controls */}
                  <div
                    style={{ backgroundColor: tier.color }}
                    className={`w-20 sm:w-22 shrink-0 rounded-l-2xl overflow-hidden flex flex-col items-center justify-center px-1 py-1.5 relative select-none ${
                      lightBg ? "text-slate-950" : "text-white"
                    }`}
                  >
                    <span className="font-black text-base sm:text-lg text-center leading-tight break-all px-1 max-w-full">
                      {tier.label || "-"}
                    </span>

                    {/* Quick Up / Settings / Down */}
                    <div className="mt-1.5 flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveTierRow(tier.id, -1)}
                        disabled={tIdx === 0}
                        className="p-0.5 rounded hover:bg-black/15 disabled:opacity-25 cursor-pointer"
                        title="上へ移動"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingTierId((prev) =>
                            prev === tier.id ? null : tier.id
                          )
                        }
                        className="p-0.5 rounded hover:bg-black/15 cursor-pointer"
                        title="名前・色・削除設定"
                      >
                        <Settings2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveTierRow(tier.id, 1)}
                        disabled={tIdx === state.tiers.length - 1}
                        className="p-0.5 rounded hover:bg-black/15 disabled:opacity-25 cursor-pointer"
                        title="下へ移動"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Drop Zone */}
                  <div
                    data-tier-zone={tier.id}
                    onClick={(e) => {
                      // Clicking empty row area in quick-assign mode places selected student here
                      if (
                        e.target === e.currentTarget &&
                        selectedId &&
                        !continuousTierId
                      ) {
                        assignItemToTier(selectedId, tier.id);
                        setSelectedId(null);
                      }
                    }}
                    className="flex-1 p-2 flex flex-wrap items-start content-start gap-1.5 min-w-0"
                  >
                    {displayItems.length === 0 ? (
                      ghostItem ? (
                        renderGhostTile(ghostItem, `${tier.id}-ghost-empty`)
                      ) : (
                        <div
                          className={`w-full h-full min-h-[58px] rounded-xl pointer-events-none ${
                            continuousTierId === tier.id
                              ? "border border-dashed border-[#00aeef]/60"
                              : ""
                          }`}
                        />
                      )
                    ) : (
                      (() => {
                        const rowNodes: React.ReactNode[] = [];
                        for (let i = 0; i < displayItems.length; i++) {
                          if (ghostItem && i === insertAt) {
                            rowNodes.push(
                              renderGhostTile(ghostItem, `ghost-${tier.id}`)
                            );
                          }
                          rowNodes.push(renderTile(displayItems[i], tier.id));
                        }
                        if (ghostItem && insertAt >= displayItems.length) {
                          rowNodes.push(
                            renderGhostTile(ghostItem, `ghost-${tier.id}`)
                          );
                        }
                        return rowNodes;
                      })()
                    )}
                  </div>
                </div>

                {/* Inline Tier Row Settings Popover */}
                {isEditing && (
                  <div className="absolute left-2 top-full mt-1 z-30 w-72 sm:w-80 bg-white rounded-2xl border border-slate-200 shadow-xl p-3 space-y-2.5 text-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-700">
                        ティア設定
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingTierId(null)}
                        className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500">
                        ラベル名
                      </label>
                      <input
                        type="text"
                        value={tier.label}
                        maxLength={20}
                        onChange={(e) =>
                          updateTierMeta(tier.id, { label: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#00aeef]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500">
                        カラー
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {TIER_COLOR_PALETTE.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() =>
                              updateTierMeta(tier.id, { color: hex })
                            }
                            style={{ backgroundColor: hex }}
                            className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                              tier.color.toLowerCase() === hex.toLowerCase()
                                ? "border-slate-900 scale-110"
                                : "border-white shadow-xs hover:scale-105"
                            }`}
                            title={hex}
                          />
                        ))}
                        <input
                          type="color"
                          value={tier.color}
                          onChange={(e) =>
                            updateTierMeta(tier.id, { color: e.target.value })
                          }
                          className="w-7 h-6 rounded border border-slate-200 cursor-pointer"
                          title="任意の色を選択"
                        />
                      </div>
                      {state.tiers.length >= 3 && (
                        <button
                          type="button"
                          onClick={applyCustomEdgeGradient}
                          className="mt-1.5 w-full inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[10.5px] font-bold text-sky-800 cursor-pointer"
                        >
                          <Palette className="w-3 h-3" />
                          <span>上下の色からグラデーション補間</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2">
                      <button
                        type="button"
                        onClick={() => clearTierRow(tier.id)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer"
                      >
                        行を空にする
                      </button>
                      <button
                        type="button"
                        disabled={state.tiers.length <= 1}
                        onClick={() => deleteTierRow(tier.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-[11px] font-bold text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>行を削除</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={addTierRow}
              className="flex-1 py-2.5 rounded-2xl border-2 border-dashed border-sky-300/80 hover:border-[#00aeef] bg-white/80 hover:bg-sky-50/70 text-xs font-black text-sky-700 flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>ティアを追加</span>
            </button>
            <button
              type="button"
              onClick={applyWarmToCoolGradient}
              className="shrink-0 px-3.5 py-2.5 rounded-2xl border border-sky-200 bg-white hover:bg-sky-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
              title="現在のティア数に合わせて暖色→寒色の自動グラデーションを適用"
            >
              <Palette className="w-3.5 h-3.5 text-[#00aeef]" />
              <span>自動グラデーション</span>
            </button>
          </div>
        </section>

        {/* RIGHT PANE (PC sticky) / FIXED COLLAPSIBLE BOTTOM SHEET (MOBILE < lg) */}
        <aside
          data-pool-zone="true"
          className={`bg-white border border-sky-200/90 shadow-lg lg:shadow-2xs flex flex-col overflow-hidden transition-all ${
            dragOverPool ? "ring-2 ring-[#00aeef]" : ""
          } ${
            fullWidthMode
              ? "rounded-2xl max-h-[560px]"
              : "fixed bottom-0 inset-x-0 z-30 rounded-t-2xl lg:rounded-2xl lg:static lg:sticky lg:top-3 lg:h-[calc(100vh-6rem)]"
          } ${
            !fullWidthMode && !mobileSheetOpen
              ? "h-12 lg:h-[calc(100vh-6rem)]"
              : !fullWidthMode
                ? "h-[45vh] lg:h-[calc(100vh-6rem)]"
                : ""
          }`}
        >
          {/* Mobile Bottom Sheet Handle Header */}
          <div
            onClick={() => setMobileSheetOpen((v) => !v)}
            className="lg:hidden px-3 py-2.5 bg-gradient-to-r from-sky-50 to-white border-b border-sky-100 flex items-center justify-between gap-2 shrink-0 cursor-pointer select-none"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-1 rounded-full bg-slate-300 shrink-0" />
              <span className="text-xs font-black text-slate-800 truncate">
                生徒リスト
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMobileSheetOpen((v) => !v);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#00aeef] text-white text-[11px] font-black cursor-pointer"
              >
                {mobileSheetOpen ? "たたむ" : "生徒を選ぶ"}
              </button>
            </div>
          </div>

          {/* Pool Dock Header (Search + School Pills + Continuous Assign) */}
          <div
            className={`p-2.5 sm:p-3 border-b border-slate-100 space-y-2 shrink-0 ${
              !fullWidthMode && !mobileSheetOpen ? "hidden lg:block" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="生徒名・読み・部活で検索..."
                  className="w-full pl-8 pr-7 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00aeef]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <label className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-600 cursor-pointer select-none shrink-0">
                <input
                  type="checkbox"
                  checked={showPlacedInPool}
                  onChange={(e) => setShowPlacedInPool(e.target.checked)}
                  className="accent-[#00aeef] w-3.5 h-3.5 cursor-pointer"
                />
                <span>配置済も表示</span>
              </label>
            </div>

            {/* Continuous-Assign Target Selector */}
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
              <span className="text-[10px] font-black text-slate-500 shrink-0 mr-0.5">
                連続:
              </span>
              <button
                type="button"
                onClick={() => setContinuousTierId(null)}
                className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 border transition cursor-pointer ${
                  continuousTierId === null
                    ? "bg-slate-800 text-white border-slate-800"
                    : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100"
                }`}
              >
                OFF
              </button>
              {state.tiers.map((tier) => {
                const active = continuousTierId === tier.id;
                const lightBg = isLightHexColor(tier.color);
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(null);
                      setContinuousTierId((cur) =>
                        cur === tier.id ? null : tier.id
                      );
                    }}
                    style={
                      active
                        ? { backgroundColor: tier.color, borderColor: tier.color }
                        : undefined
                    }
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-black shrink-0 border transition cursor-pointer ${
                      active
                        ? lightBg
                          ? "text-slate-950 shadow-2xs"
                          : "text-white shadow-2xs"
                        : "bg-white text-slate-700 border-slate-200 hover:border-sky-300"
                    }`}
                  >
                    {tier.label}
                  </button>
                );
              })}
            </div>

            {/* Horizontal School Filter Pills (Official School Order) */}
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setSchoolFilter("all")}
                className={`px-2.5 py-1 rounded-full text-[10.5px] font-black shrink-0 transition cursor-pointer ${
                  schoolFilter === "all"
                    ? "bg-[#00aeef] text-white shadow-2xs"
                    : "bg-sky-50 text-sky-900 hover:bg-sky-100"
                }`}
              >
                すべて
              </button>
              {schoolStats.map((st) => {
                const cnt = showPlacedInPool ? st.total : st.unplaced;
                const active = schoolFilter === st.school;
                return (
                  <button
                    key={st.school}
                    type="button"
                    onClick={() =>
                      setSchoolFilter((cur) =>
                        cur === st.school ? "all" : st.school
                      )
                    }
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold shrink-0 transition cursor-pointer ${
                      active
                        ? "bg-[#00aeef] text-white shadow-2xs"
                        : cnt === 0
                          ? "bg-slate-100 text-slate-400"
                          : "bg-slate-100 text-slate-700 hover:bg-sky-50 hover:text-sky-800"
                    }`}
                  >
                    {st.school}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Student Pool Grid (Grouped in Official School Order) */}
          <div
            className={`flex-1 overflow-y-auto p-2.5 sm:p-3 space-y-3 ${
              !fullWidthMode && !mobileSheetOpen ? "hidden lg:block" : ""
            }`}
          >
            {groupedPoolItems.length === 0 ? (
              <div className="py-10 text-center text-xs font-bold text-slate-400 space-y-1">
                <Sparkles className="w-6 h-6 mx-auto text-sky-300" />
                <div>
                  {totalUnplacedCount === 0 && !searchQuery && !showPlacedInPool
                    ? "表示対象の生徒をすべてティアへ配置しました！"
                    : "該当する生徒が見つかりません"}
                </div>
              </div>
            ) : (
              groupedPoolItems.map((grp) => (
                <div key={grp.school} className="space-y-1.5">
                  <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs py-1 px-1.5 rounded-lg border border-slate-100">
                    <span className="text-[11px] font-black text-slate-700">
                      {grp.school}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {grp.items.map((item) =>
                      renderTile(
                        item,
                        null,
                        showPlacedInPool && placedTierByItemId.has(item.id)
                      )
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>

      {/* Floating Quick-Assign Bar (Tap a tile -> tap destination tier) */}
      {selectedItem && !continuousTierId && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-40 w-[94vw] max-w-2xl bg-slate-900/95 backdrop-blur-md text-white rounded-2xl border border-slate-700 shadow-2xl p-2.5 sm:p-3 space-y-2 ${
            mobileSheetOpen ? "bottom-[46vh] lg:bottom-4" : "bottom-14 lg:bottom-4"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-9 h-9 rounded-lg overflow-hidden bg-slate-800 shrink-0 border border-slate-700">
                <TierAvatarImage item={selectedItem} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black truncate">
                  {selectedItem.name}
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {selectedItem.school}
                  {selectedCurrentTier
                    ? ` / 現在: ${selectedCurrentTier.label}`
                    : " / 未配置"}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {selectedCurrentTier && (
                <>
                  <button
                    type="button"
                    disabled={selectedIdxInTier <= 0}
                    onClick={() => shiftItemInTier(selectedItem.id, -1)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
                    title="左へ"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={
                      selectedIdxInTier >=
                      selectedCurrentTier.itemIds.length - 1
                    }
                    onClick={() => shiftItemInTier(selectedItem.id, 1)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
                    title="右へ"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      removeItemFromTiers(selectedItem.id);
                      setSelectedId(null);
                    }}
                    className="px-2 py-1 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-[11px] font-black cursor-pointer"
                  >
                    戻す
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                title="閉じる"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {state.tiers.map((tier) => {
              const isHere = selectedCurrentTier?.id === tier.id;
              const lightBg = isLightHexColor(tier.color);
              return (
                <button
                  key={tier.id}
                  type="button"
                  style={{ backgroundColor: tier.color }}
                  onClick={() => {
                    assignItemToTier(selectedItem.id, tier.id);
                    setSelectedId(null);
                  }}
                  className={`flex-1 min-w-[44px] py-1.5 px-2.5 rounded-xl text-xs font-black transition cursor-pointer ${
                    lightBg ? "text-slate-950" : "text-white"
                  } ${
                    isHere
                      ? "ring-2 ring-white brightness-110"
                      : "hover:brightness-110"
                  }`}
                >
                  {tier.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Speed Sort Modal ("1人ずつ仕分け") */}
      {speedSortOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white w-full max-w-md rounded-3xl border border-sky-200 shadow-2xl overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="px-4 py-3 bg-gradient-to-r from-sky-50 to-teal-50 border-b border-sky-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-[#00aeef]" />
                <span className="text-sm font-black text-slate-800">
                  スピード仕分けモード
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSpeedSortOpen(false)}
                className="p-1.5 rounded-full hover:bg-white text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              {/* Progress + Scope Option */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                  <span>
                    進捗: {speedSortPlacedInScope} / {speedSortScopeTotal} 名
                  </span>
                  {schoolFilter !== "all" && (
                    <label className="inline-flex items-center gap-1 cursor-pointer text-sky-800">
                      <input
                        type="checkbox"
                        checked={speedSortRespectSchool}
                        onChange={(e) =>
                          setSpeedSortRespectSchool(e.target.checked)
                        }
                        className="accent-[#00aeef] w-3.5 h-3.5"
                      />
                      <span>{schoolFilter}のみ</span>
                    </label>
                  )}
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#00aeef] to-teal-500 transition-all"
                    style={{
                      width: `${
                        speedSortScopeTotal > 0
                          ? Math.round(
                              (speedSortPlacedInScope / speedSortScopeTotal) *
                                100
                            )
                          : 100
                      }%`,
                    }}
                  />
                </div>
              </div>

              {/* Current Card */}
              {currentSpeedItem ? (
                <div className="flex flex-col items-center text-center space-y-2.5 py-2">
                  <div className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-2xl overflow-hidden border-2 border-sky-200 bg-slate-100 shadow-md">
                    <TierAvatarImage item={currentSpeedItem} />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg font-black text-slate-900">
                      {currentSpeedItem.name}
                    </h3>
                    <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold">
                      <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800">
                        {currentSpeedItem.school}
                      </span>
                      {currentSpeedItem.club && (
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                          {currentSpeedItem.club}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-10 text-center space-y-2">
                  <Sparkles className="w-8 h-8 text-teal-500 mx-auto" />
                  <p className="text-sm font-black text-slate-800">
                    対象の生徒をすべて仕分けました！
                  </p>
                </div>
              )}

              {/* Big Thumb-Friendly Tier Buttons */}
              {currentSpeedItem && (
                <div className="grid grid-cols-3 gap-2">
                  {state.tiers.map((tier, idx) => {
                    const lightBg = isLightHexColor(tier.color);
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        style={{ backgroundColor: tier.color }}
                        onClick={() =>
                          assignItemToTier(currentSpeedItem.id, tier.id)
                        }
                        className={`relative py-3 px-2 rounded-2xl font-black text-base shadow-xs hover:brightness-105 active:scale-95 transition cursor-pointer ${
                          lightBg ? "text-slate-950" : "text-white"
                        }`}
                      >
                        {tier.label}
                        {idx < 9 && (
                          <span className="hidden sm:inline-block absolute top-1 right-2 text-[9px] opacity-65 font-bold">
                            {idx + 1}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Footer Controls */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>1つ戻す</span>
                </button>

                {currentSpeedItem ? (
                  <button
                    type="button"
                    onClick={() =>
                      setSpeedSkippedIds((prev) => [
                        ...prev,
                        currentSpeedItem.id,
                      ])
                    }
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-xs font-bold text-sky-800 cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span>あとで決める (Space)</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSpeedSortOpen(false)}
                    className="px-4 py-2 rounded-xl bg-[#00aeef] text-white text-xs font-black cursor-pointer"
                  >
                    ティア表を見る
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cursor-following floating card during Pointer drag */}
      {draggingItemId && scopedItemMap.has(draggingItemId) && (
        <div
          ref={floatingCardRef}
          style={{
            transform: `translate3d(${initialDragPosRef.current.x}px, ${initialDragPosRef.current.y}px, 0) translate(-50%, -50%)`,
          }}
          className={`fixed top-0 left-0 z-50 pointer-events-none rounded-lg overflow-hidden border-2 border-[#00aeef] shadow-2xl scale-105 bg-slate-100 ${sizeCfg.box}`}
        >
          <TierAvatarImage item={scopedItemMap.get(draggingItemId)!} />
        </div>
      )}
    </div>
  );
}

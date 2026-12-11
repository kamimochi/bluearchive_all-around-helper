"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback, useDeferredValue } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import eventsCatalogRaw from "@/lib/eventsCatalog.json";
import { SchaleHeader } from "@/components/SchaleHeader";
import {
  GalleryTab,
  EpisodeAppearance,
  GallerySpriteItem,
  GalleryImageItem,
  GalleryYonkomaItem,
  YonkomaRegionFilter,
  YonkomaSortOrder,
  GALLERY_PAGE_BATCH_SIZE as PAGE_BATCH_SIZE,
} from "@/components/gallery/types";
import { GalleryFilterBar } from "@/components/gallery/GalleryFilterBar";
import { GalleryAppearancesPanel } from "@/components/gallery/GalleryAppearancesPanel";
import { GalleryYonkomaInfoPanel } from "@/components/gallery/GalleryYonkomaInfoPanel";

const GalleryTheaterModal = dynamic(
  () =>
    import("@/components/gallery/GalleryTheaterModal").then(
      (mod) => mod.GalleryTheaterModal
    ),
  { ssr: false }
);
import {
  includesHiragana,
  matchesParsedQuery,
  parseSearchQuery,
} from "@/lib/searchQueryParser";
import { fetchCachedJsonStrict } from "@/lib/clientDataCache";
import { isArchivedUnreleasedNpc } from "@/lib/tierListHelpers";
import {
  R2_PUBLIC_BASE_URL,
  toR2AssetUrl,
  toR2MirrorApiUrl,
  toR2ThumbUrl,
} from "@/lib/r2Assets";
import {
  loadStudentMediaCatalog,
  type StudentMediaCatalog,
  type StudentMediaItem,
} from "@/lib/studentMediaCatalog";
import {
  getWikiFileUrl,
  getWikiThumbUrl,
  toWikiThumbFromUrl,
  getFastThumbUrl,
} from "@/lib/wikiImageUrl";
import {
  S2_POSE_LABELS,
  isS2Expression,
  extractBaseExprNumber,
  formatExpressionButtonLabel,
  ensureExpressionLabelsLoaded,
} from "@/lib/expressionLabels";
import {
  Images,
  Search,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Maximize2,
  X,
  Image as ImageIcon,
  Sparkles,
  MapPin,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Users,
  Smile,
  Layers,
  Filter,
  ShieldAlert,
} from "lucide-react";

interface EventCatalogEntry {
  fullTitle: string;
  openJp: number;
}

const EVENTS_CATALOG = eventsCatalogRaw as EventCatalogEntry[];

const EVENT_OPEN_MAP = new Map<string, number>(
  EVENTS_CATALOG.map((e) => [e.fullTitle, e.openJp])
);

const MAIN_VOLUME_ORDER: string[] = [
  "プロローグ",
  "Vol.1 対策委員会編",
  "Vol.2 時計じかけの花のパヴァーヌ編",
  "Vol.3 エデン条約編",
  "Vol.4 カルバノグの兎編",
  "Vol.5 百花繚乱編",
  "Vol.6 過ぎ去りし刻のオラトリオ編",
  "Final. あまねく奇跡の始発点編",
  "Ex. デカグラマトン編",
  "Vol.0 連邦生徒会編",
  "Vol.1 炎と影編",
  "Vol.2 オデュッセイア編",
  "Ex. ロア追跡編",
];

function getMainVolumeRank(volume: string): number {
  const idx = MAIN_VOLUME_ORDER.indexOf(volume);
  return idx >= 0 ? idx : 999;
}

function getAppearanceSortTuple(category: string, volume: string): [number, number] {
  if (category === "main") {
    return [0, getMainVolumeRank(volume)];
  }
  if (category === "event") {
    return [1, EVENT_OPEN_MAP.get(volume) ?? Number.MAX_SAFE_INTEGER];
  }
  if (category === "group") return [2, 0];
  if (category === "mini") return [3, 0];
  if (category === "bond") return [4, 0];
  return [5, 0];
}

function compareVolumeChrono(
  a: { category: string; volume: string },
  b: { category: string; volume: string }
): number {
  const [ca, ra] = getAppearanceSortTuple(a.category, a.volume);
  const [cb, rb] = getAppearanceSortTuple(b.category, b.volume);
  if (ca !== cb) return ca - cb;
  if (ra !== rb) return ra - rb;
  return a.volume.localeCompare(b.volume, "ja");
}

// In-memory module cache so revisiting tabs or route never re-fetches
const galleryDataCache: {
  episodes?: EpisodeAppearance[];
  episodesPromise?: Promise<EpisodeAppearance[]>;
  characters?: GallerySpriteItem[];
  mobs?: GallerySpriteItem[];
  stills?: GalleryImageItem[];
  backgrounds?: GalleryImageItem[];
  yonkoma?: GalleryYonkomaItem[];
} = {};

function extractYonkomaEpisodeNumber(label: string): number | null {
  const m = String(label || "").match(/第\s*0*(\d+)\s*話/);
  if (m) return Number(m[1]);
  const mHash = String(label || "").match(/#0*(\d+)/);
  if (mHash) return Number(mHash[1]);
  return null;
}

function extractFileNameFromR2Key(r2Key: string): string {
  const seg = r2Key.split("/").pop() || r2Key;
  try {
    return decodeURIComponent(seg);
  } catch {
    return seg;
  }
}

function buildYonkomaGalleryItems(catalog: StudentMediaCatalog): GalleryYonkomaItem[] {
  const jpCharsByIdx = new Map<number, string[]>();
  const enCharsByIdx = new Map<number, string[]>();

  for (const [baseName, rec] of Object.entries(catalog.byBase || {})) {
    for (const idx of rec.y || []) {
      const list = jpCharsByIdx.get(idx);
      if (list) {
        if (!list.includes(baseName)) list.push(baseName);
      } else {
        jpCharsByIdx.set(idx, [baseName]);
      }
    }
    for (const idx of rec.ye || []) {
      const list = enCharsByIdx.get(idx);
      if (list) {
        if (!list.includes(baseName)) list.push(baseName);
      } else {
        enCharsByIdx.set(idx, [baseName]);
      }
    }
  }

  const mapSection = (
    items: StudentMediaItem[],
    region: "jp" | "global",
    seriesTitle: string,
    charsByIdx: Map<number, string[]>
  ): GalleryYonkomaItem[] =>
    items.map((item, idx) => {
      const url = `${R2_PUBLIC_BASE_URL}/${item.k}`;
      const chars = [...(charsByIdx.get(idx) || [])].sort((a, b) =>
        a.localeCompare(b, "ja")
      );
      return {
        id: `${region}:${item.k}`,
        r2Key: item.k,
        url,
        thumbUrl: toR2ThumbUrl(url, 360),
        region,
        seriesTitle,
        label: item.l,
        episodeNumber: extractYonkomaEpisodeNumber(item.l),
        subOrder: idx,
        caption: item.c,
        xUrl: item.x,
        characters: chars,
        fileName: extractFileNameFromR2Key(item.k),
      };
    });

  return [
    ...mapSection(
      catalog.yonkoma || [],
      "jp",
      "ぶるーあーかいぶっ！",
      jpCharsByIdx
    ),
    ...mapSection(
      catalog.yonkomaEn || [],
      "global",
      "公式4コマ（海外版）",
      enCharsByIdx
    ),
  ];
}

async function loadGalleryEpisodes(): Promise<EpisodeAppearance[]> {
  if (galleryDataCache.episodes) return galleryDataCache.episodes;
  if (!galleryDataCache.episodesPromise) {
    galleryDataCache.episodesPromise = fetchCachedJsonStrict<EpisodeAppearance[]>(
      "/data/galleryEpisodes.json"
    )
      .then((eps) => {
        galleryDataCache.episodes = eps;
        return eps;
      })
      .catch((err) => {
        galleryDataCache.episodesPromise = undefined;
        throw err;
      });
  }
  return galleryDataCache.episodesPromise;
}

export default function GalleryPage() {
  // Active tab & lazy-loaded datasets
  const [activeTab, setActiveTab] = useState<GalleryTab>("characters");
  const [charactersData, setCharactersData] = useState<GallerySpriteItem[]>(
    () => galleryDataCache.characters || []
  );
  const [mobsData, setMobsData] = useState<GallerySpriteItem[]>(
    () => galleryDataCache.mobs || []
  );
  const [stillsData, setStillsData] = useState<GalleryImageItem[]>(
    () => galleryDataCache.stills || []
  );
  const [backgroundsData, setBackgroundsData] = useState<GalleryImageItem[]>(
    () => galleryDataCache.backgrounds || []
  );
  const [yonkomaData, setYonkomaData] = useState<GalleryYonkomaItem[]>(
    () => galleryDataCache.yonkoma || []
  );
  const [loadingTab, setLoadingTab] = useState<GalleryTab | null>(null);
  const [tabError, setTabError] = useState("");

  // Filters & Default Sort = 50音順 ("name")
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [charSubFilter, setCharSubFilter] = useState<
    "all" | "unimpl_outfit" | "unimpl_student"
  >("all");
  const [mobSubFilter, setMobSubFilter] = useState<
    "all" | "mob_student" | "enemy_boss"
  >("all");
  const [stillSubFilter, setStillSubFilter] = useState<
    "all" | "still" | "popup" | "pv"
  >("all");
  const [pvGroupFilter, setPvGroupFilter] = useState<string>("all");
  const [storyCatFilter, setStoryCatFilter] = useState<string>("all");
  const [locationFilter, setLocationFilter] = useState<string>("all");
  const [sortOrder, setSortOrder] = useState<"name" | "appearances">("name");
  const [yonkomaRegionFilter, setYonkomaRegionFilter] =
    useState<YonkomaRegionFilter>("jp");
  const [yonkomaStudentFilter, setYonkomaStudentFilter] =
    useState<string>("all");
  const [yonkomaSortOrder, setYonkomaSortOrder] =
    useState<YonkomaSortOrder>("newest");
  const [showWounded, setShowWounded] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_BATCH_SIZE);
  const listSentinelRef = useRef<HTMLDivElement | null>(null);

  // Selection & Mobile view state
  const [selectedId, setSelectedId] = useState<string>("");
  const [mobileView, setMobileView] = useState<"list" | "detail">("list");
  const [showAllEpisodes, setShowAllEpisodes] = useState(false);

  // Visual stage state
  const [selectedExpr, setSelectedExpr] = useState<string>("00");
  const [exprPoseGroup, setExprPoseGroup] = useState<"normal" | "s2">("normal");
  const [exprThumbMode, setExprThumbMode] = useState<boolean>(false);
  const [, setExprLabelsVersion] = useState<number>(0);
  const [showSpriteBg, setShowSpriteBg] = useState(true);
  const [isTheaterOpen, setIsTheaterOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get("tab") as GalleryTab | null;
    if (
      tabParam === "characters" ||
      tabParam === "mobs" ||
      tabParam === "stills" ||
      tabParam === "backgrounds" ||
      tabParam === "yonkoma"
    ) {
      setActiveTab(tabParam);
    }
    const qParam = params.get("q");
    if (qParam) setSearchQuery(qParam);
    const regionParam = params.get("region");
    if (regionParam === "jp" || regionParam === "global" || regionParam === "all") {
      setYonkomaRegionFilter(regionParam);
    }
    const studentParam = params.get("student");
    if (studentParam) setYonkomaStudentFilter(studentParam);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void ensureExpressionLabelsLoaded().then(() => {
      if (!cancelled) setExprLabelsVersion((v) => v + 1);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Zoom / Pan gesture state (matching /students)
  const [viewerScale, setViewerScale] = useState(1.0);
  const [viewerOffset, setViewerOffset] = useState({ x: 0, y: 0 });
  const viewerScaleRef = useRef(viewerScale);
  const viewerOffsetRef = useRef(viewerOffset);
  viewerScaleRef.current = viewerScale;
  viewerOffsetRef.current = viewerOffset;

  const viewerGestureRef = useRef<{
    mode: "none" | "pan" | "pinch";
    pointerId: number | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    pinchStartDist: number;
    pinchStartScale: number;
  }>({
    mode: "none",
    pointerId: null,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    pinchStartDist: 0,
    pinchStartScale: 1,
  });

  // Lazy fetch per activeTab
  const loadTabDataset = useCallback(async (tab: GalleryTab) => {
    setTabError("");
    if (tab === "characters" && galleryDataCache.characters) {
      setCharactersData(galleryDataCache.characters);
      return;
    }
    if (tab === "mobs" && galleryDataCache.mobs) {
      setMobsData(galleryDataCache.mobs);
      return;
    }
    if (tab === "stills" && galleryDataCache.stills) {
      setStillsData(galleryDataCache.stills);
      return;
    }
    if (tab === "backgrounds" && galleryDataCache.backgrounds) {
      setBackgroundsData(galleryDataCache.backgrounds);
      return;
    }
    if (tab === "yonkoma" && galleryDataCache.yonkoma) {
      setYonkomaData(galleryDataCache.yonkoma);
      return;
    }

    setLoadingTab(tab);
    try {
      if (tab === "yonkoma") {
        const catalog = await loadStudentMediaCatalog();
        if (!catalog) {
          throw new Error("Failed to load studentMediaCatalog");
        }
        const list = buildYonkomaGalleryItems(catalog);
        galleryDataCache.yonkoma = list;
        setYonkomaData(list);
        return;
      }

      const urlMap: Record<Exclude<GalleryTab, "yonkoma">, string> = {
        characters: "/data/galleryCharacters.json",
        mobs: "/data/galleryMobs.json",
        stills: "/data/galleryStills.json",
        backgrounds: "/data/galleryBackgrounds.json",
      };
      const [episodes, rawJson] = await Promise.all([
        loadGalleryEpisodes(),
        fetchCachedJsonStrict<
          Array<
            (GallerySpriteItem | GalleryImageItem) & {
              appearances?: EpisodeAppearance[];
              a?: number[];
            }
          >
        >(urlMap[tab]),
      ]);

      const hydrateAppearances = <T extends { appearances?: EpisodeAppearance[]; a?: number[] }>(
        list: T[]
      ) =>
        list.map((it) => {
          if (Array.isArray(it.appearances)) return it;
          const { a, ...rest } = it;
          return {
            ...rest,
            appearances: (a || [])
              .map((idx: number) => episodes[idx])
              .filter(Boolean),
          };
        });

      const hydrated = hydrateAppearances(rawJson);

      if (tab === "characters") {
        const list = hydrated as unknown as GallerySpriteItem[];
        galleryDataCache.characters = list;
        setCharactersData(list);
      } else if (tab === "mobs") {
        const list = hydrated as unknown as GallerySpriteItem[];
        galleryDataCache.mobs = list;
        setMobsData(list);
      } else if (tab === "stills") {
        const list = hydrated as unknown as GalleryImageItem[];
        galleryDataCache.stills = list;
        setStillsData(list);
      } else if (tab === "backgrounds") {
        const list = hydrated as unknown as GalleryImageItem[];
        galleryDataCache.backgrounds = list;
        setBackgroundsData(list);
      }
    } catch {
      setTabError("ギャラリーデータの読み込みに失敗しました。");
    } finally {
      setLoadingTab(null);
    }
  }, []);

  useEffect(() => {
    loadTabDataset(activeTab);
  }, [activeTab, loadTabDataset]);

  const touchSwipeRef = useRef<{ x: number; y: number } | null>(null);

  const handleTabChange = (tab: GalleryTab) => {
    setActiveTab(tab);
    setLocationFilter("all");
    setStoryCatFilter("all");
    setStillSubFilter("all");
    setPvGroupFilter("all");
    setYonkomaStudentFilter("all");
    setSearchQuery("");
    setVisibleCount(PAGE_BATCH_SIZE);
    setSelectedId("");
    setMobileView("list");
    setShowAllEpisodes(false);
    setViewerScale(1.0);
    setViewerOffset({ x: 0, y: 0 });
  };

  const pvGroupOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of stillsData) {
      if (item.kind === "pv" && item.pvGroup) {
        counts.set(item.pvGroup, (counts.get(item.pvGroup) || 0) + 1);
      }
    }
    const order = (g: string) => {
      if (g === "その他PV") return 9999;
      const m = g.match(/PV(\d+(?:\.\d+)?)/i);
      return m ? Math.round(parseFloat(m[1]) * 10) : 9000;
    };
    return Array.from(counts.entries())
      .sort((a, b) => order(a[0]) - order(b[0]))
      .map(([group, count]) => ({ group, count }));
  }, [stillsData]);

  // Build "どこで使われてるか" location filter options sorted:
  // Main Story Order -> Event Story (Oldest -> Newest) -> Group -> Mini
  // Excludes "bond" entries (which only show student names as volume).
  const locationOptions = useMemo(() => {
    const items: { appearances: EpisodeAppearance[] }[] =
      activeTab === "characters"
        ? charactersData
        : activeTab === "mobs"
        ? mobsData
        : activeTab === "stills"
        ? stillsData
        : backgroundsData;

    const volumeMeta = new Map<
      string,
      { category: string; volume: string; count: number }
    >();

    for (const item of items) {
      const seenKeys = new Set<string>();
      for (const ap of item.appearances) {
        // Exclude bare student-name volumes (bond stories)
        if (ap.category === "bond") continue;
        if (storyCatFilter !== "all" && ap.category !== storyCatFilter) continue;
        if (!ap.volume) continue;

        const key = `${ap.category}::${ap.volume}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        const prev = volumeMeta.get(key);
        if (prev) {
          prev.count += 1;
        } else {
          volumeMeta.set(key, {
            category: ap.category,
            volume: ap.volume,
            count: 1,
          });
        }
      }
    }

    const catTag: Record<string, string> = {
      main: "メイン",
      event: "イベント",
      group: "グループ",
      mini: "ミニ",
    };

    return Array.from(volumeMeta.values())
      .sort(compareVolumeChrono)
      .map((m) => ({
        value: m.volume,
        label: `[${catTag[m.category] || m.category}] ${m.volume} (${m.count})`,
      }));
  }, [
    activeTab,
    charactersData,
    mobsData,
    stillsData,
    backgroundsData,
    storyCatFilter,
  ]);

  // Filtered sprite lists (Characters OR Mobs)
  const filteredSprites = useMemo(() => {
    if (activeTab !== "characters" && activeTab !== "mobs") return [];
    const source = activeTab === "characters" ? charactersData : mobsData;
    const subFilter = activeTab === "characters" ? charSubFilter : mobSubFilter;
    const q = deferredSearchQuery.trim();

    const list = source.filter((item) => {
      if (item.spritePrefix === "FX_TEX_Nao_Original_Card") return false;
      if (
        !showWounded &&
        (item.name.includes("負傷") || item.variant.includes("負傷"))
      ) {
        return false;
      }
      if (subFilter !== "all" && item.category !== subFilter) return false;
      if (storyCatFilter !== "all") {
        if (!item.appearances.some((ap) => ap.category === storyCatFilter)) {
          return false;
        }
      }
      if (locationFilter !== "all") {
        if (
          !item.appearances.some(
            (ap) =>
              ap.category !== "bond" &&
              ap.volume === locationFilter &&
              (storyCatFilter === "all" || ap.category === storyCatFilter)
          )
        ) {
          return false;
        }
      }
      if (q) {
        const hitMeta =
          includesHiragana(
            `${item.name} ${item.baseName} ${item.variant} ${item.affiliation} ${item.spritePrefix}`,
            q
          ) ||
          item.appearances.some((ap) =>
            includesHiragana(`${ap.volume} ${ap.title}`, q, false)
          );
        if (!hitMeta) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      const aArch = isArchivedUnreleasedNpc(a) ? 1 : 0;
      const bArch = isArchivedUnreleasedNpc(b) ? 1 : 0;
      if (aArch !== bArch) return aArch - bArch;
      if (sortOrder === "appearances") {
        return (
          b.appearances.length - a.appearances.length ||
          a.name.localeCompare(b.name, "ja")
        );
      }
      return a.name.localeCompare(b.name, "ja");
    });
  }, [
    activeTab,
    charactersData,
    mobsData,
    charSubFilter,
    mobSubFilter,
    storyCatFilter,
    locationFilter,
    deferredSearchQuery,
    sortOrder,
    showWounded,
  ]);

  // Filtered stills / backgrounds
  const filteredImages = useMemo(() => {
    if (activeTab !== "stills" && activeTab !== "backgrounds") return [];
    const source = activeTab === "stills" ? stillsData : backgroundsData;
    const q = deferredSearchQuery.trim();

    const list = source.filter((item) => {
      if (activeTab === "stills") {
        const itemKind = item.kind || "still";
        if (stillSubFilter !== "all" && itemKind !== stillSubFilter) {
          return false;
        }
        if (
          stillSubFilter === "pv" &&
          pvGroupFilter !== "all" &&
          item.pvGroup !== pvGroupFilter
        ) {
          return false;
        }
      }
      if (storyCatFilter !== "all") {
        if (!item.appearances.some((ap) => ap.category === storyCatFilter)) {
          return false;
        }
      }
      if (locationFilter !== "all") {
        if (
          !item.appearances.some(
            (ap) =>
              ap.category !== "bond" &&
              ap.volume === locationFilter &&
              (storyCatFilter === "all" || ap.category === storyCatFilter)
          )
        ) {
          return false;
        }
      }
      if (q) {
        const hit =
          includesHiragana(
            `${item.fileName} ${item.groupLabel}`,
            q
          ) ||
          item.appearances.some((ap) =>
            includesHiragana(`${ap.volume} ${ap.title}`, q, false)
          );
        if (!hit) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (activeTab === "stills" && stillSubFilter === "pv" && sortOrder === "name") {
        return (
          (a.pvOrder ?? 999999) - (b.pvOrder ?? 999999) ||
          a.fileName.localeCompare(b.fileName, undefined, { numeric: true })
        );
      }
      if (sortOrder === "appearances") {
        return (
          b.appearances.length - a.appearances.length ||
          a.fileName.localeCompare(b.fileName, "ja", { numeric: true })
        );
      }
      return a.fileName.localeCompare(b.fileName, "ja", { numeric: true });
    });
  }, [
    activeTab,
    stillsData,
    backgroundsData,
    stillSubFilter,
    pvGroupFilter,
    storyCatFilter,
    locationFilter,
    deferredSearchQuery,
    sortOrder,
  ]);

  const yonkomaCounts = useMemo(() => {
    let jp = 0;
    let global = 0;
    for (const it of yonkomaData) {
      if (it.region === "jp") jp++;
      else global++;
    }
    return { total: yonkomaData.length, jp, global };
  }, [yonkomaData]);

  const yonkomaStudentOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of yonkomaData) {
      if (yonkomaRegionFilter !== "all" && it.region !== yonkomaRegionFilter) {
        continue;
      }
      for (const ch of it.characters) {
        counts.set(ch, (counts.get(ch) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0], "ja"))
      .map(([name, count]) => ({
        value: name,
        label: `${name} (${count}話)`,
      }));
  }, [yonkomaData, yonkomaRegionFilter]);

  const filteredYonkoma = useMemo(() => {
    if (activeTab !== "yonkoma") return [];
    const parsedQuery = parseSearchQuery(deferredSearchQuery);

    const list = yonkomaData.filter((item) => {
      if (yonkomaRegionFilter !== "all" && item.region !== yonkomaRegionFilter) {
        return false;
      }
      if (
        yonkomaStudentFilter !== "all" &&
        !item.characters.includes(yonkomaStudentFilter)
      ) {
        return false;
      }
      if (parsedQuery.length > 0) {
        const epKeywords =
          item.episodeNumber !== null
            ? `${item.episodeNumber} 第${item.episodeNumber}話 ${item.episodeNumber}話`
            : "";
        const hit = matchesParsedQuery(parsedQuery, {
          text: `${item.label} ${epKeywords} ${item.seriesTitle} ${item.caption || ""} ${item.characters.join(" ")} ${item.fileName}`,
          fields: {
            student: item.characters,
            生徒: item.characters,
            char: item.characters,
            name: item.characters,
            名前: item.characters,
            speaker: item.characters,
            話者: item.characters,
            ep: item.episodeNumber ?? "",
            話: item.episodeNumber ?? "",
            title: `${item.label} ${item.caption || ""}`,
            話名: `${item.label} ${item.caption || ""}`,
            region:
              item.region === "jp"
                ? "jp 日本 日本版"
                : "global en 海外 グローバル グローバル版",
          },
        });
        if (!hit) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      const aHasEp = a.episodeNumber !== null;
      const bHasEp = b.episodeNumber !== null;
      if (aHasEp !== bHasEp) return aHasEp ? -1 : 1;

      if (aHasEp && bHasEp && a.episodeNumber !== b.episodeNumber) {
        const diff = (a.episodeNumber as number) - (b.episodeNumber as number);
        return yonkomaSortOrder === "newest" ? -diff : diff;
      }

      if (a.region !== b.region) {
        return a.region === "jp" ? -1 : 1;
      }

      const subDiff = a.subOrder - b.subOrder;
      if (subDiff !== 0) {
        return yonkomaSortOrder === "newest" ? -subDiff : subDiff;
      }
      return a.label.localeCompare(b.label, "ja", { numeric: true });
    });
  }, [
    activeTab,
    yonkomaData,
    yonkomaRegionFilter,
    yonkomaStudentFilter,
    deferredSearchQuery,
    yonkomaSortOrder,
  ]);

  const isSpriteTab = activeTab === "characters" || activeTab === "mobs";
  const isYonkomaTab = activeTab === "yonkoma";
  const activeTotalCount = isSpriteTab
    ? filteredSprites.length
    : isYonkomaTab
    ? filteredYonkoma.length
    : filteredImages.length;

  // Auto-load next batch when scrolling down left list
  useEffect(() => {
    const el = listSentinelRef.current;
    if (!el || visibleCount >= activeTotalCount) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleCount((prev) =>
            Math.min(prev + PAGE_BATCH_SIZE, activeTotalCount)
          );
        }
      },
      { rootMargin: "400px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visibleCount, activeTotalCount, activeTab]);

  const selectedSprite = useMemo(() => {
    if (!isSpriteTab || filteredSprites.length === 0) return null;
    return (
      filteredSprites.find((c) => c.uid === selectedId) || filteredSprites[0]
    );
  }, [isSpriteTab, filteredSprites, selectedId]);

  const selectedImage = useMemo(() => {
    if (isSpriteTab || isYonkomaTab || filteredImages.length === 0) return null;
    return (
      filteredImages.find((img) => img.id === selectedId) || filteredImages[0]
    );
  }, [isSpriteTab, isYonkomaTab, filteredImages, selectedId]);

  const selectedImageIndex = useMemo(() => {
    if (isSpriteTab || isYonkomaTab || !selectedImage) return -1;
    return filteredImages.findIndex((img) => img.id === selectedImage.id);
  }, [isSpriteTab, isYonkomaTab, filteredImages, selectedImage]);

  const selectedYonkoma = useMemo(() => {
    if (!isYonkomaTab || filteredYonkoma.length === 0) return null;
    return (
      filteredYonkoma.find((item) => item.id === selectedId) ||
      filteredYonkoma[0]
    );
  }, [isYonkomaTab, filteredYonkoma, selectedId]);

  const selectedYonkomaIndex = useMemo(() => {
    if (!isYonkomaTab || !selectedYonkoma) return -1;
    return filteredYonkoma.findIndex((item) => item.id === selectedYonkoma.id);
  }, [isYonkomaTab, filteredYonkoma, selectedYonkoma]);

  const goPrevImage = useCallback(() => {
    if (isSpriteTab) return;
    if (isYonkomaTab) {
      if (filteredYonkoma.length <= 1 || selectedYonkomaIndex < 0) return;
      const prevIdx =
        (selectedYonkomaIndex - 1 + filteredYonkoma.length) %
        filteredYonkoma.length;
      setSelectedId(filteredYonkoma[prevIdx].id);
      if (prevIdx >= visibleCount) setVisibleCount(prevIdx + PAGE_BATCH_SIZE);
      return;
    }
    if (filteredImages.length <= 1 || selectedImageIndex < 0) return;
    const prevIdx = (selectedImageIndex - 1 + filteredImages.length) % filteredImages.length;
    setSelectedId(filteredImages[prevIdx].id);
    if (prevIdx >= visibleCount) setVisibleCount(prevIdx + PAGE_BATCH_SIZE);
  }, [
    isSpriteTab,
    isYonkomaTab,
    filteredYonkoma,
    selectedYonkomaIndex,
    filteredImages,
    selectedImageIndex,
    visibleCount,
  ]);

  const goNextImage = useCallback(() => {
    if (isSpriteTab) return;
    if (isYonkomaTab) {
      if (filteredYonkoma.length <= 1 || selectedYonkomaIndex < 0) return;
      const nextIdx = (selectedYonkomaIndex + 1) % filteredYonkoma.length;
      setSelectedId(filteredYonkoma[nextIdx].id);
      if (nextIdx >= visibleCount) setVisibleCount(nextIdx + PAGE_BATCH_SIZE);
      return;
    }
    if (filteredImages.length <= 1 || selectedImageIndex < 0) return;
    const nextIdx = (selectedImageIndex + 1) % filteredImages.length;
    setSelectedId(filteredImages[nextIdx].id);
    if (nextIdx >= visibleCount) setVisibleCount(nextIdx + PAGE_BATCH_SIZE);
  }, [
    isSpriteTab,
    isYonkomaTab,
    filteredYonkoma,
    selectedYonkomaIndex,
    filteredImages,
    selectedImageIndex,
    visibleCount,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft") {
        if (!isSpriteTab) {
          e.preventDefault();
          goPrevImage();
        }
      } else if (e.key === "ArrowRight") {
        if (!isSpriteTab) {
          e.preventDefault();
          goNextImage();
        }
      } else if (e.key === "Escape" && isTheaterOpen) {
        setIsTheaterOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isSpriteTab, goPrevImage, goNextImage, isTheaterOpen]);

  const currentSelectedKey = isSpriteTab
    ? selectedSprite?.uid || ""
    : isYonkomaTab
    ? selectedYonkoma?.id || ""
    : selectedImage?.id || "";

  useEffect(() => {
    setViewerScale(1.0);
    setViewerOffset({ x: 0, y: 0 });
    setShowAllEpisodes(false);
    setExprPoseGroup("normal");
    if (isSpriteTab && selectedSprite) {
      setSelectedExpr(
        selectedSprite.expressions.includes("00")
          ? "00"
          : selectedSprite.expressions[0] || "00"
      );
    }
  }, [currentSelectedKey, isSpriteTab, selectedSprite]);

  // Keep viewer prevent page zoom handler identical to /students
  const viewerWheelCleanupRef = useRef<(() => void) | null>(null);
  const bindViewerPreventPageZoom = useCallback((el: HTMLDivElement | null) => {
    if (viewerWheelCleanupRef.current) {
      viewerWheelCleanupRef.current();
      viewerWheelCleanupRef.current = null;
    }
    if (!el) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setViewerScale((prev) =>
        Math.min(Math.max(Number((prev + delta).toFixed(2)), 0.25), 4.0)
      );
    };

    const handleNativeTouchMove = (e: TouchEvent) => {
      if (
        e.touches.length === 1 &&
        (e.target as HTMLElement | null)?.closest("[data-allow-scroll='true']")
      ) {
        return;
      }
      if (e.cancelable) e.preventDefault();
    };

    el.addEventListener("wheel", handleNativeWheel, { passive: false });
    el.addEventListener("touchmove", handleNativeTouchMove, { passive: false });
    viewerWheelCleanupRef.current = () => {
      el.removeEventListener("wheel", handleNativeWheel);
      el.removeEventListener("touchmove", handleNativeTouchMove);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (viewerWheelCleanupRef.current) {
        viewerWheelCleanupRef.current();
      }
    };
  }, []);

  const handleViewerPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    if (e.button !== 0) return;
    viewerGestureRef.current = {
      mode: "pan",
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: viewerOffsetRef.current.x,
      origY: viewerOffsetRef.current.y,
      pinchStartDist: 0,
      pinchStartScale: viewerScaleRef.current,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleViewerPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    const g = viewerGestureRef.current;
    if (g.mode !== "pan" || g.pointerId !== e.pointerId) return;
    setViewerOffset({
      x: g.origX + (e.clientX - g.startX),
      y: g.origY + (e.clientY - g.startY),
    });
  };

  const handleViewerPointerUp = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    if (viewerGestureRef.current.pointerId === e.pointerId) {
      viewerGestureRef.current.mode = "none";
      viewerGestureRef.current.pointerId = null;
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {}
    }
  };

  const handleViewerTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      touchSwipeRef.current = null;
      viewerGestureRef.current = {
        mode: "pinch",
        pointerId: null,
        startX: 0,
        startY: 0,
        origX: viewerOffsetRef.current.x,
        origY: viewerOffsetRef.current.y,
        pinchStartDist: dist || 1,
        pinchStartScale: viewerScaleRef.current,
      };
    } else if (e.touches.length === 1) {
      const t1 = e.touches[0];
      touchSwipeRef.current =
        viewerScaleRef.current <= 1.02 && !isSpriteTab
          ? { x: t1.clientX, y: t1.clientY }
          : null;
      viewerGestureRef.current = {
        mode: "pan",
        pointerId: null,
        startX: t1.clientX,
        startY: t1.clientY,
        origX: viewerOffsetRef.current.x,
        origY: viewerOffsetRef.current.y,
        pinchStartDist: 0,
        pinchStartScale: viewerScaleRef.current,
      };
    }
  };

  const handleViewerTouchMove = (e: React.TouchEvent) => {
    const g = viewerGestureRef.current;
    if (e.touches.length === 2 && g.mode === "pinch") {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const ratio = dist / g.pinchStartDist;
      setViewerScale(
        Math.min(Math.max(Number((g.pinchStartScale * ratio).toFixed(2)), 0.25), 4.0)
      );
    } else if (e.touches.length === 1 && g.mode === "pan") {
      const t1 = e.touches[0];
      setViewerOffset({
        x: g.origX + (t1.clientX - g.startX),
        y: g.origY + (t1.clientY - g.startY),
      });
    }
  };

  const handleViewerTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      const t1 = e.touches[0];
      touchSwipeRef.current = null;
      viewerGestureRef.current = {
        ...viewerGestureRef.current,
        mode: "pan",
        pointerId: null,
        startX: t1.clientX,
        startY: t1.clientY,
        origX: viewerOffsetRef.current.x,
        origY: viewerOffsetRef.current.y,
      };
    } else if (e.touches.length === 0) {
      const sw = touchSwipeRef.current;
      touchSwipeRef.current = null;
      const changed = e.changedTouches?.[0];
      if (sw && changed && viewerScaleRef.current <= 1.02 && !isSpriteTab) {
        const dx = changed.clientX - sw.x;
        const dy = changed.clientY - sw.y;
        if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          if (dx < 0) goNextImage();
          else goPrevImage();
        }
      }
      viewerGestureRef.current.mode = "none";
      viewerGestureRef.current.pointerId = null;
    }
  };

  const handleViewerZoomStep = (delta: number) => {
    setViewerScale((prev) =>
      Math.min(Math.max(Number((prev + delta).toFixed(2)), 0.25), 4.0)
    );
  };

  const handleViewerReset = () => {
    setViewerScale(1.0);
    setViewerOffset({ x: 0, y: 0 });
  };

  // Filtered & chronologically sorted appearances list for the selected item
  const activeAppearances = useMemo(() => {
    const raw = isSpriteTab
      ? selectedSprite?.appearances || []
      : selectedImage?.appearances || [];

    const filtered = raw.filter((ap) => {
      if (storyCatFilter !== "all" && ap.category !== storyCatFilter) return false;
      if (locationFilter !== "all" && ap.volume !== locationFilter) return false;
      return true;
    });

    return [...filtered].sort(compareVolumeChrono);
  }, [isSpriteTab, selectedSprite, selectedImage, storyCatFilter, locationFilter]);

  const renderStage = (isTheater: boolean) => {
    const stageHeightClass = isTheater
      ? "h-full rounded-2xl"
      : "h-[340px] sm:h-[440px] lg:h-[500px] rounded-xl border border-slate-200/80 shadow-inner";

    if (isSpriteTab && selectedSprite) {
      const spriteFile = `${selectedSprite.spritePrefix}${selectedSprite.spriteSep}${selectedExpr}.png`;
      const spriteUrl = getWikiFileUrl(spriteFile);
      const fallbackUrl = getWikiFileUrl(
        `${selectedSprite.spritePrefix}${selectedSprite.spriteSep}${
          selectedSprite.expressions[0] || "00"
        }.png`
      );
      const bgUrl = selectedSprite.bgFile
        ? getWikiFileUrl(selectedSprite.bgFile)
        : toR2AssetUrl(
            "https://schaledb.com/images/background/BG_CraftChamber_Night.jpg"
          );

      const normalExprs = selectedSprite.expressions.filter(
        (ex) => !isS2Expression(ex)
      );
      const s2Exprs = selectedSprite.expressions.filter((ex) =>
        isS2Expression(ex)
      );
      const hasS2 = s2Exprs.length > 0 && normalExprs.length > 0;
      const visibleExprs =
        hasS2 && exprPoseGroup === "s2"
          ? s2Exprs
          : hasS2
          ? normalExprs
          : selectedSprite.expressions;
      const poseLabels = S2_POSE_LABELS[selectedSprite.name] ||
        S2_POSE_LABELS[selectedSprite.baseName] || {
          normal: "通常",
          s2: "S2差分",
        };

      return (
        <div
          className={`relative w-full overflow-hidden bg-slate-900 select-none ${stageHeightClass}`}
        >
          <div
            ref={bindViewerPreventPageZoom}
            className="relative w-full h-full flex items-center justify-center overflow-hidden touch-none overscroll-none cursor-grab active:cursor-grabbing"
            onPointerDown={handleViewerPointerDown}
            onPointerMove={handleViewerPointerMove}
            onPointerUp={handleViewerPointerUp}
            onPointerCancel={handleViewerPointerUp}
            onTouchStart={handleViewerTouchStart}
            onTouchMove={handleViewerTouchMove}
            onTouchEnd={handleViewerTouchEnd}
          >
            {showSpriteBg ? (
              <img
                src={bgUrl}
                alt=""
                draggable={false}
                className="absolute inset-0 w-full h-full object-cover opacity-85 transition-opacity duration-300 pointer-events-none"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = toR2AssetUrl(
                    "https://schaledb.com/images/background/BG_CraftChamber_Night.jpg"
                  );
                }}
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 pointer-events-none" />
            )}

            <div
              className="relative z-10 w-full h-full flex items-center justify-center pointer-events-none"
              style={{
                transform: `translate(${viewerOffset.x}px, ${viewerOffset.y}px) scale(${viewerScale})`,
                transformOrigin: "center center",
              }}
            >
              <img
                key={`${selectedSprite.uid}-${selectedExpr}`}
                src={spriteUrl}
                alt={`${selectedSprite.name} (${selectedExpr})`}
                draggable={false}
                className="h-[94%] w-auto object-contain"
                onError={(e) => {
                  const img = e.currentTarget as HTMLImageElement;
                  if (img.src !== fallbackUrl) {
                    img.src = fallbackUrl;
                  }
                }}
              />
            </div>

            {/* Top-left BG toggle + Zoom controls */}
            <div
              className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1.5"
              onPointerDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setShowSpriteBg((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shadow-md backdrop-blur-md transition cursor-pointer ${
                  showSpriteBg
                    ? "bg-sky-500/90 text-white hover:bg-sky-600"
                    : "bg-slate-800/85 text-slate-300 hover:bg-slate-700"
                }`}
              >
                <ImageIcon className="w-3 h-3" />
                背景 {showSpriteBg ? "ON" : "OFF"}
              </button>

              <div className="inline-flex items-center bg-slate-950/80 backdrop-blur-md rounded-full border border-white/15 shadow-md overflow-hidden">
                <button
                  type="button"
                  onClick={() => handleViewerZoomStep(-0.2)}
                  className="px-2 py-1 text-slate-200 hover:text-white hover:bg-white/10 transition cursor-pointer"
                  title="縮小"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleViewerReset}
                  className="px-2 py-1 text-[10px] font-bold text-sky-300 hover:text-white transition cursor-pointer"
                  title="表示位置と倍率をリセット"
                >
                  {Math.round(viewerScale * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => handleViewerZoomStep(0.2)}
                  className="px-2 py-1 text-slate-200 hover:text-white hover:bg-white/10 transition cursor-pointer"
                  title="拡大"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Top-right hint + Fullscreen */}
            <div
              className="hidden sm:flex items-center gap-2 absolute top-3 right-3 z-20"
              onPointerDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
            >
              <div className="px-2.5 py-1 rounded-full bg-slate-950/65 backdrop-blur-md text-[10px] font-bold text-slate-300 border border-white/10 pointer-events-none">
                ドラッグで移動・ホイール／ピンチで拡大縮小
              </div>
              {!isTheater && (
                <button
                  type="button"
                  onClick={() => setIsTheaterOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/80 hover:bg-slate-800 text-white text-[11px] font-bold border border-white/15 shadow-md transition cursor-pointer"
                >
                  <Maximize2 className="w-3 h-3 text-sky-400" />
                  拡大
                </button>
              )}
            </div>
          </div>

          {/* Expression Selector Bar */}
          {selectedSprite.expressions.length > 1 && (
            <div
              className="absolute bottom-3 left-3 right-3 z-20 flex flex-col gap-1.5 pointer-events-auto"
              onPointerDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
            >
              {hasS2 && (
                <div className="flex items-center gap-1.5 self-start bg-slate-950/85 backdrop-blur-md px-2.5 py-1 rounded-xl border border-white/15 shadow-md">
                  <span className="text-[10px] font-bold text-slate-300 mr-1">
                    ポーズ切替:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setExprPoseGroup("normal");
                      if (
                        isS2Expression(selectedExpr) &&
                        normalExprs.length > 0
                      ) {
                        const targetBase = extractBaseExprNumber(selectedExpr);
                        const match = normalExprs.find(
                          (ex) => extractBaseExprNumber(ex) === targetBase
                        );
                        setSelectedExpr(match || normalExprs[0]);
                      }
                    }}
                    className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      exprPoseGroup === "normal"
                        ? "bg-sky-500 text-white shadow-xs"
                        : "bg-white/10 text-slate-300 hover:bg-white/20"
                    }`}
                  >
                    {poseLabels.normal} ({normalExprs.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExprPoseGroup("s2");
                      if (!isS2Expression(selectedExpr) && s2Exprs.length > 0) {
                        const targetBase = extractBaseExprNumber(selectedExpr);
                        const match = s2Exprs.find(
                          (ex) => extractBaseExprNumber(ex) === targetBase
                        );
                        setSelectedExpr(match || s2Exprs[0]);
                      }
                    }}
                    className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      exprPoseGroup === "s2"
                        ? "bg-indigo-500 text-white shadow-xs"
                        : "bg-white/10 text-slate-300 hover:bg-white/20"
                    }`}
                  >
                    {poseLabels.s2} ({s2Exprs.length})
                  </button>
                </div>
              )}

              <div
                data-allow-scroll="true"
                className="flex items-center gap-1.5 overflow-x-auto bg-slate-950/80 backdrop-blur-md px-3 py-2 rounded-xl border border-white/15 shadow-lg touch-pan-x"
              >
                <div className="shrink-0 flex items-center gap-1.5 pr-2 border-r border-white/15">
                  <span className="text-[10px] font-bold text-amber-300 flex items-center gap-1">
                    <Smile className="w-3.5 h-3.5" />
                    表情 ({visibleExprs.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setExprThumbMode((v) => !v)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold transition cursor-pointer ${
                      exprThumbMode
                        ? "bg-amber-400 text-slate-950"
                        : "bg-white/10 text-slate-300 hover:bg-white/20"
                    }`}
                    title="立ち絵の顔サムネイルで一覧表示"
                  >
                    顔サムネ
                  </button>
                </div>
                {visibleExprs.map((expr) => {
                  const isSelected = selectedExpr === expr;
                  const label = formatExpressionButtonLabel(
                    selectedSprite.name,
                    expr
                  );
                  const exprUrl = getWikiFileUrl(
                    `${selectedSprite.spritePrefix}${selectedSprite.spriteSep}${expr}.png`
                  );
                  const thumbUrl = getFastThumbUrl(exprUrl, 160, 65);
                  return (
                    <button
                      key={expr}
                      type="button"
                      onClick={() => setSelectedExpr(expr)}
                      className={`shrink-0 transition cursor-pointer ${
                        exprThumbMode
                          ? `flex flex-col items-center p-1 rounded-xl border ${
                              isSelected
                                ? "bg-amber-500 text-slate-950 border-amber-300 shadow-sm"
                                : "bg-slate-900/90 text-slate-200 border-white/15 hover:border-sky-400"
                            }`
                          : `px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                              isSelected
                                ? "bg-amber-500 text-slate-950 shadow-sm"
                                : "bg-white/10 text-slate-200 hover:bg-white/20"
                            }`
                      }`}
                    >
                      {exprThumbMode ? (
                        <>
                          <div className="w-11 h-11 rounded-lg overflow-hidden bg-slate-800">
                            <img
                              src={thumbUrl}
                              alt={label}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover object-top scale-150"
                            />
                          </div>
                          <span className="mt-0.5 max-w-[56px] truncate text-[9.5px] font-bold">
                            {label}
                          </span>
                        </>
                      ) : (
                        label
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      );
    }

    // Yonkoma / Stills / Backgrounds full-resolution stage
    const activeTotal = isYonkomaTab
      ? filteredYonkoma.length
      : filteredImages.length;
    const activeIndex = isYonkomaTab
      ? selectedYonkomaIndex
      : selectedImageIndex;
    const imageUrl = isYonkomaTab
      ? selectedYonkoma?.url || ""
      : selectedImage?.url
      ? toR2AssetUrl(selectedImage.url)
      : "";
    const imageAlt = isYonkomaTab
      ? `${selectedYonkoma?.seriesTitle || ""} ${selectedYonkoma?.label || ""}`.trim()
      : selectedImage?.fileName || "";
    const imageStageHeightClass = isTheater
      ? "h-full rounded-2xl"
      : isYonkomaTab
      ? "h-[460px] sm:h-[580px] lg:h-[640px] rounded-xl border border-slate-200/80 shadow-inner"
      : stageHeightClass;
    if (!imageUrl) return null;

    return (
      <div
        className={`relative w-full overflow-hidden bg-slate-950 select-none ${imageStageHeightClass}`}
      >
        <div
          ref={bindViewerPreventPageZoom}
          className="relative w-full h-full flex items-center justify-center overflow-hidden touch-none overscroll-none cursor-grab active:cursor-grabbing"
          onPointerDown={handleViewerPointerDown}
          onPointerMove={handleViewerPointerMove}
          onPointerUp={handleViewerPointerUp}
          onPointerCancel={handleViewerPointerUp}
          onTouchStart={handleViewerTouchStart}
          onTouchMove={handleViewerTouchMove}
          onTouchEnd={handleViewerTouchEnd}
        >
          <div
            className="w-full h-full flex items-center justify-center pointer-events-none"
            style={{
              transform: `translate(${viewerOffset.x}px, ${viewerOffset.y}px) scale(${viewerScale})`,
              transformOrigin: "center center",
            }}
          >
            <img
              key={imageUrl}
              src={imageUrl}
              alt={imageAlt}
              draggable={false}
              className="max-w-full max-h-full w-auto h-auto object-contain"
              onError={(e) => {
                if (isYonkomaTab) return;
                const img = e.currentTarget as HTMLImageElement;
                const rawUrl = selectedImage?.url || "";
                const mirrorUrl = rawUrl.startsWith("https://")
                  ? toR2MirrorApiUrl(rawUrl)
                  : "";
                const localFallback = selectedImage?.id
                  ? `/images/gallery/${encodeURIComponent(selectedImage.id)}.jpg`
                  : "";
                if (
                  mirrorUrl &&
                  !img.dataset.triedMirror &&
                  !img.src.includes("/api/r2-mirror")
                ) {
                  img.dataset.triedMirror = "1";
                  img.src = mirrorUrl;
                } else if (localFallback && !img.src.endsWith(localFallback)) {
                  img.src = localFallback;
                }
              }}
            />
          </div>

          {activeTotal > 1 && (
            <>
              <button
                type="button"
                onClick={goPrevImage}
                onPointerDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-slate-950/75 hover:bg-slate-800/90 text-white border border-white/15 flex items-center justify-center shadow-lg transition cursor-pointer"
                title="前の画像 (←)"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={goNextImage}
                onPointerDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-slate-950/75 hover:bg-slate-800/90 text-white border border-white/15 flex items-center justify-center shadow-lg transition cursor-pointer"
                title="次の画像 (→)"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
              <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-slate-950/75 backdrop-blur-md text-[10px] font-bold text-slate-200 border border-white/10 pointer-events-none">
                {activeIndex + 1} / {activeTotal}
                <span className="hidden sm:inline"> ・ ← → キーでコマ送り</span>
              </div>
            </>
          )}

          {/* Top-left Zoom controls */}
          <div
            className="absolute top-3 left-3 z-20 flex items-center gap-1.5"
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >
            <div className="inline-flex items-center bg-slate-950/80 backdrop-blur-md rounded-full border border-white/15 shadow-md overflow-hidden">
              <button
                type="button"
                onClick={() => handleViewerZoomStep(-0.2)}
                className="px-2.5 py-1 text-slate-200 hover:text-white hover:bg-white/10 transition cursor-pointer"
                title="縮小"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleViewerReset}
                className="px-2 py-1 text-[10px] font-bold text-sky-300 hover:text-white transition cursor-pointer flex items-center gap-1"
                title="表示倍率をリセット"
              >
                <RotateCcw className="w-3 h-3" />
                {Math.round(viewerScale * 100)}%
              </button>
              <button
                type="button"
                onClick={() => handleViewerZoomStep(0.2)}
                className="px-2.5 py-1 text-slate-200 hover:text-white hover:bg-white/10 transition cursor-pointer"
                title="拡大"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Top-right hint + Fullscreen */}
          <div
            className="hidden sm:flex items-center gap-2 absolute top-3 right-3 z-20"
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >
            <div className="px-2.5 py-1 rounded-full bg-slate-950/65 backdrop-blur-md text-[10px] font-bold text-slate-300 border border-white/10 pointer-events-none">
              ドラッグで移動・ホイール／ピンチで拡大縮小
            </div>
            {!isTheater && (
              <button
                type="button"
                onClick={() => setIsTheaterOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/80 hover:bg-slate-800 text-white text-[11px] font-bold border border-white/15 shadow-md transition cursor-pointer"
              >
                <Maximize2 className="w-3 h-3 text-sky-400" />
                拡大
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const visibleSprites = filteredSprites.slice(0, visibleCount);
  const visibleImages = filteredImages.slice(0, visibleCount);
  const visibleYonkoma = filteredYonkoma.slice(0, visibleCount);
  const hasMoreItems = activeTotalCount > visibleCount;

  const handleResetFilters = useCallback(() => {
    setSearchQuery("");
    setStoryCatFilter("all");
    setLocationFilter("all");
    setCharSubFilter("all");
    setMobSubFilter("all");
    setStillSubFilter("all");
    setPvGroupFilter("all");
    setYonkomaRegionFilter("jp");
    setYonkomaStudentFilter("all");
    setVisibleCount(PAGE_BATCH_SIZE);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#f3f7fa]">
      <SchaleHeader
        activePage="gallery"
        extraRight={
          <Link
            href="/students"
            className="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-bold flex items-center gap-1.5 border border-sky-200/80 transition"
          >
            <Users className="w-3.5 h-3.5 text-[#00aeef]" />
            <span className="hidden sm:inline">実装済み生徒DB</span>
          </Link>
        }
      />

      <GalleryFilterBar
        activeTab={activeTab}
        onTabChange={handleTabChange}
        counts={{
          characters: charactersData.length,
          stills: stillsData.length,
          mobs: mobsData.length,
          backgrounds: backgroundsData.length,
          yonkoma: yonkomaCounts.total,
          yonkomaJp: yonkomaCounts.jp,
          yonkomaGlobal: yonkomaCounts.global,
        }}
        isSpriteTab={isSpriteTab}
        isYonkomaTab={isYonkomaTab}
        searchQuery={searchQuery}
        onSearchQueryChange={(q) => {
          setSearchQuery(q);
          setVisibleCount(PAGE_BATCH_SIZE);
        }}
        storyCatFilter={storyCatFilter}
        onStoryCatFilterChange={(cat) => {
          setStoryCatFilter(cat);
          setLocationFilter("all");
          setVisibleCount(PAGE_BATCH_SIZE);
        }}
        locationFilter={locationFilter}
        onLocationFilterChange={(loc) => {
          setLocationFilter(loc);
          setVisibleCount(PAGE_BATCH_SIZE);
        }}
        locationOptions={locationOptions}
        sortOrder={sortOrder}
        onSortOrderChange={setSortOrder}
        yonkomaRegionFilter={yonkomaRegionFilter}
        onYonkomaRegionFilterChange={(region) => {
          setYonkomaRegionFilter(region);
          setYonkomaStudentFilter("all");
          setVisibleCount(PAGE_BATCH_SIZE);
        }}
        yonkomaStudentFilter={yonkomaStudentFilter}
        onYonkomaStudentFilterChange={(st) => {
          setYonkomaStudentFilter(st);
          setVisibleCount(PAGE_BATCH_SIZE);
        }}
        yonkomaStudentOptions={yonkomaStudentOptions}
        yonkomaSortOrder={yonkomaSortOrder}
        onYonkomaSortOrderChange={(sort) => {
          setYonkomaSortOrder(sort);
          setVisibleCount(PAGE_BATCH_SIZE);
        }}
        charSubFilter={charSubFilter}
        onCharSubFilterChange={(sub) => {
          setCharSubFilter(sub);
          setVisibleCount(PAGE_BATCH_SIZE);
        }}
        mobSubFilter={mobSubFilter}
        onMobSubFilterChange={(sub) => {
          setMobSubFilter(sub);
          setVisibleCount(PAGE_BATCH_SIZE);
        }}
        stillSubFilter={stillSubFilter}
        onStillSubFilterChange={(sub) => {
          setStillSubFilter(sub);
          if (sub !== "pv") setPvGroupFilter("all");
          setVisibleCount(PAGE_BATCH_SIZE);
        }}
        pvGroupFilter={pvGroupFilter}
        onPvGroupFilterChange={(group) => {
          setPvGroupFilter(group);
          setVisibleCount(PAGE_BATCH_SIZE);
        }}
        pvGroupOptions={pvGroupOptions}
        showWounded={showWounded}
        onToggleWounded={() => {
          setShowWounded((v) => !v);
          setVisibleCount(PAGE_BATCH_SIZE);
        }}
        onResetFilters={handleResetFilters}
        activeTotalCount={activeTotalCount}
      />

      <main className="max-w-7xl w-full mx-auto flex-1 px-3 sm:px-6 pt-4 pb-4 sm:pb-5 space-y-4">

        {/* Loading or Error for Active Tab */}
        {loadingTab === activeTab ? (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
            <div className="w-8 h-8 border-3 border-sky-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-bold">データを読み込み中...</p>
          </div>
        ) : tabError ? (
          <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center text-rose-600 text-xs font-bold">
            {tabError}
          </div>
        ) : (
          /* Main 2-Column PC Layout / Mobile List⇔Detail Switch */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Pane: Scrollable Fast-Thumbnail Grid */}
            <div
              className={`lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-3 shadow-2xs flex flex-col lg:h-[calc(100vh-235px)] lg:sticky lg:top-20 ${
                mobileView === "detail" ? "hidden lg:flex" : "flex"
              }`}
            >
              {activeTotalCount === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-16 text-slate-400 text-xs font-bold gap-2">
                  <Images className="w-8 h-8 opacity-40" />
                  該当する項目がありません
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto pr-1 space-y-3">
                  {/* Characters & Mobs Grid (lightweight 150px WebP thumbnails) */}
                  {isSpriteTab && (() => {
                    const renderSpriteCard = (item: GallerySpriteItem, archived = false) => {
                      const isSelected = selectedSprite?.uid === item.uid;
                      const firstExpr = item.expressions[0] || "00";
                      const fileName = `${item.spritePrefix}${item.spriteSep}${firstExpr}.png`;
                      const fullUrl = getWikiFileUrl(fileName);
                      const fastThumbUrl = getFastThumbUrl(fullUrl, 150, 55);
                      const wikiThumbFallback = getWikiThumbUrl(fileName, 200);

                      const badgeStyle = archived
                        ? "bg-slate-600/90 text-white"
                        : item.category === "unimpl_outfit"
                        ? "bg-amber-500/90 text-slate-950"
                        : item.category === "enemy_boss"
                        ? "bg-rose-600/90 text-white"
                        : item.category === "mob_student"
                        ? "bg-indigo-600/90 text-white"
                        : "bg-slate-800/85 text-white";
                      const badgeText = archived
                        ? "記録用"
                        : item.category === "unimpl_outfit"
                        ? "衣装"
                        : item.category === "enemy_boss"
                        ? "敵/ボス"
                        : item.category === "mob_student"
                        ? "モブ生徒"
                        : "NPC/未実装";

                      return (
                        <button
                          key={`${item.uid}__${item.spritePrefix}`}
                          type="button"
                          onClick={() => {
                            setSelectedId(item.uid);
                            setMobileView("detail");
                            if (typeof window !== "undefined" && window.innerWidth < 1024) {
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }
                          }}
                          className={`ba-card-contain group text-left rounded-xl border overflow-hidden transition-all flex flex-col cursor-pointer ${
                            isSelected
                              ? "border-[#00aeef] ring-2 ring-[#00aeef]/30 bg-sky-50/40"
                              : "border-slate-200/90 bg-white hover:border-sky-300"
                          }`}
                        >
                          <div className="relative h-32 w-full bg-gradient-to-b from-slate-100 to-slate-200/70 flex items-center justify-center overflow-hidden">
                            <img
                              src={fastThumbUrl}
                              alt={item.name}
                              loading="lazy"
                              decoding="async"
                              className="h-[92%] w-auto object-contain group-hover:scale-105 transition-transform"
                              onError={(e) => {
                                const img = e.currentTarget as HTMLImageElement;
                                if (
                                  img.src.includes("/thumbs/") ||
                                  img.src.includes("wsrv.nl")
                                ) {
                                  img.src = wikiThumbFallback;
                                } else if (img.src !== fullUrl) {
                                  img.src = fullUrl;
                                }
                              }}
                            />
                            <span
                              className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-sm text-[9px] font-black ${badgeStyle}`}
                            >
                              {badgeText}
                            </span>
                            <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-sm bg-slate-950/75 text-white text-[9px] font-bold">
                              {item.appearances.length}話
                            </span>
                          </div>
                          <div className="p-2 space-y-0.5">
                            <div className="text-[11px] font-black text-slate-800 truncate">
                              {item.name}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              {item.affiliation}
                            </div>
                          </div>
                        </button>
                      );
                    };

                    const normalSprites =
                      activeTab === "characters"
                        ? visibleSprites.filter((it) => !isArchivedUnreleasedNpc(it))
                        : visibleSprites;
                    const archivedSprites =
                      activeTab === "characters"
                        ? visibleSprites.filter((it) => isArchivedUnreleasedNpc(it))
                        : [];

                    return (
                      <>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-2.5">
                          {normalSprites.map((item) => renderSpriteCard(item, false))}
                        </div>
                        {archivedSprites.length > 0 && (
                          <div className="pt-4 mt-4 border-t border-slate-200 space-y-2">
                            <div className="flex items-center gap-2 text-[11px] font-black text-slate-500">
                              <span>記録用（現在未実装データ）</span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-2.5">
                              {archivedSprites.map((item) => renderSpriteCard(item, true))}
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  {/* Yonkoma Grid (360px thumbnails / Muse R2 direct) */}
                  {isYonkomaTab && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2.5">
                      {visibleYonkoma.map((item) => {
                        const isSelected = selectedYonkoma?.id === item.id;
                        const isMuse = item.r2Key.startsWith("muse-media/");
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setSelectedId(item.id);
                              setMobileView("detail");
                              if (
                                typeof window !== "undefined" &&
                                window.innerWidth < 1024
                              ) {
                                window.scrollTo({ top: 0, behavior: "smooth" });
                              }
                            }}
                            className={`ba-gallery-img-contain group text-left rounded-xl border overflow-hidden transition-all flex flex-col cursor-pointer ${
                              isSelected
                                ? "border-[#00aeef] ring-2 ring-[#00aeef]/30 bg-sky-50/40"
                                : "border-slate-200/90 bg-white hover:border-sky-300"
                            }`}
                          >
                            <div className="relative aspect-[3/4] w-full bg-slate-100 overflow-hidden">
                              <img
                                src={item.thumbUrl}
                                alt={`${item.seriesTitle} ${item.label}`}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform"
                                onError={(e) => {
                                  const img = e.currentTarget as HTMLImageElement;
                                  if (
                                    img.src.includes("/thumbs/") &&
                                    img.src !== item.url
                                  ) {
                                    img.src = item.url;
                                  } else if (
                                    !isMuse &&
                                    !img.dataset.triedMirror &&
                                    !img.src.includes("/api/r2-mirror")
                                  ) {
                                    img.dataset.triedMirror = "1";
                                    img.src = toR2MirrorApiUrl(item.url);
                                  }
                                }}
                              />
                              <span
                                className={`absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-sm text-[9px] font-black shadow-2xs ${
                                  item.region === "jp"
                                    ? "bg-sky-600/90 text-white"
                                    : "bg-indigo-600/90 text-white"
                                }`}
                              >
                                {item.region === "jp" ? "JP" : "Global"}
                              </span>
                            </div>
                            <div className="p-2 space-y-1 flex-1 flex flex-col justify-between">
                              <div className="space-y-0.5">
                                <div className="text-[11px] font-black text-slate-800 truncate">
                                  {item.label}
                                </div>
                                {item.caption && (
                                  <div className="text-[10px] text-slate-500 truncate">
                                    {item.caption}
                                  </div>
                                )}
                              </div>
                              {item.characters.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {item.characters.slice(0, 3).map((ch) => (
                                    <span
                                      key={ch}
                                      className="px-1.5 py-0.2 rounded-sm bg-sky-50 text-sky-800 border border-sky-200/70 text-[9px] font-bold truncate max-w-[78px]"
                                    >
                                      {ch}
                                    </span>
                                  ))}
                                  {item.characters.length > 3 && (
                                    <span className="px-1 py-0.2 rounded-sm bg-slate-100 text-slate-500 text-[9px] font-bold">
                                      +{item.characters.length - 3}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Stills / Backgrounds Grid (lightweight 360px WebP thumbnails) */}
                  {!isSpriteTab && !isYonkomaTab && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-2.5">
                      {visibleImages.map((item) => {
                        const isSelected = selectedImage?.id === item.id;
                        const fastThumbUrl = getFastThumbUrl(item.url, 360, 72);
                        const wikiThumbFallback = toWikiThumbFromUrl(item.url, 320);

                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setSelectedId(item.id);
                              setMobileView("detail");
                              if (typeof window !== "undefined" && window.innerWidth < 1024) {
                                window.scrollTo({ top: 0, behavior: "smooth" });
                              }
                            }}
                            className={`ba-gallery-img-contain group text-left rounded-xl border overflow-hidden transition-all flex flex-col cursor-pointer ${
                              isSelected
                                ? "border-[#00aeef] ring-2 ring-[#00aeef]/30 bg-sky-50/40"
                                : "border-slate-200/90 bg-white hover:border-sky-300"
                            }`}
                          >
                            <div className="relative aspect-video w-full bg-slate-900 overflow-hidden">
                              <img
                                src={fastThumbUrl}
                                alt={item.fileName}
                                loading="lazy"
                                decoding="async"
                                className={`w-full h-full ${
                                  item.kind === "popup" ? "object-contain p-1" : "object-cover"
                                } group-hover:scale-105 transition-transform`}
                                onError={(e) => {
                                  const img = e.currentTarget as HTMLImageElement;
                                  const r2FullUrl = toR2AssetUrl(item.url);
                                  const mirrorUrl = item.url.startsWith("https://")
                                    ? toR2MirrorApiUrl(item.url)
                                    : "";
                                  const localFallback = `/images/gallery/${encodeURIComponent(
                                    item.id
                                  )}.jpg`;
                                  if (
                                    (img.src.includes("/thumbs/") ||
                                      img.src.includes("wsrv.nl")) &&
                                    wikiThumbFallback
                                  ) {
                                    img.src = wikiThumbFallback;
                                  } else if (
                                    img.src.includes("/thumb/") &&
                                    img.src !== r2FullUrl
                                  ) {
                                    img.src = r2FullUrl;
                                  } else if (
                                    mirrorUrl &&
                                    !img.dataset.triedMirror &&
                                    !img.src.includes("/api/r2-mirror")
                                  ) {
                                    img.dataset.triedMirror = "1";
                                    img.src = mirrorUrl;
                                  } else if (!img.src.endsWith(localFallback)) {
                                    img.src = localFallback;
                                  }
                                }}
                              />
                              {item.kind === "popup" && (
                                <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-sm bg-emerald-600/90 text-white text-[9px] font-black shadow-2xs">
                                  ミニスチル
                                </span>
                              )}
                              {item.kind === "pv" && (
                                <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-sm bg-violet-600/90 text-white text-[9px] font-black shadow-2xs">
                                  {item.pvGroup || "PV"}
                                </span>
                              )}
                              <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-sm bg-slate-950/80 text-white text-[9px] font-bold">
                                {item.appearances.length}話
                              </span>
                            </div>
                            <div className="p-2 space-y-0.5">
                              <div className="text-[11px] font-black text-slate-800 truncate">
                                {item.fileName}
                              </div>
                              <div className="text-[10px] text-slate-500 truncate">
                                {item.groupLabel}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Auto-load Sentinel */}
                  {hasMoreItems && (
                    <div
                      ref={listSentinelRef}
                      className="pt-2 pb-1 flex justify-center text-[11px] font-bold text-slate-400"
                    >
                      スクロールでさらに読み込み中...（残り{activeTotalCount - visibleCount}件）
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Pane: Stage + Details & Appearance Episode List */}
            <div
              className={`lg:col-span-7 space-y-4 ${
                mobileView === "list" ? "hidden lg:block" : "block"
              }`}
            >
              {activeTotalCount === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200/90 p-12 text-center text-xs font-bold text-slate-400">
                  表示できるアイテムがありません
                </div>
              ) : (
                <>
                  {/* Detail Card */}
                  <div className="bg-white rounded-2xl border border-slate-200/90 p-3 sm:p-5 shadow-2xs space-y-4">
                    {/* Header Bar */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setMobileView("list")}
                            className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                            一覧
                          </button>
                          {isSpriteTab && selectedSprite && (
                            <span
                              className={`px-2 py-0.5 rounded-sm text-[10px] font-black ${
                                selectedSprite.category === "unimpl_outfit"
                                  ? "bg-amber-100 text-amber-800"
                                  : selectedSprite.category === "enemy_boss"
                                  ? "bg-rose-100 text-rose-800"
                                  : selectedSprite.category === "mob_student"
                                  ? "bg-indigo-100 text-indigo-800"
                                  : "bg-slate-800 text-white"
                              }`}
                            >
                              {selectedSprite.category === "unimpl_outfit"
                                ? "未実装衣装違い"
                                : selectedSprite.category === "enemy_boss"
                                ? "敵・ボス・組織"
                                : selectedSprite.category === "mob_student"
                                ? "モブ生徒・住民"
                                : "未実装生徒・NPC"}
                            </span>
                          )}
                          {!isSpriteTab && !isYonkomaTab && selectedImage && (
                            <span className="px-2 py-0.5 rounded-sm bg-sky-100 text-sky-800 text-[10px] font-black">
                              {selectedImage.groupLabel}
                            </span>
                          )}
                          {isYonkomaTab && selectedYonkoma && (
                            <span
                              className={`px-2 py-0.5 rounded-sm text-[10px] font-black ${
                                selectedYonkoma.region === "jp"
                                  ? "bg-sky-100 text-sky-800"
                                  : "bg-indigo-100 text-indigo-800"
                              }`}
                            >
                              {selectedYonkoma.seriesTitle}
                            </span>
                          )}
                        </div>

                        <h2 className="text-base sm:text-xl font-black text-slate-800 truncate">
                          {isSpriteTab && selectedSprite
                            ? selectedSprite.name
                            : isYonkomaTab && selectedYonkoma
                            ? `${selectedYonkoma.seriesTitle} ${selectedYonkoma.label}`
                            : selectedImage?.fileName}
                        </h2>

                        {isSpriteTab && selectedSprite && (
                          <p className="text-xs text-slate-500 font-medium">
                            所属: {selectedSprite.affiliation} / ファイル接頭辞:{" "}
                            <code className="text-[11px] bg-slate-100 px-1.5 py-0.5 rounded-sm">
                              {selectedSprite.spritePrefix}
                            </code>
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isYonkomaTab && selectedYonkoma?.xUrl && (
                          <a
                            href={selectedYonkoma.xUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200/80 text-xs font-bold transition"
                            title="公式Xポストを開く"
                          >
                            <span className="hidden sm:inline">公式X</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => setIsTheaterOpen(true)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition cursor-pointer"
                        >
                          <Maximize2 className="w-3.5 h-3.5 text-sky-400" />
                          全画面表示
                        </button>

                        {(selectedImage || selectedSprite || selectedYonkoma) && (
                          <a
                            href={
                              isSpriteTab && selectedSprite
                                ? getWikiFileUrl(
                                    `${selectedSprite.spritePrefix}${selectedSprite.spriteSep}${selectedExpr}.png`
                                  )
                                : isYonkomaTab && selectedYonkoma
                                ? selectedYonkoma.url
                                : selectedImage?.url
                            }
                            target="_blank"
                            rel="noreferrer"
                            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition"
                            title="別タブで原寸画像を開く"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Interactive Zoomable / Pannable Stage (Full Resolution) */}
                    {renderStage(false)}
                  </div>

                  {/* Episode Appearances List or Yonkoma Details */}
                  {isYonkomaTab && selectedYonkoma ? (
                    <GalleryYonkomaInfoPanel
                      item={selectedYonkoma}
                      selectedStudent={yonkomaStudentFilter}
                      onSelectStudent={(st) => {
                        setYonkomaStudentFilter(st);
                        setVisibleCount(PAGE_BATCH_SIZE);
                      }}
                    />
                  ) : (
                    <GalleryAppearancesPanel
                      appearances={activeAppearances}
                      showAllEpisodes={showAllEpisodes}
                      onToggleShowAll={() => setShowAllEpisodes((v) => !v)}
                    />
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Mobile Floating Back-to-List Button */}
      {mobileView === "detail" && (
        <button
          type="button"
          onClick={() => {
            setMobileView("list");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className="lg:hidden fixed bottom-5 left-4 z-40 inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-slate-900/90 hover:bg-slate-800 text-white text-xs font-bold shadow-xl backdrop-blur-md border border-white/15 active:scale-95 transition cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4 text-sky-400" />
          <span>一覧に戻る</span>
        </button>
      )}

      {/* Fullscreen Theater Modal */}
      {isTheaterOpen && (
        <GalleryTheaterModal onClose={() => setIsTheaterOpen(false)}>
          {renderStage(true)}
        </GalleryTheaterModal>
      )}
    </div>
  );
}

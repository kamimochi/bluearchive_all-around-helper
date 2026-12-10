"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  StoryDatabase,
  StoryEpisode,
  StoryCategory,
} from "@/types/story";
import {
  MAIN_STORY_HIERARCHY,
  MINI_STORY_NAMES,
  GROUP_STORY_NAMES,
  EVENT_STORY_CATALOG,
} from "@/lib/storyCatalog";
import { SchaleHeader } from "@/components/SchaleHeader";

import {
  StoryBlocks,
  type ReaderTheme,
  type StoryFontSize,
  type StoryLineHeight,
} from "@/components/StoryBlocks";
const MomoTalkWindowModal = dynamic(
  () => import("@/components/MomoTalkView").then((m) => m.MomoTalkWindowModal),
  { ssr: false }
);
const FruLinkModal = dynamic(
  () => import("@/components/FruLinkModal").then((m) => m.FruLinkModal),
  { ssr: false }
);
import { parseSearchQuery, matchesParsedQuery } from "@/lib/searchQueryParser";
import {
  SearchHit,
  getCachedDb,
  setCachedDb,
  loadStoryDatabaseWithCache,
  loadEpisodeBlocks,
  hasEpisodeBlocksLoaded,
  searchStoriesServer,
} from "@/lib/clientDbCache";
import { safeGetItem, safeSetItem } from "@/lib/safeStorage";
import {
  Home,
  BookOpen,
  Calendar,
  Search,
  Bookmark,
  Star,
  MessageCircle,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Menu,
  X,
  Heart,
  Sparkles,
  Volume2,
  VolumeX,
  User,
  Users,
  Image as ImageIcon,
  Folder,
  Settings,
  CheckCircle2,
  Sun,
  Moon,
  BookMarked,
} from "lucide-react";

interface LineBookmark {
  episodeId: string;
  episodeTitle: string;
  blockId: string;
  previewText: string;
  createdAt: string;
}

const CATEGORY_TABS: { key: StoryCategory; label: string }[] = [
  { key: "main", label: "メイン" },
  { key: "event", label: "イベント" },
  { key: "bond", label: "絆ストーリー" },
  { key: "mini", label: "ミニストーリー" },
  { key: "group", label: "グループストーリー" },
];

export default function HomePage() {
  const [passcode, setPasscode] = useState<string>("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingEpisodeId, setLoadingEpisodeId] = useState<string | null>(null);
  const [episodeLoadError, setEpisodeLoadError] = useState<string | null>(null);
  const [episodeReloadNonce, setEpisodeReloadNonce] = useState<number>(0);

  const [db, setDb] = useState<StoryDatabase | null>(null);
  const [selectedEpId, setSelectedEpId] = useState<string>("");
  const [activeCategory, setActiveCategory] = useState<StoryCategory>("main");

  // メインストーリー階層ツリー開閉ステート（初期状態はすべて閉じる）
  const [openParts, setOpenParts] = useState<Record<string, boolean>>({});
  const [openVolumes, setOpenVolumes] = useState<Record<string, boolean>>({});
  const [openChapters, setOpenChapters] = useState<Record<string, boolean>>({});

  // 絆ストーリー・他タブの折りたたみ＆フィルタ用ステート
  const [sidebarFilter, setSidebarFilter] = useState<string>("");
  const [openBondStudentKey, setOpenBondStudentKey] = useState<string>("");
  const [openSubVolumeKey, setOpenSubVolumeKey] = useState<string>("");
  const [importingKey, setImportingKey] = useState<string | null>(null);

  // 検索・ジャンプ用ステート
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchMode, setSearchMode] = useState<"all" | "dialogue">("all");
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [showSearchModal, setShowSearchModal] = useState<boolean>(false);
  const [highlightBlockId, setHighlightBlockId] = useState<string | null>(null);

  // お気に入りエピソード ＆ 行しおり ＆ 既読管理（LocalStorage永続化）
  const [favoriteEpIds, setFavoriteEpIds] = useState<string[]>([]);
  const [lineBookmarks, setLineBookmarks] = useState<LineBookmark[]>([]);
  const [readEpIds, setReadEpIds] = useState<string[]>([]);
  const readEpIdSet = useMemo(() => new Set(readEpIds), [readEpIds]);
  const [unreadOnly, setUnreadOnly] = useState<boolean>(false);
  const [showBookmarksPopover, setShowBookmarksPopover] = useState<boolean>(false);

  // 先生名（ユーザー変数）・表示テーマ・文字サイズ・行間・SE/背景設定
  const [senseiName, setSenseiName] = useState<string>("先生");
  const [hideSe, setHideSe] = useState<boolean>(true);
  const [hideBg, setHideBg] = useState<boolean>(false);
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>("light");
  const [fontSize, setFontSize] = useState<StoryFontSize>("md");
  const [lineHeight, setLineHeight] = useState<StoryLineHeight>("normal");
  const [showSettingsPopover, setShowSettingsPopover] = useState<boolean>(false);
  const episodeEndSentinelRef = useRef<HTMLDivElement | null>(null);

  // イベントストーリーのサブフォルダ（後日談・ミニゲームストーリー）開閉
  const [openEventFolders, setOpenEventFolders] = useState<Record<string, boolean>>({});
  const [eventCounts, setEventCounts] = useState<Record<number, number>>({});

  // MomoTalk専用ウィンドウ・フルリンクSNS・モバイルサイドバー
  const [showMomoTalkWindow, setShowMomoTalkWindow] = useState<boolean>(false);
  const [showFruLinkModal, setShowFruLinkModal] = useState<boolean>(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const savedPass = (safeGetItem("ba_story_passcode") || "").trim();
    const savedFavs = safeGetItem("ba_story_favorites");
    const savedBookmarks = safeGetItem("ba_story_line_bookmarks");
    const savedSensei = safeGetItem("ba_story_sensei_name");
    const savedHideSe = safeGetItem("ba_story_hide_se");
    if (savedSensei !== null) {
      setSenseiName(savedSensei);
    }
    if (savedHideSe !== null) {
      setHideSe(savedHideSe !== "false");
    }
    const savedHideBg = safeGetItem("ba_story_hide_bg");
    if (savedHideBg !== null) {
      setHideBg(savedHideBg === "true");
    }
    const savedTheme = safeGetItem("ba_theme");
    if (savedTheme === "dark" || savedTheme === "sepia" || savedTheme === "light") {
      setReaderTheme(savedTheme);
    }
    const savedFont = safeGetItem("ba_story_font_size");
    if (savedFont === "sm" || savedFont === "md" || savedFont === "lg" || savedFont === "xl") {
      setFontSize(savedFont);
    }
    const savedLineH = safeGetItem("ba_story_line_height");
    if (savedLineH === "normal" || savedLineH === "relaxed") {
      setLineHeight(savedLineH);
    }
    const savedReads = safeGetItem("ba_story_read_eps");
    if (savedReads) {
      try {
        const parsed = JSON.parse(savedReads);
        if (Array.isArray(parsed)) setReadEpIds(parsed);
      } catch {
        // ignore
      }
    }
    const urlQ = params.get("q");
    if (urlQ) {
      setSearchQuery(urlQ);
    }
    if (savedFavs) {
      try {
        setFavoriteEpIds(JSON.parse(savedFavs));
      } catch {
        // ignore
      }
    }
    if (savedBookmarks) {
      try {
        setLineBookmarks(JSON.parse(savedBookmarks));
      } catch {
        // ignore
      }
    }
    if (savedPass) {
      setPasscode(savedPass);
    }

    const cached = getCachedDb();
    if (cached.db && cached.db.episodes.length > 0) {
      setDb(cached.db);
      setLoading(false);
      const urlEp = params.get("ep");
      const targetEp = urlEp
        ? cached.db.episodes.find((e) => e.id === urlEp)
        : null;
      if (targetEp) {
        selectEpisodeAndSyncTree(targetEp);
      }
      return;
    }

    void fetchDatabase(savedPass);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchDatabase = async (codeToTry = "") => {
    const trimmedCode = codeToTry.trim();
    setLoading(true);
    setLoadError(null);
    try {
      const result = await loadStoryDatabaseWithCache(trimmedCode);
      if (result.status !== "ok" || !result.db) {
        setLoadError(result.message || "ストーリー一覧の読み込みに失敗しました。");
        return;
      }
      const data = result.db;

      setDb(data);
      const urlEp =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("ep")
          : null;
      const targetEp = urlEp
        ? data.episodes.find((e) => e.id === urlEp)
        : null;
      if (targetEp) {
        selectEpisodeAndSyncTree(targetEp);
      }
      fetch("/api/official-import", {
        headers: trimmedCode ? { "x-passcode": trimmedCode } : undefined,
        credentials: "same-origin",
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (Array.isArray(d?.eventVolumes)) {
            const m: Record<number, number> = {};
            for (const ev of d.eventVolumes) m[ev.eventId] = ev.episodeCount;
            setEventCounts(m);
          }
        })
        .catch(() => {
          // ignore
        });
    } catch {
      setLoadError("サーバーとの通信に失敗しました。");
    } finally {
      setLoading(false);
    }
  };

  // サイドバーの未取得章・ミニ・グループをワンクリックで公式データから読み込む
  const handleQuickImportFromSidebar = async (
    key: string,
    payload: Record<string, unknown>
  ) => {
    setImportingKey(key);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (passcode) {
        headers["x-passcode"] = passcode;
      }
      const res = await fetch("/api/official-import", {
        method: "POST",
        headers,
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.ok && data.db) {
        setDb(data.db);
        setCachedDb(data.db);
        if (data.firstAddedEpId) {
          setSelectedEpId(data.firstAddedEpId);
        }
      } else {
        alert(data.error || "公式データの読み込みに失敗しました。");
      }
    } catch {
      alert("公式データの読み込み中にエラーが発生しました。");
    } finally {
      setImportingKey(null);
    }
  };

  const applyTheme = useCallback((nextTheme: ReaderTheme) => {
    setReaderTheme(nextTheme);
    safeSetItem("ba_theme", nextTheme);
    if (typeof document !== "undefined") {
      const root = document.documentElement;
      root.classList.remove("dark", "theme-sepia");
      if (nextTheme === "dark") root.classList.add("dark");
      else if (nextTheme === "sepia") root.classList.add("theme-sepia");
    }
  }, []);

  const markEpisodeRead = useCallback((epId: string) => {
    setReadEpIds((prev) => {
      if (prev.includes(epId)) return prev;
      const next = [...prev, epId];
      safeSetItem("ba_story_read_eps", JSON.stringify(next));
      return next;
    });
  }, []);

  const toggleReadEpisode = useCallback((epId: string) => {
    setReadEpIds((prev) => {
      const next = prev.includes(epId)
        ? prev.filter((id) => id !== epId)
        : [...prev, epId];
      safeSetItem("ba_story_read_eps", JSON.stringify(next));
      return next;
    });
  }, []);

  const toggleFavoriteEpisode = (epId: string) => {
    setFavoriteEpIds((prev) => {
      const next = prev.includes(epId)
        ? prev.filter((id) => id !== epId)
        : [...prev, epId];
      safeSetItem("ba_story_favorites", JSON.stringify(next));
      return next;
    });
  };

  const toggleBookmarkBlock = (blockId: string, previewText: string) => {
    if (!currentEpisode) return;
    setLineBookmarks((prev) => {
      const exists = prev.some(
        (b) => b.episodeId === currentEpisode.id && b.blockId === blockId
      );
      const next = exists
        ? prev.filter(
            (b) => !(b.episodeId === currentEpisode.id && b.blockId === blockId)
          )
        : [
            {
              episodeId: currentEpisode.id,
              episodeTitle: `${currentEpisode.episodeNumber}「${currentEpisode.title}」`,
              blockId,
              previewText,
              createdAt: new Date().toISOString(),
            },
            ...prev,
          ];
      safeSetItem("ba_story_line_bookmarks", JSON.stringify(next));
      return next;
    });
  };

  const selectEpisodeAndSyncTree = (ep: StoryEpisode) => {
    setSelectedEpId(ep.id);
    setActiveCategory(ep.category);
    if (ep.category === "main") {
      const part = ep.part || "第1部";
      const vKey = `${part}::${ep.volume}`;
      const cKey = `${part}::${ep.volume}::${ep.chapter}`;
      setOpenParts((p) => ({ ...p, [part]: true }));
      setOpenVolumes((v) => ({ ...v, [vKey]: true }));
      setOpenChapters((c) => ({ ...c, [cKey]: true }));
    } else if (ep.category === "bond") {
      const sKey = ep.charId ? `id-${ep.charId}` : `name-${ep.volume}`;
      setOpenBondStudentKey(sKey);
    } else if (ep.category === "event") {
      const evKey = ep.eventId ? `event-${ep.eventId}` : ep.id.split("-").slice(0, 2).join("-");
      setOpenSubVolumeKey(evKey);
      if (ep.chapter === "後日談" || ep.chapter === "ミニゲームストーリー") {
        setOpenEventFolders((prev) => ({ ...prev, [`${evKey}::${ep.chapter}`]: true }));
      }
    } else {
      setOpenSubVolumeKey(ep.volume);
    }
    setMobileSidebarOpen(false);
  };

  const jumpToBlock = async (episodeId: string, blockId: string) => {
    const targetEp = db?.episodes.find((e) => e.id === episodeId);
    if (targetEp) {
      selectEpisodeAndSyncTree(targetEp);
    } else {
      setSelectedEpId(episodeId);
    }
    setHighlightBlockId(blockId);
    setShowSearchModal(false);
    setShowBookmarksPopover(false);
    setMobileSidebarOpen(false);

    if (!hasEpisodeBlocksLoaded(episodeId)) {
      setLoadingEpisodeId(episodeId);
      setEpisodeLoadError(null);
      const res = await loadEpisodeBlocks(episodeId);
      setLoadingEpisodeId((prev) => (prev === episodeId ? null : prev));
      if (res.status === "ok" && res.blocks) {
        setDb((prev) =>
          prev
            ? {
                ...prev,
                episodes: prev.episodes.map((ep) =>
                  ep.id === episodeId ? { ...ep, blocks: res.blocks! } : ep
                ),
              }
            : prev
        );
      } else {
        setEpisodeLoadError(
          res.message || "エピソード本文の読み込みに失敗しました。"
        );
        return;
      }
    }

    setTimeout(() => {
      const el = document.getElementById(`block-${blockId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 180);
  };

  const renderHighlightedSnippet = (text: string, query: string): React.ReactNode => {
    const groups = parseSearchQuery(query);
    const terms = Array.from(
      new Set(
        groups
          .flat()
          .filter((t) => !t.negated && !t.field && t.value.trim().length > 0)
          .map((t) => t.value.trim())
      )
    ).sort((a, b) => b.length - a.length);
    if (terms.length === 0) return text;
    const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const re = new RegExp(`(${escaped.join("|")})`, "gi");
    const parts = text.split(re);
    if (parts.length <= 1) return text;
    return parts.map((part, i) =>
      terms.some((t) => part.toLowerCase() === t.toLowerCase()) ? (
        <mark
          key={i}
          className="bg-amber-200/85 text-slate-900 rounded px-0.5 font-bold"
        >
          {part}
        </mark>
      ) : (
        <React.Fragment key={i}>{part}</React.Fragment>
      )
    );
  };

  // 全ストーリー横断検索（サーバー側検索・最大80〜120件まで高速抽出）
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchHits([]);
      setIsSearching(false);
      setSearchError(null);
      return;
    }

    let cancelled = false;
    setIsSearching(true);
    setSearchError(null);

    const timer = setTimeout(async () => {
      const res = await searchStoriesServer(trimmed, searchMode);
      if (cancelled) return;
      setIsSearching(false);
      if (res.status === "ok") {
        setSearchHits(res.hits);
      } else {
        setSearchHits([]);
        setSearchError(res.message || "検索の実行に失敗しました。");
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, searchMode]);

  // 絆ストーリー用：CSV全生徒ごとにエピソードをグループ化（ID単位で紐付け、あいうえお順）
  const bondStudentGroups = useMemo(() => {
    if (!db) return [];
    const map = new Map<
      string,
      {
        key: string;
        charId?: number;
        name: string;
        displayName: string;
        affiliation: string;
        episodes: StoryEpisode[];
      }
    >();

    const nameCounts = new Map<string, number>();
    for (const c of db.characters) {
      if (c.charId === 10099) continue;
      nameCounts.set(c.speaker, (nameCounts.get(c.speaker) || 0) + 1);
    }

    for (const c of db.characters) {
      if (c.speaker === "???" || c.speaker === "アロナ") continue;
      if (c.charId === 10099) continue; // 10098に統合
      const key = c.charId ? `id-${c.charId}` : `name-${c.speaker}`;
      const isDup = (nameCounts.get(c.speaker) || 0) > 1;
      const displayName =
        isDup && c.affiliation ? `${c.speaker}（${c.affiliation}）` : c.speaker;
      map.set(key, {
        key,
        charId: c.charId,
        name: c.speaker,
        displayName,
        affiliation: c.affiliation || "",
        episodes: [],
      });
    }

    for (const ep of db.episodes) {
      if (ep.category !== "bond") continue;
      const key = ep.charId ? `id-${ep.charId}` : `name-${ep.volume}`;
      const existing =
        map.get(key) ||
        Array.from(map.values()).find((g) => g.name === ep.volume);
      if (existing) {
        existing.episodes.push(ep);
      } else {
        map.set(key, {
          key,
          charId: ep.charId,
          name: ep.volume,
          displayName: ep.volume,
          affiliation: ep.chapter.replace(/^絆ストーリー[（(]?|[）)]$/g, ""),
          episodes: [ep],
        });
      }
    }

    let list = Array.from(map.values()).filter((g) => g.episodes.length > 0);
    // デフォルトであいうえお順（五十音順）にソート
    list.sort((a, b) => a.displayName.localeCompare(b.displayName, "ja"));

    if (sidebarFilter.trim()) {
      const parsed = parseSearchQuery(sidebarFilter);
      list = list.filter((g) =>
        matchesParsedQuery(parsed, {
          text: `${g.name} ${g.displayName} ${g.affiliation} ${g.charId || ""} ${g.episodes
            .map((e) => e.title)
            .join(" ")}`,
          fields: {
            name: g.name,
            生徒: g.name,
            club: g.affiliation,
            部活: g.affiliation,
            id: g.charId,
            count: g.episodes.length,
            話数: g.episodes.length,
          },
        })
      );
    }
    return list;
  }, [db, sidebarFilter]);

  // 現在選択中のカテゴリの全エピソード一覧（前後の話移動用）
  const categoryEpisodes = useMemo(() => {
    if (!db) return [];
    if (activeCategory === "bond") {
      return bondStudentGroups.flatMap((g) => g.episodes);
    }
    return db.episodes.filter((ep) => ep.category === activeCategory);
  }, [db, activeCategory, bondStudentGroups]);

  const currentEpisode = useMemo(() => {
    if (!db || !selectedEpId) return null;
    return db.episodes.find((ep) => ep.id === selectedEpId) || null;
  }, [db, selectedEpId]);

  // メイン画面用のエピソードタイトル・登場生徒・編/章タイトル横断フィルタ
  const mainEpisodeMatches = useMemo(() => {
    if (!db) return [];
    const q = searchQuery.trim();
    if (!q) return [];
    const parsed = parseSearchQuery(q);
    return db.episodes
      .filter((ep) =>
        matchesParsedQuery(parsed, {
          text: `${ep.part || ""} ${ep.volume} ${ep.chapter} ${ep.episodeNumber} ${ep.title} ${ep.summary || ""}`,
          fields: {
            title: ep.title,
            volume: ep.volume,
            chapter: ep.chapter,
            cat: ep.category,
          },
        })
      )
      .slice(0, 36);
  }, [db, searchQuery]);

  const hasDb = Boolean(db);
  useEffect(() => {
    const targetId = currentEpisode?.id;
    if (!hasDb || !targetId) return;

    if (hasEpisodeBlocksLoaded(targetId)) {
      setLoadingEpisodeId(null);
      setEpisodeLoadError(null);
      return;
    }

    let cancelled = false;
    setLoadingEpisodeId(targetId);
    setEpisodeLoadError(null);

    loadEpisodeBlocks(targetId).then((res) => {
      if (cancelled) return;
      setLoadingEpisodeId((prev) => (prev === targetId ? null : prev));
      if (res.status === "ok" && res.blocks) {
        setDb((prev) =>
          prev
            ? {
                ...prev,
                episodes: prev.episodes.map((ep) =>
                  ep.id === targetId ? { ...ep, blocks: res.blocks! } : ep
                ),
              }
            : prev
        );
      } else {
        setEpisodeLoadError(
          res.message || "エピソード本文の読み込みに失敗しました。"
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [hasDb, currentEpisode?.id, episodeReloadNonce]);

  useEffect(() => {
    if (!currentEpisode) return;
    safeSetItem(
      "ba_last_read_ep",
      JSON.stringify({
        id: currentEpisode.id,
        title: currentEpisode.title,
        episodeNumber: currentEpisode.episodeNumber,
        volume: currentEpisode.volume,
        category: currentEpisode.category,
      })
    );
  }, [currentEpisode]);

  useEffect(() => {
    if (
      !currentEpisode ||
      loadingEpisodeId === currentEpisode.id ||
      !hasEpisodeBlocksLoaded(currentEpisode.id)
    ) {
      return;
    }
    const el = episodeEndSentinelRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const epId = currentEpisode.id;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          markEpisodeRead(epId);
          obs.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [currentEpisode, loadingEpisodeId, markEpisodeRead]);

  const currentEpIndex = useMemo(() => {
    return categoryEpisodes.findIndex((ep) => ep.id === currentEpisode?.id);
  }, [categoryEpisodes, currentEpisode]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f3f7fa] text-slate-600">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-sky-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium">データを読み込み中...</p>
        </div>
      </div>
    );
  }

  if (!db) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f3f7fa] p-4">
        <div className="bg-white max-w-md w-full rounded-2xl shadow-lg border border-sky-100 p-7 text-center space-y-4">
          <p className="text-sm font-bold text-rose-600">
            {loadError || "ストーリー一覧を読み込めませんでした。"}
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void fetchDatabase(passcode)}
              className="px-4 py-2 rounded-xl bg-[#00aeef] hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer"
            >
              再読み込み
            </button>
            <Link
              href="/"
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              ホームへ戻る
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const currentEpBookmarkedIds = lineBookmarks
    .filter((b) => b.episodeId === currentEpisode?.id)
    .map((b) => b.blockId);

  return (
    <div className="min-h-screen flex flex-col">
      {/* 上部シャーレ端末ヘッダーバー */}
      <SchaleHeader
        activePage="story"
        leftPrefix={
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
            className="lg:hidden p-1.5 rounded-xl text-sky-800 hover:bg-sky-50 cursor-pointer"
            title="目次を開く"
          >
            {mobileSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        }
        extraRight={
          <div className="flex items-center gap-1.5 justify-end text-slate-800">
            {/* 横断検索トリガー */}
            <div className="relative">
              <div className="flex items-center bg-sky-50/80 hover:bg-sky-50 border border-sky-200/80 rounded-xl px-2.5 py-1.5 flex-1 min-w-0 sm:flex-none sm:w-48 transition-colors">
                <Search className="w-4 h-4 text-[#00aeef] mr-1.5 flex-shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => setShowSearchModal(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setShowSearchModal(true);
                  }}
                  placeholder="セリフ・生徒検索..."
                  className="bg-transparent text-xs sm:text-sm w-full outline-none text-slate-800 placeholder:text-slate-400"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setHighlightBlockId(null);
                    }}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {showSearchModal && searchQuery.trim() && (
                <div className="fixed sm:absolute left-2 right-2 sm:left-auto sm:right-0 top-24 sm:top-11 sm:w-[460px] max-h-[70vh] bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden z-50 flex flex-col">
                  <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-xs font-bold text-slate-600">
                    <span className="truncate">
                      「{searchQuery}」({searchHits.length}
                      {searchHits.length >= (searchMode === "dialogue" ? 120 : 80) ? "+" : ""}件)
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="inline-flex rounded-lg bg-slate-200/80 p-0.5 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setSearchMode("all")}
                          className={`px-2 py-0.5 rounded-md font-bold cursor-pointer ${
                            searchMode === "all"
                              ? "bg-white text-sky-700 shadow-2xs"
                              : "text-slate-600 hover:text-slate-800"
                          }`}
                        >
                          すべて
                        </button>
                        <button
                          type="button"
                          onClick={() => setSearchMode("dialogue")}
                          className={`px-2 py-0.5 rounded-md font-bold cursor-pointer ${
                            searchMode === "dialogue"
                              ? "bg-white text-sky-700 shadow-2xs"
                              : "text-slate-600 hover:text-slate-800"
                          }`}
                        >
                          セリフ単位
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowSearchModal(false)}
                        className="text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        閉じる
                      </button>
                    </div>
                  </div>
                  <div className="overflow-y-auto divide-y divide-slate-100">
                    {isSearching ? (
                      <div className="p-6 text-center text-xs text-slate-400">
                        検索中...
                      </div>
                    ) : searchError ? (
                      <div className="p-6 text-center text-xs text-rose-600 font-bold">
                        {searchError}
                      </div>
                    ) : searchHits.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">
                        該当するセリフやMomoTalkが見つかりませんでした。
                      </div>
                    ) : (
                      searchHits.map((hit, idx) => (
                        <button
                          key={`${hit.blockId}-${idx}`}
                          type="button"
                          onClick={() => jumpToBlock(hit.episodeId, hit.blockId)}
                          className="w-full text-left p-3 hover:bg-sky-50/70 transition-colors space-y-1"
                        >
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span className="font-medium truncate">
                              {hit.volume} / {hit.episodeNumber}「{hit.episodeTitle}」
                            </span>
                            {hit.isBranch && (
                              <span className="bg-sky-100 text-sky-800 px-1.5 py-0.5 rounded text-[10px] font-semibold flex-shrink-0 ml-1">
                                {hit.isBranch}
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-bold text-slate-800">
                            {hit.speaker}
                          </div>
                          <div className="text-xs text-slate-600 line-clamp-2">
                            {renderHighlightedSnippet(hit.text, searchQuery)}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* MomoTalk専用ウィンドウを開くボタン */}
            <button
              type="button"
              onClick={() => {
                setShowBookmarksPopover(false);
                setShowSettingsPopover(false);
                setShowMomoTalkWindow(true);
              }}
              className="bg-[#f58a9b] hover:bg-[#ec7387] text-white text-xs font-bold px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
              title="MomoTalk一覧ウィンドウを開く"
            >
              <Heart className="w-3.5 h-3.5 fill-current" />
              <span className="hidden md:inline">MomoTalk</span>
            </button>

            {/* しおり・お気に入りボタン */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowSettingsPopover(false);
                  setShowBookmarksPopover(!showBookmarksPopover);
                }}
                className="px-2.5 py-1.5 rounded-xl border border-sky-200/80 bg-sky-50 hover:bg-sky-100 text-sky-800 flex items-center gap-1 text-xs font-bold cursor-pointer transition-colors"
                title="しおり・お気に入り一覧"
              >
                <Bookmark className="w-4 h-4 text-amber-500" />
                <span className="hidden md:inline">しおり</span>
                {(favoriteEpIds.length > 0 || lineBookmarks.length > 0) && (
                  <span className="bg-amber-400 text-slate-900 text-[10px] px-1.5 py-0.2 rounded-full font-black">
                    {favoriteEpIds.length + lineBookmarks.length}
                  </span>
                )}
              </button>

              {showBookmarksPopover && (
                <div className="fixed sm:absolute left-2 right-2 sm:left-auto sm:right-0 top-24 sm:top-11 sm:w-80 max-h-[70vh] bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden z-50 flex flex-col">
                  <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>⭐ お気に入り ＆ 行しおり</span>
                    <button
                      type="button"
                      onClick={() => setShowBookmarksPopover(false)}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="overflow-y-auto p-3 space-y-4 text-xs">
                    <div>
                      <div className="font-bold text-slate-500 mb-1.5">
                        お気に入りエピソード ({favoriteEpIds.length})
                      </div>
                      {favoriteEpIds.length === 0 ? (
                        <p className="text-slate-400 text-[11px]">
                          エピソードタイトルの★を押すと追加されます
                        </p>
                      ) : (
                        <div className="space-y-1">
                          {db.episodes
                            .filter((e) => favoriteEpIds.includes(e.id))
                            .map((e) => (
                              <button
                                key={e.id}
                                type="button"
                                onClick={() => {
                                  selectEpisodeAndSyncTree(e);
                                  setShowBookmarksPopover(false);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded hover:bg-amber-50 text-slate-800 font-medium truncate flex items-center gap-1.5"
                              >
                                <Star className="w-3.5 h-3.5 text-amber-400 fill-current flex-shrink-0" />
                                <span className="truncate">
                                  {e.volume} / {e.episodeNumber}：{e.title}
                                </span>
                              </button>
                            ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="font-bold text-slate-500 mb-1.5">
                        セリフ行のしおり ({lineBookmarks.length})
                      </div>
                      {lineBookmarks.length === 0 ? (
                        <p className="text-slate-400 text-[11px]">
                          各セリフの横のしおりアイコンを押すとその行を保存できます
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {lineBookmarks.map((bm, i) => (
                            <button
                              key={`${bm.blockId}-${i}`}
                              type="button"
                              onClick={() => jumpToBlock(bm.episodeId, bm.blockId)}
                              className="w-full text-left p-2 rounded border border-slate-100 hover:bg-sky-50 transition-colors"
                            >
                              <div className="text-[10px] text-slate-400 truncate">
                                {bm.episodeTitle}
                              </div>
                              <div className="text-slate-700 font-medium truncate mt-0.5">
                                {bm.previewText}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 表示設定ポップオーバー（先生名・SE・背景） */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowBookmarksPopover(false);
                  setShowSettingsPopover(!showSettingsPopover);
                }}
                className="px-2.5 py-1.5 rounded-xl border border-sky-200/80 bg-sky-50 hover:bg-sky-100 text-sky-800 flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-colors"
                title="表示設定（先生名・SE・背景）"
              >
                <Settings className="w-4 h-4 text-[#00aeef]" />
                <span className="hidden xl:inline">表示設定</span>
              </button>

              {showSettingsPopover && (
                <>
                  <button
                    type="button"
                    aria-hidden
                    tabIndex={-1}
                    onClick={() => setShowSettingsPopover(false)}
                    className="fixed inset-0 z-40 cursor-default"
                  />
                  <div className="fixed sm:absolute left-2 right-2 sm:left-auto sm:right-0 top-24 sm:top-11 sm:w-72 bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden z-50">
                    <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700">
                      <span>表示設定</span>
                      <button
                        type="button"
                        onClick={() => setShowSettingsPopover(false)}
                        className="text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="p-3.5 space-y-3.5 text-xs">
                      <div>
                        <div className="flex items-center gap-1.5 font-bold text-slate-600 mb-1">
                          <User className="w-3.5 h-3.5 text-sky-600" />
                          先生の名前
                        </div>
                        <input
                          type="text"
                          value={senseiName}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSenseiName(val);
                            safeSetItem("ba_story_sensei_name", val);
                          }}
                          placeholder="先生"
                          className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-sky-500"
                        />
                        <p className="text-[10px] text-slate-400 mt-1">
                          自分が喋る際の名前や [USERNAME] の表記に使われます
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const next = !hideSe;
                            setHideSe(next);
                            safeSetItem("ba_story_hide_se", String(next));
                          }}
                          className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${
                            hideSe
                              ? "bg-slate-100 border-slate-200 text-slate-600"
                              : "bg-sky-50 border-sky-300 text-sky-700"
                          }`}
                          title={hideSe ? "SEは非表示です（クリックで表示）" : "SEを表示中（クリックで非表示）"}
                        >
                          {hideSe ? (
                            <VolumeX className="w-3.5 h-3.5" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                          SE {hideSe ? "OFF" : "ON"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = !hideBg;
                            setHideBg(next);
                            safeSetItem("ba_story_hide_bg", String(next));
                          }}
                          className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${
                            hideBg
                              ? "bg-slate-100 border-slate-200 text-slate-600"
                              : "bg-sky-50 border-sky-300 text-sky-700"
                          }`}
                          title={hideBg ? "背景は非表示です（クリックで表示）" : "背景を表示中（クリックで非表示）"}
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          背景 {hideBg ? "OFF" : "ON"}
                        </button>
                      </div>

                      <div>
                        <div className="font-bold text-slate-600 mb-1.5">表示テーマ</div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              { key: "light", label: "ライト", icon: Sun },
                              { key: "dark", label: "ダーク", icon: Moon },
                              { key: "sepia", label: "セピア", icon: BookMarked },
                            ] as const
                          ).map(({ key, label, icon: Icon }) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => applyTheme(key)}
                              className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                                readerTheme === key
                                  ? "bg-sky-50 border-[#00aeef] text-[#0284c7]"
                                  : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                              }`}
                            >
                              <Icon className="w-3 h-3" />
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="font-bold text-slate-600 mb-1.5">文字サイズ</div>
                        <div className="grid grid-cols-4 gap-1">
                          {(
                            [
                              { key: "sm", label: "小" },
                              { key: "md", label: "標準" },
                              { key: "lg", label: "大" },
                              { key: "xl", label: "特大" },
                            ] as const
                          ).map(({ key, label }) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => {
                                setFontSize(key);
                                safeSetItem("ba_story_font_size", key);
                              }}
                              className={`py-1.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                                fontSize === key
                                  ? "bg-sky-50 border-[#00aeef] text-[#0284c7]"
                                  : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="font-bold text-slate-600 mb-1.5">行間</div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(
                            [
                              { key: "normal", label: "標準" },
                              { key: "relaxed", label: "広め" },
                            ] as const
                          ).map(({ key, label }) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => {
                                setLineHeight(key);
                                safeSetItem("ba_story_line_height", key);
                              }}
                              className={`py-1.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                                lineHeight === key
                                  ? "bg-sky-50 border-[#00aeef] text-[#0284c7]"
                                  : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        }
      />

      {/* メイン2カラムレイアウト */}
      <div className="max-w-7xl w-full mx-auto flex-1 flex items-start gap-6 px-3 sm:px-6 py-5">
        {/* 左サイドバー（5つのカテゴリータブ ＆ 階層ツリー目次） */}
        {mobileSidebarOpen && (
          <div
            className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden"
            onClick={() => setMobileSidebarOpen(false)}
            aria-hidden
          />
        )}
        <aside
          className={`${
            mobileSidebarOpen
              ? "fixed inset-y-0 left-0 z-40 w-80 max-w-[88vw] bg-white shadow-2xl p-4 pt-24 overflow-y-auto"
              : "hidden lg:block w-80 flex-shrink-0 sticky top-20"
          }`}
        >
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col">
            {/* 5つのカテゴリータブ（「すべて」を削除し、メイン / イベント / 絆ストーリー / ミニストーリー / グループストーリー） */}
            <div className="p-2 bg-slate-50 border-b border-slate-200 grid grid-cols-3 gap-1">
              {CATEGORY_TABS.map((tab) => {
                const active = activeCategory === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      setActiveCategory(tab.key);
                      setSidebarFilter("");
                    }}
                    className={`py-1.5 px-1 rounded-md text-[11px] font-bold transition-colors truncate ${
                      active
                        ? "bg-[#428bca] text-white shadow-2xs"
                        : "bg-white/80 text-slate-600 hover:bg-slate-200/60 border border-slate-200/60"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* 既読状況バー & 未読のみフィルタ */}
            <div className="px-3 py-1.5 bg-white border-b border-slate-100 flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-slate-500 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                既読 {readEpIds.length} / {db.episodes.length}話
              </span>
              <button
                type="button"
                onClick={() => setUnreadOnly((v) => !v)}
                className={`px-2 py-0.5 rounded-md border font-bold transition-colors cursor-pointer ${
                  unreadOnly
                    ? "bg-emerald-50 border-emerald-300 text-emerald-700"
                    : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {unreadOnly ? "未読のみ表示中" : "未読のみ"}
              </button>
            </div>

            {/* 絞り込み検索バー（絆ストーリー・ミニ・グループ・イベント等で素早く検索可能） */}
            {activeCategory !== "main" && (
              <div className="p-2 bg-white border-b border-slate-100">
                <div className="flex items-center bg-slate-100 rounded-lg px-2.5 py-1.5">
                  <Search className="w-3.5 h-3.5 text-slate-400 mr-1.5 flex-shrink-0" />
                  <input
                    type="text"
                    value={sidebarFilter}
                    onChange={(e) => setSidebarFilter(e.target.value)}
                    placeholder={
                      activeCategory === "bond"
                        ? "生徒名・部活名・IDで検索..."
                        : "タイトルで絞り込み..."
                    }
                    className="bg-transparent text-xs w-full outline-none text-slate-700"
                  />
                  {sidebarFilter && (
                    <button
                      type="button"
                      onClick={() => setSidebarFilter("")}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* サイドバー本体リスト */}
            <div className="divide-y divide-slate-100 max-h-[calc(100vh-220px)] overflow-y-auto">
              {/* ============================================================ */}
              {/* 1. メインストーリー階層ツリー（部 ➔ 編 ➔ 章 ➔ 話） */}
              {/* ============================================================ */}
              {activeCategory === "main" && (
                <div className="divide-y divide-slate-200/70">
                  {MAIN_STORY_HIERARCHY.map((part) => {
                    const isPartOpen = !!openParts[part.partTitle];
                    return (
                      <div key={part.partTitle} className="bg-white">
                        {/* 第1階層：部（第1部 / 最終編 / 第2部） */}
                        <button
                          type="button"
                          onClick={() =>
                            setOpenParts((p) => ({
                              ...p,
                              [part.partTitle]: !p[part.partTitle],
                            }))
                          }
                          className="w-full px-3.5 py-2.5 bg-gradient-to-r from-[#eef5fc] to-white hover:from-[#e3effa] flex items-center justify-between text-left transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-4 rounded-xs bg-[#428bca]" />
                            <span className="text-xs font-black text-slate-800 tracking-wide">
                              {part.partTitle}
                            </span>
                          </div>
                          {isPartOpen ? (
                            <ChevronDown className="w-4 h-4 text-slate-500" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          )}
                        </button>

                        {/* 第2階層：編（プロローグ / Vol.1 対策委員会編 ...） */}
                        {isPartOpen && (
                          <div className="divide-y divide-slate-100 border-t border-slate-100">
                            {part.volumes.map((vol) => {
                              const vKey = `${part.partTitle}::${vol.volumeTitle}`;
                              const isVolOpen = !!openVolumes[vKey];
                              const volEpisodesCount = db.episodes.filter(
                                (e) =>
                                  e.category === "main" &&
                                  e.volume === vol.volumeTitle &&
                                  (e.part || "第1部") === part.partTitle
                              ).length;

                              return (
                                <div key={vol.id} className="bg-white">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setOpenVolumes((v) => ({
                                        ...v,
                                        [vKey]: !v[vKey],
                                      }))
                                    }
                                    className="w-full pl-5 pr-3 py-2 hover:bg-slate-50 flex items-center justify-between text-left gap-2 transition-colors"
                                  >
                                    <div className="min-w-0">
                                      <div className="text-xs font-bold text-[#1e3a5f] truncate">
                                        {vol.volumeTitle}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 flex-shrink-0">
                                      {volEpisodesCount > 0 && (
                                        <span className="text-[10px] font-bold bg-sky-100 text-sky-800 px-1.5 py-0.2 rounded">
                                          {volEpisodesCount}話
                                        </span>
                                      )}
                                      {isVolOpen ? (
                                        <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                                      ) : (
                                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                                      )}
                                    </div>
                                  </button>

                                  {/* 第3階層：章（1章 対策委員会の奇妙な一日 ...） */}
                                  {isVolOpen && (
                                    <div className="bg-slate-50/60 border-t border-slate-100 divide-y divide-slate-100/80">
                                      {vol.chapters.map((ch) => {
                                        const cKey = `${part.partTitle}::${vol.volumeTitle}::${ch.chapterTitle}`;
                                        const isChOpen = !!openChapters[cKey];
                                        const chEpisodes = db.episodes.filter(
                                          (e) =>
                                            e.category === "main" &&
                                            e.volume === vol.volumeTitle &&
                                            (e.chapter === ch.chapterTitle ||
                                              (vol.volumeTitle === "プロローグ" &&
                                                (e.part || "第1部") === part.partTitle))
                                        );

                                        return (
                                          <div key={ch.id}>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setOpenChapters((c) => ({
                                                  ...c,
                                                  [cKey]: !c[cKey],
                                                }))
                                              }
                                              className="w-full pl-7 pr-3 py-2 hover:bg-sky-50/50 flex items-center justify-between text-left gap-2 transition-colors"
                                            >
                                              <span className="text-[11.5px] font-bold text-slate-700 leading-snug">
                                                {ch.chapterTitle}
                                              </span>
                                              <div className="flex items-center gap-1 flex-shrink-0">
                                                <span className="text-[10px] text-slate-400 font-semibold">
                                                  {chEpisodes.length > 0
                                                    ? `${chEpisodes.length}話`
                                                    : "未読込"}
                                                </span>
                                                {isChOpen ? (
                                                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                                                ) : (
                                                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                                                )}
                                              </div>
                                            </button>

                                            {/* 第4階層：各話（第1話〜第N話） */}
                                            {isChOpen && (
                                              <div className="bg-white border-t border-slate-100 divide-y divide-slate-50">
                                                {chEpisodes.length > 0 ? (
                                                  chEpisodes
                                                    .filter((ep) => !unreadOnly || !readEpIdSet.has(ep.id) || ep.id === currentEpisode?.id)
                                                    .map((ep) => {
                                                    const active =
                                                      ep.id === currentEpisode?.id;
                                                    const isFav =
                                                      favoriteEpIds.includes(ep.id);
                                                    const isRead = readEpIdSet.has(ep.id);
                                                    return (
                                                      <button
                                                        key={ep.id}
                                                        type="button"
                                                        onClick={() => {
                                                          setSelectedEpId(ep.id);
                                                          setHighlightBlockId(null);
                                                          setMobileSidebarOpen(false);
                                                        }}
                                                        className={`w-full text-left pl-9 pr-3 py-2 transition-colors flex items-center justify-between gap-2 ${
                                                          active
                                                            ? "bg-sky-50 border-l-4 border-[#428bca] font-bold text-[#1e3a5f]"
                                                            : "hover:bg-slate-50 text-slate-700"
                                                        }`}
                                                      >
                                                        <div className="min-w-0 text-xs leading-snug">
                                                          <span className="text-sky-600 font-bold mr-1.5">
                                                            {ep.episodeNumber}
                                                          </span>
                                                          <span>{ep.title}</span>
                                                        </div>
                                                        <div className="flex items-center gap-1 flex-shrink-0">
                                                          {isRead && (
                                                            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                                          )}
                                                          {isFav && (
                                                            <Star className="w-3 h-3 text-amber-400 fill-current" />
                                                          )}
                                                        </div>
                                                      </button>
                                                    );
                                                  })
                                                ) : (
                                                  <div className="pl-9 pr-3 py-2.5 bg-slate-50/50">
                                                    <button
                                                      type="button"
                                                      disabled={importingKey === cKey}
                                                      onClick={() =>
                                                        handleQuickImportFromSidebar(
                                                          cKey,
                                                          {
                                                            kind: "main",
                                                            partTitle: part.partTitle,
                                                            volumeTitle:
                                                              vol.volumeTitle,
                                                            chapterTitle:
                                                              ch.chapterTitle,
                                                            modeType: ch.modeType,
                                                            subType: ch.subType,
                                                            volumeId: ch.volumeId,
                                                            chapterId: ch.chapterId,
                                                          }
                                                        )
                                                      }
                                                      className="w-full py-1.5 px-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 shadow-2xs transition-colors"
                                                    >
                                                      <Sparkles className="w-3 h-3" />
                                                      <span>
                                                        {importingKey === cKey
                                                          ? "公式データから読込中..."
                                                          : "この章の全話を読み込む"}
                                                      </span>
                                                    </button>
                                                  </div>
                                                )}
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })}
                                      {vol.id === "p2-ex-fulllink" && (
                                        <div className="pl-6 pr-3 py-2 bg-sky-50/70">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setShowFruLinkModal(true);
                                              setMobileSidebarOpen(false);
                                            }}
                                            className="w-full py-1.5 px-2.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-[11px] font-bold flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                                          >
                                            <MessageCircle className="w-3.5 h-3.5" />
                                            <span>SNS「フルリンク」を見る</span>
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* ============================================================ */}
              {/* 2. 絆ストーリー（CSV全生徒リスト ➔ 各話ツリー） */}
              {/* ============================================================ */}
              {activeCategory === "bond" && (
                <div className="divide-y divide-slate-100">
                  {bondStudentGroups.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">
                      該当する生徒の絆ストーリーが見つかりません。
                    </div>
                  ) : (
                    bondStudentGroups.map((group) => {
                      const isOpen = openBondStudentKey === group.key;
                      const hasSelected = group.episodes.some(
                        (e) => e.id === currentEpisode?.id
                      );
                      return (
                        <div key={group.key} className="bg-white">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenBondStudentKey(isOpen ? "" : group.key)
                            }
                            className={`w-full px-3.5 py-2.5 flex items-center justify-between text-left transition-colors ${
                              hasSelected
                                ? "bg-pink-50/70"
                                : "hover:bg-slate-50"
                            }`}
                          >
                            <div className="min-w-0 flex-1 pr-2">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-slate-800 truncate">
                                  {group.displayName}
                                </span>
                                {group.affiliation && (
                                  <span className="text-[10px] font-semibold text-sky-700 bg-sky-50 border border-sky-200/80 px-1.5 py-0.1 rounded truncate">
                                    {group.affiliation}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              <span className="bg-[#fceef1] text-[#e0526c] border border-[#f5b5c0] text-[10px] font-bold px-1.5 py-0.2 rounded">
                                全{group.episodes.length}話
                              </span>
                              {isOpen ? (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                              )}
                            </div>
                          </button>

                          {isOpen && (
                            <div className="bg-slate-50/60 border-t border-slate-100 divide-y divide-slate-100">
                              {group.episodes
                                .filter((ep) => !unreadOnly || !readEpIdSet.has(ep.id) || ep.id === currentEpisode?.id)
                                .map((ep) => {
                                const active = ep.id === currentEpisode?.id;
                                const isFav = favoriteEpIds.includes(ep.id);
                                const isRead = readEpIdSet.has(ep.id);
                                return (
                                  <button
                                    key={ep.id}
                                    type="button"
                                    onClick={() => {
                                      setSelectedEpId(ep.id);
                                      setHighlightBlockId(null);
                                      setMobileSidebarOpen(false);
                                    }}
                                    className={`w-full text-left pl-6 pr-3 py-2 transition-colors flex items-center justify-between gap-2 ${
                                      active
                                        ? "bg-pink-50 border-l-4 border-[#f58a9b] font-bold text-slate-900"
                                        : "hover:bg-white text-slate-700"
                                    }`}
                                  >
                                    <div className="min-w-0 text-xs">
                                      <div className="text-[10.5px] text-pink-600 font-bold">
                                        {ep.episodeNumber}
                                      </div>
                                      <div className="truncate font-semibold">
                                        {ep.title}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1 flex-shrink-0">
                                      {isRead && (
                                        <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                      )}
                                      {isFav && (
                                        <Star className="w-3 h-3 text-amber-400 fill-current" />
                                      )}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* ============================================================ */}
              {/* 3. ミニストーリー / グループストーリー（公式カタログ＋折りたたみツリー） */}
              {/* ============================================================ */}
              {(activeCategory === "mini" || activeCategory === "group") && (
                <div className="divide-y divide-slate-100">
                  {Object.entries(
                    activeCategory === "mini" ? MINI_STORY_NAMES : GROUP_STORY_NAMES
                  )
                    .filter(([, title]) => {
                      if (!sidebarFilter.trim()) return true;
                      return matchesParsedQuery(parseSearchQuery(sidebarFilter), {
                        text: title,
                      });
                    })
                    .map(([volIdStr, title]) => {
                      const volId = Number(volIdStr);
                      const prefix = `${activeCategory}-v${volId}-`;
                      const volEps = db.episodes.filter(
                        (e) =>
                          e.category === activeCategory &&
                          (e.id.startsWith(prefix) || e.volume === title)
                      );
                      const isOpen =
                        openSubVolumeKey === `${activeCategory}-${volId}` ||
                        volEps.some((e) => e.id === currentEpisode?.id);

                      return (
                        <div key={volId} className="bg-white">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenSubVolumeKey(
                                isOpen ? "" : `${activeCategory}-${volId}`
                              )
                            }
                            className="w-full px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between text-left gap-2 transition-colors"
                          >
                            <span className="text-xs font-bold text-slate-800 truncate">
                              {title}
                            </span>
                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                                  volEps.length > 0
                                    ? "bg-sky-100 text-sky-800"
                                    : "bg-slate-100 text-slate-400"
                                }`}
                              >
                                {volEps.length > 0 ? `${volEps.length}話` : "未読込"}
                              </span>
                              {isOpen ? (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                              )}
                            </div>
                          </button>

                          {isOpen && (
                            <div className="bg-slate-50/60 border-t border-slate-100 divide-y divide-slate-100">
                              {volEps.length > 0 ? (
                                volEps
                                  .filter((ep) => !unreadOnly || !readEpIdSet.has(ep.id) || ep.id === currentEpisode?.id)
                                  .map((ep) => {
                                  const active = ep.id === currentEpisode?.id;
                                  const isRead = readEpIdSet.has(ep.id);
                                  return (
                                    <button
                                      key={ep.id}
                                      type="button"
                                      onClick={() => {
                                        setSelectedEpId(ep.id);
                                        setHighlightBlockId(null);
                                        setMobileSidebarOpen(false);
                                      }}
                                      className={`w-full text-left pl-6 pr-3 py-2 text-xs transition-colors flex items-center justify-between gap-2 ${
                                        active
                                          ? "bg-sky-50 border-l-4 border-[#428bca] font-bold text-slate-900"
                                          : "hover:bg-white text-slate-700"
                                      }`}
                                    >
                                      <span className="truncate">
                                        <span className="text-sky-600 font-bold mr-1.5">
                                          {ep.episodeNumber}
                                        </span>
                                        {ep.title}
                                      </span>
                                      {isRead && (
                                        <CheckCircle2 className="w-3 h-3 text-emerald-500 flex-shrink-0" />
                                      )}
                                    </button>
                                  );
                                })
                              ) : (
                                <div className="p-2.5 pl-6">
                                  <button
                                    type="button"
                                    disabled={
                                      importingKey === `${activeCategory}-${volId}`
                                    }
                                    onClick={() =>
                                      handleQuickImportFromSidebar(
                                        `${activeCategory}-${volId}`,
                                        {
                                          kind: activeCategory,
                                          volumeId: volId,
                                        }
                                      )
                                    }
                                    className="w-full py-1.5 px-2.5 rounded-lg bg-[#428bca] hover:bg-[#357ebd] disabled:opacity-50 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 shadow-2xs"
                                  >
                                    <Sparkles className="w-3 h-3" />
                                    <span>
                                      {importingKey === `${activeCategory}-${volId}`
                                        ? "公式データから読込中..."
                                        : `「${title}」を読み込む`}
                                    </span>
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}

              {/* ============================================================ */}
              {/* 4. イベントストーリー一覧 */}
              {/* ============================================================ */}
              {activeCategory === "event" && (
                <div className="divide-y divide-slate-100">
                  {EVENT_STORY_CATALOG.filter((ev) => {
                    if (!sidebarFilter.trim()) return true;
                    return matchesParsedQuery(parseSearchQuery(sidebarFilter), {
                      text: `${ev.title} ${ev.eventId}`,
                      fields: { id: ev.eventId },
                    });
                  }).map((ev) => {
                    const evKey = `event-${ev.eventId}`;
                    const evEps = db.episodes.filter(
                      (e) =>
                        e.category === "event" &&
                        (e.eventId === ev.eventId || e.id.startsWith(`${evKey}-`))
                    );
                    const mainEps = evEps.filter(
                      (e) => e.chapter !== "後日談" && e.chapter !== "ミニゲームストーリー"
                    );
                    const afterEps = evEps.filter((e) => e.chapter === "後日談");
                    const miniEps = evEps.filter((e) => e.chapter === "ミニゲームストーリー");
                    const isOpen =
                      openSubVolumeKey === evKey ||
                      evEps.some((e) => e.id === currentEpisode?.id);
                    const totalCount = eventCounts[ev.eventId];

                    const renderEpButton = (ep: StoryEpisode, indentClass: string) => {
                      if (unreadOnly && readEpIdSet.has(ep.id) && ep.id !== currentEpisode?.id) {
                        return null;
                      }
                      const active = ep.id === currentEpisode?.id;
                      const isFav = favoriteEpIds.includes(ep.id);
                      const isRead = readEpIdSet.has(ep.id);
                      return (
                        <button
                          key={ep.id}
                          type="button"
                          onClick={() => {
                            setSelectedEpId(ep.id);
                            setHighlightBlockId(null);
                            setMobileSidebarOpen(false);
                          }}
                          className={`w-full text-left ${indentClass} pr-3 py-2 text-xs transition-colors flex items-center justify-between gap-2 ${
                            active
                              ? "bg-sky-50 border-l-4 border-[#428bca] font-bold text-slate-900"
                              : "hover:bg-white text-slate-700"
                          }`}
                        >
                          <span className="truncate">
                            <span className="text-sky-600 font-bold mr-1.5">
                              {ep.episodeNumber !== ep.title ? ep.episodeNumber : ""}
                            </span>
                            {ep.title}
                          </span>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            {isRead && (
                              <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                            )}
                            {isFav && (
                              <Star className="w-3 h-3 text-amber-400 fill-current" />
                            )}
                          </div>
                        </button>
                      );
                    };

                    const renderFolder = (label: string, eps: StoryEpisode[]) => {
                      if (eps.length === 0) return null;
                      const fKey = `${evKey}::${label}`;
                      const fOpen =
                        !!openEventFolders[fKey] ||
                        eps.some((e) => e.id === currentEpisode?.id);
                      return (
                        <div key={fKey} className="bg-slate-50/60">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenEventFolders((prev) => ({ ...prev, [fKey]: !fOpen }))
                            }
                            className="w-full pl-6 pr-3 py-2 flex items-center justify-between text-left gap-2 hover:bg-white transition-colors"
                          >
                            <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                              <Folder className="w-3.5 h-3.5 text-sky-600" />
                              {label}
                              <span className="text-[10px] font-bold text-slate-400">
                                ({eps.length})
                              </span>
                            </span>
                            {fOpen ? (
                              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                            )}
                          </button>
                          {fOpen && (
                            <div className="divide-y divide-slate-100 border-t border-slate-100">
                              {eps.map((ep) => renderEpButton(ep, "pl-10"))}
                            </div>
                          )}
                        </div>
                      );
                    };

                    return (
                      <div key={evKey} className="bg-white">
                        <button
                          type="button"
                          onClick={() => setOpenSubVolumeKey(isOpen ? "" : evKey)}
                          className="w-full px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between text-left gap-2 transition-colors"
                        >
                          <span className="text-xs font-bold text-slate-800 leading-snug">
                            {ev.title}
                          </span>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                                evEps.length > 0
                                  ? "bg-sky-100 text-sky-800"
                                  : "bg-slate-100 text-slate-400"
                              }`}
                            >
                              {evEps.length > 0
                                ? `${evEps.length}話`
                                : totalCount
                                  ? `未読込 (${totalCount}話)`
                                  : "未読込"}
                            </span>
                            {isOpen ? (
                              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                            )}
                          </div>
                        </button>

                        {isOpen && (
                          <div className="bg-slate-50/60 border-t border-slate-100 divide-y divide-slate-100">
                            {evEps.length > 0 ? (
                              <>
                                {mainEps.map((ep) => renderEpButton(ep, "pl-6"))}
                                {renderFolder("後日談", afterEps)}
                                {renderFolder("ミニゲームストーリー", miniEps)}
                                {totalCount !== undefined && evEps.length < totalCount && (
                                  <div className="p-2 pl-6">
                                    <button
                                      type="button"
                                      disabled={importingKey === evKey}
                                      onClick={() =>
                                        handleQuickImportFromSidebar(evKey, {
                                          kind: "event",
                                          eventId: ev.eventId,
                                        })
                                      }
                                      className="w-full py-1 px-2 rounded-md border border-sky-300 text-sky-700 hover:bg-sky-50 disabled:opacity-50 text-[11px] font-bold"
                                    >
                                      {importingKey === evKey
                                        ? "読込中..."
                                        : "全話を再読込する"}
                                    </button>
                                  </div>
                                )}
                              </>
                            ) : (
                              <div className="p-2.5 pl-6">
                                <button
                                  type="button"
                                  disabled={importingKey === evKey}
                                  onClick={() =>
                                    handleQuickImportFromSidebar(evKey, {
                                      kind: "event",
                                      eventId: ev.eventId,
                                    })
                                  }
                                  className="w-full py-1.5 px-2.5 rounded-lg bg-[#428bca] hover:bg-[#357ebd] disabled:opacity-50 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 shadow-2xs"
                                >
                                  <Sparkles className="w-3 h-3" />
                                  <span>
                                    {importingKey === evKey
                                      ? "公式データから読込中..."
                                      : "このイベントを読み込む"}
                                  </span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* 右メイン：メイン検索バー＋ストーリーリーダー */}
        <main className="flex-1 min-w-0 space-y-4">
          {/* メイン画面 ストーリー・セリフ検索バー */}
          <div className="bg-white rounded-xl border border-sky-200/80 p-3 sm:p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-[#00aeef] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    searchMode === "dialogue"
                      ? "セリフ本文のみを検索...（例: 先生 / speaker:ヒナ 言葉）"
                      : "ストーリータイトル・編・章・登場生徒・セリフ本文を検索..."
                  }
                  className="w-full pl-9 pr-9 py-2 rounded-xl bg-sky-50/70 focus:bg-white border border-sky-200/90 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-[#00aeef] transition"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setHighlightBlockId(null);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    title="検索をクリア"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="inline-flex rounded-xl bg-sky-50/90 border border-sky-200/80 p-0.5 text-[11px] shrink-0">
                <button
                  type="button"
                  onClick={() => setSearchMode("all")}
                  className={`px-2.5 py-1.5 rounded-lg font-black transition cursor-pointer ${
                    searchMode === "all"
                      ? "bg-[#00aeef] text-white shadow-2xs"
                      : "text-slate-600 hover:text-sky-800"
                  }`}
                >
                  すべて検索
                </button>
                <button
                  type="button"
                  onClick={() => setSearchMode("dialogue")}
                  className={`px-2.5 py-1.5 rounded-lg font-black transition cursor-pointer ${
                    searchMode === "dialogue"
                      ? "bg-[#00aeef] text-white shadow-2xs"
                      : "text-slate-600 hover:text-sky-800"
                  }`}
                >
                  セリフ単位検索
                </button>
              </div>
              {currentEpisode && (
                <button
                  type="button"
                  onClick={() => setSelectedEpId("")}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer shrink-0"
                >
                  一覧・検索画面へ戻る
                </button>
              )}
            </div>

            {searchQuery.trim() && (
              <div className="border-t border-slate-100 pt-3 space-y-3">
                {/* 話数タイトル・登場生徒ヒット（すべて検索モードのみ） */}
                {searchMode === "all" && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-black text-slate-600">
                    <span>
                      エピソード名・章・生徒で一致 ({mainEpisodeMatches.length}
                      {mainEpisodeMatches.length >= 36 ? "+" : ""}話)
                    </span>
                  </div>
                  {mainEpisodeMatches.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-48 overflow-y-auto pr-1">
                      {mainEpisodeMatches.map((ep) => (
                        <button
                          key={ep.id}
                          type="button"
                          onClick={() => {
                            selectEpisodeAndSyncTree(ep);
                            setShowSearchModal(false);
                          }}
                          className="text-left p-2 rounded-lg border border-sky-100 bg-sky-50/40 hover:bg-sky-100/70 transition cursor-pointer"
                        >
                          <div className="text-[10px] font-bold text-sky-700 truncate">
                            {ep.volume} {ep.chapter ? `/ ${ep.chapter}` : ""}
                          </div>
                          <div className="text-xs font-black text-slate-800 truncate">
                            <span className="text-sky-600 mr-1">{ep.episodeNumber}</span>
                            {ep.title}
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400">
                      タイトル・章名・生徒名で直接一致するエピソードはありません。下のセリフ検索をご確認ください。
                    </div>
                  )}
                </div>
                )}

                {/* 本文・セリフ横断検索ヒット */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-black text-slate-600">
                    {searchMode === "dialogue"
                      ? `セリフ単位で一致 (${isSearching ? "検索中..." : `${searchHits.length}${searchHits.length >= 120 ? "+" : ""}件`})`
                      : `セリフ・本文で一致 (${isSearching ? "検索中..." : `${searchHits.length}${searchHits.length >= 80 ? "+" : ""}件`})`}
                  </div>
                  {isSearching ? (
                    <div className="py-4 text-center text-xs text-slate-400">検索中...</div>
                  ) : searchError ? (
                    <div className="py-3 text-xs text-rose-600 font-bold">{searchError}</div>
                  ) : searchHits.length === 0 ? (
                    <div className="text-[11px] text-slate-400">
                      一致するセリフが見つかりませんでした。
                    </div>
                  ) : (
                    <div
                      className={`grid grid-cols-1 md:grid-cols-2 gap-1.5 overflow-y-auto pr-1 ${
                        searchMode === "dialogue" ? "max-h-96" : "max-h-64"
                      }`}
                    >
                      {searchHits.map((hit, idx) => (
                        <button
                          key={`main-hit-${hit.blockId}-${idx}`}
                          type="button"
                          onClick={() => jumpToBlock(hit.episodeId, hit.blockId)}
                          className="text-left p-2.5 rounded-lg border border-slate-200/80 hover:border-sky-300 hover:bg-sky-50/50 transition cursor-pointer space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-1 text-[10px] text-slate-500">
                            <span className="truncate font-semibold">
                              {hit.volume} / {hit.episodeNumber}「{hit.episodeTitle}」
                            </span>
                            {hit.isBranch && (
                              <span className="px-1.5 py-0.2 rounded bg-sky-100 text-sky-800 font-bold shrink-0">
                                {hit.isBranch}
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-black text-slate-800">{hit.speaker}</div>
                          <div className="text-[11px] text-slate-600 line-clamp-2">
                            {renderHighlightedSnippet(hit.text, searchQuery)}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {currentEpisode ? (
            <div className="space-y-4">
              {/* エピソードタイトルヘッダー */}
              <div className="bg-white rounded-xl border border-slate-200/90 px-5 py-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-sky-700">
                    <BookOpen className="w-3.5 h-3.5" />
                    {currentEpisode.part && (
                      <>
                        <span className="bg-sky-100 text-sky-800 px-1.5 py-0.2 rounded text-[11px]">
                          {currentEpisode.part}
                        </span>
                        <span className="text-slate-300">/</span>
                      </>
                    )}
                    <span>{currentEpisode.volume}</span>
                    {currentEpisode.chapter && (
                      <>
                        <span className="text-slate-300">/</span>
                        <span className="text-slate-500">{currentEpisode.chapter}</span>
                      </>
                    )}
                  </div>
                  <h1 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
                    <span className="text-sky-600 mr-2">
                      {currentEpisode.episodeNumber}
                    </span>
                    {currentEpisode.title}
                  </h1>
                  {currentEpisode.summary && (
                    <p className="text-xs text-slate-500 mt-1">
                      {currentEpisode.summary}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {currentEpisode.volume === "Ex. ロア追跡編" && (
                    <button
                      type="button"
                      onClick={() => setShowFruLinkModal(true)}
                      className="px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[#0284c7]" />
                      SNS「フルリンク」を開く
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleReadEpisode(currentEpisode.id)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                      readEpIdSet.has(currentEpisode.id)
                        ? "bg-emerald-50 border-emerald-300 text-emerald-700"
                        : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <CheckCircle2
                      className={`w-3.5 h-3.5 ${
                        readEpIdSet.has(currentEpisode.id) ? "text-emerald-600" : ""
                      }`}
                    />
                    {readEpIdSet.has(currentEpisode.id) ? "既読済み" : "既読にする"}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleFavoriteEpisode(currentEpisode.id)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition-colors ${
                      favoriteEpIds.includes(currentEpisode.id)
                        ? "bg-amber-50 border-amber-300 text-amber-700"
                        : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${
                        favoriteEpIds.includes(currentEpisode.id)
                          ? "text-amber-400 fill-current"
                          : ""
                      }`}
                    />
                    お気に入り
                  </button>
                </div>
              </div>

              {/* ストーリー本文コンテナ */}
              <div className="bg-white rounded-[8px] border border-[#dce4ec] border-l-[3.5px] border-l-[#9bc2e6] px-5 sm:px-9 py-6 shadow-xs">
                {episodeLoadError && !hasEpisodeBlocksLoaded(currentEpisode.id) ? (
                  <div className="py-10 text-center space-y-3">
                    <p className="text-sm font-bold text-rose-600">
                      {episodeLoadError}
                    </p>
                    <button
                      type="button"
                      onClick={() => setEpisodeReloadNonce((n) => n + 1)}
                      className="px-4 py-2 rounded-xl bg-[#00aeef] hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer"
                    >
                      再読み込み
                    </button>
                  </div>
                ) : !hasEpisodeBlocksLoaded(currentEpisode.id) ||
                  loadingEpisodeId === currentEpisode.id ? (
                  <div className="py-14 flex flex-col items-center justify-center gap-3 text-slate-500">
                    <div className="w-7 h-7 border-3 border-sky-500 border-t-transparent rounded-full animate-spin" />
                    <span className="text-xs font-bold">
                      エピソード本文を読み込み中...
                    </span>
                  </div>
                ) : (
                  <>
                    <StoryBlocks
                      blocks={currentEpisode.blocks}
                      assets={db.assets}
                      characters={db.characters}
                      highlightBlockId={highlightBlockId}
                      searchQuery={searchQuery}
                      bookmarkedBlockIds={currentEpBookmarkedIds}
                      onToggleBookmarkBlock={toggleBookmarkBlock}
                      senseiName={senseiName}
                      hideSe={hideSe}
                      hideBg={hideBg}
                      fontSize={fontSize}
                      lineHeight={lineHeight}
                      readerTheme={readerTheme}
                    />
                    <div ref={episodeEndSentinelRef} className="h-2" />
                  </>
                )}
              </div>

              {/* 前後のエピソード移動フッター */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 pb-10">
                {currentEpIndex > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      selectEpisodeAndSyncTree(categoryEpisodes[currentEpIndex - 1]);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="bg-white hover:bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-700 flex items-center gap-2 shadow-2xs"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>
                      前の話：{categoryEpisodes[currentEpIndex - 1].episodeNumber}「
                      {categoryEpisodes[currentEpIndex - 1].title}」
                    </span>
                  </button>
                ) : (
                  <div />
                )}

                <button
                  type="button"
                  onClick={() => toggleReadEpisode(currentEpisode.id)}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    readEpIdSet.has(currentEpisode.id)
                      ? "bg-emerald-50 border-emerald-300 text-emerald-700"
                      : "bg-white hover:bg-slate-50 border-slate-200 text-slate-600"
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {readEpIdSet.has(currentEpisode.id) ? "既読済み" : "既読にする"}
                </button>

                {currentEpIndex >= 0 && currentEpIndex < categoryEpisodes.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      markEpisodeRead(currentEpisode.id);
                      selectEpisodeAndSyncTree(categoryEpisodes[currentEpIndex + 1]);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="bg-white hover:bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-700 flex items-center gap-2 shadow-2xs"
                  >
                    <span>
                      次の話：{categoryEpisodes[currentEpIndex + 1].episodeNumber}「
                      {categoryEpisodes[currentEpIndex + 1].title}」
                    </span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <div />
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-sky-200/80 p-6 sm:p-10 space-y-6 shadow-2xs">
              <div className="text-center space-y-2 max-w-xl mx-auto">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-50 text-[#0284c7] border border-sky-200 text-xs font-black">
                  <BookOpen className="w-3.5 h-3.5" />
                  ストーリーアーカイブ
                </div>
                <h2 className="text-lg sm:text-xl font-black text-slate-900">
                  読みたいストーリーを検索、または左の目次から選択してください
                </h2>
                <p className="text-xs text-slate-500">
                  上の検索バーからエピソード名・キャラクター名・劇中のセリフをまとめて検索できます。モバイルでは左上のメニューボタンから目次を開けます。
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                {CATEGORY_TABS.map((tab) => {
                  const count = db.episodes.filter((e) => e.category === tab.key).length;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        setActiveCategory(tab.key);
                        setMobileSidebarOpen(true);
                      }}
                      className="p-3 rounded-xl border border-slate-200/90 hover:border-[#00aeef] bg-sky-50/35 hover:bg-sky-50 text-left transition cursor-pointer space-y-1"
                    >
                      <div className="text-xs font-black text-slate-800">{tab.label}</div>
                      <div className="text-[11px] font-bold text-[#0284c7]">{count}話</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* 添付画像そっくりの MomoTalk 専用ウィンドウモーダル */}
      {showMomoTalkWindow && (
        <MomoTalkWindowModal
          episodes={db.episodes}
          characters={db.characters}
          senseiName={senseiName}
          onSelectEpisodeToRead={(epId) => {
            const target = db.episodes.find((e) => e.id === epId);
            if (target) {
              selectEpisodeAndSyncTree(target);
            } else {
              setSelectedEpId(epId);
            }
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onClose={() => setShowMomoTalkWindow(false)}
        />
      )}

      {/* 作中SNS「フルリンク」アーカイブモーダル */}
      {showFruLinkModal && (
        <FruLinkModal
          open={showFruLinkModal}
          onClose={() => setShowFruLinkModal(false)}
        />
      )}
    </div>
  );
}

"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  StoryDatabase,
  StoryEpisode,
  StoryCategory,
  StoryBlock,
} from "@/types/story";
import {
  MAIN_STORY_HIERARCHY,
  MINI_STORY_NAMES,
  GROUP_STORY_NAMES,
  EVENT_STORY_CATALOG,
} from "@/lib/storyCatalog";
import { StoryBlocks } from "@/components/StoryBlocks";
import { StoryEditorModal } from "@/components/StoryEditorModal";
import { MomoTalkWindowModal } from "@/components/MomoTalkView";
import { BgmJukeboxModal } from "@/components/BgmJukeboxModal";
import { parseSearchQuery, matchesParsedQuery } from "@/lib/searchQueryParser";
import {
  getCachedDb,
  setCachedDb,
  loadStoryDatabaseWithCache,
} from "@/lib/clientDbCache";
import {
  buildGzipJsonRequest,
  compressJsonToGzipBlob,
} from "@/lib/gzipClient";
import {
  Home,
  BookOpen,
  Calendar,
  Music,
  Search,
  Bookmark,
  Star,
  Edit3,
  Lock,
  Unlock,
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
} from "lucide-react";

interface LineBookmark {
  episodeId: string;
  episodeTitle: string;
  blockId: string;
  previewText: string;
  createdAt: string;
}

interface SearchHit {
  episodeId: string;
  episodeTitle: string;
  volume: string;
  episodeNumber: string;
  blockId: string;
  speaker: string;
  text: string;
  isBranch?: string;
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
  const [inputPasscode, setInputPasscode] = useState<string>("");
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const [db, setDb] = useState<StoryDatabase | null>(null);
  const [selectedEpId, setSelectedEpId] = useState<string>("");
  const [activeCategory, setActiveCategory] = useState<StoryCategory>("main");

  // メインストーリー階層ツリー開閉ステート（部 ➔ 編 ➔ 章）
  const [openParts, setOpenParts] = useState<Record<string, boolean>>({
    第1部: true,
    最終編: false,
    第2部: false,
  });
  const [openVolumes, setOpenVolumes] = useState<Record<string, boolean>>({
    "第1部::プロローグ": true,
    "第1部::Vol.1 対策委員会編": true,
  });
  const [openChapters, setOpenChapters] = useState<Record<string, boolean>>({
    "第1部::プロローグ::プロローグ": true,
    "第1部::Vol.1 対策委員会編::1章 対策委員会の奇妙な一日": true,
  });

  // 絆ストーリー・他タブの折りたたみ＆フィルタ用ステート
  const [sidebarFilter, setSidebarFilter] = useState<string>("");
  const [openBondStudentKey, setOpenBondStudentKey] = useState<string>("");
  const [openSubVolumeKey, setOpenSubVolumeKey] = useState<string>("");
  const [importingKey, setImportingKey] = useState<string | null>(null);

  // 検索・ジャンプ用ステート
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [showSearchModal, setShowSearchModal] = useState<boolean>(false);
  const [highlightBlockId, setHighlightBlockId] = useState<string | null>(null);

  // お気に入りエピソード ＆ 行しおり（LocalStorage永続化）
  const [favoriteEpIds, setFavoriteEpIds] = useState<string[]>([]);
  const [lineBookmarks, setLineBookmarks] = useState<LineBookmark[]>([]);
  const [showBookmarksPopover, setShowBookmarksPopover] = useState<boolean>(false);

  // 先生名（ユーザー変数）＆ SE非表示設定（デフォルトON＝非表示）
  const [senseiName, setSenseiName] = useState<string>("先生");
  const [hideSe, setHideSe] = useState<boolean>(true);
  const [hideBg, setHideBg] = useState<boolean>(false);
  const [showSettingsPopover, setShowSettingsPopover] = useState<boolean>(false);

  // イベントストーリーのサブフォルダ（後日談・ミニゲームストーリー）開閉
  const [openEventFolders, setOpenEventFolders] = useState<Record<string, boolean>>({});
  const [eventCounts, setEventCounts] = useState<Record<number, number>>({});

  // エディタ・MomoTalk専用ウィンドウ・BGMジュークボックス・モバイルサイドバー
  const [showEditor, setShowEditor] = useState<boolean>(false);
  const [showMomoTalkWindow, setShowMomoTalkWindow] = useState<boolean>(false);
  const [showBgmModal, setShowBgmModal] = useState<boolean>(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);

  useEffect(() => {
    const savedPass = (localStorage.getItem("ba_story_passcode") || "").trim();
    const savedFavs = localStorage.getItem("ba_story_favorites");
    const savedBookmarks = localStorage.getItem("ba_story_line_bookmarks");
    const savedSensei = localStorage.getItem("ba_story_sensei_name");
    const savedHideSe = localStorage.getItem("ba_story_hide_se");
    if (savedSensei !== null) {
      setSenseiName(savedSensei);
    }
    if (savedHideSe !== null) {
      setHideSe(savedHideSe !== "false");
    }
    const savedHideBg = localStorage.getItem("ba_story_hide_bg");
    if (savedHideBg !== null) {
      setHideBg(savedHideBg === "true");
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
    const cached = getCachedDb();
    if (cached.db && cached.passcode) {
      setDb(cached.db);
      setPasscode(cached.passcode);
      setIsUnlocked(true);
      setLoading(false);
      const urlEp = new URLSearchParams(window.location.search).get("ep");
      const targetEp = urlEp
        ? cached.db.episodes.find((e) => e.id === urlEp)
        : null;
      if (targetEp) {
        selectEpisodeAndSyncTree(targetEp);
      } else if (cached.db.episodes.length > 0 && !selectedEpId) {
        const firstMain =
          cached.db.episodes.find((e) => e.category === "main") ||
          cached.db.episodes[0];
        setSelectedEpId(firstMain.id);
      }
      return;
    }
    if (savedPass) {
      setPasscode(savedPass);
      fetchDatabase(savedPass, true);
    } else {
      setIsUnlocked(false);
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchDatabase = async (codeToTry: string, isAutoInit = false) => {
    const trimmedCode = codeToTry.trim();
    if (!trimmedCode) {
      setIsUnlocked(false);
      if (!isAutoInit) {
        setAuthError("パスコードを入力してください。");
      }
      setLoading(false);
      return;
    }
    setLoading(true);
    setAuthError(null);
    try {
      const result = await loadStoryDatabaseWithCache(trimmedCode);
      if (result.status === "unauthorized") {
        setIsUnlocked(false);
        localStorage.removeItem("ba_story_passcode");
        if (!isAutoInit) {
          setAuthError("パスコードが正しくありません。");
        }
        setLoading(false);
        return;
      }
      if (result.status !== "ok" || !result.db) {
        throw new Error("Failed to load stories");
      }
      const data = result.db;

      setDb(data);
      setPasscode(trimmedCode);
      setCachedDb(data, trimmedCode);
      localStorage.setItem("ba_story_passcode", trimmedCode);
      setIsUnlocked(true);
      const urlEp =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("ep")
          : null;
      const targetEp = urlEp
        ? data.episodes.find((e) => e.id === urlEp)
        : null;
      if (targetEp) {
        selectEpisodeAndSyncTree(targetEp);
      } else if (data.episodes.length > 0 && !selectedEpId) {
        const firstMain =
          data.episodes.find((e) => e.category === "main") || data.episodes[0];
        setSelectedEpId(firstMain.id);
      }
      fetch("/api/official-import", {
        headers: { "x-passcode": trimmedCode },
      })
        .then((r) => r.json())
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
      setAuthError("サーバーとの通信に失敗しました。");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveDb = async (updatedDb: StoryDatabase, savedEpId?: string) => {
    // 1. クラウド署名付きURL経由のアップロードを試行（Vercel 4.5MB制限対策）
    const urlRes = await fetch("/api/stories?action=upload-url", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-passcode": passcode,
      },
      body: JSON.stringify({ passcode: updatedDb.passcode }),
    });

    if (urlRes.ok) {
      const urlData = await urlRes.json();
      if (urlData?.signedUploadUrl) {
        const gzBlob = await compressJsonToGzipBlob(updatedDb);
        const putRes = await fetch(urlData.signedUploadUrl, {
          method: "PUT",
          headers: { "Content-Type": "application/gzip" },
          body: gzBlob,
        });
        if (!putRes.ok) {
          alert("クラウドへの保存に失敗しました。");
          return;
        }
        if (!urlData.isVercel) {
          await fetch("/api/stories?action=sync-from-cloud", {
            method: "POST",
            headers: { "x-passcode": updatedDb.passcode || passcode },
          }).catch(() => {});
        }
        setDb(updatedDb);
        if (updatedDb.passcode) {
          setPasscode(updatedDb.passcode);
          localStorage.setItem("ba_story_passcode", updatedDb.passcode);
        }
        if (savedEpId) {
          setSelectedEpId(savedEpId);
        }
        return;
      }
    }

    // 2. フォールバック：ローカル直接保存
    const { body, headers } = await buildGzipJsonRequest(updatedDb);
    const res = await fetch("/api/stories", {
      method: "POST",
      headers: {
        ...headers,
        "x-passcode": passcode,
      },
      body,
    });
    if (!res.ok) {
      alert("保存に失敗しました。");
      return;
    }
    setDb(updatedDb);
    if (updatedDb.passcode) {
      setPasscode(updatedDb.passcode);
      localStorage.setItem("ba_story_passcode", updatedDb.passcode);
    }
    if (savedEpId) {
      setSelectedEpId(savedEpId);
    }
  };

  // サイドバーの未取得章・ミニ・グループをワンクリックで公式データから読み込む
  const handleQuickImportFromSidebar = async (
    key: string,
    payload: Record<string, unknown>
  ) => {
    setImportingKey(key);
    try {
      const res = await fetch("/api/official-import", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-passcode": passcode,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.ok && data.db) {
        setDb(data.db);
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

  const toggleFavoriteEpisode = (epId: string) => {
    setFavoriteEpIds((prev) => {
      const next = prev.includes(epId)
        ? prev.filter((id) => id !== epId)
        : [...prev, epId];
      localStorage.setItem("ba_story_favorites", JSON.stringify(next));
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
      localStorage.setItem("ba_story_line_bookmarks", JSON.stringify(next));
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

  const jumpToBlock = (episodeId: string, blockId: string) => {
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
    setTimeout(() => {
      const el = document.getElementById(`block-${blockId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 180);
  };

  // 全ストーリー横断検索（検索演算子対応・最大80件まで高速抽出）
  const searchHits = useMemo<SearchHit[]>(() => {
    if (!db || !searchQuery.trim()) return [];
    const parsed = parseSearchQuery(searchQuery);
    if (parsed.length === 0) return [];
    const hits: SearchHit[] = [];
    const MAX_HITS = 80;

    const scanBlocks = (
      ep: StoryEpisode,
      blocks: StoryBlock[],
      branchLabel?: string
    ) => {
      for (const b of blocks) {
        if (hits.length >= MAX_HITS) return;
        if (b.type === "dialogue") {
          const matched = matchesParsedQuery(parsed, {
            text: `${b.text} ${b.speaker} ${b.affiliation || ""} ${ep.title} ${ep.volume}`,
            fields: {
              speaker: b.speaker,
              話者: b.speaker,
              char: b.speaker,
              生徒: b.speaker,
              club: b.affiliation || "",
              部活: b.affiliation || "",
              vol: ep.volume,
              title: ep.title,
            },
          });
          if (matched) {
            hits.push({
              episodeId: ep.id,
              episodeTitle: ep.title,
              volume: ep.volume,
              episodeNumber: ep.episodeNumber,
              blockId: b.id,
              speaker: b.affiliation ? `${b.speaker} (${b.affiliation})` : b.speaker,
              text: b.text,
              isBranch: branchLabel,
            });
          }
        } else if (b.type === "momotalk") {
          for (const m of b.messages) {
            if (hits.length >= MAX_HITS) break;
            if (m.role === "student") {
              const joined = m.bubbles.join(" / ");
              const matched = matchesParsedQuery(parsed, {
                text: `${joined} ${m.speaker} MomoTalk ${ep.title}`,
                fields: {
                  speaker: m.speaker,
                  話者: m.speaker,
                  char: m.speaker,
                  生徒: m.speaker,
                  type: "momotalk",
                },
              });
              if (matched) {
                hits.push({
                  episodeId: ep.id,
                  episodeTitle: ep.title,
                  volume: ep.volume,
                  episodeNumber: ep.episodeNumber,
                  blockId: b.id,
                  speaker: `🍑 MomoTalk (${m.speaker})`,
                  text: joined,
                });
              }
            } else {
              for (const opt of m.options) {
                const matched = matchesParsedQuery(parsed, {
                  text: `${opt.text} 先生 MomoTalk ${ep.title}`,
                  fields: {
                    speaker: "先生",
                    話者: "先生",
                    type: "momotalk",
                  },
                });
                if (matched) {
                  hits.push({
                    episodeId: ep.id,
                    episodeTitle: ep.title,
                    volume: ep.volume,
                    episodeNumber: ep.episodeNumber,
                    blockId: b.id,
                    speaker: `🍑 MomoTalk (先生)`,
                    text: opt.text,
                  });
                }
              }
            }
          }
        } else if (b.type === "bgm" || b.type === "se") {
          const matched = matchesParsedQuery(parsed, {
            text: `${b.title} ${b.type} ${ep.title} ${ep.volume}`,
            fields: {
              bgm: b.type === "bgm" ? b.title : "",
              se: b.type === "se" ? b.title : "",
              type: b.type,
            },
          });
          if (matched) {
            hits.push({
              episodeId: ep.id,
              episodeTitle: ep.title,
              volume: ep.volume,
              episodeNumber: ep.episodeNumber,
              blockId: b.id,
              speaker: b.type === "bgm" ? "🎵 BGM" : "🔊 SE",
              text: b.title,
              isBranch: branchLabel,
            });
          }
        } else if (b.type === "choice") {
          for (const opt of b.options) {
            if (hits.length >= MAX_HITS) break;
            const matched = matchesParsedQuery(parsed, {
              text: `${opt.label} 選択肢 Reply ${ep.title}`,
              fields: {
                speaker: "先生",
                話者: "先生",
                type: "choice",
              },
            });
            if (matched) {
              hits.push({
                episodeId: ep.id,
                episodeTitle: ep.title,
                volume: ep.volume,
                episodeNumber: ep.episodeNumber,
                blockId: b.id,
                speaker: "Reply 選択肢",
                text: opt.label,
              });
            }
            scanBlocks(ep, opt.blocks, `選択肢「${opt.label}」`);
          }
        }
      }
    };

    for (const ep of db.episodes) {
      if (hits.length >= MAX_HITS) break;
      scanBlocks(ep, ep.blocks);
    }
    return hits;
  }, [db, searchQuery]);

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
    if (!db) return null;
    return db.episodes.find((ep) => ep.id === selectedEpId) || db.episodes[0] || null;
  }, [db, selectedEpId]);

  useEffect(() => {
    if (!currentEpisode || typeof window === "undefined") return;
    try {
      localStorage.setItem(
        "ba_last_read_ep",
        JSON.stringify({
          id: currentEpisode.id,
          title: currentEpisode.title,
          episodeNumber: currentEpisode.episodeNumber,
          volume: currentEpisode.volume,
          category: currentEpisode.category,
        })
      );
    } catch {
      // ignore
    }
  }, [currentEpisode]);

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

  if (!isUnlocked || !db) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#e2eef8] via-[#f3f7fa] to-[#dceaf7] p-4">
        <div className="bg-white max-w-md w-full rounded-2xl shadow-xl border border-sky-100 p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-sky-500 text-white flex items-center justify-center shadow-md">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-800">
              Personal Workspace
            </h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              非公開ワークスペースです。<br />
              アクセスするにはパスコードを入力してください。
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchDatabase(inputPasscode, false);
            }}
            className="space-y-4"
          >
            <div>
              <input
                type="password"
                value={inputPasscode}
                onChange={(e) => setInputPasscode(e.target.value)}
                placeholder="パスコードを入力..."
                autoFocus
                className="w-full border border-slate-300 focus:border-sky-500 focus:ring-2 focus:ring-sky-200 rounded-xl px-4 py-2.5 text-center text-lg tracking-widest font-mono outline-none"
              />
              {authError && (
                <p className="text-xs text-red-600 text-center mt-2 font-medium">
                  {authError}
                </p>
              )}
            </div>
            <button
              type="submit"
              className="w-full bg-[#428bca] hover:bg-[#357ebd] text-white font-bold py-2.5 rounded-xl shadow transition-colors flex items-center justify-center gap-2"
            >
              <Unlock className="w-4 h-4" /> ロックを解除して開く
            </button>
          </form>
        </div>
      </div>
    );
  }

  const currentEpBookmarkedIds = lineBookmarks
    .filter((b) => b.episodeId === currentEpisode?.id)
    .map((b) => b.blockId);

  return (
    <div className="min-h-screen flex flex-col bg-[#f3f7fa]">
      {/* 上部ヘッダーバー */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 shadow-2xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 min-h-14 py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          {/* 左：ロゴ・モバイルメニュー開閉・ページ切替タブ */}
          <div className="flex items-center gap-2 sm:gap-4">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              title="目次を開く"
            >
              {mobileSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <Link href="/" className="flex items-center gap-2 group">
              <div className="w-8 h-8 rounded-lg overflow-hidden shadow-xs border border-slate-200/70 flex-shrink-0 group-hover:ring-2 group-hover:ring-sky-300 transition-all">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/app-icon.png"
                  alt="BA"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="hidden md:block">
                <div className="font-bold text-slate-800 text-sm sm:text-base leading-tight">
                  ブルアカ 総合ヘルパー
                </div>
                <div className="text-[10px] text-sky-600 font-semibold tracking-wider uppercase">
                  SCHALE ALL-AROUND HELPER
                </div>
              </div>
            </Link>

            {/* ページ切替タブ（ホーム / ストーリー / イベント） */}
            <nav className="flex items-center gap-1">
              <Link
                href="/"
                className="px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors flex items-center gap-1"
              >
                <Home className="w-4 h-4 text-slate-500" />
                <span className="hidden sm:inline">ホーム</span>
              </Link>
              <Link
                href="/story"
                className="px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold text-slate-900 bg-slate-100 border-2 border-slate-800 shadow-2xs flex items-center gap-1.5"
              >
                <BookOpen className="w-4 h-4 text-[#428bca]" />
                <span>ストーリー</span>
              </Link>
              <Link
                href="/events"
                className="px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors flex items-center gap-1.5"
              >
                <Calendar className="w-4 h-4 text-slate-500" />
                <span>イベント</span>
              </Link>
              <Link
                href="/students"
                className="px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors flex items-center gap-1.5"
              >
                <Users className="w-4 h-4 text-slate-500" />
                <span>生徒一覧</span>
              </Link>
            </nav>
          </div>

          {/* 中央〜右：先生名設定・SE表示切替・BGM・MomoTalkボタン・横断検索・しおり・エディタ起動・ロック */}
          <div className="flex items-center gap-1.5 sm:gap-2 w-full sm:w-auto justify-end">
            {/* BGMジュークボックスを開くボタン */}
            <button
              type="button"
              onClick={() => setShowBgmModal(true)}
              className="px-2.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center gap-1.5 text-xs font-bold"
              title="BGMジュークボックスを開く"
            >
              <Music className="w-4 h-4 text-[#428bca]" />
              <span className="hidden xl:inline">BGM</span>
            </button>
            {/* 表示設定ポップオーバー（先生名・SE・背景・アイコン） */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowSettingsPopover(!showSettingsPopover)}
                className="px-2.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center gap-1.5 text-xs font-bold"
                title="表示設定（先生名・SE・背景・アイコン）"
              >
                <Settings className="w-4 h-4 text-slate-500" />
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
                      <span>⚙ 表示設定</span>
                      <button
                        type="button"
                        onClick={() => setShowSettingsPopover(false)}
                        className="text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="p-3.5 space-y-3.5 text-xs">
                      {/* 先生名 */}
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
                            localStorage.setItem("ba_story_sensei_name", val);
                          }}
                          placeholder="先生"
                          className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-sky-500"
                        />
                        <p className="text-[10px] text-slate-400 mt-1">
                          自分が喋る際の名前や [USERNAME] の表記に使われます
                        </p>
                      </div>

                      {/* SE・背景トグル */}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const next = !hideSe;
                            setHideSe(next);
                            localStorage.setItem("ba_story_hide_se", String(next));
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
                            localStorage.setItem("ba_story_hide_bg", String(next));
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

                      {/* モバイル用：エピソード追加・編集 */}
                      <button
                        type="button"
                        onClick={() => {
                          setShowSettingsPopover(false);
                          setShowEditor(true);
                        }}
                        className="sm:hidden w-full bg-[#428bca] hover:bg-[#357ebd] text-white text-xs font-bold px-3 py-2.5 rounded-lg flex items-center justify-center gap-1.5 shadow-xs transition-colors"
                      >
                        <Edit3 className="w-4 h-4" />
                        エピソードを追加・編集
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* MomoTalk専用ウィンドウを開くボタン */}
            <button
              type="button"
              onClick={() => setShowMomoTalkWindow(true)}
              className="bg-[#f58a9b] hover:bg-[#ec7387] text-white text-xs font-black px-3 py-2 rounded-lg flex items-center gap-1.5 shadow-xs transition-colors"
              title="MomoTalk一覧ウィンドウを開く"
            >
              <Heart className="w-3.5 h-3.5 fill-current" />
              <span className="hidden md:inline">MomoTalk</span>
            </button>

            {/* 横断検索トリガー */}
            <div className="relative">
              <div className="flex items-center bg-slate-100 hover:bg-slate-200/70 border border-slate-200 rounded-lg px-2.5 py-1.5 flex-1 min-w-0 sm:flex-none sm:w-56 transition-colors">
                <Search className="w-4 h-4 text-slate-400 mr-1.5 flex-shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => setShowSearchModal(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setShowSearchModal(true);
                  }}
                  placeholder="セリフ・生徒・BGM検索..."
                  className="bg-transparent text-xs sm:text-sm w-full outline-none text-slate-800 placeholder:text-slate-400"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setHighlightBlockId(null);
                    }}
                    className="text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {showSearchModal && searchQuery.trim() && (
                <div className="fixed sm:absolute left-2 right-2 sm:left-auto sm:right-0 top-24 sm:top-11 sm:w-[440px] max-h-[70vh] bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden z-50 flex flex-col">
                  <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-600">
                    <span>
                      「{searchQuery}」の検索結果 ({searchHits.length}
                      {searchHits.length >= 80 ? "+" : ""}件)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowSearchModal(false)}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      閉じる
                    </button>
                  </div>
                  <div className="overflow-y-auto divide-y divide-slate-100">
                    {searchHits.length === 0 ? (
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
                            {hit.text}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* しおり・お気に入りボタン */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowBookmarksPopover(!showBookmarksPopover)}
                className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center gap-1 text-xs font-bold"
                title="しおり・お気に入り一覧"
              >
                <Bookmark className="w-4 h-4 text-amber-500" />
                <span className="hidden md:inline">しおり</span>
                {(favoriteEpIds.length > 0 || lineBookmarks.length > 0) && (
                  <span className="bg-amber-100 text-amber-800 text-[10px] px-1.5 py-0.2 rounded-full">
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

            {/* エディタ起動ボタン */}
            <button
              type="button"
              onClick={() => setShowEditor(true)}
              className="bg-[#428bca] hover:bg-[#357ebd] text-white text-xs font-bold px-3 py-2 rounded-lg hidden sm:flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">追加・編集</span>
            </button>

            {/* ロックボタン */}
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem("ba_story_passcode");
                setInputPasscode("");
                setIsUnlocked(false);
              }}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              title="画面をロックする"
            >
              <Lock className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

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
                                                  chEpisodes.map((ep) => {
                                                    const active =
                                                      ep.id === currentEpisode?.id;
                                                    const isFav =
                                                      favoriteEpIds.includes(ep.id);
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
                                                        {isFav && (
                                                          <Star className="w-3 h-3 text-amber-400 fill-current flex-shrink-0" />
                                                        )}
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
                              {group.charId && (
                                <div className="text-[10px] text-slate-400 font-mono">
                                  ID: {group.charId}
                                </div>
                              )}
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
                              {group.episodes.map((ep) => {
                                const active = ep.id === currentEpisode?.id;
                                const isFav = favoriteEpIds.includes(ep.id);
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
                                    {isFav && (
                                      <Star className="w-3 h-3 text-amber-400 fill-current flex-shrink-0" />
                                    )}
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
                                volEps.map((ep) => {
                                  const active = ep.id === currentEpisode?.id;
                                  return (
                                    <button
                                      key={ep.id}
                                      type="button"
                                      onClick={() => {
                                        setSelectedEpId(ep.id);
                                        setHighlightBlockId(null);
                                        setMobileSidebarOpen(false);
                                      }}
                                      className={`w-full text-left pl-6 pr-3 py-2 text-xs transition-colors flex items-center justify-between ${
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
                      const active = ep.id === currentEpisode?.id;
                      const isFav = favoriteEpIds.includes(ep.id);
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
                          {isFav && (
                            <Star className="w-3 h-3 text-amber-400 fill-current flex-shrink-0" />
                          )}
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

        {/* 右メイン：ストーリーリーダー */}
        <main className="flex-1 min-w-0">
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

                <div className="flex items-center gap-2">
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

                  <button
                    type="button"
                    onClick={() => setShowEditor(true)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> この話を編集
                  </button>
                </div>
              </div>

              {/* ストーリー本文コンテナ */}
              <div className="bg-white rounded-[8px] border border-[#dce4ec] border-l-[3.5px] border-l-[#9bc2e6] px-5 sm:px-9 py-6 shadow-xs">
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
                />
              </div>

              {/* 前後のエピソード移動フッター */}
              <div className="flex items-center justify-between pt-2 pb-10">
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

                {currentEpIndex >= 0 && currentEpIndex < categoryEpisodes.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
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
            <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-400">
              表示するエピソードがありません。右上の「追加・編集」から作成してください。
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

      {/* ブラウザ専用エディタモーダル */}
      {showEditor && (
        <StoryEditorModal
          db={db}
          initialEpisodeId={currentEpisode?.id}
          onSaveDb={handleSaveDb}
          onClose={() => setShowEditor(false)}
        />
      )}

      {/* BGMジュークボックスモーダル */}
      <BgmJukeboxModal
        open={showBgmModal}
        onClose={() => setShowBgmModal(false)}
      />
    </div>
  );
}

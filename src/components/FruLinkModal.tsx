"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Heart,
  Image as ImageIcon,
  Repeat2,
  Search,
  Loader2,
  X,
  MessageSquare,
} from "lucide-react";
import { includesHiragana } from "@/lib/searchQueryParser";

interface FruLinkProfile {
  id: number;
  name: string;
  handle: string;
  avatarUrl: string;
  verified: boolean;
}

interface FruLinkPost {
  id: number;
  masterPostId: number;
  profileId: number;
  repostProfileId: number;
  text: string;
  images: string[];
  repostCount: number;
  likeCount: number;
  arc: "ch1" | "ch2" | "interlude" | "ch3";
}

interface FruLinkCatalog {
  title: string;
  instanceName: string;
  adminHandle: string;
  profiles: Record<string, FruLinkProfile>;
  posts: FruLinkPost[];
}

interface FruLinkThread {
  root: FruLinkPost;
  replies: FruLinkPost[];
}

type ArcFilter = "all" | "images" | "ch1" | "ch2" | "interlude" | "ch3";

const ARC_TABS: { key: ArcFilter; label: string }[] = [
  { key: "all", label: "すべて" },
  { key: "images", label: "画像付き" },
  { key: "ch1", label: "1章（くねくね・駅）" },
  { key: "ch2", label: "2章（鐘崎港・カニ）" },
  { key: "interlude", label: "幕間（ゲヘナ・海洋高校）" },
  { key: "ch3", label: "3章（列車・D.U.）" },
];

const ARC_BADGE: Record<FruLinkPost["arc"], { label: string; cls: string }> = {
  ch1: { label: "1章", cls: "bg-sky-50 text-sky-700 border-sky-200" },
  ch2: { label: "2章", cls: "bg-orange-50 text-orange-700 border-orange-200" },
  interlude: {
    label: "第2部連動",
    cls: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  ch3: { label: "3章", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
};

const EMPTY_FRULINK_CATALOG: FruLinkCatalog = {
  title: "",
  instanceName: "FruLink",
  adminHandle: "",
  profiles: {},
  posts: [],
};
let cachedFruLinkCatalog: FruLinkCatalog | null = null;
let loadingFruLinkPromise: Promise<FruLinkCatalog> | null = null;

function loadFruLinkCatalog(): Promise<FruLinkCatalog> {
  if (cachedFruLinkCatalog) return Promise.resolve(cachedFruLinkCatalog);
  if (!loadingFruLinkPromise) {
    loadingFruLinkPromise = import("@/lib/fruLinkCatalog.json")
      .then((mod) => {
        cachedFruLinkCatalog = (mod.default ?? mod) as FruLinkCatalog;
        return cachedFruLinkCatalog;
      })
      .catch((err) => {
        loadingFruLinkPromise = null;
        throw err;
      });
  }
  return loadingFruLinkPromise;
}

export function FruLinkModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [catalog, setCatalog] = useState<FruLinkCatalog>(
    () => cachedFruLinkCatalog ?? EMPTY_FRULINK_CATALOG
  );
  const [loadingCatalog, setLoadingCatalog] = useState<boolean>(
    () => !cachedFruLinkCatalog
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [arcFilter, setArcFilter] = useState<ArcFilter>("all");
  const [query, setQuery] = useState<string>("");
  const [zoomImg, setZoomImg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (cachedFruLinkCatalog) {
      setCatalog(cachedFruLinkCatalog);
      setLoadingCatalog(false);
      setLoadError(null);
      return;
    }
    let cancelled = false;
    setLoadingCatalog(true);
    setLoadError(null);
    loadFruLinkCatalog()
      .then((loaded) => {
        if (!cancelled) {
          setCatalog(loaded);
          setLoadingCatalog(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError("フルリンクデータの読み込みに失敗しました。");
          setLoadingCatalog(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const threads = useMemo<FruLinkThread[]>(() => {
    const byId = new Map<number, FruLinkPost>();
    for (const p of catalog.posts) {
      byId.set(p.id, p);
    }

    const findRootId = (p: FruLinkPost): number => {
      let cur = p;
      const seen = new Set<number>([cur.id]);
      while (cur.masterPostId > 0) {
        const parent = byId.get(cur.masterPostId);
        if (!parent || seen.has(parent.id)) break;
        seen.add(parent.id);
        cur = parent;
      }
      return cur.id;
    };

    const replyBuckets = new Map<number, FruLinkPost[]>();
    const roots: FruLinkPost[] = [];

    for (const p of catalog.posts) {
      if (p.masterPostId === 0) {
        roots.push(p);
      } else {
        const rId = findRootId(p);
        if (!replyBuckets.has(rId)) replyBuckets.set(rId, []);
        replyBuckets.get(rId)!.push(p);
      }
    }

    roots.sort((a, b) => a.id - b.id);
    return roots.map((root) => ({
      root,
      replies: (replyBuckets.get(root.id) || []).sort((a, b) => a.id - b.id),
    }));
  }, [catalog]);

  const filteredThreads = useMemo(() => {
    const q = query.trim();
    return threads.filter((th) => {
      const allPosts = [th.root, ...th.replies];
      if (arcFilter === "images") {
        if (!allPosts.some((p) => p.images.length > 0)) return false;
      } else if (arcFilter !== "all") {
        if (th.root.arc !== arcFilter) return false;
      }

      if (!q) return true;
      return allPosts.some((p) => {
        const prof = catalog.profiles[String(p.profileId)];
        return includesHiragana(
          `${p.text} ${prof?.name || ""} ${prof?.handle || ""}`,
          q
        );
      });
    });
  }, [threads, catalog, arcFilter, query]);

  if (!open) return null;

  const renderPostCard = (post: FruLinkPost, isReply = false) => {
    const prof = catalog.profiles[String(post.profileId)];
    const repostProf =
      post.repostProfileId > 0
        ? catalog.profiles[String(post.repostProfileId)]
        : null;
    const isDeleted = post.text.includes("[この投稿は削除されました]");
    const arcBadge = ARC_BADGE[post.arc];

    return (
      <div
        key={post.id}
        className={
          isReply
            ? "ml-6 sm:ml-10 mt-2.5 pl-3.5 border-l-2 border-sky-200/90 space-y-1.5"
            : "space-y-2"
        }
      >
        {repostProf && (
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
            <Repeat2 className="w-3.5 h-3.5 text-emerald-500" />
            <span>{repostProf.name} がリポスト</span>
          </div>
        )}
        <div className="flex items-start gap-3">
          {prof?.avatarUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={prof.avatarUrl}
              alt={prof.name}
              loading="lazy"
              referrerPolicy="no-referrer"
              className={`${
                isReply ? "w-8 h-8" : "w-10 h-10"
              } rounded-full object-cover border border-slate-200 bg-slate-100 shrink-0`}
            />
          ) : (
            <div
              className={`${
                isReply ? "w-8 h-8" : "w-10 h-10"
              } rounded-full bg-slate-200 shrink-0`}
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                <span className="text-sm font-black text-slate-800 truncate">
                  {prof?.name || `User ${post.profileId}`}
                </span>
                {prof?.verified && (
                  <CheckCircle2
                    className="w-3.5 h-3.5 text-[#00aeef] shrink-0"
                    aria-label="認証済み"
                  />
                )}
                {prof?.handle && (
                  <span className="text-xs text-slate-400 font-medium truncate">
                    {prof.handle}
                  </span>
                )}
              </div>
              {!isReply && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`px-1.5 py-0.2 rounded border text-[10px] font-bold ${arcBadge.cls}`}
                  >
                    {arcBadge.label}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    #{post.id}
                  </span>
                </div>
              )}
            </div>

            <div
              className={`mt-1 text-[13.5px] leading-relaxed whitespace-pre-wrap break-words ${
                isDeleted ? "italic text-slate-400" : "text-slate-700"
              }`}
            >
              {post.text}
            </div>

            {post.images.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {post.images.map((imgUrl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setZoomImg(imgUrl)}
                    className="group relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 max-w-md cursor-zoom-in"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imgUrl}
                      alt={`FruLink投稿 #${post.id}`}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="max-h-64 w-auto object-contain group-hover:brightness-95 transition"
                    />
                  </button>
                ))}
              </div>
            )}

            <div className="mt-2 flex items-center gap-4 text-[11px] font-bold text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Repeat2 className="w-3.5 h-3.5 text-emerald-500/80" />
                {post.repostCount}
              </span>
              <span className="inline-flex items-center gap-1">
                <Heart className="w-3.5 h-3.5 text-rose-400" />
                {post.likeCount}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl h-[88vh] bg-[#f4f7fb] rounded-2xl border border-sky-200 shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ヘッダー */}
        <div className="bg-gradient-to-r from-[#1e3a5f] via-[#26507d] to-[#0284c7] text-white px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-sky-300 shrink-0" />
              <h2 className="font-black text-base sm:text-lg tracking-tight truncate">
                SNS「フルリンク (FruLink)」
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-bold shrink-0">
                インスタンス: {catalog.instanceName}
              </span>
            </div>
            <p className="text-[11px] text-sky-100/90 mt-0.5 truncate">
              Ex. ロア追跡編 作中SNSアーカイブ（全{catalog.posts.length}投稿 /{" "}
              {Object.keys(catalog.profiles).length}アカウント）
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 text-white transition cursor-pointer shrink-0"
            title="閉じる"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 検索 ＆ チャプターフィルタ */}
        <div className="bg-white border-b border-slate-200 px-4 py-2.5 space-y-2 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="投稿内容・アカウント名・IDで検索（ひらがな検索対応）..."
              className="w-full pl-9 pr-8 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm outline-none focus:border-[#00aeef] text-slate-800"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {ARC_TABS.map((tab) => {
              const active = arcFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setArcFilter(tab.key)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                    active
                      ? "bg-[#0284c7] text-white shadow-2xs"
                      : "bg-slate-100 text-slate-600 hover:bg-sky-50 hover:text-sky-700"
                  }`}
                >
                  {tab.key === "images" && <ImageIcon className="w-3 h-3" />}
                  {tab.label}
                </button>
              );
            })}
            <span className="ml-auto text-[11px] font-bold text-slate-400">
              {filteredThreads.length}スレッド表示
            </span>
          </div>
        </div>

        {/* タイムライン一覧 */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
          {loadingCatalog ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-[#0284c7]" />
              <span>フルリンクのアーカイブを読み込み中...</span>
            </div>
          ) : loadError ? (
            <div className="bg-white rounded-xl border border-rose-200 p-8 text-center text-xs text-rose-600">
              {loadError}
            </div>
          ) : filteredThreads.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-400">
              該当するフルリンクの投稿が見つかりませんでした。
            </div>
          ) : (
            filteredThreads.map((th) => (
              <div
                key={th.root.id}
                className="bg-white rounded-xl border border-slate-200/90 p-3.5 sm:p-4 shadow-2xs"
              >
                {renderPostCard(th.root, false)}
                {th.replies.length > 0 && (
                  <div className="mt-2 space-y-2.5">
                    {th.replies.map((rep) => renderPostCard(rep, true))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* 画像拡大プレビュー */}
      {zoomImg && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/85 flex items-center justify-center p-4"
          onClick={() => setZoomImg(null)}
        >
          <button
            type="button"
            onClick={() => setZoomImg(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={zoomImg}
            alt="FruLink画像拡大"
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[90vh] object-contain rounded-xl shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}

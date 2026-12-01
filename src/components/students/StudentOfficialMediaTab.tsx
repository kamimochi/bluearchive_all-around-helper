"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { R2_PUBLIC_BASE_URL, toR2ThumbUrl } from "@/lib/r2Assets";

export interface StudentIntroCardEntry {
  k: string;
  x?: string;
}

export interface StudentMediaItem {
  k: string;
  l: string;
}

export interface StudentMediaCatalog {
  generatedAt: string;
  byId: Record<
    string,
    {
      cards?: StudentIntroCardEntry[];
      banners?: string[];
    }
  >;
  yonkoma: StudentMediaItem[];
  aoharu: StudentMediaItem[];
  fankit: StudentMediaItem[];
  byBase: Record<
    string,
    {
      y?: number[];
      a?: number[];
      f?: number[];
    }
  >;
}

interface LightboxEntry {
  key: string;
  fullUrl: string;
  categoryLabel: string;
  title: string;
  xUrl?: string;
}

let cachedMediaCatalog: StudentMediaCatalog | null = null;
let inflightMediaPromise: Promise<StudentMediaCatalog | null> | null = null;

async function loadStudentMediaCatalog(): Promise<StudentMediaCatalog | null> {
  if (cachedMediaCatalog) return cachedMediaCatalog;
  if (inflightMediaPromise) return inflightMediaPromise;

  inflightMediaPromise = fetch("/data/studentMediaCatalog.json", {
    cache: "force-cache",
  })
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as StudentMediaCatalog;
      cachedMediaCatalog = json;
      return json;
    })
    .catch((err) => {
      console.error("Failed to load studentMediaCatalog:", err);
      return null;
    })
    .finally(() => {
      inflightMediaPromise = null;
    });

  return inflightMediaPromise;
}

function r2FullUrl(r2Key: string): string {
  return `${R2_PUBLIC_BASE_URL}/${r2Key}`;
}

function r2ThumbUrl(r2Key: string, widthPx = 360): string {
  return toR2ThumbUrl(r2FullUrl(r2Key), widthPx);
}

interface StudentOfficialMediaTabProps {
  studentId: number;
  studentName: string;
  baseName: string;
}

export function StudentOfficialMediaTab({
  studentId,
  studentName,
  baseName,
}: StudentOfficialMediaTabProps) {
  const [catalog, setCatalog] = useState<StudentMediaCatalog | null>(
    cachedMediaCatalog
  );
  const [loading, setLoading] = useState<boolean>(!cachedMediaCatalog);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState<boolean>(false);

  useEffect(() => {
    if (cachedMediaCatalog) {
      setCatalog(cachedMediaCatalog);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    loadStudentMediaCatalog().then((data) => {
      if (cancelled) return;
      setCatalog(data);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Reset lightbox when switching student
  useEffect(() => {
    setLightboxIndex(null);
    setZoomed(false);
  }, [studentId]);

  const { cards, banners, yonkomaItems, aoharuItems, fankitItems, allLightboxItems } =
    useMemo(() => {
      if (!catalog) {
        return {
          cards: [] as StudentIntroCardEntry[],
          banners: [] as string[],
          yonkomaItems: [] as StudentMediaItem[],
          aoharuItems: [] as StudentMediaItem[],
          fankitItems: [] as StudentMediaItem[],
          allLightboxItems: [] as LightboxEntry[],
        };
      }

      const idEntry = catalog.byId[String(studentId)] || {};
      const cardsList = idEntry.cards || [];
      const bannersList = idEntry.banners || [];

      const baseEntry =
        catalog.byBase[baseName] || catalog.byBase[studentName] || {};
      const yItems = (baseEntry.y || [])
        .map((idx) => catalog.yonkoma[idx])
        .filter(Boolean);
      const aItems = (baseEntry.a || [])
        .map((idx) => catalog.aoharu[idx])
        .filter(Boolean);
      const fItems = (baseEntry.f || [])
        .map((idx) => catalog.fankit[idx])
        .filter(Boolean);

      const flat: LightboxEntry[] = [];
      cardsList.forEach((c, i) => {
        flat.push({
          key: `card-${i}-${c.k}`,
          fullUrl: r2FullUrl(c.k),
          categoryLabel: "公式X 生徒紹介カード",
          title:
            cardsList.length > 1
              ? `${studentName} 紹介カード (${i + 1})`
              : `${studentName} 紹介カード`,
          xUrl: c.x,
        });
      });
      bannersList.forEach((b, i) => {
        flat.push({
          key: `banner-${i}-${b}`,
          fullUrl: r2FullUrl(b),
          categoryLabel: "公式PU募集バナー",
          title:
            bannersList.length > 1
              ? `${studentName} PUバナー (${i + 1})`
              : `${studentName} PUバナー`,
        });
      });
      yItems.forEach((item, i) => {
        flat.push({
          key: `yonkoma-${i}-${item.k}`,
          fullUrl: r2FullUrl(item.k),
          categoryLabel: "ぶるーあーかいぶっ！",
          title: item.l,
        });
      });
      aItems.forEach((item, i) => {
        flat.push({
          key: `aoharu-${i}-${item.k}`,
          fullUrl: r2FullUrl(item.k),
          categoryLabel: "あおはるレコード",
          title: item.l,
        });
      });
      fItems.forEach((item, i) => {
        flat.push({
          key: `fankit-${i}-${item.k}`,
          fullUrl: r2FullUrl(item.k),
          categoryLabel: "公式ファンキット・記念イラスト",
          title: item.l,
        });
      });

      return {
        cards: cardsList,
        banners: bannersList,
        yonkomaItems: yItems,
        aoharuItems: aItems,
        fankitItems: fItems,
        allLightboxItems: flat,
      };
    }, [catalog, studentId, studentName, baseName]);

  const activeLightbox =
    lightboxIndex !== null &&
    lightboxIndex >= 0 &&
    lightboxIndex < allLightboxItems.length
      ? allLightboxItems[lightboxIndex]
      : null;

  useEffect(() => {
    if (!activeLightbox) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [activeLightbox]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxIndex(null);
        setZoomed(false);
      } else if (e.key === "ArrowLeft") {
        setLightboxIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + allLightboxItems.length) % allLightboxItems.length
        );
        setZoomed(false);
      } else if (e.key === "ArrowRight") {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % allLightboxItems.length
        );
        setZoomed(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIndex, allLightboxItems.length]);

  const openLightboxByKey = (targetKey: string) => {
    const idx = allLightboxItems.findIndex((item) => item.key === targetKey);
    if (idx >= 0) {
      setLightboxIndex(idx);
      setZoomed(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 sm:p-12 flex flex-col items-center justify-center gap-2.5 text-slate-500">
        <Loader2 className="w-6 h-6 animate-spin text-[#00aeef]" />
        <span className="text-xs font-bold">公式資料を読み込み中...</span>
      </div>
    );
  }

  const hasAny =
    cards.length > 0 ||
    banners.length > 0 ||
    yonkomaItems.length > 0 ||
    aoharuItems.length > 0 ||
    fankitItems.length > 0;

  if (!hasAny) {
    return (
      <div className="p-8 sm:p-12 text-center space-y-2 text-slate-400">
        <ImageIcon className="w-8 h-8 mx-auto opacity-40" />
        <p className="text-xs sm:text-sm font-bold">
          この生徒の公式資料はまだ登録されていません。
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* ① 生徒紹介カード ＆ ② PU募集バナー */}
      {(cards.length > 0 || banners.length > 0) && (
        <section className="space-y-3">
          <h3 className="text-sm font-black text-slate-800 flex items-center gap-1.5">
            <Megaphone className="w-4 h-4 text-[#00aeef]" />
            公式紹介カード・募集バナー
          </h3>

          <div
            className={`grid grid-cols-1 gap-4 ${
              cards.length > 0 && banners.length > 0 ? "md:grid-cols-12" : ""
            }`}
          >
            {cards.length > 0 && (
              <div
                className={
                  banners.length > 0
                    ? "md:col-span-5 space-y-3"
                    : "grid grid-cols-1 sm:grid-cols-2 gap-3"
                }
              >
                {cards.map((c, i) => (
                  <div
                    key={c.k}
                    className="rounded-xl border border-slate-200 bg-slate-50/80 overflow-hidden flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => openLightboxByKey(`card-${i}-${c.k}`)}
                      className="group relative w-full bg-slate-900/5 overflow-hidden cursor-pointer"
                      title="クリックで拡大表示"
                    >
                      <img
                        src={r2ThumbUrl(c.k, 360)}
                        alt={`${studentName} 公式紹介カード`}
                        loading="lazy"
                        decoding="async"
                        className="w-full max-h-[340px] object-contain mx-auto transition-transform duration-200 group-hover:scale-[1.02]"
                      />
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-slate-900/70 text-white text-[10px] font-bold opacity-0 group-hover:opacity-100 transition">
                        拡大
                      </span>
                    </button>
                    <div className="px-3 py-2 flex items-center justify-between gap-2 border-t border-slate-200/70 bg-white">
                      <span className="text-[11px] font-bold text-slate-600">
                        生徒紹介カード{cards.length > 1 ? ` (${i + 1})` : ""}
                      </span>
                      {c.x && (
                        <a
                          href={c.x}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 text-slate-700 hover:text-sky-700 text-[11px] font-bold border border-slate-200 hover:border-sky-300 transition"
                        >
                          <span>公式Xで見る</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {banners.length > 0 && (
              <div
                className={
                  cards.length > 0
                    ? "md:col-span-7 space-y-3"
                    : "grid grid-cols-1 sm:grid-cols-2 gap-3"
                }
              >
                {banners.map((b, i) => (
                  <div
                    key={b}
                    className="rounded-xl border border-slate-200 bg-slate-50/80 overflow-hidden flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => openLightboxByKey(`banner-${i}-${b}`)}
                      className="group relative w-full aspect-video bg-slate-900 overflow-hidden cursor-pointer"
                      title="クリックで拡大表示"
                    >
                      <img
                        src={r2ThumbUrl(b, 360)}
                        alt={`${studentName} ピックアップバナー`}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                      />
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-slate-900/70 text-white text-[10px] font-bold opacity-0 group-hover:opacity-100 transition">
                        拡大
                      </span>
                    </button>
                    <div className="px-3 py-2 flex items-center justify-between border-t border-slate-200/70 bg-white">
                      <span className="text-[11px] font-bold text-slate-600">
                        ピックアップ募集バナー
                        {banners.length > 1 ? ` (${i + 1})` : ""}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ③-1 ぶるーあーかいぶっ！（公式4コマ） */}
      {yonkomaItems.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-800 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-sky-500" />
              ぶるーあーかいぶっ！
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-[11px] font-bold text-sky-700">
              {yonkomaItems.length}話
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {yonkomaItems.map((item, i) => (
              <button
                key={item.k}
                type="button"
                onClick={() => openLightboxByKey(`yonkoma-${i}-${item.k}`)}
                className="group text-left rounded-xl border border-slate-200 hover:border-[#00aeef] bg-white overflow-hidden transition shadow-2xs hover:shadow-sm cursor-pointer flex flex-col"
              >
                <div className="relative aspect-[3/4] w-full bg-slate-100 overflow-hidden">
                  <img
                    src={r2ThumbUrl(item.k, 360)}
                    alt={`ぶるーあーかいぶっ！ ${item.l}`}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="px-2.5 py-1.5 border-t border-slate-100 text-[11px] font-bold text-slate-700 truncate">
                  {item.l}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ③-2 あおはるレコード */}
      {aoharuItems.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-800 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-emerald-500" />
              あおはるレコード
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
              {aoharuItems.length}話
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {aoharuItems.map((item, i) => (
              <button
                key={item.k}
                type="button"
                onClick={() => openLightboxByKey(`aoharu-${i}-${item.k}`)}
                className="group text-left rounded-xl border border-slate-200 hover:border-emerald-400 bg-white overflow-hidden transition shadow-2xs hover:shadow-sm cursor-pointer flex flex-col"
              >
                <div className="relative aspect-[3/4] w-full bg-slate-100 overflow-hidden">
                  <img
                    src={r2ThumbUrl(item.k, 360)}
                    alt={`あおはるレコード ${item.l}`}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="px-2.5 py-1.5 border-t border-slate-100 text-[11px] font-bold text-slate-700 truncate">
                  {item.l}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ④ 公式ファンキット・記念イラスト */}
      {fankitItems.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-800 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-500" />
              公式ファンキット・記念イラスト
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-700">
              {fankitItems.length}点
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {fankitItems.map((item, i) => (
              <button
                key={item.k}
                type="button"
                onClick={() => openLightboxByKey(`fankit-${i}-${item.k}`)}
                className="group text-left rounded-xl border border-slate-200 hover:border-amber-400 bg-white overflow-hidden transition shadow-2xs hover:shadow-sm cursor-pointer flex flex-col"
              >
                <div className="relative aspect-square w-full bg-slate-100 overflow-hidden">
                  <img
                    src={r2ThumbUrl(item.k, 360)}
                    alt={item.l}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="px-2.5 py-1.5 border-t border-slate-100 text-[11px] font-bold text-slate-700 truncate">
                  {item.l}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Lightbox Modal (Portal to document.body so ancestor backdrop-filter doesn't trap fixed positioning) */}
      {activeLightbox &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] h-dvh w-screen bg-slate-950/90 backdrop-blur-sm flex flex-col"
            onClick={() => {
              setLightboxIndex(null);
              setZoomed(false);
            }}
          >
            {/* Top Bar */}
            <div
              className="flex items-center justify-between gap-3 px-4 py-3 text-white bg-slate-950/60 border-b border-white/10 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-sky-300 truncate">
                  {activeLightbox.categoryLabel}
                </div>
                <div className="text-xs sm:text-sm font-black truncate">
                  {activeLightbox.title}
                  <span className="ml-2 text-[11px] font-normal text-slate-400">
                    ({(lightboxIndex ?? 0) + 1} / {allLightboxItems.length})
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {activeLightbox.xUrl && (
                  <a
                    href={activeLightbox.xUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-sky-500/80 text-white text-xs font-bold transition"
                  >
                    <span>公式Xで見る</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition cursor-pointer"
                  title={zoomed ? "画面に合わせる" : "原寸に近いサイズで拡大表示"}
                >
                  {zoomed ? (
                    <>
                      <ZoomOut className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">全体表示</span>
                    </>
                  ) : (
                    <>
                      <ZoomIn className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">拡大表示</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLightboxIndex(null);
                    setZoomed(false);
                  }}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white transition cursor-pointer"
                  aria-label="閉じる"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Image Stage */}
            <div
              className={
                zoomed
                  ? "relative flex-1 min-h-0 overflow-auto p-3 sm:p-6 flex items-start justify-center"
                  : "relative flex-1 min-h-0 overflow-hidden flex items-center justify-center p-3 sm:p-6"
              }
            >
              {allLightboxItems.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIndex((prev) =>
                      prev === null
                        ? null
                        : (prev - 1 + allLightboxItems.length) %
                          allLightboxItems.length
                    );
                    setZoomed(false);
                  }}
                  className="fixed left-3 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-slate-900/75 hover:bg-sky-500 text-white border border-white/20 shadow-lg transition cursor-pointer"
                  aria-label="前の画像"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}

              <img
                src={activeLightbox.fullUrl}
                alt={activeLightbox.title}
                onClick={(e) => {
                  e.stopPropagation();
                  setZoomed((z) => !z);
                }}
                className={
                  zoomed
                    ? "max-w-none max-h-none w-auto h-auto rounded-lg shadow-2xl cursor-zoom-out my-auto"
                    : "max-w-full max-h-full w-auto h-auto object-contain rounded-lg shadow-2xl cursor-zoom-in"
                }
              />

              {allLightboxItems.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIndex((prev) =>
                      prev === null ? null : (prev + 1) % allLightboxItems.length
                    );
                    setZoomed(false);
                  }}
                  className="fixed right-3 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-slate-900/75 hover:bg-sky-500 text-white border border-white/20 shadow-lg transition cursor-pointer"
                  aria-label="次の画像"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

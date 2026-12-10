"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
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
      cardsEn?: StudentIntroCardEntry[];
      bannersEn?: string[];
    }
  >;
  yonkoma: StudentMediaItem[];
  yonkomaEn?: StudentMediaItem[];
  aoharu: StudentMediaItem[];
  fankit: StudentMediaItem[];
  byBase: Record<
    string,
    {
      y?: number[];
      ye?: number[];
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

const STUDENT_MEDIA_CATALOG_URL = "/data/studentMediaCatalog.json?v=4";

let cachedMediaCatalog: StudentMediaCatalog | null = null;
let inflightMediaPromise: Promise<StudentMediaCatalog | null> | null = null;

async function loadStudentMediaCatalog(): Promise<StudentMediaCatalog | null> {
  if (cachedMediaCatalog) return cachedMediaCatalog;
  if (inflightMediaPromise) return inflightMediaPromise;

  inflightMediaPromise = fetch(STUDENT_MEDIA_CATALOG_URL, {
    cache: "no-cache",
  })
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      let json = (await res.json()) as StudentMediaCatalog;
      // Guard against stale pre-Global CDN/browser cache lacking yonkomaEn
      if (!Array.isArray(json?.yonkomaEn)) {
        const retryRes = await fetch(
          `${STUDENT_MEDIA_CATALOG_URL}&r=${Date.now()}`,
          { cache: "reload" }
        );
        if (retryRes.ok) {
          json = (await retryRes.json()) as StudentMediaCatalog;
        }
      }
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
  const [region, setRegion] = useState<"jp" | "global">("jp");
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

  // Reset lightbox when switching student or region
  useEffect(() => {
    setLightboxIndex(null);
    setZoomed(false);
  }, [studentId, region]);

  const {
    cards,
    banners,
    yonkomaItems,
    aoharuItems,
    fankitItems,
    allLightboxItems,
    jpCount,
    globalCount,
  } = useMemo(() => {
    if (!catalog) {
      return {
        cards: [] as StudentIntroCardEntry[],
        banners: [] as string[],
        yonkomaItems: [] as StudentMediaItem[],
        aoharuItems: [] as StudentMediaItem[],
        fankitItems: [] as StudentMediaItem[],
        allLightboxItems: [] as LightboxEntry[],
        jpCount: 0,
        globalCount: 0,
      };
    }

    const idEntry = catalog.byId[String(studentId)] || {};
    const baseEntry =
      catalog.byBase[baseName] || catalog.byBase[studentName] || {};

    const jpCards = idEntry.cards || [];
    const jpBanners = idEntry.banners || [];
    const jpYonkoma = (baseEntry.y || [])
      .map((idx) => catalog.yonkoma[idx])
      .filter(Boolean);
    const jpAoharu = (baseEntry.a || [])
      .map((idx) => catalog.aoharu[idx])
      .filter(Boolean);
    const sharedFankit = (baseEntry.f || [])
      .map((idx) => catalog.fankit[idx])
      .filter(Boolean);

    const glCards = idEntry.cardsEn || [];
    const glBanners = idEntry.bannersEn || [];
    const glYonkoma = (baseEntry.ye || [])
      .map((idx) => catalog.yonkomaEn?.[idx])
      .filter(Boolean) as StudentMediaItem[];

    const jpTotal =
      jpCards.length +
      jpBanners.length +
      jpYonkoma.length +
      jpAoharu.length +
      sharedFankit.length;
    const glTotal =
      glCards.length +
      glBanners.length +
      glYonkoma.length +
      sharedFankit.length;

    const cardsList = region === "jp" ? jpCards : glCards;
    const bannersList = region === "jp" ? jpBanners : glBanners;
    const yItems = region === "jp" ? jpYonkoma : glYonkoma;
    const aItems = region === "jp" ? jpAoharu : [];
    const fItems = sharedFankit;

    const flat: LightboxEntry[] = [];
    cardsList.forEach((c, i) => {
      flat.push({
        key: `card-${region}-${i}-${c.k}`,
        fullUrl: r2FullUrl(c.k),
        categoryLabel:
          region === "jp"
            ? "公式X 生徒紹介カード"
            : "公式X 生徒紹介カード（グローバル版）",
        title:
          cardsList.length > 1
            ? `${studentName} 紹介カード (${i + 1})`
            : `${studentName} 紹介カード`,
        xUrl: c.x,
      });
    });
    bannersList.forEach((b, i) => {
      flat.push({
        key: `banner-${region}-${i}-${b}`,
        fullUrl: r2FullUrl(b),
        categoryLabel:
          region === "jp"
            ? "公式PU募集バナー"
            : "公式PU募集バナー（グローバル版）",
        title:
          bannersList.length > 1
            ? `${studentName} PUバナー (${i + 1})`
            : `${studentName} PUバナー`,
      });
    });
    yItems.forEach((item, i) => {
      flat.push({
        key: `yonkoma-${region}-${i}-${item.k}`,
        fullUrl: r2FullUrl(item.k),
        categoryLabel:
          region === "jp"
            ? "ぶるーあーかいぶっ！"
            : "公式4コマ（グローバル・海外版）",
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
      jpCount: jpTotal,
      globalCount: glTotal,
    };
  }, [catalog, studentId, studentName, baseName, region]);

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

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* 地域切替バー（日本版 / グローバル版） */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
          <Globe className="w-3.5 h-3.5 text-[#00aeef]" />
          <span>{region === "jp" ? "日本版 公式資料" : "グローバル版（海外）公式資料"}</span>
        </div>

        <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setRegion("jp")}
            className={`px-3 py-1 rounded-lg text-[11px] font-black transition cursor-pointer ${
              region === "jp"
                ? "bg-[#162235] text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            日本版
          </button>
          <button
            type="button"
            onClick={() => setRegion("global")}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-black transition cursor-pointer ${
              region === "global"
                ? "bg-[#162235] text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span>グローバル版</span>
            {globalCount === 0 && (
              <span className="text-[9px] font-bold opacity-60">なし</span>
            )}
          </button>
        </div>
      </div>

      {!hasAny && (
        <div className="py-10 text-center space-y-3 text-slate-400">
          <ImageIcon className="w-8 h-8 mx-auto opacity-40" />
          <p className="text-xs sm:text-sm font-bold">
            {region === "global"
              ? "この生徒のグローバル版資料はまだ登録されていません。"
              : "この生徒の公式資料はまだ登録されていません。"}
          </p>
          {region === "global" && jpCount > 0 && (
            <button
              type="button"
              onClick={() => setRegion("jp")}
              className="px-3.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-bold border border-sky-200 transition cursor-pointer"
            >
              日本版を表示
            </button>
          )}
        </div>
      )}

      {/* ① 生徒紹介カード ＆ ② PU募集バナー */}
      {(cards.length > 0 || banners.length > 0) && (
        <section className="space-y-3">
          <h3 className="text-sm font-black text-slate-800 flex items-center gap-1.5">
            <Megaphone className="w-4 h-4 text-[#00aeef]" />
            {region === "jp"
              ? "公式紹介カード・募集バナー"
              : "公式紹介カード・募集バナー（グローバル版）"}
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
                      onClick={() => openLightboxByKey(`card-${region}-${i}-${c.k}`)}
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
                          <span>{region === "jp" ? "公式Xで見る" : "公式X (EN) で見る"}</span>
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
                      onClick={() => openLightboxByKey(`banner-${region}-${i}-${b}`)}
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

      {/* ③-1 公式4コマ（JP: ぶるーあーかいぶっ！ / Global: 海外版4コマ） */}
      {yonkomaItems.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-800 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-sky-500" />
              {region === "jp" ? "ぶるーあーかいぶっ！" : "公式4コマ（グローバル・海外版）"}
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
                onClick={() => openLightboxByKey(`yonkoma-${region}-${i}-${item.k}`)}
                className="group text-left rounded-xl border border-slate-200 hover:border-[#00aeef] bg-white overflow-hidden transition shadow-2xs hover:shadow-sm cursor-pointer flex flex-col"
              >
                <div className="relative aspect-[3/4] w-full bg-slate-100 overflow-hidden">
                  <img
                    src={r2ThumbUrl(item.k, 360)}
                    alt={`${region === "jp" ? "ぶるーあーかいぶっ！" : "公式4コマ"} ${item.l}`}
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
              {region === "global" ? `共通・${fankitItems.length}点` : `${fankitItems.length}点`}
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

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { toR2AssetUrl } from "@/lib/r2Assets";
import { includesHiragana } from "@/lib/searchQueryParser";
import {
  Armchair,
  Box,
  ExternalLink,
  Heart,
  Loader2,
  Package,
  Search,
  Sparkles,
  X,
} from "lucide-react";

const Asset3dViewer = dynamic(
  () => import("@/components/Asset3dViewer").then((m) => m.Asset3dViewer),
  { ssr: false }
);

export interface FurnitureEntry {
  id: number;
  name: string;
  desc: string;
  category: string;
  categoryJa: string;
  subCategory: string;
  subCategoryJa: string;
  rarity: string;
  comfort: number;
  size: number[];
  setGroupId: number;
  setGroupName: string;
  craftable: boolean;
  icon: string;
  interactions: { id: number; name: string }[];
  model3d: { key: string; file: string; sizeKB: number } | null;
}

export interface ItemEntry {
  id: number;
  name: string;
  desc: string;
  category: string;
  categoryJa: string;
  rarity: string;
  icon: string;
  craftable: boolean;
  tags: string[];
}

interface FurnitureCatalogResponse {
  count: number;
  model3dCount: number;
  interactiveCount: number;
  furniture: FurnitureEntry[];
}

interface ItemsCatalogResponse {
  count: number;
  items: ItemEntry[];
}

const RARITY_STYLES: Record<string, string> = {
  SSR: "bg-gradient-to-br from-fuchsia-100 to-purple-100 border-purple-300 text-purple-800",
  SR: "bg-gradient-to-br from-amber-100 to-yellow-50 border-amber-300 text-amber-800",
  R: "bg-gradient-to-br from-sky-100 to-cyan-50 border-sky-300 text-sky-800",
  N: "bg-slate-50 border-slate-200 text-slate-600",
};

const RARITY_BADGE: Record<string, string> = {
  SSR: "bg-purple-600 text-white",
  SR: "bg-amber-500 text-white",
  R: "bg-sky-500 text-white",
  N: "bg-slate-400 text-white",
};

export function ItemsFurnitureView({
  initialSubTab = "furniture",
}: {
  initialSubTab?: "furniture" | "items";
}) {
  const [subTab, setSubTab] = useState<"furniture" | "items">(initialSubTab);

  // Furniture state
  const [furnData, setFurnData] = useState<FurnitureCatalogResponse | null>(null);
  const [furnLoading, setFurnLoading] = useState(true);
  const [furnQuery, setFurnQuery] = useState("");
  const [furnSubCat, setFurnSubCat] = useState("ALL");
  const [furnSet, setFurnSet] = useState("ALL");
  const [only3d, setOnly3d] = useState(false);
  const [onlyMotion, setOnlyMotion] = useState(false);
  const [selectedFurnId, setSelectedFurnId] = useState<number | null>(null);
  const [furnLimit, setFurnLimit] = useState(60);
  const furnScrollRef = useRef<HTMLDivElement | null>(null);
  const furnSentinelRef = useRef<HTMLDivElement | null>(null);

  // Items state
  const [itemsData, setItemsData] = useState<ItemsCatalogResponse | null>(null);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [itemQuery, setItemQuery] = useState("");
  const [itemCat, setItemCat] = useState("ALL");
  const [itemRarity, setItemRarity] = useState("ALL");
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [itemLimit, setItemLimit] = useState(80);
  const itemScrollRef = useRef<HTMLDivElement | null>(null);
  const itemSentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/data/furnitureCatalog.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: FurnitureCatalogResponse | null) => {
        if (cancelled) return;
        setFurnData(j);
        if (j?.furniture?.length) {
          const first3d = j.furniture.find((f) => f.model3d) || j.furniture[0];
          setSelectedFurnId(first3d.id);
        }
        setFurnLoading(false);
      })
      .catch(() => {
        if (!cancelled) setFurnLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (subTab !== "items" || itemsData) return;
    let cancelled = false;
    setItemsLoading(true);
    fetch("/data/itemsCatalog.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: ItemsCatalogResponse | null) => {
        if (cancelled) return;
        setItemsData(j);
        if (j?.items?.length) setSelectedItemId(j.items[0].id);
        setItemsLoading(false);
      })
      .catch(() => {
        if (!cancelled) setItemsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [subTab, itemsData]);

  const furnSubCats = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of furnData?.furniture || []) {
      map.set(f.subCategory, f.subCategoryJa);
    }
    return [...map.entries()];
  }, [furnData]);

  const furnSets = useMemo(() => {
    const set = new Set<string>();
    for (const f of furnData?.furniture || []) {
      if (f.setGroupName) set.add(f.setGroupName);
    }
    return [...set].sort((a, b) => a.localeCompare(b, "ja"));
  }, [furnData]);

  const filteredFurn = useMemo(() => {
    const list = furnData?.furniture || [];
    const q = furnQuery.trim();
    return list.filter((f) => {
      if (only3d && !f.model3d) return false;
      if (onlyMotion && f.interactions.length === 0) return false;
      if (furnSubCat !== "ALL" && f.subCategory !== furnSubCat) return false;
      if (furnSet !== "ALL" && f.setGroupName !== furnSet) return false;
      if (
        q &&
        !includesHiragana(
          `${f.name} ${f.desc} ${f.setGroupName} ${f.subCategoryJa} ${f.interactions.map((s) => s.name).join(" ")}`,
          q
        )
      ) {
        return false;
      }
      return true;
    });
  }, [furnData, furnQuery, furnSubCat, furnSet, only3d, onlyMotion]);

  const activeFurn = useMemo(() => {
    const list = furnData?.furniture || [];
    return list.find((f) => f.id === selectedFurnId) || filteredFurn[0] || list[0] || null;
  }, [furnData, selectedFurnId, filteredFurn]);

  const itemCats = useMemo(() => {
    const map = new Map<string, string>();
    for (const it of itemsData?.items || []) {
      map.set(it.category, it.categoryJa);
    }
    return [...map.entries()];
  }, [itemsData]);

  const filteredItems = useMemo(() => {
    const list = itemsData?.items || [];
    const q = itemQuery.trim();
    return list.filter((it) => {
      if (itemCat !== "ALL" && it.category !== itemCat) return false;
      if (itemRarity !== "ALL" && it.rarity !== itemRarity) return false;
      if (q && !includesHiragana(`${it.name} ${it.desc} ${it.categoryJa}`, q)) return false;
      return true;
    });
  }, [itemsData, itemQuery, itemCat, itemRarity]);

  const activeItem = useMemo(() => {
    const list = itemsData?.items || [];
    return list.find((it) => it.id === selectedItemId) || filteredItems[0] || list[0] || null;
  }, [itemsData, selectedItemId, filteredItems]);

  useEffect(() => {
    if (subTab !== "furniture") return;
    const sentinel = furnSentinelRef.current;
    const root = furnScrollRef.current;
    if (!sentinel || furnLimit >= filteredFurn.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setFurnLimit((n) => Math.min(n + 60, filteredFurn.length));
        }
      },
      { root: root || null, rootMargin: "320px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [subTab, furnLimit, filteredFurn.length]);

  useEffect(() => {
    if (subTab !== "items") return;
    const sentinel = itemSentinelRef.current;
    const root = itemScrollRef.current;
    if (!sentinel || itemLimit >= filteredItems.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setItemLimit((n) => Math.min(n + 80, filteredItems.length));
        }
      },
      { root: root || null, rootMargin: "320px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [subTab, itemLimit, filteredItems.length]);

  return (
    <div className="space-y-4">
      {/* Sub-Tab Switcher: Furniture 3D vs Items */}
      <div className="bg-white rounded-2xl border border-sky-200/80 p-3 shadow-2xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab("furniture")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
              subTab === "furniture"
                ? "bg-amber-500 text-white shadow-2xs"
                : "bg-slate-50 text-slate-600 border border-slate-200 hover:bg-amber-50 hover:text-amber-800"
            }`}
          >
            <Armchair className="w-4 h-4" />
            <span>カフェ家具図鑑 ＆ 3D閲覧</span>
            {furnData && (
              <span className="text-[10px] px-1.5 rounded-full bg-black/15">
                {furnData.count}種 / 3D {furnData.model3dCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubTab("items")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
              subTab === "items"
                ? "bg-[#00aeef] text-white shadow-2xs"
                : "bg-slate-50 text-slate-600 border border-slate-200 hover:bg-sky-50 hover:text-sky-800"
            }`}
          >
            <Package className="w-4 h-4" />
            <span>アイテム図鑑</span>
            {itemsData && (
              <span className="text-[10px] px-1.5 rounded-full bg-black/15">
                {itemsData.count}種
              </span>
            )}
          </button>
        </div>

        <span className="text-[11px] font-semibold text-slate-500">
          {subTab === "furniture"
            ? "家具の快適度・モーション対応生徒・実機3Dモデルを一覧で鑑賞できます"
            : "育成素材・贈り物・神名文字・オーパーツ等をカテゴリ別に検索できます"}
        </span>
      </div>

      {/* ==================== FURNITURE TAB ==================== */}
      {subTab === "furniture" && (
        <>
          {furnLoading ? (
            <div className="bg-white rounded-2xl border border-sky-200/80 p-12 text-center space-y-2">
              <Loader2 className="w-6 h-6 animate-spin text-amber-500 mx-auto" />
              <p className="text-xs font-bold text-slate-500">家具図鑑データを読み込み中...</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left: Filters + Furniture Cards */}
              <div className="lg:col-span-7 space-y-3">
                <div className="bg-white rounded-2xl border border-sky-200/80 p-3 shadow-2xs space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[180px]">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={furnQuery}
                        onChange={(e) => {
                          setFurnQuery(e.target.value);
                          setFurnLimit(60);
                        }}
                        placeholder="家具名・セット名・モーション生徒名で検索..."
                        className="w-full pl-8 pr-6 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-400 outline-none text-xs"
                      />
                      {furnQuery && (
                        <button
                          type="button"
                          onClick={() => setFurnQuery("")}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setOnly3d((v) => !v);
                        setFurnLimit(60);
                      }}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1 transition cursor-pointer ${
                        only3d
                          ? "bg-[#00aeef] text-white border-[#00aeef]"
                          : "bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100"
                      }`}
                    >
                      <Box className="w-3.5 h-3.5" />
                      <span>3D対応のみ</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setOnlyMotion((v) => !v);
                        setFurnLimit(60);
                      }}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1 transition cursor-pointer ${
                        onlyMotion
                          ? "bg-pink-500 text-white border-pink-500"
                          : "bg-pink-50 text-pink-700 border-pink-200 hover:bg-pink-100"
                      }`}
                    >
                      <Heart className="w-3.5 h-3.5" />
                      <span>モーション家具</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={furnSubCat}
                      onChange={(e) => {
                        setFurnSubCat(e.target.value);
                        setFurnLimit(60);
                      }}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 outline-none"
                    >
                      <option value="ALL">全カテゴリ</option>
                      {furnSubCats.map(([k, ja]) => (
                        <option key={k} value={k}>
                          {ja}
                        </option>
                      ))}
                    </select>

                    <select
                      value={furnSet}
                      onChange={(e) => {
                        setFurnSet(e.target.value);
                        setFurnLimit(60);
                      }}
                      className="flex-1 min-w-[160px] px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 outline-none"
                    >
                      <option value="ALL">全テーマセット ({furnSets.length})</option>
                      {furnSets.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>

                    <span className="text-[11px] font-bold text-slate-500">
                      {filteredFurn.length} 件ヒット
                    </span>
                  </div>
                </div>

                {/* Furniture Grid */}
                <div
                  ref={furnScrollRef}
                  onScroll={(e) => {
                    if (furnLimit >= filteredFurn.length) return;
                    const el = e.currentTarget;
                    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 280) {
                      setFurnLimit((n) => Math.min(n + 60, filteredFurn.length));
                    }
                  }}
                  className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-[680px] overflow-y-auto pr-1"
                >
                  {filteredFurn.slice(0, furnLimit).map((f) => {
                    const isActive = activeFurn?.id === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setSelectedFurnId(f.id)}
                        className={`relative text-left p-2 rounded-xl border transition cursor-pointer flex flex-col gap-1.5 ${
                          isActive
                            ? "bg-amber-50 border-amber-500 ring-1 ring-amber-400"
                            : "bg-white border-slate-200 hover:border-sky-300 hover:bg-sky-50/30"
                        }`}
                      >
                        <div className={`relative h-20 rounded-lg border flex items-center justify-center p-1.5 ${RARITY_STYLES[f.rarity] || RARITY_STYLES.N}`}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={toR2AssetUrl(`https://schaledb.com/images/furniture/icon/${f.icon}.webp`)}
                            alt={f.name}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="max-h-full max-w-full object-contain"
                          />
                          <div className="absolute top-1 left-1 flex items-center gap-0.5">
                            {f.model3d && (
                              <span className="px-1 py-0.2 rounded bg-[#00aeef] text-white text-[8.5px] font-black">
                                3D
                              </span>
                            )}
                            {f.interactions.length > 0 && (
                              <span className="px-1 py-0.2 rounded bg-pink-500 text-white text-[8.5px] font-black">
                                ★
                              </span>
                            )}
                          </div>
                          <span className={`absolute bottom-1 right-1 px-1 py-0.2 rounded text-[8.5px] font-black ${RARITY_BADGE[f.rarity] || RARITY_BADGE.N}`}>
                            {f.rarity}
                          </span>
                        </div>
                        <div className="text-[11px] font-black text-slate-800 line-clamp-2 leading-snug">
                          {f.name}
                        </div>
                        <div className="text-[9.5px] text-slate-400 truncate">
                          {f.subCategoryJa} ・ 快適度+{f.comfort}
                        </div>
                      </button>
                    );
                  })}
                  {filteredFurn.length > furnLimit && (
                    <div
                      ref={furnSentinelRef}
                      className="col-span-full py-2.5 text-center text-[11px] font-bold text-slate-400"
                    >
                      スクロールでさらに読み込み中...（残り {filteredFurn.length - furnLimit} 件）
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Selected Furniture Inspector + Embedded 3D Viewer */}
              <aside className="lg:col-span-5 space-y-3 h-fit lg:sticky lg:top-20">
                {activeFurn && (
                  <div className="bg-white rounded-2xl border border-sky-200/80 shadow-2xs overflow-hidden">
                    {/* 3D Model Viewer Stage (when available) or Large Icon Preview */}
                    {activeFurn.model3d ? (
                      <div className="h-[340px]">
                        <Asset3dViewer
                          modelFile={activeFurn.model3d.file}
                          title={activeFurn.name}
                          subtitle={`${activeFurn.setGroupName || activeFurn.subCategoryJa} ・ 快適度 +${activeFurn.comfort}`}
                          sizeKB={activeFurn.model3d.sizeKB}
                          kind="furniture"
                          compact
                          defaultTheme="cafe"
                        />
                      </div>
                    ) : (
                      <div className={`h-44 flex flex-col items-center justify-center p-4 border-b border-sky-100 ${RARITY_STYLES[activeFurn.rarity] || RARITY_STYLES.N}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={toR2AssetUrl(`https://schaledb.com/images/furniture/icon/${activeFurn.icon}.webp`)}
                          alt={activeFurn.name}
                          referrerPolicy="no-referrer"
                          className="max-h-28 object-contain"
                        />
                        <span className="mt-2 text-[10.5px] font-bold text-slate-500">
                          ※この家具は2Dアイコン表示のみ（内装/個別プレハブ未収録）
                        </span>
                      </div>
                    )}

                    <div className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span className={`px-1.5 py-0.2 rounded text-[9.5px] font-black ${RARITY_BADGE[activeFurn.rarity] || RARITY_BADGE.N}`}>
                              {activeFurn.rarity}
                            </span>
                            <span className="px-2 py-0.2 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                              {activeFurn.categoryJa} / {activeFurn.subCategoryJa}
                            </span>
                            {activeFurn.setGroupName && (
                              <span className="px-2 py-0.2 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">
                                {activeFurn.setGroupName}
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm sm:text-base font-black text-[#163a63]">
                            {activeFurn.name}
                          </h3>
                        </div>

                        {activeFurn.model3d && (
                          <Link
                            href={`/sd-viewer?mode=furniture&furniture=${activeFurn.id}`}
                            className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#0284c7] border border-sky-200 text-[10.5px] font-black flex items-center gap-1 shrink-0"
                          >
                            <span>全画面3D</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        )}
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed">
                        {activeFurn.desc || "（説明文なし）"}
                      </p>

                      <div className="grid grid-cols-3 gap-2 text-center text-xs">
                        <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-2">
                          <div className="text-[10px] text-amber-700 font-bold">快適度</div>
                          <div className="font-black text-amber-900">+{activeFurn.comfort}</div>
                        </div>
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-2">
                          <div className="text-[10px] text-slate-500 font-bold">サイズ</div>
                          <div className="font-black text-slate-800">
                            {activeFurn.size[0]} × {activeFurn.size[1]}
                          </div>
                        </div>
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-2">
                          <div className="text-[10px] text-slate-500 font-bold">製造</div>
                          <div className="font-black text-slate-800">
                            {activeFurn.craftable ? "製造可能" : "限定・非製造"}
                          </div>
                        </div>
                      </div>

                      {activeFurn.interactions.length > 0 && (
                        <div className="pt-2 border-t border-sky-100 space-y-1.5">
                          <div className="text-[11px] font-black text-pink-600 flex items-center gap-1">
                            <Sparkles className="w-3.5 h-3.5" />
                            モーション対応生徒 ({activeFurn.interactions.length}名)
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {activeFurn.interactions.map((st) => (
                              <Link
                                key={st.id}
                                href={`/students?id=${st.id}`}
                                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-pink-50 hover:bg-pink-100 border border-pink-200 text-[11px] font-bold text-pink-800 transition"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={toR2AssetUrl(`https://schaledb.com/images/student/icon/${st.id}.webp`)}
                                  alt={st.name}
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  className="w-5 h-5 rounded-full object-cover"
                                />
                                <span>{st.name}</span>
                              </Link>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </aside>
            </div>
          )}
        </>
      )}

      {/* ==================== ITEMS TAB ==================== */}
      {subTab === "items" && (
        <>
          {itemsLoading ? (
            <div className="bg-white rounded-2xl border border-sky-200/80 p-12 text-center space-y-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#00aeef] mx-auto" />
              <p className="text-xs font-bold text-slate-500">アイテム図鑑データを読み込み中...</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-8 space-y-3">
                <div className="bg-white rounded-2xl border border-sky-200/80 p-3 shadow-2xs space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={itemQuery}
                        onChange={(e) => {
                          setItemQuery(e.target.value);
                          setItemLimit(80);
                        }}
                        placeholder="アイテム名・説明文・ひらがなで検索..."
                        className="w-full pl-8 pr-6 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-400 outline-none text-xs"
                      />
                      {itemQuery && (
                        <button
                          type="button"
                          onClick={() => setItemQuery("")}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {["ALL", "SSR", "SR", "R", "N"].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => {
                            setItemRarity(r);
                            setItemLimit(80);
                          }}
                          className={`px-2 py-1 rounded-lg text-[10.5px] font-black border transition cursor-pointer ${
                            itemRarity === r
                              ? "bg-[#163a63] text-white border-[#163a63]"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-sky-50"
                          }`}
                        >
                          {r === "ALL" ? "全レア" : r}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setItemCat("ALL");
                        setItemLimit(80);
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                        itemCat === "ALL"
                          ? "bg-[#00aeef] text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-sky-50"
                      }`}
                    >
                      すべて ({itemsData?.count || 0})
                    </button>
                    {itemCats.map(([k, ja]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => {
                          setItemCat(k);
                          setItemLimit(80);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                          itemCat === k
                            ? "bg-[#00aeef] text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-sky-50"
                        }`}
                      >
                        {ja}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  ref={itemScrollRef}
                  onScroll={(e) => {
                    if (itemLimit >= filteredItems.length) return;
                    const el = e.currentTarget;
                    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 280) {
                      setItemLimit((n) => Math.min(n + 80, filteredItems.length));
                    }
                  }}
                  className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2 max-h-[640px] overflow-y-auto pr-1"
                >
                  {filteredItems.slice(0, itemLimit).map((it) => {
                    const isActive = activeItem?.id === it.id;
                    return (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => setSelectedItemId(it.id)}
                        className={`p-2 rounded-xl border text-left transition cursor-pointer flex flex-col gap-1 ${
                          isActive
                            ? "bg-sky-50 border-[#00aeef] ring-1 ring-sky-300"
                            : "bg-white border-slate-200 hover:border-sky-300"
                        }`}
                      >
                        <div className={`relative h-14 rounded-lg border flex items-center justify-center p-1 ${RARITY_STYLES[it.rarity] || RARITY_STYLES.N}`}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={toR2AssetUrl(`https://schaledb.com/images/item/icon/${it.icon}.webp`)}
                            alt={it.name}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="max-h-full max-w-full object-contain"
                          />
                          <span className={`absolute bottom-0.5 right-0.5 px-1 py-0.1 rounded text-[8px] font-black ${RARITY_BADGE[it.rarity] || RARITY_BADGE.N}`}>
                            {it.rarity}
                          </span>
                        </div>
                        <div className="text-[10.5px] font-bold text-slate-800 line-clamp-2 leading-tight">
                          {it.name}
                        </div>
                      </button>
                    );
                  })}
                  {filteredItems.length > itemLimit && (
                    <div
                      ref={itemSentinelRef}
                      className="col-span-full py-2.5 text-center text-[11px] font-bold text-slate-400"
                    >
                      スクロールでさらに読み込み中...（残り {filteredItems.length - itemLimit} 件）
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Selected Item Detail */}
              <aside className="lg:col-span-4 h-fit lg:sticky lg:top-20">
                {activeItem && (
                  <div className="bg-white rounded-2xl border border-sky-200/80 shadow-2xs overflow-hidden">
                    <div className={`h-36 flex items-center justify-center p-4 border-b border-sky-100 ${RARITY_STYLES[activeItem.rarity] || RARITY_STYLES.N}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={toR2AssetUrl(`https://schaledb.com/images/item/icon/${activeItem.icon}.webp`)}
                        alt={activeItem.name}
                        referrerPolicy="no-referrer"
                        className="max-h-24 object-contain"
                      />
                    </div>
                    <div className="p-4 space-y-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black ${RARITY_BADGE[activeItem.rarity] || RARITY_BADGE.N}`}>
                          {activeItem.rarity}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">
                          {activeItem.categoryJa}
                        </span>
                        {activeItem.craftable && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                            製造可能
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-black text-[#163a63]">{activeItem.name}</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {activeItem.desc || "（説明文なし）"}
                      </p>
                      <div className="text-[10.5px] font-mono text-slate-400 pt-1 border-t border-slate-100">
                        Item ID: {activeItem.id}
                      </div>
                    </div>
                  </div>
                )}
              </aside>
            </div>
          )}
        </>
      )}
    </div>
  );
}

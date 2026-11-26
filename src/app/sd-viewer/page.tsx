"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { SchaleHeader } from "@/components/SchaleHeader";
import { includesHiragana } from "@/lib/searchQueryParser";
import {
  SD_MODEL_CATALOG,
  getSdModelInfo,
  type SdModelEntry,
} from "@/lib/sdModelUrl";
import { SD_EXTRA_MODELS } from "@/lib/sdExtraModels";
import { SD_DIORAMA_SCENES } from "@/lib/sdDioramaScenes";
import { toR2AssetUrl } from "@/lib/r2Assets";
import { fetchCachedJson } from "@/lib/clientDataCache";
import type { BossCatalogData, BossEntry } from "@/components/lab/BossEncyclopediaView";
import type { FurnitureEntry } from "@/components/lab/ItemsFurnitureView";
import {
  Armchair,
  Box,
  ExternalLink,
  Layers,
  Search,
  Skull,
  Users,
  X,
} from "lucide-react";

const SdModelViewer = dynamic(
  () => import("@/components/SdModelViewer").then((m) => m.SdModelViewer),
  { ssr: false }
);
const SdDioramaViewer = dynamic(
  () => import("@/components/SdDioramaViewer").then((m) => m.SdDioramaViewer),
  { ssr: false }
);
const Asset3dViewer = dynamic(
  () => import("@/components/Asset3dViewer").then((m) => m.Asset3dViewer),
  { ssr: false }
);

interface SlimStudentEntry {
  id: number;
  name: string;
  fullRuby: string;
  school: string;
  club: string;
}

interface FlatBossModelItem {
  key: string;
  label: string;
  bossId: string;
  bossName: string;
  kind: "raid" | "multi_floor";
  armorType: string;
  portraitUrl: string;
  file: string;
  sizeKB: number;
  animCount: number;
}

type ViewerMode = "solo" | "diorama" | "boss" | "furniture";
type SoloFilter = "all" | "playable" | "extra";

interface SoloModelItem {
  key: string;
  kind: "playable" | "extra";
  studentId: number;
  extraId?: string;
  name: string;
  fullRuby: string;
  school: string;
  club: string;
  badgeLabel?: string;
  portraitUrl: string;
  model: SdModelEntry;
}

export default function SdViewerPage() {
  const [viewerMode, setViewerMode] = useState<ViewerMode>("solo");
  const [selectedSceneId, setSelectedSceneId] = useState<string>(
    SD_DIORAMA_SCENES[0].id
  );

  // Solo students & extra/NPC models
  const [students, setStudents] = useState<SlimStudentEntry[]>([]);
  const [selectedSoloKey, setSelectedSoloKey] = useState<string>("student:10005");
  const [soloFilter, setSoloFilter] = useState<SoloFilter>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);

  // Boss 3D models
  const [bossModels, setBossModels] = useState<FlatBossModelItem[]>([]);
  const [bossLoading, setBossLoading] = useState<boolean>(false);
  const [selectedBossKey, setSelectedBossKey] = useState<string>("binah");
  const [bossQuery, setBossQuery] = useState<string>("");

  // Furniture 3D models
  const [furnItems, setFurnItems] = useState<FurnitureEntry[]>([]);
  const [furnLoading, setFurnLoading] = useState<boolean>(false);
  const [selectedFurnId, setSelectedFurnId] = useState<number>(0);
  const [furnQuery, setFurnQuery] = useState<string>("");
  const [furnLimit, setFurnLimit] = useState<number>(60);
  const furnScrollRef = useRef<HTMLDivElement | null>(null);
  const furnSentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const modeParam = sp.get("mode");
      const sceneParam = sp.get("scene");
      const bossParam = sp.get("boss");
      const furnParam = Number(sp.get("furniture"));
      if (modeParam === "boss" || bossParam) {
        setViewerMode("boss");
        if (bossParam) setSelectedBossKey(bossParam);
      } else if (modeParam === "furniture" || furnParam > 0) {
        setViewerMode("furniture");
        if (furnParam > 0) setSelectedFurnId(furnParam);
      } else if (modeParam === "diorama" || sceneParam) {
        setViewerMode("diorama");
      }
      if (sceneParam && SD_DIORAMA_SCENES.some((s) => s.id === sceneParam)) {
        setSelectedSceneId(sceneParam);
      }
    }

    let cancelled = false;
    fetchCachedJson<{ rows?: unknown[][] }>("/data/studentsIndex.json")
      .then((raw) => {
        if (cancelled) return;
        const rows: unknown[][] = Array.isArray(raw?.rows) ? raw.rows : [];
        const parsed: SlimStudentEntry[] = rows
          .filter((r) => Boolean(SD_MODEL_CATALOG[String(r[0])]))
          .map((r) => ({
            id: Number(r[0]),
            name: String(r[2] || ""),
            fullRuby: String(r[6] || ""),
            school: String(r[13] || ""),
            club: String(r[15] || ""),
          }));
        setStudents(parsed);

        if (typeof window !== "undefined") {
          const sp = new URLSearchParams(window.location.search);
          const extraParam = sp.get("extra");
          const idParam = Number(sp.get("id"));
          if (extraParam && SD_EXTRA_MODELS.some((e) => e.id === extraParam)) {
            setSelectedSoloKey(`extra:${extraParam}`);
          } else if (idParam && parsed.some((s) => s.id === idParam)) {
            setSelectedSoloKey(`student:${idParam}`);
          } else if (parsed.some((s) => s.id === 10005)) {
            setSelectedSoloKey("student:10005");
          } else if (parsed[0]) {
            setSelectedSoloKey(`student:${parsed[0].id}`);
          }
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Lazy-load lightweight boss 3D index (~17 KB) when Boss 3D tab opens
  useEffect(() => {
    if (viewerMode !== "boss" || bossModels.length > 0) return;
    let cancelled = false;
    setBossLoading(true);
    (async () => {
      try {
        const idxJson = await fetchCachedJson<{ models?: FlatBossModelItem[] }>(
          "/data/bossModelsIndex.json"
        );
        let flat: FlatBossModelItem[] = Array.isArray(idxJson?.models) ? idxJson.models : [];
        if (flat.length === 0) {
          const full = await fetchCachedJson<BossCatalogData>("/data/bossCatalog.json");
          const seen = new Set<string>();
          for (const b of (full?.bosses || []) as BossEntry[]) {
            const bossBaseName = b.baseName || b.name;
            for (const m of b.models || []) {
              if (seen.has(m.key)) continue;
              seen.add(m.key);
              const displayLabel =
                bossBaseName && !m.label.includes(bossBaseName)
                  ? `${bossBaseName}・${m.label}`
                  : m.label;
              flat.push({
                key: m.key,
                label: displayLabel,
                bossId: b.id,
                bossName: bossBaseName,
                kind: b.kind,
                armorType: b.armorType,
                portraitUrl: b.portraitUrl,
                file: m.file,
                sizeKB: m.sizeKB,
                animCount: m.animCount,
              });
            }
          }
        }
        if (cancelled) return;
        setBossModels(flat);
        setSelectedBossKey((prev) =>
          flat.some((x) => x.key === prev) ? prev : flat[0]?.key || ""
        );
        setBossLoading(false);
      } catch {
        if (!cancelled) setBossLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [viewerMode, bossModels.length]);

  // Lazy-load 3D-capable furniture items when Furniture 3D tab opens
  useEffect(() => {
    if (viewerMode !== "furniture" || furnItems.length > 0) return;
    let cancelled = false;
    setFurnLoading(true);
    fetchCachedJson<{ furniture?: FurnitureEntry[] }>("/data/furnitureCatalog.json")
      .then((j) => {
        if (cancelled) return;
        const with3d = (j?.furniture || []).filter((f) => Boolean(f.model3d));
        setFurnItems(with3d);
        setSelectedFurnId((prev) =>
          with3d.some((f) => f.id === prev) ? prev : with3d[0]?.id || 0
        );
        setFurnLoading(false);
      })
      .catch(() => {
        if (!cancelled) setFurnLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [viewerMode, furnItems.length]);

  const allSoloItems = useMemo<SoloModelItem[]>(() => {
    const playable: SoloModelItem[] = [];
    for (const st of students) {
      const model = getSdModelInfo(st.id);
      if (!model) continue;
      playable.push({
        key: `student:${st.id}`,
        kind: "playable",
        studentId: st.id,
        name: st.name,
        fullRuby: st.fullRuby,
        school: st.school,
        club: st.club,
        portraitUrl: `https://schaledb.com/images/student/icon/${st.id}.webp`,
        model,
      });
    }
    const extras: SoloModelItem[] = SD_EXTRA_MODELS.map((e) => ({
      key: `extra:${e.id}`,
      kind: "extra",
      studentId: 0,
      extraId: e.id,
      name: e.name,
      fullRuby: e.fullRuby,
      school: e.school,
      club: e.club,
      badgeLabel: e.badgeLabel,
      portraitUrl: e.portraitUrl,
      model: {
        file: e.file,
        sizeKB: e.sizeKB,
        source: e.source,
      },
    }));
    return [...playable, ...extras];
  }, [students]);

  const filteredSoloItems = useMemo(() => {
    const q = searchQuery.trim();
    return allSoloItems.filter((item) => {
      if (soloFilter === "playable" && item.kind !== "playable") return false;
      if (soloFilter === "extra" && item.kind !== "extra") return false;
      if (!q) return true;
      return includesHiragana(
        `${item.name} ${item.fullRuby} ${item.school} ${item.club} ${item.badgeLabel || ""}`,
        q
      );
    });
  }, [allSoloItems, soloFilter, searchQuery]);

  const activeSoloItem = useMemo<SoloModelItem | null>(() => {
    return (
      allSoloItems.find((x) => x.key === selectedSoloKey) ||
      allSoloItems[0] ||
      null
    );
  }, [allSoloItems, selectedSoloKey]);

  const activeDiorama =
    SD_DIORAMA_SCENES.find((s) => s.id === selectedSceneId) ||
    SD_DIORAMA_SCENES[0];

  const filteredBossModels = useMemo(() => {
    const q = bossQuery.trim();
    if (!q) return bossModels;
    return bossModels.filter((b) =>
      includesHiragana(`${b.label} ${b.bossName} ${b.armorType}`, q)
    );
  }, [bossModels, bossQuery]);

  const activeBossModel =
    bossModels.find((b) => b.key === selectedBossKey) ||
    filteredBossModels[0] ||
    bossModels[0] ||
    null;

  const filteredFurn = useMemo(() => {
    const q = furnQuery.trim();
    if (!q) return furnItems;
    return furnItems.filter((f) =>
      includesHiragana(
        `${f.name} ${f.setGroupName} ${f.subCategoryJa} ${f.interactions.map((s) => s.name).join(" ")}`,
        q
      )
    );
  }, [furnItems, furnQuery]);

  const activeFurn =
    furnItems.find((f) => f.id === selectedFurnId) ||
    filteredFurn[0] ||
    furnItems[0] ||
    null;

  useEffect(() => {
    setFurnLimit(60);
  }, [furnQuery]);

  useEffect(() => {
    if (viewerMode !== "furniture") return;
    const sentinel = furnSentinelRef.current;
    const root = furnScrollRef.current;
    if (!sentinel || furnLimit >= filteredFurn.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setFurnLimit((n) => Math.min(n + 60, filteredFurn.length));
        }
      },
      { root: root || null, rootMargin: "300px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [viewerMode, furnLimit, filteredFurn.length]);

  const handleSwitchMode = (mode: ViewerMode) => {
    setViewerMode(mode);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("mode", mode);
      window.history.replaceState({}, "", url.toString());
    }
  };

  const handleSelectSoloItem = (item: SoloModelItem) => {
    setSelectedSoloKey(item.key);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (item.kind === "extra" && item.extraId) {
        url.searchParams.set("extra", item.extraId);
        url.searchParams.delete("id");
      } else {
        url.searchParams.set("id", String(item.studentId));
        url.searchParams.delete("extra");
      }
      window.history.replaceState({}, "", url.toString());
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f3f7fa] text-slate-800">
      <SchaleHeader
        activePage="sd-viewer"
        subTitle={
          viewerMode === "diorama"
            ? "360° BATTLE DIORAMA VIEWER"
            : viewerMode === "boss"
              ? "RAID BOSS 3D VIEWER"
              : viewerMode === "furniture"
                ? "CAFE FURNITURE 3D VIEWER"
                : "SD 3D MOTION VIEWER"
        }
        extraRight={
          viewerMode === "boss" ? (
            <Link
              href={activeBossModel ? `/lab?tab=bosses&bossId=${activeBossModel.bossId}` : "/lab?tab=bosses"}
              className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200/80 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <Skull className="w-3.5 h-3.5 text-rose-500" />
              <span>ボス図鑑で見る</span>
            </Link>
          ) : viewerMode === "furniture" ? (
            <Link
              href="/lab?tab=items"
              className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <Armchair className="w-3.5 h-3.5 text-amber-600" />
              <span>家具・アイテム図鑑へ</span>
            </Link>
          ) : viewerMode === "solo" && activeSoloItem?.kind === "extra" ? (
            <Link
              href="/gallery"
              className="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200/80 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#00aeef]" />
              <span>ギャラリーを見る</span>
            </Link>
          ) : (
            <Link
              href={`/students?id=${activeSoloItem?.studentId || 10005}`}
              className="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200/80 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <Users className="w-3.5 h-3.5 text-[#00aeef]" />
              <span>生徒詳細に戻る</span>
            </Link>
          )
        }
      />

      {/* Mode Switcher Bar: 4 Unified 3D Viewers */}
      <div className="bg-white/95 border-b border-sky-200/75 px-3 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 py-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => handleSwitchMode("solo")}
              className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
                viewerMode === "solo"
                  ? "bg-[#00aeef] text-white shadow-2xs"
                  : "text-slate-600 hover:bg-sky-50 hover:text-sky-800"
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              <span>単体 SD 3D</span>
              <span className={`text-[10px] px-1.5 rounded-full ${viewerMode === "solo" ? "bg-white/25 text-white" : "bg-sky-50 text-sky-700"}`}>
                {allSoloItems.length || 281 + SD_EXTRA_MODELS.length}名
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchMode("diorama")}
              className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
                viewerMode === "diorama"
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : "text-slate-600 hover:bg-emerald-50 hover:text-emerald-800"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>激戦ジオラマ</span>
              <span className={`text-[10px] px-1.5 rounded-full ${viewerMode === "diorama" ? "bg-white/25 text-white" : "bg-emerald-50 text-emerald-700"}`}>
                {SD_DIORAMA_SCENES.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchMode("boss")}
              className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
                viewerMode === "boss"
                  ? "bg-rose-600 text-white shadow-2xs"
                  : "text-slate-600 hover:bg-rose-50 hover:text-rose-800"
              }`}
            >
              <Skull className="w-3.5 h-3.5" />
              <span>ボス 3D</span>
              <span className={`text-[10px] px-1.5 rounded-full ${viewerMode === "boss" ? "bg-white/25 text-white" : "bg-rose-50 text-rose-700"}`}>
                {bossModels.length || 20}体
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchMode("furniture")}
              className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
                viewerMode === "furniture"
                  ? "bg-amber-500 text-white shadow-2xs"
                  : "text-slate-600 hover:bg-amber-50 hover:text-amber-800"
              }`}
            >
              <Armchair className="w-3.5 h-3.5" />
              <span>家具 3D</span>
              <span className={`text-[10px] px-1.5 rounded-full ${viewerMode === "furniture" ? "bg-white/25 text-white" : "bg-amber-50 text-amber-800"}`}>
                {furnItems.length ? `${furnItems.length}種` : "3D"}
              </span>
            </button>
          </div>

          <span className="hidden xl:inline text-[11px] font-semibold text-slate-500">
            {viewerMode === "diorama"
              ? "激戦カットの名場面ポーズ・配置を 360° 回転しながら鑑賞＆微調整"
              : viewerMode === "boss"
                ? "総力戦・大決戦・制約解除決戦ボスの3Dモデルとモーションを360°鑑賞"
                : viewerMode === "furniture"
                  ? "カフェ家具・トロフィーの実機3Dモデルを360°回転して鑑賞"
                  : "カフェ反応・戦闘・EXスキルをシークバーや -1F/+1F で停止して 360° 鑑賞"}
          </span>
        </div>
      </div>

      {/* MODE 1: SOLO STUDENT SD 3D */}
      {viewerMode === "solo" && (
        <main className="max-w-7xl w-full mx-auto flex-1 px-3 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <aside className="lg:col-span-4 bg-white rounded-2xl border border-sky-200/80 shadow-2xs flex flex-col max-h-[340px] lg:max-h-[calc(100vh-160px)] overflow-hidden">
            <div className="p-3 border-b border-sky-100 space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-black text-[#163a63]">
                <Box className="w-4 h-4 text-[#00aeef]" />
                SD 3D 対応モデル ({filteredSoloItems.length} / {allSoloItems.length}体)
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="生徒名・学園・ひらがなで検索..."
                  className="w-full pl-8 pr-7 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-sky-400 outline-none text-xs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => setSoloFilter("all")}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                    soloFilter === "all"
                      ? "bg-[#00aeef] text-white shadow-2xs"
                      : "bg-slate-100 text-slate-600 hover:bg-sky-50"
                  }`}
                >
                  すべて ({allSoloItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSoloFilter("playable")}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                    soloFilter === "playable"
                      ? "bg-[#00aeef] text-white shadow-2xs"
                      : "bg-slate-100 text-slate-600 hover:bg-sky-50"
                  }`}
                >
                  実装済み ({students.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSoloFilter("extra")}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                    soloFilter === "extra"
                      ? "bg-[#00aeef] text-white shadow-2xs"
                      : "bg-slate-100 text-slate-600 hover:bg-sky-50"
                  }`}
                >
                  未実装・NPC ({SD_EXTRA_MODELS.length})
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {loading ? (
                <div className="p-6 text-center text-xs font-bold text-slate-400">
                  生徒一覧を読み込み中...
                </div>
              ) : filteredSoloItems.length === 0 ? (
                <div className="p-6 text-center text-xs font-bold text-slate-400">
                  該当するモデルがありません
                </div>
              ) : (
                filteredSoloItems.map((item) => {
                  const active = activeSoloItem?.key === item.key;
                  const isNpcBadge = item.badgeLabel === "未実装" || item.badgeLabel === "NPC";
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handleSelectSoloItem(item)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl border text-left transition cursor-pointer ${
                        active
                          ? "bg-sky-50 border-[#00aeef] ring-1 ring-[#00aeef]/40"
                          : "bg-white border-slate-100 hover:border-sky-200 hover:bg-sky-50/40"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={toR2AssetUrl(item.portraitUrl)}
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (img.src !== item.portraitUrl) {
                            img.src = item.portraitUrl;
                          }
                        }}
                        alt={item.name}
                        loading="lazy"
                        className="w-8 h-8 rounded-full object-cover object-top bg-slate-100 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-black text-slate-800 truncate">
                            {item.name}
                          </span>
                          {item.badgeLabel && (
                            <span
                              className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                                isNpcBadge
                                  ? "bg-amber-100 text-amber-800 border border-amber-200/80"
                                  : "bg-slate-100 text-slate-600 border border-slate-200/80"
                              }`}
                            >
                              {item.badgeLabel}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {item.school} / {item.club}
                        </div>
                      </div>
                      <span className="text-[9.5px] font-mono text-slate-400 shrink-0">
                        {(item.model.sizeKB / 1024).toFixed(1)}MB
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          <section className="lg:col-span-8 bg-white rounded-2xl border border-sky-200/80 shadow-2xs overflow-hidden h-[560px] lg:h-[calc(100vh-160px)] flex flex-col">
            {activeSoloItem ? (
              <SdModelViewer
                studentId={activeSoloItem.studentId}
                studentName={activeSoloItem.name}
                modelFile={activeSoloItem.model.file}
                sizeKB={activeSoloItem.model.sizeKB}
                compact={false}
                showPopoutLink={false}
              />
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs font-bold text-slate-400">
                この生徒のSD 3Dモデルはまだ登録されていません。
              </div>
            )}
          </section>
        </main>
      )}

      {/* MODE 2: 360° BATTLE DIORAMA */}
      {viewerMode === "diorama" && (
        <main className="max-w-7xl w-full mx-auto flex-1 px-3 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <aside className="lg:col-span-4 bg-white rounded-2xl border border-emerald-200/80 shadow-2xs flex flex-col max-h-[300px] lg:max-h-[calc(100vh-160px)] overflow-hidden">
            <div className="p-3 border-b border-emerald-100">
              <div className="inline-flex items-center gap-1.5 text-xs font-black text-[#163a63]">
                <Layers className="w-4 h-4 text-emerald-600" />
                収録ジオラマシーン ({SD_DIORAMA_SCENES.length}シーン)
              </div>
              <p className="text-[10.5px] text-slate-500 mt-0.5">
                劇中の名場面をキャラ配置＋ポーズ停止で 360° 立体鑑賞できる別枠ビューアです。
              </p>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
              {SD_DIORAMA_SCENES.map((sc) => {
                const active = sc.id === activeDiorama.id;
                const uniqueActors = Array.from(
                  new Map(
                    sc.cuts
                      .flatMap((c) => c.actors)
                      .map((a) => [a.name, a])
                  ).values()
                );
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setSelectedSceneId(sc.id)}
                    className={`w-full text-left p-3 rounded-xl border transition cursor-pointer space-y-1.5 ${
                      active
                        ? "bg-emerald-50/80 border-emerald-500 ring-1 ring-emerald-400/50 shadow-2xs"
                        : "bg-white border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[9.5px] font-black">
                        {sc.chapterTag}
                      </span>
                      <span className="text-[10px] font-bold text-emerald-700">
                        {sc.cuts.length}カット
                      </span>
                    </div>
                    <div className="text-xs sm:text-sm font-black text-slate-800">
                      {sc.title}
                    </div>
                    <p className="text-[10.5px] text-slate-500 line-clamp-2 leading-relaxed">
                      {sc.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      {uniqueActors.map((a) => (
                        <span
                          key={a.name}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[9.5px] font-bold"
                        >
                          {a.studentId ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={toR2AssetUrl(
                                `https://schaledb.com/images/student/icon/${a.studentId}.webp`
                              )}
                              alt={a.name}
                              className="w-3.5 h-3.5 rounded-full object-cover"
                            />
                          ) : null}
                          {a.name}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          <section className="lg:col-span-8 bg-white rounded-2xl border border-emerald-200/80 shadow-2xs overflow-hidden h-[580px] lg:h-[calc(100vh-160px)] flex flex-col">
            <SdDioramaViewer scene={activeDiorama} />
          </section>
        </main>
      )}

      {/* MODE 3: RAID / FINAL RESTRICTION RELEASE BOSS 3D */}
      {viewerMode === "boss" && (
        <main className="max-w-7xl w-full mx-auto flex-1 px-3 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <aside className="lg:col-span-4 bg-white rounded-2xl border border-rose-200/80 shadow-2xs flex flex-col max-h-[340px] lg:max-h-[calc(100vh-160px)] overflow-hidden">
            <div className="p-3 border-b border-rose-100 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#163a63]">
                  <Skull className="w-4 h-4 text-rose-500" />
                  ボス 3D モデル ({filteredBossModels.length}体)
                </span>
                <Link
                  href="/lab?tab=bosses"
                  className="text-[10.5px] font-bold text-rose-600 hover:underline flex items-center gap-0.5"
                >
                  ステータス図鑑
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bossQuery}
                  onChange={(e) => setBossQuery(e.target.value)}
                  placeholder="ボス名・装甲で検索..."
                  className="w-full pl-8 pr-7 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-rose-400 outline-none text-xs"
                />
                {bossQuery && (
                  <button
                    type="button"
                    onClick={() => setBossQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {bossLoading ? (
                <div className="p-6 text-center text-xs font-bold text-slate-400">
                  ボス3D一覧を読み込み中...
                </div>
              ) : (
                filteredBossModels.map((b) => {
                  const active = b.key === activeBossModel?.key;
                  return (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => setSelectedBossKey(b.key)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl border text-left transition cursor-pointer ${
                        active
                          ? "bg-rose-50 border-rose-500 ring-1 ring-rose-300"
                          : "bg-white border-slate-100 hover:border-rose-200 hover:bg-rose-50/30"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={toR2AssetUrl(b.portraitUrl)}
                        alt={b.label}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-xl object-cover bg-slate-900/10 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-black text-slate-800 truncate">
                          {b.label}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {b.kind === "multi_floor" ? "制約解除決戦" : "総力戦・大決戦"} ・{" "}
                          {b.animCount > 0 ? `${b.animCount}モーション` : "静止3D"}
                        </div>
                      </div>
                      <span className="text-[9.5px] font-mono text-slate-400 shrink-0">
                        {b.sizeKB >= 1024 ? `${(b.sizeKB / 1024).toFixed(1)}MB` : `${b.sizeKB}KB`}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          <section className="lg:col-span-8 h-[560px] lg:h-[calc(100vh-160px)]">
            {activeBossModel ? (
              <Asset3dViewer
                modelFile={activeBossModel.file}
                title={activeBossModel.label}
                subtitle={`${activeBossModel.kind === "multi_floor" ? "制約解除決戦" : "総力戦・大決戦"}ボス 3Dモデル`}
                sizeKB={activeBossModel.sizeKB}
                kind="boss"
                defaultTheme="dark"
              />
            ) : (
              <div className="h-full bg-white rounded-2xl border border-rose-200 flex items-center justify-center text-xs font-bold text-slate-400">
                ボス3Dモデルを読み込み中...
              </div>
            )}
          </section>
        </main>
      )}

      {/* MODE 4: CAFE FURNITURE 3D */}
      {viewerMode === "furniture" && (
        <main className="max-w-7xl w-full mx-auto flex-1 px-3 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <aside className="lg:col-span-4 bg-white rounded-2xl border border-amber-200/80 shadow-2xs flex flex-col max-h-[340px] lg:max-h-[calc(100vh-160px)] overflow-hidden">
            <div className="p-3 border-b border-amber-100 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#163a63]">
                  <Armchair className="w-4 h-4 text-amber-500" />
                  家具 3D コレクション ({filteredFurn.length}種)
                </span>
                <Link
                  href="/lab?tab=items"
                  className="text-[10.5px] font-bold text-amber-700 hover:underline flex items-center gap-0.5"
                >
                  図鑑で見る
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={furnQuery}
                  onChange={(e) => setFurnQuery(e.target.value)}
                  placeholder="家具名・セット・対応生徒で検索..."
                  className="w-full pl-8 pr-7 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-400 outline-none text-xs"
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
            </div>

            <div
              ref={furnScrollRef}
              onScroll={(e) => {
                if (furnLimit >= filteredFurn.length) return;
                const el = e.currentTarget;
                if (el.scrollTop + el.clientHeight >= el.scrollHeight - 260) {
                  setFurnLimit((n) => Math.min(n + 60, filteredFurn.length));
                }
              }}
              className="flex-1 overflow-y-auto p-2 space-y-1"
            >
              {furnLoading ? (
                <div className="p-6 text-center text-xs font-bold text-slate-400">
                  家具3D一覧を読み込み中...
                </div>
              ) : (
                <>
                  {filteredFurn.slice(0, furnLimit).map((f) => {
                    const active = f.id === activeFurn?.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setSelectedFurnId(f.id)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl border text-left transition cursor-pointer ${
                          active
                            ? "bg-amber-50 border-amber-500 ring-1 ring-amber-300"
                            : "bg-white border-slate-100 hover:border-amber-200 hover:bg-amber-50/30"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={toR2AssetUrl(`https://schaledb.com/images/furniture/icon/${f.icon}.webp`)}
                          alt={f.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-contain bg-amber-50/60 p-0.5 border border-amber-100 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-black text-slate-800 truncate">
                            {f.name}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {f.setGroupName || f.subCategoryJa}
                            {f.interactions.length > 0
                              ? ` ・ ★${f.interactions.map((s) => s.name).join("/")}`
                              : ""}
                          </div>
                        </div>
                        {f.model3d && (
                          <span className="text-[9.5px] font-mono text-slate-400 shrink-0">
                            {f.model3d.sizeKB}KB
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {filteredFurn.length > furnLimit && (
                    <div
                      ref={furnSentinelRef}
                      className="py-2 text-center text-[10.5px] font-bold text-slate-400"
                    >
                      スクロールでさらに読み込み中...（残り {filteredFurn.length - furnLimit} 件）
                    </div>
                  )}
                </>
              )}
            </div>
          </aside>

          <section className="lg:col-span-8 h-[560px] lg:h-[calc(100vh-160px)]">
            {activeFurn?.model3d ? (
              <Asset3dViewer
                modelFile={activeFurn.model3d.file}
                title={activeFurn.name}
                subtitle={`${activeFurn.setGroupName || activeFurn.subCategoryJa} ・ 快適度 +${activeFurn.comfort}`}
                sizeKB={activeFurn.model3d.sizeKB}
                kind="furniture"
                defaultTheme="cafe"
              />
            ) : (
              <div className="h-full bg-white rounded-2xl border border-amber-200 flex items-center justify-center text-xs font-bold text-slate-400">
                家具3Dモデルを読み込み中...
              </div>
            )}
          </section>
        </main>
      )}
    </div>
  );
}

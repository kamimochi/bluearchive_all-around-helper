"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { SchaleHeader } from "@/components/SchaleHeader";
import { LabSubNav } from "@/components/lab/LabSubNav";
import {
  Armchair,
  BarChart3,
  BatteryCharging,
  Box,
  ChevronRight,
  FlaskConical,
  Heart,
  Layers,
  Skull,
  Sparkles,
  Swords,
} from "lucide-react";

const TierListMakerView = dynamic(
  () =>
    import("@/components/lab/TierListMakerView").then(
      (m) => m.TierListMakerView
    ),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white rounded-2xl border border-sky-200/80 p-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
        <div className="w-7 h-7 border-3 border-[#00aeef] border-t-transparent rounded-full animate-spin" />
        <span>ティア表メーカーを読み込み中...</span>
      </div>
    ),
  }
);

const BossEncyclopediaView = dynamic(
  () =>
    import("@/components/lab/BossEncyclopediaView").then(
      (m) => m.BossEncyclopediaView
    ),
  { ssr: false }
);

const ItemsFurnitureView = dynamic(
  () =>
    import("@/components/lab/ItemsFurnitureView").then(
      (m) => m.ItemsFurnitureView
    ),
  { ssr: false }
);

type LabTab = "hub" | "bosses" | "items" | "tier";

export default function LabPage() {
  const [activeTab, setActiveTab] = useState<LabTab>("hub");
  const [initialBossId, setInitialBossId] = useState<string | undefined>(undefined);
  const [initialItemsSubTab, setInitialItemsSubTab] = useState<"furniture" | "items">("furniture");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const tab = sp.get("tab");
    if (tab === "bosses") setActiveTab("bosses");
    else if (tab === "tier") setActiveTab("tier");
    else if (tab === "items" || tab === "furniture") {
      setActiveTab("items");
      if (tab === "items" && sp.get("sub") === "items") {
        setInitialItemsSubTab("items");
      }
    }
    const bossParam = sp.get("bossId");
    if (bossParam) setInitialBossId(bossParam);
  }, []);

  const handleSelectTab = (tab: LabTab) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (tab === "hub") url.searchParams.delete("tab");
      else url.searchParams.set("tab", tab);
      window.history.replaceState({}, "", url.toString());
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f3f7fa] text-slate-800">
      <SchaleHeader activePage="lab" subTitle="SCHALE EXPERIMENTAL LAB" />
      <LabSubNav active={activeTab} onSelectLabTab={handleSelectTab} />

      <main
        className={`${
          activeTab === "tier" ? "max-w-[1440px]" : "max-w-7xl"
        } w-full mx-auto flex-1 px-3 sm:px-6 py-5 space-y-5`}
      >
        {activeTab === "hub" && (
          <>
            {/* Lab Hero Banner */}
            <section className="rounded-2xl bg-gradient-to-r from-indigo-50 via-white to-sky-50 border border-indigo-200/80 px-5 py-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black">
                  <FlaskConical className="w-3 h-3" />
                  SCHALE LAB / 開発中・実験機能
                </div>
                <h1 className="text-lg sm:text-xl font-black text-[#163a63]">
                  シャーレ開発ラボ・ツールハブ
                </h1>
                <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                  データ分析・確率予測、ダメージ・AP貯蓄・好感度（絆ランク）計算機、総力戦・大決戦・制約解除決戦のボス図鑑＆3Dモデル鑑賞、カフェ家具3D＆アイテム図鑑など、開発中・検証中の拡張機能をまとめて収録しています。
                </p>
              </div>
              <Link
                href="/sd-viewer"
                className="px-4 py-2.5 rounded-xl bg-[#00aeef] hover:bg-[#0284c7] text-white text-xs font-black flex items-center gap-2 shrink-0 shadow-2xs transition"
              >
                <Box className="w-4 h-4" />
                <span>3Dビューアを開く（生徒・ボス・家具）</span>
              </Link>
            </section>

            {/* Lab Modules Grid */}
            <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* 1. Boss Encyclopedia & 3D */}
              <button
                type="button"
                onClick={() => handleSelectTab("bosses")}
                className="group text-left bg-white rounded-2xl border border-rose-200/80 hover:border-rose-400 p-5 shadow-2xs hover:shadow-md transition flex flex-col justify-between gap-4 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center group-hover:bg-rose-600 group-hover:text-white transition-colors">
                    <Skull className="w-5 h-5" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <ChevronRight className="w-4 h-4 text-rose-300 group-hover:text-rose-600" />
                  </div>
                </div>
                <div className="space-y-1">
                  <h2 className="font-black text-slate-800 text-base">
                    ボス図鑑（全難易度）＆ ボス3D
                  </h2>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    総力戦・大決戦（Normal〜Lunatic）＆制約解除決戦（1〜124段階）の全ステータス・スキル・開催履歴と実機3Dモデル鑑賞。ワンクリックでダメ計へ連携。
                  </p>
                </div>
              </button>

              {/* 2. Furniture 3D & Items Encyclopedia */}
              <button
                type="button"
                onClick={() => handleSelectTab("items")}
                className="group text-left bg-white rounded-2xl border border-amber-200/80 hover:border-amber-400 p-5 shadow-2xs hover:shadow-md transition flex flex-col justify-between gap-4 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center group-hover:bg-amber-500 group-hover:text-white transition-colors">
                    <Armchair className="w-5 h-5" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <ChevronRight className="w-4 h-4 text-amber-300 group-hover:text-amber-600" />
                  </div>
                </div>
                <div className="space-y-1">
                  <h2 className="font-black text-slate-800 text-base">
                    家具3D閲覧 ＆ アイテム図鑑
                  </h2>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    全1,140種のカフェ家具（モーション対応生徒・快適度・セット・360° 3Dモデル鑑賞）と全1,120種の育成素材・贈り物・神名文字図鑑。
                  </p>
                </div>
              </button>

              {/* 3. Analytics & Probability Forecast */}
              <Link
                href="/analytics"
                className="group bg-white rounded-2xl border border-indigo-200/80 hover:border-indigo-400 p-5 shadow-2xs hover:shadow-md transition flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <ChevronRight className="w-4 h-4 text-indigo-300 group-hover:text-indigo-600" />
                  </div>
                </div>
                <div className="space-y-1">
                  <h2 className="font-black text-slate-800 text-base">
                    データ分析 ＆ 次回確率予測
                  </h2>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    年別・学園別実装ペース分析に加え、過去データとサイクル圧から次回実装学園・総力戦/大決戦ボス・攻撃タイプ・復刻イベントを XX% 確率予測。
                  </p>
                </div>
              </Link>

              {/* 4. Damage Calculator */}
              <Link
                href="/tools?tab=damage"
                className="group bg-white rounded-2xl border border-sky-200/80 hover:border-[#00aeef] p-5 shadow-2xs hover:shadow-md transition flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-sky-50 text-[#0284c7] flex items-center justify-center group-hover:bg-[#00aeef] group-hover:text-white transition-colors">
                    <Swords className="w-5 h-5" />
                  </div>
                  <ChevronRight className="w-4 h-4 text-sky-300 group-hover:text-[#00aeef]" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-black text-slate-800 text-base">
                    ダメージ計算機
                  </h2>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    全281生徒自動読込・分解/複合装甲対応の5×5相性・固有武器・バフ/デバフ・ボス防御式・会心＆安定値分布から期待ダメージと撃破必要回数を試算。
                  </p>
                </div>
              </Link>

              {/* 5. AP Stockpile Calculator */}
              <Link
                href="/tools?tab=ap"
                className="group bg-white rounded-2xl border border-emerald-200/80 hover:border-emerald-400 p-5 shadow-2xs hover:shadow-md transition flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                    <BatteryCharging className="w-5 h-5" />
                  </div>
                  <ChevronRight className="w-4 h-4 text-emerald-300 group-hover:text-emerald-600" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-black text-slate-800 text-base">
                    AP貯蓄計算機
                  </h2>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    カフェ1号店Rank1〜10・メールボックス24時間期限・青輝石割り・戦術対抗戦コイン更新からイベント開始時の最大持ち越しAPと最適回収手順を算出。
                  </p>
                </div>
              </Link>

              {/* 6. Bond / Affection Calculator */}
              <Link
                href="/tools?tab=bond"
                className="group bg-white rounded-2xl border border-rose-200/80 hover:border-rose-400 p-5 shadow-2xs hover:shadow-md transition flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center group-hover:bg-rose-500 group-hover:text-white transition-colors">
                    <Heart className="w-5 h-5" />
                  </div>
                  <ChevronRight className="w-4 h-4 text-rose-300 group-hover:text-rose-500" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-black text-slate-800 text-base">
                    好感度（絆ランク）計算機
                  </h2>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    生徒ごとの贈り物好感度（+240/+180/+80/+60/+40/+20）確認、選択・ランダムBOX計算、贈り物スクショ画像からの所持数一括OCRに対応。
                  </p>
                </div>
              </Link>

              {/* 7. 3D Viewer Hub */}
              <Link
                href="/sd-viewer"
                className="group bg-white rounded-2xl border border-cyan-200/80 hover:border-cyan-400 p-5 shadow-2xs hover:shadow-md transition flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center group-hover:bg-cyan-600 group-hover:text-white transition-colors">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <ChevronRight className="w-4 h-4 text-cyan-300 group-hover:text-cyan-600" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-black text-slate-800 text-base">
                    統合 3D ビューア（生徒・ジオラマ・ボス・家具）
                  </h2>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    全281名のSD 3Dモーション・激戦名場面ジオラマ・総力戦/制約解除ボス3D・カフェ家具3Dを1つの専用3Dビューアで360°鑑賞できます。
                  </p>
                </div>
              </Link>
              {/* 8. Tier List Maker */}
              <button
                type="button"
                onClick={() => handleSelectTab("tier")}
                className="group text-left bg-white rounded-2xl border border-teal-200/80 hover:border-teal-400 p-5 shadow-2xs hover:shadow-md transition flex flex-col justify-between gap-4 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center group-hover:bg-teal-600 group-hover:text-white transition-colors">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[10px] font-black">
                      NEW
                    </span>
                    <ChevronRight className="w-4 h-4 text-teal-300 group-hover:text-teal-600" />
                  </div>
                </div>
                <div className="space-y-1">
                  <h2 className="font-black text-slate-800 text-base">
                    ブルアカ ティア表メーカー
                  </h2>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    S〜Eカスタムティア（増設・並び替え・配色自由）、衣装違い・未実装NPC絞り込み、公式学園順・2ペイン＆スマホ用スピード仕分け、PNG画像保存に対応。
                  </p>
                </div>
              </button>
            </section>
          </>
        )}

        {activeTab === "bosses" && (
          <BossEncyclopediaView initialBossId={initialBossId} />
        )}

        {activeTab === "items" && (
          <ItemsFurnitureView initialSubTab={initialItemsSubTab} />
        )}

        {activeTab === "tier" && <TierListMakerView />}
      </main>
    </div>
  );
}

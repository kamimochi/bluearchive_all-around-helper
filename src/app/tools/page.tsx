"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { SchaleHeader } from "@/components/SchaleHeader";
import { LabSubNav } from "@/components/lab/LabSubNav";
import { BatteryCharging, Calculator, Heart, Swords } from "lucide-react";

const DamageCalculator = dynamic(
  () =>
    import("@/components/tools/DamageCalculator").then((m) => m.DamageCalculator),
  { ssr: false }
);
const ApStockpileCalculator = dynamic(
  () =>
    import("@/components/tools/ApStockpileCalculator").then(
      (m) => m.ApStockpileCalculator
    ),
  { ssr: false }
);
const BondCalculator = dynamic(
  () =>
    import("@/components/tools/BondCalculator").then((m) => m.BondCalculator),
  { ssr: false }
);

type ToolTab = "damage" | "ap" | "bond";

export default function ToolsPage() {
  const [activeTab, setActiveTab] = useState<ToolTab>("damage");
  const [initialStudentId, setInitialStudentId] = useState<number | undefined>(
    undefined
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const tabParam = sp.get("tab");
    if (tabParam === "ap") setActiveTab("ap");
    else if (tabParam === "bond") setActiveTab("bond");
    else if (tabParam === "damage") setActiveTab("damage");
    const sid = Number(sp.get("studentId"));
    if (sid > 0) setInitialStudentId(sid);
  }, []);

  const handleSelectTab = (tab: ToolTab) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", tab);
      window.history.replaceState({}, "", url.toString());
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <SchaleHeader
        activePage="tools"
        subTitle="BATTLE, AP & BOND CALCULATOR"
      />
      <LabSubNav active={activeTab} />

      {/* Mode Switcher Bar */}
      <div className="bg-white/95 border-b border-sky-200/75 px-3 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSelectTab("damage")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
                activeTab === "damage"
                  ? "bg-[#00aeef] text-white shadow-2xs"
                  : "text-slate-600 hover:bg-sky-50 hover:text-sky-800"
              }`}
            >
              <Swords className="w-3.5 h-3.5" />
              <span>ダメージ計算機</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab("ap")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
                activeTab === "ap"
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : "text-slate-600 hover:bg-emerald-50 hover:text-emerald-800"
              }`}
            >
              <BatteryCharging className="w-3.5 h-3.5" />
              <span>AP貯蓄計算機</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab("bond")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
                activeTab === "bond"
                  ? "bg-rose-500 text-white shadow-2xs"
                  : "text-slate-600 hover:bg-rose-50 hover:text-rose-700"
              }`}
            >
              <Heart className="w-3.5 h-3.5" />
              <span>好感度計算機</span>
            </button>
          </div>

          <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
            <Calculator className="w-3.5 h-3.5 text-[#00aeef]" />
            {activeTab === "damage"
              ? "生徒基礎ステータス・固有武器・バフ・デバフ・ボス防御から期待ダメージを試算"
              : activeTab === "ap"
              ? "メールボックス24時間期限とカフェ1号店生成から持ち越し最大APを試算"
              : "生徒別の贈り物好感度確認・選択/ランダムBOX計算・スクショ一括OCRに対応"}
          </span>
        </div>
      </div>

      <main className="max-w-7xl w-full mx-auto flex-1 px-3 sm:px-6 py-4 sm:py-5">
        {activeTab === "damage" ? (
          <DamageCalculator initialStudentId={initialStudentId} />
        ) : activeTab === "ap" ? (
          <ApStockpileCalculator />
        ) : (
          <BondCalculator initialStudentId={initialStudentId} />
        )}
      </main>
    </div>
  );
}

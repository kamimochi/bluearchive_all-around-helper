"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { SchaleHeader } from "@/components/SchaleHeader";
import { LabSubNav } from "@/components/lab/LabSubNav";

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
      <LabSubNav
        active={activeTab}
        onSelectToolTab={handleSelectTab}
        wide={activeTab === "damage"}
      />

      <main
        className={
          activeTab === "damage"
            ? "max-w-[1840px] w-full mx-auto flex-1 px-3 sm:px-5 py-3 sm:py-4"
            : "max-w-7xl w-full mx-auto flex-1 px-3 sm:px-6 py-4 sm:py-5"
        }
      >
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

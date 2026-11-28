"use client";

import React from "react";
import Link from "next/link";
import {
  Armchair,
  BarChart3,
  BatteryCharging,
  FlaskConical,
  Heart,
  Layers,
  Skull,
  Swords,
} from "lucide-react";

export type LabSectionId =
  | "hub"
  | "bosses"
  | "items"
  | "tier"
  | "analytics"
  | "damage"
  | "ap"
  | "bond";

const LAB_LINKS: {
  id: LabSectionId;
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "hub", href: "/lab", label: "ラボ一覧", icon: FlaskConical },
  { id: "tier", href: "/lab?tab=tier", label: "ティア表メーカー", icon: Layers },
  { id: "bosses", href: "/lab?tab=bosses", label: "ボス図鑑・3D", icon: Skull },
  { id: "items", href: "/lab?tab=items", label: "家具3D・アイテム図鑑", icon: Armchair },
  { id: "analytics", href: "/analytics", label: "データ分析・確率予測", icon: BarChart3 },
  { id: "damage", href: "/tools?tab=damage", label: "ダメージ計算機", icon: Swords },
  { id: "ap", href: "/tools?tab=ap", label: "AP貯蓄計算機", icon: BatteryCharging },
  { id: "bond", href: "/tools?tab=bond", label: "好感度計算機", icon: Heart },
];

export function LabSubNav({
  active,
  onSelectLabTab,
  onSelectToolTab,
  wide = false,
}: {
  active: LabSectionId;
  onSelectLabTab?: (tab: "hub" | "bosses" | "items" | "tier") => void;
  onSelectToolTab?: (tab: "damage" | "ap" | "bond") => void;
  wide?: boolean;
}) {
  return (
    <div className="bg-gradient-to-r from-indigo-50/90 via-sky-50/70 to-white border-b border-indigo-200/70 px-3 sm:px-6">
      <div
        className={`${
          wide ? "max-w-[1840px]" : "max-w-7xl"
        } mx-auto py-2 flex items-center gap-2 overflow-x-auto no-scrollbar`}
      >
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black shrink-0">
          <FlaskConical className="w-3 h-3" />
          開発中ラボ
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {LAB_LINKS.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            const baseCls = `px-2.5 py-1 rounded-xl text-[11px] font-black flex items-center gap-1.5 shrink-0 whitespace-nowrap transition cursor-pointer ${
              isActive
                ? "bg-indigo-600 text-white shadow-2xs"
                : "bg-white/90 text-slate-600 border border-indigo-100 hover:border-indigo-300 hover:text-indigo-800"
            }`;

            if (
              onSelectLabTab &&
              (item.id === "hub" ||
                item.id === "bosses" ||
                item.id === "items" ||
                item.id === "tier")
            ) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    onSelectLabTab(item.id as "hub" | "bosses" | "items" | "tier")
                  }
                  className={baseCls}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            }

            if (
              onSelectToolTab &&
              (item.id === "damage" || item.id === "ap" || item.id === "bond")
            ) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    onSelectToolTab(item.id as "damage" | "ap" | "bond")
                  }
                  className={baseCls}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            }

            return (
              <Link key={item.id} href={item.href} className={baseCls}>
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}

import React from "react";
import type { StudentSimulatorAltInfo } from "@/components/students/StudentStatSimulator";
import { toR2AssetUrl } from "@/lib/r2Assets";
import type { ArmorType, AttackType, TerrainKey } from "@/lib/damageCalc";
import type {
  BuildPresetId,
  SkillBuffEffect,
  StudentBuildState,
  StudentStatInput,
} from "@/lib/studentStatCalc";

export interface CatalogSkillEntry {
  name: string;
  icon?: string;
  cost?: number[] | null;
  parameters?: string[][];
  buffs?: SkillBuffEffect[];
  desc?: string;
}

export interface CatalogStudent extends StudentStatInput {
  name: string;
  fullName?: string;
  fullRuby?: string;
  searchTags?: string;
  school?: string;
  club?: string;
  squadType: "STRIKER" | "SPECIAL" | string;
  tacticRole?: string;
  bulletType: AttackType;
  armorType: ArmorType;
  weaponType?: string;
  cover?: boolean;
  equipment: string[];
  streetAdaptation: number;
  outdoorAdaptation: number;
  indoorAdaptation: number;
  streetGrade?: string;
  outdoorGrade?: string;
  indoorGrade?: string;
  weapon:
    | (NonNullable<StudentStatInput["weapon"]> & {
        name: string;
        desc?: string;
        adaptationType?: string;
      })
    | null;
  gear:
    | (NonNullable<StudentStatInput["gear"]> & {
        name: string;
        statTypes?: string[];
        statValues?: number[];
      })
    | null;
  skills: {
    ex: CatalogSkillEntry | null;
    normal: CatalogSkillEntry | null;
    gearNormal?: CatalogSkillEntry | null;
    passive: CatalogSkillEntry | null;
    weaponPassive: CatalogSkillEntry | null;
    sub: CatalogSkillEntry | null;
  };
}

export interface SpSlotState {
  studentId: number | null;
  preset: BuildPresetId | "custom";
  build: StudentBuildState | null;
}

export const POPULAR_ATTACKER_IDS = [
  10059, // ミカ
  10086, // ヒナ（ドレス）
  10074, // ハナコ（水着）
  10100, // シロコ＊テラー
  10099, // ホシノ（臨戦・アタッカー）
  10000, // アル
  10088, // カヨコ（ドレス）
  10122, // ミカ（水着）
  10133, // リオ（臨戦）
  10045, // ホシノ（水着）
  10007, // マキ
  10019, // アズサ
];

export const POPULAR_SPECIAL_IDS = [
  20039, // キサキ
  20008, // アコ
  20020, // ヒマリ
  20041, // リオ
  20022, // フウカ（正月）
  20027, // シロコ（水着）
  20024, // ナギサ
  26001, // コタマ
  20054, // ヒマリ（臨戦）
  20047, // キキョウ（水着）
  20010, // ノドカ（温泉）
];

export function buildSimulatorAlts(
  student: CatalogStudent,
  studentsById: Map<number, CatalogStudent>
): StudentSimulatorAltInfo[] {
  const ids = Array.from(
    new Set([student.id, ...(student.favorAlts || [])])
  );
  return ids
    .map((id) => {
      const st = studentsById.get(id);
      if (!st) return null;
      const m = st.name.match(/[（(]([^）)]+)[）)]/);
      return {
        id: st.id,
        name: st.name,
        costumeLabel: m ? m[1] : "通常",
      };
    })
    .filter((x): x is StudentSimulatorAltInfo => Boolean(x));
}

export interface SpSupportConfig {
  mode: "auto" | "manual";
  slots: [SpSlotState, SpSlotState];
  manualAtk: number;
}

export interface BossTargetState {
  mode: "boss" | "custom";
  bossId: string;
  difficultyIndex: number;
  floorNumber: number;
  enemyIndex: number;
  armorOverride: ArmorType | null;
  terrain: TerrainKey;
  customName: string;
  customLevel: number;
  customDef: number;
  customCritRes: number;
  customCritDmgResPct: number;
  customDodge: number;
  customHp: number;
  customArmor: ArmorType;
}

export interface PinnedComparison {
  label: string;
  expectedAvg: number;
  critAvg: number;
  critMin: number;
  critMax: number;
  bossHpPctExpected: number | null;
}

export const ATTACK_BADGE_CLASS: Record<AttackType, string> = {
  爆発: "bg-red-600 text-white",
  貫通: "bg-amber-600 text-white",
  神秘: "bg-sky-600 text-white",
  振動: "bg-purple-600 text-white",
  分解: "bg-teal-600 text-white",
};

export const SKILL_ICON_BG_HEX: Record<AttackType, string> = {
  爆発: "#b91c1c",
  貫通: "#c27803",
  神秘: "#1e5e94",
  振動: "#8638a8",
  分解: "#0f766e",
};

export const ARMOR_BADGE_CLASS: Record<ArmorType, string> = {
  軽装備: "bg-red-100 text-red-700 border-red-200",
  重装甲: "bg-amber-100 text-amber-800 border-amber-200",
  特殊装甲: "bg-sky-100 text-sky-700 border-sky-200",
  弾力装甲: "bg-purple-100 text-purple-700 border-purple-200",
  複合装甲: "bg-teal-100 text-teal-700 border-teal-200",
};

export const ARMOR_SOLID_CLASS: Record<ArmorType, string> = {
  軽装備: "bg-red-600 text-white",
  重装甲: "bg-amber-600 text-white",
  特殊装甲: "bg-sky-600 text-white",
  弾力装甲: "bg-purple-600 text-white",
  複合装甲: "bg-teal-600 text-white",
};

export function getStudentIconUrl(id: number): string {
  return toR2AssetUrl(`https://schaledb.com/images/student/icon/${id}.webp`);
}

export function getStatIconUrl(statCode: string): string {
  return toR2AssetUrl(
    `https://raw.githubusercontent.com/lonqie/SchaleDB/main/images/staticon/Stat_${statCode}.png`
  );
}

export function getEquipIconUrl(code: string, tier: number): string {
  const safeTier = Math.max(1, Math.min(10, tier));
  return toR2AssetUrl(
    `https://schaledb.com/images/equipment/icon/equipment_icon_${code.toLowerCase()}_tier${safeTier}.webp`
  );
}

export function getEquipFallbackUrl(code: string): string {
  return toR2AssetUrl(`https://schaledb.com/images/ui/Icon_Inven_${code}.png`);
}

export function getGearIconUrl(id: number): string {
  return toR2AssetUrl(`https://schaledb.com/images/gear/icon/${id}.webp`);
}

export function getSkillIconUrl(icon: string): string {
  return toR2AssetUrl(`https://schaledb.com/images/skill/${icon}.webp`);
}

export function getWbIconUrl(key: "hp" | "atk" | "heal"): string {
  const map = {
    hp: "item_icon_workbook_potentialmaxhp",
    atk: "item_icon_workbook_potentialattack",
    heal: "item_icon_workbook_potentialhealpower",
  };
  return toR2AssetUrl(`https://schaledb.com/images/item/icon/${map[key]}.webp`);
}

export function getTerrainIconUrl(terrain: TerrainKey): string {
  return toR2AssetUrl(`https://schaledb.com/images/ui/Terrain_${terrain}.png`);
}

export function getAdaptIconUrl(index: number): string {
  const safe = Math.max(0, Math.min(5, Math.round(index)));
  return toR2AssetUrl(`https://schaledb.com/images/ui/Adaptresult${safe}.png`);
}

export interface CompactNumInputProps {
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
  ariaLabel?: string;
}

export function CompactNumInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  className = "",
  ariaLabel,
}: CompactNumInputProps) {
  return React.createElement("input", {
    type: "number",
    "aria-label": ariaLabel,
    value: Number.isFinite(value) ? value : 0,
    min,
    max,
    step,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const parsed = parseFloat(e.target.value);
      let next = Number.isFinite(parsed) ? parsed : 0;
      if (typeof min === "number") next = Math.max(min, next);
      if (typeof max === "number") next = Math.min(max, next);
      onChange(next);
    },
    className: `bg-white/90 border border-slate-200/90 rounded-full px-2.5 py-0.5 text-xs font-extrabold text-slate-900 tabular-nums text-right focus:outline-none focus:ring-2 focus:ring-sky-400 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${className}`,
  });
}

export interface RawGalleryCharItem {
  id: string;
  uid: string;
  name: string;
  baseName: string;
  variant: string;
  category: "unimpl_outfit" | "unimpl_student" | string;
  affiliation: string;
  spritePrefix: string;
  spriteSep: string;
  expressions: string[];
  a?: number[];
}

export interface UnimplStudentGroup {
  baseName: string;
  affiliation: string;
  variants: RawGalleryCharItem[];
  primarySprite: RawGalleryCharItem;
  totalAppearances: number;
  isSpecialEntity: boolean;
}

export const BULLETS = ["爆発", "貫通", "神秘", "振動"] as const;
export const ARMORS = [
  "軽装備",
  "重装甲",
  "特殊装甲",
  "弾力装甲",
  "複合装甲",
] as const;

export const BULLET_BADGE: Record<string, string> = {
  爆発: "bg-rose-50 text-rose-700 border-rose-200",
  貫通: "bg-amber-50 text-amber-800 border-amber-200",
  神秘: "bg-sky-50 text-sky-700 border-sky-200",
  振動: "bg-purple-50 text-purple-700 border-purple-200",
};

export const ARMOR_BADGE: Record<string, string> = {
  軽装備: "bg-rose-50/70 text-rose-700 border-rose-200",
  重装甲: "bg-amber-50/70 text-amber-800 border-amber-200",
  特殊装甲: "bg-sky-50/70 text-sky-700 border-sky-200",
  弾力装甲: "bg-purple-50/70 text-purple-700 border-purple-200",
  複合装甲: "bg-slate-100 text-slate-700 border-slate-300",
};

export function availabilityChipClass(avail: string): string {
  switch (avail) {
    case "フェス限定":
      return "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200";
    case "限定":
      return "bg-rose-50 text-rose-700 border-rose-200";
    case "イベント配布":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "アーカイブ募集":
      return "bg-amber-50 text-amber-800 border-amber-200";
    default:
      return "bg-sky-50 text-sky-700 border-sky-200";
  }
}

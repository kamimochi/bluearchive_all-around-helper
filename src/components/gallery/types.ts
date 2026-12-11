export type GalleryTab =
  | "characters"
  | "mobs"
  | "stills"
  | "backgrounds"
  | "yonkoma";

export type YonkomaRegionFilter = "jp" | "global" | "all";
export type YonkomaSortOrder = "newest" | "oldest";

export interface GalleryYonkomaItem {
  id: string;
  r2Key: string;
  url: string;
  thumbUrl: string;
  region: "jp" | "global";
  seriesTitle: string;
  label: string;
  episodeNumber: number | null;
  subOrder: number;
  caption?: string;
  xUrl?: string;
  characters: string[];
  fileName: string;
}

export interface EpisodeAppearance {
  id: string;
  category: string;
  volume: string;
  chapter: string;
  episodeNumber: string;
  title: string;
}

export interface GallerySpriteItem {
  id: string;
  uid: string;
  name: string;
  baseName: string;
  variant: string;
  rawCharName: string;
  rawVariant: string;
  category: "unimpl_outfit" | "unimpl_student" | "mob_student" | "enemy_boss";
  affiliation: string;
  spritePrefix: string;
  spriteSep: string;
  expressions: string[];
  bgFile: string | null;
  appearances: EpisodeAppearance[];
}

export interface GalleryImageItem {
  id: string;
  fileName: string;
  url: string;
  kind?: "still" | "popup" | "pv";
  pvGroup?: string;
  pvOrder?: number;
  characters?: string[];
  groupLabel: string;
  appearances: EpisodeAppearance[];
}

export interface LocationOption {
  value: string;
  label: string;
  category: string;
  volume: string;
}

export interface PvGroupOption {
  group: string;
  count: number;
}

export const STORY_FILTER_CATEGORIES: { value: string; label: string }[] = [
  { value: "all", label: "すべてのカテゴリ" },
  { value: "main", label: "メインストーリー" },
  { value: "event", label: "イベントストーリー" },
  { value: "group", label: "グループストーリー" },
  { value: "mini", label: "ミニストーリー" },
];

export const STORY_CATEGORY_LABELS: Record<string, string> = {
  main: "メインストーリー",
  event: "イベントストーリー",
  bond: "絆ストーリー",
  mini: "ミニストーリー",
  group: "グループストーリー",
};

export const STORY_CATEGORY_BADGE: Record<string, string> = {
  main: "bg-sky-100 text-sky-800 border-sky-200",
  event: "bg-amber-100 text-amber-800 border-amber-200",
  bond: "bg-rose-100 text-rose-800 border-rose-200",
  mini: "bg-emerald-100 text-emerald-800 border-emerald-200",
  group: "bg-purple-100 text-purple-800 border-purple-200",
};

export const GALLERY_PAGE_BATCH_SIZE = 24;

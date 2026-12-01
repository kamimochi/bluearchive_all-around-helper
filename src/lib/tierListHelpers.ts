import { fetchCachedJson } from "@/lib/clientDataCache";
import { toR2AssetUrl, toR2MirrorApiUrl } from "@/lib/r2Assets";
import { getFastThumbUrl, getWikiFileUrl } from "@/lib/wikiImageUrl";

export type TierScopeMode =
  | "impl_all"
  | "impl_base"
  | "all_with_npc"
  | "base_with_npc"
  | "unimpl_outfit_only"
  | "npc_only";

export const TIER_SCOPE_OPTIONS: {
  key: TierScopeMode;
  label: string;
  shortLabel: string;
}[] = [
  {
    key: "impl_all",
    label: "全生徒（衣装違い含む・未実装なし）",
    shortLabel: "実装済み全生徒",
  },
  {
    key: "impl_base",
    label: "全生徒（衣装違いなし・未実装なし）",
    shortLabel: "基本衣装のみ",
  },
  {
    key: "all_with_npc",
    label: "全生徒（衣装違い・未実装含む）",
    shortLabel: "全生徒＋未実装",
  },
  {
    key: "base_with_npc",
    label: "全生徒（衣装違いなし・未実装NPC含む）",
    shortLabel: "基本衣装＋未実装NPC",
  },
  {
    key: "unimpl_outfit_only",
    label: "未実装衣装のみ",
    shortLabel: "未実装衣装のみ",
  },
  {
    key: "npc_only",
    label: "未実装NPCのみ",
    shortLabel: "未実装NPCのみ",
  },
];

export const ARCHIVED_UNRELEASED_NPC_NAMES = new Set([
  "ロネ",
  "ペイ",
  "ナオ",
]);

export const ARCHIVED_UNRELEASED_NPC_PREFIXES = new Set([
  "Rone",
  "Pei",
  "Nao",
  "FX_TEX_Nao_Original_Card",
]);

export function isArchivedUnreleasedNpc(entry: {
  name?: string | null;
  baseName?: string | null;
  spritePrefix?: string | null;
}): boolean {
  const n = (entry.name || "").trim();
  const bn = (entry.baseName || "").trim();
  const sp = (entry.spritePrefix || "").trim();
  return (
    ARCHIVED_UNRELEASED_NPC_NAMES.has(n) ||
    ARCHIVED_UNRELEASED_NPC_NAMES.has(bn) ||
    ARCHIVED_UNRELEASED_NPC_PREFIXES.has(sp)
  );
}

export const SCHOOL_ORDER: string[] = [
  "アビドス",
  "ゲヘナ",
  "トリニティ",
  "ミレニアム",
  "百鬼夜行",
  "山海経",
  "レッドウィンター",
  "ヴァルキューレ",
  "SRT",
  "アリウス",
  "ハイランダー",
  "ワイルドハント",
  "オデュッセイア",
  "連邦生徒会",
  "シッテムの箱",
  "クロノス",
  "七囚人",
  "デカグラマトン",
  "常盤台中学",
  "柵川中学",
  "その他",
];

const SCHOOL_INDEX_MAP = new Map<string, number>(
  SCHOOL_ORDER.map((s, idx) => [s, idx])
);

export function getSchoolSortIndex(school: string): number {
  return SCHOOL_INDEX_MAP.get(school) ?? SCHOOL_ORDER.length;
}

export interface TierItem {
  id: string; // "stu:10000", "uout:...", or "npc:Aoi"
  kind: "student" | "unimpl_outfit" | "npc";
  studentId?: number;
  name: string;
  baseName: string;
  isAlt: boolean;
  school: string;
  club?: string;
  searchText: string;
  imageUrl: string;
  fallbackImageUrl?: string;
  isFullBodyCrop?: boolean;
  defaultOrder: number;
}

export interface TierRow {
  id: string;
  label: string;
  color: string;
  itemIds: string[];
}

export interface TierListState {
  title: string;
  scope: TierScopeMode;
  tiers: TierRow[];
}

/** Warm -> Cool gradient color palette */
export const TIER_COLOR_PALETTE: string[] = [
  "#dc2626", // crimson
  "#ef4444", // red (S)
  "#f97316", // orange (A)
  "#f59e0b", // amber
  "#eab308", // yellow (B)
  "#84cc16", // lime
  "#22c55e", // green (C)
  "#14b8a6", // teal
  "#0ea5e9", // sky (D)
  "#3b82f6", // blue
  "#6366f1", // indigo (E)
  "#8b5cf6", // violet
  "#64748b", // slate
];

export const DEFAULT_TIERS: TierRow[] = [
  { id: "tier-s", label: "S", color: "#ef4444", itemIds: [] },
  { id: "tier-a", label: "A", color: "#f97316", itemIds: [] },
  { id: "tier-b", label: "B", color: "#eab308", itemIds: [] },
  { id: "tier-c", label: "C", color: "#22c55e", itemIds: [] },
  { id: "tier-d", label: "D", color: "#0ea5e9", itemIds: [] },
  { id: "tier-e", label: "E", color: "#6366f1", itemIds: [] },
];

export function createDefaultTierListState(): TierListState {
  return {
    title: "ブルアカ 生徒ティア表",
    scope: "impl_all",
    tiers: DEFAULT_TIERS.map((t) => ({ ...t, itemIds: [] })),
  };
}

export function pickNextCoolColor(usedColors: string[]): string {
  const usedSet = new Set(usedColors.map((c) => c.toLowerCase()));
  // Prefer cooler colors from the bottom half of the palette first
  for (let i = TIER_COLOR_PALETTE.length - 1; i >= 0; i--) {
    const col = TIER_COLOR_PALETTE[i];
    if (!usedSet.has(col.toLowerCase())) return col;
  }
  return TIER_COLOR_PALETTE[usedColors.length % TIER_COLOR_PALETTE.length];
}

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [100, 116, 139];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, "0");
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = l * 255;
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hk = (((h % 360) + 360) % 360) / 360;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [
    hue2rgb(hk + 1 / 3) * 255,
    hue2rgb(hk) * 255,
    hue2rgb(hk - 1 / 3) * 255,
  ];
}

export function buildWarmToCoolGradient(count: number): string[] {
  if (count <= 0) return [];
  if (count === 1) return ["#ef4444"];
  const baseStops = [
    "#ef4444",
    "#f97316",
    "#eab308",
    "#22c55e",
    "#0ea5e9",
    "#6366f1",
  ];
  if (count === 6) return [...baseStops];
  const stops = count >= 7 ? [...baseStops, "#8b5cf6"] : baseStops;
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const pos = (i / (count - 1)) * (stops.length - 1);
    const idx = Math.min(stops.length - 2, Math.floor(pos));
    const frac = pos - idx;
    const [r1, g1, b1] = hexToRgb(stops[idx]);
    const [r2, g2, b2] = hexToRgb(stops[idx + 1]);
    out.push(
      rgbToHex(r1 + (r2 - r1) * frac, g1 + (g2 - g1) * frac, b1 + (b2 - b1) * frac)
    );
  }
  return out;
}

export function interpolateHexGradient(
  startHex: string,
  endHex: string,
  count: number
): string[] {
  if (count <= 0) return [];
  if (count === 1) return [startHex];
  const [r1, g1, b1] = hexToRgb(startHex);
  const [r2, g2, b2] = hexToRgb(endHex);
  const [h1, s1, l1] = rgbToHsl(r1, g1, b1);
  const [h2, s2, l2] = rgbToHsl(r2, g2, b2);

  let dh = h2 - h1;
  if (dh > 180) dh -= 360;
  if (dh < -180) dh += 360;

  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const h = h1 + dh * t;
    const s = s1 + (s2 - s1) * t;
    const l = l1 + (l2 - l1) * t;
    const [r, g, b] = hslToRgb(h, s, l);
    out.push(rgbToHex(r, g, b));
  }
  return out;
}

export function isLightHexColor(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return false;
  const num = parseInt(m[1], 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62;
}

export function normalizeNpcSchool(affiliation?: string | null): string {
  const aff = (affiliation || "").trim();
  if (!aff) return "その他";
  if (SCHOOL_INDEX_MAP.has(aff)) return aff;
  if (aff === "アビドス生徒会" || aff === "アビドス（別世界）" || aff === "覆面の女子高生") {
    return "アビドス";
  }
  if (aff === "ゲヘナ再興委員会") return "ゲヘナ";
  if (
    aff === "百鬼夜行" ||
    aff === "百鬼夜行（大預言者）" ||
    aff === "百花繚乱紛争調停委員会" ||
    aff === "花鳥風月部" ||
    aff === "魑魅一座・路上流"
  ) {
    return "百鬼夜行";
  }
  if (
    aff === "山海経" ||
    aff === "玄龍門" ||
    aff === "京劇部" ||
    aff === "雛鳥組"
  ) {
    return "山海経";
  }
  if (aff === "FOX小隊") return "SRT";
  if (aff === "矯正局") return "ヴァルキューレ";
  if (aff === "疑似科学部") return "ミレニアム";
  if (aff === "ハイランダー鉄道学園" || aff === "ハイランダー監理室") {
    return "ハイランダー";
  }
  if (aff === "寮監隊") return "ワイルドハント";
  if (
    aff === "オデッセイ海洋高等学校" ||
    aff === "ダイビング部" ||
    aff === "クルーズ運営部" ||
    aff === "アイランド" ||
    aff === "トライデント"
  ) {
    return "オデュッセイア";
  }
  if (aff === "連邦生徒会") return "連邦生徒会";
  if (aff === "シッテムの箱") return "シッテムの箱";
  if (aff === "クロノス報道部") return "クロノス";
  if (aff === "七囚人") return "七囚人";
  if (aff === "デカグラマトン") return "デカグラマトン";
  return "その他";
}

interface RawStudentCatalogEntry {
  id: number;
  defaultOrder?: number;
  pathName?: string;
  devName?: string;
  name: string;
  baseName?: string;
  fullName?: string;
  fullRuby?: string;
  searchTags?: string[];
  school?: string;
  schoolLong?: string;
  club?: string;
}

interface RawGalleryCharacterEntry {
  id: string;
  uid: string;
  name: string;
  baseName?: string;
  variant?: string;
  category?: string;
  affiliation?: string;
  spritePrefix: string;
  spriteSep: string;
  expressions?: string[];
}

const EXCLUDED_NPC_AFFILIATIONS = new Set([
  "ゲマトリア",
  "シャーレ（別世界）",
  "未使用データ",
]);

export const SCHOOL_CLUB_ORDER: Record<string, string[]> = {
  アビドス: ["対策委員会", "アビドス生徒会"],
  ゲヘナ: [
    "パンデモニウム・ソサエティー",
    "風紀委員会",
    "便利屋68",
    "美食研究会",
    "給食部",
    "温泉開発部",
    "救急医学部",
    "キラキラ部",
    "ゲヘナ再興委員会",
  ],
  トリニティ: [
    "ティーパーティー",
    "正義実現委員会",
    "シスターフッド",
    "補習授業部",
    "救護騎士団",
    "放課後スイーツ部",
    "図書委員会",
    "トリニティ自警団",
  ],
  ミレニアム: [
    "セミナー",
    "Cleaning&Clearing",
    "ゲーム開発部",
    "ヴェリタス",
    "エンジニア部",
    "特異現象捜査部",
    "トレーニング部",
    "疑似科学部",
  ],
  百鬼夜行: [
    "陰陽部",
    "お祭り運営委員会",
    "百花繚乱紛争調停委員会",
    "修行部",
    "忍術研究部",
    "花鳥風月部",
    "魑魅一座・路上流",
    "百鬼夜行（大預言者）",
  ],
  山海経: [
    "玄龍門",
    "玄武商会",
    "梅花園",
    "錬丹術研究会",
    "京劇部",
    "雛鳥組",
  ],
  レッドウィンター: [
    "レッドウィンター事務局",
    "227号特別クラス",
    "183号特別クラス",
    "知識解放戦線",
    "出版部",
    "工務部",
  ],
  ヴァルキューレ: ["公安局", "生活安全局", "矯正局"],
  SRT: ["RABBIT小隊", "FOX小隊"],
  アリウス: ["アリウススクワッド", "ニコメディアトゥループ"],
  ハイランダー: [
    "CCC",
    "貨物輸送管理部",
    "ハイランダー監理室",
    "ハイランダー鉄道学園",
  ],
  ワイルドハント: [
    "芸術評議会",
    "寮監隊",
    "オカルト研究会（第4寮404号室）",
    "特殊交易部（第5寮402号室）",
  ],
  オデュッセイア: [
    "ダイビング部",
    "クルーズ運営部",
    "オデッセイ海洋高等学校",
    "アイランド",
    "トライデント",
  ],
};

function getClubSortRank(school: string, club?: string): number {
  const c = (club || "").trim();
  if (!c || c === "無し") return 10000;
  const list = SCHOOL_CLUB_ORDER[school];
  if (list) {
    const idx = list.indexOf(c);
    if (idx >= 0) return idx;
  }
  return 5000;
}

let cachedCatalogItemsPromise: Promise<TierItem[]> | null = null;

export function fetchTierCatalogItems(): Promise<TierItem[]> {
  if (cachedCatalogItemsPromise) return cachedCatalogItemsPromise;

  cachedCatalogItemsPromise = Promise.all([
    fetchCachedJson<RawStudentCatalogEntry[]>("/data/studentsCatalog.json"),
    fetchCachedJson<RawGalleryCharacterEntry[]>("/data/galleryCharacters.json"),
  ])
    .then(([studentsRaw, galleryRaw]) => {
      const items: TierItem[] = [];
      const students = Array.isArray(studentsRaw) ? studentsRaw : [];
      const baseNameToClub = new Map<string, string>();

      for (const s of students) {
        const baseName = s.baseName || s.name;
        if (s.club && s.club !== "無し" && !baseNameToClub.has(baseName)) {
          baseNameToClub.set(baseName, s.club);
        }
        const school =
          s.school && SCHOOL_INDEX_MAP.has(s.school) ? s.school : "その他";
        const origIconUrl = `https://schaledb.com/images/student/icon/${s.id}.webp`;
        const searchText = [
          s.name,
          s.baseName,
          s.fullName,
          s.fullRuby,
          s.school,
          s.schoolLong,
          s.club,
          s.devName,
          s.pathName,
          ...(s.searchTags || []),
        ]
          .filter(Boolean)
          .join(" ");

        items.push({
          id: `stu:${s.id}`,
          kind: "student",
          studentId: s.id,
          name: s.name,
          baseName,
          isAlt: s.name !== baseName,
          school,
          club: s.club,
          searchText,
          imageUrl: toR2AssetUrl(origIconUrl),
          fallbackImageUrl: toR2MirrorApiUrl(origIconUrl),
          isFullBodyCrop: false,
          defaultOrder: s.defaultOrder ?? s.id,
        });
      }

      const gallery = Array.isArray(galleryRaw) ? galleryRaw : [];
      const seenNpcBaseNames = new Set<string>();
      const seenOutfitPrefixes = new Set<string>();
      let npcOrder = 100000;

      for (const g of gallery) {
        if (isArchivedUnreleasedNpc(g)) continue;

        if (g.category === "unimpl_outfit") {
          const nm = g.name || "";
          const vr = g.variant || "";
          if (
            nm.includes("負傷") ||
            vr.includes("負傷") ||
            vr.includes("装飾なし")
          ) {
            continue;
          }
          if (!g.spritePrefix || seenOutfitPrefixes.has(g.spritePrefix)) continue;
          seenOutfitPrefixes.add(g.spritePrefix);

          const baseName = (g.baseName || nm).trim();
          const firstExpr = g.expressions?.[0] || "00";
          const fileName = `${g.spritePrefix}${g.spriteSep || "_"}${firstExpr}.png`;
          const fullWikiUrl = getWikiFileUrl(fileName);
          const fastThumb = getFastThumbUrl(fullWikiUrl, 160, 75);
          const school = normalizeNpcSchool(g.affiliation);
          const inheritedClub = baseNameToClub.get(baseName);

          items.push({
            id: `uout:${g.spritePrefix}`,
            kind: "unimpl_outfit",
            name: nm,
            baseName,
            isAlt: true,
            school,
            club: inheritedClub || undefined,
            searchText: [
              nm,
              baseName,
              vr,
              inheritedClub,
              g.affiliation,
              school,
              g.spritePrefix,
            ]
              .filter(Boolean)
              .join(" "),
            imageUrl: fastThumb,
            fallbackImageUrl: fullWikiUrl,
            isFullBodyCrop: true,
            defaultOrder: npcOrder++,
          });
          continue;
        }

        if (g.category !== "unimpl_student") continue;
        if ((g.variant || "").trim() !== "") continue;
        if (!g.spritePrefix || g.spritePrefix.startsWith("FX_TEX_")) continue;
        if (EXCLUDED_NPC_AFFILIATIONS.has((g.affiliation || "").trim())) {
          continue;
        }
        const baseName = (g.baseName || g.name || "").trim();
        if (!baseName || seenNpcBaseNames.has(baseName)) continue;
        seenNpcBaseNames.add(baseName);

        const firstExpr = g.expressions?.[0] || "00";
        const fileName = `${g.spritePrefix}${g.spriteSep || "_"}${firstExpr}.png`;
        const fullWikiUrl = getWikiFileUrl(fileName);
        const fastThumb = getFastThumbUrl(fullWikiUrl, 160, 75);
        const school = normalizeNpcSchool(g.affiliation);

        items.push({
          id: `npc:${g.spritePrefix}`,
          kind: "npc",
          name: g.name,
          baseName,
          isAlt: false,
          school,
          club: g.affiliation || undefined,
          searchText: [g.name, g.baseName, g.affiliation, school, g.spritePrefix]
            .filter(Boolean)
            .join(" "),
          imageUrl: fastThumb,
          fallbackImageUrl: fullWikiUrl,
          isFullBodyCrop: true,
          defaultOrder: npcOrder++,
        });
      }

      const kindRank = (it: TierItem): number => {
        if (it.kind === "student") return it.isAlt ? 1 : 0;
        if (it.kind === "unimpl_outfit") return 2;
        return 3;
      };

      items.sort((a, b) => {
        const schoolDiff =
          getSchoolSortIndex(a.school) - getSchoolSortIndex(b.school);
        if (schoolDiff !== 0) return schoolDiff;
        const clubRankDiff =
          getClubSortRank(a.school, a.club) - getClubSortRank(b.school, b.club);
        if (clubRankDiff !== 0) return clubRankDiff;
        const clubNameDiff = (a.club || "").localeCompare(b.club || "", "ja");
        if (clubNameDiff !== 0) return clubNameDiff;
        const baseCmp = a.baseName.localeCompare(b.baseName, "ja");
        if (baseCmp !== 0) return baseCmp;
        const krDiff = kindRank(a) - kindRank(b);
        if (krDiff !== 0) return krDiff;
        return a.defaultOrder - b.defaultOrder;
      });

      return items;
    })
    .catch(() => {
      cachedCatalogItemsPromise = null;
      return [];
    });

  return cachedCatalogItemsPromise;
}

export function matchesTierScope(
  item: TierItem,
  scope: TierScopeMode
): boolean {
  switch (scope) {
    case "impl_all":
      return item.kind === "student";
    case "impl_base":
      return item.kind === "student" && !item.isAlt;
    case "all_with_npc":
      return true;
    case "base_with_npc":
      return item.kind === "npc" || (item.kind === "student" && !item.isAlt);
    case "unimpl_outfit_only":
      return item.kind === "unimpl_outfit";
    case "npc_only":
      return item.kind === "npc";
  }
}

function loadCorsImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = window.setTimeout(() => resolve(null), 8000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

async function loadTierItemImageForCanvas(
  item: TierItem
): Promise<HTMLImageElement | null> {
  const first = await loadCorsImage(item.imageUrl);
  if (first) return first;
  const mirrorPrimary = toR2MirrorApiUrl(item.imageUrl);
  const second = await loadCorsImage(mirrorPrimary);
  if (second) return second;
  if (item.fallbackImageUrl && item.fallbackImageUrl !== item.imageUrl) {
    const mirrorFallback = toR2MirrorApiUrl(item.fallbackImageUrl);
    return await loadCorsImage(mirrorFallback);
  }
  return null;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export async function exportTierListToPng(
  state: TierListState,
  itemMap: Map<string, TierItem>,
  showNames: boolean
): Promise<void> {
  const canvasWidth = 1280;
  const outerPad = 24;
  const headerHeight = 68;
  const labelColWidth = 112;
  const tileSize = 80;
  const tileGap = 8;
  const rowPadY = 10;
  const rowPadX = 12;
  const rowGap = 6;
  const gridWidth = canvasWidth - outerPad * 2 - labelColWidth - rowPadX * 2;
  const colsPerRow = Math.max(
    1,
    Math.floor((gridWidth + tileGap) / (tileSize + tileGap))
  );

  // Resolve visible rows and placed items
  const resolvedRows = state.tiers.map((tier) => {
    const items = tier.itemIds
      .map((id) => itemMap.get(id))
      .filter((x): x is TierItem => Boolean(x));
    const numSubRows = Math.max(1, Math.ceil(items.length / colsPerRow));
    const rowHeight = Math.max(
      100,
      rowPadY * 2 + numSubRows * tileSize + (numSubRows - 1) * tileGap
    );
    return { tier, items, rowHeight };
  });

  const totalPlaced = resolvedRows.reduce((sum, r) => sum + r.items.length, 0);
  const totalHeight =
    outerPad * 2 +
    headerHeight +
    resolvedRows.reduce((sum, r) => sum + r.rowHeight, 0) +
    Math.max(0, resolvedRows.length - 1) * rowGap +
    28;

  // Load images in parallel (capped concurrency batches of 12)
  const allItems = resolvedRows.flatMap((r) => r.items);
  const loadedImages = new Map<string, HTMLImageElement | null>();
  for (let i = 0; i < allItems.length; i += 12) {
    const batch = allItems.slice(i, i + 12);
    const res = await Promise.all(
      batch.map(async (it) => [it.id, await loadTierItemImageForCanvas(it)] as const)
    );
    for (const [id, img] of res) loadedImages.set(id, img);
  }

  const dpr = 1.5;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(canvasWidth * dpr);
  canvas.height = Math.round(totalHeight * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");
  ctx.scale(dpr, dpr);

  // Background
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, canvasWidth, totalHeight);

  // Header
  ctx.fillStyle = "#f8fafc";
  ctx.font =
    '900 24px "Hiragino Sans", "Yu Gothic UI", "Meiryo", system-ui, sans-serif';
  ctx.textBaseline = "middle";
  ctx.fillText(
    (state.title || "ブルアカ 生徒ティア表").trim(),
    outerPad,
    outerPad + 22
  );

  const scopeLabel =
    TIER_SCOPE_OPTIONS.find((o) => o.key === state.scope)?.shortLabel || "";
  const nowStr = new Date().toLocaleDateString("ja-JP");
  ctx.fillStyle = "#94a3b8";
  ctx.font =
    '600 13px "Hiragino Sans", "Yu Gothic UI", "Meiryo", system-ui, sans-serif';
  ctx.fillText(
    `${scopeLabel} / 配置 ${totalPlaced}名 / ${nowStr}`,
    outerPad,
    outerPad + 48
  );

  let curY = outerPad + headerHeight;

  for (const { tier, items, rowHeight } of resolvedRows) {
    // Row container
    drawRoundedRect(
      ctx,
      outerPad,
      curY,
      canvasWidth - outerPad * 2,
      rowHeight,
      10
    );
    ctx.fillStyle = "#1e293b";
    ctx.fill();
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Left Tier Label Box
    ctx.save();
    drawRoundedRect(ctx, outerPad, curY, labelColWidth, rowHeight, 10);
    ctx.clip();
    ctx.fillStyle = tier.color;
    ctx.fillRect(outerPad, curY, labelColWidth, rowHeight);
    ctx.restore();
    // Square off right edge of label box
    ctx.fillStyle = tier.color;
    ctx.fillRect(outerPad + labelColWidth - 10, curY, 10, rowHeight);

    ctx.fillStyle = isLightHexColor(tier.color) ? "#0f172a" : "#ffffff";
    const labelText = tier.label || "-";
    const fontSize = labelText.length > 4 ? 17 : labelText.length > 2 ? 22 : 28;
    ctx.font = `900 ${fontSize}px "Hiragino Sans", "Yu Gothic UI", "Meiryo", system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      labelText,
      outerPad + labelColWidth / 2,
      curY + rowHeight / 2,
      labelColWidth - 14
    );
    ctx.textAlign = "left";

    // Tiles
    const startX = outerPad + labelColWidth + rowPadX;
    const startY = curY + rowPadY;

    items.forEach((item, idx) => {
      const col = idx % colsPerRow;
      const row = Math.floor(idx / colsPerRow);
      const tx = startX + col * (tileSize + tileGap);
      const ty = startY + row * (tileSize + tileGap);

      ctx.save();
      drawRoundedRect(ctx, tx, ty, tileSize, tileSize, 8);
      ctx.clip();
      ctx.fillStyle = "#334155";
      ctx.fillRect(tx, ty, tileSize, tileSize);

      const img = loadedImages.get(item.id);
      if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
        const iw = img.naturalWidth;
        const ih = img.naturalHeight;
        if (item.isFullBodyCrop) {
          const sq = Math.min(iw, ih * 0.62);
          const sx = Math.max(0, (iw - sq) / 2);
          const sy = Math.max(0, ih * 0.015);
          ctx.drawImage(img, sx, sy, sq, sq, tx, ty, tileSize, tileSize);
        } else {
          const scale = Math.max(tileSize / iw, tileSize / ih);
          const dw = iw * scale;
          const dh = ih * scale;
          const dx = tx + (tileSize - dw) / 2;
          const yBias = item.studentId === 10144 ? 0.78 : 0.2;
          const dy = ty + (tileSize - dh) * yBias;
          ctx.drawImage(img, dx, dy, dw, dh);
        }
      } else {
        ctx.fillStyle = "#cbd5e1";
        ctx.font =
          '700 11px "Hiragino Sans", "Yu Gothic UI", "Meiryo", system-ui, sans-serif';
        ctx.textAlign = "center";
        ctx.fillText(item.name.slice(0, 5), tx + tileSize / 2, ty + tileSize / 2);
        ctx.textAlign = "left";
      }

      if (showNames) {
        ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
        ctx.fillRect(tx, ty + tileSize - 17, tileSize, 17);
        ctx.fillStyle = "#f8fafc";
        ctx.font =
          '700 10px "Hiragino Sans", "Yu Gothic UI", "Meiryo", system-ui, sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const disp =
          item.name.length > 7 ? `${item.name.slice(0, 6)}…` : item.name;
        ctx.fillText(disp, tx + tileSize / 2, ty + tileSize - 8, tileSize - 6);
        ctx.textAlign = "left";
      }
      ctx.restore();

      // Subtle border
      drawRoundedRect(ctx, tx, ty, tileSize, tileSize, 8);
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    curY += rowHeight + rowGap;
  }

  // Footer watermark
  ctx.fillStyle = "#64748b";
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillText(
    "SCHALE Experimental Lab — Tier List Maker",
    outerPad,
    totalHeight - 12
  );

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/png")
  );
  if (!blob) throw new Error("PNG encode failed");

  const dlUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safeName = (state.title || "ba-tier-list")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "_");
  a.href = dlUrl;
  a.download = `${safeName || "ba-tier-list"}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
}

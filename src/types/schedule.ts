export type ScheduleCategory =
  | "event"
  | "gacha"
  | "total_assault"
  | "grand_assault"
  | "jfd"
  | "limit_break"
  | "campaign"
  | "tactical_challenge"
  | "external"
  | "custom";

export type GachaKind =
  | "pickup"
  | "limited"
  | "fes"
  | "select_pickup"
  | "select_limited"
  | "select_fes";

export interface ScheduleStudentRef {
  id: number;
  name: string;
}

export interface ScheduleItem {
  id: string;
  category: ScheduleCategory;
  title: string;
  subTitle?: string;
  /** Unix timestamp in seconds (JST source) */
  startAt: number;
  /** Unix timestamp in seconds (JST source) */
  endAt: number;
  /** True for indefinite / 2099 permanent pools (Archive Recruitment, Dash, permanent raid chapter) */
  isPermanentPool?: boolean;
  /** True for permanent additions (Event permanentization, Main/Mini/Group story additions) that unlock on startAt and remain permanently available */
  isPermanentAddition?: boolean;
  /** Label for the permanent addition type (e.g. "イベント常設化", "ミニストーリー追加", "メインストーリー追加", "グループストーリー追加") */
  additionKind?: string;
  isRerun?: boolean;
  rerunCount?: number;
  gachaKind?: GachaKind;
  bannerUrl?: string;
  /** Event title logo overlay URL (paired with bannerUrl for Event Archive style thumbnail) */
  logoUrl?: string;
  students?: ScheduleStudentRef[];
  /** Linked Story Event ID on /events */
  eventSchaleId?: number;
  season?: number;
  terrain?: string;
  bossName?: string;
  attackType?: string;
  armorType?: string;
  notes?: string;
  /** Optional custom tag / external badge label */
  tag?: string;
  /** Optional external URL or custom color */
  color?: string;
  linkUrl?: string;
  /** Pin deadline day on calendar even when external category toggle is OFF */
  important?: boolean;
}

export interface ScheduleCatalogData {
  generatedAt: string;
  counts: Partial<Record<ScheduleCategory, number>>;
  items: ScheduleItem[];
}

export interface StudentGachaHistorySummary {
  studentId: number;
  name: string;
  school: string;
  isLimitedCode: number;
  availability: string;
  totalPickups: number;
  isLimitedGroup: boolean;
  isFesGroup: boolean;
  firstStartAt: number;
  latestStartAt: number;
  latestEndAt: number;
  latestBannerName: string;
  latestBannerUrl?: string;
  banners: ScheduleItem[];
  isArchivePool?: boolean;
  isEncorePool?: boolean;
  hardStages?: string[];
  shops?: string[];
  specialPoolBanners?: ScheduleItem[];
}

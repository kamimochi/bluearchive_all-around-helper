"use client";

import React, { useState, useEffect, useMemo, useRef, useDeferredValue } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  getCachedDb,
  loadStoryDatabaseWithCache,
} from "@/lib/clientDbCache";
import {
  parseSearchQuery,
  matchesParsedQuery,
  katakanaToHiragana,
} from "@/lib/searchQueryParser";
import { getWikiFileUrl, getFastThumbUrl } from "@/lib/wikiImageUrl";
import { toR2AssetUrl, toR2MirrorApiUrl } from "@/lib/r2Assets";
import { fetchCachedJson } from "@/lib/clientDataCache";
import { getSdModelInfo } from "@/lib/sdModelUrl";
import {
  S2_POSE_LABELS,
  isS2Expression,
  extractBaseExprNumber,
  formatExpressionButtonLabel,
  ensureExpressionLabelsLoaded,
  getLocalExpressionOverrides,
  setLocalExpressionOverride,
  mergeExpressionOverridesForExport,
  type ExpressionOverridesMap,
} from "@/lib/expressionLabels";
import { SchaleHeader } from "@/components/SchaleHeader";
import { StudentOfficialMediaTab } from "@/components/students/StudentOfficialMediaTab";

const SpineMemorialPlayer = dynamic(
  () => import("@/components/SpineMemorialPlayer").then((m) => m.SpineMemorialPlayer),
  { ssr: false }
);
const SdModelViewer = dynamic(
  () => import("@/components/SdModelViewer").then((m) => m.SdModelViewer),
  { ssr: false }
);
const MomoTalkWindowModal = dynamic(
  () => import("@/components/MomoTalkView").then((m) => m.MomoTalkWindowModal),
  { ssr: false }
);
import { StoryDatabase } from "@/types/story";
import {
  Home,
  BookOpen,
  Calendar,
  Users,
  Search,
  SlidersHorizontal,
  ArrowUpDown,
  X,
  HelpCircle,
  Volume2,
  Play,
  Square,
  Maximize2,
  Minimize2,
  Shield,
  Crosshair,
  Heart,
  Zap,
  User,
  Music,
  ExternalLink,
  Layers,
  Image as ImageIcon,
  Film,
  Smile,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Eye,
  EyeOff,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Box,
  Sparkles,
  Calculator,
  Star,
} from "lucide-react";
import {
  analyzeStudentCapabilities,
  matchesSkillFilter,
  SKILL_SLOT_OPTIONS,
  TARGET_OPTIONS,
  SKILL_EFFECT_GROUP_META,
  SKILL_EFFECT_META,
  SKILL_EFFECT_ORDER,
  WEAPON_TERRAIN_TRANSITIONS,
  PS2_STAT_OPTIONS,
  type SkillSlotKey,
  type SkillTargetKey,
  type SkillEffectTag,
} from "@/lib/studentSkillTags";
import {
  StudentStatSimulator,
  type StudentSimulatorAltInfo,
} from "@/components/students/StudentStatSimulator";
import {
  UE_MAX_WEAPON_LEVEL,
  type SkillBuffEffect,
  type StudentBuildState,
  calcLevelScale,
  calculateStudentStats,
  clampBuildForStudent,
  getBuildPreset,
} from "@/lib/studentStatCalc";

// R2 serves cache-Control immutable on collection portraits; bump query for refreshed portraits
const COLLECTION_CACHE_BUSTER: Record<number, string> = {
  10154: "?v=2",
  20064: "?v=2",
};

function getStudentCollectionSourceUrl(studentId: number): string {
  return `https://schaledb.com/images/student/collection/${studentId}.webp`;
}

function getStudentCollectionR2Url(studentId: number): string {
  const suffix = COLLECTION_CACHE_BUSTER[studentId] || "";
  return `${toR2AssetUrl(getStudentCollectionSourceUrl(studentId))}${suffix}`;
}

function getStudentCollectionThumbUrl(studentId: number): string {
  const suffix = COLLECTION_CACHE_BUSTER[studentId] || "";
  return `${getFastThumbUrl(getStudentCollectionSourceUrl(studentId), 160, 75)}${suffix}`;
}

// Per-student framing adjustments for collection cards whose face sits lower in the 200x226 frame
const ROSTER_PORTRAIT_CLASS: Record<number, string> = {
  10144: "object-[50%_78%] group-hover:scale-105",
};

interface SkillInfo {
  name: string;
  desc: string;
  parameters: string[][];
  cost: number[] | null;
  icon: string;
  buffs?: SkillBuffEffect[];
}

interface StudentCatalogItem {
  id: number;
  defaultOrder: number;
  pathName: string;
  devName: string;
  name: string;
  rawName: string;
  baseName: string;
  familyName: string;
  personalName: string;
  familyNameRuby: string;
  personalNameRuby: string;
  fullName: string;
  fullRuby: string;
  searchTags: string[];

  schoolCode: string;
  school: string;
  schoolLong: string;
  clubCode: string;
  club: string;

  starGrade: number;
  isLimitedCode: number;
  availability: string;

  squadTypeCode: string;
  squadType: string;
  tacticRoleCode: string;
  tacticRole: string;
  position: string;
  bulletTypeCode: string;
  bulletType: string;
  armorTypeCode: string;
  armorType: string;
  weaponType: string;
  weaponImg: string;
  cover: boolean;

  streetAdaptation: number;
  outdoorAdaptation: number;
  indoorAdaptation: number;
  streetGrade: string;
  outdoorGrade: string;
  indoorGrade: string;

  equipmentCodes: string[];
  equipment: string[];
  collectionBG: string;
  wikiBgFile: string | null;

  schoolYear: string;
  characterAge: string;
  ageNum: number | null;
  birthday: string;
  birthdayShort: string;
  birthdaySortVal: number;
  heightMetric: string;
  heightCm: number | null;
  hobby: string;
  cv: string;
  illustrator: string;
  designer: string;
  gachaQuote: string;
  profileIntroduction: string;

  stats: {
    attack1: number;
    attack100: number;
    hp1: number;
    hp100: number;
    defense1: number;
    defense100: number;
    heal1: number;
    heal100: number;
    defensePenetration1?: number;
    defensePenetration100?: number;
    dodge: number;
    accuracy: number;
    critical: number;
    criticalDamage: number;
    stability: number;
    range: number;
    ammoCount: number;
    ammoCost: number;
    regenCost: number;
  };

  skills: {
    ex: SkillInfo | null;
    normal: SkillInfo | null;
    gearNormal: SkillInfo | null;
    passive: SkillInfo | null;
    weaponPassive: SkillInfo | null;
    sub: SkillInfo | null;
  };

  weapon: {
    name: string;
    desc: string;
    adaptationType: string;
    adaptationValue: number;
    attack1: number;
    attack100: number;
    hp1: number;
    hp100: number;
    heal1: number;
    heal100: number;
    statLevelUpType?: string;
  } | null;

  hasGear: boolean;
  gear: {
    name: string;
    desc: string;
    statTypes: string[];
    statValues: number[];
    rawStatTypes?: string[];
    rawStatValues?: number[];
  } | null;

  favorAlts?: number[];
  favorStatType?: string[];
  favorStatValue?: number[][];

  altCount: number;
  altIds: number[];
  spineHomeId: string | null;
  spritePrefix: string;
  spriteSep: string;
  expressions: string[];
  memoryLobbyBGM: {
    trackNo: number;
    title: string;
    artist: string;
    src: string;
  } | null;
  bondStudentId: number;
  bondEpisodes: {
    id: string;
    title: string;
    episodeNumber: string;
  }[];
  appearingEvents: {
    schaleId: number;
    name: string;
    storyEventId: number | null;
  }[];
  hardStages?: string[];
  shops?: string[];
  ooparts?: number[];
  __isIndexOnly?: boolean;
}

interface VoiceEntry {
  Group: string;
  AudioClip: string;
  Transcription?: string;
}

type StudentVoicesMap = Record<string, Record<string, VoiceEntry[]>>;

// Tuple layout matching scripts/lib/studentsIndexBuilder.mjs
type StudentIndexTuple = [
  number, // 0: id
  number, // 1: defaultOrder
  string, // 2: name
  string, // 3: rawName ("" if === name)
  string, // 4: baseName ("" if === name)
  string, // 5: fullName
  string, // 6: fullRuby
  string, // 7: familyName
  string, // 8: personalName
  string, // 9: familyNameRuby
  string, // 10: personalNameRuby
  string[], // 11: searchTags
  string, // 12: schoolCode
  string, // 13: school
  string, // 14: schoolLong ("" if === school)
  string, // 15: club
  number, // 16: starGrade
  number, // 17: isLimitedCode
  string, // 18: availability
  string, // 19: squadType
  string, // 20: tacticRole
  string, // 21: position
  string, // 22: bulletType
  string, // 23: armorType
  string, // 24: weaponType
  number, // 25: cover (0|1)
  string, // 26: streetGrade
  string, // 27: outdoorGrade
  string, // 28: indoorGrade
  string[], // 29: equipment
  string, // 30: schoolYear
  string, // 31: characterAge
  number | null, // 32: ageNum
  string, // 33: birthday
  string, // 34: birthdayShort
  number, // 35: birthdaySortVal
  string, // 36: heightMetric
  number | null, // 37: heightCm
  string, // 38: hobby
  string, // 39: cv
  string, // 40: illustrator
  string, // 41: designer
  [number, number, number, number], // 42: [hp100, attack100, defense100, heal100]
  number | null, // 43: exCost
  string, // 44: weaponName
  number, // 45: hasGear (0|1)
  string, // 46: gearName
  number, // 47: altCount
  string[] | null, // 48: hardStages
  string[] | null, // 49: shops
  number[] | null // 50: ooparts
];

function hydrateStudentIndexPayload(raw: unknown): StudentCatalogItem[] {
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as { rows?: unknown[] }).rows)) {
    return Array.isArray(raw) ? (raw as StudentCatalogItem[]) : [];
  }
  const rows = (raw as { rows: StudentIndexTuple[] }).rows;
  return rows.map((r) => {
    const [hp100, attack100, defense100, heal100] = r[42] || [0, 0, 0, 0];
    const exCost = r[43];
    const tacticRole = r[20];
    return {
      id: r[0],
      defaultOrder: r[1],
      pathName: "",
      devName: "",
      name: r[2],
      rawName: r[3] || r[2],
      baseName: r[4] || r[2],
      familyName: r[7],
      personalName: r[8],
      familyNameRuby: r[9],
      personalNameRuby: r[10],
      fullName: r[5],
      fullRuby: r[6],
      searchTags: r[11] || [],

      schoolCode: r[12],
      school: r[13],
      schoolLong: r[14] || r[13],
      clubCode: "",
      club: r[15],

      starGrade: r[16],
      isLimitedCode: r[17],
      availability: r[18],

      squadTypeCode: r[19],
      squadType: r[19],
      tacticRoleCode: tacticRole,
      tacticRole,
      position: r[21],
      bulletTypeCode: r[22],
      bulletType: r[22],
      armorTypeCode: r[23],
      armorType: r[23],
      weaponType: r[24],
      weaponImg: "",
      cover: Boolean(r[25]),

      streetAdaptation: 0,
      outdoorAdaptation: 0,
      indoorAdaptation: 0,
      streetGrade: r[26],
      outdoorGrade: r[27],
      indoorGrade: r[28],

      equipmentCodes: [],
      equipment: r[29] || [],
      collectionBG: "",
      wikiBgFile: null,

      schoolYear: r[30],
      characterAge: r[31],
      ageNum: r[32],
      birthday: r[33],
      birthdayShort: r[34],
      birthdaySortVal: r[35],
      heightMetric: r[36],
      heightCm: r[37],
      hobby: r[38],
      cv: r[39],
      illustrator: r[40],
      designer: r[41],
      gachaQuote: "",
      profileIntroduction: "",

      stats: {
        attack1: 0,
        attack100,
        hp1: 0,
        hp100,
        defense1: 0,
        defense100,
        heal1: 0,
        heal100,
        dodge: 0,
        accuracy: 0,
        critical: 0,
        criticalDamage: 0,
        stability: 0,
        range: 0,
        ammoCount: 0,
        ammoCost: 0,
        regenCost: 0,
      },
      skills: {
        ex:
          exCost != null
            ? { name: "", desc: "", parameters: [], cost: [exCost, exCost, exCost, exCost, exCost], icon: "" }
            : null,
        normal: null,
        gearNormal: null,
        passive: null,
        weaponPassive: null,
        sub: null,
      },
      weapon: r[44]
        ? {
            name: r[44],
            desc: "",
            adaptationType: "",
            adaptationValue: 0,
            attack1: 0,
            attack100: 0,
            hp1: 0,
            hp100: 0,
            heal1: 0,
            heal100: 0,
          }
        : null,
      hasGear: Boolean(r[45]),
      gear: r[46]
        ? { name: r[46], desc: "", statTypes: [], statValues: [] }
        : null,
      altCount: r[47] ?? 1,
      altIds: [],
      spineHomeId: null,
      spritePrefix: "",
      spriteSep: "_",
      expressions: [],
      memoryLobbyBGM: null,
      bondStudentId: r[0],
      bondEpisodes: [],
      appearingEvents: [],
      ...(r[48] ? { hardStages: r[48] } : {}),
      ...(r[49] ? { shops: r[49] } : {}),
      ...(r[50] ? { ooparts: r[50] } : {}),
      __isIndexOnly: true,
    };
  });
}

let cachedIndexData: StudentCatalogItem[] | null = null;
let cachedIndexPromise: Promise<StudentCatalogItem[]> | null = null;
let cachedCatalogData: StudentCatalogItem[] | null = null;
let cachedCatalogPromise: Promise<StudentCatalogItem[]> | null = null;

function fetchStudentsIndex(): Promise<StudentCatalogItem[]> {
  if (cachedIndexData) return Promise.resolve(cachedIndexData);
  if (cachedIndexPromise) return cachedIndexPromise;
  cachedIndexPromise = fetchCachedJson<unknown>("/data/studentsIndex.json")
    .then((raw) => {
      const items = hydrateStudentIndexPayload(raw);
      if (items.length > 0) cachedIndexData = items;
      return items;
    })
    .catch(() => []);
  return cachedIndexPromise;
}

function fetchStudentsCatalog(): Promise<StudentCatalogItem[]> {
  if (cachedCatalogData) return Promise.resolve(cachedCatalogData);
  if (cachedCatalogPromise) return cachedCatalogPromise;
  cachedCatalogPromise = fetchCachedJson<StudentCatalogItem[]>("/data/studentsCatalog.json")
    .then((data) => {
      if (Array.isArray(data) && data.length > 0) {
        cachedCatalogData = data;
        return data;
      }
      return [];
    })
    .catch(() => []);
  return cachedCatalogPromise;
}

let cachedVoicesPromise: Promise<StudentVoicesMap> | null = null;
function fetchVoicesCatalog(): Promise<StudentVoicesMap> {
  if (cachedVoicesPromise) return cachedVoicesPromise;
  const originUrl = "https://schaledb.com/data/jp/voice.min.json";
  cachedVoicesPromise = fetch(`${toR2AssetUrl(originUrl)}?v=2`)
    .then((r) => (r.ok ? r : fetch(toR2MirrorApiUrl(originUrl))))
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}));
  return cachedVoicesPromise;
}

// Official In-Game Colors & Icon Mappings
const BULLET_BG_HEX: Record<string, string> = {
  爆発: "bg-[#b91c1c]",
  貫通: "bg-[#c27803]",
  神秘: "bg-[#1e5e94]",
  振動: "bg-[#8638a8]",
  分解: "bg-[#0f766e]",
};

const ARMOR_BG_HEX: Record<string, string> = {
  軽装備: "bg-[#b91c1c]",
  重装甲: "bg-[#c27803]",
  特殊装甲: "bg-[#1e5e94]",
  弾力装甲: "bg-[#8638a8]",
  複合装甲: "bg-[#0f766e]",
};

const ROLE_ICON_CODE: Record<string, string> = {
  タンク: "Tanker",
  アタッカー: "DamageDealer",
  ヒーラー: "Healer",
  サポーター: "Supporter",
  "T.S": "Vehicle",
};

const EQUIP_ICON_CODE: Record<string, string> = {
  帽子: "Hat",
  グローブ: "Gloves",
  シューズ: "Shoes",
  バッグ: "Bag",
  バッジ: "Badge",
  ヘアピン: "Hairpin",
  お守り: "Charm",
  腕時計: "Watch",
  ネックレス: "Necklace",
};

const GRADE_TO_INDEX: Record<string, number> = {
  D: 0,
  C: 1,
  B: 2,
  A: 3,
  S: 4,
  SS: 5,
};

const INDEX_TO_GRADE: Record<number, string> = {
  0: "D",
  1: "C",
  2: "B",
  3: "A",
  4: "S",
  5: "SS",
};

const AVAILABILITY_FILTER_LABELS: { value: string; label: string }[] = [
  { value: "恒常", label: "通常募集" },
  { value: "限定", label: "限定募集" },
  { value: "イベント配布", label: "イベント報酬" },
  { value: "フェス限定", label: "周年記念募集" },
  { value: "アーカイブ募集", label: "アーカイブ募集" },
];

function getSchoolIconUrl(schoolCode: string): string {
  const normalized = ["Sakugawa", "Other", ""].includes(schoolCode) ? "ETC" : schoolCode;
  return toR2AssetUrl(`https://schaledb.com/images/schoolicon/${normalized}.png`);
}

function getRoleIconUrl(roleLabelOrCode: string): string {
  const code = ROLE_ICON_CODE[roleLabelOrCode] || roleLabelOrCode || "DamageDealer";
  return toR2AssetUrl(`https://schaledb.com/images/ui/Role_${code}.png`);
}

function getEquipmentInvenIconUrl(eqNameOrCode: string): string {
  const code = EQUIP_ICON_CODE[eqNameOrCode] || eqNameOrCode || "Hat";
  return toR2AssetUrl(`https://schaledb.com/images/ui/Icon_Inven_${code}.png`);
}

function getEquipmentTierIconUrl(eqNameOrCode: string, tier = 9): string {
  const code = (EQUIP_ICON_CODE[eqNameOrCode] || eqNameOrCode || "hat").toLowerCase();
  return toR2AssetUrl(
    `https://schaledb.com/images/equipment/icon/equipment_icon_${code}_tier${tier}.webp`
  );
}

function getAdaptResultIconUrl(gradeOrVal: string | number): string {
  const idx = typeof gradeOrVal === "number" ? Math.min(Math.max(gradeOrVal, 0), 5) : GRADE_TO_INDEX[gradeOrVal] ?? 0;
  return toR2AssetUrl(`https://schaledb.com/images/ui/Adaptresult${idx}.png`);
}

function getStatIconUrl(statCode: string): string {
  return toR2AssetUrl(
    `https://raw.githubusercontent.com/lonqie/SchaleDB/main/images/staticon/Stat_${statCode}.png`
  );
}

const OOPART_CATALOG: { id: number; name: string; icon: string }[] = [
  { id: 100, name: "ネブラディスク", icon: "item_icon_material_nebra_3" },
  { id: 110, name: "ファイストス円盤", icon: "item_icon_material_phaistos_3" },
  { id: 120, name: "ヴォルフスエック鋼鉄", icon: "item_icon_material_wolfsegg_3" },
  { id: 130, name: "ニムルドレンズ", icon: "item_icon_material_nimrud_3" },
  { id: 140, name: "マンドレイク", icon: "item_icon_material_mandragora_3" },
  { id: 150, name: "レヒニッツ写本", icon: "item_icon_material_rohonc_3" },
  { id: 160, name: "エーテル", icon: "item_icon_material_ether_3" },
  { id: 170, name: "アンティキティラ装置", icon: "item_icon_material_antikythera_3" },
  { id: 180, name: "ヴォイニッチ手稿", icon: "item_icon_material_voynich_3" },
  { id: 190, name: "水晶埴輪", icon: "item_icon_material_crystalhaniwa_3" },
  { id: 200, name: "トーテムポール", icon: "item_icon_material_totempole_3" },
  { id: 210, name: "古代の電池", icon: "item_icon_material_baghdad_3" },
  { id: 220, name: "黄金の布", icon: "item_icon_material_goldenfleece_3" },
  { id: 230, name: "髪伸び人形", icon: "item_icon_material_kikuko_3" },
  { id: 240, name: "円盤型ペンダント", icon: "item_icon_material_discocolgante_3" },
  { id: 250, name: "古代文明のメダル", icon: "item_icon_material_atlantismedal_3" },
  { id: 260, name: "中空十二面体", icon: "item_icon_material_romandice_3" },
  { id: 270, name: "黄金シャトル", icon: "item_icon_material_quimbaya_3" },
  { id: 280, name: "古代ロケット", icon: "item_icon_material_rocket_3" },
  { id: 290, name: "ミステリーストーン", icon: "item_icon_material_winnistone_3" },
];

const OOPART_NAME_BY_ID = new Map(OOPART_CATALOG.map((o) => [o.id, o.name]));

function getOopartIconUrl(icon: string): string {
  return toR2AssetUrl(`https://schaledb.com/images/item/icon/${icon}.webp`);
}

const LV90_SCALE = calcLevelScale(90);

function getLv90Stat(
  st: StudentCatalogItem,
  key: "hp" | "attack" | "defense" | "heal"
): number {
  const v100 =
    key === "hp"
      ? st.stats.hp100
      : key === "attack"
      ? st.stats.attack100
      : key === "defense"
      ? st.stats.defense100
      : st.stats.heal100;
  if (st.__isIndexOnly) return Math.round(v100 * LV90_SCALE);
  const v1 =
    key === "hp"
      ? st.stats.hp1
      : key === "attack"
      ? st.stats.attack1
      : key === "defense"
      ? st.stats.defense1
      : st.stats.heal1;
  return Math.round(v1 + (v100 - v1) * LV90_SCALE);
}

function renderSkillDesc(skill: SkillInfo, level: number): string {
  const maxLv = skill.parameters?.[0]?.length || 1;
  const idx = Math.min(Math.max(level - 1, 0), maxLv - 1);
  let text = skill.desc || "";
  (skill.parameters || []).forEach((paramArr, pIndex) => {
    const val = paramArr[Math.min(idx, paramArr.length - 1)] ?? "";
    text = text.replace(new RegExp(`<\\?${pIndex + 1}>`, "g"), ` ${val} `);
  });
  return text;
}

function formatVoiceGroupLabel(group: string): string {
  const map: Record<string, string> = {
    UITitleIdle1: "タイトルコール",
    CharacterGetIdle1: "生徒獲得（ガチャ）",
    WeaponGetIdle1: "固有武器獲得",
    UILobbyEnter1: "ロビーログイン 1",
    UILobbyEnter2: "ロビーログイン 2",
    UILobbyIdle1: "ロビートーク 1",
    UILobbyIdle2: "ロビートーク 2",
    UILobbyIdle3: "ロビートーク 3",
    UILobbyIdle4: "ロビートーク 4",
    UILobbyIdle5: "ロビートーク 5",
    UILobbyUserBDay: "先生の誕生日",
    UILobbyStudentBDay: "生徒の誕生日",
    UILobbyNewYear: "新年",
    UILobbyXmas: "クリスマス",
    UILobbyHalloween: "ハロウィン",
    CafeIdle1: "カフェ 1",
    CafeIdle2: "カフェ 2",
    CafeIdle3: "カフェ 3",
    CafeIdle4: "カフェ 4",
    CafeIdle5: "カフェ 5",
    Growup1: "レベルアップ 1",
    Growup2: "レベルアップ 2",
    Growup3: "レベルアップ 3",
    Growup4: "レベルアップ 4",
    RelationshipUp1: "絆ランクアップ 1",
    RelationshipUp2: "絆ランクアップ 2",
    RelationshipUp3: "絆ランクアップ 3",
    RelationshipUp4: "絆ランクアップ 4",
  };
  return map[group] || group;
}

export default function StudentsPage() {
  const router = useRouter();

  // Auth state (optional cached passcode for opening MomoTalk story modal)
  const [passcode, setPasscode] = useState<string>("");

  // MomoTalk modal integration
  const [db, setDb] = useState<StoryDatabase | null>(null);
  const [loadingMomoTalk, setLoadingMomoTalk] = useState<boolean>(false);
  const [momoModalStudent, setMomoModalStudent] = useState<string | null>(null);

  // Catalog state (instant slim index first, full catalog background hydration)
  const [STUDENTS_CATALOG, setStudentsCatalog] = useState<StudentCatalogItem[]>(
    () => cachedCatalogData || cachedIndexData || []
  );
  const STUDENT_BY_ID = useMemo(
    () => new Map<number, StudentCatalogItem>(STUDENTS_CATALOG.map((s) => [s.id, s])),
    [STUDENTS_CATALOG]
  );

  // Selected student
  const [selectedStudentId, setSelectedStudentId] = useState<number>(10000);

  // Search, Filters & Sort
  const [searchQuery, setSearchQuery] = useState<string>("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [clubFilterQuery, setClubFilterQuery] = useState<string>("");
  const [showSearchHelp, setShowSearchHelp] = useState<boolean>(false);
  const [showFilterDrawer, setShowFilterDrawer] = useState<boolean>(false);
  const [filterModalTab, setFilterModalTab] = useState<"basic" | "skills" | "weapon">("basic");

  const [selectedSchools, setSelectedSchools] = useState<string[]>([]);
  const [selectedClubs, setSelectedClubs] = useState<string[]>([]);
  const [selectedAltCounts, setSelectedAltCounts] = useState<string[]>([]); // "0" | "1" | "2" | "3+"
  const [selectedSquadTypes, setSelectedSquadTypes] = useState<string[]>([]); // "STRIKER" | "SPECIAL"
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [selectedPositions, setSelectedPositions] = useState<string[]>([]);
  const [selectedBulletTypes, setSelectedBulletTypes] = useState<string[]>([]);
  const [selectedArmorTypes, setSelectedArmorTypes] = useState<string[]>([]);
  const [selectedWeaponTypes, setSelectedWeaponTypes] = useState<string[]>([]);
  const [selectedStars, setSelectedStars] = useState<number[]>([]);
  const [selectedAvailabilities, setSelectedAvailabilities] = useState<string[]>([]);
  const [selectedEquipments, setSelectedEquipments] = useState<string[]>([]);
  const [selectedStreetGrades, setSelectedStreetGrades] = useState<string[]>([]);
  const [selectedOutdoorGrades, setSelectedOutdoorGrades] = useState<string[]>([]);
  const [selectedIndoorGrades, setSelectedIndoorGrades] = useState<string[]>([]);
  const [filterGear, setFilterGear] = useState<"all" | "yes" | "no">("all");
  const [filterCover, setFilterCover] = useState<"all" | "yes" | "no">("all");
  const [groupByBaseStudent, setGroupByBaseStudent] = useState<boolean>(false);
  const [hideCostumeAlts, setHideCostumeAlts] = useState<boolean>(false);
  const [selectedOoparts, setSelectedOoparts] = useState<number[]>([]);
  const [oopartMatchMode, setOopartMatchMode] = useState<"or" | "and">("or");

  // Skill Performance Filters (EX / NS / PS / SS + Target + Structured Tags)
  const [selectedSkillSlots, setSelectedSkillSlots] = useState<SkillSlotKey[]>([]);
  const [selectedSkillTargets, setSelectedSkillTargets] = useState<SkillTargetKey[]>([]);
  const [selectedSkillEffects, setSelectedSkillEffects] = useState<SkillEffectTag[]>([]);
  const [skillMatchMode, setSkillMatchMode] = useState<"and" | "or">("and");
  const [selectedExCosts, setSelectedExCosts] = useState<string[]>([]);

  // Unique Weapon ★2 / ★3 Ultra-Detailed Change Filters
  const [selectedWeaponTerrains, setSelectedWeaponTerrains] = useState<
    ("Street" | "Outdoor" | "Indoor")[]
  >([]);
  const [selectedWeaponDeltas, setSelectedWeaponDeltas] = useState<number[]>([]);
  const [selectedWeaponTransitions, setSelectedWeaponTransitions] = useState<string[]>([]);
  const [selectedWeaponFinalStreet, setSelectedWeaponFinalStreet] = useState<string[]>([]);
  const [selectedWeaponFinalOutdoor, setSelectedWeaponFinalOutdoor] = useState<string[]>([]);
  const [selectedWeaponFinalIndoor, setSelectedWeaponFinalIndoor] = useState<string[]>([]);
  const [selectedPs2ChangeKinds, setSelectedPs2ChangeKinds] = useState<
    ("add_new" | "boost_existing")[]
  >([]);
  const [selectedPs2Stats, setSelectedPs2Stats] = useState<string[]>([]);
  const [filterGearNsPlusOnly, setFilterGearNsPlusOnly] = useState<boolean>(false);

  const [sortBy, setSortBy] = useState<
    | "default"
    | "name"
    | "height"
    | "birthday"
    | "age"
    | "altCount"
    | "hp"
    | "attack"
    | "defense"
    | "heal"
    | "cost"
  >("default");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [listVisibleCount, setListVisibleCount] = useState<number>(36);
  const listSentinelRef = useRef<HTMLDivElement | null>(null);

  // Right Pane Visual Showcase & Theater Mode
  const [visualMode, setVisualMode] = useState<"sprite" | "spine" | "sd3d">("sprite");
  const [selectedExpr, setSelectedExpr] = useState<string>("00");
  const [exprThumbMode, setExprThumbMode] = useState<boolean>(false);
  const [localExprOverrides, setLocalExprOverrides] = useState<ExpressionOverridesMap>({});
  const [, setExprLabelsVersion] = useState<number>(0);
  const [editingExprLabel, setEditingExprLabel] = useState<boolean>(false);
  const [exprLabelDraft, setExprLabelDraft] = useState<string>("");
  const [copiedExprJson, setCopiedExprJson] = useState<boolean>(false);
  const [showSpriteBg, setShowSpriteBg] = useState<boolean>(true);
  const [showTheaterModal, setShowTheaterModal] = useState<boolean>(false);

  useEffect(() => {
    setLocalExprOverrides(getLocalExpressionOverrides());
    let cancelled = false;
    void ensureExpressionLabelsLoaded().then(() => {
      if (!cancelled) setExprLabelsVersion((v) => v + 1);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!showFilterDrawer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowFilterDrawer(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showFilterDrawer]);

  // Standing Sprite & Static Memorial Lobby Pan/Zoom State (Mobile Pinch & PC Wheel/Drag)
  const [viewerScale, setViewerScale] = useState<number>(1.0);
  const [viewerOffset, setViewerOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const viewerScaleRef = useRef<number>(1.0);
  const viewerOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  useEffect(() => {
    viewerScaleRef.current = viewerScale;
  }, [viewerScale]);
  useEffect(() => {
    viewerOffsetRef.current = viewerOffset;
  }, [viewerOffset]);

  const viewerGestureRef = useRef<{
    mode: "none" | "pan" | "pinch";
    pointerId: number | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    initialPinchDist: number;
    initialPinchScale: number;
    initialPinchMidX: number;
    initialPinchMidY: number;
  }>({
    mode: "none",
    pointerId: null,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    initialPinchDist: 0,
    initialPinchScale: 1,
    initialPinchMidX: 0,
    initialPinchMidY: 0,
  });

  // Right Pane Detail Tabs
  const [activeTab, setActiveTab] = useState<"stats" | "skills" | "profile" | "voice" | "media">("stats");

  // Unified Build Simulator & Skill State (shared across 性能・装備 and スキル詳細 tabs)
  const [buildState, setBuildState] = useState<StudentBuildState>(() =>
    getBuildPreset("ue2")
  );

  // Voice & BGM playback
  const [voicesMap, setVoicesMap] = useState<StudentVoicesMap>({});
  const [loadingVoices, setLoadingVoices] = useState<boolean>(false);
  const [voiceCategory, setVoiceCategory] = useState<"Lobby" | "Normal" | "Battle" | "Event">("Lobby");
  const [playingVoiceClip, setPlayingVoiceClip] = useState<string | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);

  const [playingBgm, setPlayingBgm] = useState<boolean>(false);
  const bgmAudioRef = useRef<HTMLAudioElement | null>(null);

  // Student Card Simple Mode (hide dense overlay icons on student cards)
  const [simpleCardMode, setSimpleCardMode] = useState<boolean>(false);

  // Mobile (< lg) view switcher: "list" vs "detail"
  const [mobileView, setMobileView] = useState<"list" | "detail">("list");

  // Initialize Auth & URL params & 2-stage Catalog (studentsIndex.json -> studentsCatalog.json)
  useEffect(() => {
    let cancelled = false;
    let hasFullCatalog = Boolean(cachedCatalogData);
    let urlIdHandled = false;

    const applyInitialSelection = (data: StudentCatalogItem[], isUpgrade: boolean) => {
      if (data.length === 0) return;
      if (!urlIdHandled && typeof window !== "undefined") {
        const idParam = Number(new URLSearchParams(window.location.search).get("id"));
        if (idParam && data.some((s) => s.id === idParam)) {
          urlIdHandled = true;
          setSelectedStudentId(idParam);
          setMobileView("detail");
          return;
        }
        urlIdHandled = true;
      }
      setSelectedStudentId((prev) => {
        if (isUpgrade && data.some((s) => s.id === prev)) return prev;
        return data.some((s) => s.id === prev) ? prev : data[0].id;
      });
    };

    if (cachedCatalogData) {
      applyInitialSelection(cachedCatalogData, false);
    } else {
      fetchStudentsIndex().then((idxData) => {
        if (cancelled || hasFullCatalog || idxData.length === 0) return;
        setStudentsCatalog(idxData);
        applyInitialSelection(idxData, false);
      });
      fetchStudentsCatalog().then((fullData) => {
        if (cancelled || fullData.length === 0) return;
        hasFullCatalog = true;
        setStudentsCatalog(fullData);
        applyInitialSelection(fullData, true);
      });
    }

    const cached = getCachedDb();
    if (cached.passcode) {
      setPasscode(cached.passcode);
    } else if (typeof window !== "undefined") {
      const savedPass = (localStorage.getItem("ba_story_passcode") || "").trim();
      if (savedPass) setPasscode(savedPass);
    }
    if (cached.db) setDb(cached.db);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedStudent = useMemo(() => {
    return STUDENT_BY_ID.get(selectedStudentId) || STUDENTS_CATALOG[0];
  }, [STUDENT_BY_ID, STUDENTS_CATALOG, selectedStudentId]);

  // Reset expression, zoom & stop BGM when switching student or leaving Memorial Lobby
  useEffect(() => {
    setViewerScale(1.0);
    setViewerOffset({ x: 0, y: 0 });
    if (visualMode !== "spine" && bgmAudioRef.current) {
      bgmAudioRef.current.pause();
      bgmAudioRef.current = null;
      setPlayingBgm(false);
    }
  }, [selectedStudentId, visualMode]);

  useEffect(() => {
    if (!selectedStudent) return;
    const defaultExpr = selectedStudent.expressions.includes("00")
      ? "00"
      : selectedStudent.expressions[0] || "00";
    setSelectedExpr(defaultExpr);

    if (voiceAudioRef.current) {
      voiceAudioRef.current.pause();
      voiceAudioRef.current = null;
      setPlayingVoiceClip(null);
    }
    if (bgmAudioRef.current) {
      bgmAudioRef.current.pause();
      bgmAudioRef.current = null;
      setPlayingBgm(false);
    }
  }, [selectedStudent]);

  // Load voices when voice tab is opened
  useEffect(() => {
    if (activeTab === "voice" && Object.keys(voicesMap).length === 0 && !loadingVoices) {
      setLoadingVoices(true);
      fetchVoicesCatalog().then((data) => {
        setVoicesMap(data);
        setLoadingVoices(false);
      });
    }
  }, [activeTab, voicesMap, loadingVoices]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      if (voiceAudioRef.current) voiceAudioRef.current.pause();
      if (bgmAudioRef.current) bgmAudioRef.current.pause();
    };
  }, []);

  const handlePlayVoice = (clipPath: string) => {
    if (playingVoiceClip === clipPath && voiceAudioRef.current) {
      voiceAudioRef.current.pause();
      voiceAudioRef.current = null;
      setPlayingVoiceClip(null);
      return;
    }
    if (voiceAudioRef.current) {
      voiceAudioRef.current.pause();
      voiceAudioRef.current = null;
    }
    const primaryUrl = toR2AssetUrl(`https://r2.schaledb.com/voice/${clipPath}`);
    const fallbackUrl = toR2MirrorApiUrl(primaryUrl);
    const audio = new Audio(primaryUrl);
    audio.volume = 0.7;
    audio.onended = () => setPlayingVoiceClip(null);
    let healed = false;
    audio.onerror = () => {
      if (!healed) {
        healed = true;
        audio.src = fallbackUrl;
        audio.play().catch(() => setPlayingVoiceClip(null));
      } else {
        setPlayingVoiceClip(null);
      }
    };
    voiceAudioRef.current = audio;
    setPlayingVoiceClip(clipPath);
    audio.play().catch(() => setPlayingVoiceClip(null));
  };

  const handleToggleMemoryBgm = () => {
    if (!selectedStudent?.memoryLobbyBGM?.src) return;
    if (playingBgm && bgmAudioRef.current) {
      bgmAudioRef.current.pause();
      bgmAudioRef.current = null;
      setPlayingBgm(false);
      return;
    }
    if (bgmAudioRef.current) {
      bgmAudioRef.current.pause();
    }
    const primaryBgm = toR2AssetUrl(selectedStudent.memoryLobbyBGM.src);
    const audio = new Audio(primaryBgm);
    audio.loop = true;
    audio.volume = 0.5;
    let healed = false;
    audio.onerror = () => {
      if (!healed) {
        healed = true;
        audio.src = toR2MirrorApiUrl(primaryBgm);
        audio.play().catch(() => setPlayingBgm(false));
      } else {
        setPlayingBgm(false);
      }
    };
    bgmAudioRef.current = audio;
    setPlayingBgm(true);
    audio.play().catch(() => setPlayingBgm(false));
  };

  const handleOpenMomoTalkForStudent = async (studentName: string) => {
    if (db) {
      setMomoModalStudent(studentName);
      return;
    }
    setLoadingMomoTalk(true);
    const res = await loadStoryDatabaseWithCache(passcode);
    setLoadingMomoTalk(false);
    if (res.status === "ok" && res.db) {
      setDb(res.db);
      setMomoModalStudent(studentName);
    } else if (res.message) {
      alert(res.message);
    }
  };

  // Distinct filter options with schoolCode mapping
  const allSchoolEntries = useMemo(() => {
    const map = new Map<string, string>();
    STUDENTS_CATALOG.forEach((st) => {
      if (!map.has(st.school)) {
        map.set(st.school, st.schoolCode);
      }
    });
    return Array.from(map.entries()).map(([school, schoolCode]) => ({ school, schoolCode }));
  }, [STUDENTS_CATALOG]);

  const allClubs = useMemo(() => {
    const s = new Set<string>();
    STUDENTS_CATALOG.forEach((st) => {
      if (st.club) s.add(st.club);
    });
    return Array.from(s);
  }, [STUDENTS_CATALOG]);

  const schoolClubSet = useMemo(() => {
    if (selectedSchools.length === 0) return new Set<string>();
    const s = new Set<string>();
    STUDENTS_CATALOG.forEach((st) => {
      if (selectedSchools.includes(st.school) && st.club) s.add(st.club);
    });
    return s;
  }, [STUDENTS_CATALOG, selectedSchools]);

  const displayedClubs = useMemo(() => {
    const q = katakanaToHiragana(clubFilterQuery.trim()).toLowerCase();
    const filtered = q
      ? allClubs.filter((cl) =>
          katakanaToHiragana(cl).toLowerCase().includes(q)
        )
      : allClubs;
    if (schoolClubSet.size === 0) return filtered;
    const matching = filtered.filter((cl) => schoolClubSet.has(cl));
    const others = filtered.filter((cl) => !schoolClubSet.has(cl));
    return [...matching, ...others];
  }, [allClubs, schoolClubSet, clubFilterQuery]);

  const allWeaponTypes = useMemo(() => {
    const s = new Set<string>();
    STUDENTS_CATALOG.forEach((st) => s.add(st.weaponType));
    return Array.from(s);
  }, [STUDENTS_CATALOG]);

  const allEquipmentTypes = ["帽子", "グローブ", "シューズ", "バッグ", "バッジ", "ヘアピン", "お守り", "腕時計", "ネックレス"];

  const isFullCatalogLoaded = useMemo(
    () => STUDENTS_CATALOG.some((st) => !st.__isIndexOnly),
    [STUDENTS_CATALOG]
  );

  const basicFilterCount =
    selectedSchools.length +
    selectedClubs.length +
    selectedAltCounts.length +
    selectedSquadTypes.length +
    selectedRoles.length +
    selectedPositions.length +
    selectedBulletTypes.length +
    selectedArmorTypes.length +
    selectedWeaponTypes.length +
    selectedStars.length +
    selectedAvailabilities.length +
    selectedEquipments.length +
    selectedStreetGrades.length +
    selectedOutdoorGrades.length +
    selectedIndoorGrades.length +
    (filterGear !== "all" ? 1 : 0) +
    (filterCover !== "all" ? 1 : 0) +
    (groupByBaseStudent ? 1 : 0) +
    (hideCostumeAlts ? 1 : 0) +
    selectedOoparts.length;

  const skillFilterCount =
    selectedSkillSlots.length +
    selectedSkillTargets.length +
    selectedSkillEffects.length +
    selectedExCosts.length;

  const weaponFilterCount =
    selectedWeaponTerrains.length +
    selectedWeaponDeltas.length +
    selectedWeaponTransitions.length +
    selectedWeaponFinalStreet.length +
    selectedWeaponFinalOutdoor.length +
    selectedWeaponFinalIndoor.length +
    selectedPs2ChangeKinds.length +
    selectedPs2Stats.length +
    (filterGearNsPlusOnly ? 1 : 0);

  const activeFilterCount = basicFilterCount + skillFilterCount + weaponFilterCount;

  const needsFullCapabilities =
    Boolean(deferredSearchQuery.trim()) ||
    skillFilterCount > 0 ||
    weaponFilterCount > 0 ||
    (showFilterDrawer && (filterModalTab === "skills" || filterModalTab === "weapon"));

  const studentCapabilitiesMap = useMemo(() => {
    const map = new Map<number, ReturnType<typeof analyzeStudentCapabilities>>();
    if (!needsFullCapabilities) return map;
    for (const st of STUDENTS_CATALOG) {
      map.set(st.id, analyzeStudentCapabilities(st));
    }
    return map;
  }, [STUDENTS_CATALOG, needsFullCapabilities]);

  const selectedStudentCap = useMemo(() => {
    if (!selectedStudent) return null;
    return (
      studentCapabilitiesMap.get(selectedStudent.id) ??
      analyzeStudentCapabilities(selectedStudent)
    );
  }, [studentCapabilitiesMap, selectedStudent]);

  const resetAllFilters = () => {
    setSelectedSchools([]);
    setSelectedClubs([]);
    setSelectedAltCounts([]);
    setSelectedSquadTypes([]);
    setSelectedRoles([]);
    setSelectedPositions([]);
    setSelectedBulletTypes([]);
    setSelectedArmorTypes([]);
    setSelectedWeaponTypes([]);
    setSelectedStars([]);
    setSelectedAvailabilities([]);
    setSelectedEquipments([]);
    setSelectedStreetGrades([]);
    setSelectedOutdoorGrades([]);
    setSelectedIndoorGrades([]);
    setFilterGear("all");
    setFilterCover("all");
    setGroupByBaseStudent(false);
    setHideCostumeAlts(false);
    setSelectedOoparts([]);
    setOopartMatchMode("or");
    setSelectedSkillSlots([]);
    setSelectedSkillTargets([]);
    setSelectedSkillEffects([]);
    setSkillMatchMode("and");
    setSelectedExCosts([]);
    setSelectedWeaponTerrains([]);
    setSelectedWeaponDeltas([]);
    setSelectedWeaponTransitions([]);
    setSelectedWeaponFinalStreet([]);
    setSelectedWeaponFinalOutdoor([]);
    setSelectedWeaponFinalIndoor([]);
    setSelectedPs2ChangeKinds([]);
    setSelectedPs2Stats([]);
    setFilterGearNsPlusOnly(false);
    setClubFilterQuery("");
    setSearchQuery("");
  };

  function toggleItem<T>(list: T[], val: T, setter: React.Dispatch<React.SetStateAction<T[]>>) {
    setter((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));
  }

  function toggleFilterToken(token: string) {
    setSearchQuery((prev) => {
      const parts = prev.trim().split(/\s+/).filter(Boolean);
      if (parts.includes(token)) {
        return parts.filter((p) => p !== token).join(" ");
      }
      return [...parts, token].join(" ");
    });
  }

  function isFilterTokenActive(token: string) {
    return searchQuery.trim().split(/\s+/).filter(Boolean).includes(token);
  }

  // Filter & Sort Students
  const filteredStudents = useMemo(() => {
    const parsedQ = parseSearchQuery(deferredSearchQuery);

    const list = STUDENTS_CATALOG.filter((st) => {
      if (selectedSchools.length > 0 && !selectedSchools.includes(st.school)) return false;
      if (selectedClubs.length > 0 && !selectedClubs.includes(st.club)) return false;
      if (selectedAltCounts.length > 0) {
        const bucket = st.altCount >= 3 ? "3+" : String(st.altCount);
        if (!selectedAltCounts.includes(bucket)) return false;
      }
      if (selectedSquadTypes.length > 0 && !selectedSquadTypes.includes(st.squadType)) return false;
      if (selectedRoles.length > 0 && !selectedRoles.includes(st.tacticRole)) return false;
      if (selectedPositions.length > 0 && !selectedPositions.includes(st.position)) return false;
      if (selectedBulletTypes.length > 0 && !selectedBulletTypes.includes(st.bulletType)) return false;
      if (selectedArmorTypes.length > 0 && !selectedArmorTypes.includes(st.armorType)) return false;
      if (selectedWeaponTypes.length > 0 && !selectedWeaponTypes.includes(st.weaponType)) return false;
      if (selectedStars.length > 0 && !selectedStars.includes(st.starGrade)) return false;
      if (selectedAvailabilities.length > 0 && !selectedAvailabilities.includes(st.availability)) return false;
      if (
        selectedEquipments.length > 0 &&
        !selectedEquipments.every((eq) => st.equipment.includes(eq))
      ) {
        return false;
      }
      if (selectedStreetGrades.length > 0 && !selectedStreetGrades.includes(st.streetGrade)) return false;
      if (selectedOutdoorGrades.length > 0 && !selectedOutdoorGrades.includes(st.outdoorGrade)) return false;
      if (selectedIndoorGrades.length > 0 && !selectedIndoorGrades.includes(st.indoorGrade)) return false;
      if (filterGear === "yes" && !st.hasGear) return false;
      if (filterGear === "no" && st.hasGear) return false;
      if (filterCover === "yes" && !st.cover) return false;
      if (filterCover === "no" && st.cover) return false;
      if (hideCostumeAlts && st.name !== st.baseName) return false;
      if (selectedOoparts.length > 0) {
        const stOoparts = st.ooparts || [];
        const okOopart =
          oopartMatchMode === "and"
            ? selectedOoparts.every((id) => stOoparts.includes(id))
            : selectedOoparts.some((id) => stOoparts.includes(id));
        if (!okOopart) return false;
      }

      const cap = studentCapabilitiesMap.get(st.id);

      // Skill Performance Filters (EX / NS / PS / SS + Target + Effect Tags)
      if (
        !matchesSkillFilter(cap, {
          slots: selectedSkillSlots,
          targets: selectedSkillTargets,
          effects: selectedSkillEffects,
          mode: skillMatchMode,
        })
      ) {
        return false;
      }

      if (selectedExCosts.length > 0) {
        const c = st.skills.ex?.cost?.[4] ?? st.skills.ex?.cost?.[0];
        if (c === undefined || c === null) return false;
        const okCost = selectedExCosts.some((bucket) => {
          if (bucket === "2-") return c <= 2;
          if (bucket === "6+") return c >= 6;
          return c === Number(bucket);
        });
        if (!okCost) return false;
      }

      // Unique Weapon ★3 & ★2 Ultra-Detailed Change Filters
      if (selectedWeaponTerrains.length > 0) {
        if (!cap?.weapon3.terrain || !selectedWeaponTerrains.includes(cap.weapon3.terrain)) {
          return false;
        }
      }
      if (selectedWeaponDeltas.length > 0) {
        if (!cap || !selectedWeaponDeltas.includes(cap.weapon3.delta)) return false;
      }
      if (selectedWeaponTransitions.length > 0) {
        if (!cap || !selectedWeaponTransitions.includes(cap.weapon3.transition)) {
          return false;
        }
      }
      if (selectedWeaponFinalStreet.length > 0) {
        if (!cap || !selectedWeaponFinalStreet.includes(cap.weapon3.finalGrades.Street)) {
          return false;
        }
      }
      if (selectedWeaponFinalOutdoor.length > 0) {
        if (!cap || !selectedWeaponFinalOutdoor.includes(cap.weapon3.finalGrades.Outdoor)) {
          return false;
        }
      }
      if (selectedWeaponFinalIndoor.length > 0) {
        if (!cap || !selectedWeaponFinalIndoor.includes(cap.weapon3.finalGrades.Indoor)) {
          return false;
        }
      }
      if (selectedPs2ChangeKinds.length > 0) {
        if (!cap) return false;
        const kind = cap.weapon2.changeKind;
        const matchKind = selectedPs2ChangeKinds.some((want) =>
          want === "add_new"
            ? kind === "add_new" || kind === "both"
            : kind === "boost_existing" || kind === "both"
        );
        if (!matchKind) return false;
      }
      if (selectedPs2Stats.length > 0) {
        if (!cap || !selectedPs2Stats.every((stat) => cap.weapon2.allAffectedStats.includes(stat))) {
          return false;
        }
      }
      if (filterGearNsPlusOnly && !cap?.gearNs.hasUpgrade) {
        return false;
      }

      if (parsedQ.length > 0) {
        const exCost = st.skills.ex?.cost?.[4] ?? st.skills.ex?.cost?.[0] ?? 0;
        const slotEffectsText = (slotKey: SkillSlotKey) => {
          const s = cap?.slots[slotKey];
          if (!s) return "";
          return [
            ...s.targets.map((t) => TARGET_OPTIONS.find((o) => o.key === t)?.label || t),
            ...s.effects.flatMap((e) => [
              SKILL_EFFECT_META[e].label,
              ...SKILL_EFFECT_META[e].aliases,
            ]),
          ].join(" ");
        };
        const rawSkillText = [
          st.skills.ex?.name || "",
          st.skills.ex?.desc || "",
          st.skills.normal?.name || "",
          st.skills.normal?.desc || "",
          st.skills.gearNormal?.name || "",
          st.skills.gearNormal?.desc || "",
          st.skills.passive?.name || "",
          st.skills.passive?.desc || "",
          st.skills.weaponPassive?.name || "",
          st.skills.weaponPassive?.desc || "",
          st.skills.sub?.name || "",
          st.skills.sub?.desc || "",
          ...(cap?.searchKeywords || []),
        ].join(" ");
        const weaponTransitionText = cap?.weapon3.transition
          ? `${cap.weapon3.transition} ${cap.weapon3.transition.replace("→", "->")} ${cap.weapon3.terrainJa}${cap.weapon3.transition} ${cap.weapon3.terrainJa}+${cap.weapon3.delta}`
          : "";
        const ps2Text = [
          ...(cap?.weapon2.addedStats || []).map((x) => `新規:${x} ${x}`),
          ...(cap?.weapon2.boostedStats || []).map((x) => `強化:${x} ${x}`),
        ].join(" ");

        const ok = matchesParsedQuery(parsedQ, {
          text: [
            st.name,
            st.rawName,
            st.baseName,
            st.fullName,
            st.fullRuby,
            st.familyNameRuby,
            st.personalNameRuby,
            katakanaToHiragana(st.personalName || ""),
            `${st.familyNameRuby || ""}${katakanaToHiragana(st.personalName || "")}`,
            st.school,
            st.schoolLong,
            st.club,
            st.tacticRole,
            st.squadType,
            st.bulletType,
            st.armorType,
            st.weaponType,
            st.availability,
            st.cv,
            st.illustrator,
            st.designer,
            st.hobby,
            st.birthday,
            st.heightMetric,
            st.characterAge,
            st.schoolYear,
            st.equipment.join(" "),
            st.searchTags.join(" "),
            st.weapon?.name || "",
            st.gear?.name || "",
            rawSkillText,
            weaponTransitionText,
            ps2Text,
            ...((st as { hardStages?: string[]; shops?: string[] }).hardStages || []),
            ...((st as { hardStages?: string[]; shops?: string[] }).shops || []),
            (st as { hardStages?: string[] }).hardStages?.length ? "ハード報酬 hard" : "",
          ].join(" "),
          fields: {
            id: st.id,
            name: st.name,
            名前: st.name,
            school: st.school,
            学園: st.school,
            club: st.club,
            部活: st.club,
            cv: st.cv,
            声優: st.cv,
            illustrator: st.illustrator,
            絵師: st.illustrator,
            イラストレーター: st.illustrator,
            height: st.heightCm ?? 0,
            身長: st.heightCm ?? 0,
            age: st.ageNum ?? 0,
            年齢: st.ageNum ?? 0,
            grade: st.schoolYear,
            学年: st.schoolYear,
            alt: st.altCount,
            衣装: st.altCount,
            衣装数: st.altCount,
            star: st.starGrade,
            レア: st.starGrade,
            星: st.starGrade,
            role: st.tacticRole,
            役割: st.tacticRole,
            squad: st.squadType,
            部隊: st.squadType,
            pos: st.position,
            ポジション: st.position,
            atk: st.bulletType,
            攻撃: st.bulletType,
            属性: st.bulletType,
            def: st.armorType,
            防御: st.armorType,
            装甲: st.armorType,
            weapon: st.weaponType,
            武器: st.weaponType,
            銃: st.weaponType,
            equip: st.equipment,
            装備: st.equipment,
            oopart: (st.ooparts || []).map((id) => OOPART_NAME_BY_ID.get(id) || ""),
            オーパーツ: (st.ooparts || []).map((id) => OOPART_NAME_BY_ID.get(id) || ""),
            gear: st.hasGear ? "あり" : "なし",
            愛用品: st.hasGear ? "あり" : "なし",
            cost: exCost,
            コスト: exCost,
            birthday: st.birthdayShort,
            誕生日: st.birthday,
            hobby: st.hobby,
            趣味: st.hobby,
            ex: `${slotEffectsText("ex")} ${st.skills.ex?.desc || ""}`,
            ns: `${slotEffectsText("normal")} ${st.skills.normal?.desc || ""} ${st.skills.gearNormal?.desc || ""}`,
            ps: `${slotEffectsText("passive")} ${st.skills.passive?.desc || ""} ${st.skills.weaponPassive?.desc || ""}`,
            ss: `${slotEffectsText("sub")} ${st.skills.sub?.desc || ""}`,
            skill: rawSkillText,
            スキル: rawSkillText,
            対象: (cap?.allTargets || []).map((t) => TARGET_OPTIONS.find((o) => o.key === t)?.label || t),
            target: (cap?.allTargets || []).map((t) => TARGET_OPTIONS.find((o) => o.key === t)?.label || t),
            タグ: cap?.allEffects.flatMap((e) => [SKILL_EFFECT_META[e].label, ...SKILL_EFFECT_META[e].aliases]) || [],
            tag: cap?.allEffects.flatMap((e) => [SKILL_EFFECT_META[e].label, ...SKILL_EFFECT_META[e].aliases]) || [],
            効果: cap?.allEffects.flatMap((e) => [SKILL_EFFECT_META[e].label, ...SKILL_EFFECT_META[e].aliases]) || [],
            性能: cap?.allEffects.flatMap((e) => [SKILL_EFFECT_META[e].label, ...SKILL_EFFECT_META[e].aliases]) || [],
            戦地変化: weaponTransitionText,
            適性変化: weaponTransitionText,
            固有変化: weaponTransitionText,
            固有2: ps2Text,
            ps2: ps2Text,
            "ps+": ps2Text,
          },
        });
        if (!ok) return false;
      }

      return true;
    });

    let finalList = list;
    if (groupByBaseStudent) {
      const seenBase = new Set<string>();
      finalList = list.filter((st) => {
        if (seenBase.has(st.baseName)) return false;
        seenBase.add(st.baseName);
        return true;
      });
    }

    const dir = sortOrder === "asc" ? 1 : -1;
    finalList.sort((a, b) => {
      switch (sortBy) {
        case "name":
          return a.name.localeCompare(b.name, "ja") * dir;
        case "height": {
          const ha = a.heightCm ?? (sortOrder === "asc" ? 999 : -1);
          const hb = b.heightCm ?? (sortOrder === "asc" ? 999 : -1);
          return (ha - hb) * dir || a.defaultOrder - b.defaultOrder;
        }
        case "birthday":
          return (a.birthdaySortVal - b.birthdaySortVal) * dir || a.defaultOrder - b.defaultOrder;
        case "age": {
          const aa = a.ageNum ?? (sortOrder === "asc" ? 999 : -1);
          const ab = b.ageNum ?? (sortOrder === "asc" ? 999 : -1);
          return (aa - ab) * dir || a.defaultOrder - b.defaultOrder;
        }
        case "altCount":
          return (a.altCount - b.altCount) * dir || a.defaultOrder - b.defaultOrder;
        case "hp":
          return (getLv90Stat(a, "hp") - getLv90Stat(b, "hp")) * dir;
        case "attack":
          return (getLv90Stat(a, "attack") - getLv90Stat(b, "attack")) * dir;
        case "defense":
          return (getLv90Stat(a, "defense") - getLv90Stat(b, "defense")) * dir;
        case "heal":
          return (getLv90Stat(a, "heal") - getLv90Stat(b, "heal")) * dir;
        case "cost": {
          const ca = a.skills.ex?.cost?.[4] ?? a.skills.ex?.cost?.[0] ?? 99;
          const cb = b.skills.ex?.cost?.[4] ?? b.skills.ex?.cost?.[0] ?? 99;
          return (ca - cb) * dir || a.defaultOrder - b.defaultOrder;
        }
        case "default":
        default:
          return (a.defaultOrder - b.defaultOrder) * dir;
      }
    });

    return finalList;
  }, [
    deferredSearchQuery,
    selectedSchools,
    selectedClubs,
    selectedAltCounts,
    selectedSquadTypes,
    selectedRoles,
    selectedPositions,
    selectedBulletTypes,
    selectedArmorTypes,
    selectedWeaponTypes,
    selectedStars,
    selectedAvailabilities,
    selectedEquipments,
    selectedStreetGrades,
    selectedOutdoorGrades,
    selectedIndoorGrades,
    filterGear,
    filterCover,
    groupByBaseStudent,
    hideCostumeAlts,
    selectedOoparts,
    oopartMatchMode,
    selectedSkillSlots,
    selectedSkillTargets,
    selectedSkillEffects,
    skillMatchMode,
    selectedExCosts,
    selectedWeaponTerrains,
    selectedWeaponDeltas,
    selectedWeaponTransitions,
    selectedWeaponFinalStreet,
    selectedWeaponFinalOutdoor,
    selectedWeaponFinalIndoor,
    selectedPs2ChangeKinds,
    selectedPs2Stats,
    filterGearNsPlusOnly,
    studentCapabilitiesMap,
    sortBy,
    sortOrder,
    STUDENTS_CATALOG,
  ]);

  // Reset incremental batch count whenever filter/sort changes
  useEffect(() => {
    setListVisibleCount(36);
  }, [filteredStudents]);

  // Auto-load next batch of student cards when scrolling down the left roster
  useEffect(() => {
    const el = listSentinelRef.current;
    if (!el || listVisibleCount >= filteredStudents.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setListVisibleCount((prev) =>
            Math.min(prev + 36, filteredStudents.length)
          );
        }
      },
      { rootMargin: "400px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [listVisibleCount, filteredStudents.length]);

  // Unified clamped build state & calculated stats for selectedStudent
  const effectiveBuild = useMemo(() => {
    if (!selectedStudent) return buildState;
    return clampBuildForStudent(buildState, selectedStudent);
  }, [buildState, selectedStudent]);

  const calculatedStats = useMemo(() => {
    if (!selectedStudent) return null;
    return calculateStudentStats(selectedStudent, STUDENT_BY_ID, effectiveBuild);
  }, [selectedStudent, STUDENT_BY_ID, effectiveBuild]);

  const simulatorAlts = useMemo<StudentSimulatorAltInfo[]>(() => {
    if (!selectedStudent) return [];
    const ids = Array.from(
      new Set([selectedStudent.id, ...(selectedStudent.favorAlts || [])])
    );
    return ids
      .map((id) => {
        const st = STUDENT_BY_ID.get(id);
        if (!st) return null;
        const m = st.name.match(/（([^）]+)）/);
        return {
          id: st.id,
          name: st.name,
          costumeLabel: m ? m[1] : "通常",
        };
      })
      .filter((x): x is StudentSimulatorAltInfo => Boolean(x));
  }, [selectedStudent, STUDENT_BY_ID]);

  const rosterCardsGrid = useMemo(() => {
    return filteredStudents.slice(0, listVisibleCount).map((st) => {
      const isSelected = st.id === selectedStudent?.id;
      let metricBadge: string | null = null;
      if (sortBy === "height") metricBadge = st.heightMetric;
      else if (sortBy === "birthday") metricBadge = st.birthday;
      else if (sortBy === "age") metricBadge = st.characterAge;
      else if (sortBy === "altCount") metricBadge = `別衣装:${st.altCount}`;
      else if (sortBy === "attack") metricBadge = `ATK:${getLv90Stat(st, "attack")}`;
      else if (sortBy === "hp") metricBadge = `HP:${getLv90Stat(st, "hp")}`;
      else if (sortBy === "defense") metricBadge = `DEF:${getLv90Stat(st, "defense")}`;
      else if (sortBy === "heal") metricBadge = `治癒:${getLv90Stat(st, "heal")}`;
      else if (sortBy === "cost") {
        const c = st.skills.ex?.cost?.[4] ?? st.skills.ex?.cost?.[0] ?? "-";
        metricBadge = `COST:${c}`;
      }

      return (
        <button
          key={st.id}
          type="button"
          onClick={() => {
            setSelectedStudentId(st.id);
            setMobileView("detail");
            if (typeof window !== "undefined" && window.innerWidth < 1024) {
              window.scrollTo({ top: 0, behavior: "smooth" });
            }
          }}
          className={`ba-card-contain group relative flex flex-col rounded-xl overflow-hidden border text-left transition-all cursor-pointer ${
            isSelected
              ? "border-[#00aeef] ring-2 ring-[#00aeef]/60 bg-sky-50/70 shadow-md -translate-y-0.5"
              : "border-slate-200/90 bg-white hover:border-[#00aeef] hover:shadow-md hover:-translate-y-0.5"
          }`}
        >
          {/* Fast Lightweight WebP Roster Thumbnail */}
          <div className="relative aspect-[16/15] w-full bg-slate-100 overflow-hidden shrink-0">
            <img
              src={getStudentCollectionThumbUrl(st.id)}
              alt={st.name}
              loading="lazy"
              decoding="async"
              onError={(e) => {
                const img = e.currentTarget as HTMLImageElement;
                const coll = getStudentCollectionR2Url(st.id);
                const iconFb = toR2AssetUrl(
                  `https://schaledb.com/images/student/icon/${st.id}.webp`
                );
                if (
                  img.src.includes("/thumbs/") ||
                  img.src.includes("wsrv.nl")
                ) {
                  img.src = coll;
                } else if (img.src !== iconFb) {
                  img.src = iconFb;
                }
              }}
              className={`w-full h-full object-cover transition-transform duration-300 ${
                ROSTER_PORTRAIT_CLASS[st.id] ||
                "object-[50%_15%] group-hover:scale-105"
              }`}
            />

            {!simpleCardMode && (
              <>
                {/* Top-left Official Role / Attack / Defense Icon Badges */}
                <div className="absolute top-1 left-1 flex items-center gap-0.5">
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center shadow ${
                      st.squadType === "STRIKER" ? "bg-[#d92626]" : "bg-[#0073e6]"
                    }`}
                    title={`${st.squadType} / ${st.tacticRole}`}
                  >
                    <img
                      src={getRoleIconUrl(st.tacticRoleCode)}
                      alt={st.tacticRole}
                      loading="lazy"
                      decoding="async"
                      className="w-3.5 h-3.5 object-contain"
                    />
                  </span>
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center shadow ${
                      BULLET_BG_HEX[st.bulletType] || "bg-slate-700"
                    }`}
                    title={`攻撃: ${st.bulletType}`}
                  >
                    <img
                      src={toR2AssetUrl("https://schaledb.com/images/ui/Type_Attack.png")}
                      alt={st.bulletType}
                      loading="lazy"
                      decoding="async"
                      className="w-3 h-3 object-contain"
                    />
                  </span>
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center shadow ${
                      ARMOR_BG_HEX[st.armorType] || "bg-slate-600"
                    }`}
                    title={`防御: ${st.armorType}`}
                  >
                    <img
                      src={toR2AssetUrl("https://schaledb.com/images/ui/Type_Defense.png")}
                      alt={st.armorType}
                      loading="lazy"
                      decoding="async"
                      className="w-3 h-3 object-contain"
                    />
                  </span>
                </div>

                {/* Top-right Official School Emblem Badge */}
                <span
                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-900/65 backdrop-blur-xs flex items-center justify-center shadow"
                  title={st.schoolLong}
                >
                  <img
                    src={getSchoolIconUrl(st.schoolCode)}
                    alt={st.school}
                    loading="lazy"
                    decoding="async"
                    className="w-3.5 h-3.5 object-contain"
                  />
                </span>

                {/* Bottom Star & Weapon Pill */}
                <div className="absolute bottom-1 inset-x-1.5 flex items-center justify-between text-[10px] pointer-events-none">
                  <span className="text-amber-300 font-black tracking-tighter drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                    {"★".repeat(st.starGrade)}
                  </span>
                  <span className="text-white font-black italic bg-slate-900/75 px-1 rounded text-[9px] shadow-xs">
                    {st.weaponType}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Student Name & Meta */}
          <div className="p-1.5 flex flex-col gap-0.5 bg-white border-t-2 border-t-[#00aeef]/40">
            <div className="text-[11px] sm:text-xs font-black text-slate-800 truncate leading-snug">
              {st.name}
            </div>
            {!simpleCardMode && (
              <div className="flex items-center justify-between gap-1 text-[9px] text-slate-500 truncate">
                <span className="truncate">{st.school}</span>
                {st.availability !== "恒常" && st.availability !== "アーカイブ募集" && (
                  <span className="px-1 rounded bg-amber-100 text-amber-800 font-bold shrink-0">
                    {st.availability.replace("イベント", "").replace("限定", "") || "限定"}
                  </span>
                )}
              </div>
            )}
            {metricBadge && (
              <div className="mt-0.5 px-1.5 py-0.5 rounded bg-sky-100/80 text-sky-800 text-[9px] font-bold text-center truncate">
                {metricBadge}
              </div>
            )}
          </div>
        </button>
      );
    });
  }, [filteredStudents, listVisibleCount, selectedStudent?.id, simpleCardMode, sortBy]);

  // Standing Sprite & Static Memorial Lobby Pan/Zoom Handlers (Mobile Pinch + 1-finger Drag + PC Wheel)
  // Callback ref that attaches non-passive wheel & touchmove listeners so zooming the image never scrolls/zooms the page
  const boundViewerNodesRef = useRef<WeakSet<HTMLElement>>(new WeakSet());
  const bindViewerPreventPageZoom = React.useCallback((el: HTMLDivElement | null) => {
    if (!el || boundViewerNodesRef.current.has(el)) return;
    boundViewerNodesRef.current.add(el);
    const onWheelNative = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setViewerScale((prev) => Math.min(Math.max(Number((prev + delta).toFixed(2)), 0.25), 4.0));
    };
    const onTouchMoveNative = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest("[data-allow-scroll='true']") && e.touches.length === 1) {
        return;
      }
      if (e.touches.length >= 1) {
        e.preventDefault();
      }
    };
    el.addEventListener("wheel", onWheelNative, { passive: false });
    el.addEventListener("touchmove", onTouchMoveNative, { passive: false });
  }, []);

  // Mouse-only pointer handlers (Touch is handled purely via TouchEvents below to avoid setPointerCapture vs Pinch conflicts)
  const handleViewerPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    viewerGestureRef.current = {
      ...viewerGestureRef.current,
      mode: "pan",
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: viewerOffsetRef.current.x,
      origY: viewerOffsetRef.current.y,
    };
  };

  const handleViewerPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    const g = viewerGestureRef.current;
    if (g.mode !== "pan" || g.pointerId !== e.pointerId) return;
    setViewerOffset({
      x: g.origX + (e.clientX - g.startX),
      y: g.origY + (e.clientY - g.startY),
    });
  };

  const handleViewerPointerUp = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    if (viewerGestureRef.current.pointerId === e.pointerId) {
      viewerGestureRef.current.mode = "none";
      viewerGestureRef.current.pointerId = null;
    }
  };

  // Mobile Touch Handlers (1-finger Pan + 2-finger Pinch-Zoom & 2-finger Pan with seamless 2->1 finger transition)
  const handleViewerTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length >= 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const midX = (t1.clientX + t2.clientX) / 2;
      const midY = (t1.clientY + t2.clientY) / 2;
      viewerGestureRef.current = {
        ...viewerGestureRef.current,
        mode: "pinch",
        pointerId: null,
        initialPinchDist: Math.max(dist, 10),
        initialPinchScale: viewerScaleRef.current,
        initialPinchMidX: midX,
        initialPinchMidY: midY,
        origX: viewerOffsetRef.current.x,
        origY: viewerOffsetRef.current.y,
      };
    } else if (e.touches.length === 1) {
      const t1 = e.touches[0];
      viewerGestureRef.current = {
        ...viewerGestureRef.current,
        mode: "pan",
        pointerId: null,
        startX: t1.clientX,
        startY: t1.clientY,
        origX: viewerOffsetRef.current.x,
        origY: viewerOffsetRef.current.y,
      };
    }
  };

  const handleViewerTouchMove = (e: React.TouchEvent) => {
    const g = viewerGestureRef.current;
    if (g.mode === "pinch" && e.touches.length >= 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const midX = (t1.clientX + t2.clientX) / 2;
      const midY = (t1.clientY + t2.clientY) / 2;
      const newScale = Math.min(
        Math.max(Number(((dist / g.initialPinchDist) * g.initialPinchScale).toFixed(2)), 0.25),
        4.0
      );
      setViewerScale(newScale);
      setViewerOffset({
        x: g.origX + (midX - g.initialPinchMidX),
        y: g.origY + (midY - g.initialPinchMidY),
      });
    } else if (g.mode === "pan" && e.touches.length === 1) {
      const t1 = e.touches[0];
      setViewerOffset({
        x: g.origX + (t1.clientX - g.startX),
        y: g.origY + (t1.clientY - g.startY),
      });
    }
  };

  const handleViewerTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      // Smoothly re-anchor 1-finger pan when lifting one finger after a 2-finger pinch
      const t1 = e.touches[0];
      viewerGestureRef.current = {
        ...viewerGestureRef.current,
        mode: "pan",
        pointerId: null,
        startX: t1.clientX,
        startY: t1.clientY,
        origX: viewerOffsetRef.current.x,
        origY: viewerOffsetRef.current.y,
      };
    } else if (e.touches.length === 0) {
      viewerGestureRef.current.mode = "none";
      viewerGestureRef.current.pointerId = null;
    }
  };

  const handleViewerZoomStep = (delta: number) => {
    setViewerScale((prev) => Math.min(Math.max(Number((prev + delta).toFixed(2)), 0.25), 4.0));
  };

  const handleViewerReset = () => {
    setViewerScale(1.0);
    setViewerOffset({ x: 0, y: 0 });
  };

  if (!selectedStudent) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f3f7fa] text-slate-600">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-sky-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium">読み込み中...</p>
        </div>
      </div>
    );
  }

  const spriteImageUrl = getWikiFileUrl(
    `${selectedStudent.spritePrefix}${selectedStudent.spriteSep}${selectedExpr}.png`
  );
  const spriteFallbackUrl = toR2AssetUrl(
    `https://schaledb.com/images/student/portrait/${selectedStudent.id}.webp`
  );
  const lobbyImageUrl = toR2AssetUrl(
    `https://schaledb.com/images/student/lobby/${selectedStudent.id}.webp`
  );
  const bgImageUrl = selectedStudent.wikiBgFile
    ? getWikiFileUrl(selectedStudent.wikiBgFile)
    : selectedStudent.collectionBG
    ? toR2AssetUrl(
        `https://schaledb.com/images/background/${selectedStudent.collectionBG}.jpg`
      )
    : toR2AssetUrl(
        "https://schaledb.com/images/background/BG_CraftChamber_Night.jpg"
      );

  const currentVoices = voicesMap[String(selectedStudent.id)] || {};
  const activeVoiceList: VoiceEntry[] = currentVoices[voiceCategory] || [];
  const sdModelInfo = getSdModelInfo(selectedStudent.id);

  const currentFilteredIndex = filteredStudents.findIndex((s) => s.id === selectedStudent.id);
  const handleStepStudent = (dir: -1 | 1) => {
    if (filteredStudents.length === 0) return;
    const baseIdx = currentFilteredIndex >= 0 ? currentFilteredIndex : 0;
    const nextIdx = (baseIdx + dir + filteredStudents.length) % filteredStudents.length;
    setSelectedStudentId(filteredStudents[nextIdx].id);
  };

  // Showcase View Component (reused in Detail Right Column & Fullscreen Theater Modal)
  const renderShowcaseContent = (isTheater: boolean) => (
    <div
      className={`relative w-full overflow-hidden bg-slate-900 select-none ${
        isTheater
          ? "h-full rounded-2xl"
          : visualMode === "sd3d"
          ? "h-[26rem] sm:h-[31rem] lg:h-[34rem] rounded-xl border border-slate-200/80 shadow-inner"
          : "h-[22rem] sm:h-[27rem] lg:h-[30.5rem] rounded-xl border border-slate-200/80 shadow-inner"
      }`}
    >
      {/* Mode 1: Standing Sprite Expression Viewer (with Mobile Pinch-Zoom & PC Wheel/Drag) */}
      {visualMode === "sprite" && (
        <div
          ref={bindViewerPreventPageZoom}
          className="relative w-full h-full flex items-center justify-center overflow-hidden touch-none overscroll-none cursor-grab active:cursor-grabbing"
          onPointerDown={handleViewerPointerDown}
          onPointerMove={handleViewerPointerMove}
          onPointerUp={handleViewerPointerUp}
          onPointerCancel={handleViewerPointerUp}
          onTouchStart={handleViewerTouchStart}
          onTouchMove={handleViewerTouchMove}
          onTouchEnd={handleViewerTouchEnd}
        >
          {showSpriteBg ? (
            <img
              src={bgImageUrl}
              alt=""
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover opacity-85 transition-opacity duration-300 pointer-events-none"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = toR2AssetUrl(
                  "https://schaledb.com/images/background/BG_CraftChamber_Night.jpg"
                );
              }}
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 pointer-events-none" />
          )}

          {/* Zoomable & Pannable Full-body Standing Sprite */}
          <div
            className="relative z-10 w-full h-full flex items-center justify-center pointer-events-none"
            style={{
              transform: `translate(${viewerOffset.x}px, ${viewerOffset.y}px) scale(${viewerScale})`,
              transformOrigin: "center center",
            }}
          >
            <img
              key={`${selectedStudent.id}-${selectedExpr}`}
              src={spriteImageUrl}
              alt={`${selectedStudent.name} (${selectedExpr})`}
              draggable={false}
              className="h-[94%] w-auto object-contain"
              onError={(e) => {
                const img = e.currentTarget as HTMLImageElement;
                if (img.src !== spriteFallbackUrl) {
                  img.src = spriteFallbackUrl;
                }
              }}
            />
          </div>

          {/* Top-left Background Toggle + Zoom Controls */}
          <div
            className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1.5"
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowSpriteBg((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shadow-md backdrop-blur-md transition cursor-pointer ${
                showSpriteBg
                  ? "bg-sky-500/90 text-white hover:bg-sky-600"
                  : "bg-slate-800/85 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <ImageIcon className="w-3 h-3" />
              背景 {showSpriteBg ? "ON" : "OFF"}
            </button>

            <div className="inline-flex items-center bg-slate-950/80 backdrop-blur-md rounded-full border border-white/15 shadow-md overflow-hidden">
              <button
                type="button"
                onClick={() => handleViewerZoomStep(-0.2)}
                className="px-2 py-1 text-slate-200 hover:text-white hover:bg-white/10 transition cursor-pointer"
                title="縮小"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleViewerReset}
                className="px-2 py-1 text-[10px] font-bold text-sky-300 hover:text-white transition cursor-pointer"
                title="位置・ズームをリセット"
              >
                {Math.round(viewerScale * 100)}%
              </button>
              <button
                type="button"
                onClick={() => handleViewerZoomStep(0.2)}
                className="px-2 py-1 text-slate-200 hover:text-white hover:bg-white/10 transition cursor-pointer"
                title="拡大"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Bottom Expression Differential Selector Bar */}
          {(() => {
            const normalExprs = selectedStudent.expressions.filter((e) => !isS2Expression(e));
            const s2Exprs = selectedStudent.expressions.filter(isS2Expression);
            const hasS2 = s2Exprs.length > 0 && normalExprs.length > 0;
            const isS2Active = isS2Expression(selectedExpr);
            const visibleExprs = hasS2
              ? isS2Active
                ? s2Exprs
                : normalExprs
              : selectedStudent.expressions;
            const poseLabels = S2_POSE_LABELS[selectedStudent.name] || {
              normal: "通常",
              s2: "S2差分",
            };

            const switchPoseGroup = (targetS2: boolean) => {
              const list = targetS2 ? s2Exprs : normalExprs;
              if (list.length === 0) return;
              const currentBase = extractBaseExprNumber(selectedExpr);
              const match = list.find((e) => extractBaseExprNumber(e) === currentBase);
              setSelectedExpr(match || list[0]);
            };

            return (
              <div
                data-allow-scroll="true"
                className="absolute bottom-2.5 left-2.5 right-2.5 z-20 flex flex-col gap-1.5"
                onPointerDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
              >
                {hasS2 && (
                  <div className="flex items-center gap-1.5 self-start px-2 py-1 rounded-xl bg-slate-950/75 backdrop-blur-md border border-white/15">
                    <span className="text-[10px] font-bold text-sky-300 pr-1.5 border-r border-white/15">
                      ポーズ切替
                    </span>
                    <button
                      type="button"
                      onClick={() => switchPoseGroup(false)}
                      className={`px-2.5 py-0.5 rounded-lg text-[11px] font-black transition cursor-pointer ${
                        !isS2Active
                          ? "bg-[#00aeef] text-white shadow-sm"
                          : "bg-white/10 text-slate-300 hover:bg-white/20"
                      }`}
                    >
                      {poseLabels.normal} ({normalExprs.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => switchPoseGroup(true)}
                      className={`px-2.5 py-0.5 rounded-lg text-[11px] font-black transition cursor-pointer ${
                        isS2Active
                          ? "bg-pink-500 text-white shadow-sm"
                          : "bg-white/10 text-slate-300 hover:bg-white/20"
                      }`}
                    >
                      {poseLabels.s2} ({s2Exprs.length})
                    </button>
                  </div>
                )}

                {editingExprLabel && (
                  <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950/90 backdrop-blur-md border border-sky-400/50 text-white shadow-lg">
                    <span className="text-[10.5px] font-black text-sky-300">
                      [{selectedExpr}] ラベル上書き:
                    </span>
                    <input
                      type="text"
                      value={exprLabelDraft}
                      onChange={(e) => setExprLabelDraft(e.target.value)}
                      placeholder="例: 照れ / ジト目 / 微笑"
                      className="px-2 py-0.5 rounded-lg bg-slate-900 border border-white/20 text-[11px] text-white outline-none focus:border-sky-400 w-36 sm:w-44"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const updated = setLocalExpressionOverride(
                          selectedStudent.name,
                          selectedExpr,
                          exprLabelDraft
                        );
                        setLocalExprOverrides(updated);
                        setEditingExprLabel(false);
                      }}
                      className="px-2 py-0.5 rounded-lg bg-[#00aeef] hover:bg-[#0095cf] text-white text-[10.5px] font-bold transition cursor-pointer"
                    >
                      保存
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const updated = setLocalExpressionOverride(
                          selectedStudent.name,
                          selectedExpr,
                          ""
                        );
                        setLocalExprOverrides(updated);
                        setExprLabelDraft("");
                      }}
                      className="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-rose-500/80 text-slate-200 text-[10.5px] font-bold transition cursor-pointer"
                    >
                      リセット
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const json = JSON.stringify(
                          mergeExpressionOverridesForExport(localExprOverrides),
                          null,
                          2
                        );
                        if (typeof navigator !== "undefined" && navigator.clipboard) {
                          void navigator.clipboard.writeText(json);
                          setCopiedExprJson(true);
                          setTimeout(() => setCopiedExprJson(false), 1800);
                        }
                      }}
                      className="ml-auto px-2 py-0.5 rounded-lg bg-emerald-600/85 hover:bg-emerald-500 text-white text-[10px] font-bold transition cursor-pointer"
                      title="studentExpressionOverrides.json 用のJSONをコピー"
                    >
                      {copiedExprJson ? "JSONコピー済!" : "JSONコピー"}
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-1.5 overflow-x-auto py-1.5 px-2.5 rounded-xl bg-slate-950/70 backdrop-blur-md border border-white/15 scrollbar-thin">
                  <div className="shrink-0 flex items-center gap-1 pr-2 border-r border-white/15">
                    <span className="text-[10px] font-bold text-amber-300 flex items-center gap-1">
                      <Smile className="w-3.5 h-3.5" />
                      表情 ({visibleExprs.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setExprThumbMode((v) => !v)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition cursor-pointer ${
                        exprThumbMode
                          ? "bg-amber-400 text-slate-950"
                          : "bg-white/10 text-slate-300 hover:bg-white/20"
                      }`}
                      title="表情を顔サムネイルで一覧表示"
                    >
                      顔サムネ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExprLabelDraft(
                          localExprOverrides[selectedStudent.name]?.[selectedExpr] || ""
                        );
                        setEditingExprLabel((v) => !v);
                      }}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition cursor-pointer ${
                        editingExprLabel
                          ? "bg-sky-400 text-slate-950"
                          : "bg-white/10 text-slate-300 hover:bg-white/20"
                      }`}
                      title="選択中の表情ラベルを手動補正"
                    >
                      ラベル編集
                    </button>
                  </div>
                  {visibleExprs.map((expr) => {
                    const isSelected = selectedExpr === expr;
                    const label = formatExpressionButtonLabel(
                      selectedStudent.name,
                      expr,
                      localExprOverrides
                    );
                    const exprThumb = getFastThumbUrl(
                      getWikiFileUrl(
                        `${selectedStudent.spritePrefix}${selectedStudent.spriteSep}${expr}.png`
                      ),
                      160,
                      65
                    );
                    return (
                      <button
                        key={expr}
                        type="button"
                        onClick={() => {
                          setSelectedExpr(expr);
                          if (editingExprLabel) {
                            setExprLabelDraft(
                              localExprOverrides[selectedStudent.name]?.[expr] || ""
                            );
                          }
                        }}
                        className={`shrink-0 transition cursor-pointer ${
                          exprThumbMode
                            ? `flex flex-col items-center p-1 rounded-xl border ${
                                isSelected
                                  ? "bg-amber-500 text-slate-950 border-amber-300 shadow-sm"
                                  : "bg-slate-900/90 text-slate-200 border-white/15 hover:border-sky-400"
                              }`
                            : `px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                                isSelected
                                  ? "bg-amber-500 text-slate-950 shadow-sm"
                                  : "bg-white/10 text-slate-200 hover:bg-white/20"
                              }`
                        }`}
                      >
                        {exprThumbMode ? (
                          <>
                            <div className="w-11 h-11 rounded-lg overflow-hidden bg-slate-800">
                              <img
                                src={exprThumb}
                                alt={label}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover object-top scale-150"
                              />
                            </div>
                            <span className="mt-0.5 max-w-[56px] truncate text-[9.5px] font-bold">
                              {label}
                            </span>
                          </>
                        ) : (
                          label
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Mode 2: Animated Interactive Memorial Lobby (Spine WebGL with Head-Patting, Gaze Tracking & Tap Talk) */}
      {visualMode === "spine" && (
        <div className="w-full h-full">
          {selectedStudent.spineHomeId ? (
            <SpineMemorialPlayer
              spineHomeId={selectedStudent.spineHomeId}
              studentName={selectedStudent.name}
              fallbackLobbyImageUrl={lobbyImageUrl}
            />
          ) : (
            <div
              ref={bindViewerPreventPageZoom}
              className="relative w-full h-full flex items-center justify-center touch-none overscroll-none cursor-grab active:cursor-grabbing"
              onPointerDown={handleViewerPointerDown}
              onPointerMove={handleViewerPointerMove}
              onPointerUp={handleViewerPointerUp}
              onPointerCancel={handleViewerPointerUp}
              onTouchStart={handleViewerTouchStart}
              onTouchMove={handleViewerTouchMove}
              onTouchEnd={handleViewerTouchEnd}
            >
              <img
                src={lobbyImageUrl}
                alt={`${selectedStudent.name} メモロビ`}
                draggable={false}
                className="w-full h-full object-cover pointer-events-none"
                style={{
                  transform: `translate(${viewerOffset.x}px, ${viewerOffset.y}px) scale(${viewerScale})`,
                  transformOrigin: "center center",
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* Mode 3: Interactive 3D SD Chibi Model Viewer (Three.js + Cafe/Combat Animations) */}
      {visualMode === "sd3d" && (
        <div className="w-full h-full">
          {sdModelInfo ? (
            <SdModelViewer
              studentId={selectedStudent.id}
              studentName={selectedStudent.name}
              modelFile={sdModelInfo.file}
              sizeKB={sdModelInfo.sizeKB}
              compact={!isTheater}
              showPopoutLink={true}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-slate-950 text-slate-300 px-6 text-center gap-3">
              <Box className="w-9 h-9 text-sky-400/80" />
              <div className="space-y-1">
                <p className="text-xs sm:text-sm font-black text-white">
                  {selectedStudent.name} のSD 3Dモデルはまだ未登録です
                </p>
                <p className="text-[11px] text-slate-400">
                  全281名の SD 3D モデルに対応済みです（一部環境で未読込の場合は再読み込みをお試しください）。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVisualMode("sprite")}
                className="px-3.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold transition cursor-pointer"
              >
                立ち絵・表情へ戻る
              </button>
            </div>
          )}
        </div>
      )}

      {/* Top-right Mode Switcher + BGM Button + Theater Expand Button */}
      <div
        className="absolute top-3 right-3 z-30 flex flex-wrap items-center justify-end gap-1.5"
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
      >
        <div className="inline-flex items-center bg-slate-950/75 backdrop-blur-md p-0.5 rounded-xl border border-white/15 shadow-lg">
          <button
            type="button"
            onClick={() => setVisualMode("sprite")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
              visualMode === "sprite"
                ? "bg-sky-500 text-white shadow-sm"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <Smile className="w-3.5 h-3.5" />
            立ち絵・表情
          </button>
          <button
            type="button"
            onClick={() => setVisualMode("spine")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
              visualMode === "spine"
                ? "bg-pink-500 text-white shadow-sm"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            メモロビ
          </button>
          <button
            type="button"
            onClick={() => setVisualMode("sd3d")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
              visualMode === "sd3d"
                ? "bg-emerald-500 text-white shadow-sm"
                : "text-slate-300 hover:text-white"
            }`}
            title={
              sdModelInfo
                ? "カフェ・戦闘SD 3Dモデルを再生"
                : "SD 3Dモデル（この生徒は未登録）"
            }
          >
            <Box className="w-3.5 h-3.5" />
            SD 3D
          </button>
        </div>

        {/* Memorial Lobby BGM Player Button (メモロビ専用) */}
        {visualMode === "spine" && selectedStudent.memoryLobbyBGM && (
          <button
            type="button"
            onClick={handleToggleMemoryBgm}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold shadow-lg backdrop-blur-md border transition cursor-pointer ${
              playingBgm
                ? "bg-amber-500 text-slate-950 border-amber-300 animate-pulse"
                : "bg-slate-950/75 text-amber-200 border-white/15 hover:bg-slate-900"
            }`}
            title={`メモロビBGM: ${selectedStudent.memoryLobbyBGM.title}`}
          >
            <Music className="w-3.5 h-3.5" />
            <span className="max-w-[110px] truncate">{selectedStudent.memoryLobbyBGM.title}</span>
          </button>
        )}

        {/* Expand / Collapse Grand Theater Mode */}
        <button
          type="button"
          onClick={() => setShowTheaterModal(!isTheater)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-950/80 hover:bg-sky-600 text-white text-[11px] font-bold border border-white/20 shadow-lg backdrop-blur-md transition cursor-pointer"
          title={isTheater ? "大画面シアターを閉じる" : "大画面シアターモードで堂々と表示"}
        >
          {isTheater ? (
            <>
              <Minimize2 className="w-3.5 h-3.5" />
              閉じる
            </>
          ) : (
            <>
              <Maximize2 className="w-3.5 h-3.5" />
              大画面シアター
            </>
          )}
        </button>
      </div>

      {/* In-Game Style Prev / Next Student Edge Arrows (when in normal Detail Stage) */}
      {!isTheater && filteredStudents.length > 1 && (
        <>
          <button
            type="button"
            onClick={() => handleStepStudent(-1)}
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-8 h-14 rounded-r-xl bg-slate-950/55 hover:bg-[#00aeef]/90 text-white/85 hover:text-white border border-white/15 flex items-center justify-center shadow-lg backdrop-blur-xs transition cursor-pointer"
            title="前の生徒へ切り替え"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => handleStepStudent(1)}
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-8 h-14 rounded-l-xl bg-slate-950/55 hover:bg-[#00aeef]/90 text-white/85 hover:text-white border border-white/15 flex items-center justify-center shadow-lg backdrop-blur-xs transition cursor-pointer"
            title="次の生徒へ切り替え"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      )}
    </div>
  );

  return (
    <div className="min-h-screen text-slate-800 flex flex-col">
      {/* Top Schale Terminal Navigation Bar */}
      <SchaleHeader
        activePage="students"
        extraRight={
          <Link
            href="/gallery"
            className="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-bold flex items-center gap-1.5 border border-sky-200/80 transition"
          >
            <ImageIcon className="w-3.5 h-3.5 text-[#00aeef]" />
            <span className="hidden sm:inline">ギャラリー</span>
          </Link>
        }
      />

      {/* Main 2-Column Layout: Left = Student Roster (lg:col-span-5), Right = Student Detail (lg:col-span-7) */}
      <main className="flex-1 max-w-[1680px] w-full mx-auto p-2.5 sm:p-5 pb-20 lg:pb-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* ===================================================================== */}
        {/* LEFT COLUMN (5 cols): STUDENT ROSTER (PCでは左側に常時表示・スマホは切替) */}
        {/* ===================================================================== */}
        <section
          className={`${
            mobileView === "detail" ? "hidden lg:flex" : "flex"
          } lg:col-span-5 bg-white rounded-2xl shadow-xs border-t-2 border-t-[#00aeef] border border-sky-200/80 flex-col lg:sticky lg:top-[4.25rem] lg:max-h-[calc(100vh-5.25rem)] overflow-hidden`}
        >
          {/* Schale Roster Control Bar */}
          <div className="p-3 sm:p-3.5 border-b border-sky-100 space-y-2.5 bg-sky-50/45">
            {/* Top Row: Roster Title + Count */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-lg bg-[#00aeef] text-xs font-black tracking-wide text-white shadow-2xs">
                  生徒一覧
                </span>
                <span className="text-xs font-black text-slate-700">
                  該当 <span className="text-[#0284c7] text-sm">{filteredStudents.length}</span> /{" "}
                  {STUDENTS_CATALOG.length} 人
                </span>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 text-[11px] font-black hover:bg-rose-500/25 transition cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    リセット
                  </button>
                )}
              </div>
            </div>

              {/* Second Row: Search Input + Clean Control Buttons */}
              <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="名前・スキル効果(例:ex:防御力down 戦地変化:C→B)..."
                    className="w-full pl-9 pr-16 py-2 rounded-full bg-white border border-slate-200/90 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00aeef] shadow-2xs"
                  />
                  <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowSearchHelp((v) => !v)}
                      className={`p-1 rounded-full transition cursor-pointer ${
                        showSearchHelp
                          ? "bg-sky-500 text-white"
                          : "text-slate-400 hover:text-sky-600 hover:bg-slate-100"
                      }`}
                      title="検索演算子の使い方"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Clean Control Buttons */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSimpleCardMode((v) => !v)}
                    className={`px-2.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                      simpleCardMode
                        ? "bg-[#00aeef] text-white border-[#00aeef] shadow-2xs"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                    title="カード上のアイコン・詳細情報を非表示にしてシンプル表示に切り替えます"
                  >
                    {simpleCardMode ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5 text-[#00aeef]" />
                    )}
                    <span>{simpleCardMode ? "シンプル中" : "情報減らす"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowFilterDrawer((v) => !v)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
                      showFilterDrawer || activeFilterCount > 0
                        ? "bg-[#2b6cb0] text-white border-[#2b6cb0] shadow-2xs"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>絞り込み</span>
                    {activeFilterCount > 0 && (
                      <span className="px-1.5 py-0.2 bg-white text-[#2b6cb0] rounded-full text-[10px] font-black">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>

                  {/* Sort Select */}
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className="px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#00aeef] cursor-pointer"
                  >
                    <option value="default">実装順</option>
                    <option value="name">五十音順</option>
                    <option value="altCount">衣装違い数順</option>
                    <option value="height">身長順</option>
                    <option value="birthday">誕生日順</option>
                    <option value="age">年齢順</option>
                    <option value="attack">攻撃力順 (Lv.90)</option>
                    <option value="hp">最大HP順 (Lv.90)</option>
                    <option value="defense">防御力順 (Lv.90)</option>
                    <option value="heal">治癒力順 (Lv.90)</option>
                    <option value="cost">EXコスト順</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setSortOrder((o) => (o === "asc" ? "desc" : "asc"))}
                    className="px-2.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 inline-flex items-center gap-1 transition cursor-pointer"
                    title="昇順・降順を切り替え"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5 text-[#00aeef]" />
                    {sortOrder === "asc" ? "昇順" : "降順"}
                  </button>
                </div>
              </div>

              {/* Search Operator Help Popover (with 1-click clickable query examples!) */}
              {showSearchHelp && (
                <div className="p-3 rounded-xl bg-slate-800 text-slate-100 text-[11px] space-y-2 shadow-lg">
                  <div className="flex items-center justify-between font-bold text-sky-300">
                    <span>検索演算子ガイド（スペースでAND、`OR`、`-除外`・例をクリックで入力）</span>
                    <button
                      type="button"
                      onClick={() => setShowSearchHelp(false)}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 text-slate-300">
                    {[
                      { q: "ex:防御力down", desc: "EXで敵防御デバフ" },
                      { q: "対象:味方 効果:会心ダメup", desc: "味方への会心ダメバフ" },
                      { q: "戦地変化:C→B", desc: "固有★3で適性C→B" },
                      { q: "戦地変化:D→B", desc: "固有★3で2段階(+2)" },
                      { q: "固有2:バフ効果持続力", desc: "PS+で追加/強化効果" },
                      { q: "学園:トリニティ 部活:シスターフッド", desc: "学園・部活指定" },
                      { q: "コスト<=3 攻撃:振動", desc: "コスト・攻撃属性" },
                      { q: "衣装>=2 愛用品:あり", desc: "衣装違い・愛用品" },
                      { q: "cv:小倉唯 OR 絵師:DoReMi", desc: "声優・絵師 OR検索" },
                    ].map((ex) => (
                      <button
                        key={ex.q}
                        type="button"
                        onClick={() => {
                          setSearchQuery(ex.q);
                          setShowSearchHelp(false);
                        }}
                        className="text-left px-2 py-1 rounded-lg bg-white/5 hover:bg-sky-500/20 border border-white/10 transition cursor-pointer flex flex-col"
                      >
                        <code className="text-amber-300 font-bold">{ex.q}</code>
                        <span className="text-[10px] text-slate-400">{ex.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Active Filter Chips Summary Strip */}
              {activeFilterCount > 0 && (
                <div className="flex flex-wrap items-center gap-1 pt-1">
                  {selectedSkillSlots.map((slot) => (
                    <button
                      key={`chip-slot-${slot}`}
                      type="button"
                      onClick={() => toggleItem(selectedSkillSlots, slot, setSelectedSkillSlots)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-600 text-white text-[10px] font-bold cursor-pointer hover:brightness-110"
                    >
                      <span>枠:{SKILL_SLOT_OPTIONS.find((o) => o.key === slot)?.shortLabel}</span>
                      <X className="w-2.5 h-2.5" />
                    </button>
                  ))}
                  {selectedSkillTargets.map((tgt) => (
                    <button
                      key={`chip-tgt-${tgt}`}
                      type="button"
                      onClick={() => toggleItem(selectedSkillTargets, tgt, setSelectedSkillTargets)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold cursor-pointer hover:brightness-110"
                    >
                      <span>対象:{TARGET_OPTIONS.find((o) => o.key === tgt)?.shortLabel}</span>
                      <X className="w-2.5 h-2.5" />
                    </button>
                  ))}
                  {selectedSkillEffects.map((eff) => (
                    <button
                      key={`chip-eff-${eff}`}
                      type="button"
                      onClick={() => toggleItem(selectedSkillEffects, eff, setSelectedSkillEffects)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold cursor-pointer hover:brightness-110"
                    >
                      <span>{SKILL_EFFECT_META[eff].label}</span>
                      <X className="w-2.5 h-2.5" />
                    </button>
                  ))}
                  {selectedExCosts.map((c) => (
                    <button
                      key={`chip-cost-${c}`}
                      type="button"
                      onClick={() => toggleItem(selectedExCosts, c, setSelectedExCosts)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 text-amber-300 text-[10px] font-bold cursor-pointer"
                    >
                      <span>EXコスト:{c}</span>
                      <X className="w-2.5 h-2.5" />
                    </button>
                  ))}
                  {selectedWeaponTransitions.map((tr) => (
                    <button
                      key={`chip-tr-${tr}`}
                      type="button"
                      onClick={() => toggleItem(selectedWeaponTransitions, tr, setSelectedWeaponTransitions)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-600 text-white text-[10px] font-bold cursor-pointer"
                    >
                      <span>適性:{tr}</span>
                      <X className="w-2.5 h-2.5" />
                    </button>
                  ))}
                  {selectedPs2Stats.map((st) => (
                    <button
                      key={`chip-ps2-${st}`}
                      type="button"
                      onClick={() => toggleItem(selectedPs2Stats, st, setSelectedPs2Stats)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-700 text-white text-[10px] font-bold cursor-pointer"
                    >
                      <span>固有★2:{st}</span>
                      <X className="w-2.5 h-2.5" />
                    </button>
                  ))}
                  {hideCostumeAlts && (
                    <button
                      type="button"
                      onClick={() => setHideCostumeAlts(false)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-700 text-white text-[10px] font-bold cursor-pointer hover:brightness-110"
                    >
                      <span>衣装違い非表示</span>
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                  {selectedOoparts.map((oid) => {
                    const oop = OOPART_CATALOG.find((o) => o.id === oid);
                    if (!oop) return null;
                    return (
                      <button
                        key={`chip-oop-${oid}`}
                        type="button"
                        onClick={() => toggleItem(selectedOoparts, oid, setSelectedOoparts)}
                        className="inline-flex items-center gap-1 pl-1 pr-2 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-bold cursor-pointer hover:brightness-110"
                      >
                        <img
                          src={getOopartIconUrl(oop.icon)}
                          alt=""
                          className="w-3.5 h-3.5 object-contain shrink-0"
                        />
                        <span>オーパーツ:{oop.name}</span>
                        <X className="w-2.5 h-2.5" />
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setShowFilterDrawer(true)}
                    className="px-2 py-0.5 rounded-full bg-sky-100 hover:bg-sky-200 text-[#0284c7] text-[10px] font-bold cursor-pointer"
                  >
                    + 条件を変更 ({activeFilterCount})
                  </button>
                </div>
              )}
          </div>

          {/* Student Cards Scrollable Left Roster Grid */}
          <div className="p-3 overflow-y-auto flex-1 scrollbar-thin">
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-4 gap-2">
              {rosterCardsGrid}

              {filteredStudents.length === 0 && (
                <div className="col-span-full py-16 text-center space-y-2 text-slate-400">
                  <Users className="w-8 h-8 mx-auto opacity-50" />
                  <p className="text-sm font-bold">条件に一致する生徒が見つかりませんでした</p>
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="px-3 py-1.5 rounded-lg bg-sky-50 text-sky-600 text-xs font-bold hover:bg-sky-100 cursor-pointer"
                  >
                    絞り込みをすべて解除
                  </button>
                </div>
              )}

              {listVisibleCount < filteredStudents.length && (
                <div
                  ref={listSentinelRef}
                  className="col-span-full py-3 flex justify-center text-[11px] font-bold text-slate-400"
                >
                  スクロールでさらに読み込み中...（残り{filteredStudents.length - listVisibleCount}名）
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ===================================================================== */}
        {/* RIGHT COLUMN (7 cols): STUDENT DETAIL VIEW (PCでは右側に常時表示)        */}
        {/* ===================================================================== */}
        <section
          className={`${
            mobileView === "list" ? "hidden lg:block" : "block"
          } lg:col-span-7 space-y-4`}
        >
          {/* Mobile Top Bar: Quick Return to Student List */}
          <div className="lg:hidden flex items-center justify-between gap-2 bg-white/95 backdrop-blur-md px-3.5 py-2.5 rounded-xl border border-slate-200/90 shadow-xs">
            <button
              type="button"
              onClick={() => {
                setMobileView("list");
                if (typeof window !== "undefined") {
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
              className="inline-flex items-center gap-1.5 text-xs font-black text-sky-700 hover:text-sky-900 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>生徒一覧に戻る ({filteredStudents.length}人)</span>
            </button>
            <span className="text-[11px] font-bold text-slate-500 truncate">
              {selectedStudent.name}
            </span>
          </div>

          {/* Student Nameplate + Visual Showcase + Alt Costumes Card */}
          <div className="bg-white rounded-2xl shadow-md border-t-2 border-t-[#00aeef] border border-slate-200/90 p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <img
                  src={getStudentCollectionR2Url(selectedStudent.id)}
                  alt={selectedStudent.name}
                  onError={(e) => {
                    const img = e.currentTarget as HTMLImageElement;
                    const fb = toR2AssetUrl(
                      `https://schaledb.com/images/student/icon/${selectedStudent.id}.webp`
                    );
                    if (img.src !== fb) img.src = fb;
                  }}
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover object-center border-2 border-[#00aeef] shadow-sm shrink-0"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#eef2f6] text-slate-800 text-[11px] font-bold">
                      <img
                        src={getSchoolIconUrl(selectedStudent.schoolCode)}
                        alt=""
                        className="w-4 h-4 object-contain brightness-0 opacity-80"
                      />
                      <span>{selectedStudent.school}</span>
                      {selectedStudent.club && (
                        <>
                          <span className="text-slate-400">/</span>
                          <button
                            type="button"
                            onClick={() => {
                              toggleItem(
                                selectedClubs,
                                selectedStudent.club,
                                setSelectedClubs
                              );
                              setMobileView("list");
                            }}
                            title="この部活で生徒一覧を絞り込む"
                            className={`hover:underline cursor-pointer transition ${
                              selectedClubs.includes(selectedStudent.club)
                                ? "text-[#0284c7] font-black underline"
                                : "hover:text-[#0284c7]"
                            }`}
                          >
                            {selectedStudent.club}
                          </button>
                        </>
                      )}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-black">
                      {"★".repeat(selectedStudent.starGrade)} ({selectedStudent.availability})
                    </span>
                    {((selectedStudent as { hardStages?: string[] }).hardStages?.length ?? 0) > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
                        ハード報酬: {(selectedStudent as { hardStages?: string[] }).hardStages!.join(", ")}
                      </span>
                    )}
                    {(selectedStudent as { shops?: string[] }).shops?.map((shop) => (
                      <span
                        key={shop}
                        className="px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-800 border border-violet-200 text-[11px] font-bold"
                      >
                        {shop}交換
                      </span>
                    ))}
                  </div>
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex flex-wrap items-baseline gap-2">
                    <span>{selectedStudent.name}</span>
                    <span className="text-xs font-semibold text-slate-400">
                      {selectedStudent.fullName}
                      {selectedStudent.fullRuby ? `（${selectedStudent.fullRuby}）` : ""}
                    </span>
                  </h1>
                </div>
              </div>

              {/* Official In-Game Combat Role & Attribute Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {/* STRIKER / SPECIAL Slanted Badge */}
                <span
                  className={`-skew-x-12 px-3 py-1 rounded-sm text-xs font-black italic tracking-wider text-white shadow-2xs ${
                    selectedStudent.squadType === "STRIKER" ? "bg-[#d92626]" : "bg-[#0073e6]"
                  }`}
                >
                  <span className="skew-x-12 block">{selectedStudent.squadType}</span>
                </span>

                {/* Class / Role with Official Icon */}
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#eef2f6] text-slate-900 text-xs font-bold">
                  <img
                    src={getRoleIconUrl(selectedStudent.tacticRoleCode)}
                    alt=""
                    className="w-4 h-4 object-contain brightness-0"
                  />
                  <span>{selectedStudent.tacticRole}</span>
                </span>

                {/* Attack Type with Official Sword Icon */}
                <span className="inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full bg-[#eef2f6] text-slate-900 text-xs font-bold">
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center ${
                      BULLET_BG_HEX[selectedStudent.bulletType] || "bg-slate-700"
                    }`}
                  >
                    <img
                      src={toR2AssetUrl("https://schaledb.com/images/ui/Type_Attack.png")}
                      alt=""
                      className="w-3.5 h-3.5 object-contain"
                    />
                  </span>
                  <span>{selectedStudent.bulletType}</span>
                </span>

                {/* Defense Type with Official Shield Icon */}
                <span className="inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full bg-[#eef2f6] text-slate-900 text-xs font-bold">
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center ${
                      ARMOR_BG_HEX[selectedStudent.armorType] || "bg-slate-700"
                    }`}
                  >
                    <img
                      src={toR2AssetUrl("https://schaledb.com/images/ui/Type_Defense.png")}
                      alt=""
                      className="w-3.5 h-3.5 object-contain"
                    />
                  </span>
                  <span>{selectedStudent.armorType}</span>
                </span>

                {/* Weapon Type / Position / Cover Icon */}
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#eef2f6] text-slate-900 text-xs font-black">
                  <span className="italic">{selectedStudent.weaponType}</span>
                  <span className="text-slate-400">/</span>
                  <span>{selectedStudent.position}</span>
                  {selectedStudent.cover && (
                    <img
                      src={toR2AssetUrl("https://schaledb.com/images/ui/Combat_Icon_Cover_Ally.png")}
                      alt="遮蔽物使用"
                      title="遮蔽物を使用"
                      className="w-4 h-4 object-contain ml-0.5"
                    />
                  )}
                </span>
              </div>
            </div>

            {/* Interactive Visual Stage (Standing Sprite / Spine Memorial Lobby / Static CG) */}
            {renderShowcaseContent(false)}

            {/* Alt Costumes Switcher + Bond Story + MomoTalk Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-slate-500 flex items-center gap-1 mr-1">
                  <Layers className="w-3.5 h-3.5 text-[#00aeef]" />
                  衣装一覧 (別衣装 {selectedStudent.altCount}着):
                </span>
                {Array.from(new Set([selectedStudent.id, ...selectedStudent.altIds]))
                  .sort(
                    (a, b) =>
                      (STUDENT_BY_ID.get(a)?.defaultOrder ?? Number.MAX_SAFE_INTEGER) -
                      (STUDENT_BY_ID.get(b)?.defaultOrder ?? Number.MAX_SAFE_INTEGER)
                  )
                  .map((cid) => {
                    const st = STUDENT_BY_ID.get(cid);
                    if (!st) return null;
                    const active = cid === selectedStudent.id;
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => setSelectedStudentId(cid)}
                        className={`inline-flex items-center gap-1.5 pr-2.5 pl-1 py-0.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                          active
                            ? "bg-[#00aeef] text-white border-[#00aeef] shadow-xs"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:border-[#00aeef]"
                        }`}
                      >
                        <img
                          src={getStudentCollectionR2Url(st.id)}
                          alt={st.name}
                          onError={(e) => {
                            const img = e.currentTarget as HTMLImageElement;
                            const fb = toR2AssetUrl(
                              `https://schaledb.com/images/student/icon/${st.id}.webp`
                            );
                            if (img.src !== fb) img.src = fb;
                          }}
                          className="w-5 h-5 rounded-full object-cover object-center"
                        />
                        <span>{st.name}</span>
                      </button>
                    );
                  })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedStudent.bondEpisodes.length > 0 && (
                  <Link
                    href={`/story?ep=${encodeURIComponent(selectedStudent.bondEpisodes[0].id)}`}
                    className="-skew-x-12 px-3 py-1.5 rounded-sm bg-pink-500/15 hover:bg-pink-500/25 text-pink-700 border border-pink-400/40 text-xs font-black transition shadow-2xs"
                  >
                    <span className="skew-x-12 inline-flex items-center gap-1">
                      <Heart className="w-3.5 h-3.5 fill-pink-500 text-pink-500" />
                      <span>絆ストーリーを読む ({selectedStudent.bondEpisodes.length}話)</span>
                    </span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => handleOpenMomoTalkForStudent(selectedStudent.rawName)}
                  disabled={loadingMomoTalk}
                  className="-skew-x-12 px-3 py-1.5 rounded-sm bg-[#ff8e9e]/20 hover:bg-[#ff8e9e]/30 text-[#d9536f] border border-[#ff8e9e]/50 text-xs font-black transition cursor-pointer"
                >
                  <span className="skew-x-12 inline-flex items-center gap-1">
                    <span>🍑</span>
                    <span>{loadingMomoTalk ? "読込中..." : "MomoTalkを開く"}</span>
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Blue Archive In-Game Slanted Navigation Tabs + Tab Content Panel */}
          <div className="bg-white/95 backdrop-blur-md rounded-2xl shadow-md border border-slate-200/90 overflow-hidden">
            <div className="grid grid-cols-5 gap-1 p-1.5 border-b border-slate-200 bg-[#dce5ec]/75">
              {[
                { id: "stats", label: "性能・装備", shortLabel: "性能", icon: Shield },
                { id: "skills", label: "スキル詳細", shortLabel: "スキル", icon: Zap },
                { id: "profile", label: "プロフィール", shortLabel: "プロフ", icon: User },
                { id: "voice", label: "ボイス一覧", shortLabel: "ボイス", icon: Volume2 },
                { id: "media", label: "公式資料", shortLabel: "資料", icon: ImageIcon },
              ].map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id as any)}
                    className={`-skew-x-12 py-2.5 px-1 sm:px-1.5 rounded-sm text-[11px] sm:text-sm font-black transition cursor-pointer flex items-center justify-center ${
                      active
                        ? "bg-[#162235] text-white border-b-2 border-[#00aeef] shadow-sm"
                        : "bg-white/70 text-slate-600 hover:bg-white"
                    }`}
                  >
                    <span className="skew-x-12 flex items-center justify-center gap-1 sm:gap-1.5 truncate">
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          active ? "text-[#38bdf8]" : "text-slate-400"
                        }`}
                      />
                      <span className="hidden sm:inline truncate">{t.label}</span>
                      <span className="sm:hidden truncate">{t.shortLabel}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* TAB 1: Stats, Terrain, Equipment, Unique Weapon & Beloved Gear */}
            {activeTab === "stats" && calculatedStats && (
              <div className="p-4 sm:p-6 space-y-6">
                {/* Terrain Affinity Row with Official Terrain & Adaptresult Face Icons */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-black text-slate-800 flex items-center gap-1.5">
                      <Crosshair className="w-4 h-4 text-sky-500" />
                      戦地適性
                    </h3>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    {[
                      {
                        key: "Street",
                        label: "市街地",
                        terrainIcon: toR2AssetUrl("https://schaledb.com/images/ui/Terrain_Street.png"),
                        baseVal: selectedStudent.streetAdaptation,
                      },
                      {
                        key: "Outdoor",
                        label: "屋外",
                        terrainIcon: toR2AssetUrl("https://schaledb.com/images/ui/Terrain_Outdoor.png"),
                        baseVal: selectedStudent.outdoorAdaptation,
                      },
                      {
                        key: "Indoor",
                        label: "屋内",
                        terrainIcon: toR2AssetUrl("https://schaledb.com/images/ui/Terrain_Indoor.png"),
                        baseVal: selectedStudent.indoorAdaptation,
                      },
                    ].map((t) => {
                      const bonus =
                        effectiveBuild.ueStar >= 3 &&
                        selectedStudent.weapon &&
                        selectedStudent.weapon.adaptationType === t.key
                          ? selectedStudent.weapon.adaptationValue
                          : 0;
                      const finalVal = Math.min(5, t.baseVal + bonus);
                      const gradeStr = INDEX_TO_GRADE[finalVal] || "D";
                      return (
                        <div
                          key={t.key}
                          className="flex items-center justify-between p-3 rounded-xl bg-[#eef2f6] border border-slate-200/80"
                        >
                          <div className="flex items-center gap-2">
                            <span className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center shrink-0">
                              <img src={t.terrainIcon} alt={t.label} className="w-5 h-5 object-contain" />
                            </span>
                            <span className="text-xs sm:text-sm font-bold text-slate-800">{t.label}</span>
                          </div>
                          <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-full border border-slate-200/80 shadow-2xs">
                            <img
                              src={getAdaptResultIconUrl(finalVal)}
                              alt={gradeStr}
                              className="w-5 h-5 object-contain"
                            />
                            <span className="text-xs sm:text-sm font-black text-slate-900">{gradeStr}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Interactive Build & Stat Simulator */}
                <StudentStatSimulator
                  student={selectedStudent}
                  alts={simulatorAlts}
                  build={effectiveBuild}
                  onChangeBuild={setBuildState}
                  calculated={calculatedStats}
                />

                {/* Equipment Slots & Beloved Item (愛用品) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                    <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider">
                      通常装備スロット
                    </h4>
                    <div className="grid grid-cols-3 gap-2">
                      {selectedStudent.equipment.map((eq, i) => {
                        const eqCode = selectedStudent.equipmentCodes?.[i] || EQUIP_ICON_CODE[eq] || "Hat";
                        const slotTier = effectiveBuild.equipTiers[i] ?? 10;
                        const iconTier = slotTier > 0 ? slotTier : 1;
                        return (
                          <div
                            key={i}
                            className={`py-2.5 px-2 rounded-xl bg-white border border-slate-200 flex flex-col items-center text-center shadow-2xs ${
                              slotTier === 0 ? "opacity-55" : ""
                            }`}
                          >
                            <div className="text-[10px] font-bold mb-1 flex items-center gap-1 text-slate-400">
                              <span>SLOT {i + 1}</span>
                              <span
                                className={`px-1.5 py-0.2 rounded font-black ${
                                  slotTier > 0
                                    ? "bg-sky-50 text-sky-700"
                                    : "bg-slate-100 text-slate-400"
                                }`}
                              >
                                {slotTier > 0 ? `T${slotTier}` : "未"}
                              </span>
                            </div>
                            <img
                              src={getEquipmentTierIconUrl(eqCode, iconTier)}
                              alt={eq}
                              className={`w-12 h-12 object-contain ${
                                slotTier === 0 ? "grayscale" : ""
                              }`}
                              onError={(e) => {
                                const img = e.currentTarget as HTMLImageElement;
                                if (!img.dataset.step) {
                                  img.dataset.step = "origin";
                                  img.src = toR2MirrorApiUrl(
                                    `https://schaledb.com/images/equipment/icon/equipment_icon_${eqCode.toLowerCase()}_tier${iconTier}.webp`
                                  );
                                } else if (img.dataset.step === "origin") {
                                  img.dataset.step = "inven";
                                  img.src = getEquipmentInvenIconUrl(eqCode);
                                }
                              }}
                            />
                            <div className="text-xs font-black text-slate-800 mt-1 flex items-center gap-1">
                              <img
                                src={getEquipmentInvenIconUrl(eqCode)}
                                alt=""
                                className="w-3.5 h-3.5 object-contain brightness-0 opacity-75"
                              />
                              <span>{eq}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Beloved Gear (愛用品) */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider">
                        愛用品
                      </h4>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          !selectedStudent.hasGear
                            ? "bg-slate-200 text-slate-600"
                            : effectiveBuild.gearTier === 2
                            ? "bg-pink-600 text-white"
                            : effectiveBuild.gearTier === 1
                            ? "bg-pink-100 text-pink-700"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {!selectedStudent.hasGear
                          ? "未実装"
                          : effectiveBuild.gearTier > 0
                          ? `T${effectiveBuild.gearTier} 反映中`
                          : "未装備"}
                      </span>
                    </div>
                    {selectedStudent.hasGear && selectedStudent.gear ? (
                      <div className="flex items-start gap-3 bg-white p-3 rounded-xl border border-slate-200/80">
                        <img
                          src={toR2AssetUrl(
                            `https://schaledb.com/images/gear/icon/${selectedStudent.id}.webp`
                          )}
                          alt={selectedStudent.gear.name}
                          className="w-12 h-12 rounded-xl object-contain bg-slate-100 p-1 shrink-0"
                        />
                        <div className="space-y-1 text-xs">
                          <div className="font-black text-slate-900">{selectedStudent.gear.name}</div>
                          <div className="flex flex-wrap gap-1">
                            {selectedStudent.gear.statTypes.map((stType, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 rounded bg-pink-50 text-pink-700 font-bold text-[10px]"
                              >
                                T1+: {stType} +{selectedStudent.gear?.statValues[idx]}
                              </span>
                            ))}
                          </div>
                          <p className="text-[11px] text-slate-500 leading-relaxed">
                            {selectedStudent.gear.desc}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="py-5 text-center text-xs text-slate-400">
                        この生徒には現在愛用品が実装されていません。
                      </div>
                    )}
                  </div>
                </div>

                {/* Unique Weapon (固有武器) */}
                {selectedStudent.weapon && (() => {
                  const selectedCap = selectedStudentCap;
                  const wUnlocked = effectiveBuild.ueStar >= 1;
                  const dispAtk = wUnlocked
                    ? calculatedStats.weaponBonus.atk
                    : selectedStudent.weapon.attack100;
                  const dispHp = wUnlocked
                    ? calculatedStats.weaponBonus.hp
                    : selectedStudent.weapon.hp100;
                  const dispHeal = wUnlocked
                    ? calculatedStats.weaponBonus.heal
                    : selectedStudent.weapon.heal100;
                  return (
                  <div className="p-4 rounded-xl bg-gradient-to-br from-slate-900 to-slate-800 text-white space-y-3 shadow-md">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                      <div>
                        <span className="text-[10px] font-bold text-sky-400 uppercase tracking-wider">
                          UNIQUE WEAPON / 固有武器 ({selectedStudent.weaponType}){" "}
                          {wUnlocked
                            ? `· ★${effectiveBuild.ueStar} Lv.${effectiveBuild.weaponLevel}`
                            : "· 未解放 (★5時MAX参考値)"}
                        </span>
                        <h4 className="text-base font-black text-white">{selectedStudent.weapon.name}</h4>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                        {dispAtk > 0 && (
                          <span className="px-2.5 py-1 rounded-lg bg-white/10 text-sky-200">
                            攻撃力 +{dispAtk.toLocaleString()}
                          </span>
                        )}
                        {dispHp > 0 && (
                          <span className="px-2.5 py-1 rounded-lg bg-white/10 text-emerald-200">
                            最大HP +{dispHp.toLocaleString()}
                          </span>
                        )}
                        {dispHeal > 0 && (
                          <span className="px-2.5 py-1 rounded-lg bg-white/10 text-amber-200">
                            治癒力 +{dispHeal.toLocaleString()}
                          </span>
                        )}
                        <Link
                          href={`/tools?tab=damage&studentId=${selectedStudent.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#00aeef] hover:bg-[#38bdf8] text-white text-[11px] font-black transition"
                        >
                          <Calculator className="w-3.5 h-3.5" />
                          ダメ計で開く
                        </Link>
                      </div>
                    </div>

                    {/* Interactive Unique Weapon Rank & Lv Slider */}
                    {(() => {
                      const maxWeaponLv = UE_MAX_WEAPON_LEVEL[effectiveBuild.ueStar] ?? 0;
                      const effWeaponLv = wUnlocked
                        ? Math.max(1, Math.min(maxWeaponLv, effectiveBuild.weaponLevel || maxWeaponLv))
                        : 0;
                      return (
                        <div className="px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-[11px] font-bold text-slate-300 mr-1">
                                固有ランク:
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setBuildState((prev) => ({
                                    ...prev,
                                    ueStar: 0,
                                    weaponLevel: 0,
                                  }))
                                }
                                className={`px-2 py-0.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                                  !wUnlocked
                                    ? "bg-slate-600 text-white ring-1 ring-white/30"
                                    : "bg-white/10 text-slate-300 hover:bg-white/15"
                                }`}
                              >
                                未解放
                              </button>
                              {[1, 2, 3, 4].map((u) => {
                                const active = effectiveBuild.ueStar === u;
                                const filled = u <= effectiveBuild.ueStar;
                                return (
                                  <button
                                    key={`card-ue-${u}`}
                                    type="button"
                                    onClick={() =>
                                      setBuildState((prev) => {
                                        const nextCap = UE_MAX_WEAPON_LEVEL[u] ?? 30;
                                        const oldCap = UE_MAX_WEAPON_LEVEL[prev.ueStar] ?? 0;
                                        const nextWeaponLv =
                                          prev.weaponLevel <= 0 ||
                                          prev.weaponLevel > nextCap ||
                                          (oldCap > 0 && prev.weaponLevel === oldCap)
                                            ? nextCap
                                            : prev.weaponLevel;
                                        return {
                                          ...prev,
                                          star: 5,
                                          ueStar: u,
                                          weaponLevel: nextWeaponLv,
                                        };
                                      })
                                    }
                                    title={`固有武器 ★${u} (上限 Lv.${UE_MAX_WEAPON_LEVEL[u]})`}
                                    className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-lg text-[11px] font-black transition cursor-pointer ${
                                      active
                                        ? "bg-sky-500 text-white ring-1 ring-sky-300"
                                        : filled
                                        ? "bg-sky-500/25 text-sky-200 hover:bg-sky-500/35"
                                        : "bg-white/10 text-slate-300 hover:bg-white/15"
                                    }`}
                                  >
                                    <Star
                                      className={`w-3 h-3 ${
                                        active
                                          ? "fill-white text-white"
                                          : filled
                                          ? "fill-sky-300 text-sky-300"
                                          : "fill-transparent text-slate-400"
                                      }`}
                                    />
                                    <span>★{u}</span>
                                  </button>
                                );
                              })}
                            </div>

                            <div className="flex items-center gap-1.5">
                              <label className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black/35 border border-white/15 text-xs font-black text-white">
                                <span className="text-[10px] text-sky-300 font-bold">Lv.</span>
                                <input
                                  type="number"
                                  min={wUnlocked ? 1 : 0}
                                  max={wUnlocked ? maxWeaponLv : 60}
                                  value={effWeaponLv}
                                  onChange={(e) => {
                                    const raw = parseInt(e.target.value, 10);
                                    if (Number.isNaN(raw)) return;
                                    const clamped = Math.max(0, Math.min(60, raw));
                                    if (clamped === 0) {
                                      setBuildState((prev) => ({
                                        ...prev,
                                        ueStar: 0,
                                        weaponLevel: 0,
                                      }));
                                    } else {
                                      const inferredUe =
                                        clamped <= 30 ? 1 : clamped <= 40 ? 2 : clamped <= 50 ? 3 : 4;
                                      setBuildState((prev) => ({
                                        ...prev,
                                        star: 5,
                                        ueStar: Math.max(prev.ueStar, inferredUe),
                                        weaponLevel: clamped,
                                      }));
                                    }
                                  }}
                                  className="w-8 text-center bg-transparent focus:outline-none tabular-nums"
                                  aria-label="固有武器レベル数値入力"
                                />
                                {wUnlocked && (
                                  <span className="text-[10px] text-slate-400 font-bold">
                                    / {maxWeaponLv}
                                  </span>
                                )}
                              </label>
                              {wUnlocked && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setBuildState((prev) => ({
                                      ...prev,
                                      weaponLevel: maxWeaponLv,
                                    }))
                                  }
                                  className="px-2 py-0.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 text-sky-200 border border-sky-400/30 text-[10px] font-bold cursor-pointer transition"
                                >
                                  MAX ({maxWeaponLv})
                                </button>
                              )}
                            </div>
                          </div>

                          <input
                            type="range"
                            min={wUnlocked ? 1 : 0}
                            max={wUnlocked ? maxWeaponLv : 60}
                            value={effWeaponLv}
                            onChange={(e) => {
                              const raw = Number(e.target.value) || 0;
                              if (raw <= 0) {
                                setBuildState((prev) => ({
                                  ...prev,
                                  ueStar: 0,
                                  weaponLevel: 0,
                                }));
                                return;
                              }
                              const inferredUe =
                                raw <= 30 ? 1 : raw <= 40 ? 2 : raw <= 50 ? 3 : 4;
                              setBuildState((prev) => ({
                                ...prev,
                                star: 5,
                                ueStar:
                                  prev.ueStar >= 1
                                    ? Math.min(prev.ueStar, 4)
                                    : inferredUe,
                                weaponLevel:
                                  prev.ueStar >= 1
                                    ? Math.max(1, Math.min(UE_MAX_WEAPON_LEVEL[prev.ueStar] ?? 60, raw))
                                    : raw,
                              }));
                            }}
                            aria-label="固有武器レベルスライダー"
                            className="w-full h-1.5 accent-sky-400 cursor-pointer"
                          />
                        </div>
                      );
                    })()}

                    {selectedCap && (selectedCap.weapon3.transition || selectedCap.weapon2.hasUpgrade) && (
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        {selectedCap.weapon3.transition && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-violet-500/20 border border-violet-400/40 text-violet-200 font-bold">
                            <span>固有★3 戦地変化:</span>
                            <strong className="text-white">
                              {selectedCap.weapon3.terrainJa} {selectedCap.weapon3.beforeGrade} → {selectedCap.weapon3.afterGrade} (+{selectedCap.weapon3.delta})
                            </strong>
                          </span>
                        )}
                        {selectedCap.weapon2.addedStats.length > 0 && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-bold">
                            <span>固有★2 新規追加:</span>
                            <strong className="text-white">
                              {selectedCap.weapon2.addedStats.join("・")}
                            </strong>
                          </span>
                        )}
                        {selectedCap.weapon2.boostedStats.length > 0 && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-200 font-bold">
                            <span>固有★2 強化:</span>
                            <strong className="text-white">
                              {selectedCap.weapon2.boostedStats.join("・")}
                            </strong>
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      {selectedStudent.weaponImg && (
                        <img
                          src={toR2AssetUrl(
                            `https://schaledb.com/images/weapon/${selectedStudent.weaponImg}.webp`
                          )}
                          alt={selectedStudent.weapon.name}
                          className="w-40 h-20 object-contain bg-black/30 rounded-xl p-2 border border-white/10 shrink-0"
                        />
                      )}
                      <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">
                        {selectedStudent.weapon.desc}
                      </p>
                    </div>
                  </div>
                  );
                })()}
              </div>
            )}

            {/* TAB 2: Skills (with Official Skill Icons!) */}
            {activeTab === "skills" && (
              <div className="p-4 sm:p-6 space-y-5">
                {/* Skill Level Controls (Synced with Simulator) */}
                <div className="flex flex-wrap items-center justify-between gap-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
                  <div className="flex items-center gap-3">
                    <span className="font-black text-slate-700">EXスキル Lv.{effectiveBuild.exLv}</span>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      value={effectiveBuild.exLv}
                      onChange={(e) =>
                        setBuildState((prev) => ({
                          ...prev,
                          exLv: Number(e.target.value),
                        }))
                      }
                      className="w-24 accent-sky-600 cursor-pointer"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-slate-700">NS Lv.{effectiveBuild.normalLv}</span>
                      <input
                        type="range"
                        min={1}
                        max={10}
                        value={effectiveBuild.normalLv}
                        onChange={(e) =>
                          setBuildState((prev) => ({
                            ...prev,
                            normalLv: Number(e.target.value),
                          }))
                        }
                        className="w-20 accent-emerald-600 cursor-pointer"
                        title="ノーマルスキル レベル"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-slate-700">PS Lv.{effectiveBuild.passiveLv}</span>
                      <input
                        type="range"
                        min={1}
                        max={10}
                        value={effectiveBuild.passiveLv}
                        onChange={(e) =>
                          setBuildState((prev) => ({
                            ...prev,
                            passiveLv: Number(e.target.value),
                          }))
                        }
                        className="w-20 accent-amber-500 cursor-pointer"
                        title="パッシブスキル レベル"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-slate-700">SS Lv.{effectiveBuild.subLv}</span>
                      <input
                        type="range"
                        min={1}
                        max={10}
                        value={effectiveBuild.subLv}
                        onChange={(e) =>
                          setBuildState((prev) => ({
                            ...prev,
                            subLv: Number(e.target.value),
                          }))
                        }
                        className="w-20 accent-purple-600 cursor-pointer"
                        title="サブスキル レベル"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setBuildState((prev) => ({
                          ...prev,
                          exLv: 5,
                          normalLv: 10,
                          passiveLv: 10,
                          subLv: 10,
                        }))
                      }
                      className="px-2.5 py-1 rounded-full bg-slate-200/80 hover:bg-slate-300/80 text-slate-800 font-bold text-[11px] cursor-pointer transition"
                    >
                      全MAX (5/10/10/10)
                    </button>
                    {selectedStudent.skills.gearNormal && (
                      <label className="inline-flex items-center gap-1.5 font-bold text-pink-700 bg-pink-50 px-2.5 py-1 rounded-full border border-pink-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={effectiveBuild.gearTier === 2}
                          onChange={(e) =>
                            setBuildState((prev) => ({
                              ...prev,
                              gearTier: e.target.checked ? 2 : 1,
                            }))
                          }
                        />
                        <span>愛用品T2 (NS+)</span>
                      </label>
                    )}
                    {selectedStudent.skills.weaponPassive && (
                      <label className="inline-flex items-center gap-1.5 font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full border border-indigo-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={effectiveBuild.ueStar >= 2}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setBuildState((prev) => ({
                              ...prev,
                              star: 5,
                              ueStar: checked ? Math.max(2, prev.ueStar) : Math.min(1, prev.ueStar),
                              weaponLevel: checked
                                ? Math.max(prev.weaponLevel || 40, 40)
                                : Math.min(30, prev.weaponLevel || 30),
                            }));
                          }}
                        />
                        <span>固有武器★2 (PS+)</span>
                      </label>
                    )}
                  </div>
                </div>

                {/* Skill Cards List with Official Skill Icons + Extracted Structured Tags */}
                <div className="space-y-3.5">
                  {(() => {
                    const cap = selectedStudentCap;
                    const gearActive = effectiveBuild.gearTier === 2;
                    const weaponPassiveActive = effectiveBuild.ueStar >= 2;
                    return [
                      {
                        slotKey: "ex" as SkillSlotKey,
                        typeLabel: "EXスキル",
                        badgeColor: "bg-sky-600 text-white",
                        skill: selectedStudent.skills.ex,
                        lv: effectiveBuild.exLv,
                        isEx: true,
                      },
                      {
                        slotKey: "normal" as SkillSlotKey,
                        typeLabel:
                          gearActive && selectedStudent.skills.gearNormal
                            ? "ノーマルスキル+ (愛用品T2)"
                            : "ノーマルスキル",
                        badgeColor:
                          gearActive && selectedStudent.skills.gearNormal
                            ? "bg-pink-600 text-white"
                            : "bg-emerald-600 text-white",
                        skill:
                          gearActive && selectedStudent.skills.gearNormal
                            ? selectedStudent.skills.gearNormal
                            : selectedStudent.skills.normal,
                        lv: effectiveBuild.normalLv,
                        isEx: false,
                      },
                      {
                        slotKey: "passive" as SkillSlotKey,
                        typeLabel:
                          weaponPassiveActive && selectedStudent.skills.weaponPassive
                            ? "パッシブスキル+ (固有武器★2)"
                            : "パッシブスキル",
                        badgeColor:
                          weaponPassiveActive && selectedStudent.skills.weaponPassive
                            ? "bg-indigo-600 text-white"
                            : "bg-amber-500 text-white",
                        skill:
                          weaponPassiveActive && selectedStudent.skills.weaponPassive
                            ? selectedStudent.skills.weaponPassive
                            : selectedStudent.skills.passive,
                        lv: effectiveBuild.passiveLv,
                        isEx: false,
                      },
                      {
                        slotKey: "sub" as SkillSlotKey,
                        typeLabel: "サブスキル",
                        badgeColor: "bg-purple-600 text-white",
                        skill: selectedStudent.skills.sub,
                        lv: effectiveBuild.subLv,
                        isEx: false,
                      },
                    ].map((item, idx) => {
                      if (!item.skill) return null;
                      const costVal = item.isEx
                        ? item.skill.cost?.[Math.min(item.lv - 1, (item.skill.cost?.length || 1) - 1)]
                        : null;
                      const slotAnalysis = cap?.slots[item.slotKey];
                      return (
                        <div
                          key={idx}
                          className="p-4 rounded-xl bg-white border border-slate-200/90 shadow-2xs flex items-start gap-3.5"
                        >
                          {/* Official Skill Icon */}
                          {item.skill.icon && (
                            <div
                              className={`w-12 h-12 rounded-xl flex items-center justify-center p-1.5 shrink-0 shadow-sm ${
                                BULLET_BG_HEX[selectedStudent.bulletType] || "bg-slate-700"
                              }`}
                            >
                              <img
                                src={toR2AssetUrl(
                                  `https://schaledb.com/images/skill/${item.skill.icon}.webp`
                                )}
                                alt={item.skill.name}
                                className="w-full h-full object-contain"
                              />
                            </div>
                          )}

                          <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={`px-2.5 py-0.5 rounded-md text-[11px] font-black ${item.badgeColor}`}>
                                  {item.typeLabel}
                                </span>
                                <h4 className="text-sm sm:text-base font-black text-slate-900">
                                  {item.skill.name}
                                </h4>
                              </div>
                              <div className="flex items-center gap-2">
                                {costVal !== null && costVal !== undefined && (
                                  <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-amber-300 text-xs font-black">
                                    COST: {costVal}
                                  </span>
                                )}
                                <span className="text-xs font-bold text-slate-400">Lv.{item.lv}</span>
                              </div>
                            </div>
                            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                              {renderSkillDesc(item.skill, item.lv)}
                            </p>
                            {slotAnalysis && (slotAnalysis.targets.length > 0 || slotAnalysis.effects.length > 0) && (
                              <div className="flex flex-wrap items-center gap-1 pt-1">
                                {slotAnalysis.targets.map((t) => (
                                  <span
                                    key={t}
                                    className="px-2 py-0.5 rounded-full bg-slate-800 text-white text-[10px] font-bold"
                                  >
                                    対象:{TARGET_OPTIONS.find((o) => o.key === t)?.shortLabel || t}
                                  </span>
                                ))}
                                {slotAnalysis.effects.map((eff) => (
                                  <span
                                    key={eff}
                                    className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${SKILL_EFFECT_META[eff].pillCls}`}
                                  >
                                    {SKILL_EFFECT_META[eff].label}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            )}

            {/* TAB 3: Profile, Bio, Alt Costumes & Related Stories/Events */}
            {activeTab === "profile" && (
              <div className="p-4 sm:p-6 space-y-6">
                {/* Profile Attributes Grid (Clickable Blue Links for School, Club, Year, Age, Birthday, Height, CV, Illustrator) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {/* 1. フルネーム */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
                    <span className="text-[11px] font-bold text-slate-400">フルネーム</span>
                    <span className="text-xs sm:text-sm font-black text-slate-800 mt-0.5">
                      {selectedStudent.fullName} ({selectedStudent.fullRuby || "-"})
                    </span>
                  </div>

                  {/* 2. 学園 / 部活 (Clickable Blue Links) */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
                    <span className="text-[11px] font-bold text-slate-400">学園 / 部活</span>
                    <div className="flex flex-wrap items-center gap-1 text-xs sm:text-sm font-black mt-0.5">
                      <button
                        type="button"
                        onClick={() => toggleFilterToken(`学園:${selectedStudent.school}`)}
                        className={`cursor-pointer hover:underline ${
                          isFilterTokenActive(`学園:${selectedStudent.school}`)
                            ? "text-sky-700 underline decoration-2 decoration-sky-400"
                            : "text-sky-600"
                        }`}
                        title={`クリックで「学園:${selectedStudent.school}」を絞り込み（再クリックで解除）`}
                      >
                        {selectedStudent.school}
                      </button>
                      <span className="text-slate-400">/</span>
                      <button
                        type="button"
                        onClick={() => toggleFilterToken(`部活:${selectedStudent.club}`)}
                        className={`cursor-pointer hover:underline ${
                          isFilterTokenActive(`部活:${selectedStudent.club}`)
                            ? "text-sky-700 underline decoration-2 decoration-sky-400"
                            : "text-sky-600"
                        }`}
                        title={`クリックで「部活:${selectedStudent.club}」を絞り込み（再クリックで解除）`}
                      >
                        {selectedStudent.club}
                      </button>
                    </div>
                  </div>

                  {/* 3. 学年 / 年齢 (Clickable Blue Links) */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
                    <span className="text-[11px] font-bold text-slate-400">学年 / 年齢</span>
                    <div className="flex flex-wrap items-center gap-1 text-xs sm:text-sm font-black mt-0.5">
                      {selectedStudent.schoolYear && selectedStudent.schoolYear !== "不明" && selectedStudent.schoolYear !== "-" ? (
                        <button
                          type="button"
                          onClick={() => toggleFilterToken(`学年:${selectedStudent.schoolYear}`)}
                          className={`cursor-pointer hover:underline ${
                            isFilterTokenActive(`学年:${selectedStudent.schoolYear}`)
                              ? "text-sky-700 underline decoration-2 decoration-sky-400"
                              : "text-sky-600"
                          }`}
                          title={`クリックで「学年:${selectedStudent.schoolYear}」を絞り込み（再クリックで解除）`}
                        >
                          {selectedStudent.schoolYear}
                        </button>
                      ) : (
                        <span className="text-slate-800">{selectedStudent.schoolYear}</span>
                      )}
                      <span className="text-slate-400">/</span>
                      {selectedStudent.ageNum !== null ? (
                        <button
                          type="button"
                          onClick={() => toggleFilterToken(`年齢:${selectedStudent.ageNum}`)}
                          className={`cursor-pointer hover:underline ${
                            isFilterTokenActive(`年齢:${selectedStudent.ageNum}`)
                              ? "text-sky-700 underline decoration-2 decoration-sky-400"
                              : "text-sky-600"
                          }`}
                          title={`クリックで「年齢:${selectedStudent.ageNum}」を絞り込み（再クリックで解除）`}
                        >
                          {selectedStudent.characterAge}
                        </button>
                      ) : (
                        <span className="text-slate-800">{selectedStudent.characterAge}</span>
                      )}
                    </div>
                  </div>

                  {/* 4. 誕生日 (Clickable Blue Link) */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
                    <span className="text-[11px] font-bold text-slate-400">誕生日</span>
                    {selectedStudent.birthday && selectedStudent.birthday !== "不明" && selectedStudent.birthday !== "-" ? (
                      <button
                        type="button"
                        onClick={() => toggleFilterToken(`誕生日:${selectedStudent.birthday}`)}
                        className={`text-xs sm:text-sm font-black text-left mt-0.5 cursor-pointer hover:underline ${
                          isFilterTokenActive(`誕生日:${selectedStudent.birthday}`)
                            ? "text-sky-700 underline decoration-2 decoration-sky-400"
                            : "text-sky-600"
                        }`}
                        title={`クリックで「誕生日:${selectedStudent.birthday}」を絞り込み（再クリックで解除）`}
                      >
                        {selectedStudent.birthday}
                      </button>
                    ) : (
                      <span className="text-xs sm:text-sm font-black text-slate-800 mt-0.5">
                        {selectedStudent.birthday}
                      </span>
                    )}
                  </div>

                  {/* 5. 身長 (Clickable Blue Link) */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
                    <span className="text-[11px] font-bold text-slate-400">身長</span>
                    {selectedStudent.heightCm !== null ? (
                      <button
                        type="button"
                        onClick={() => toggleFilterToken(`身長:${selectedStudent.heightCm}`)}
                        className={`text-xs sm:text-sm font-black text-left mt-0.5 cursor-pointer hover:underline ${
                          isFilterTokenActive(`身長:${selectedStudent.heightCm}`)
                            ? "text-sky-700 underline decoration-2 decoration-sky-400"
                            : "text-sky-600"
                        }`}
                        title={`クリックで「身長:${selectedStudent.heightCm}」を絞り込み（再クリックで解除）`}
                      >
                        {selectedStudent.heightMetric}
                      </button>
                    ) : (
                      <span className="text-xs sm:text-sm font-black text-slate-800 mt-0.5">
                        {selectedStudent.heightMetric}
                      </span>
                    )}
                  </div>

                  {/* 6. CV (声優) (Clickable Blue Link) */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
                    <span className="text-[11px] font-bold text-slate-400">CV (声優)</span>
                    {selectedStudent.cv && selectedStudent.cv !== "不明" ? (
                      <button
                        type="button"
                        onClick={() => toggleFilterToken(`cv:${selectedStudent.cv}`)}
                        className={`text-xs sm:text-sm font-black text-left mt-0.5 cursor-pointer hover:underline ${
                          isFilterTokenActive(`cv:${selectedStudent.cv}`)
                            ? "text-sky-700 underline decoration-2 decoration-sky-400"
                            : "text-sky-600"
                        }`}
                        title={`クリックで「cv:${selectedStudent.cv}」を絞り込み（再クリックで解除）`}
                      >
                        {selectedStudent.cv}
                      </button>
                    ) : (
                      <span className="text-xs sm:text-sm font-black text-slate-800 mt-0.5">
                        {selectedStudent.cv}
                      </span>
                    )}
                  </div>

                  {/* 7. イラストレーター (Clickable Blue Link) */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
                    <span className="text-[11px] font-bold text-slate-400">イラストレーター</span>
                    {selectedStudent.illustrator && selectedStudent.illustrator !== "不明" ? (
                      <button
                        type="button"
                        onClick={() => toggleFilterToken(`絵師:${selectedStudent.illustrator}`)}
                        className={`text-xs sm:text-sm font-black text-left mt-0.5 cursor-pointer hover:underline ${
                          isFilterTokenActive(`絵師:${selectedStudent.illustrator}`)
                            ? "text-sky-700 underline decoration-2 decoration-sky-400"
                            : "text-sky-600"
                        }`}
                        title={`クリックで「絵師:${selectedStudent.illustrator}」を絞り込み（再クリックで解除）`}
                      >
                        {selectedStudent.illustrator}
                      </button>
                    ) : (
                      <span className="text-xs sm:text-sm font-black text-slate-800 mt-0.5">
                        {selectedStudent.illustrator}
                      </span>
                    )}
                  </div>

                  {/* 8. 趣味 */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
                    <span className="text-[11px] font-bold text-slate-400">趣味</span>
                    <span className="text-xs sm:text-sm font-black text-slate-800 mt-0.5">
                      {selectedStudent.hobby}
                    </span>
                  </div>
                </div>

                {/* Gacha Quote & Profile Introduction */}
                <div className="space-y-3">
                  {selectedStudent.gachaQuote && (
                    <div className="p-4 rounded-xl bg-sky-50/70 border border-sky-200/70 text-xs sm:text-sm text-sky-950 italic font-medium whitespace-pre-wrap">
                      「{selectedStudent.gachaQuote}」
                    </div>
                  )}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                    <h4 className="text-xs font-black text-slate-500">生徒紹介文</h4>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {selectedStudent.profileIntroduction}
                    </p>
                  </div>
                </div>

                {/* Bond Story Episodes Direct Links */}
                <div className="space-y-2.5">
                  <h4 className="text-sm font-black text-slate-800 flex items-center gap-1.5">
                    <Heart className="w-4 h-4 text-pink-500" />
                    絆ストーリー（モモトークエピソード）
                  </h4>
                  {selectedStudent.bondEpisodes.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {selectedStudent.bondEpisodes.map((ep) => (
                        <Link
                          key={ep.id}
                          href={`/story?ep=${encodeURIComponent(ep.id)}`}
                          className="flex items-center justify-between p-3 rounded-xl bg-white hover:bg-pink-50/60 border border-slate-200 hover:border-pink-300 transition group"
                        >
                          <div>
                            <div className="text-[10px] font-bold text-pink-600">{ep.episodeNumber}</div>
                            <div className="text-xs sm:text-sm font-bold text-slate-800 group-hover:text-pink-700">
                              {ep.title}
                            </div>
                          </div>
                          <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-pink-600 shrink-0" />
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">絆ストーリーデータがありません。</p>
                  )}
                </div>

                {/* Appearing Events Links */}
                <div className="space-y-2.5">
                  <h4 className="text-sm font-black text-slate-800 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-sky-500" />
                    登場・関連イベント ({selectedStudent.appearingEvents.length}件)
                  </h4>
                  {selectedStudent.appearingEvents.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {selectedStudent.appearingEvents.map((ev) => (
                        <Link
                          key={ev.schaleId}
                          href={
                            ev.storyEventId
                              ? `/story?eventId=${ev.storyEventId}`
                              : `/events?eventId=${ev.schaleId}`
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-300 text-xs font-bold text-slate-700 hover:text-sky-700 transition"
                        >
                          <span>{ev.name}</span>
                          <ExternalLink className="w-3 h-3 opacity-60" />
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">関連イベントの記録はありません。</p>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: Voice Player with Japanese Subtitles */}
            {activeTab === "voice" && (
              <div className="p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: "Lobby", label: "ロビー・季節" },
                      { id: "Normal", label: "通常・カフェ・育成・絆" },
                      { id: "Battle", label: "戦闘・戦術" },
                      { id: "Event", label: "イベント・特別" },
                    ].map((vc) => {
                      const count = (currentVoices[vc.id] || []).length;
                      const active = voiceCategory === vc.id;
                      return (
                        <button
                          key={vc.id}
                          type="button"
                          onClick={() => setVoiceCategory(vc.id as any)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            active
                              ? "bg-sky-600 text-white border-sky-600 shadow-xs"
                              : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {vc.label} ({count})
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setVisualMode("spine");
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-pink-600 hover:underline cursor-pointer"
                  >
                    <Film className="w-3.5 h-3.5" />
                    メモロビボイスは上部の「メモロビ」で再生可能
                  </button>
                </div>

                {loadingVoices ? (
                  <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
                    <div className="w-6 h-6 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
                    <span className="text-xs font-bold">ボイスデータを取得中...</span>
                  </div>
                ) : activeVoiceList.length > 0 ? (
                  <div className="grid grid-cols-1 gap-2.5 max-h-[520px] overflow-y-auto pr-1 scrollbar-thin">
                    {activeVoiceList.map((v, idx) => {
                      const isPlaying = playingVoiceClip === v.AudioClip;
                      return (
                        <div
                          key={`${v.Group}-${idx}`}
                          className={`p-3.5 rounded-xl border transition flex items-start gap-3 ${
                            isPlaying
                              ? "bg-sky-50/90 border-sky-400 shadow-xs"
                              : "bg-white border-slate-200/80 hover:border-sky-200"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handlePlayVoice(v.AudioClip)}
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition cursor-pointer ${
                              isPlaying
                                ? "bg-sky-600 text-white shadow-sm"
                                : "bg-slate-100 text-slate-700 hover:bg-sky-500 hover:text-white"
                            }`}
                          >
                            {isPlaying ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                          </button>
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="text-xs font-black text-sky-700">
                              {formatVoiceGroupLabel(v.Group)}
                            </div>
                            {v.Transcription ? (
                              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                                {v.Transcription}
                              </p>
                            ) : (
                              <p className="text-xs text-slate-400 italic">（字幕テキストなし）</p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-12 text-center text-xs text-slate-400">
                    このカテゴリのボイスはありません。
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: Official Media Cards, Banners, Comics & Fankit */}
            {activeTab === "media" && selectedStudent && (
              <StudentOfficialMediaTab
                studentId={selectedStudent.id}
                studentName={selectedStudent.name}
                baseName={selectedStudent.baseName}
              />
            )}
          </div>
        </section>
      </main>

      {/* Mobile Floating Bottom-Left View Switcher Button */}
      <div className="lg:hidden fixed bottom-4 left-4 z-40">
        {mobileView === "detail" ? (
          <button
            type="button"
            onClick={() => {
              setMobileView("list");
              if (typeof window !== "undefined") {
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            }}
            className="-skew-x-12 px-4 py-2.5 rounded-sm bg-[#162235]/95 hover:bg-[#0284c7] text-white text-xs font-black shadow-xl border-l-4 border-[#00aeef] border border-white/20 backdrop-blur-md active:scale-95 transition cursor-pointer flex items-center"
          >
            <span className="skew-x-12 inline-flex items-center gap-2">
              <Users className="w-4 h-4 text-[#38bdf8]" />
              <span>生徒一覧へ</span>
              <span className="px-1.5 py-0.5 rounded-full bg-sky-500/30 text-sky-200 text-[10px]">
                {filteredStudents.length}
              </span>
            </span>
          </button>
        ) : (
          selectedStudent && (
            <button
              type="button"
              onClick={() => {
                setMobileView("detail");
                if (typeof window !== "undefined") {
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
              className="-skew-x-12 pr-4 pl-2 py-1.5 rounded-sm bg-gradient-to-r from-[#0284c7] to-[#00aeef] hover:brightness-110 text-white text-xs font-black shadow-xl border border-white/30 backdrop-blur-md active:scale-95 transition cursor-pointer flex items-center"
            >
              <span className="skew-x-12 inline-flex items-center gap-2">
                <img
                  src={getStudentCollectionR2Url(selectedStudent.id)}
                  alt={selectedStudent.name}
                  onError={(e) => {
                    const img = e.currentTarget as HTMLImageElement;
                    const fb = toR2AssetUrl(
                      `https://schaledb.com/images/student/icon/${selectedStudent.id}.webp`
                    );
                    if (img.src !== fb) img.src = fb;
                  }}
                  className="w-6 h-6 rounded-full object-cover object-center border border-white/60"
                />
                <span>{selectedStudent.name} の詳細へ ▶</span>
              </span>
            </button>
          )
        )}
      </div>

      {/* Full-Screen Responsive 3-Column Filter Modal (All Filters + 52 Clubs in 1 Screen) */}
      {showFilterDrawer && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4"
          onClick={() => setShowFilterDrawer(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="生徒詳細絞り込みフィルター"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[1260px] max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-sky-200 flex flex-col overflow-hidden"
          >
            {/* Modal Header + 3-Tab Switcher */}
            <div className="border-b border-sky-100 bg-sky-50/80 shrink-0">
              <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 text-sm font-black text-[#163a63]">
                    <SlidersHorizontal className="w-4 h-4 text-[#00aeef]" />
                    詳細絞り込みフィルター
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-sky-200 text-xs font-black text-[#0284c7]">
                    該当 {filteredStudents.length} / {STUDENTS_CATALOG.length} 人
                  </span>
                  {activeFilterCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#2b6cb0] text-white text-[10px] font-black">
                      選択中 {activeFilterCount}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 text-xs font-black transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      リセット
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowFilterDrawer(false)}
                    className="inline-flex items-center gap-1 px-3.5 py-1 rounded-xl bg-[#00aeef] hover:bg-[#0284c7] text-white text-xs font-black shadow-2xs transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    完了して閉じる
                  </button>
                </div>
              </div>

              {/* Modal Section Tabs */}
              <div className="px-4 pb-2 flex flex-wrap items-center gap-1.5">
                {[
                  {
                    key: "basic" as const,
                    label: "基本・学園・部活",
                    count: basicFilterCount,
                  },
                  {
                    key: "skills" as const,
                    label: "EX / NS / PS / SS 性能絞込",
                    count: skillFilterCount,
                  },
                  {
                    key: "weapon" as const,
                    label: "固有武器 (★2/★3)・戦地変化",
                    count: weaponFilterCount,
                  },
                ].map((tb) => {
                  const active = filterModalTab === tb.key;
                  return (
                    <button
                      key={tb.key}
                      type="button"
                      onClick={() => setFilterModalTab(tb.key)}
                      className={`px-3 py-1 rounded-xl text-xs font-black inline-flex items-center gap-1.5 transition cursor-pointer ${
                        active
                          ? "bg-[#163a63] text-white shadow-2xs"
                          : "bg-white text-slate-700 border border-sky-200 hover:bg-sky-100/70"
                      }`}
                    >
                      <span>{tb.label}</span>
                      {tb.count > 0 && (
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                            active
                              ? "bg-[#00aeef] text-white"
                              : "bg-sky-100 text-[#0284c7]"
                          }`}
                        >
                          {tb.count}
                        </span>
                      )}
                    </button>
                  );
                })}
                {!isFullCatalogLoaded && (filterModalTab === "skills" || filterModalTab === "weapon") && (
                  <span className="text-[11px] font-bold text-amber-600 ml-2">
                    ※ スキル・固有詳細データ読込中...
                  </span>
                )}
              </div>
            </div>

            {filterModalTab === "basic" && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3.5 p-3.5 sm:p-4 overflow-y-auto text-xs">
              {/* Column 1 (4 cols): Role / Star / Availability / Bullet / Armor / Position / Weapon */}
              <div className="lg:col-span-4 space-y-2.5">
                {/* 役割 & ポジション */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <div className="text-[11px] font-black text-slate-700">役割</div>
                    <div className="flex flex-wrap gap-1">
                      {(["STRIKER", "SPECIAL"] as const).map((sq) => {
                        const active = selectedSquadTypes.includes(sq);
                        return (
                          <button
                            key={sq}
                            type="button"
                            onClick={() => toggleItem(selectedSquadTypes, sq, setSelectedSquadTypes)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-black italic tracking-wide transition cursor-pointer shadow-2xs ${
                              active
                                ? sq === "STRIKER"
                                  ? "bg-[#d92626] text-white ring-2 ring-rose-300"
                                  : "bg-[#0073e6] text-white ring-2 ring-sky-300"
                                : sq === "STRIKER"
                                ? "bg-[#eef2f6] hover:bg-slate-200 text-[#d92626]"
                                : "bg-[#eef2f6] hover:bg-slate-200 text-[#0073e6]"
                            }`}
                          >
                            {sq}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] font-black text-slate-700">ポジション</div>
                    <div className="flex flex-wrap gap-1">
                      {(["FRONT", "MIDDLE", "BACK"] as const).map((pos) => {
                        const active = selectedPositions.includes(pos);
                        return (
                          <button
                            key={pos}
                            type="button"
                            onClick={() => toggleItem(selectedPositions, pos, setSelectedPositions)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-black tracking-wide transition cursor-pointer shadow-2xs ${
                              active
                                ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                                : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                            }`}
                          >
                            {pos}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* クラス (タンク / アタッカー / ヒーラー / サポーター / T.S) */}
                <div className="space-y-1">
                  <div className="text-[11px] font-black text-slate-700">クラス</div>
                  <div className="flex flex-wrap gap-1">
                    {(["タンク", "アタッカー", "ヒーラー", "サポーター", "T.S"] as const).map((role) => {
                      const active = selectedRoles.includes(role);
                      return (
                        <button
                          key={role}
                          type="button"
                          onClick={() => toggleItem(selectedRoles, role, setSelectedRoles)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                          }`}
                        >
                          <img
                            src={getRoleIconUrl(role)}
                            alt=""
                            className={`w-3.5 h-3.5 object-contain ${active ? "" : "brightness-0"}`}
                          />
                          <span>{role}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* レア度 / 入手方法 */}
                <div className="space-y-1">
                  <div className="text-[11px] font-black text-slate-700">レア度 / 入手方法</div>
                  <div className="flex flex-wrap gap-1">
                    {[1, 2, 3].map((star) => {
                      const active = selectedStars.includes(star);
                      return (
                        <button
                          key={star}
                          type="button"
                          onClick={() => toggleItem(selectedStars, star, setSelectedStars)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-black tracking-tight transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-amber-300 ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                          }`}
                        >
                          {"★".repeat(star)}
                        </button>
                      );
                    })}
                    {AVAILABILITY_FILTER_LABELS.map((av) => {
                      const active = selectedAvailabilities.includes(av.value);
                      return (
                        <button
                          key={av.value}
                          type="button"
                          onClick={() => toggleItem(selectedAvailabilities, av.value, setSelectedAvailabilities)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                          }`}
                        >
                          {av.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 攻撃タイプ */}
                <div className="space-y-1">
                  <div className="text-[11px] font-black text-slate-700">攻撃タイプ</div>
                  <div className="flex flex-wrap gap-1">
                    {(["爆発", "貫通", "神秘", "振動"] as const).map((b) => {
                      const active = selectedBulletTypes.includes(b);
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() => toggleItem(selectedBulletTypes, b, setSelectedBulletTypes)}
                          className={`inline-flex items-center gap-1 pl-1 pr-2.5 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                              BULLET_BG_HEX[b] || "bg-slate-700"
                            }`}
                          >
                            <img
                              src={toR2AssetUrl("https://schaledb.com/images/ui/Type_Attack.png")}
                              alt=""
                              className="w-3 h-3 object-contain"
                            />
                          </span>
                          <span>{b}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 防御タイプ */}
                <div className="space-y-1">
                  <div className="text-[11px] font-black text-slate-700">防御タイプ</div>
                  <div className="flex flex-wrap gap-1">
                    {(["軽装備", "重装甲", "複合装甲", "特殊装甲", "弾力装甲"] as const).map((ar) => {
                      const active = selectedArmorTypes.includes(ar);
                      return (
                        <button
                          key={ar}
                          type="button"
                          onClick={() => toggleItem(selectedArmorTypes, ar, setSelectedArmorTypes)}
                          className={`inline-flex items-center gap-1 pl-1 pr-2.5 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                              ARMOR_BG_HEX[ar] || "bg-slate-700"
                            }`}
                          >
                            <img
                              src={toR2AssetUrl("https://schaledb.com/images/ui/Type_Defense.png")}
                              alt=""
                              className="w-3 h-3 object-contain"
                            />
                          </span>
                          <span>{ar}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 銃器 (武器種) */}
                <div className="space-y-1">
                  <div className="text-[11px] font-black text-slate-700">銃器 (武器種)</div>
                  <div className="flex flex-wrap gap-1">
                    {allWeaponTypes.map((wt) => {
                      const active = selectedWeaponTypes.includes(wt);
                      return (
                        <button
                          key={wt}
                          type="button"
                          onClick={() => toggleItem(selectedWeaponTypes, wt, setSelectedWeaponTypes)}
                          className={`px-2 py-0.5 rounded-full text-[11px] font-black italic transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                          }`}
                        >
                          {wt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Column 2 (3 cols): Equipment / Terrain / Alts / School */}
              <div className="lg:col-span-3 space-y-2.5 lg:border-x lg:border-slate-100 lg:px-3">
                {/* 装備 / 愛用品 / 遮蔽物 */}
                <div className="space-y-1">
                  <div className="text-[11px] font-black text-slate-700">装備 / 愛用品 / 遮蔽物</div>
                  <div className="flex flex-wrap gap-1">
                    {allEquipmentTypes.map((eq) => {
                      const active = selectedEquipments.includes(eq);
                      return (
                        <button
                          key={eq}
                          type="button"
                          onClick={() => toggleItem(selectedEquipments, eq, setSelectedEquipments)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                          }`}
                        >
                          <img
                            src={getEquipmentInvenIconUrl(eq)}
                            alt=""
                            className={`w-3.5 h-3.5 object-contain ${active ? "" : "brightness-0 opacity-85"}`}
                          />
                          <span>{eq}</span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setFilterGear((v) => (v === "yes" ? "all" : "yes"))}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                        filterGear === "yes"
                          ? "bg-pink-600 text-white ring-2 ring-pink-300"
                          : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                      }`}
                    >
                      <span>愛用品あり</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterCover((v) => (v === "yes" ? "all" : "yes"))}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                        filterCover === "yes"
                          ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                          : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                      }`}
                    >
                      <img
                        src={toR2AssetUrl("https://schaledb.com/images/ui/Combat_Icon_Cover_Ally.png")}
                        alt=""
                        className="w-3.5 h-3.5 object-contain"
                      />
                      <span>遮蔽物</span>
                    </button>
                  </div>
                </div>

                {/* 戦地適性 */}
                <div className="space-y-1">
                  <div className="text-[11px] font-black text-slate-700">戦地適性</div>
                  <div className="space-y-1">
                    {[
                      {
                        key: "Street",
                        label: "市街地",
                        icon: toR2AssetUrl("https://schaledb.com/images/ui/Terrain_Street.png"),
                        state: selectedStreetGrades,
                        setter: setSelectedStreetGrades,
                      },
                      {
                        key: "Outdoor",
                        label: "屋外",
                        icon: toR2AssetUrl("https://schaledb.com/images/ui/Terrain_Outdoor.png"),
                        state: selectedOutdoorGrades,
                        setter: setSelectedOutdoorGrades,
                      },
                      {
                        key: "Indoor",
                        label: "屋内",
                        icon: toR2AssetUrl("https://schaledb.com/images/ui/Terrain_Indoor.png"),
                        state: selectedIndoorGrades,
                        setter: setSelectedIndoorGrades,
                      },
                    ].map((ter) => (
                      <div key={ter.key} className="flex flex-wrap items-center gap-1">
                        <span
                          className="inline-flex items-center gap-1 w-14 shrink-0 text-[11px] font-bold text-slate-800"
                          title={ter.label}
                        >
                          <img src={ter.icon} alt="" className="w-4 h-4 object-contain brightness-0 opacity-85" />
                          <span>{ter.label}</span>
                        </span>
                        {(["D", "C", "B", "A", "S"] as const).map((g) => {
                          const active = ter.state.includes(g);
                          return (
                            <button
                              key={g}
                              type="button"
                              onClick={() => toggleItem(ter.state, g, ter.setter)}
                              className={`inline-flex items-center gap-0.5 pl-1 pr-1.5 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                                active
                                  ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                                  : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                              }`}
                            >
                              <img
                                src={getAdaptResultIconUrl(g)}
                                alt={g}
                                className="w-3.5 h-3.5 object-contain"
                              />
                              <span>{g}</span>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>

                {/* 衣装違いの数 */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1 flex-wrap">
                    <span className="text-[11px] font-black text-slate-700">衣装違いの数</span>
                    <div className="flex items-center gap-2 flex-wrap">
                      <label className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-600 cursor-pointer hover:text-slate-900">
                        <input
                          type="checkbox"
                          checked={hideCostumeAlts}
                          onChange={(e) => setHideCostumeAlts(e.target.checked)}
                          className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                        />
                        <span>衣装違い非表示</span>
                      </label>
                      <label className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-600 cursor-pointer hover:text-slate-900">
                        <input
                          type="checkbox"
                          checked={groupByBaseStudent}
                          onChange={(e) => setGroupByBaseStudent(e.target.checked)}
                          className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                        />
                        <span>同一生徒をまとめる</span>
                      </label>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {[
                      { key: "0", label: "0着" },
                      { key: "1", label: "1着" },
                      { key: "2", label: "2着" },
                      { key: "3+", label: "3着以上" },
                    ].map((item) => {
                      const active = selectedAltCounts.includes(item.key);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => toggleItem(selectedAltCounts, item.key, setSelectedAltCounts)}
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 学園 */}
                <div className="space-y-1">
                  <div className="text-[11px] font-black text-slate-700">学園</div>
                  <div className="flex flex-wrap gap-1">
                    {allSchoolEntries.map(({ school, schoolCode }) => {
                      const active = selectedSchools.includes(school);
                      return (
                        <button
                          key={school}
                          type="button"
                          onClick={() => toggleItem(selectedSchools, school, setSelectedSchools)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                          }`}
                        >
                          <img
                            src={getSchoolIconUrl(schoolCode)}
                            alt=""
                            className={`w-3.5 h-3.5 object-contain ${active ? "" : "brightness-0 opacity-85"}`}
                          />
                          <span>{school}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Column 3 (5 cols): All Clubs visible together on the same screen */}
              <div className="lg:col-span-5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-black text-slate-700">
                      部活 ({allClubs.length})
                    </span>
                    {schoolClubSet.size > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold">
                        選択学園を先頭表示
                      </span>
                    )}
                    {selectedClubs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedClubs([])}
                        className="text-[10.5px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        クリア ({selectedClubs.length})
                      </button>
                    )}
                  </div>
                  <div className="relative w-40 sm:w-44">
                    <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={clubFilterQuery}
                      onChange={(e) => setClubFilterQuery(e.target.value)}
                      placeholder="部活名で絞込..."
                      className="w-full pl-6 pr-5 py-0.5 rounded-full bg-slate-50 border border-slate-200 text-[11px] text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#00aeef]"
                    />
                    {clubFilterQuery && (
                      <button
                        type="button"
                        onClick={() => setClubFilterQuery("")}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1 p-2 bg-slate-50/80 rounded-xl border border-slate-200/80">
                  {displayedClubs.map((cl) => {
                    const active = selectedClubs.includes(cl);
                    const isSchoolMatch = schoolClubSet.has(cl);
                    return (
                      <button
                        key={cl}
                        type="button"
                        onClick={() => toggleItem(selectedClubs, cl, setSelectedClubs)}
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                          active
                            ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300 shadow-2xs"
                            : isSchoolMatch
                            ? "bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-300"
                            : "bg-white hover:bg-slate-200 text-slate-800 border border-slate-200/70"
                        }`}
                      >
                        {cl}
                      </button>
                    );
                  })}
                  {displayedClubs.length === 0 && (
                    <span className="text-[11px] text-slate-400 py-2">
                      該当する部活がありません
                    </span>
                  )}
                </div>
              </div>

              {/* Full-width row: 使用するオーパーツ (20種) */}
              <div className="lg:col-span-12 border-t border-slate-100 pt-2.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-black text-slate-700">
                      使用するオーパーツ ({OOPART_CATALOG.length}種)
                    </span>
                    <div className="inline-flex items-center rounded-full bg-slate-100 p-0.5 border border-slate-200/80">
                      {(["or", "and"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setOopartMatchMode(m)}
                          className={`px-2 py-0.2 rounded-full text-[10px] font-black uppercase transition cursor-pointer ${
                            oopartMatchMode === m
                              ? "bg-[#2b6cb0] text-white shadow-2xs"
                              : "text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          {m === "or" ? "いずれか (OR)" : "両方一致 (AND)"}
                        </button>
                      ))}
                    </div>
                  </div>
                  {selectedOoparts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedOoparts([])}
                      className="text-[10.5px] font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      クリア ({selectedOoparts.length})
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1">
                  {OOPART_CATALOG.map((oop) => {
                    const active = selectedOoparts.includes(oop.id);
                    return (
                      <button
                        key={oop.id}
                        type="button"
                        onClick={() => toggleItem(selectedOoparts, oop.id, setSelectedOoparts)}
                        className={`inline-flex items-center gap-1 pl-1 pr-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs ${
                          active
                            ? "bg-amber-600 text-white ring-2 ring-amber-300"
                            : "bg-[#eef2f6] hover:bg-slate-200 text-slate-900"
                        }`}
                      >
                        <img
                          src={getOopartIconUrl(oop.icon)}
                          alt=""
                          onError={(e) => {
                            const img = e.currentTarget as HTMLImageElement;
                            if (!img.dataset.fb) {
                              img.dataset.fb = "1";
                              img.src = toR2MirrorApiUrl(
                                `https://schaledb.com/images/item/icon/${oop.icon}.webp`
                              );
                            }
                          }}
                          className="w-4 h-4 object-contain shrink-0"
                        />
                        <span>{oop.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            )}

            {/* Tab 2: EX / NS / PS / SS Performance + Target + Structured Tags */}
            {filterModalTab === "skills" && (() => {
              const effCounts = new Map<SkillEffectTag, number>();
              const activeSlotsList: SkillSlotKey[] =
                selectedSkillSlots.length > 0
                  ? selectedSkillSlots
                  : ["ex", "normal", "passive", "sub"];
              for (const tag of SKILL_EFFECT_ORDER) effCounts.set(tag, 0);
              for (const st of STUDENTS_CATALOG) {
                const cap = studentCapabilitiesMap.get(st.id);
                if (!cap) continue;
                const slotSeen = new Set<SkillEffectTag>();
                for (const s of activeSlotsList) {
                  for (const e of cap.slots[s].effects) slotSeen.add(e);
                }
                for (const e of slotSeen) effCounts.set(e, (effCounts.get(e) || 0) + 1);
              }

              return (
                <div className="p-3.5 sm:p-4 overflow-y-auto space-y-3 text-xs">
                  {/* Row 1: Slot + Target + EX Cost + Match Mode */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 rounded-xl bg-sky-50/60 border border-sky-200/80">
                    <div className="lg:col-span-4 space-y-1.5">
                      <div className="text-[11px] font-black text-slate-800">
                        ① 対象スキル枠 <span className="text-slate-400 font-semibold">(未選択で全枠)</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {SKILL_SLOT_OPTIONS.map((sl) => {
                          const active = selectedSkillSlots.includes(sl.key);
                          return (
                            <button
                              key={sl.key}
                              type="button"
                              onClick={() => toggleItem(selectedSkillSlots, sl.key, setSelectedSkillSlots)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-black transition cursor-pointer ${
                                active
                                  ? `${sl.badgeCls} ring-2 ring-sky-300 shadow-2xs`
                                  : "bg-white hover:bg-slate-100 text-slate-700 border border-slate-200"
                              }`}
                            >
                              {sl.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="lg:col-span-5 space-y-1.5">
                      <div className="text-[11px] font-black text-slate-800">
                        ② 対象 (自分 / 味方 / 敵)
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {TARGET_OPTIONS.map((tgt) => {
                          const active = selectedSkillTargets.includes(tgt.key);
                          return (
                            <button
                              key={tgt.key}
                              type="button"
                              title={tgt.desc}
                              onClick={() => toggleItem(selectedSkillTargets, tgt.key, setSelectedSkillTargets)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                                active
                                  ? "bg-indigo-600 text-white ring-2 ring-indigo-300 shadow-2xs"
                                  : "bg-white hover:bg-indigo-50 text-slate-800 border border-slate-200"
                              }`}
                            >
                              {tgt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="lg:col-span-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-black text-slate-800">③ EXコスト ＆ 一致条件</span>
                        <div className="inline-flex rounded-lg bg-white border border-slate-200 p-0.5 text-[10px] font-black">
                          {(["and", "or"] as const).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setSkillMatchMode(m)}
                              className={`px-2 py-0.5 rounded-md cursor-pointer ${
                                skillMatchMode === m
                                  ? "bg-[#163a63] text-white"
                                  : "text-slate-500 hover:text-slate-800"
                              }`}
                            >
                              {m.toUpperCase()}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {[
                          { key: "2-", label: "2以下" },
                          { key: "3", label: "3" },
                          { key: "4", label: "4" },
                          { key: "5", label: "5" },
                          { key: "6+", label: "6以上" },
                        ].map((cb) => {
                          const active = selectedExCosts.includes(cb.key);
                          return (
                            <button
                              key={cb.key}
                              type="button"
                              onClick={() => toggleItem(selectedExCosts, cb.key, setSelectedExCosts)}
                              className={`px-2 py-0.5 rounded-full text-[11px] font-black transition cursor-pointer ${
                                active
                                  ? "bg-slate-900 text-amber-300 ring-2 ring-amber-300"
                                  : "bg-white hover:bg-slate-100 text-slate-700 border border-slate-200"
                              }`}
                            >
                              {cb.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Row 2: 4-Group Structured Effect Tags */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {SKILL_EFFECT_GROUP_META.map((grp) => {
                      const tags = SKILL_EFFECT_ORDER.filter(
                        (k) => SKILL_EFFECT_META[k].group === grp.key
                      );
                      return (
                        <div
                          key={grp.key}
                          className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-2"
                        >
                          <div className={`text-[11px] font-black ${grp.headerCls}`}>
                            {grp.label}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {tags.map((tagKey) => {
                              const meta = SKILL_EFFECT_META[tagKey];
                              const active = selectedSkillEffects.includes(tagKey);
                              const cnt = effCounts.get(tagKey) || 0;
                              return (
                                <button
                                  key={tagKey}
                                  type="button"
                                  onClick={() => toggleItem(selectedSkillEffects, tagKey, setSelectedSkillEffects)}
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold border transition cursor-pointer inline-flex items-center gap-1 ${
                                    active
                                      ? "bg-[#2b6cb0] text-white border-[#2b6cb0] ring-2 ring-sky-300 shadow-2xs"
                                      : `${meta.pillCls} hover:brightness-95`
                                  }`}
                                >
                                  <span>{meta.label}</span>
                                  <span
                                    className={`text-[9.5px] font-mono ${
                                      active ? "text-sky-200" : "opacity-65"
                                    }`}
                                  >
                                    {cnt}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Tab 3: Unique Weapon ★2 / ★3 & Terrain Upgrade Ultra-Detailed Search */}
            {filterModalTab === "weapon" && (() => {
              const transCounts = new Map<string, number>();
              const ps2Counts = new Map<string, number>();
              for (const tr of WEAPON_TERRAIN_TRANSITIONS) transCounts.set(tr, 0);
              for (const stName of PS2_STAT_OPTIONS) ps2Counts.set(stName, 0);
              for (const st of STUDENTS_CATALOG) {
                const cap = studentCapabilitiesMap.get(st.id);
                if (!cap) continue;
                if (cap.weapon3.transition) {
                  transCounts.set(
                    cap.weapon3.transition,
                    (transCounts.get(cap.weapon3.transition) || 0) + 1
                  );
                }
                for (const stat of cap.weapon2.allAffectedStats) {
                  ps2Counts.set(stat, (ps2Counts.get(stat) || 0) + 1);
                }
              }

              return (
                <div className="p-3.5 sm:p-4 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-3.5 text-xs">
                  {/* Left: Weapon ★3 Terrain Transitions & Post-Weapon Grades */}
                  <div className="lg:col-span-6 space-y-3 p-3 rounded-xl bg-violet-50/40 border border-violet-200/80">
                    <div className="text-xs font-black text-violet-900 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-violet-600" />
                      固有武器 ★3 解放時：戦地適性の変化詳細
                    </div>

                    <div className="space-y-1">
                      <div className="text-[11px] font-black text-slate-700">
                        変化パターン別 (強化前 → ★3強化後)
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {WEAPON_TERRAIN_TRANSITIONS.map((tr) => {
                          const active = selectedWeaponTransitions.includes(tr);
                          return (
                            <button
                              key={tr}
                              type="button"
                              onClick={() =>
                                toggleItem(selectedWeaponTransitions, tr, setSelectedWeaponTransitions)
                              }
                              className={`px-2.5 py-1 rounded-full text-[11px] font-black transition cursor-pointer inline-flex items-center gap-1 ${
                                active
                                  ? "bg-violet-600 text-white ring-2 ring-violet-300 shadow-2xs"
                                  : "bg-white hover:bg-violet-100/70 text-slate-800 border border-violet-200"
                              }`}
                            >
                              <span>{tr}</span>
                              <span className={`text-[10px] font-mono ${active ? "text-violet-200" : "text-slate-400"}`}>
                                ({transCounts.get(tr) || 0})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <div className="text-[11px] font-black text-slate-700">強化される戦地</div>
                        <div className="flex flex-wrap gap-1">
                          {(
                            [
                              { key: "Street", label: "市街地" },
                              { key: "Outdoor", label: "屋外" },
                              { key: "Indoor", label: "屋内" },
                            ] as const
                          ).map((wt) => {
                            const active = selectedWeaponTerrains.includes(wt.key);
                            return (
                              <button
                                key={wt.key}
                                type="button"
                                onClick={() =>
                                  toggleItem(selectedWeaponTerrains, wt.key, setSelectedWeaponTerrains)
                                }
                                className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                                  active
                                    ? "bg-violet-600 text-white ring-2 ring-violet-300"
                                    : "bg-white hover:bg-violet-100 text-slate-800 border border-slate-200"
                                }`}
                              >
                                {wt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="text-[11px] font-black text-slate-700">上昇段階幅</div>
                        <div className="flex flex-wrap gap-1">
                          {[
                            { val: 1, label: "+1段階 (通常)" },
                            { val: 2, label: "+2段階 (D→B / C→A等)" },
                          ].map((dl) => {
                            const active = selectedWeaponDeltas.includes(dl.val);
                            return (
                              <button
                                key={dl.val}
                                type="button"
                                onClick={() => toggleItem(selectedWeaponDeltas, dl.val, setSelectedWeaponDeltas)}
                                className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                                  active
                                    ? "bg-violet-600 text-white ring-2 ring-violet-300"
                                    : "bg-white hover:bg-violet-100 text-slate-800 border border-slate-200"
                                }`}
                              >
                                {dl.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-1 border-t border-violet-200/70">
                      <div className="text-[11px] font-black text-slate-700">
                        固有★3強化後の最終戦地適性 (SS含む)
                      </div>
                      {[
                        {
                          label: "市街地 (後)",
                          state: selectedWeaponFinalStreet,
                          setter: setSelectedWeaponFinalStreet,
                        },
                        {
                          label: "屋外 (後)",
                          state: selectedWeaponFinalOutdoor,
                          setter: setSelectedWeaponFinalOutdoor,
                        },
                        {
                          label: "屋内 (後)",
                          state: selectedWeaponFinalIndoor,
                          setter: setSelectedWeaponFinalIndoor,
                        },
                      ].map((row) => (
                        <div key={row.label} className="flex flex-wrap items-center gap-1">
                          <span className="w-16 text-[11px] font-bold text-slate-700 shrink-0">
                            {row.label}
                          </span>
                          {(["B", "A", "S", "SS"] as const).map((g) => {
                            const active = row.state.includes(g);
                            return (
                              <button
                                key={g}
                                type="button"
                                onClick={() => toggleItem(row.state, g, row.setter)}
                                className={`inline-flex items-center gap-1 pl-1 pr-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                                  active
                                    ? "bg-violet-600 text-white ring-2 ring-violet-300"
                                    : "bg-white hover:bg-violet-100 text-slate-800 border border-slate-200"
                                }`}
                              >
                                <img
                                  src={getAdaptResultIconUrl(g)}
                                  alt={g}
                                  className="w-3.5 h-3.5 object-contain"
                                />
                                <span>{g}</span>
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Right: Weapon ★2 PS+ & 愛用品T2 NS+ Detailed Stat Changes */}
                  <div className="lg:col-span-6 space-y-3 p-3 rounded-xl bg-indigo-50/40 border border-indigo-200/80">
                    <div className="text-xs font-black text-indigo-900">
                      固有武器 ★2 (PS+) ＆ 愛用品T2 (NS+) 変化内容
                    </div>

                    <div className="space-y-1">
                      <div className="text-[11px] font-black text-slate-700">変化タイプ</div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleItem(selectedPs2ChangeKinds, "add_new", setSelectedPs2ChangeKinds)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                            selectedPs2ChangeKinds.includes("add_new")
                              ? "bg-emerald-600 text-white ring-2 ring-emerald-300"
                              : "bg-white hover:bg-emerald-50 text-slate-800 border border-slate-200"
                          }`}
                        >
                          PS+で新効果を追加
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleItem(selectedPs2ChangeKinds, "boost_existing", setSelectedPs2ChangeKinds)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                            selectedPs2ChangeKinds.includes("boost_existing")
                              ? "bg-indigo-600 text-white ring-2 ring-indigo-300"
                              : "bg-white hover:bg-indigo-50 text-slate-800 border border-slate-200"
                          }`}
                        >
                          PSの既存効果を強化
                        </button>
                        <button
                          type="button"
                          onClick={() => setFilterGearNsPlusOnly((v) => !v)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                            filterGearNsPlusOnly
                              ? "bg-pink-600 text-white ring-2 ring-pink-300"
                              : "bg-white hover:bg-pink-50 text-slate-800 border border-slate-200"
                          }`}
                        >
                          愛用品T2 (NS+) 強化あり
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-black text-slate-700">
                        PS+ (固有★2) で追加・強化されるステータス (AND絞込)
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {PS2_STAT_OPTIONS.map((stat) => {
                          const active = selectedPs2Stats.includes(stat);
                          const cnt = ps2Counts.get(stat) || 0;
                          return (
                            <button
                              key={stat}
                              type="button"
                              onClick={() => toggleItem(selectedPs2Stats, stat, setSelectedPs2Stats)}
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 ${
                                active
                                  ? "bg-indigo-600 text-white ring-2 ring-indigo-300 shadow-2xs"
                                  : "bg-white hover:bg-indigo-50 text-slate-800 border border-slate-200"
                              }`}
                            >
                              <span>{stat}</span>
                              <span className={`text-[9.5px] font-mono ${active ? "text-indigo-200" : "text-slate-400"}`}>
                                {cnt}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Grand Fullscreen Theater Modal (大画面シアターモード) */}
      {showTheaterModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/95 flex flex-col p-3 sm:p-6">
          <div className="flex items-center justify-between gap-4 pb-3 text-white">
            <div className="flex items-center gap-3">
              <img
                src={getStudentCollectionR2Url(selectedStudent.id)}
                alt={selectedStudent.name}
                onError={(e) => {
                  const img = e.currentTarget as HTMLImageElement;
                  const fb = toR2AssetUrl(
                    `https://schaledb.com/images/student/icon/${selectedStudent.id}.webp`
                  );
                  if (img.src !== fb) img.src = fb;
                }}
                className="w-10 h-10 rounded-xl object-cover object-center border border-sky-400/50"
              />
              <div>
                <h2 className="text-base sm:text-lg font-black flex items-center gap-2">
                  <span>{selectedStudent.name}</span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30">
                    シアターモード
                  </span>
                </h2>
                <p className="text-xs text-slate-400">
                  {selectedStudent.schoolLong} / {selectedStudent.club} （CV: {selectedStudent.cv}）
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowTheaterModal(false)}
              className="p-2 rounded-xl bg-white/10 hover:bg-rose-600 text-white transition cursor-pointer"
              title="シアターモードを閉じる"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 min-h-0">{renderShowcaseContent(true)}</div>
        </div>
      )}

      {/* MomoTalk Window Modal */}
      {momoModalStudent && db && (
        <MomoTalkWindowModal
          episodes={db.episodes}
          characters={db.characters}
          onClose={() => setMomoModalStudent(null)}
          onSelectEpisodeToRead={(epId) => {
            setMomoModalStudent(null);
            router.push(`/story?ep=${encodeURIComponent(epId)}`);
          }}
          initialCharId={selectedStudent.bondStudentId}
          initialStudentName={momoModalStudent}
        />
      )}
    </div>
  );
}

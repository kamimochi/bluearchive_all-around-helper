import { toR2AssetUrl } from "@/lib/r2Assets";
import type { SkillBuffEffect } from "@/lib/studentStatCalc";

// R2 serves cache-Control immutable on collection portraits; bump query for refreshed portraits
export const COLLECTION_CACHE_BUSTER: Record<number, string> = {
  10154: "?v=2",
  20064: "?v=2",
};

export function getStudentCollectionSourceUrl(studentId: number): string {
  return `https://schaledb.com/images/student/collection/${studentId}.webp`;
}

export function getStudentCollectionR2Url(studentId: number): string {
  const suffix = COLLECTION_CACHE_BUSTER[studentId] || "";
  return `${toR2AssetUrl(getStudentCollectionSourceUrl(studentId))}${suffix}`;
}

export interface SkillInfo {
  name: string;
  desc: string;
  parameters: string[][];
  cost: number[] | null;
  icon: string;
  buffs?: SkillBuffEffect[];
}

export interface StudentCatalogItem {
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

export interface VoiceEntry {
  Group: string;
  AudioClip: string;
  Transcription?: string;
}

export type StudentVoicesMap = Record<string, Record<string, VoiceEntry[]>>;

export const BULLET_BG_HEX: Record<string, string> = {
  爆発: "bg-[#b91c1c]",
  貫通: "bg-[#c27803]",
  神秘: "bg-[#1e5e94]",
  振動: "bg-[#8638a8]",
  分解: "bg-[#0f766e]",
};

export const ARMOR_BG_HEX: Record<string, string> = {
  軽装備: "bg-[#b91c1c]",
  重装甲: "bg-[#c27803]",
  特殊装甲: "bg-[#1e5e94]",
  弾力装甲: "bg-[#8638a8]",
  複合装甲: "bg-[#0f766e]",
};

export const ROLE_ICON_CODE: Record<string, string> = {
  タンク: "Tanker",
  アタッカー: "DamageDealer",
  ヒーラー: "Healer",
  サポーター: "Supporter",
  "T.S": "Vehicle",
};

export const EQUIP_ICON_CODE: Record<string, string> = {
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

export const GRADE_TO_INDEX: Record<string, number> = {
  D: 0,
  C: 1,
  B: 2,
  A: 3,
  S: 4,
  SS: 5,
};

export const AVAILABILITY_FILTER_LABELS: { value: string; label: string }[] = [
  { value: "恒常", label: "通常募集" },
  { value: "限定", label: "限定募集" },
  { value: "イベント配布", label: "イベント報酬" },
  { value: "フェス限定", label: "周年記念募集" },
  { value: "アーカイブ募集", label: "アーカイブ募集" },
];

export function getSchoolIconUrl(schoolCode: string): string {
  const normalized = ["Sakugawa", "Other", ""].includes(schoolCode) ? "ETC" : schoolCode;
  return toR2AssetUrl(`https://schaledb.com/images/schoolicon/${normalized}.png`);
}

export function getRoleIconUrl(roleLabelOrCode: string): string {
  const code = ROLE_ICON_CODE[roleLabelOrCode] || roleLabelOrCode || "DamageDealer";
  return toR2AssetUrl(`https://schaledb.com/images/ui/Role_${code}.png`);
}

export function getEquipmentInvenIconUrl(eqNameOrCode: string): string {
  const code = EQUIP_ICON_CODE[eqNameOrCode] || eqNameOrCode || "Hat";
  return toR2AssetUrl(`https://schaledb.com/images/ui/Icon_Inven_${code}.png`);
}

export function getAdaptResultIconUrl(gradeOrVal: string | number): string {
  const idx =
    typeof gradeOrVal === "number"
      ? Math.min(Math.max(gradeOrVal, 0), 5)
      : GRADE_TO_INDEX[gradeOrVal] ?? 0;
  return toR2AssetUrl(`https://schaledb.com/images/ui/Adaptresult${idx}.png`);
}

export const OOPART_CATALOG: { id: number; name: string; icon: string }[] = [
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

export function getOopartIconUrl(icon: string): string {
  return toR2AssetUrl(`https://schaledb.com/images/item/icon/${icon}.webp`);
}

export function formatVoiceGroupLabel(group: string): string {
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

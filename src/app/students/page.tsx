"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  getCachedDb,
  verifyPasscodeOnly,
  loadStoryDatabaseWithCache,
} from "@/lib/clientDbCache";
import {
  parseSearchQuery,
  matchesParsedQuery,
} from "@/lib/searchQueryParser";
import { getWikiFileUrl } from "@/lib/spritePortraits";
import { SpineMemorialPlayer } from "@/components/SpineMemorialPlayer";
import { MomoTalkWindowModal } from "@/components/MomoTalkView";
import { SchaleHeader } from "@/components/SchaleHeader";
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
  Lock,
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
} from "lucide-react";

interface SkillInfo {
  name: string;
  desc: string;
  parameters: string[][];
  cost: number[] | null;
  icon: string;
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
  } | null;

  hasGear: boolean;
  gear: {
    name: string;
    desc: string;
    statTypes: string[];
    statValues: number[];
  } | null;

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
}

interface VoiceEntry {
  Group: string;
  AudioClip: string;
  Transcription?: string;
}

type StudentVoicesMap = Record<string, Record<string, VoiceEntry[]>>;

let cachedCatalogData: StudentCatalogItem[] | null = null;
let cachedCatalogPromise: Promise<StudentCatalogItem[]> | null = null;

function fetchStudentsCatalog(): Promise<StudentCatalogItem[]> {
  if (cachedCatalogData) return Promise.resolve(cachedCatalogData);
  if (cachedCatalogPromise) return cachedCatalogPromise;
  cachedCatalogPromise = fetch("/data/studentsCatalog.json")
    .then((r) => (r.ok ? r.json() : []))
    .then((data: StudentCatalogItem[]) => {
      cachedCatalogData = data;
      return data;
    })
    .catch(() => []);
  return cachedCatalogPromise;
}

let cachedVoicesPromise: Promise<StudentVoicesMap> | null = null;
function fetchVoicesCatalog(): Promise<StudentVoicesMap> {
  if (cachedVoicesPromise) return cachedVoicesPromise;
  cachedVoicesPromise = fetch("https://schaledb.com/data/jp/voice.min.json")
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
  return `https://schaledb.com/images/schoolicon/${normalized}.png`;
}

function getRoleIconUrl(roleLabelOrCode: string): string {
  const code = ROLE_ICON_CODE[roleLabelOrCode] || roleLabelOrCode || "DamageDealer";
  return `https://schaledb.com/images/ui/Role_${code}.png`;
}

function getEquipmentInvenIconUrl(eqNameOrCode: string): string {
  const code = EQUIP_ICON_CODE[eqNameOrCode] || eqNameOrCode || "Hat";
  return `https://schaledb.com/images/ui/Icon_Inven_${code}.png`;
}

function getEquipmentTierIconUrl(eqNameOrCode: string, tier = 9): string {
  const code = (EQUIP_ICON_CODE[eqNameOrCode] || eqNameOrCode || "hat").toLowerCase();
  return `https://schaledb.com/images/equipment/icon/equipment_icon_${code}_tier${tier}.webp`;
}

function getAdaptResultIconUrl(gradeOrVal: string | number): string {
  const idx = typeof gradeOrVal === "number" ? Math.min(Math.max(gradeOrVal, 0), 5) : GRADE_TO_INDEX[gradeOrVal] ?? 0;
  return `https://schaledb.com/images/ui/Adaptresult${idx}.png`;
}

function getStatIconUrl(statCode: string): string {
  return `https://raw.githubusercontent.com/lonqie/SchaleDB/main/images/staticon/Stat_${statCode}.png`;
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

  // Auth state
  const [passcode, setPasscode] = useState<string>("");
  const [inputPasscode, setInputPasscode] = useState<string>("");
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loadingAuth, setLoadingAuth] = useState<boolean>(true);

  // MomoTalk modal integration
  const [db, setDb] = useState<StoryDatabase | null>(null);
  const [loadingMomoTalk, setLoadingMomoTalk] = useState<boolean>(false);
  const [momoModalStudent, setMomoModalStudent] = useState<string | null>(null);

  // Catalog state
  const [STUDENTS_CATALOG, setStudentsCatalog] = useState<StudentCatalogItem[]>(
    () => cachedCatalogData || []
  );
  const STUDENT_BY_ID = useMemo(
    () => new Map<number, StudentCatalogItem>(STUDENTS_CATALOG.map((s) => [s.id, s])),
    [STUDENTS_CATALOG]
  );

  // Selected student
  const [selectedStudentId, setSelectedStudentId] = useState<number>(10000);

  // Search, Filters & Sort
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [showSearchHelp, setShowSearchHelp] = useState<boolean>(false);
  const [showFilterDrawer, setShowFilterDrawer] = useState<boolean>(false);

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

  // Right Pane Visual Showcase & Theater Mode
  const [visualMode, setVisualMode] = useState<"sprite" | "spine" | "staticLobby">("sprite");
  const [selectedExpr, setSelectedExpr] = useState<string>("00");
  const [showSpriteBg, setShowSpriteBg] = useState<boolean>(true);
  const [showTheaterModal, setShowTheaterModal] = useState<boolean>(false);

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
  const [activeTab, setActiveTab] = useState<"stats" | "skills" | "profile" | "voice">("stats");

  // Stat & Skill calculators
  const [calcLevel, setCalcLevel] = useState<number>(90);
  const [includeWeaponStats, setIncludeWeaponStats] = useState<boolean>(false);
  const [weaponStar3Terrain, setWeaponStar3Terrain] = useState<boolean>(false);
  const [exSkillLv, setExSkillLv] = useState<number>(5);
  const [normalSkillLv, setNormalSkillLv] = useState<number>(10);
  const [passiveSkillLv, setPassiveSkillLv] = useState<number>(10);
  const [subSkillLv, setSubSkillLv] = useState<number>(10);
  const [useGearNormalSkill, setUseGearNormalSkill] = useState<boolean>(true);
  const [useWeaponPassiveSkill, setUseWeaponPassiveSkill] = useState<boolean>(true);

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

  // Initialize Auth & URL params & Catalog
  useEffect(() => {
    fetchStudentsCatalog().then((data) => {
      setStudentsCatalog(data);
      if (typeof window !== "undefined") {
        const idParam = Number(new URLSearchParams(window.location.search).get("id"));
        if (idParam && data.some((s) => s.id === idParam)) {
          setSelectedStudentId(idParam);
          setMobileView("detail");
          return;
        }
      }
      if (data.length > 0) {
        setSelectedStudentId((prev) => (data.some((s) => s.id === prev) ? prev : data[0].id));
      }
    });

    const cached = getCachedDb();
    if (cached.passcode) {
      setPasscode(cached.passcode);
      if (cached.db) setDb(cached.db);
      setIsUnlocked(true);
      setLoadingAuth(false);
      return;
    }

    const savedPass = (localStorage.getItem("ba_story_passcode") || "").trim();
    if (savedPass) {
      setPasscode(savedPass);
      handleAuth(savedPass, true);
    } else {
      setIsUnlocked(false);
      setLoadingAuth(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAuth = async (codeToTry: string, isAutoInit = false) => {
    const trimmedCode = codeToTry.trim();
    if (!trimmedCode) {
      setIsUnlocked(false);
      if (!isAutoInit) setAuthError("パスコードを入力してください。");
      setLoadingAuth(false);
      return;
    }
    setLoadingAuth(true);
    setAuthError(null);
    const status = await verifyPasscodeOnly(trimmedCode);
    if (status === "unauthorized") {
      setIsUnlocked(false);
      localStorage.removeItem("ba_story_passcode");
      if (!isAutoInit) setAuthError("パスコードが正しくありません。");
      setLoadingAuth(false);
      return;
    }
    if (status === "error") {
      setAuthError("サーバーとの通信に失敗しました。");
      setLoadingAuth(false);
      return;
    }
    setPasscode(trimmedCode);
    setIsUnlocked(true);
    setLoadingAuth(false);
  };

  const selectedStudent = useMemo(() => {
    return STUDENT_BY_ID.get(selectedStudentId) || STUDENTS_CATALOG[0];
  }, [STUDENT_BY_ID, STUDENTS_CATALOG, selectedStudentId]);

  // Reset expression, zoom & stop audio when switching student or visualMode
  useEffect(() => {
    setViewerScale(visualMode === "staticLobby" ? 0.5 : 1.0);
    setViewerOffset({ x: 0, y: 0 });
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
    const primaryUrl = `https://r2.schaledb.com/voice/${clipPath}`;
    const fallbackUrl = `https://schaledb.com/audio/voice/${clipPath}`;
    const audio = new Audio(primaryUrl);
    audio.volume = 0.7;
    audio.onended = () => setPlayingVoiceClip(null);
    audio.onerror = () => {
      if (audio.src !== fallbackUrl) {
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
    const audio = new Audio(selectedStudent.memoryLobbyBGM.src);
    audio.loop = true;
    audio.volume = 0.5;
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
      if (selectedSchools.length === 0 || selectedSchools.includes(st.school)) {
        s.add(st.club);
      }
    });
    return Array.from(s);
  }, [STUDENTS_CATALOG, selectedSchools]);

  const allWeaponTypes = useMemo(() => {
    const s = new Set<string>();
    STUDENTS_CATALOG.forEach((st) => s.add(st.weaponType));
    return Array.from(s);
  }, [STUDENTS_CATALOG]);

  const allEquipmentTypes = ["帽子", "グローブ", "シューズ", "バッグ", "バッジ", "ヘアピン", "お守り", "腕時計", "ネックレス"];

  const activeFilterCount =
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
    (groupByBaseStudent ? 1 : 0);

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
    setMobileView("list");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function isFilterTokenActive(token: string) {
    return searchQuery.trim().split(/\s+/).filter(Boolean).includes(token);
  }

  // Filter & Sort Students
  const filteredStudents = useMemo(() => {
    const parsedQ = parseSearchQuery(searchQuery);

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

      if (parsedQ.length > 0) {
        const exCost = st.skills.ex?.cost?.[4] ?? st.skills.ex?.cost?.[0] ?? 0;
        const ok = matchesParsedQuery(parsedQ, {
          text: [
            st.name,
            st.rawName,
            st.baseName,
            st.fullName,
            st.fullRuby,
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
            gear: st.hasGear ? "あり" : "なし",
            愛用品: st.hasGear ? "あり" : "なし",
            cost: exCost,
            コスト: exCost,
            birthday: st.birthdayShort,
            誕生日: st.birthday,
            hobby: st.hobby,
            趣味: st.hobby,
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
          return (a.stats.hp100 - b.stats.hp100) * dir;
        case "attack":
          return (a.stats.attack100 - b.stats.attack100) * dir;
        case "defense":
          return (a.stats.defense100 - b.stats.defense100) * dir;
        case "heal":
          return (a.stats.heal100 - b.stats.heal100) * dir;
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
    searchQuery,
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
    sortBy,
    sortOrder,
    STUDENTS_CATALOG,
  ]);

  // Calculate interpolated stats for selectedStudent at calcLevel
  const calculatedStats = useMemo(() => {
    if (!selectedStudent) return null;
    const ratio = (calcLevel - 1) / 99;
    const lerp = (v1: number, v100: number) => Math.round(v1 + (v100 - v1) * ratio);

    let hp = lerp(selectedStudent.stats.hp1, selectedStudent.stats.hp100);
    let atk = lerp(selectedStudent.stats.attack1, selectedStudent.stats.attack100);
    const def = lerp(selectedStudent.stats.defense1, selectedStudent.stats.defense100);
    let heal = lerp(selectedStudent.stats.heal1, selectedStudent.stats.heal100);

    if (includeWeaponStats && selectedStudent.weapon) {
      hp += selectedStudent.weapon.hp100;
      atk += selectedStudent.weapon.attack100;
      heal += selectedStudent.weapon.heal100;
    }

    return { hp, atk, def, heal };
  }, [selectedStudent, calcLevel, includeWeaponStats]);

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
    setViewerScale(visualMode === "staticLobby" ? 0.5 : 1.0);
    setViewerOffset({ x: 0, y: 0 });
  };

  if (loadingAuth || (isUnlocked && !selectedStudent)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f3f7fa] text-slate-600">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-sky-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium">読み込み中...</p>
        </div>
      </div>
    );
  }

  if (!isUnlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#e2eef8] via-[#f3f7fa] to-[#dceaf7] p-4">
        <div className="bg-white max-w-md w-full rounded-2xl shadow-xl border border-sky-100 p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-[#428bca] text-white flex items-center justify-center shadow-md">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-800">Personal Workspace</h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              非公開ワークスペースです。パスコードを入力してロックを解除してください。
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAuth(inputPasscode, false);
            }}
            className="space-y-4"
          >
            <input
              type="password"
              value={inputPasscode}
              onChange={(e) => setInputPasscode(e.target.value)}
              placeholder="Passcode"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500 text-center tracking-widest font-mono"
              autoFocus
            />
            {authError && <p className="text-xs text-red-600 text-center font-medium">{authError}</p>}
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#428bca] hover:bg-[#357ebd] text-white font-bold text-sm shadow-sm transition cursor-pointer"
            >
              ロック解除
            </button>
          </form>
        </div>
      </div>
    );
  }

  const spriteImageUrl = getWikiFileUrl(
    `${selectedStudent.spritePrefix}${selectedStudent.spriteSep}${selectedExpr}.png`
  );
  const spriteFallbackUrl = `https://schaledb.com/images/student/portrait/${selectedStudent.id}.webp`;
  const lobbyImageUrl = `https://schaledb.com/images/student/lobby/${selectedStudent.id}.webp`;
  const bgImageUrl = selectedStudent.wikiBgFile
    ? getWikiFileUrl(selectedStudent.wikiBgFile)
    : selectedStudent.collectionBG
    ? `https://schaledb.com/images/background/${selectedStudent.collectionBG}.jpg`
    : "https://schaledb.com/images/background/BG_CraftChamber_Night.jpg";

  const currentVoices = voicesMap[String(selectedStudent.id)] || {};
  const activeVoiceList: VoiceEntry[] = currentVoices[voiceCategory] || [];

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
          : "h-[360px] sm:h-[460px] lg:h-[520px] rounded-xl border border-slate-200/80 shadow-inner"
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
                (e.currentTarget as HTMLImageElement).src =
                  "https://schaledb.com/images/background/BG_CraftChamber_Night.jpg";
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
          <div
            data-allow-scroll="true"
            className="absolute bottom-2.5 left-2.5 right-2.5 z-20 flex items-center gap-1.5 overflow-x-auto py-1.5 px-2.5 rounded-xl bg-slate-950/70 backdrop-blur-md border border-white/15 scrollbar-thin"
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >
            <span className="text-[10px] font-bold text-amber-300 shrink-0 flex items-center gap-1 pr-1.5 border-r border-white/15">
              <Smile className="w-3.5 h-3.5" />
              表情差分 ({selectedStudent.expressions.length})
            </span>
            {selectedStudent.expressions.map((expr) => {
              const isSelected = selectedExpr === expr;
              const label = expr.replace(/^diorama_/, "ジオラマ ");
              return (
                <button
                  key={expr}
                  type="button"
                  onClick={() => setSelectedExpr(expr)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 transition cursor-pointer ${
                    isSelected
                      ? "bg-amber-500 text-slate-950 shadow-sm"
                      : "bg-white/10 text-slate-200 hover:bg-white/20"
                  }`}
                >
                  {label === "00" ? "00 (通常)" : label}
                </button>
              );
            })}
          </div>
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

      {/* Mode 3: Static High-Res Memorial Lobby CG (with Mobile Pinch-Zoom & PC Wheel/Drag) */}
      {visualMode === "staticLobby" && (
        <div
          ref={bindViewerPreventPageZoom}
          className="relative w-full h-full flex items-center justify-center bg-slate-950 overflow-hidden touch-none overscroll-none cursor-grab active:cursor-grabbing"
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
            alt={`${selectedStudent.name} メモリアルロビー`}
            draggable={false}
            className="w-full h-full object-contain pointer-events-none"
            style={{
              transform: `translate(${viewerOffset.x}px, ${viewerOffset.y}px) scale(${viewerScale})`,
              transformOrigin: "center center",
            }}
          />
          <div
            className="absolute top-3 left-3 z-20 flex items-center gap-1.5"
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >
            <span className="bg-slate-900/80 backdrop-blur-md text-white text-[11px] font-bold px-3 py-1 rounded-full border border-white/15">
              静止画メモリアルロビー
            </span>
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
            動くメモロビ
          </button>
          <button
            type="button"
            onClick={() => setVisualMode("staticLobby")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
              visualMode === "staticLobby"
                ? "bg-indigo-500 text-white shadow-sm"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            静止画
          </button>
        </div>

        {/* Memorial Lobby BGM Player Button */}
        {selectedStudent.memoryLobbyBGM && (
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
    <div className="min-h-screen text-slate-800 dark:text-slate-100 flex flex-col">
      {/* Top Schale Terminal Navigation Bar (with Dark Mode Toggle) */}
      <SchaleHeader
        activePage="students"
        subTitle="シャーレ生徒名簿・戦術データ端末"
        extraRight={
          <div className="hidden sm:flex items-center gap-2 text-xs">
            <span className="-skew-x-12 px-2.5 py-1 rounded-sm bg-slate-800/90 border border-sky-400/30 font-black text-sky-300">
              <span className="skew-x-12 block">全 {STUDENTS_CATALOG.length} 生徒収録</span>
            </span>
          </div>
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
          } lg:col-span-5 bg-white/95 backdrop-blur-md rounded-2xl shadow-lg border-t-2 border-t-[#00aeef] border border-slate-200/90 flex-col lg:sticky lg:top-[72px] lg:max-h-[calc(100vh-88px)] overflow-hidden`}
        >
          {/* Schale Roster Control Bar */}
          <div className="p-3 sm:p-3.5 border-b border-slate-200/80 space-y-2.5 bg-[#dce5ec]/75">
            {/* Top Row: Slanted Roster Title + Count */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="-skew-x-12 bg-[#162235] px-2.5 py-0.5 rounded-sm border-l-4 border-[#00aeef] shadow-xs">
                  <span className="skew-x-12 block text-xs font-black tracking-wider text-white">
                    生徒一覧
                  </span>
                </div>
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

              {/* Second Row: Search Input + In-Game Skewed Filter / Simple / Sort Buttons */}
              <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="名前・学園・部活・声優・絵師・演算子 (身長>=160 衣装:0 等)..."
                    className="w-full pl-9 pr-16 py-2 rounded-full bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00aeef] shadow-inner"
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

                {/* In-Game Skewed Control Buttons */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {/* Toggle Button to Reduce / Hide Dense Card Info */}
                  <button
                    type="button"
                    onClick={() => setSimpleCardMode((v) => !v)}
                    className={`-skew-x-12 px-3 py-2 rounded-sm border text-xs font-black transition cursor-pointer ${
                      simpleCardMode
                        ? "bg-[#00aeef] text-white border-[#00aeef] shadow-sm"
                        : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                    }`}
                    title="カード上のアイコン・詳細情報を非表示にしてイラストと名前だけのシンプル表示に切り替えます"
                  >
                    <span className="skew-x-12 inline-flex items-center gap-1.5">
                      {simpleCardMode ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5 text-[#00aeef]" />
                      )}
                      <span>{simpleCardMode ? "シンプル表示中" : "情報減らす"}</span>
                    </span>
                  </button>

                  {/* Filter Drawer Button */}
                  <button
                    type="button"
                    onClick={() => setShowFilterDrawer((v) => !v)}
                    className={`-skew-x-12 px-3.5 py-2 rounded-sm text-xs font-black border transition cursor-pointer shrink-0 ${
                      showFilterDrawer || activeFilterCount > 0
                        ? "bg-[#2b6cb0] text-white border-[#2b6cb0] shadow-sm"
                        : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <span className="skew-x-12 inline-flex items-center gap-1.5">
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>絞り込み</span>
                      {activeFilterCount > 0 && (
                        <span className="px-1.5 py-0.2 bg-white text-[#2b6cb0] rounded-full text-[10px] font-black">
                          {activeFilterCount}
                        </span>
                      )}
                    </span>
                  </button>

                  {/* Sort Select */}
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#00aeef] cursor-pointer"
                  >
                    <option value="default">実装・ID順</option>
                    <option value="name">五十音順</option>
                    <option value="altCount">衣装違い数順</option>
                    <option value="height">身長順</option>
                    <option value="birthday">誕生日順</option>
                    <option value="age">年齢順</option>
                    <option value="attack">攻撃力順 (Lv.100)</option>
                    <option value="hp">最大HP順 (Lv.100)</option>
                    <option value="defense">防御力順 (Lv.100)</option>
                    <option value="heal">治癒力順 (Lv.100)</option>
                    <option value="cost">EXコスト順</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setSortOrder((o) => (o === "asc" ? "desc" : "asc"))}
                    className="-skew-x-12 px-3 py-2 rounded-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 text-xs font-black text-slate-700 dark:text-slate-200 transition cursor-pointer"
                    title="昇順・降順を切り替え"
                  >
                    <span className="skew-x-12 inline-flex items-center gap-1">
                      <ArrowUpDown className="w-3.5 h-3.5 text-[#00aeef]" />
                      {sortOrder === "asc" ? "昇順" : "降順"}
                    </span>
                  </button>
                </div>
              </div>

              {/* Search Operator Help Popover */}
              {showSearchHelp && (
                <div className="p-3 rounded-xl bg-slate-800 text-slate-100 text-[11px] space-y-1.5 shadow-lg">
                  <div className="flex items-center justify-between font-bold text-sky-300">
                    <span>検索演算子ガイド（スペースでAND、`OR`、`-除外`）</span>
                    <button
                      type="button"
                      onClick={() => setShowSearchHelp(false)}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1 text-slate-300">
                    <div>・<code className="text-amber-300">学園:トリニティ</code> : 学園指定</div>
                    <div>・<code className="text-amber-300">部活:対策委員会</code> : 部活指定</div>
                    <div>・<code className="text-amber-300">衣装:0</code> / <code className="text-amber-300">{"衣装>=2"}</code> : 衣装違い数</div>
                    <div>・<code className="text-amber-300">{"身長>=165"}</code> / <code className="text-amber-300">{"年齢<=15"}</code> : 数値比較</div>
                    <div>・<code className="text-amber-300">cv:小倉唯</code> / <code className="text-amber-300">絵師:DoReMi</code> : 声優・絵師</div>
                    <div>・<code className="text-amber-300">攻撃:振動 防御:弾力装甲</code> : 属性指定</div>
                    <div>・<code className="text-amber-300">武器:SR 愛用品:あり</code> : 武器・愛用品</div>
                    <div>・<code className="text-amber-300">{"コスト<=3"}</code> / <code className="text-amber-300">-限定</code> : EXコスト・除外</div>
                  </div>
                </div>
              )}

              {/* Redesigned Official In-Game Icon Filter Panel */}
              {showFilterDrawer && (
                <div className="pt-3 mt-2 border-t border-slate-300/80 dark:border-slate-700 max-h-[62vh] overflow-y-auto pr-1 space-y-3.5 text-xs scrollbar-thin">
                {/* 役割 (STRIKER / SPECIAL) */}
                <div className="space-y-1.5">
                  <div className="text-[13px] font-bold text-slate-900">役割</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(["STRIKER", "SPECIAL"] as const).map((sq) => {
                      const active = selectedSquadTypes.includes(sq);
                      return (
                        <button
                          key={sq}
                          type="button"
                          onClick={() => toggleItem(selectedSquadTypes, sq, setSelectedSquadTypes)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-black italic tracking-wider transition cursor-pointer shadow-2xs ${
                            active
                              ? sq === "STRIKER"
                                ? "bg-[#d92626] text-white ring-2 ring-rose-300"
                                : "bg-[#0073e6] text-white ring-2 ring-sky-300"
                              : sq === "STRIKER"
                              ? "bg-[#eef2f6] hover:bg-white text-[#d92626]"
                              : "bg-[#eef2f6] hover:bg-white text-[#0073e6]"
                          }`}
                        >
                          {sq}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* クラス (タンク / アタッカー / ヒーラー / サポーター / T.S) */}
                <div className="space-y-1.5">
                  <div className="text-[13px] font-bold text-slate-900">クラス</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(["タンク", "アタッカー", "ヒーラー", "サポーター", "T.S"] as const).map((role) => {
                      const active = selectedRoles.includes(role);
                      return (
                        <button
                          key={role}
                          type="button"
                          onClick={() => toggleItem(selectedRoles, role, setSelectedRoles)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-white text-slate-900"
                          }`}
                        >
                          <img
                            src={getRoleIconUrl(role)}
                            alt=""
                            className={`w-4 h-4 object-contain ${active ? "" : "brightness-0"}`}
                          />
                          <span>{role}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* レア度 / 入手方法 */}
                <div className="space-y-1.5">
                  <div className="text-[13px] font-bold text-slate-900">レア度 / 入手方法</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 2, 3].map((star) => {
                      const active = selectedStars.includes(star);
                      return (
                        <button
                          key={star}
                          type="button"
                          onClick={() => toggleItem(selectedStars, star, setSelectedStars)}
                          className={`px-3 py-1.5 rounded-full text-xs font-black tracking-tight transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-amber-300 ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-white text-slate-900"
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
                          className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-white text-slate-900"
                          }`}
                        >
                          {av.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 攻撃タイプ */}
                <div className="space-y-1.5">
                  <div className="text-[13px] font-bold text-slate-900">攻撃タイプ</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(["爆発", "貫通", "神秘", "振動"] as const).map((b) => {
                      const active = selectedBulletTypes.includes(b);
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() => toggleItem(selectedBulletTypes, b, setSelectedBulletTypes)}
                          className={`inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full text-xs font-bold transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-white text-slate-900"
                          }`}
                        >
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                              BULLET_BG_HEX[b] || "bg-slate-700"
                            }`}
                          >
                            <img
                              src="https://schaledb.com/images/ui/Type_Attack.png"
                              alt=""
                              className="w-3.5 h-3.5 object-contain"
                            />
                          </span>
                          <span>{b}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 防御タイプ */}
                <div className="space-y-1.5">
                  <div className="text-[13px] font-bold text-slate-900">防御タイプ</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(["軽装備", "重装甲", "複合装甲", "特殊装甲", "弾力装甲"] as const).map((ar) => {
                      const active = selectedArmorTypes.includes(ar);
                      return (
                        <button
                          key={ar}
                          type="button"
                          onClick={() => toggleItem(selectedArmorTypes, ar, setSelectedArmorTypes)}
                          className={`inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full text-xs font-bold transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-white text-slate-900"
                          }`}
                        >
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                              ARMOR_BG_HEX[ar] || "bg-slate-700"
                            }`}
                          >
                            <img
                              src="https://schaledb.com/images/ui/Type_Defense.png"
                              alt=""
                              className="w-3.5 h-3.5 object-contain"
                            />
                          </span>
                          <span>{ar}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* ポジション & 武器種 */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <div className="text-[13px] font-bold text-slate-900">ポジション</div>
                    <div className="flex flex-wrap gap-1.5">
                      {(["FRONT", "MIDDLE", "BACK"] as const).map((pos) => {
                        const active = selectedPositions.includes(pos);
                        return (
                          <button
                            key={pos}
                            type="button"
                            onClick={() => toggleItem(selectedPositions, pos, setSelectedPositions)}
                            className={`px-3 py-1.5 rounded-full text-xs font-black tracking-wide transition cursor-pointer shadow-2xs ${
                              active
                                ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                                : "bg-[#eef2f6] hover:bg-white text-slate-900"
                            }`}
                          >
                            {pos}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[13px] font-bold text-slate-900">銃器 (武器種)</div>
                    <div className="flex flex-wrap gap-1.5">
                      {allWeaponTypes.map((wt) => {
                        const active = selectedWeaponTypes.includes(wt);
                        return (
                          <button
                            key={wt}
                            type="button"
                            onClick={() => toggleItem(selectedWeaponTypes, wt, setSelectedWeaponTypes)}
                            className={`px-3 py-1.5 rounded-full text-xs font-black italic transition cursor-pointer shadow-2xs ${
                              active
                                ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                                : "bg-[#eef2f6] hover:bg-white text-slate-900"
                            }`}
                          >
                            {wt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 学園 (School Emblem Icons) */}
                <div className="space-y-1.5">
                  <div className="text-[13px] font-bold text-slate-900">学園</div>
                  <div className="flex flex-wrap gap-1.5">
                    {allSchoolEntries.map(({ school, schoolCode }) => {
                      const active = selectedSchools.includes(school);
                      return (
                        <button
                          key={school}
                          type="button"
                          onClick={() => toggleItem(selectedSchools, school, setSelectedSchools)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-white text-slate-900"
                          }`}
                        >
                          <img
                            src={getSchoolIconUrl(schoolCode)}
                            alt=""
                            className={`w-4 h-4 object-contain ${active ? "" : "brightness-0 opacity-85"}`}
                          />
                          <span>{school}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 装備・愛用品・遮蔽物 */}
                <div className="space-y-1.5">
                  <div className="text-[13px] font-bold text-slate-900">装備 / 愛用品 / 遮蔽物</div>
                  <div className="flex flex-wrap gap-1.5">
                    {allEquipmentTypes.map((eq) => {
                      const active = selectedEquipments.includes(eq);
                      return (
                        <button
                          key={eq}
                          type="button"
                          onClick={() => toggleItem(selectedEquipments, eq, setSelectedEquipments)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-white text-slate-900"
                          }`}
                        >
                          <img
                            src={getEquipmentInvenIconUrl(eq)}
                            alt=""
                            className={`w-4 h-4 object-contain ${active ? "" : "brightness-0 opacity-85"}`}
                          />
                          <span>{eq}</span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setFilterGear((v) => (v === "yes" ? "all" : "yes"))}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer shadow-2xs ${
                        filterGear === "yes"
                          ? "bg-pink-600 text-white ring-2 ring-pink-300"
                          : "bg-[#eef2f6] hover:bg-white text-slate-900"
                      }`}
                    >
                      <span>愛用品あり</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterCover((v) => (v === "yes" ? "all" : "yes"))}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer shadow-2xs ${
                        filterCover === "yes"
                          ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                          : "bg-[#eef2f6] hover:bg-white text-slate-900"
                      }`}
                    >
                      <img
                        src="https://schaledb.com/images/ui/Combat_Icon_Cover_Ally.png"
                        alt=""
                        className="w-4 h-4 object-contain"
                      />
                      <span>遮蔽物を使用</span>
                    </button>
                  </div>
                </div>

                {/* 戦地適性 (Terrain Icons + Official Adaptresult Face Icons) */}
                <div className="space-y-1.5">
                  <div className="text-[13px] font-bold text-slate-900">戦地適性</div>
                  <div className="space-y-1.5">
                    {[
                      {
                        key: "Street",
                        label: "市街地",
                        icon: "https://schaledb.com/images/ui/Terrain_Street.png",
                        state: selectedStreetGrades,
                        setter: setSelectedStreetGrades,
                      },
                      {
                        key: "Outdoor",
                        label: "屋外",
                        icon: "https://schaledb.com/images/ui/Terrain_Outdoor.png",
                        state: selectedOutdoorGrades,
                        setter: setSelectedOutdoorGrades,
                      },
                      {
                        key: "Indoor",
                        label: "屋内",
                        icon: "https://schaledb.com/images/ui/Terrain_Indoor.png",
                        state: selectedIndoorGrades,
                        setter: setSelectedIndoorGrades,
                      },
                    ].map((ter) => (
                      <div key={ter.key} className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="inline-flex items-center gap-1 w-20 shrink-0 text-xs font-bold text-slate-800"
                          title={ter.label}
                        >
                          <img src={ter.icon} alt="" className="w-5 h-5 object-contain brightness-0 opacity-85" />
                          <span>{ter.label}</span>
                        </span>
                        {(["D", "C", "B", "A", "S"] as const).map((g) => {
                          const active = ter.state.includes(g);
                          return (
                            <button
                              key={g}
                              type="button"
                              onClick={() => toggleItem(ter.state, g, ter.setter)}
                              className={`inline-flex items-center gap-1 pl-1.5 pr-2.5 py-1 rounded-full text-xs font-bold transition cursor-pointer shadow-2xs ${
                                active
                                  ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                                  : "bg-[#eef2f6] hover:bg-white text-slate-900"
                              }`}
                            >
                              <img
                                src={getAdaptResultIconUrl(g)}
                                alt={g}
                                className="w-4 h-4 object-contain"
                              />
                              <span>{g}</span>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>

                {/* 衣装違いの数（別衣装の数） */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-bold text-slate-900">衣装違いの数</span>
                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 cursor-pointer hover:text-slate-900">
                      <input
                        type="checkbox"
                        checked={groupByBaseStudent}
                        onChange={(e) => setGroupByBaseStudent(e.target.checked)}
                        className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                      />
                      <span>同一生徒を1枠にまとめる</span>
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { key: "0", label: "衣装違いなし (0着)" },
                      { key: "1", label: "衣装違い1着" },
                      { key: "2", label: "衣装違い2着" },
                      { key: "3+", label: "衣装違い3着以上" },
                    ].map((item) => {
                      const active = selectedAltCounts.includes(item.key);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => toggleItem(selectedAltCounts, item.key, setSelectedAltCounts)}
                          className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer shadow-2xs ${
                            active
                              ? "bg-[#2b6cb0] text-white ring-2 ring-sky-300"
                              : "bg-[#eef2f6] hover:bg-white text-slate-900"
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 部活 */}
                <div className="space-y-1.5">
                  <div className="text-[13px] font-bold text-slate-900">部活</div>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-1.5 bg-white/70 rounded-xl border border-slate-200/80">
                    {allClubs.map((cl) => {
                      const active = selectedClubs.includes(cl);
                      return (
                        <button
                          key={cl}
                          type="button"
                          onClick={() => toggleItem(selectedClubs, cl, setSelectedClubs)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                            active
                              ? "bg-[#2b6cb0] text-white"
                              : "bg-[#eef2f6] hover:bg-slate-200 text-slate-800"
                          }`}
                        >
                          {cl}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Student Cards Scrollable Left Roster Grid */}
          <div className="p-3 overflow-y-auto flex-1 scrollbar-thin">
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-4 gap-2">
              {filteredStudents.map((st) => {
                const isSelected = st.id === selectedStudent.id;
                let metricBadge: string | null = null;
                if (sortBy === "height") metricBadge = st.heightMetric;
                else if (sortBy === "birthday") metricBadge = st.birthday;
                else if (sortBy === "age") metricBadge = st.characterAge;
                else if (sortBy === "altCount") metricBadge = `別衣装:${st.altCount}`;
                else if (sortBy === "attack") metricBadge = `ATK:${st.stats.attack100}`;
                else if (sortBy === "hp") metricBadge = `HP:${st.stats.hp100}`;
                else if (sortBy === "defense") metricBadge = `DEF:${st.stats.defense100}`;
                else if (sortBy === "heal") metricBadge = `治癒:${st.stats.heal100}`;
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
                    {/* High-Resolution Collection Portrait Thumbnail (200x226 WebP, no bottom shadow) */}
                    <div className="relative h-28 sm:h-30 w-full bg-slate-100 overflow-hidden shrink-0">
                      <img
                        src={`https://schaledb.com/images/student/collection/${st.id}.webp`}
                        alt={st.name}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          const img = e.currentTarget as HTMLImageElement;
                          const fb = `https://schaledb.com/images/student/icon/${st.id}.webp`;
                          if (img.src !== fb) img.src = fb;
                        }}
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                      />

                      {!simpleCardMode && (
                        <>
                          {/* Top-left Official Role / Attack / Defense Icon Badges */}
                          <div className="absolute top-1 left-1 flex items-center gap-0.5">
                            {/* Role Icon inside Squad-colored badge */}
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
                            {/* Attack Type Icon */}
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center shadow ${
                                BULLET_BG_HEX[st.bulletType] || "bg-slate-700"
                              }`}
                              title={`攻撃: ${st.bulletType}`}
                            >
                              <img
                                src="https://schaledb.com/images/ui/Type_Attack.png"
                                alt={st.bulletType}
                                loading="lazy"
                                decoding="async"
                                className="w-3 h-3 object-contain"
                              />
                            </span>
                            {/* Defense Type Icon */}
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center shadow ${
                                ARMOR_BG_HEX[st.armorType] || "bg-slate-600"
                              }`}
                              title={`防御: ${st.armorType}`}
                            >
                              <img
                                src="https://schaledb.com/images/ui/Type_Defense.png"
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

                          {/* Bottom Star & Weapon Pill (No dark shadow gradient overlay) */}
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
              })}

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
          <div className="bg-white/95 backdrop-blur-md rounded-2xl shadow-md border-t-2 border-t-[#00aeef] border border-slate-200/90 p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <img
                  src={`https://schaledb.com/images/student/collection/${selectedStudent.id}.webp`}
                  alt={selectedStudent.name}
                  onError={(e) => {
                    const img = e.currentTarget as HTMLImageElement;
                    const fb = `https://schaledb.com/images/student/icon/${selectedStudent.id}.webp`;
                    if (img.src !== fb) img.src = fb;
                  }}
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover object-top border-2 border-[#00aeef] shadow-sm shrink-0"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#eef2f6] text-slate-800 text-[11px] font-bold">
                      <img
                        src={getSchoolIconUrl(selectedStudent.schoolCode)}
                        alt=""
                        className="w-4 h-4 object-contain brightness-0 opacity-80"
                      />
                      <span>
                        {selectedStudent.school} / {selectedStudent.club}
                      </span>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-black">
                      {"★".repeat(selectedStudent.starGrade)} ({selectedStudent.availability})
                    </span>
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
                      src="https://schaledb.com/images/ui/Type_Attack.png"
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
                      src="https://schaledb.com/images/ui/Type_Defense.png"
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
                      src="https://schaledb.com/images/ui/Combat_Icon_Cover_Ally.png"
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
                          src={`https://schaledb.com/images/student/collection/${st.id}.webp`}
                          alt={st.name}
                          onError={(e) => {
                            const img = e.currentTarget as HTMLImageElement;
                            const fb = `https://schaledb.com/images/student/icon/${st.id}.webp`;
                            if (img.src !== fb) img.src = fb;
                          }}
                          className="w-5 h-5 rounded-full object-cover object-top"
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
            <div className="grid grid-cols-4 gap-1 p-1.5 border-b border-slate-200 bg-[#dce5ec]/75">
              {[
                { id: "stats", label: "性能・装備", icon: Shield },
                { id: "skills", label: "スキル詳細", icon: Zap },
                { id: "profile", label: "プロフィール", icon: User },
                { id: "voice", label: "ボイス一覧", icon: Volume2 },
              ].map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id as any)}
                    className={`-skew-x-12 py-2.5 px-1.5 rounded-sm text-xs sm:text-sm font-black transition cursor-pointer flex items-center justify-center ${
                      active
                        ? "bg-[#162235] text-white border-b-2 border-[#00aeef] shadow-sm"
                        : "bg-white/70 text-slate-600 hover:bg-white"
                    }`}
                  >
                    <span className="skew-x-12 flex items-center justify-center gap-1.5 truncate">
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          active ? "text-[#38bdf8]" : "text-slate-400"
                        }`}
                      />
                      <span className="truncate">{t.label}</span>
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
                      戦地適性（市街地 / 屋外 / 屋内）
                    </h3>
                    {selectedStudent.weapon && selectedStudent.weapon.adaptationValue > 0 && (
                      <label className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 bg-sky-50 px-2.5 py-1 rounded-full border border-sky-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={weaponStar3Terrain}
                          onChange={(e) => setWeaponStar3Terrain(e.target.checked)}
                          className="rounded text-sky-600"
                        />
                        <span>固有武器★3 戦地適性強化を反映</span>
                      </label>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    {[
                      {
                        key: "Street",
                        label: "市街地",
                        terrainIcon: "https://schaledb.com/images/ui/Terrain_Street.png",
                        baseVal: selectedStudent.streetAdaptation,
                      },
                      {
                        key: "Outdoor",
                        label: "屋外",
                        terrainIcon: "https://schaledb.com/images/ui/Terrain_Outdoor.png",
                        baseVal: selectedStudent.outdoorAdaptation,
                      },
                      {
                        key: "Indoor",
                        label: "屋内",
                        terrainIcon: "https://schaledb.com/images/ui/Terrain_Indoor.png",
                        baseVal: selectedStudent.indoorAdaptation,
                      },
                    ].map((t) => {
                      const bonus =
                        weaponStar3Terrain &&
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

                {/* Level Slider & Main Stats Table with Official Stat Icons */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-black text-slate-800 flex items-center gap-1.5">
                      <Shield className="w-4 h-4 text-sky-500" />
                      ステータス計算機 (Lv.{calcLevel})
                    </h3>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <span>Lv.1</span>
                        <input
                          type="range"
                          min={1}
                          max={100}
                          value={calcLevel}
                          onChange={(e) => setCalcLevel(Number(e.target.value))}
                          className="w-28 sm:w-36 accent-sky-600 cursor-pointer"
                        />
                        <span>Lv.100</span>
                      </div>
                      {selectedStudent.weapon && (
                        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full border border-indigo-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={includeWeaponStats}
                            onChange={(e) => setIncludeWeaponStats(e.target.checked)}
                            className="rounded text-indigo-600"
                          />
                          <span>固有武器(Lv.MAX)加算</span>
                        </label>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      { label: "最大HP", val: calculatedStats.hp.toLocaleString(), statIcon: "MaxHP" },
                      { label: "攻撃力", val: calculatedStats.atk.toLocaleString(), statIcon: "AttackPower" },
                      { label: "防御力", val: calculatedStats.def.toLocaleString(), statIcon: "DefensePower" },
                      { label: "治癒力", val: calculatedStats.heal.toLocaleString(), statIcon: "HealPower" },
                    ].map((sCard) => (
                      <div
                        key={sCard.label}
                        className="p-3 rounded-xl bg-[#eef2f6] border border-slate-200/80 flex items-center gap-2.5"
                      >
                        <img
                          src={getStatIconUrl(sCard.statIcon)}
                          alt=""
                          className="w-7 h-7 object-contain brightness-0 opacity-75 shrink-0"
                        />
                        <div>
                          <div className="text-[11px] text-slate-500 font-bold">{sCard.label}</div>
                          <div className="text-base sm:text-lg font-black text-slate-900">{sCard.val}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-xs">
                    {[
                      { label: "命中値", val: selectedStudent.stats.accuracy, icon: getStatIconUrl("AccuracyPoint") },
                      { label: "回避値", val: selectedStudent.stats.dodge, icon: getStatIconUrl("DodgePoint") },
                      { label: "会心値", val: selectedStudent.stats.critical, icon: getStatIconUrl("CriticalPoint") },
                      {
                        label: "会心ダメージ",
                        val: `${selectedStudent.stats.criticalDamage}%`,
                        icon: getStatIconUrl("CriticalDamageRate"),
                      },
                      { label: "安定値", val: selectedStudent.stats.stability, icon: getStatIconUrl("StabilityPoint") },
                      { label: "通常射程", val: selectedStudent.stats.range, icon: getStatIconUrl("Range") },
                      {
                        label: "装弾数",
                        val: `${selectedStudent.stats.ammoCount} (${selectedStudent.stats.ammoCost})`,
                        icon: getStatIconUrl("AmmoCount"),
                      },
                      {
                        label: "コスト回復力",
                        val: selectedStudent.stats.regenCost,
                        icon: getStatIconUrl("RegenCost"),
                      },
                      {
                        label: "遮蔽物",
                        val: selectedStudent.cover ? "使用する" : "不使用",
                        icon: "https://schaledb.com/images/ui/Combat_Icon_Cover_Ally.png",
                        noInvert: true,
                      },
                    ].map((stItem) => (
                      <div
                        key={stItem.label}
                        className="p-2.5 rounded-xl bg-white border border-slate-200/80 flex items-center gap-2"
                      >
                        <img
                          src={stItem.icon}
                          alt=""
                          className={`w-5 h-5 object-contain shrink-0 ${
                            stItem.noInvert ? "" : "brightness-0 opacity-70"
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] text-slate-400 font-bold truncate">{stItem.label}</div>
                          <div className="font-bold text-slate-800">{stItem.val}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Equipment Slots (with Official T9 Equipment Icons) & Beloved Item (愛用品) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                    <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider">
                      通常装備スロット (3枠)
                    </h4>
                    <div className="grid grid-cols-3 gap-2">
                      {selectedStudent.equipment.map((eq, i) => {
                        const eqCode = selectedStudent.equipmentCodes?.[i] || EQUIP_ICON_CODE[eq] || "Hat";
                        return (
                          <div
                            key={i}
                            className="py-2.5 px-2 rounded-xl bg-white border border-slate-200 flex flex-col items-center text-center shadow-2xs"
                          >
                            <div className="text-[10px] text-slate-400 font-bold mb-1">SLOT {i + 1}</div>
                            <img
                              src={getEquipmentTierIconUrl(eqCode, 9)}
                              alt={eq}
                              className="w-12 h-12 object-contain"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src = getEquipmentInvenIconUrl(eqCode);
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
                        愛用品 (固有装備)
                      </h4>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          selectedStudent.hasGear
                            ? "bg-pink-100 text-pink-700"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {selectedStudent.hasGear ? "実装済み" : "未実装"}
                      </span>
                    </div>
                    {selectedStudent.hasGear && selectedStudent.gear ? (
                      <div className="flex items-start gap-3 bg-white p-3 rounded-xl border border-slate-200/80">
                        <img
                          src={`https://schaledb.com/images/gear/icon/${selectedStudent.id}.webp`}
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
                                T1: {stType} +{selectedStudent.gear?.statValues[idx]}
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
                {selectedStudent.weapon && (
                  <div className="p-4 rounded-xl bg-gradient-to-br from-slate-900 to-slate-800 text-white space-y-3 shadow-md">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                      <div>
                        <span className="text-[10px] font-bold text-sky-400 uppercase tracking-wider">
                          UNIQUE WEAPON / 固有武器 ({selectedStudent.weaponType})
                        </span>
                        <h4 className="text-base font-black text-white">{selectedStudent.weapon.name}</h4>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs font-bold">
                        {selectedStudent.weapon.attack100 > 0 && (
                          <span className="px-2.5 py-1 rounded-lg bg-white/10 text-sky-200">
                            攻撃力 +{selectedStudent.weapon.attack100}
                          </span>
                        )}
                        {selectedStudent.weapon.hp100 > 0 && (
                          <span className="px-2.5 py-1 rounded-lg bg-white/10 text-emerald-200">
                            最大HP +{selectedStudent.weapon.hp100}
                          </span>
                        )}
                        {selectedStudent.weapon.heal100 > 0 && (
                          <span className="px-2.5 py-1 rounded-lg bg-white/10 text-amber-200">
                            治癒力 +{selectedStudent.weapon.heal100}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      {selectedStudent.weaponImg && (
                        <img
                          src={`https://schaledb.com/images/weapon/${selectedStudent.weaponImg}.webp`}
                          alt={selectedStudent.weapon.name}
                          className="w-40 h-20 object-contain bg-black/30 rounded-xl p-2 border border-white/10 shrink-0"
                        />
                      )}
                      <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">
                        {selectedStudent.weapon.desc}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: Skills (with Official Skill Icons!) */}
            {activeTab === "skills" && (
              <div className="p-4 sm:p-6 space-y-5">
                {/* Skill Level Controls */}
                <div className="flex flex-wrap items-center justify-between gap-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
                  <div className="flex items-center gap-3">
                    <span className="font-black text-slate-700">EXスキル Lv.{exSkillLv}</span>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      value={exSkillLv}
                      onChange={(e) => setExSkillLv(Number(e.target.value))}
                      className="w-24 accent-sky-600 cursor-pointer"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-slate-700">NS Lv.{normalSkillLv}</span>
                      <input
                        type="range"
                        min={1}
                        max={10}
                        value={normalSkillLv}
                        onChange={(e) => setNormalSkillLv(Number(e.target.value))}
                        className="w-20 accent-emerald-600 cursor-pointer"
                        title="ノーマルスキル レベル"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-slate-700">PS Lv.{passiveSkillLv}</span>
                      <input
                        type="range"
                        min={1}
                        max={10}
                        value={passiveSkillLv}
                        onChange={(e) => setPassiveSkillLv(Number(e.target.value))}
                        className="w-20 accent-amber-500 cursor-pointer"
                        title="パッシブスキル レベル"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-slate-700">SS Lv.{subSkillLv}</span>
                      <input
                        type="range"
                        min={1}
                        max={10}
                        value={subSkillLv}
                        onChange={(e) => setSubSkillLv(Number(e.target.value))}
                        className="w-20 accent-purple-600 cursor-pointer"
                        title="サブスキル レベル"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedStudent.skills.gearNormal && (
                      <label className="inline-flex items-center gap-1.5 font-bold text-pink-700 bg-pink-50 px-2.5 py-1 rounded-full border border-pink-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useGearNormalSkill}
                          onChange={(e) => setUseGearNormalSkill(e.target.checked)}
                        />
                        <span>愛用品T2 (NS+)</span>
                      </label>
                    )}
                    {selectedStudent.skills.weaponPassive && (
                      <label className="inline-flex items-center gap-1.5 font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full border border-indigo-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useWeaponPassiveSkill}
                          onChange={(e) => setUseWeaponPassiveSkill(e.target.checked)}
                        />
                        <span>固有武器★2 (PS+)</span>
                      </label>
                    )}
                  </div>
                </div>

                {/* Skill Cards List with Official Skill Icons */}
                <div className="space-y-3.5">
                  {[
                    {
                      typeLabel: "EXスキル",
                      badgeColor: "bg-sky-600 text-white",
                      skill: selectedStudent.skills.ex,
                      lv: exSkillLv,
                      isEx: true,
                    },
                    {
                      typeLabel:
                        useGearNormalSkill && selectedStudent.skills.gearNormal
                          ? "ノーマルスキル+ (愛用品T2)"
                          : "ノーマルスキル",
                      badgeColor:
                        useGearNormalSkill && selectedStudent.skills.gearNormal
                          ? "bg-pink-600 text-white"
                          : "bg-emerald-600 text-white",
                      skill:
                        useGearNormalSkill && selectedStudent.skills.gearNormal
                          ? selectedStudent.skills.gearNormal
                          : selectedStudent.skills.normal,
                      lv: normalSkillLv,
                      isEx: false,
                    },
                    {
                      typeLabel:
                        useWeaponPassiveSkill && selectedStudent.skills.weaponPassive
                          ? "パッシブスキル+ (固有武器★2)"
                          : "パッシブスキル",
                      badgeColor:
                        useWeaponPassiveSkill && selectedStudent.skills.weaponPassive
                          ? "bg-indigo-600 text-white"
                          : "bg-amber-500 text-white",
                      skill:
                        useWeaponPassiveSkill && selectedStudent.skills.weaponPassive
                          ? selectedStudent.skills.weaponPassive
                          : selectedStudent.skills.passive,
                      lv: passiveSkillLv,
                      isEx: false,
                    },
                    {
                      typeLabel: "サブスキル",
                      badgeColor: "bg-purple-600 text-white",
                      skill: selectedStudent.skills.sub,
                      lv: subSkillLv,
                      isEx: false,
                    },
                  ].map((item, idx) => {
                    if (!item.skill) return null;
                    const costVal = item.isEx
                      ? item.skill.cost?.[Math.min(item.lv - 1, (item.skill.cost?.length || 1) - 1)]
                      : null;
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
                              src={`https://schaledb.com/images/skill/${item.skill.icon}.webp`}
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
                        </div>
                      </div>
                    );
                  })}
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
                              : `/events`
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
                    メモロビボイスは上部の「動くメモロビ」で再生可能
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
                  src={`https://schaledb.com/images/student/collection/${selectedStudent.id}.webp`}
                  alt={selectedStudent.name}
                  onError={(e) => {
                    const img = e.currentTarget as HTMLImageElement;
                    const fb = `https://schaledb.com/images/student/icon/${selectedStudent.id}.webp`;
                    if (img.src !== fb) img.src = fb;
                  }}
                  className="w-6 h-6 rounded-full object-cover object-top border border-white/60"
                />
                <span>{selectedStudent.name} の詳細へ ▶</span>
              </span>
            </button>
          )
        )}
      </div>

      {/* Grand Fullscreen Theater Modal (大画面シアターモード) */}
      {showTheaterModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex flex-col p-3 sm:p-6">
          <div className="flex items-center justify-between gap-4 pb-3 text-white">
            <div className="flex items-center gap-3">
              <img
                src={`https://schaledb.com/images/student/collection/${selectedStudent.id}.webp`}
                alt={selectedStudent.name}
                onError={(e) => {
                  const img = e.currentTarget as HTMLImageElement;
                  const fb = `https://schaledb.com/images/student/icon/${selectedStudent.id}.webp`;
                  if (img.src !== fb) img.src = fb;
                }}
                className="w-10 h-10 rounded-xl object-cover object-top border border-sky-400/50"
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

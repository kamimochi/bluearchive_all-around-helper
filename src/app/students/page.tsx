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
  Sparkles,
  Volume2,
  Play,
  Square,
  Maximize2,
  Minimize2,
  Shield,
  Crosshair,
  Heart,
  Zap,
  Award,
  User,
  Music,
  ExternalLink,
  Layers,
  Image as ImageIcon,
  Film,
  Smile,
  Check,
  RotateCcw,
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

const BULLET_COLORS: Record<string, string> = {
  爆発: "bg-[#b91c1c] text-white",
  貫通: "bg-[#d97706] text-white",
  神秘: "bg-[#1d4ed8] text-white",
  振動: "bg-[#7e22ce] text-white",
  分解: "bg-[#0f766e] text-white",
};

const ARMOR_COLORS: Record<string, string> = {
  軽装備: "bg-[#991b1b] text-red-50",
  重装甲: "bg-[#b45309] text-amber-50",
  特殊装甲: "bg-[#1e40af] text-blue-50",
  弾力装甲: "bg-[#6b21a8] text-purple-50",
  複合装甲: "bg-[#115e59] text-teal-50",
};

const ADAPTATION_BADGE: Record<number, { grade: string; color: string }> = {
  0: { grade: "D", color: "bg-rose-600 text-white" },
  1: { grade: "C", color: "bg-orange-500 text-white" },
  2: { grade: "B", color: "bg-amber-400 text-slate-900" },
  3: { grade: "A", color: "bg-lime-500 text-white" },
  4: { grade: "S", color: "bg-emerald-500 text-white" },
  5: { grade: "SS", color: "bg-sky-500 text-white ring-2 ring-sky-200" },
};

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

  // Catalog state (loaded dynamically from /data/studentsCatalog.json to keep bundle ultra-fast)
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

  // Initialize Auth & URL params & Catalog
  useEffect(() => {
    fetchStudentsCatalog().then((data) => {
      setStudentsCatalog(data);
      if (typeof window !== "undefined") {
        const idParam = Number(new URLSearchParams(window.location.search).get("id"));
        if (idParam && data.some((s) => s.id === idParam)) {
          setSelectedStudentId(idParam);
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

  // Reset expression & stop audio when switching student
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

  // Distinct filter options
  const allSchools = useMemo(() => {
    const s = new Set<string>();
    STUDENTS_CATALOG.forEach((st) => s.add(st.school));
    return Array.from(s);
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

  /** 青字の検索トークン（絵師・CV等）を追加／解除する。同じトークンを再クリックすると解除。 */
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

    // Optional unobtrusive grouping by base student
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

  // Showcase View Component (reused in Right Pane & Fullscreen Theater Modal)
  const renderShowcaseContent = (isTheater: boolean) => (
    <div
      className={`relative w-full overflow-hidden bg-slate-900 select-none ${
        isTheater ? "h-full rounded-2xl" : "h-[360px] sm:h-[420px] rounded-2xl border border-slate-200/80 shadow-inner"
      }`}
    >
      {/* Mode 1: Standing Sprite Expression Viewer */}
      {visualMode === "sprite" && (
        <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
          {showSpriteBg ? (
            <img
              src={bgImageUrl}
              alt=""
              className="absolute inset-0 w-full h-full object-cover opacity-85 transition-opacity duration-300"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src =
                  "https://schaledb.com/images/background/BG_CraftChamber_Night.jpg";
              }}
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950" />
          )}

          {/* Full-body Standing Sprite with expression */}
          <img
            key={`${selectedStudent.id}-${selectedExpr}`}
            src={spriteImageUrl}
            alt={`${selectedStudent.name} (${selectedExpr})`}
            className="relative z-10 h-[94%] w-auto object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.45)] transition-transform duration-200"
            onError={(e) => {
              const img = e.currentTarget as HTMLImageElement;
              if (img.src !== spriteFallbackUrl) {
                img.src = spriteFallbackUrl;
              }
            }}
          />

          {/* Top-left Background Toggle */}
          <div className="absolute top-3 left-3 z-20 flex items-center gap-1.5">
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
          </div>

          {/* Bottom Expression Differential Selector Bar */}
          <div className="absolute bottom-2.5 left-2.5 right-2.5 z-20 flex items-center gap-1.5 overflow-x-auto py-1.5 px-2.5 rounded-xl bg-slate-950/70 backdrop-blur-md border border-white/15 scrollbar-thin">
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

      {/* Mode 2: Animated Memorial Lobby (Spine WebGL) */}
      {visualMode === "spine" && (
        <div className="w-full h-full">
          {selectedStudent.spineHomeId ? (
            <SpineMemorialPlayer
              spineHomeId={selectedStudent.spineHomeId}
              studentName={selectedStudent.name}
              fallbackLobbyImageUrl={lobbyImageUrl}
            />
          ) : (
            <div className="relative w-full h-full flex items-center justify-center">
              <img
                src={lobbyImageUrl}
                alt={`${selectedStudent.name} メモロビ`}
                className="w-full h-full object-cover"
              />
            </div>
          )}
        </div>
      )}

      {/* Mode 3: Static High-Res Memorial Lobby CG */}
      {visualMode === "staticLobby" && (
        <div className="relative w-full h-full flex items-center justify-center bg-slate-950">
          <img
            src={lobbyImageUrl}
            alt={`${selectedStudent.name} メモリアルロビー`}
            className="w-full h-full object-contain"
          />
          <div className="absolute top-3 left-3 bg-slate-900/75 backdrop-blur-md text-white text-[11px] font-bold px-3 py-1 rounded-full border border-white/15">
            静止画メモリアルロビー
          </div>
        </div>
      )}

      {/* Top-right Mode Switcher + BGM Button + Theater Expand Button */}
      <div className="absolute top-3 right-3 z-30 flex flex-wrap items-center justify-end gap-1.5">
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
    </div>
  );

  return (
    <div className="min-h-screen bg-[#eef4f9] text-slate-800 flex flex-col">
      {/* Top Global Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#1e293b]/95 backdrop-blur-md text-white border-b border-slate-700/80 shadow-md">
        <div className="max-w-[1640px] mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 sm:gap-5">
            <Link
              href="/"
              className="flex items-center gap-2 font-black tracking-tight text-base sm:text-lg text-sky-400 hover:text-sky-300 transition"
            >
              <span className="w-7 h-7 rounded-lg bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300 text-xs">
                BA
              </span>
              <span>Schale Hub</span>
            </Link>

            <nav className="flex items-center gap-1 text-xs sm:text-sm font-bold">
              <Link
                href="/"
                className="px-2.5 py-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition flex items-center gap-1.5"
              >
                <Home className="w-4 h-4" />
                <span className="hidden sm:inline">メインハブ</span>
              </Link>
              <Link
                href="/story"
                className="px-2.5 py-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition flex items-center gap-1.5"
              >
                <BookOpen className="w-4 h-4" />
                <span>ストーリー</span>
              </Link>
              <Link
                href="/events"
                className="px-2.5 py-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition flex items-center gap-1.5"
              >
                <Calendar className="w-4 h-4" />
                <span>イベント一覧</span>
              </Link>
              <Link
                href="/students"
                className="px-3 py-1.5 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-400/40 flex items-center gap-1.5 shadow-sm"
              >
                <Users className="w-4 h-4" />
                <span>生徒データベース</span>
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-300">
            <span className="px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 font-semibold">
              全 {STUDENTS_CATALOG.length} 生徒収録
            </span>
          </div>
        </div>
      </header>

      {/* Main 2-Pane Container */}
      <main className="flex-1 max-w-[1640px] w-full mx-auto p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT PANE: Student Search, Filter, Sort & Grid (5 cols on lg) */}
        <section className="lg:col-span-5 xl:col-span-5 bg-white/95 backdrop-blur-md rounded-2xl shadow-sm border border-slate-200/90 flex flex-col lg:sticky lg:top-[72px] lg:max-h-[calc(100vh-88px)] overflow-hidden">
          {/* Search & Controls Header */}
          <div className="p-3.5 border-b border-slate-200/80 space-y-2.5 bg-slate-50/70">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="名前・学園・部活・声優・絵師・演算子 (身長>=160 衣装:0 等)..."
                  className="w-full pl-9 pr-14 py-2 rounded-full bg-white border border-slate-200/90 text-xs sm:text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400 shadow-inner"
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

              {/* Filter Drawer Button */}
              <button
                type="button"
                onClick={() => setShowFilterDrawer((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold border transition cursor-pointer shrink-0 ${
                  showFilterDrawer || activeFilterCount > 0
                    ? "bg-sky-600 text-white border-sky-600 shadow-sm"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>絞り込み</span>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.2 bg-white text-sky-700 rounded-full text-[10px] font-black">
                    {activeFilterCount}
                  </span>
                )}
              </button>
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-slate-300">
                  <div>・<code className="text-amber-300">school:トリニティ</code> : 学園指定</div>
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

            {/* Sort & Count Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-600">
                  該当: <span className="text-sky-600 font-black">{filteredStudents.length}</span> /{" "}
                  {STUDENTS_CATALOG.length} 人
                </span>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="inline-flex items-center gap-0.5 text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    リセット
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-400 cursor-pointer"
                >
                  <option value="default">デフォルト（実装・ID順）</option>
                  <option value="name">五十音順（あいうえお順）</option>
                  <option value="altCount">衣装違いの数順</option>
                  <option value="height">身長順</option>
                  <option value="birthday">誕生日順</option>
                  <option value="age">年齢順</option>
                  <option value="attack">攻撃力順 (Lv.100)</option>
                  <option value="hp">最大HP順 (Lv.100)</option>
                  <option value="defense">防御力順 (Lv.100)</option>
                  <option value="heal">治癒力順 (Lv.100)</option>
                  <option value="cost">EXスキルコスト順</option>
                </select>
                <button
                  type="button"
                  onClick={() => setSortOrder((o) => (o === "asc" ? "desc" : "asc"))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 transition cursor-pointer"
                  title="昇順・降順を切り替え"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-sky-600" />
                  {sortOrder === "asc" ? "昇順" : "降順"}
                </button>
              </div>
            </div>

            {/* Expandable Comprehensive Filter Drawer */}
            {showFilterDrawer && (
              <div className="pt-2.5 mt-2 border-t border-slate-200/90 max-h-[52vh] overflow-y-auto pr-1 space-y-3 text-xs scrollbar-thin">
                {/* 1. Number of Alt Costumes (衣装違いの数) */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700">衣装違いの数（別衣装の数）</span>
                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 cursor-pointer hover:text-slate-700">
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
                      { key: "1", label: "衣装違い1着 (計2着)" },
                      { key: "2", label: "衣装違い2着 (計3着)" },
                      { key: "3+", label: "衣装違い3着以上" },
                    ].map((item) => {
                      const active = selectedAltCounts.includes(item.key);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => toggleItem(selectedAltCounts, item.key, setSelectedAltCounts)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                            active
                              ? "bg-sky-600 text-white border-sky-600"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Squad Type & Tactic Role & Position */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <span className="font-bold text-slate-700">部隊タイプ / ポジション</span>
                    <div className="flex flex-wrap gap-1">
                      {["STRIKER", "SPECIAL"].map((sq) => (
                        <button
                          key={sq}
                          type="button"
                          onClick={() => toggleItem(selectedSquadTypes, sq, setSelectedSquadTypes)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                            selectedSquadTypes.includes(sq)
                              ? sq === "STRIKER"
                                ? "bg-rose-600 text-white border-rose-600"
                                : "bg-sky-600 text-white border-sky-600"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {sq}
                        </button>
                      ))}
                      {["FRONT", "MIDDLE", "BACK"].map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          onClick={() => toggleItem(selectedPositions, pos, setSelectedPositions)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                            selectedPositions.includes(pos)
                              ? "bg-slate-800 text-white border-slate-800"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {pos}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="font-bold text-slate-700">役割（クラス）</span>
                    <div className="flex flex-wrap gap-1">
                      {["タンク", "アタッカー", "ヒーラー", "サポーター", "T.S"].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => toggleItem(selectedRoles, r, setSelectedRoles)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                            selectedRoles.includes(r)
                              ? "bg-indigo-600 text-white border-indigo-600"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 3. Attack & Defense Types */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <span className="font-bold text-slate-700">攻撃属性</span>
                    <div className="flex flex-wrap gap-1">
                      {["爆発", "貫通", "神秘", "振動"].map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => toggleItem(selectedBulletTypes, b, setSelectedBulletTypes)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                            selectedBulletTypes.includes(b)
                              ? `${BULLET_COLORS[b]} border-transparent shadow-sm`
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {b}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="font-bold text-slate-700">防御属性</span>
                    <div className="flex flex-wrap gap-1">
                      {["軽装備", "重装甲", "特殊装甲", "弾力装甲"].map((ar) => (
                        <button
                          key={ar}
                          type="button"
                          onClick={() => toggleItem(selectedArmorTypes, ar, setSelectedArmorTypes)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                            selectedArmorTypes.includes(ar)
                              ? `${ARMOR_COLORS[ar]} border-transparent shadow-sm`
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {ar}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 4. Initial Star & Availability */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <span className="font-bold text-slate-700">初期レア度</span>
                    <div className="flex flex-wrap gap-1">
                      {[3, 2, 1].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => toggleItem(selectedStars, star, setSelectedStars)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                            selectedStars.includes(star)
                              ? "bg-amber-500 text-white border-amber-500"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {"★".repeat(star)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="font-bold text-slate-700">募集区分（入手方法）</span>
                    <div className="flex flex-wrap gap-1">
                      {["恒常", "アーカイブ募集", "限定", "フェス限定", "イベント配布"].map((av) => (
                        <button
                          key={av}
                          type="button"
                          onClick={() => toggleItem(selectedAvailabilities, av, setSelectedAvailabilities)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                            selectedAvailabilities.includes(av)
                              ? "bg-sky-600 text-white border-sky-600"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {av}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 5. School & Club */}
                <div className="space-y-1">
                  <span className="font-bold text-slate-700">学園</span>
                  <div className="flex flex-wrap gap-1">
                    {allSchools.map((sch) => (
                      <button
                        key={sch}
                        type="button"
                        onClick={() => toggleItem(selectedSchools, sch, setSelectedSchools)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                          selectedSchools.includes(sch)
                            ? "bg-sky-600 text-white border-sky-600"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {sch}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="font-bold text-slate-700">部活</span>
                  <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto p-1 bg-white rounded-xl border border-slate-200/70">
                    {allClubs.map((cl) => (
                      <button
                        key={cl}
                        type="button"
                        onClick={() => toggleItem(selectedClubs, cl, setSelectedClubs)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                          selectedClubs.includes(cl)
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {cl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 6. Weapon Type & Equipment & Beloved Gear & Cover */}
                <div className="space-y-1">
                  <span className="font-bold text-slate-700">武器種</span>
                  <div className="flex flex-wrap gap-1">
                    {allWeaponTypes.map((wt) => (
                      <button
                        key={wt}
                        type="button"
                        onClick={() => toggleItem(selectedWeaponTypes, wt, setSelectedWeaponTypes)}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          selectedWeaponTypes.includes(wt)
                            ? "bg-slate-800 text-white border-slate-800"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {wt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="font-bold text-slate-700">装備スロット（複数選択でAND絞り込み）</span>
                  <div className="flex flex-wrap gap-1">
                    {allEquipmentTypes.map((eq) => (
                      <button
                        key={eq}
                        type="button"
                        onClick={() => toggleItem(selectedEquipments, eq, setSelectedEquipments)}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          selectedEquipments.includes(eq)
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {eq}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 7. Terrain Adaptation & Beloved Item & Cover */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { label: "市街地適性", state: selectedStreetGrades, setter: setSelectedStreetGrades },
                    { label: "屋外適性", state: selectedOutdoorGrades, setter: setSelectedOutdoorGrades },
                    { label: "屋内適性", state: selectedIndoorGrades, setter: setSelectedIndoorGrades },
                  ].map((ter) => (
                    <div key={ter.label} className="space-y-1">
                      <span className="font-bold text-slate-700 text-[11px]">{ter.label}</span>
                      <div className="flex gap-1">
                        {["S", "A", "B", "C", "D"].map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => toggleItem(ter.state, g, ter.setter)}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border transition cursor-pointer ${
                              ter.state.includes(g)
                                ? "bg-sky-600 text-white border-sky-600"
                                : "bg-white text-slate-600 border-slate-200"
                            }`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-700">愛用品:</span>
                    {(["all", "yes", "no"] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setFilterGear(v)}
                        className={`px-2 py-0.5 rounded text-[11px] font-bold border cursor-pointer ${
                          filterGear === v
                            ? "bg-pink-600 text-white border-pink-600"
                            : "bg-white text-slate-600 border-slate-200"
                        }`}
                      >
                        {v === "all" ? "すべて" : v === "yes" ? "あり" : "なし"}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-700">遮蔽物:</span>
                    {(["all", "yes", "no"] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setFilterCover(v)}
                        className={`px-2 py-0.5 rounded text-[11px] font-bold border cursor-pointer ${
                          filterCover === v
                            ? "bg-slate-800 text-white border-slate-800"
                            : "bg-white text-slate-600 border-slate-200"
                        }`}
                      >
                        {v === "all" ? "すべて" : v === "yes" ? "使用" : "不使用"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Student Cards Scrollable Grid */}
          <div className="flex-1 overflow-y-auto p-3">
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
              {filteredStudents.map((st) => {
                const isSelected = st.id === selectedStudent.id;
                // Optional sort metric badge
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
                    onClick={() => setSelectedStudentId(st.id)}
                    className={`group relative flex flex-col rounded-xl overflow-hidden border text-left transition-all cursor-pointer ${
                      isSelected
                        ? "border-sky-500 ring-2 ring-sky-400/60 bg-sky-50/70 shadow-md -translate-y-0.5"
                        : "border-slate-200/90 bg-white hover:border-sky-300 hover:shadow-md hover:-translate-y-0.5"
                    }`}
                  >
                    {/* Card Portrait Thumbnail */}
                    <div className="relative h-24 sm:h-28 w-full bg-gradient-to-br from-slate-100 to-slate-200 overflow-hidden shrink-0">
                      <img
                        src={`https://schaledb.com/images/student/icon/${st.id}.webp`}
                        alt={st.name}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />

                      {/* Top-left Bullet & Armor Color Pills */}
                      <div className="absolute top-1 left-1 flex flex-col gap-0.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-black leading-none shadow ${
                            BULLET_COLORS[st.bulletType] || "bg-slate-700 text-white"
                          }`}
                        >
                          {st.bulletType}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold leading-none shadow ${
                            ARMOR_COLORS[st.armorType] || "bg-slate-600 text-white"
                          }`}
                        >
                          {st.armorType.replace("装甲", "").replace("装備", "")}
                        </span>
                      </div>

                      {/* Top-right Squad Badge */}
                      <span
                        className={`absolute top-1 right-1 px-1.5 py-0.5 rounded text-[8px] font-black tracking-tighter leading-none shadow ${
                          st.squadType === "STRIKER"
                            ? "bg-rose-600/90 text-white"
                            : "bg-sky-600/90 text-white"
                        }`}
                      >
                        {st.squadType === "STRIKER" ? "ST" : "SP"}
                      </span>

                      {/* Bottom Star & Weapon Bar */}
                      <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent px-1.5 pt-3 pb-1 flex items-center justify-between text-[10px]">
                        <span className="text-amber-300 font-black tracking-tighter drop-shadow">
                          {"★".repeat(st.starGrade)}
                        </span>
                        <span className="text-white font-bold bg-black/45 px-1 rounded text-[9px]">
                          {st.weaponType}
                        </span>
                      </div>
                    </div>

                    {/* Student Name & Meta */}
                    <div className="p-1.5 flex flex-col gap-0.5 bg-white">
                      <div className="text-[11px] font-bold text-slate-800 truncate leading-snug">
                        {st.name}
                      </div>
                      <div className="flex items-center justify-between gap-1 text-[9px] text-slate-500 truncate">
                        <span className="truncate">{st.school}</span>
                        {st.availability !== "恒常" && st.availability !== "アーカイブ募集" && (
                          <span className="px-1 rounded bg-amber-100 text-amber-800 font-bold shrink-0">
                            {st.availability.replace("イベント", "").replace("限定", "") || "限定"}
                          </span>
                        )}
                      </div>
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

        {/* RIGHT PANE: Selected Student Showcase & Comprehensive Details (7 cols on lg) */}
        <section className="lg:col-span-7 xl:col-span-7 space-y-4">
          {/* Student Header Card + Visual Showcase */}
          <div className="bg-white/95 backdrop-blur-md rounded-2xl shadow-sm border border-slate-200/90 p-4 sm:p-5 space-y-4">
            {/* Student Title & Quick Badges */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-3.5">
                <img
                  src={`https://schaledb.com/images/student/icon/${selectedStudent.id}.webp`}
                  alt={selectedStudent.name}
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-sky-200 shadow-sm shrink-0"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                    <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[11px] font-bold">
                      {selectedStudent.schoolLong}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold">
                      {selectedStudent.club}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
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

              {/* Combat Role Summary Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`px-2.5 py-1 rounded-lg text-xs font-black ${
                    selectedStudent.squadType === "STRIKER"
                      ? "bg-rose-600 text-white"
                      : "bg-sky-600 text-white"
                  }`}
                >
                  {selectedStudent.squadType}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-white text-xs font-bold">
                  {selectedStudent.tacticRole} / {selectedStudent.position}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                    BULLET_COLORS[selectedStudent.bulletType] || "bg-slate-700 text-white"
                  }`}
                >
                  {selectedStudent.bulletType}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                    ARMOR_COLORS[selectedStudent.armorType] || "bg-slate-700 text-white"
                  }`}
                >
                  {selectedStudent.armorType}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 border border-slate-200 text-xs font-black">
                  {selectedStudent.weaponType} {selectedStudent.cover ? "（遮蔽）" : ""}
                </span>
              </div>
            </div>

            {/* Interactive Visual Showcase (Standing Sprite Expressions / Animated Spine Memorial Lobby / Static CG) */}
            {renderShowcaseContent(false)}

            {/* Quick Deep-Links & Costume Switcher Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {/* Alt Costumes Switcher */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-slate-500 flex items-center gap-1 mr-1">
                  <Layers className="w-3.5 h-3.5 text-sky-500" />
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
                      className={`inline-flex items-center gap-1.5 pr-2.5 pl-1 py-1 rounded-full text-xs font-bold border transition cursor-pointer ${
                        active
                          ? "bg-sky-600 text-white border-sky-600 shadow-sm"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-sky-50 hover:border-sky-300"
                      }`}
                    >
                      <img
                        src={`https://schaledb.com/images/student/icon/${st.id}.webp`}
                        alt={st.name}
                        className="w-5 h-5 rounded-full object-cover"
                      />
                      <span>{st.name}</span>
                    </button>
                  );
                })}
              </div>

              {/* Story & MomoTalk Quick Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {selectedStudent.bondEpisodes.length > 0 && (
                  <Link
                    href={`/story?ep=${encodeURIComponent(selectedStudent.bondEpisodes[0].id)}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-pink-50 hover:bg-pink-100 text-pink-700 border border-pink-200 text-xs font-bold transition shadow-xs"
                  >
                    <Heart className="w-3.5 h-3.5 fill-pink-500 text-pink-500" />
                    絆ストーリーを読む ({selectedStudent.bondEpisodes.length}話)
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => handleOpenMomoTalkForStudent(selectedStudent.rawName)}
                  disabled={loadingMomoTalk}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ff8e9e]/15 hover:bg-[#ff8e9e]/25 text-[#d9536f] border border-[#ff8e9e]/40 text-xs font-bold transition cursor-pointer"
                >
                  <span>🍑</span>
                  {loadingMomoTalk ? "読み込み中..." : "MomoTalkを開く"}
                </button>
              </div>
            </div>
          </div>

          {/* Detail Navigation Tabs */}
          <div className="bg-white/95 backdrop-blur-md rounded-2xl shadow-sm border border-slate-200/90 overflow-hidden">
            <div className="grid grid-cols-4 border-b border-slate-200 bg-slate-50/80">
              {[
                { id: "stats", label: "性能・装備・固有武器", icon: Shield },
                { id: "skills", label: "スキル詳細", icon: Zap },
                { id: "profile", label: "プロフィール・登場イベ", icon: User },
                { id: "voice", label: "ボイス一覧", icon: Volume2 },
              ].map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id as any)}
                    className={`flex items-center justify-center gap-1.5 py-3 px-2 text-xs sm:text-sm font-bold border-b-2 transition cursor-pointer ${
                      active
                        ? "border-sky-500 text-sky-600 bg-white"
                        : "border-transparent text-slate-500 hover:text-slate-800 hover:bg-white/50"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* TAB 1: Stats, Terrain, Equipment, Unique Weapon & Beloved Gear */}
            {activeTab === "stats" && calculatedStats && (
              <div className="p-4 sm:p-6 space-y-6">
                {/* Terrain Affinity Row */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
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
                        baseVal: selectedStudent.streetAdaptation,
                      },
                      {
                        key: "Outdoor",
                        label: "屋外",
                        baseVal: selectedStudent.outdoorAdaptation,
                      },
                      {
                        key: "Indoor",
                        label: "屋内",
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
                      const badge = ADAPTATION_BADGE[finalVal] || ADAPTATION_BADGE[0];
                      return (
                        <div
                          key={t.key}
                          className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/80"
                        >
                          <span className="text-xs sm:text-sm font-bold text-slate-700">{t.label}</span>
                          <span
                            className={`px-3 py-1 rounded-lg text-xs sm:text-sm font-black shadow-xs ${badge.color}`}
                          >
                            {badge.grade}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Level Slider & Main Stats Table */}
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
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="text-[11px] text-slate-500 font-bold">最大HP</div>
                      <div className="text-base sm:text-lg font-black text-slate-900">
                        {calculatedStats.hp.toLocaleString()}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="text-[11px] text-slate-500 font-bold">攻撃力</div>
                      <div className="text-base sm:text-lg font-black text-slate-900">
                        {calculatedStats.atk.toLocaleString()}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="text-[11px] text-slate-500 font-bold">防御力</div>
                      <div className="text-base sm:text-lg font-black text-slate-900">
                        {calculatedStats.def.toLocaleString()}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="text-[11px] text-slate-500 font-bold">治癒力</div>
                      <div className="text-base sm:text-lg font-black text-slate-900">
                        {calculatedStats.heal.toLocaleString()}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs">
                    {[
                      { label: "命中値", val: selectedStudent.stats.accuracy },
                      { label: "回避値", val: selectedStudent.stats.dodge },
                      { label: "会心値", val: selectedStudent.stats.critical },
                      { label: "会心ダメージ", val: `${selectedStudent.stats.criticalDamage}%` },
                      { label: "安定値", val: selectedStudent.stats.stability },
                      { label: "通常射程", val: selectedStudent.stats.range },
                      { label: "装弾数", val: `${selectedStudent.stats.ammoCount} (${selectedStudent.stats.ammoCost})` },
                      { label: "コスト回復力", val: selectedStudent.stats.regenCost },
                      { label: "遮蔽物", val: selectedStudent.cover ? "使用する" : "不使用" },
                    ].map((stItem) => (
                      <div
                        key={stItem.label}
                        className="p-2.5 rounded-xl bg-white border border-slate-200/70 flex flex-col justify-between"
                      >
                        <span className="text-[10px] text-slate-400 font-bold">{stItem.label}</span>
                        <span className="font-bold text-slate-800 mt-0.5">{stItem.val}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Equipment Slots & Beloved Item (愛用品) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                    <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider">
                      通常装備スロット (3枠)
                    </h4>
                    <div className="flex items-center gap-2">
                      {selectedStudent.equipment.map((eq, i) => (
                        <div
                          key={i}
                          className="flex-1 py-2.5 px-3 rounded-xl bg-white border border-slate-200 text-center shadow-2xs"
                        >
                          <div className="text-[10px] text-slate-400 font-bold">SLOT {i + 1}</div>
                          <div className="text-xs font-black text-slate-800 mt-0.5">{eq}</div>
                        </div>
                      ))}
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

            {/* TAB 2: Skills (EX / Normal / Passive / Sub with Level Sliders & Gear/Weapon Toggles) */}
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

                {/* Skill Cards List */}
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
                        className="p-4 rounded-xl bg-white border border-slate-200/90 shadow-2xs space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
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
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: Profile, Bio, Alt Costumes & Related Stories/Events */}
            {activeTab === "profile" && (
              <div className="p-4 sm:p-6 space-y-6">
                {/* Profile Attributes Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: "フルネーム", val: `${selectedStudent.fullName} (${selectedStudent.fullRuby || "-"})` },
                    { label: "学園 / 部活", val: `${selectedStudent.school} / ${selectedStudent.club}` },
                    { label: "学年 / 年齢", val: `${selectedStudent.schoolYear} / ${selectedStudent.characterAge}` },
                    { label: "誕生日", val: selectedStudent.birthday },
                    { label: "身長", val: selectedStudent.heightMetric },
                    { label: "CV (声優)", val: selectedStudent.cv, filterPrefix: "cv:" },
                    { label: "イラストレーター", val: selectedStudent.illustrator, filterPrefix: "絵師:" },
                    { label: "趣味", val: selectedStudent.hobby },
                  ].map((prof) => (
                    <div
                      key={prof.label}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between"
                    >
                      <span className="text-[11px] font-bold text-slate-400">{prof.label}</span>
                      {prof.filterPrefix && prof.val !== "不明" ? (
                        <button
                          type="button"
                          onClick={() => toggleFilterToken(`${prof.filterPrefix}${prof.val}`)}
                          className={`text-xs sm:text-sm font-black text-left mt-0.5 cursor-pointer hover:underline ${
                            isFilterTokenActive(`${prof.filterPrefix}${prof.val}`)
                              ? "text-sky-700 underline decoration-2 decoration-sky-400"
                              : "text-sky-600"
                          }`}
                          title={`クリックで「${prof.filterPrefix}${prof.val}」を絞り込み（再クリックで解除）`}
                        >
                          {prof.val}
                        </button>
                      ) : (
                        <span className="text-xs sm:text-sm font-black text-slate-800 mt-0.5">
                          {prof.val}
                        </span>
                      )}
                    </div>
                  ))}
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

      {/* Grand Fullscreen Theater Modal (大画面シアターモード) */}
      {showTheaterModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex flex-col p-3 sm:p-6">
          <div className="flex items-center justify-between gap-4 pb-3 text-white">
            <div className="flex items-center gap-3">
              <img
                src={`https://schaledb.com/images/student/icon/${selectedStudent.id}.webp`}
                alt={selectedStudent.name}
                className="w-10 h-10 rounded-xl border border-sky-400/50"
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

export type BondBoxKind = "sr_choice" | "sr_random" | "ssr_random";

export type GiftAffinityTier = "super" | "great" | "good" | "normal";

export interface BondGiftItem {
  id: number;
  name: string;
  rarity: "SR" | "SSR";
  expValue: number;
  craftable: boolean;
  icon: string;
  tags: string[];
  /** Base64 encoded 8x8 RGBA icon fingerprint (256 bytes) */
  fp?: string;
}

export interface BondGiftBoxItem {
  id: number;
  name: string;
  rarity: "SR" | "SSR";
  boxKind: BondBoxKind;
  icon: string;
  /** Base64 encoded 8x8 RGBA icon fingerprint (256 bytes) */
  fp?: string;
}

export interface StudentFavorEntry {
  tags: string[];
  uniqueTags: string[];
  favorAlts?: number[];
}

export interface BondGiftCatalog {
  generatedAt: string;
  fpW?: number;
  fpH?: number;
  commonTags: string[];
  gifts: BondGiftItem[];
  boxes: BondGiftBoxItem[];
  students: Record<string, StudentFavorEntry>;
}

export interface EvaluatedGift extends BondGiftItem {
  matchedTags: number;
  exp: number;
  tier: GiftAffinityTier;
  tierLabel: string;
}

export interface EvaluatedBox extends BondGiftBoxItem {
  exp: number;
  expectedAvgExp: number;
  bestGift?: EvaluatedGift;
  note: string;
}

export const BOND_MAX_RANK = 100;

/**
 * Official EXP required to advance from Rank r -> r + 1 (index r - 1 for r = 1..99).
 */
export const BOND_EXP_TO_NEXT: readonly number[] = [
  // 1 -> 10
  15, 30, 30, 35, 35, 35, 40, 40, 40, 60,
  // 11 -> 20
  90, 105, 120, 140, 160, 180, 205, 230, 255, 285,
  // 21 -> 30
  315, 345, 375, 410, 445, 480, 520, 560, 600, 645,
  // 31 -> 40
  690, 735, 780, 830, 880, 930, 985, 1040, 1095, 1155,
  // 41 -> 50
  1215, 1275, 1335, 1400, 1465, 1530, 1600, 1670, 1740, 1815,
  // 51 -> 60
  1890, 1965, 2040, 2120, 2200, 2280, 2365, 2450, 2535, 2625,
  // 61 -> 70
  2715, 2805, 2895, 2990, 3085, 3180, 3280, 3380, 3480, 3585,
  // 71 -> 80
  3690, 3795, 3900, 4010, 4120, 4230, 4345, 4460, 4575, 4695,
  // 81 -> 90
  4815, 4935, 5055, 5180, 5305, 5430, 5560, 5690, 5820, 5955,
  // 91 -> 99 (reaching 100)
  6090, 6225, 6360, 6500, 6640, 6780, 6925, 7070, 7215,
];

/**
 * Cumulative EXP at exact start of Rank r (BOND_CUMULATIVE_EXP[1] === 0, [50] === 29175, [100] === 240225).
 */
export const BOND_CUMULATIVE_EXP: readonly number[] = (() => {
  const table = new Array<number>(BOND_MAX_RANK + 1).fill(0);
  for (let r = 2; r <= BOND_MAX_RANK; r++) {
    table[r] = table[r - 1] + BOND_EXP_TO_NEXT[r - 2];
  }
  return table;
})();

export function getBondExpToNext(rank: number): number {
  const r = Math.floor(rank);
  if (r < 1) return BOND_EXP_TO_NEXT[0];
  if (r >= BOND_MAX_RANK) return 0;
  return BOND_EXP_TO_NEXT[r - 1];
}

export function clampBondRank(rank: number): number {
  if (!Number.isFinite(rank)) return 1;
  return Math.min(BOND_MAX_RANK, Math.max(1, Math.floor(rank)));
}

/**
 * Evaluates every gift's EXP and affinity tier for a given student using Blue Archive's tag-matching rule.
 */
export function evaluateStudentGifts(
  catalog: BondGiftCatalog,
  studentId: number
): EvaluatedGift[] {
  const entry = catalog.students[String(studentId)];
  const combinedTags = [
    ...(entry?.tags || []),
    ...(entry?.uniqueTags || []),
    ...(catalog.commonTags || []),
  ];

  const evaluated: EvaluatedGift[] = catalog.gifts.map((gift) => {
    let matched = 0;
    for (const tag of combinedTags) {
      if (gift.tags.includes(tag)) matched += 1;
    }
    const grade = Math.min(matched, 3);
    const exp = (grade + 1) * gift.expValue;

    let tier: GiftAffinityTier = "normal";
    let tierLabel = `通常 (+${exp})`;
    if (gift.expValue === 60) {
      if (exp >= 240) {
        tier = "super";
        tierLabel = `大好物 (+${exp})`;
      } else if (exp >= 180) {
        tier = "great";
        tierLabel = `中好物 (+${exp})`;
      } else {
        tier = "normal";
        tierLabel = `通常 (+${exp})`;
      }
    } else {
      if (exp >= 80) {
        tier = "super";
        tierLabel = `特大好物 (+${exp})`;
      } else if (exp >= 60) {
        tier = "great";
        tierLabel = `大好物 (+${exp})`;
      } else if (exp >= 40) {
        tier = "good";
        tierLabel = `小好物 (+${exp})`;
      } else {
        tier = "normal";
        tierLabel = `通常 (+${exp})`;
      }
    }

    return {
      ...gift,
      matchedTags: matched,
      exp,
      tier,
      tierLabel,
    };
  });

  evaluated.sort((a, b) => {
    if (b.exp !== a.exp) return b.exp - a.exp;
    if (a.rarity !== b.rarity) return a.rarity === "SSR" ? -1 : 1;
    return a.id - b.id;
  });

  return evaluated;
}

/**
 * Evaluates Gift Boxes for the selected student:
 * - SR Choice Box: chooses the highest-EXP craftable SR gift for that student (+60 or +80)
 * - SR Random Box: conservatively assumes worst-case +20, also provides expected uniform average
 * - SSR Random Box: conservatively assumes worst-case +120, also provides expected uniform average
 */
export function evaluateStudentBoxes(
  catalog: BondGiftCatalog,
  evaluatedGifts: EvaluatedGift[]
): EvaluatedBox[] {
  const craftableSr = evaluatedGifts.filter((g) => g.rarity === "SR" && g.craftable);
  const craftableSsr = evaluatedGifts.filter((g) => g.rarity === "SSR" && g.craftable);

  const bestSr = craftableSr[0];
  const avgSr =
    craftableSr.length > 0
      ? craftableSr.reduce((sum, g) => sum + g.exp, 0) / craftableSr.length
      : 20;
  const avgSsr =
    craftableSsr.length > 0
      ? craftableSsr.reduce((sum, g) => sum + g.exp, 0) / craftableSsr.length
      : 120;

  return catalog.boxes.map((box) => {
    if (box.boxKind === "sr_choice") {
      const exp = bestSr?.exp ?? 60;
      return {
        ...box,
        exp,
        expectedAvgExp: exp,
        bestGift: bestSr,
        note: "好感度最大の贈り物へ交換前提",
      };
    }
    if (box.boxKind === "sr_random") {
      return {
        ...box,
        exp: 20,
        expectedAvgExp: Number(avgSr.toFixed(1)),
        note: "最低保証(ハズレ+20)前提",
      };
    }
    return {
      ...box,
      exp: 120,
      expectedAvgExp: Number(avgSsr.toFixed(1)),
      note: "最低保証(ハズレ+120)前提",
    };
  });
}

export interface BondGainSimulation {
  startRank: number;
  startExpInRank: number;
  startTotalExp: number;
  addedExp: number;
  endTotalExp: number;
  resultRank: number;
  rankGain: number;
  expInResultRank: number;
  nextRankNeed: number;
  progressPct: number;
  targetRank: number;
  targetTotalExp: number;
  remainingExpToTarget: number;
  expSurplus: number;
  targetReached: boolean;
}

export function simulateBondGain(
  currentRank: number,
  currentExpInRank: number,
  addedExp: number,
  targetRank: number
): BondGainSimulation {
  const startRank = clampBondRank(currentRank);
  const safeTargetRank = clampBondRank(targetRank);
  const curNeed = getBondExpToNext(startRank);
  const safeExpInRank =
    curNeed > 0
      ? Math.min(Math.max(0, Math.floor(currentExpInRank)), curNeed - 1)
      : 0;
  const safeAdded = Math.max(0, Math.floor(addedExp));

  const startTotalExp = BOND_CUMULATIVE_EXP[startRank] + safeExpInRank;
  const maxTotalExp = BOND_CUMULATIVE_EXP[BOND_MAX_RANK];
  const endTotalExp = Math.min(maxTotalExp, startTotalExp + safeAdded);

  let resultRank = startRank;
  for (let r = BOND_MAX_RANK; r >= 1; r--) {
    if (endTotalExp >= BOND_CUMULATIVE_EXP[r]) {
      resultRank = r;
      break;
    }
  }

  const nextRankNeed = getBondExpToNext(resultRank);
  const expInResultRank =
    resultRank >= BOND_MAX_RANK
      ? 0
      : endTotalExp - BOND_CUMULATIVE_EXP[resultRank];
  const progressPct =
    resultRank >= BOND_MAX_RANK || nextRankNeed <= 0
      ? 100
      : Math.min(100, Math.round((expInResultRank / nextRankNeed) * 1000) / 10);

  const targetTotalExp = BOND_CUMULATIVE_EXP[safeTargetRank];
  const remainingExpToTarget = Math.max(0, targetTotalExp - endTotalExp);
  const expSurplus = Math.max(0, endTotalExp - targetTotalExp);

  return {
    startRank,
    startExpInRank: safeExpInRank,
    startTotalExp,
    addedExp: safeAdded,
    endTotalExp,
    resultRank,
    rankGain: Math.max(0, resultRank - startRank),
    expInResultRank,
    nextRankNeed,
    progressPct,
    targetRank: safeTargetRank,
    targetTotalExp,
    remainingExpToTarget,
    expSurplus,
    targetReached: endTotalExp >= targetTotalExp,
  };
}

export interface CafeRankSpec {
  rank: number;
  ratePerHour: number;
  maxCap: number;
}

// カフェ1号店の最高快適度ベースのAP生成仕様（2号店はクレジットのみ生成）
export const CAFE_RANK_SPECS: CafeRankSpec[] = [
  { rank: 1, ratePerHour: 3.67, maxCap: 90 },
  { rank: 2, ratePerHour: 5.88, maxCap: 141 },
  { rank: 3, ratePerHour: 8.08, maxCap: 194 },
  { rank: 4, ratePerHour: 10.29, maxCap: 247 },
  { rank: 5, ratePerHour: 12.5, maxCap: 300 },
  { rank: 6, ratePerHour: 14.71, maxCap: 353 },
  { rank: 7, ratePerHour: 18.38, maxCap: 441 },
  { rank: 8, ratePerHour: 22.08, maxCap: 530 },
  { rank: 9, ratePerHour: 26.46, maxCap: 635 },
  { rank: 10, ratePerHour: 30.83, maxCap: 740 },
];

export const HARD_AP_CAP = 999;
export const MAILBOX_EXPIRE_HOURS = 24;
export const NATURAL_REGEN_PER_HOUR = 10; // 6分に1AP

export function getNaturalApCap(senseiLevel: number): number {
  const lv = Math.min(Math.max(Math.round(senseiLevel), 1), 90);
  return 60 + lv * 2;
}

/**
 * 青輝石AP回復の段階コスト（1日あたり合計石数・1回=120AP）
 * 1〜3回: 30 / 4〜6回: 60 / 7〜9回: 100 / 10〜12回: 150 / 13〜15回: 200 / 16〜20回: 300
 */
export function getPyroxeneCostPerDay(refreshesPerDay: number): number {
  const n = Math.min(Math.max(Math.round(refreshesPerDay), 0), 20);
  let cost = 0;
  for (let i = 1; i <= n; i++) {
    if (i <= 3) cost += 30;
    else if (i <= 6) cost += 60;
    else if (i <= 9) cost += 100;
    else if (i <= 12) cost += 150;
    else if (i <= 15) cost += 200;
    else cost += 300;
  }
  return cost;
}

/**
 * 戦術対抗戦コイン AP回復コスト（1日あたり）
 * 1回目: 45コイン(90AP)、以降ショップ更新10コイン+45コイン = 55コイン/回 (最大4回/日)
 */
export function getTacticalCoinCostPerDay(buysPerDay: number): number {
  const n = Math.min(Math.max(Math.round(buysPerDay), 0), 4);
  if (n <= 0) return 0;
  return 45 + (n - 1) * 55;
}

export interface ApStockpileInput {
  nowMs: number;
  targetMs: number;
  senseiLevel: number;
  currentAp: number;
  currentCafeStored: number;
  currentMailboxAp: number;
  cafeRank: number;
  customCafeRate?: number | null;
  customCafeCap?: number | null;
  dailyLoginMorningCount: number; // +50 AP
  dailyLoginEveningCount: number; // +50 AP
  dailyPvpTaskCount: number; // +45 AP
  dailyCircleCount: number; // +10 AP
  weeklyMissionCount: number; // +150 or +200 AP (we support 150 AP per check)
  apPackDays: number; // +150 AP/day (2週間APパッケージ等)
  stoneRefreshesPerDay: number; // 0..20 (120 AP each)
  stoneActiveDays: number; // 何日分割るか
  tacticalBuysPerDay: number; // 0..4 (90 AP each)
  tacticalActiveDays: number; // 何日分買うか
}

export interface ApStockpileResult {
  validWindow: boolean;
  hoursRemaining: number;
  naturalCap: number;
  cafeRate: number;
  cafeCap: number;
  naturalRegenGained: number;
  naturalFullAtMs: number | null;
  cafeGeneratedTotal: number;
  cafeKeepAtTarget: number;
  cafeCollectedBeforeTarget: number;
  cafeFillHours: number;
  safeMailWindowHours: number;
  safeMailStartMs: number;
  dailyFixedApTotal: number;
  weeklyApTotal: number;
  packApTotal: number;
  stoneApTotal: number;
  stoneCostTotal: number;
  tacticalApTotal: number;
  tacticalCoinsTotal: number;
  grossAvailableAp: number;
  pocketApAtTarget: number;
  mailboxApAtTarget: number;
  cafeClaimAtTarget: number;
  totalUsableAtTarget: number;
  wastedOverflowBeforeWindow: number;
}

export function calculateApStockpile(
  input: ApStockpileInput
): ApStockpileResult {
  const diffMs = Math.max(0, input.targetMs - input.nowMs);
  const hoursRemaining = diffMs / 3600000;
  const validWindow = input.targetMs > input.nowMs;

  const naturalCap = getNaturalApCap(input.senseiLevel);
  const rankSpec =
    CAFE_RANK_SPECS.find((c) => c.rank === input.cafeRank) ||
    CAFE_RANK_SPECS[CAFE_RANK_SPECS.length - 1];
  const cafeRate =
    input.customCafeRate && input.customCafeRate > 0
      ? input.customCafeRate
      : rankSpec.ratePerHour;
  const cafeCap =
    input.customCafeCap && input.customCafeCap > 0
      ? input.customCafeCap
      : rankSpec.maxCap;

  // 自然回復（現在APが自然上限未満の時間帯のみ生成、上限超えは自然増加停止）
  let naturalRegenGained = 0;
  let naturalFullAtMs: number | null = null;
  if (input.currentAp < naturalCap && validWindow) {
    const needed = naturalCap - input.currentAp;
    const hoursToCap = needed / NATURAL_REGEN_PER_HOUR;
    naturalFullAtMs = input.nowMs + hoursToCap * 3600000;
    naturalRegenGained = Math.floor(
      Math.min(needed, hoursRemaining * NATURAL_REGEN_PER_HOUR)
    );
  }

  // カフェ貯蓄（目標時刻直前に満タン以内で1回分まるごと溜められる想定）
  const maxPossibleCafeTotal = Math.floor(
    input.currentCafeStored + hoursRemaining * cafeRate
  );
  // カフェ100%満タンまでの所要時間
  const cafeFillHours = cafeRate > 0 ? cafeCap / cafeRate : 24;
  // 目標時刻にカフェに残しておく量（最大 cafeCap、ただし残り時間の総量を超えない）
  const cafeClaimAtTarget = Math.min(cafeCap, maxPossibleCafeTotal);
  const cafeCollectedBeforeTarget = Math.max(
    0,
    maxPossibleCafeTotal - cafeClaimAtTarget
  );

  // 各種回収予定AP（ユーザーが実際に計画する回数）
  const dailyFixedApTotal =
    Math.max(0, input.dailyLoginMorningCount) * 50 +
    Math.max(0, input.dailyLoginEveningCount) * 50 +
    Math.max(0, input.dailyPvpTaskCount) * 45 +
    Math.max(0, input.dailyCircleCount) * 10;

  const weeklyApTotal = Math.max(0, input.weeklyMissionCount) * 150;
  const packApTotal = Math.max(0, input.apPackDays) * 150;

  const stonePerDay = Math.min(Math.max(0, input.stoneRefreshesPerDay), 20);
  const stoneDays = Math.max(0, input.stoneActiveDays);
  const stoneApTotal = stonePerDay * stoneDays * 120;
  const stoneCostTotal = getPyroxeneCostPerDay(stonePerDay) * stoneDays;

  const tactPerDay = Math.min(Math.max(0, input.tacticalBuysPerDay), 4);
  const tactDays = Math.max(0, input.tacticalActiveDays);
  const tacticalApTotal = tactPerDay * tactDays * 90;
  const tacticalCoinsTotal = getTacticalCoinCostPerDay(tactPerDay) * tactDays;

  // 手持ち＋イベント前回収分の総和
  const safeMailWindowHours = MAILBOX_EXPIRE_HOURS;
  const safeMailStartMs = input.targetMs - safeMailWindowHours * 3600000;

  const earnedPool =
    input.currentAp +
    naturalRegenGained +
    cafeCollectedBeforeTarget +
    dailyFixedApTotal +
    weeklyApTotal +
    packApTotal +
    stoneApTotal +
    tacticalApTotal;

  // 手持ち上限は 999、超過分はメールボックス行き（ただし 24h 以内に送られた分のみ安全持ち越し可能想定）
  const pocketApAtTarget = Math.min(HARD_AP_CAP, earnedPool);
  const overflowToMail = Math.max(0, earnedPool - HARD_AP_CAP);

  // 24h以上の長期保持を計画している場合、24h前以前に手持ち上限999を大幅に超えて入れないよう警告するための目安
  const nonMailSafeFraction =
    hoursRemaining <= 24 ? 1 : Math.min(1, 24 / hoursRemaining);
  const estimatedExpiredBeforeTarget =
    hoursRemaining > 26 && overflowToMail > 0
      ? Math.max(
          0,
          Math.floor(
            overflowToMail * (1 - nonMailSafeFraction) -
              (HARD_AP_CAP - Math.min(HARD_AP_CAP, input.currentAp))
          )
        )
      : 0;

  const mailboxApAtTarget =
    Math.max(0, input.currentMailboxAp) + overflowToMail;

  const totalUsableAtTarget =
    pocketApAtTarget + mailboxApAtTarget + cafeClaimAtTarget;

  return {
    validWindow,
    hoursRemaining,
    naturalCap,
    cafeRate,
    cafeCap,
    naturalRegenGained,
    naturalFullAtMs,
    cafeGeneratedTotal: maxPossibleCafeTotal,
    cafeKeepAtTarget: cafeClaimAtTarget,
    cafeCollectedBeforeTarget,
    cafeFillHours,
    safeMailWindowHours,
    safeMailStartMs,
    dailyFixedApTotal,
    weeklyApTotal,
    packApTotal,
    stoneApTotal,
    stoneCostTotal,
    tacticalApTotal,
    tacticalCoinsTotal,
    grossAvailableAp: earnedPool + cafeClaimAtTarget + Math.max(0, input.currentMailboxAp),
    pocketApAtTarget,
    mailboxApAtTarget,
    cafeClaimAtTarget,
    totalUsableAtTarget,
    wastedOverflowBeforeWindow: estimatedExpiredBeforeTarget,
  };
}

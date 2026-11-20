import studentExpressionOverridesRaw from "./studentExpressionOverrides.json";

let generatedStudentExpressionLabels: Record<string, Record<string, string>> = {};
let exprLabelsLoaded = false;
let exprLabelsPromise: Promise<void> | null = null;

export function isExpressionLabelsLoaded(): boolean {
  return exprLabelsLoaded;
}

export async function ensureExpressionLabelsLoaded(): Promise<void> {
  if (exprLabelsLoaded) return;
  if (!exprLabelsPromise) {
    exprLabelsPromise = import("./studentExpressionLabels.json")
      .then((mod) => {
        generatedStudentExpressionLabels = (mod.default ?? mod) as Record<
          string,
          Record<string, string>
        >;
        exprLabelsLoaded = true;
      })
      .catch(() => {
        exprLabelsPromise = null;
      });
  }
  return exprLabelsPromise;
}

const repoOverrideExpressionLabels =
  studentExpressionOverridesRaw as Record<string, Record<string, string>>;

export type ExpressionOverridesMap = Record<string, Record<string, string>>;
const LOCAL_OVERRIDES_STORAGE_KEY = "ba_expr_overrides_v1";

export function getLocalExpressionOverrides(): ExpressionOverridesMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function setLocalExpressionOverride(
  studentName: string,
  expr: string,
  label: string
): ExpressionOverridesMap {
  const cur = getLocalExpressionOverrides();
  const next: ExpressionOverridesMap = { ...cur };
  const trimmed = label.trim();
  if (!trimmed) {
    if (next[studentName]) {
      const updated = { ...next[studentName] };
      delete updated[expr];
      if (Object.keys(updated).length === 0) delete next[studentName];
      else next[studentName] = updated;
    }
  } else {
    next[studentName] = { ...(next[studentName] || {}), [expr]: trimmed };
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LOCAL_OVERRIDES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

export function mergeExpressionOverridesForExport(
  localOverrides?: ExpressionOverridesMap
): ExpressionOverridesMap {
  const merged: ExpressionOverridesMap = { ...repoOverrideExpressionLabels };
  for (const [k, v] of Object.entries(localOverrides || getLocalExpressionOverrides())) {
    merged[k] = { ...(merged[k] || {}), ...v };
  }
  return merged;
}

/**
 * 立ち絵・表情差分の名前付けテンプレート設定ファイル
 *
 * 【使い方】
 * 1. S2_POSE_LABELS : S2_XX（別ポーズ・マスク着脱など）を持つ生徒の「切り替えボタン名」です。
 * 2. COMMON_EXPRESSION_LABELS : 全生徒共通で番号（00〜39, 99）に名前を付けたい場合に入力します。
 *    空欄（""）のままにすると、従来通り「01」「02」のように番号のみ表示されます。
 *    文字を入れると（例: "01": "笑顔"）、ボタンが「01 (笑顔)」のように表示されます。
 * 3. STUDENT_EXPRESSION_LABELS : 生徒ごとに個別の表情名を付けたい場合に入力します（共通設定より優先されます）。
 */

export interface PoseLabelConfig {
  /** 通常グループ（00, 01...）の切り替えボタン名 */
  normal: string;
  /** S2グループ（S2_00, S2_01...）の切り替えボタン名 */
  s2: string;
}

/**
 * ① S2_XX（別ポーズ・マスク着脱・ヒゲ着脱など）の切り替えボタン名テンプレート（全25枠）
 * 右側の文字を書き換えると、切り替えボタンの表示名がそのまま変わります。
 */
export const S2_POSE_LABELS: Record<string, PoseLabelConfig> = {
  "チェリノ": { normal: "通常", s2: "S2 (ヒゲなし)" },
  "チェリノ（温泉）": { normal: "通常", s2: "S2 (ヒゲなし)" },
  "ワカモ": { normal: "通常 (お面)", s2: "S2 (素顔)" },
  "ワカモ（水着）": { normal: "通常 (お面)", s2: "S2 (素顔)" },
  "アツコ": { normal: "通常 (マスク)", s2: "S2 (素顔)" },
  "サキ": { normal: "通常", s2: "S2差分" },
  "サキ（水着）": { normal: "通常", s2: "S2差分" },
  "ミサキ": { normal: "通常", s2: "S2差分" },
  "サオリ": { normal: "通常", s2: "S2 (マスク)" },
  "サオリ（水着）": { normal: "通常", s2: "S2差分" },
  "サオリ（ドレス）": { normal: "通常", s2: "S2差分" },
  "ヒマリ": { normal: "通常", s2: "S2差分" },
  "ミヤコ（水着）": { normal: "通常", s2: "S2差分" },
  "ミユ（水着）": { normal: "通常", s2: "S2差分" },
  "モエ（水着）": { normal: "通常", s2: "S2差分" },
  "ホシノ（臨戦・タンク）": { normal: "通常", s2: "S2差分" },
  "ホシノ（臨戦・アタッカー）": { normal: "通常", s2: "S2差分" },
  "マリー（アイドル）": { normal: "通常", s2: "S2差分" },
  "サクラコ（アイドル）": { normal: "通常", s2: "S2差分" },
  "ミネ（アイドル）": { normal: "通常", s2: "S2差分" },
  "ナギサ（水着）": { normal: "通常", s2: "S2差分" },
  "アカネ（制服）": { normal: "通常", s2: "S2差分" },
  "エリ": { normal: "通常", s2: "S2差分" },
  "コトネ": { normal: "通常", s2: "S2差分" },
  "ラナ": { normal: "通常", s2: "S2差分" },
};

/**
 * ② 番号（00〜39, 99）の共通名前テンプレート
 * "" の中に名前（例: "笑顔"）を入れると、ボタンに「01 (笑顔)」のように表示されます。
 * 空欄 "" の場合は番号（「01」）のみ表示されます。
 */
export const COMMON_EXPRESSION_LABELS: Record<string, string> = {
  "00": "通常",
  "01": "",
  "02": "",
  "03": "",
  "04": "",
  "05": "",
  "06": "",
  "07": "",
  "08": "",
  "09": "",
  "10": "",
  "11": "",
  "12": "",
  "13": "",
  "14": "",
  "15": "",
  "16": "",
  "17": "",
  "18": "",
  "19": "",
  "20": "",
  "21": "",
  "22": "",
  "23": "",
  "24": "",
  "25": "",
  "26": "",
  "27": "",
  "28": "",
  "29": "",
  "30": "",
  "31": "",
  "32": "",
  "33": "",
  "34": "",
  "35": "",
  "36": "",
  "37": "",
  "38": "",
  "39": "",
  "99": "",
};

/**
 * ③ 生徒別の個別表情名テンプレート（特定の生徒やS2_XXに個別の名前を付けたい場合）
 * 例:
 * "アツコ": {
 *   "00": "マスク通常",
 *   "01": "マスク目閉じ",
 *   "S2_01": "素顔・微笑み",
 * },
 */
export const STUDENT_EXPRESSION_LABELS: Record<string, Record<string, string>> = {
  // 必要に応じてここへ生徒名と表情キーを追加できます
};

/**
 * 内部ヘルパー：表情キー（"00", "S2_01", "diorama_03", "mask_01_S2_05" など）から
 * ベース番号（"00", "01", "03", "05"）を取り出す
 */
export function extractBaseExprNumber(expr: string): string {
  return expr
    .replace(/^diorama_/, "")
    .replace(/^mask_\d+_/, "")
    .replace(/^S2_/, "");
}

/**
 * 内部ヘルパー：その表情キーが S2 グループかどうか判定する
 */
export function isS2Expression(expr: string): boolean {
  return /(?:^|_)S2_/.test(expr);
}

/**
 * 内部ヘルパー：ボタンに表示するラベル文字列を生成する
 */
export function formatExpressionButtonLabel(
  studentName: string,
  expr: string,
  localOverrides?: ExpressionOverridesMap
): string {
  const baseNum = extractBaseExprNumber(expr);
  const localMap = localOverrides?.[studentName];
  const repoOverrideMap = repoOverrideExpressionLabels[studentName];
  const manualMap = STUDENT_EXPRESSION_LABELS[studentName];
  const autoMap = generatedStudentExpressionLabels[studentName];

  // 1. ブラウザローカル上書き
  const localExact = localMap?.[expr] || localMap?.[baseNum];
  if (localExact && localExact.trim()) {
    return `${baseNum} (${localExact.trim()})`;
  }

  // 2. リポジトリ恒久オーバーライド JSON (studentExpressionOverrides.json)
  const repoExact = repoOverrideMap?.[expr] || repoOverrideMap?.[baseNum];
  if (repoExact && repoExact.trim()) {
    return `${baseNum} (${repoExact.trim()})`;
  }

  // 3. 手動コード定義 (STUDENT_EXPRESSION_LABELS)
  const manualExact = manualMap?.[expr] || manualMap?.[baseNum];
  if (manualExact && manualExact.trim()) {
    return `${baseNum} (${manualExact.trim()})`;
  }

  // 4. 精度改善版・自動生成辞書 (他衣装・親キャラへの推測フォールバックなし)
  const autoExact = autoMap?.[expr] || autoMap?.[baseNum];
  if (autoExact && autoExact.trim()) {
    return `${baseNum} (${autoExact.trim()})`;
  }

  // 5. 共通テンプレート ("00": 通常 / "99": 目閉じ)
  const commonLabel = COMMON_EXPRESSION_LABELS[baseNum];
  if (commonLabel && commonLabel.trim()) {
    return `${baseNum} (${commonLabel.trim()})`;
  }

  // 6. 根拠不足・未設定時は素の番号のみ表示
  return baseNum;
}

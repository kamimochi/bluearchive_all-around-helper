import { safeGetItem, safeSetItem } from "@/lib/safeStorage";

export interface BackupKeySpec {
  key: string;
  label: string;
  jsonType?: "array" | "object";
}

export const BACKUP_KEY_SPECS: BackupKeySpec[] = [
  { key: "ba_story_favorites", label: "お気に入りストーリー", jsonType: "array" },
  { key: "ba_story_line_bookmarks", label: "行ブックマーク", jsonType: "array" },
  { key: "ba_story_read_eps", label: "既読エピソード履歴", jsonType: "array" },
  { key: "ba_last_read_ep", label: "最後に読んだ話", jsonType: "object" },
  { key: "ba_story_sensei_name", label: "先生の名前" },
  { key: "ba_theme", label: "ストーリー表示テーマ" },
  { key: "ba_story_font_size", label: "文字サイズ" },
  { key: "ba_story_line_height", label: "行間設定" },
  { key: "ba_story_hide_se", label: "SE表示設定" },
  { key: "ba_story_hide_bg", label: "背景表示設定" },
  { key: "ba_custom_schedules_v1", label: "マイ予定メモ", jsonType: "array" },
  { key: "ba_tier_list_v1", label: "Tier表データ", jsonType: "object" },
  {
    key: "ba_custom_momotalk_threads_v1",
    label: "MomoTalk制作スレッド",
    jsonType: "array",
  },
  {
    key: "ba_momotalk_advanced_notice_ack_v1",
    label: "MomoTalk上級モード確認状態",
  },
  {
    key: "ba_bond_gift_inventory_v1",
    label: "絆贈り物所持数",
    jsonType: "object",
  },
  { key: "ba_expr_overrides_v1", label: "表情ラベル編集", jsonType: "object" },
];

const SPEC_BY_KEY = new Map<string, BackupKeySpec>(
  BACKUP_KEY_SPECS.map((s) => [s.key, s])
);

const FORBIDDEN_KEY_PATTERN =
  /passcode|token|secret|auth|session|cookie|credential/i;

export const BACKUP_SCHEMA_ID = "ba-story-reader-backup" as const;
export const BACKUP_SCHEMA_VERSION = 1 as const;
const MAX_BACKUP_TEXT_BYTES = 10 * 1024 * 1024;

export interface LocalDataBackupPayload {
  schema: typeof BACKUP_SCHEMA_ID;
  version: typeof BACKUP_SCHEMA_VERSION;
  exportedAt: string;
  data: Record<string, string>;
}

export function getBackupSummary(): {
  presentKeys: BackupKeySpec[];
  totalBytes: number;
} {
  const presentKeys: BackupKeySpec[] = [];
  let totalBytes = 0;
  for (const spec of BACKUP_KEY_SPECS) {
    if (FORBIDDEN_KEY_PATTERN.test(spec.key)) continue;
    const val = safeGetItem(spec.key);
    if (val !== null) {
      presentKeys.push(spec);
      totalBytes += val.length;
    }
  }
  return { presentKeys, totalBytes };
}

export function exportLocalDataBackup(): LocalDataBackupPayload {
  const data: Record<string, string> = {};
  for (const spec of BACKUP_KEY_SPECS) {
    if (FORBIDDEN_KEY_PATTERN.test(spec.key)) continue;
    const val = safeGetItem(spec.key);
    if (val !== null) {
      data[spec.key] = val;
    }
  }
  return {
    schema: BACKUP_SCHEMA_ID,
    version: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  };
}

export function validateBackupJson(rawText: string):
  | {
      ok: true;
      data: Record<string, string>;
      exportedAt?: string;
      keyCount: number;
    }
  | { ok: false; error: string } {
  if (typeof rawText !== "string" || !rawText.trim()) {
    return { ok: false, error: "ファイルが空です。" };
  }
  if (rawText.length > MAX_BACKUP_TEXT_BYTES) {
    return {
      ok: false,
      error: "ファイルサイズが上限（10MB）を超えています。",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: "JSON の構文が正しくありません。" };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "バックアップファイルのルート形式が不正です。" };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.schema !== BACKUP_SCHEMA_ID || obj.version !== BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      error:
        "対応していないバックアップ形式（schema / version 不一致）です。",
    };
  }

  if (!obj.data || typeof obj.data !== "object" || Array.isArray(obj.data)) {
    return { ok: false, error: "バックアップの data フィールドが不正です。" };
  }

  const entries = Object.entries(obj.data as Record<string, unknown>);
  const sanitized: Record<string, string> = {};

  for (const [key, val] of entries) {
    if (FORBIDDEN_KEY_PATTERN.test(key)) {
      return {
        ok: false,
        error: `セキュリティ上インポートできないキーが含まれています: ${key}`,
      };
    }
    const spec = SPEC_BY_KEY.get(key);
    if (!spec) {
      return {
        ok: false,
        error: `未対応または不明なデータキーが含まれています: ${key}`,
      };
    }
    if (typeof val !== "string") {
      return {
        ok: false,
        error: `キー「${spec.label}」の値の型が文字列ではありません。`,
      };
    }
    if (spec.jsonType) {
      let decoded: unknown;
      try {
        decoded = JSON.parse(val);
      } catch {
        return {
          ok: false,
          error: `キー「${spec.label}」のJSONデータが破損しています。`,
        };
      }
      if (spec.jsonType === "array" && !Array.isArray(decoded)) {
        return {
          ok: false,
          error: `キー「${spec.label}」は配列形式である必要があります。`,
        };
      }
      if (
        spec.jsonType === "object" &&
        (!decoded || typeof decoded !== "object" || Array.isArray(decoded))
      ) {
        return {
          ok: false,
          error: `キー「${spec.label}」はオブジェクト形式である必要があります。`,
        };
      }
    }
    sanitized[key] = val;
  }

  return {
    ok: true,
    data: sanitized,
    exportedAt: typeof obj.exportedAt === "string" ? obj.exportedAt : undefined,
    keyCount: Object.keys(sanitized).length,
  };
}

export function applyLocalDataBackup(
  validatedData: Record<string, string>
): number {
  let count = 0;
  for (const [key, val] of Object.entries(validatedData)) {
    if (FORBIDDEN_KEY_PATTERN.test(key) || !SPEC_BY_KEY.has(key)) continue;
    if (safeSetItem(key, val)) {
      count++;
    }
  }

  if (typeof document !== "undefined" && "ba_theme" in validatedData) {
    const theme = validatedData.ba_theme;
    const root = document.documentElement;
    root.classList.remove("dark", "theme-sepia");
    if (theme === "dark") root.classList.add("dark");
    else if (theme === "sepia") root.classList.add("theme-sepia");
  }

  return count;
}

import sdModelCatalogRaw from "./sdModelCatalog.json";
import { R2_PUBLIC_BASE_URL } from "@/lib/r2Assets";

export interface SdModelEntry {
  file: string;
  sizeKB: number;
  source?: "r2" | "github";
}

export const SD_MODEL_CATALOG = sdModelCatalogRaw as Record<string, SdModelEntry>;

export const SD_MODEL_CDN_BASE =
  "https://raw.githubusercontent.com/lihaohong6/BlueArchiveModels/main/";

export function getSdModelInfo(studentId: number): SdModelEntry | null {
  return SD_MODEL_CATALOG[String(studentId)] || null;
}

export function getSdModelGlbUrl(fileOrEntry: string | SdModelEntry): string {
  const file = typeof fileOrEntry === "string" ? fileOrEntry : fileOrEntry.file;
  const source = typeof fileOrEntry === "string" ? undefined : fileOrEntry.source;
  if (source === "r2" || file.startsWith("sd-models/")) {
    return `${R2_PUBLIC_BASE_URL}/${file.replace(/^\/+/, "")}`;
  }
  return `${SD_MODEL_CDN_BASE}${encodeURIComponent(file)}`;
}

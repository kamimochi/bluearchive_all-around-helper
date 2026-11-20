import portraitDataRaw from "./spritePortraitsData.json";
import {
  md5,
  getWikiFileUrl,
  getWikiThumbUrl,
  toWikiThumbFromUrl,
  getFastThumbUrl,
} from "./wikiImageUrl";

export {
  md5,
  getWikiFileUrl,
  getWikiThumbUrl,
  toWikiThumbFromUrl,
  getFastThumbUrl,
};

export interface SpritePortraitConfig {
  prefix: string;
  sep?: string;
  ml?: number;
  mt?: number;
  height?: number;
  d?: string;
}

const portraitData = portraitDataRaw as Record<string, SpritePortraitConfig>;

export interface SpritePortraitRenderProps {
  primaryUrl: string;
  fallbackUrl00: string;
  fallbackUrl01: string;
  ml: number;
  mt: number;
  height: number;
}

function lookupPortraitConfig(spineId?: string): SpritePortraitConfig | undefined {
  if (!spineId) return undefined;
  const normalized = spineId.trim().replace(/\s+/g, "_");
  return (
    portraitData[spineId] ||
    portraitData[normalized] ||
    portraitData[spineId.toLowerCase()] ||
    portraitData[normalized.toLowerCase()]
  );
}

/** 表情スプライトのクロップ設定が存在するキャラクターか */
export function hasSpritePortraitConfig(...spineIds: (string | undefined)[]): boolean {
  return spineIds.some((id) => Boolean(lookupPortraitConfig(id)));
}

export function getSpritePortraitProps(
  spineId?: string,
  expr?: string
): SpritePortraitRenderProps | null {
  if (!spineId) return null;
  const cfg = lookupPortraitConfig(spineId);

  const prefix = cfg?.prefix || spineId;
  const sep = cfg?.sep || "_";
  const ml = cfg?.ml ?? -54;
  const mt = cfg?.mt ?? -13;
  const height = cfg?.height ?? 305;

  let cleanExpr = (expr || cfg?.d || "00").trim();
  // Normalize single digit e.g. "1" -> "01"
  if (/^\d$/.test(cleanExpr)) {
    cleanExpr = `0${cleanExpr}`;
  }

  const primaryUrl = getWikiFileUrl(`${prefix}${sep}${cleanExpr}.png`);
  const fallbackUrl00 = getWikiFileUrl(`${prefix}${sep}${cfg?.d || "00"}.png`);
  const fallbackUrl01 = getWikiFileUrl(`${prefix}${sep}01.png`);

  return {
    primaryUrl,
    fallbackUrl00,
    fallbackUrl01,
    ml,
    mt,
    height,
  };
}

import sdExtraModelsRaw from "./sdExtraModels.json";
import type { SdModelEntry } from "./sdModelUrl";

export interface SdExtraModelEntry extends SdModelEntry {
  id: string;
  name: string;
  fullRuby: string;
  school: string;
  club: string;
  badgeLabel: string;
  portraitUrl: string;
}

export const SD_EXTRA_MODELS = sdExtraModelsRaw as SdExtraModelEntry[];

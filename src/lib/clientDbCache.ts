import { StoryDatabase } from "@/types/story";

let cachedDb: StoryDatabase | null = null;
let cachedPasscode: string = "";

export function getCachedDb(): { db: StoryDatabase | null; passcode: string } {
  return { db: cachedDb, passcode: cachedPasscode };
}

export function setCachedDb(db: StoryDatabase | null, passcode?: string): void {
  cachedDb = db;
  if (typeof passcode === "string") {
    cachedPasscode = passcode;
  }
}

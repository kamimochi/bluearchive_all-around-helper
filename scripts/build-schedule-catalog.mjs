import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = process.cwd();
const EVENTS_PATH = path.join(ROOT, "src", "lib", "eventsCatalog.json");
const STUDENTS_JP_PATH = path.join(ROOT, "public", "data", "studentsCatalog.json");
const STUDENTS_EN_PATH = path.join(
  ROOT,
  "tools_work",
  "jp_tables",
  "students_en.min.json"
);
const OUT_PATH = path.join(ROOT, "public", "data", "scheduleCatalog.json");

const TERRAIN_JA = {
  Street: "市街地",
  Outdoor: "屋外",
  Outdoors: "屋外",
  Indoor: "屋内",
  Indoors: "屋内",
  Urban: "市街地",
};

const ARMOR_JA = {
  LightArmor: "軽装備",
  Light: "軽装備",
  HeavyArmor: "重装甲",
  Heavy: "重装甲",
  Unarmed: "特殊装甲",
  Special: "特殊装甲",
  ElasticArmor: "弾力装甲",
  Elastic: "弾力装甲",
  Normal: "ノーマル",
};

const ATTACK_JA = {
  Explosion: "爆発",
  Pierce: "貫通",
  Mystic: "神秘",
  Sonic: "振動",
  Normal: "ノーマル",
};

const JFD_NAME_JA = {
  "Shooting Exercise": "合同火力演習・射撃演習",
  "Defense Exercise": "合同火力演習・防衛演習",
  "Assault Exercise": "合同火力演習・突破演習",
  "Escort Exercise": "合同火力演習・護衛演習",
};

const JFD_BANNER_BY_TYPE = {
  "Shooting Exercise": "/images/jfd/shooting.webp",
  "Defense Exercise": "/images/jfd/defense.webp",
  "Assault Exercise": "/images/jfd/assault.webp",
  "Escort Exercise": "/images/jfd/escort.webp",
};

const OFFICIAL_RAID_TEASER_OVERRIDES = {
  "ga-42": "/images/schedule/ga-39-goz.jpg",
  "lba-32": "/images/schedule/lba-32-set.jpg",
};

const TOTAL_ASSAULT_WIKI_BANNER = {
  "ビナー": wikiFileUrl("Raid_Banner_Binah.png"),
  "ケセド": wikiFileUrl("Raid_Banner_Chesed.png"),
  "ドラム缶ガニ": wikiFileUrl("Raid_Banner_Drumbarka.png"),
  "ゲブラ": wikiFileUrl("Raid_Banner_Geburah.png"),
  "ゴズ": wikiFileUrl("Raid_Banner_Goz.png"),
  "グレゴリオ": wikiFileUrl("Raid_Banner_Gregorius.png"),
  "ヒエロニムス": wikiFileUrl("Raid_Banner_Hieronymus.png"),
  "ホド": wikiFileUrl("Raid_Banner_Hod.png"),
  "ホバークラフト": wikiFileUrl("Raid_Banner_Hovercraft.png"),
  "KAITEN FX Mk.0": wikiFileUrl("Raid_Banner_Kaitenger.png"),
  "クロカゲ": wikiFileUrl("Raid_Banner_Kurokage.png"),
  "悪夢急行": wikiFileUrl("Raid_Banner_Nightmare_Train.png"),
  "ペロロジラ": wikiFileUrl("Raid_Banner_Perorodzilla.png"),
  "シロ&クロ": wikiFileUrl("Raid_Banner_ShiroKuro.png"),
  "イェソド": wikiFileUrl("Raid_Banner_Yesod.png"),
};

const GRAND_ASSAULT_WIKI_BANNER = {
  "ビナー": wikiFileUrl("EliminateRaid_Banner_Binah.png"),
  "ケセド": wikiFileUrl("EliminateRaid_Banner_Chesed.png"),
  "ゲブラ": wikiFileUrl("EliminateRaid_Banner_Geburah.png"),
  "ゴズ": wikiFileUrl("EliminateRaid_Banner_Goz.png"),
  "グレゴリオ": wikiFileUrl("EliminateRaid_Banner_Gregorius.png"),
  "ヒエロニムス": wikiFileUrl("EliminateRaid_Banner_Hieronymus.png"),
  "ホド": wikiFileUrl("EliminateRaid_Banner_Hod.png"),
  "ホバークラフト": wikiFileUrl("EliminateRaid_Banner_Hovercraft.png"),
  "KAITEN FX Mk.0": wikiFileUrl("EliminateRaid_Banner_Kaitenger.png"),
  "クロカゲ": wikiFileUrl("EliminateRaid_Banner_Kurokage.png"),
  "ペロロジラ": wikiFileUrl("EliminateRaid_Banner_Perorodzilla.png"),
  "シロ&クロ": wikiFileUrl("EliminateRaid_Banner_ShiroKuro.png"),
};

const LIMIT_BREAK_WIKI_BANNER = {
  "セトの憤怒": wikiFileUrl("Limit_Break_Raid_The_Fury_of_Set_promo.png"),
  "コクマー": wikiFileUrl("Limit_Break_Raid_Chokmah_promo.png"),
  "ティファレト": wikiFileUrl("Limit_Break_Raid_Tiphareth_promo.png"),
};

function extractOfficialBattleTeasers(newsRows) {
  const extracted = [];
  for (const row of newsRows) {
    const title = String(row.title || row.summary || "");
    const html = String(row.content || "");
    const pubDate = row.publishTime ? new Date(Number(row.publishTime) + 9 * 3600 * 1000) : null;
    const pubYear = pubDate ? pubDate.getUTCFullYear() : 2024;
    const parts = html.split(/(?=<img)/i);

    for (let i = 1; i < parts.length; i++) {
      const m = parts[i].match(/<img[^>]+src="([^"]+)"/i);
      if (!m) continue;
      const imgUrl = m[1];
      const prevText = (parts[i - 1] || "")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const nextText = parts[i]
        .replace(/<img[^>]*>/i, "")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const heading = (i === 1 ? `${title} ` : "") + prevText.slice(-180);
      const after = nextText.slice(0, 260);
      const nearBefore = prevText.slice(-160);

      const catPatterns = [
        ["grand_assault", /大決戦/g],
        ["total_assault", /総力戦/g],
        ["jfd", /合同火力演習/g],
        ["limit_break", /制約解除決戦/g],
      ];
      let bestCat = null;
      let bestPos = -1;
      for (const [cat, re] of catPatterns) {
        let match;
        while ((match = re.exec(heading)) !== null) {
          const snippetAfter = heading.slice(match.index, match.index + 32);
          if (/について|詳細|ショップ|調整|不具合|報酬|変更|追加/.test(snippetAfter)) continue;
          if (match.index > bestPos) {
            bestPos = match.index;
            bestCat = cat;
          }
        }
      }
      if (!bestCat) continue;

      const dateContext = `${after} ${nearBefore}`;
      let ymd = null;
      const dmFull = dateContext.match(/(20\d{2})\s*[年\/\-]\s*(\d{1,2})\s*[月\/\-]\s*(\d{1,2})/);
      if (dmFull) {
        ymd = `${dmFull[1]}-${dmFull[2].padStart(2, "0")}-${dmFull[3].padStart(2, "0")}`;
      } else {
        const dmShort = dateContext.match(/(\d{1,2})月\s*(\d{1,2})日/);
        if (dmShort) {
          let y = pubYear;
          const mo = Number(dmShort[1]);
          if (pubDate && pubDate.getUTCMonth() + 1 === 12 && mo === 1) y++;
          ymd = `${y}-${dmShort[1].padStart(2, "0")}-${dmShort[2].padStart(2, "0")}`;
        }
      }
      if (!ymd && pubDate) {
        ymd = `${pubDate.getUTCFullYear()}-${String(pubDate.getUTCMonth() + 1).padStart(
          2,
          "0"
        )}-${String(pubDate.getUTCDate()).padStart(2, "0")}`;
      }
      if (!ymd) continue;
      const startDayMs = Date.parse(`${ymd}T00:00:00+09:00`);
      if (!Number.isFinite(startDayMs)) continue;
      extracted.push({
        cat: bestCat,
        startDayMs,
        imgUrl,
        contextText: `${heading} ${after}`,
      });
    }
  }
  return extracted;
}

function getBossMatchKeywords(bossName) {
  if (!bossName) return [];
  if (bossName.includes("KAITEN")) return ["KAITEN"];
  if (bossName.includes("シロ&クロ")) return ["シロ&クロ", "シロ＆クロ", "シロ"];
  if (bossName.includes("セト")) return ["セト"];
  if (bossName.includes("悪夢急行")) return ["悪夢急行", "ナイトメアトレイン"];
  return [bossName];
}

function findOfficialTeaserUrl(item, officialTeasers) {
  if (OFFICIAL_RAID_TEASER_OVERRIDES[item.id]) {
    return OFFICIAL_RAID_TEASER_OVERRIDES[item.id];
  }
  const itemMs = item.startAt * 1000;
  const keywords = getBossMatchKeywords(item.bossName);
  const candidates = officialTeasers.filter(
    (t) => t.cat === item.category && Math.abs(t.startDayMs - itemMs) <= 4 * 86400 * 1000
  );
  if (candidates.length > 0) {
    candidates.sort((a, b) => {
      const aKw = keywords.some((kw) => a.contextText.includes(kw)) ? 0 : 1;
      const bKw = keywords.some((kw) => b.contextText.includes(kw)) ? 0 : 1;
      return aKw - bKw || Math.abs(a.startDayMs - itemMs) - Math.abs(b.startDayMs - itemMs);
    });
    return candidates[0].imgUrl;
  }
  if (item.category === "total_assault" && item.bossName) {
    return TOTAL_ASSAULT_WIKI_BANNER[item.bossName];
  }
  if (item.category === "grand_assault" && item.bossName) {
    return GRAND_ASSAULT_WIKI_BANNER[item.bossName] || TOTAL_ASSAULT_WIKI_BANNER[item.bossName];
  }
  if (item.category === "limit_break" && item.bossName) {
    return LIMIT_BREAK_WIKI_BANNER[item.bossName];
  }
  return undefined;
}

const CAMPAIGN_NAME_JA = {
  "Double Normal Missions rewards": { title: "任務（Normal）ドロップ量2倍", tag: "2倍", slug: "normal-2x" },
  "Triple Normal Missions rewards": { title: "任務（Normal）ドロップ量3倍", tag: "3倍", slug: "normal-3x" },
  "Double Hard Missions rewards": { title: "任務（Hard）ドロップ量2倍", tag: "2倍", slug: "hard-2x" },
  "Triple Hard Missions rewards": { title: "任務（Hard）ドロップ量3倍", tag: "3倍", slug: "hard-3x" },
  "Double Commissions rewards": { title: "特別依頼ドロップ量2倍", tag: "2倍", slug: "commissions-2x" },
  "Triple Commissions rewards": { title: "特別依頼ドロップ量3倍", tag: "3倍", slug: "commissions-3x" },
  "Double Bounty Hunts rewards": { title: "指名手配ドロップ量2倍", tag: "2倍", slug: "bounty-2x" },
  "Triple Bounty Hunts rewards": { title: "指名手配ドロップ量3倍", tag: "3倍", slug: "bounty-3x" },
  "Double Schedule rewards": { title: "スケジュール報酬2倍", tag: "2倍", slug: "schedule-2x" },
  "Triple Schedule rewards": { title: "スケジュール報酬3倍", tag: "3倍", slug: "schedule-3x" },
  "Double Scrimmage rewards": { title: "学園交流会ドロップ量2倍", tag: "2倍", slug: "scrimmage-2x" },
  "Triple Scrimmage rewards": { title: "学園交流会ドロップ量3倍", tag: "3倍", slug: "scrimmage-3x" },
  "Double level EXP": { title: "先生経験値獲得量2倍", tag: "2倍", slug: "exp-2x" },
  "Triple level EXP": { title: "先生経験値獲得量3倍", tag: "3倍", slug: "exp-3x" },
};

// Explicit WikiTide -> SchaleDB JP Student Id overrides where Wiki EN naming differs
const RATEUP_ID_OVERRIDES = {
  Arisu: 10015,
  "Shiroko (Riding)": 10024,
  "Shun (Kid)": 10025,
  "Neru (Bunny Girl)": 10026,
  "Karin (Bunny Girl)": 10027,
  "Asuna (Bunny Girl)": 10028,
  "Utaha (Cheerleader)": 10051,
  "Akane (Bunny Girl)": 20019,
  "Yuuka (Sportswear)": 10053,
  "Mari (Sportswear)": 10054,
  "Arisu (Maid)": 10066,
  "Toki (Bunny Girl)": 10067,
  "Kotori (Cheerleader)": 10076,
  "Haruna (Sportswear)": 20030,
  "Hare (Camping)": 10085,
  "Kotama (Camping)": 10084,
  "Hoshino (Battle)": 10098,
  "Shiroko＊Terror": 10100,
  "Mari (Idol)": 10105,
  "Sakurako (Idol)": 10106,
  "Yuuka (Pajama)": 10108,
  "Noa (Pajama)": 10109,
  "Asuna (School Uniform)": 10112,
  "Neru (School Uniform)": 10111,
  "Maki (Camping)": 20042,
  "Rio (Battle)": 10133,
  "Himari (Battle)": 20054,
  "Arisu (Battle)": 10134,
  "Yuzu (Battle)": 20055,
  "Eimi (Battle)": 10136,
  "Koyuki (Pajama)": 20056,
  "Akane (School Uniform)": 20057,
  Manami: 10154,
  Urara: 20064,
  "Shimiko (Magical)": 10155,
};

function wikiFileUrl(filename) {
  const clean = filename.trim().replace(/ /g, "_");
  if (!clean) return undefined;
  const md5 = crypto.createHash("md5").update(clean).digest("hex");
  return `https://static.wikitide.net/bluearchivewiki/${md5[0]}/${md5.slice(0, 2)}/${encodeURIComponent(clean)}`;
}

function parseIsoOrJstToUnix(raw) {
  if (!raw) return null;
  let s = raw.trim();
  if (!s) return null;
  // Format 1: 2022/03/09 11:00 (JST)
  if (/^\d{4}\/\d{2}\/\d{2}/.test(s)) {
    const normalized = s.replace(/\//g, "-").replace(" ", "T");
    const withSec = normalized.length === 16 ? `${normalized}:00+09:00` : `${normalized}+09:00`;
    const ms = Date.parse(withSec);
    return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
  }
  // Format 2: 2026-01-07T11:00+09 or +09:00
  s = s.replace(/([+-]\d{2})$/, "$1:00");
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s += "T00:00:00+09:00";
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

function jstRange(startDateStr, endDateStr) {
  const s = Date.parse(`${startDateStr}T00:00:00+09:00`);
  const e = Date.parse(`${(endDateStr || startDateStr)}T23:59:59+09:00`);
  return [Math.floor(s / 1000), Math.floor(e / 1000)];
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function fetchJsonWithFallback(urls) {
  let lastErr;
  for (const url of urls) {
    try {
      return await fetchJson(url);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("All URLs failed");
}

async function checkImageUrls(urls, concurrency = 18) {
  const validSet = new Set();
  const list = [...new Set(urls.filter(Boolean))];
  const headers = {
    "User-Agent":
      "Mozilla/5.0 (compatible; BAStoryReader/1.0; +https://ba-story-reader.vercel.app)",
  };
  let idx = 0;

  async function worker() {
    while (idx < list.length) {
      const i = idx++;
      const url = list[i];
      try {
        const res = await fetch(url, { method: "HEAD", headers });
        const ct = res.headers.get("content-type") || "";
        if (
          (res.ok && ct.startsWith("image/")) ||
          res.status === 403 ||
          res.status === 429 ||
          res.status >= 500
        ) {
          validSet.add(url);
        }
      } catch {
        // Do not purge WikiTide/CDN image URLs when CI/network is rate-limited
        if (url.includes("static.wikitide.net") || url.includes("schaledb.com")) {
          validSet.add(url);
        }
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return validSet;
}

function mapGachaKind(wikiType) {
  switch (wikiType) {
    case "FesGacha":
      return "fes";
    case "SelectPickupFesGacha":
      return "select_fes";
    case "LimitedGacha":
      return "limited";
    case "SelectPickupLimitedGacha":
      return "select_limited";
    case "SelectPickupGacha":
      return "select_pickup";
    default:
      return "pickup";
  }
}

function parseDayStart(sec) {
  const d = new Date(sec * 1000 + 9 * 3600 * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function getJstYmdParts(sec) {
  const d = new Date(sec * 1000 + 9 * 3600 * 1000);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

function normalizeTitleKey(s) {
  return String(s || "")
    .replace(/[\s　〜～・\-!！?？「」『』()（）]/g, "")
    .toLowerCase();
}

function parseJpPeriodFromNewsHtml(html) {
  const plain = String(html || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ");
  // Matches: 開催期間 2026年11月11日(水) メンテナンス後 ~ 2026年11月25日(水) 10:59
  const m = plain.match(
    /開催期間\s*(\d{4})年(\d{1,2})月(\d{1,2})日[^~～\d]*(?:(\d{1,2}):(\d{2})|メンテナンス後)[^~～]*[~～〜]\s*(\d{4})年(\d{1,2})月(\d{1,2})日[^0-9]*(\d{1,2}):(\d{2})/
  );
  if (!m) return null;
  const sH = m[4] ? Number(m[4]) : 17;
  const sMin = m[5] ? Number(m[5]) : 0;
  const sStr = `${m[1]}-${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}T${String(sH).padStart(2, "0")}:${String(sMin).padStart(2, "0")}:00+09:00`;
  const eStr = `${m[6]}-${String(m[7]).padStart(2, "0")}-${String(m[8]).padStart(2, "0")}T${String(m[9]).padStart(2, "0")}:${String(m[10]).padStart(2, "0")}:00+09:00`;
  const startAt = Math.floor(Date.parse(sStr) / 1000);
  const endAt = Math.floor(Date.parse(eStr) / 1000);
  if (!Number.isFinite(startAt) || !Number.isFinite(endAt)) return null;
  return [startAt, endAt];
}

async function main() {
  const nowUnix = Math.floor(Date.now() / 1000);
  const eventsCatalog = JSON.parse(fs.readFileSync(EVENTS_PATH, "utf8"));
  const jpStudents = JSON.parse(fs.readFileSync(STUDENTS_JP_PATH, "utf8"));

  // Preserve existing permanent addition / mini story timeline markers across rebuilds
  const existingPermAdditionMap = new Map();
  try {
    if (fs.existsSync(OUT_PATH)) {
      const prevOut = JSON.parse(fs.readFileSync(OUT_PATH, "utf8"));
      for (const prevItem of prevOut.items || []) {
        if (prevItem?.isPermanentAddition) {
          existingPermAdditionMap.set(prevItem.id, prevItem);
        }
      }
    }
  } catch {
    // ignore
  }

  let enRaw = {};
  if (fs.existsSync(STUDENTS_EN_PATH)) {
    enRaw = JSON.parse(fs.readFileSync(STUDENTS_EN_PATH, "utf8"));
  } else {
    try {
      enRaw = await fetchJsonWithFallback([
        "https://raw.githubusercontent.com/lonqie/SchaleDB/main/data/en/students.min.json",
        "https://schaledb.com/data/en/students.min.json",
      ]);
      console.log("Fetched SchaleDB EN students fallback from remote.");
    } catch (err) {
      console.warn("Could not load EN students list, relying on studentsCatalog.json + overrides:", err.message);
    }
  }
  const enList = Array.isArray(enRaw) ? enRaw : Object.values(enRaw);

  // Fetch recent official bluearchive.jp announcements so:
  // (a) unannounced future datamined gacha/event leaks are strictly excluded, and
  // (b) newly live official rerun events missing from static snapshots are patched in.
  let officialNewsRows = [];
  try {
    const newsApi = await fetchJson(
      "https://api-web.bluearchive.jp/api/news/list?typeId=&pageNum=50&pageIndex=1"
    );
    officialNewsRows = newsApi?.data?.rows || [];
    console.log("Fetched official bluearchive.jp announcements:", officialNewsRows.length);
  } catch (err) {
    console.warn("Official news fetch failed, falling back to nowUnix cutoff:", err.message);
  }

  const officialAnnouncementBlob = officialNewsRows
    .map((r) => `${r.summary || ""} ${r.content || ""}`)
    .join("\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

  const isOfficiallyAnnouncedFutureGacha = (startAtSec, students, rawNameJp, rawNameEn) => {
    if (!officialNewsRows.length) return false;
    const jp = getJstYmdParts(startAtSec);
    // Require exact start calendar date (e.g. "2026年11月18日" or "11月18日") in an announcement naming these students/banner
    const fullDateRe = new RegExp(`${jp.year}年0?${jp.month}月0?${jp.day}日`);
    const shortDateRe = new RegExp(`(?<!\\d)0?${jp.month}月0?${jp.day}日`);

    return officialNewsRows.some((r) => {
      if (!/ピックアップ募集/.test(r.summary || "")) return false;
      const text = `${r.summary || ""} ${r.content || ""}`
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ");
      if (!fullDateRe.test(text) && !shortDateRe.test(text)) return false;
      if (rawNameJp && text.includes(rawNameJp)) return true;
      if (rawNameEn && text.includes(rawNameEn)) return true;
      if (!students.length) return false;
      return students.every((st) => {
        const baseName = st.name.replace(/（.*?）/g, "").trim();
        return text.includes(st.name) || (baseName && text.includes(baseName));
      });
    });
  };

  const jpById = new Map(jpStudents.map((s) => [s.id, s]));
  const enNameToId = new Map();
  for (const s of jpStudents) {
    if (s.spritePrefix) {
      const sp = s.spritePrefix.toLowerCase();
      enNameToId.set(sp, s.id);
      enNameToId.set(sp.replace(/_/g, " "), s.id);
    }
    if (s.pathName) {
      enNameToId.set(s.pathName.toLowerCase(), s.id);
    }
  }
  for (const s of enList) {
    enNameToId.set(s.Name.toLowerCase(), s.Id);
    enNameToId.set(s.Name.replace(/\s+/g, "_").toLowerCase(), s.Id);
  }
  for (const [alias, id] of Object.entries(RATEUP_ID_OVERRIDES)) {
    enNameToId.set(alias.toLowerCase(), id);
  }

  const items = [];

  // 1. Story Events (initial + rerun) from src/lib/eventsCatalog.json
  const eventPeriods = [];
  const emittedEventKeys = new Set();
  for (const ev of eventsCatalog) {
    if (ev.openJp && ev.closeJp) {
      if (ev.openJp > nowUnix && !officialAnnouncementBlob.includes(ev.name)) {
        console.log("Skipped unannounced future event:", ev.name);
      } else {
        const isPermanentPool = ev.closeJp - ev.openJp > 60 * 86400;
        items.push({
          id: `event-${ev.schaleId}-orig`,
          category: "event",
          title: ev.name,
          subTitle: ev.welfareStudent
            ? `${ev.fullTitle} / 配布: ${ev.welfareStudent.name}`
            : ev.fullTitle,
          startAt: ev.openJp,
          endAt: ev.closeJp,
          isPermanentPool,
          isRerun: false,
          bannerUrl: ev.bgImageUrl,
          logoUrl: ev.logoImageUrl,
          eventSchaleId: ev.schaleId,
          tag: isPermanentPool
            ? "常設コンテンツ"
            : ev.kind === "special"
              ? "特殊作戦"
              : "初回",
        });
        emittedEventKeys.add(`${ev.schaleId}:orig`);
        if (!isPermanentPool) {
          eventPeriods.push({
            id: `event-${ev.schaleId}-orig`,
            schaleId: ev.schaleId,
            startAt: ev.openJp,
            endAt: ev.closeJp,
          });
        }
      }
    }
    if (ev.rerunOpenJp && ev.rerunCloseJp) {
      if (ev.rerunOpenJp > nowUnix && !officialAnnouncementBlob.includes(ev.name)) {
        console.log("Skipped unannounced future rerun event:", ev.name);
      } else {
        items.push({
          id: `event-${ev.schaleId}-rerun`,
          category: "event",
          title: `${ev.name}（復刻）`,
          subTitle: ev.welfareStudent
            ? `復刻開催 / 配布: ${ev.welfareStudent.name}`
            : "復刻開催",
          startAt: ev.rerunOpenJp,
          endAt: ev.rerunCloseJp,
          isRerun: true,
          bannerUrl: ev.bgImageUrl,
          logoUrl: ev.logoImageUrl,
          eventSchaleId: ev.schaleId,
          tag: "復刻",
        });
        emittedEventKeys.add(`${ev.schaleId}:rerun:${Math.floor(ev.rerunOpenJp / 86400)}`);
        eventPeriods.push({
          id: `event-${ev.schaleId}-rerun`,
          schaleId: ev.schaleId,
          startAt: ev.rerunOpenJp,
          endAt: ev.rerunCloseJp,
        });
      }
    }
    if (ev.permanentOpenJp) {
      const permId = `event-${ev.schaleId}-perm`;
      if (!existingPermAdditionMap.has(permId)) {
        existingPermAdditionMap.set(permId, {
          id: permId,
          category: "event",
          title: `${ev.name}（常設化）`,
          subTitle: "イベント常設化（この日からいつでも挑戦可能）",
          startAt: ev.permanentOpenJp,
          endAt: ev.permanentOpenJp + 86400,
          isPermanentAddition: true,
          additionKind: "イベント常設化",
          eventSchaleId: ev.schaleId,
          bannerUrl: ev.bgImageUrl,
          logoUrl: ev.logoImageUrl,
          tag: "常設化",
        });
      }
    }
  }

  // 1b. Supplement officially announced live/recent rerun events missing from static snapshot
  let eventsCatalogDirty = false;
  for (const row of officialNewsRows) {
    const sum = row.summary || "";
    const mTitle = sum.match(/【復刻イベント】「([^」]+)」/);
    if (!mTitle) continue;
    const range = parseJpPeriodFromNewsHtml(row.content);
    if (!range) continue;
    const [openAt, closeAt] = range;
    const norm = normalizeTitleKey(mTitle[1]);
    const matched = eventsCatalog.find(
      (ev) =>
        normalizeTitleKey(ev.name) === norm ||
        normalizeTitleKey(ev.fullTitle) === norm ||
        normalizeTitleKey(ev.name).includes(norm.slice(0, 8))
    );
    if (!matched) continue;
    if (!matched.rerunOpenJp || !matched.rerunCloseJp) {
      matched.rerunOpenJp = openAt;
      matched.rerunCloseJp = closeAt;
      eventsCatalogDirty = true;
    }
    const dup = eventPeriods.some(
      (ep) =>
        ep.schaleId === matched.schaleId && Math.abs(ep.startAt - openAt) <= 7 * 86400
    );
    if (dup) continue;
    items.push({
      id: `event-${matched.schaleId}-rerun`,
      category: "event",
      title: `${matched.name}（復刻）`,
      subTitle: matched.welfareStudent
        ? `復刻開催 / 配布: ${matched.welfareStudent.name}`
        : "復刻開催",
      startAt: openAt,
      endAt: closeAt,
      isRerun: true,
      bannerUrl: matched.bgImageUrl,
      logoUrl: matched.logoImageUrl,
      eventSchaleId: matched.schaleId,
      tag: "復刻",
    });
    eventPeriods.push({
      id: `event-${matched.schaleId}-rerun`,
      schaleId: matched.schaleId,
      startAt: openAt,
      endAt: closeAt,
    });
    console.log(
      `Supplemented live official rerun event: ${matched.name} (${parseDayStart(openAt)} ~ ${parseDayStart(closeAt)})`
    );
  }
  if (eventsCatalogDirty) {
    fs.writeFileSync(EVENTS_PATH, JSON.stringify(eventsCatalog), "utf8");
    console.log(`Updated ${EVENTS_PATH} with newly synced rerun dates.`);
  }

  for (const permItem of existingPermAdditionMap.values()) {
    items.push(permItem);
  }

  // 1c. Officially teased upcoming events (overview-only announcements prior to full patch notes)
  const UPCOMING_TEASER_EVENTS = [
    {
      id: "event-851-rerun-upcoming",
      title: "魔法少女ヘヴィキャリバー～エラの野望と正義の資格～（復刻）",
      subTitle: "復刻開催 / 配布: ラブ / 新規実装: シミコ（マジカル）",
      startIso: "2026-12-09T17:00:00+09:00",
      endIso: "2026-12-23T10:59:00+09:00",
      isRerun: true,
      eventSchaleId: 851,
      bannerUrl: "https://schaledb.com/images/stage/event_851.webp",
      logoUrl: "https://schaledb.com/images/eventlogo/851_Jp.webp",
      tag: "復刻",
      notes:
        "2026年12月9日(水) メンテナンス後 ～ 12月23日(水) 10:59 復刻開催（報酬交換は12月30日 10:59まで）。配布生徒: ラブ。新規★3生徒「シミコ（マジカル）」（CV：富田美憂）実装。",
    },
  ];
  for (const teaser of UPCOMING_TEASER_EVENTS) {
    const startAt = Math.floor(Date.parse(teaser.startIso) / 1000);
    const endAt = Math.floor(Date.parse(teaser.endIso) / 1000);
    const normTitle = normalizeTitleKey(teaser.title);
    const alreadyExists = items.some(
      (it) =>
        it.category === "event" &&
        !it.isPermanentAddition &&
        Math.abs(it.startAt - startAt) <= 3 * 86400 &&
        (normalizeTitleKey(it.title).includes(normTitle.slice(0, 8)) ||
          (teaser.eventSchaleId && it.eventSchaleId === teaser.eventSchaleId))
    );
    if (!alreadyExists && Number.isFinite(startAt) && Number.isFinite(endAt)) {
      items.push({
        id: teaser.id,
        category: "event",
        title: teaser.title,
        subTitle: teaser.subTitle,
        startAt,
        endAt,
        isRerun: Boolean(teaser.isRerun),
        bannerUrl: teaser.bannerUrl,
        ...(teaser.logoUrl ? { logoUrl: teaser.logoUrl } : {}),
        ...(teaser.eventSchaleId ? { eventSchaleId: teaser.eventSchaleId } : {}),
        tag: teaser.tag,
        notes: teaser.notes,
      });
      console.log(`Added officially teased upcoming event: ${teaser.title}`);
    }
  }

  // 2. JP Pickup Gacha Banners (2021..2027) from WikiTide Banner_List
  const unresolvedNames = new Set();
  const candidateBannerUrls = [];
  const gachaItems = [];

  for (const year of [2021, 2022, 2023, 2024, 2025, 2026, 2027]) {
    const api = await fetchJson(
      `https://bluearchive.wiki/w/api.php?action=query&titles=Banner_List/Banners_of_${year}&prop=revisions&rvprop=content&rvslots=main&format=json`
    );
    const page = Object.values(api.query.pages)[0];
    if (!page || page.missing || !page.revisions?.[0]?.slots?.main?.["*"]) {
      continue;
    }
    const text = page.revisions[0].slots.main["*"];
    const parts = text.split(/\{\{Banner\b(?!Table)/g).slice(1);
    for (const part of parts) {
      const endIdx = part.indexOf("}}");
      if (endIdx < 0) continue;
      const body = part.slice(0, endIdx);
      const fields = {};
      for (const line of body.split(/\r?\n/)) {
        const m = line.match(/^\s*\|\s*([^=\s]+)\s*=\s*(.*)$/);
        if (m) fields[m[1].trim()] = m[2].trim();
      }
      if (fields.Server !== "JP") continue;
      const startAt = parseIsoOrJstToUnix(fields.Start_date);
      const endAt = parseIsoOrJstToUnix(fields.End_date);
      if (!startAt || !endAt) continue;

      const rawStudents = (fields.Rateup_character || "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      const students = [];
      for (const rawName of rawStudents) {
        const id = enNameToId.get(rawName.toLowerCase());
        if (!id) {
          unresolvedNames.add(rawName);
          continue;
        }
        const jp = jpById.get(id);
        students.push({
          id,
          name: jp
            ? id === 10098
              ? "ホシノ（臨戦）"
              : jp.name
            : rawName,
        });
      }

      const isPermanentPool = endAt - startAt > 60 * 86400;
      const rawNameJp = (fields.NameJP || "").trim();
      const rawNameEn = (fields.NameEN || "").trim();

      // Strictly exclude leaked / unannounced future gacha banners (e.g. WikiTide datamined schedule ahead of official announcement)
      if (
        startAt > nowUnix &&
        !isOfficiallyAnnouncedFutureGacha(startAt, students, rawNameJp, rawNameEn)
      ) {
        console.log(
          `Skipped unannounced future gacha: ${parseDayStart(startAt)} ${rawNameJp || rawNameEn} [${students.map((s) => s.name).join(",")}]`
        );
        continue;
      }

      const gachaKind = mapGachaKind(fields.Type);
      const isRerun = fields.Rerun?.toLowerCase() === "yes";
      const rerunMatch = (fields.Code || "").match(/_rerun(\d+)/i);
      const rerunCount = rerunMatch ? Number(rerunMatch[1]) : isRerun ? 1 : 0;

      const bannerUrl = fields.Image ? wikiFileUrl(fields.Image) : undefined;
      if (bannerUrl) candidateBannerUrls.push(bannerUrl);

      const isCollab = /初音ミク|御坂|食蜂|佐天/.test(
        `${rawNameJp} ${students.map((s) => s.name).join(" ")}`
      );
      const kindLabel =
        isPermanentPool
          ? "常設・アーカイブ"
          : gachaKind === "fes"
            ? "周年フェス"
            : gachaKind === "select_fes"
              ? "フェス（セレクト）"
              : isCollab
                ? "コラボ限定"
                : gachaKind === "limited"
                  ? "期間限定"
                  : gachaKind === "select_limited"
                    ? "限定（セレクト）"
                    : gachaKind === "select_pickup"
                      ? "ピックアップ（セレクト）"
                      : "恒常PU";

      // Clean banner title (detect real kana/kanji so symbols like ★★★ don't bypass EN->JP headline fallback)
      const BANNER_TITLE_JP_FALLBACKS = {
        Manami_release: "猛き狩人の先導者",
        Urara_release: "夢幻の園の茨姫",
      };
      const hasJapaneseChars = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/.test(
        rawNameJp
      );
      const bannerTitle =
        rawNameJp && hasJapaneseChars
          ? rawNameJp
          : BANNER_TITLE_JP_FALLBACKS[fields.Code] ||
            (students.length > 0
              ? `${students.map((s) => s.name).join("・")}${isRerun ? "（復刻PU）" : " ピックアップ募集"}`
              : rawNameJp || rawNameEn || "ピックアップ募集");

      gachaItems.push({
        id: `gacha-${fields.Id || `${year}-${startAt}-${gachaItems.length}`}`,
        category: "gacha",
        title: bannerTitle,
        subTitle: students.length
          ? `${students.map((s) => s.name).join(" / ")}`
          : fields.Notes || undefined,
        startAt,
        endAt,
        isPermanentPool,
        isRerun,
        rerunCount,
        gachaKind,
        bannerUrl,
        students,
        notes: fields.Notes || undefined,
        tag: isRerun ? `${kindLabel}・復刻` : kindLabel,
      });
    }
  }

  // Verified event-to-pickup linking: filter out unrelated Week-2 rerun banners, Select Fes/Select PU, Fes reruns, and Lore Pt.2/Pt.3
  const NO_PU_EVENT_IDS = new Set([855, 858, 863]);
  const EXPLICIT_EVENT_PU_ALLOW = new Set([
    "812:10061", // サクラコ (どたばたシスター rerun)
    "822:10062", // トキ (アトラ・ハシース)
    "822:20024", // ナギサ (アトラ・ハシース)
    "823:10063", // コユキ (プレナパテス)
    "831:10079", // 御坂美琴 (とあるコラボ)
    "831:10080", // 食蜂操祈 (とあるコラボ)
  ]);
  const epCharsByEventId = new Map();
  const epIndexPath = path.join(ROOT, "public", "data", "eventsEpisodeIndex.json");
  if (fs.existsSync(epIndexPath)) {
    const epIdxRaw = JSON.parse(fs.readFileSync(epIndexPath, "utf8"));
    for (const [eidStr, eps] of Object.entries(epIdxRaw)) {
      const ids = new Set();
      const baseNames = new Set();
      for (const ep of eps || []) {
        for (const [sp, cid] of ep.c || []) {
          ids.add(cid);
          const jpSt = jpById.get(cid);
          if (jpSt?.baseName) baseNames.add(jpSt.baseName);
          if (sp) baseNames.add(sp);
        }
      }
      epCharsByEventId.set(Number(eidStr), { ids, baseNames });
    }
  }
  const debutBySid = new Map();
  for (const g of gachaItems) {
    if (g.isPermanentPool || String(g.gachaKind || "").startsWith("select")) continue;
    for (const st of g.students || []) {
      const prev = debutBySid.get(st.id);
      if (prev === undefined || g.startAt < prev) {
        debutBySid.set(st.id, g.startAt);
      }
    }
  }
  const timedEventPeriods = eventPeriods.filter(
    (ep) => ep?.id && !ep.id.endsWith("-perm") && ep.schaleId
  );
  const origByEid = new Map();
  const rerunByEid = new Map();
  for (const ep of timedEventPeriods) {
    if (ep.id.endsWith("-orig")) origByEid.set(ep.schaleId, ep);
    else if (ep.id.endsWith("-rerun")) rerunByEid.set(ep.schaleId, ep);
  }
  for (const g of gachaItems) {
    if (
      g.isPermanentPool ||
      String(g.gachaKind || "").startsWith("select") ||
      (g.gachaKind === "fes" && g.isRerun) ||
      !g.students?.length
    ) {
      continue;
    }
    let cands = timedEventPeriods.filter(
      (ep) => g.startAt >= ep.startAt - 2 * 86400 && g.endAt <= ep.endAt + 2 * 86400
    );
    if (cands.length === 0) {
      cands = timedEventPeriods.filter(
        (ep) => Math.abs(ep.startAt - g.startAt) <= 3 * 86400
      );
    }
    if (cands.length === 0) continue;
    cands.sort((a, b) => Math.abs(a.startAt - g.startAt) - Math.abs(b.startAt - g.startAt));
    const ep = cands[0];
    const eid = ep.schaleId;
    if (!eid || NO_PU_EVENT_IDS.has(eid)) continue;

    const epInfo = epCharsByEventId.get(eid);
    const hasEp = Boolean(epInfo && epInfo.baseNames.size > 0);
    const origP = origByEid.get(eid);
    const rerunP = rerunByEid.get(eid);
    const isEvRerun = ep.id.endsWith("-rerun");

    let linked = false;
    for (const st of g.students) {
      const jpSt = jpById.get(st.id);
      const baseName = jpSt?.baseName || st.name;
      const debutTs = debutBySid.get(st.id) ?? g.startAt;
      const isTrueDebut = !g.isRerun && Math.abs(g.startAt - debutTs) <= 2 * 86400;
      const inEp =
        !hasEp ||
        epInfo.ids.has(st.id) ||
        epInfo.baseNames.has(baseName) ||
        EXPLICIT_EVENT_PU_ALLOW.has(`${eid}:${st.id}`);

      if (isTrueDebut) {
        if (!isEvRerun) {
          if (inEp) {
            linked = true;
            break;
          }
        } else if (g.startAt <= ep.startAt + 3 * 86400 && inEp) {
          linked = true;
          break;
        }
      } else {
        const fromOrig =
          origP && debutTs >= origP.startAt - 2 * 86400 && debutTs <= origP.endAt + 2 * 86400;
        const fromRerun =
          rerunP && debutTs >= rerunP.startAt - 2 * 86400 && debutTs <= rerunP.startAt + 3 * 86400;
        if ((fromOrig || fromRerun) && inEp) {
          linked = true;
          break;
        }
      }
    }
    if (linked) {
      g.eventSchaleId = eid;
    }
  }

  const uniqueBannerCount = new Set(candidateBannerUrls).size;
  console.log("Checking banner image URLs:", uniqueBannerCount);
  const validBannerSet = await checkImageUrls(candidateBannerUrls, 20);
  const trustValidation =
    uniqueBannerCount === 0 || validBannerSet.size >= uniqueBannerCount * 0.3;
  if (!trustValidation) {
    console.warn(
      `WARNING: Image URL check only verified ${validBannerSet.size}/${uniqueBannerCount}; keeping candidate banner URLs`
    );
  }

  // Cache each student's verified earlier banner image so upcoming un-uploaded reruns fallback gracefully
  const studentFallbackBanner = new Map();
  for (const g of gachaItems) {
    if (
      g.bannerUrl &&
      (!trustValidation || validBannerSet.has(g.bannerUrl)) &&
      g.students?.length === 1
    ) {
      studentFallbackBanner.set(g.students[0].id, g.bannerUrl);
    }
  }

  let droppedBanners = 0;
  let reusedFallbackBanners = 0;
  for (const g of gachaItems) {
    if (g.bannerUrl && trustValidation && !validBannerSet.has(g.bannerUrl)) {
      const reused =
        g.students?.length === 1 ? studentFallbackBanner.get(g.students[0].id) : undefined;
      if (reused) {
        g.bannerUrl = reused;
        reusedFallbackBanners++;
      } else {
        droppedBanners++;
        delete g.bannerUrl;
      }
    }
    items.push(g);
  }
  console.log(
    `Gacha parsed: ${gachaItems.length}, valid images: ${validBannerSet.size}, reused fallback: ${reusedFallbackBanners}, omitted: ${droppedBanners}`
  );
  if (unresolvedNames.size > 0) {
    console.warn("WARNING unresolved banner students:", [...unresolvedNames]);
  }

  const UPCOMING_TEASER_GACHAS = [
    {
      id: "gacha-upcoming-shimiko-magical-202612",
      title: "「なぞった言葉が、私になった。」（シミコ（マジカル））",
      subTitle: "シミコ（マジカル） PU / 同時開催: レイサ(マジカル)・スズミ(マジカル)・ウイ・ツクヨ",
      startIso: "2026-12-09T17:00:00+09:00",
      endIso: "2026-12-23T10:59:00+09:00",
      isRerun: false,
      gachaKind: "pickup",
      eventSchaleId: 851,
      tag: "開催中",
      notes:
        "2026年12月9日(水) メンテナンス後 ～ 12月23日(水) 10:59 開催。新規★3「シミコ（マジカル）」、復刻限定★3「レイサ（マジカル）」「スズミ（マジカル）」、復刻★3「ウイ」「ツクヨ」ピックアップ募集。",
    },
  ];
  for (const tg of UPCOMING_TEASER_GACHAS) {
    const startAt = Math.floor(Date.parse(tg.startIso) / 1000);
    const endAt = Math.floor(Date.parse(tg.endIso) / 1000);
    if (!Number.isFinite(startAt) || !Number.isFinite(endAt)) continue;
    const alreadyExists = gachaItems.some(
      (g) =>
        Math.abs(g.startAt - startAt) <= 3 * 86400 &&
        (`${g.title} ${g.subTitle || ""} ${(g.students || []).map((s) => s.name).join(" ")}`.includes(
          "シミコ"
        ))
    );
    if (!alreadyExists) {
      items.push({
        id: tg.id,
        category: "gacha",
        title: tg.title,
        subTitle: tg.subTitle,
        startAt,
        endAt,
        isPermanentPool: false,
        isRerun: Boolean(tg.isRerun),
        rerunCount: 0,
        gachaKind: tg.gachaKind,
        students: [],
        ...(tg.eventSchaleId ? { eventSchaleId: tg.eventSchaleId } : {}),
        tag: tg.tag,
        notes: tg.notes,
      });
      console.log(`Added officially teased upcoming gacha: ${tg.title}`);
    }
  }

  // 3. Total Assault & Grand Assault from SchaleDB raids.min.json
  const raidsData = await fetchJsonWithFallback([
    "https://schaledb.com/data/jp/raids.min.json",
    "https://raw.githubusercontent.com/lonqie/SchaleDB/main/data/jp/raids.min.json",
  ]);
  const raidById = new Map(raidsData.Raid.map((r) => [r.Id, r]));
  const portraitCandidates = [];

  const getBossPortraitUrl = (devName) => {
    const clean = devName.replace(/^Raid/, "");
    const u = `https://schaledb.com/images/raid/Boss_Portrait_${clean}_Lobby.png`;
    portraitCandidates.push(u);
    return u;
  };

  const raidSeasonGroup = raidsData.RaidSeasons?.[0];
  const raidItems = [];
  if (raidSeasonGroup) {
    for (const s of raidSeasonGroup.Seasons || []) {
      const boss = raidById.get(s.RaidId);
      const terrain = TERRAIN_JA[s.Terrain] || s.Terrain;
      const armor = boss ? ARMOR_JA[boss.ArmorType] || boss.ArmorType : undefined;
      const attack = boss
        ? ATTACK_JA[boss.BulletTypeInsane || boss.BulletType] || boss.BulletType
        : undefined;
      raidItems.push({
        id: `ta-${s.SeasonId}`,
        category: "total_assault",
        title: `総力戦「${boss?.Name || `Raid#${s.RaidId}`}」`,
        subTitle: `第${s.SeasonDisplay}回 ・ ${terrain}${armor ? ` ・ ${armor}` : ""}`,
        startAt: s.Start,
        endAt: s.End,
        season: s.SeasonDisplay,
        terrain,
        bossName: boss?.Name,
        armorType: armor,
        attackType: attack,
        bannerUrl: boss ? getBossPortraitUrl(boss.DevName) : undefined,
        tag: `S${s.SeasonDisplay}・${terrain}`,
      });
    }

    for (const s of raidSeasonGroup.EliminateSeasons || []) {
      const boss = raidById.get(s.RaidId);
      const terrain = TERRAIN_JA[s.Terrain] || s.Terrain;
      const armors = Object.keys(s.OpenDifficulty || {})
        .map((k) => ARMOR_JA[k] || k)
        .join("/");
      const tormentArmors = Object.entries(s.OpenDifficulty || {})
        .filter(([, lv]) => Number(lv) >= 6)
        .map(([k]) => ARMOR_JA[k] || k)
        .join("/");
      const attack = boss
        ? ATTACK_JA[boss.BulletTypeInsane || boss.BulletType] || boss.BulletType
        : undefined;
      raidItems.push({
        id: `ga-${s.SeasonId}`,
        category: "grand_assault",
        title: `大決戦「${boss?.Name || `Raid#${s.RaidId}`}」`,
        subTitle: `第${s.SeasonDisplay}回 ・ ${terrain}${armors ? ` ・ ${armors}` : ""}${tormentArmors ? `（Torment: ${tormentArmors}）` : ""}`,
        startAt: s.Start,
        endAt: s.End,
        season: s.SeasonDisplay,
        terrain,
        bossName: boss?.Name,
        armorType: armors || undefined,
        attackType: attack,
        notes:
          tormentArmors && attack && armors
            ? `攻撃タイプ(Insane/Torment): ${attack} ／ 防御タイプ: ${armors.replace(/\//g, "・")} ／ Torment開放: ${tormentArmors.replace(/\//g, "・")}`
            : undefined,
        bannerUrl: boss ? getBossPortraitUrl(boss.DevName) : undefined,
        tag: `S${s.SeasonDisplay}・${terrain}`,
      });
    }
  }

  // 4. Limit Break Assault (制約解除決戦) from WikiTide + MultiFloorRaid boss map
  const mfrBossMap = new Map();
  for (const m of raidsData.MultiFloorRaid || []) {
    if (m.DevName === "EN0008") mfrBossMap.set("Set", m);
    if (m.DevName === "EN0009") mfrBossMap.set("Chokmah", m);
    if (m.DevName === "EN0011") mfrBossMap.set("Tiphareth", m);
  }
  const lbaApi = await fetchJson(
    "https://bluearchive.wiki/w/api.php?action=query&titles=Limit_Break_Assault&prop=revisions&rvprop=content&rvslots=main&format=json"
  );
  const lbaText = Object.values(lbaApi.query.pages)[0].revisions[0].slots.main["*"];
  const lbaBlocks = lbaText.match(/\{\{Raid[\s\S]*?\}\}/g) || [];
  for (const b of lbaBlocks) {
    if (!/Server\s*=\s*JP/i.test(b)) continue;
    const getF = (k) => {
      const m = b.match(new RegExp(`\\|${k}\\s*=\\s*([^|\\n}]*)`));
      return m ? m[1].trim() : "";
    };
    const startAt = parseIsoOrJstToUnix(getF("Start_date"));
    const endAt = parseIsoOrJstToUnix(getF("End_date"));
    if (!startAt || !endAt) continue;
    const rawName = getF("Name");
    let bossName = rawName;
    let devName = "";
    if (/Set/i.test(rawName)) {
      bossName = mfrBossMap.get("Set")?.Name || "セトの憤怒";
      devName = "EN0008";
    } else if (/Chokmah/i.test(rawName)) {
      bossName = mfrBossMap.get("Chokmah")?.Name || "コクマー";
      devName = "EN0009";
    } else if (/Tiphareth/i.test(rawName)) {
      bossName = mfrBossMap.get("Tiphareth")?.Name || "ティファレト";
      devName = "EN0011";
    }
    const season = Number(getF("Season")) || undefined;
    const terrain = TERRAIN_JA[getF("Environment")] || getF("Environment");
    const armor = ARMOR_JA[getF("Challenge")] || getF("Challenge");
    raidItems.push({
      id: `lba-${season || startAt}`,
      category: "limit_break",
      title: `制約解除決戦「${bossName}」`,
      subTitle: `${season ? `第${season}回 ・ ` : ""}${terrain}${armor ? ` ・ ${armor}` : ""}`,
      startAt,
      endAt,
      season,
      terrain,
      bossName,
      armorType: armor,
      bannerUrl: devName ? getBossPortraitUrl(devName) : undefined,
      tag: `${armor || "特殊"}・${terrain}`,
    });
  }

  // Supplement officially announced Total Assault / Limit Break Assault from maintenance notices if upstream feeds lag
  const OFFICIAL_RAID_SUPPLEMENTS = [
    {
      id: "lba-chokmah-20261126",
      category: "limit_break",
      title: "制約解除決戦「コクマー」",
      subTitle: "屋外戦 ・ 重装甲（75段階~: 神秘）",
      startIso: "2026-11-26T11:00:00+09:00",
      endIso: "2026-12-23T03:59:59+09:00",
      terrain: "屋外",
      bossName: "コクマー",
      armorType: "重装甲",
      attackType: "神秘",
      devName: "EN0009",
      tag: "重装甲・屋外",
    },
    {
      id: "ta-hod-20261202",
      category: "total_assault",
      title: "総力戦「ホド」",
      subTitle: "屋内 ・ 重装甲（Insane~: 神秘）",
      startIso: "2026-12-02T11:00:00+09:00",
      endIso: "2026-12-09T03:59:59+09:00",
      terrain: "屋内",
      bossName: "ホド",
      armorType: "重装甲",
      attackType: "神秘",
      devName: "Hod",
      tag: "屋内",
    },
    {
      id: "ga-kaiten-20261216",
      category: "grand_assault",
      title: "大決戦「KAITEN FX Mk.0」",
      subTitle: "第40回 ・ 市街地（特殊装甲 / 軽装備[Torment] / 弾力装甲[Torment]）",
      startIso: "2026-12-16T11:00:00+09:00",
      endIso: "2026-12-23T03:59:59+09:00",
      season: 40,
      terrain: "市街地",
      bossName: "KAITEN FX Mk.0",
      attackType: "貫通",
      devName: "KaitenFxMk0",
      tag: "S40・市街地",
      notes:
        "2026年12月16日(水) 11:00 ～ 12月23日(水) 3:59 開催（攻撃タイプ：貫通 / 防御タイプ：特殊装甲・軽装備・弾力装甲 / Torment開放：軽装備・弾力装甲）。",
    },
  ];
  for (const sup of OFFICIAL_RAID_SUPPLEMENTS) {
    const startAt = Math.floor(Date.parse(sup.startIso) / 1000);
    const endAt = Math.floor(Date.parse(sup.endIso) / 1000);
    if (!Number.isFinite(startAt) || !Number.isFinite(endAt)) continue;
    if (startAt > nowUnix + 14 * 86400) continue;
    const exists = raidItems.some(
      (r) => r.category === sup.category && Math.abs(r.startAt - startAt) <= 3 * 86400
    );
    if (!exists) {
      raidItems.push({
        id: sup.id,
        category: sup.category,
        title: sup.title,
        subTitle: sup.subTitle,
        startAt,
        endAt,
        ...(sup.season ? { season: sup.season } : {}),
        terrain: sup.terrain,
        bossName: sup.bossName,
        armorType: sup.armorType,
        attackType: sup.attackType,
        ...(sup.notes ? { notes: sup.notes } : {}),
        bannerUrl: getBossPortraitUrl(sup.devName),
        tag: sup.tag,
      });
    }
  }

  const validPortraitSet = await checkImageUrls(portraitCandidates, 12);

  // Fetch pages 2..7 of official bluearchive.jp news for official battle teaser banners
  let allOfficialNewsRows = [...officialNewsRows];
  try {
    const extraPages = await Promise.all(
      [2, 3, 4, 5, 6, 7].map((p) =>
        fetchJson(`https://api-web.bluearchive.jp/api/news/list?typeId=&pageNum=50&pageIndex=${p}`).catch(
          () => null
        )
      )
    );
    for (const pg of extraPages) {
      if (Array.isArray(pg?.data?.rows)) {
        allOfficialNewsRows.push(...pg.data.rows);
      }
    }
  } catch {
    // fallback to page 1 news + WikiTide promo banners
  }
  const officialBattleTeasers = extractOfficialBattleTeasers(allOfficialNewsRows);

  for (const r of raidItems) {
    const officialImg = findOfficialTeaserUrl(r, officialBattleTeasers);
    if (officialImg) {
      r.bannerUrl = officialImg;
    } else if (r.bannerUrl && !validPortraitSet.has(r.bannerUrl)) {
      delete r.bannerUrl;
    }
    items.push(r);
  }

  // 5. Joint Firing Drill (合同火力演習) JP table from WikiTide
  const jfdApi = await fetchJson(
    "https://bluearchive.wiki/w/api.php?action=parse&page=Joint_Firing_Drill&prop=text&format=json"
  );
  const jfdHtml = jfdApi.parse.text["*"];
  const tables = jfdHtml.match(/<table class="wikitable eventtable[\s\S]*?<\/table>/g) || [];
  if (tables[0]) {
    const trs = tables[0].match(/<tr[\s\S]*?<\/tr>/g) || [];
    let seasonNo = 0;
    for (const tr of trs) {
      const tds = [...tr.matchAll(/<td[\s\S]*?>([\s\S]*?)<\/td>/g)].map((m) =>
        m[1]
          .replace(/<style[\s\S]*?<\/style>/g, "")
          .replace(/<span[^>]*class="[^"]*relative[^"]*"[^>]*>[\s\S]*?<\/span>/g, "")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim()
      );
      if (tds.length < 3) continue;
      const startAt = parseIsoOrJstToUnix(tds[1]);
      const endAt = parseIsoOrJstToUnix(tds[2]);
      if (!startAt || !endAt) continue;
      seasonNo++;
      const enType = tds[0];
      const jaTitle = JFD_NAME_JA[enType] || `合同火力演習（${enType}）`;
      const jfdItem = {
        id: `jfd-${seasonNo}-${startAt}`,
        category: "jfd",
        title: jaTitle,
        subTitle: `第${seasonNo}回${tds[3] ? ` ・ ${tds[3]}` : ""}`,
        startAt,
        endAt,
        season: seasonNo,
        bannerUrl: JFD_BANNER_BY_TYPE[enType],
        tag: `#${seasonNo}`,
      };
      const officialJfdImg = findOfficialTeaserUrl(jfdItem, officialBattleTeasers);
      if (officialJfdImg) {
        jfdItem.bannerUrl = officialJfdImg;
      }
      items.push(jfdItem);
    }
  }

  // 5b. Reward / Drop / EXP Campaigns (ドロップ量2倍/3倍・経験値2倍キャンペーン) from WikiTide BlueBucket
  try {
    const campaignQuery =
      '{{#invoke:BlueBucket|get|events|select=NameEN,StartDate,EndDate|where=Server="JP" AND Category="Rewards"|order by=StartDate DESC|limit=1000|format=json|default=[]}}';
    const campaignApi = await fetchJson(
      `https://bluearchive.wiki/w/api.php?action=parse&text=${encodeURIComponent(
        campaignQuery
      )}&contentmodel=wikitext&prop=text&format=json`
    );
    const rawHtml = campaignApi?.parse?.text?.["*"] || "";
    const decodedJson = rawHtml
      .replace(/<[^>]+>/g, "")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&")
      .replace(/&#039;/g, "'")
      .trim();
    const rewardRows = decodedJson.startsWith("[") ? JSON.parse(decodedJson) : [];
    const seenCampaignKeys = new Set();
    for (const row of rewardRows) {
      const normalizedEn = String(row.NameEN || "")
        .replace(/\s+/g, " ")
        .trim();
      const mapped = CAMPAIGN_NAME_JA[normalizedEn];
      const startAt = parseIsoOrJstToUnix(row.StartDate);
      const endAt = parseIsoOrJstToUnix(row.EndDate);
      if (!startAt || !endAt) continue;
      if (startAt > nowUnix + 14 * 86400) continue;
      const title = mapped?.title || normalizedEn;
      if (!title) continue;
      const dedupKey = `${title}-${startAt}`;
      if (seenCampaignKeys.has(dedupKey)) continue;
      seenCampaignKeys.add(dedupKey);
      const slug =
        mapped?.slug ||
        normalizedEn
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "");
      items.push({
        id: `campaign-${startAt}-${slug}`,
        category: "campaign",
        title,
        subTitle: "ドロップ・経験値キャンペーン",
        startAt,
        endAt,
        tag: mapped?.tag || "CP",
      });
    }
  } catch (err) {
    console.warn("Failed to fetch JP campaign schedule from WikiTide:", err.message);
  }

  // 6. Verified Out-of-Game Events (JP Livestreams / FES / Official Collaborations)
  // Note: Strictly uses verified JP dates; toggleable in Calendar UI so it never clutters default view.
  const externalRaw = [
    ["ext-live-05", "ブルアカらいぶ！はーふあにばスペシャル！", "公式生放送（0.5周年）", "2021-07-24", "2021-07-24", "生放送"],
    ["ext-live-10", "ブルアカらいぶ！ふぁーすとあにばSP！", "公式生放送（1周年）", "2022-01-24", "2022-01-24", "生放送"],
    ["ext-live-15", "ブルアカらいぶ！わくわくが止まらない夏直前SP！", "公式生放送（1.5周年）", "2022-07-23", "2022-07-23", "生放送"],
    ["ext-fes-2023", "ブルアカふぇす！（2周年）＆生放送", "ベルサール秋葉原 / せかんどあにばSP", "2023-01-22", "2023-01-22", "リアルイベント"],
    ["ext-atre-2023", "アトレ秋葉原 コラボ（2023）", "2周年記念ポップアップショップ", "2023-02-01", "2023-02-14", "コラボ"],
    ["ext-live-25", "ブルアカらいぶ！あっちっちSP", "公式生放送（2.5周年）", "2023-07-22", "2023-07-22", "生放送"],
    ["ext-live-2023-10", "ブルアカらいぶ！学園都市へようこそ！SP", "公式生放送（秋季）", "2023-10-20", "2023-10-20", "生放送"],
    ["ext-live-2023-12", "ブルアカらいぶ！めりくり！", "公式生放送（クリスマス）", "2023-12-24", "2023-12-24", "生放送"],
    ["ext-fes-2024", "ブルアカふぇす！〜3きゅーべりーまっち、先生♪〜", "幕張メッセ / 3周年生放送", "2024-01-20", "2024-01-21", "リアルイベント"],
    ["ext-atre-2024", "アトレ秋葉原 コラボ（2024）", "3周年記念ポップアップショップ", "2024-02-01", "2024-02-15", "コラボ"],
    ["ext-jr-kyoto-2024", "JR東海 推し旅×ブルーアーカイブ 京都コラボ", "新幹線車内ボイス・スタンプラリー", "2024-04-16", "2024-05-12", "コラボ"],
    ["ext-majsoul-2024", "雀魂（じゃんたま）× ブルーアーカイブ コラボ", "シロコ・ホシノ・アル・ムツキ雀士実装", "2024-04-17", "2024-05-08", "ゲームコラボ"],
    ["ext-live-kyoto-2024", "ブルアカらいぶ！いとをかし☆春の京都旅行SP", "公開生放送（京都国際会館）", "2024-04-20", "2024-04-20", "生放送"],
    ["ext-live-2024-06", "ブルアカらいぶ！ざびぎにんぐおぶさまーSP！", "公式生放送", "2024-06-23", "2024-06-23", "生放送"],
    ["ext-live-35", "夏のブルアカらいぶ！はっぴ～さま～しょ～たいむ！SP", "公開生放送（3.5周年・日本橋）", "2024-07-21", "2024-07-21", "生放送"],
    ["ext-animax-2024", "Animax Cafe+（スイパラ系列）コラボカフェ", "期間限定コラボカフェ", "2024-09-13", "2024-10-14", "コラボ"],
    ["ext-live-2024-10", "ブルアカらいぶ！おーたむ！おーたむ！SP", "公式生放送（秋季）", "2024-10-20", "2024-10-20", "生放送"],
    ["ext-live-2024-12", "ブルアカらいぶ！クリスマス直前！SP！", "公式生放送", "2024-12-22", "2024-12-22", "生放送"],
    ["ext-fes-2025", "ブルアカふぇす！〜4えばーちゃれんじ♪〜", "幕張メッセ 初の3DAYS / 4周年", "2025-01-17", "2025-01-19", "リアルイベント"],
    ["ext-famima-2025", "ファミリーマート × ブルーアーカイブ キャンペーン", "4周年記念キャンペーン", "2025-01-21", "2025-02-03", "コラボ"],
    ["ext-atre-2025", "アトレ秋葉原 コラボ（2025）", "4周年記念ポップアップショップ", "2025-02-01", "2025-02-14", "コラボ"],
    ["ext-live-2025-04", "ブルアカらいぶ！すぷりんぐはずかむ！SP", "公式生放送", "2025-04-20", "2025-04-20", "生放送"],
    ["ext-live-2025-05", "ブルアカらいぶ！みに♪", "ミニ生放送", "2025-05-18", "2025-05-18", "生放送"],
    ["ext-live-2025-06", "ブルアカらいぶ！はろーさまー！SP", "公式生放送", "2025-06-21", "2025-06-21", "生放送"],
    ["ext-live-45", "夏のブルアカらいぶ！さんしゃいんさまーぱーてぃー！SP", "公式生放送（4.5周年）", "2025-07-19", "2025-07-19", "生放送"],
    ["ext-live-2025-08", "ブルアカらいぶ！みに♪ 〜りとらい〜", "ミニ生放送", "2025-08-17", "2025-08-17", "生放送"],
    ["ext-jr-nagoya-2025", "JR東海 推し旅×ブルーアーカイブ（名古屋等）", "新幹線推し旅コラボ企画", "2025-11-20", "2025-12-21", "コラボ"],
    ["ext-fes-2026", "ブルアカふぇす！〜ごー！ごー！！先生♪〜", "幕張メッセ2DAYS / 5周年・ふぃふすあにばSP", "2026-01-17", "2026-01-18", "リアルイベント"],
    ["ext-atre-2026", "アトレ秋葉原 コラボ（2026）", "5周年記念ポップアップショップ", "2026-02-01", "2026-02-14", "コラボ"],
    ["ext-3dlive-2026", "ブルアカみゅーじっく♪ 3D LIVE", "東京ガーデンシアター", "2026-05-23", "2026-05-23", "ライブ"],
    ["ext-jr-nagoya-2026", "JR東海 推し旅×ブルーアーカイブ 名古屋コラボ", "新幹線推し旅キャンペーン", "2026-05-22", "2026-06-21", "コラボ"],
    ["ext-live-55", "ブルーアーカイブ 5.5周年生放送 〜これが本当のごー!ごー!!です♪〜", "公式生放送（5.5周年）", "2026-07-26", "2026-07-26", "生放送"],
    ["ext-lawson-2026", "ローソン × ブルーアーカイブ キャンペーン", "全国ローソンタイアップ", "2026-08-04", "2026-08-17", "コラボ"],
    ["ext-live-2026-10", "ブルアカらいぶ！秋の夜長、いかがおすごしですか？SP", "公式生放送（秋季）", "2026-10-25", "2026-10-25", "生放送"],
    ["ext-fes-2027", "ブルアカふぇす！〜ろっく・うぃず・みー♪〜", "幕張メッセ（6周年開催決定予告）", "2027-01-23", "2027-01-24", "リアルイベント"],
  ];

  for (const [id, title, subTitle, sDate, eDate, tag] of externalRaw) {
    const [startAt, endAt] = jstRange(sDate, eDate);
    items.push({
      id,
      category: "external",
      title,
      subTitle,
      startAt,
      endAt,
      tag,
    });
  }

  // Merge all-category external teasers from public/data/upcomingTeasers.json
  const externalTeasersPath = path.join(ROOT, "public", "data", "upcomingTeasers.json");
  if (fs.existsSync(externalTeasersPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(externalTeasersPath, "utf8"));
      const extList = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.items)
          ? parsed.items
          : Array.isArray(parsed?.events)
            ? parsed.events
            : [];
      for (const teaser of extList) {
        if (!teaser || !teaser.id || !teaser.title || !teaser.startIso || !teaser.endIso) {
          continue;
        }
        const category = teaser.category || "event";
        const startAt = Math.floor(Date.parse(teaser.startIso) / 1000);
        const endAt = Math.floor(Date.parse(teaser.endIso) / 1000);
        if (!Number.isFinite(startAt) || !Number.isFinite(endAt)) continue;

        const normPrefix = normalizeTitleKey(teaser.title).slice(0, 8);
        const alreadyExists = items.some(
          (it) =>
            it.id === teaser.id ||
            (it.category === category &&
              !it.isPermanentAddition &&
              Math.abs(it.startAt - startAt) <= 3 * 86400 &&
              ((normPrefix.length > 0 && normalizeTitleKey(it.title).includes(normPrefix)) ||
                (teaser.eventSchaleId && it.eventSchaleId === teaser.eventSchaleId) ||
                (teaser.bossName && it.bossName === teaser.bossName)))
        );
        if (alreadyExists) continue;

        items.push({
          id: teaser.id,
          category,
          title: teaser.title,
          ...(teaser.subTitle ? { subTitle: teaser.subTitle } : {}),
          startAt,
          endAt,
          ...(teaser.isRerun !== undefined ? { isRerun: Boolean(teaser.isRerun) } : {}),
          ...(teaser.gachaKind ? { gachaKind: teaser.gachaKind } : {}),
          ...(teaser.bannerUrl ? { bannerUrl: teaser.bannerUrl } : {}),
          ...(teaser.logoUrl ? { logoUrl: teaser.logoUrl } : {}),
          ...(Array.isArray(teaser.students) && teaser.students.length > 0
            ? { students: teaser.students }
            : {}),
          ...(teaser.eventSchaleId ? { eventSchaleId: teaser.eventSchaleId } : {}),
          ...(teaser.terrain ? { terrain: teaser.terrain } : {}),
          ...(teaser.bossName ? { bossName: teaser.bossName } : {}),
          ...(teaser.attackType ? { attackType: teaser.attackType } : {}),
          ...(teaser.armorType ? { armorType: teaser.armorType } : {}),
          ...(teaser.tag ? { tag: teaser.tag } : {}),
          ...(teaser.notes ? { notes: teaser.notes } : {}),
          ...(teaser.linkUrl ? { linkUrl: teaser.linkUrl } : {}),
          ...(teaser.important ? { important: true } : {}),
        });
        console.log(`Merged external upcoming teaser [${category}]: ${teaser.title}`);
      }
    } catch (err) {
      console.warn("Could not parse public/data/upcomingTeasers.json:", err.message);
    }
  }

  // Sort chronologically (newest start first for history convenience, tie-break by id)
  items.sort((a, b) => b.startAt - a.startAt || a.id.localeCompare(b.id));

  const counts = {
    event: 0,
    gacha: 0,
    total_assault: 0,
    grand_assault: 0,
    limit_break: 0,
    jfd: 0,
    campaign: 0,
    external: 0,
    custom: 0,
  };
  for (const item of items) {
    counts[item.category] = (counts[item.category] || 0) + 1;
  }

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  if (fs.existsSync(OUT_PATH)) {
    try {
      const prev = JSON.parse(fs.readFileSync(OUT_PATH, "utf8"));
      if (
        JSON.stringify({ counts: prev.counts, items: prev.items }) ===
        JSON.stringify({ counts, items })
      ) {
        console.log("No schedule content changes detected; keeping existing scheduleCatalog.json.");
        return;
      }
    } catch {
      // Proceed to overwrite malformed previous file
    }
  }
  const payload = {
    generatedAt: new Date().toISOString(),
    counts,
    items,
  };
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload), "utf8");
  const kb = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
  console.log(`Wrote ${OUT_PATH} (${kb} KB)`);
  console.log("Category counts:", counts);
  console.log("Latest 3 gachas:", items.filter((i) => i.category === "gacha").slice(0, 3).map((g) => `${parseDayStart(g.startAt)} ${g.title} [${g.students?.map(s=>s.name).join(",")}]`));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

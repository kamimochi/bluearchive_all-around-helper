import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import {
  convertScenarioRowsToBlocks,
  buildMomoTalkBlocksForSchedule,
  buildCharacterNameLookup,
  buildEventStoryEpisodesForDef,
} from "@/lib/officialImporter";
import {
  MAIN_STORY_HIERARCHY,
  GROUP_STORY_NAMES,
  MINI_STORY_NAMES,
  EVENT_STORY_CATALOG,
} from "@/lib/storyCatalog";
import {
  isCloudAutoSaveEnabled,
  isCloudConfigured,
  uploadDbToCloud,
  verifyRequestPasscode,
} from "@/lib/cloudStore";
import {
  checkAuthBlock,
  clearAuthFailures,
  createAuthRateLimitResponse,
  getClientIp,
  recordAuthFailure,
} from "@/lib/authRateLimit";
import { toR2AssetUrl } from "@/lib/r2Assets";

export const runtime = "nodejs";
export const maxDuration = 60;

const dec = (b64: string) => Buffer.from(b64, "base64").toString("utf8");
const TABLES_DIR = path.join(
  process.cwd(),
  dec("dG9vbHNfd29yaw=="),
  dec("anBfdGFibGVz")
);
const STORIES_JSON_PATH = path.join(process.cwd(), "data", "stories.json");
const STUDENTS_CSV_PATH = path.join(process.cwd(), "data", "students.csv");

interface CsvStudent {
  charId: number;
  name: string;
  affiliation: string;
  bondCount: number;
}

let cachedTables: {
  charNameMap: ReturnType<typeof buildCharacterNameLookup>;
  bgmMap: Map<number, { id: number; path?: string[] }>;
  bgNameMap: Map<number, unknown>;
  localizeMap: Map<number, string>;
  favorSchedules: Array<{
    id: number;
    character_id: number;
    order_in_group: number;
    favor_rank: number;
    localize_scenario_id: number;
    scenario_sript_group_id: number;
  }>;
  momoRows: Array<{
    message_group_id: number;
    id: number;
    character_id: number;
    message_condition: number;
    condition_value: number;
    pre_condition_group_id: number;
    pre_condition_favor_schedule_id: number;
    favor_schedule_id: number;
    next_group_id: number;
    message_kr: string;
    message_jp: string;
  }>;
  modes: Array<{
    mode_id: number;
    mode_type: number;
    sub_type: number;
    volume_id: number;
    chapter_id: number;
    episode_id: number;
    front_scenario_group_id: number[];
    back_scenario_group_id: number[];
  }>;
  studentsList: CsvStudent[];
  scriptRowsByGroup: Map<number, unknown[]>;
} | null = null;

function parseStudentsCsv(favorCountByChar: Map<number, number>): CsvStudent[] {
  if (!fs.existsSync(STUDENTS_CSV_PATH)) return [];
  const raw = fs.readFileSync(STUDENTS_CSV_PATH, "utf8");
  const lines = raw.split(/\r?\n/).slice(1).filter((l) => l.trim().length > 0);
  const list: CsvStudent[] = [];
  for (const line of lines) {
    const parts = line.split(",");
    const name = (parts[0] || "").trim();
    const charId = Number((parts[1] || "").trim());
    const affiliation = (parts[2] || "").trim();
    if (!name || Number.isNaN(charId)) continue;
    list.push({
      charId,
      name,
      affiliation,
      bondCount: favorCountByChar.get(charId) || 0,
    });
  }
  list.sort((a, b) => a.name.localeCompare(b.name, "ja"));
  return list;
}

function getTables() {
  if (cachedTables) return cachedTables;

  const charNamesList = JSON.parse(
    fs.readFileSync(
      path.join(TABLES_DIR, dec("U2NlbmFyaW9DaGFyYWN0ZXJOYW1lRXhjZWwuanNvbg==")),
      "utf8"
    )
  ).data_list;

  const charNameMap = buildCharacterNameLookup(charNamesList);

  const bgmList = JSON.parse(
    fs.readFileSync(path.join(TABLES_DIR, dec("QkdNRXhjZWwuanNvbg==")), "utf8")
  ).data_list;
  const bgmMap = new Map<number, { id: number; path?: string[] }>(
    bgmList.map((b: { id: number; path?: string[] }) => [b.id, b])
  );

  const bgNameList = JSON.parse(
    fs.readFileSync(
      path.join(TABLES_DIR, dec("U2NlbmFyaW9CR05hbWVFeGNlbC5qc29u")),
      "utf8"
    )
  ).data_list;
  const bgNameMap = new Map<number, unknown>(
    bgNameList.map((b: { name: number }) => [b.name, b])
  );

  const localizeList = JSON.parse(
    fs.readFileSync(path.join(TABLES_DIR, dec("TG9jYWxpemVFeGNlbC5qc29u")), "utf8")
  ).data_list;
  const localizeMap = new Map<number, string>(
    localizeList.map((l: { key: number; jp?: string; kr?: string }) => [
      l.key,
      l.jp || l.kr || "",
    ])
  );

  const favorSchedules = JSON.parse(
    fs.readFileSync(
      path.join(TABLES_DIR, dec("QWNhZGVteUZhdm9yU2NoZWR1bGVFeGNlbC5qc29u")),
      "utf8"
    )
  ).data_list;

  const momoRows = JSON.parse(
    fs.readFileSync(
      path.join(TABLES_DIR, dec("QWNhZGVteU1lc3NhbmdlckV4Y2VsLmpzb24=")),
      "utf8"
    )
  ).data_list;

  const modes = JSON.parse(
    fs.readFileSync(
      path.join(TABLES_DIR, dec("U2NlbmFyaW9Nb2RlRXhjZWwuanNvbg==")),
      "utf8"
    )
  ).data_list;

  const favorCountByChar = new Map<number, number>();
  for (const f of favorSchedules) {
    favorCountByChar.set(f.character_id, (favorCountByChar.get(f.character_id) || 0) + 1);
  }

  const studentsList = parseStudentsCsv(favorCountByChar);

  const scriptRowsByGroup = new Map<number, unknown[]>();
  const scriptPrefix = dec("U2NlbmFyaW9TY3JpcHRFeGNlbF8=");
  for (const idx of [0, 1, 2]) {
    const file = path.join(TABLES_DIR, `${scriptPrefix}${idx}.json`);
    if (!fs.existsSync(file)) continue;
    const list = JSON.parse(fs.readFileSync(file, "utf8")).data_list;
    for (const row of list) {
      if (!scriptRowsByGroup.has(row.group_id)) {
        scriptRowsByGroup.set(row.group_id, []);
      }
      scriptRowsByGroup.get(row.group_id)!.push(row);
    }
  }

  cachedTables = {
    charNameMap,
    bgmMap,
    bgNameMap,
    localizeMap,
    favorSchedules,
    momoRows,
    modes,
    studentsList,
    scriptRowsByGroup,
  };
  return cachedTables;
}

export async function GET() {
  try {
    if (!fs.existsSync(path.join(TABLES_DIR, "ScenarioModeExcel.json"))) {
      return NextResponse.json(
        { available: false, message: "tools_work/jp_tables が見つかりません。" },
        { status: 200 }
      );
    }

    const t = getTables();

    // メインストーリー全章カタログ（階層定義から構築）
    const mainChapters: Array<{
      partTitle: string;
      volumeTitle: string;
      chapterTitle: string;
      modeType: number;
      subType: number;
      volumeId: number;
      chapterId: number;
      episodeCount: number;
    }> = [];

    for (const part of MAIN_STORY_HIERARCHY) {
      for (const vol of part.volumes) {
        for (const ch of vol.chapters) {
          const matchingModes = t.modes.filter(
            (m) =>
              m.mode_type === ch.modeType &&
              m.sub_type === ch.subType &&
              m.volume_id === ch.volumeId &&
              m.chapter_id === ch.chapterId &&
              m.front_scenario_group_id?.length > 0
          );
          mainChapters.push({
            partTitle: part.partTitle,
            volumeTitle: vol.volumeTitle,
            chapterTitle: ch.chapterTitle,
            modeType: ch.modeType,
            subType: ch.subType,
            volumeId: ch.volumeId,
            chapterId: ch.chapterId,
            episodeCount: matchingModes.length,
          });
        }
      }
    }

    // ミニストーリー一覧
    const miniVolumes = Object.entries(MINI_STORY_NAMES).map(([volIdStr, title]) => {
      const volId = Number(volIdStr);
      const count = t.modes.filter(
        (m) => m.mode_type === 4 && m.sub_type === 1 && m.volume_id === volId
      ).length;
      return { volumeId: volId, title, episodeCount: count };
    });

    // グループストーリー一覧
    const groupVolumes = Object.entries(GROUP_STORY_NAMES).map(([volIdStr, title]) => {
      const volId = Number(volIdStr);
      const count = t.modes.filter(
        (m) => m.mode_type === 2 && m.sub_type === 1 && m.volume_id === volId
      ).length;
      return { volumeId: volId, title, episodeCount: count };
    });

    // イベントストーリー一覧（古い順）
    const eventVolumes = EVENT_STORY_CATALOG.map((ev) => {
      const prefixSet = new Set([...(ev.prefixes || []), ...(ev.extraMinigamePrefixes || [])]);
      let count = 0;
      for (const [gid, rows] of t.scriptRowsByGroup.entries()) {
        if (String(gid).length !== 8) continue;
        if (!prefixSet.has(Math.floor(gid / 1000))) continue;
        if (ev.includeGroupIds && !ev.includeGroupIds.includes(gid)) continue;
        if (ev.excludeGroupIds && ev.excludeGroupIds.includes(gid)) continue;
        if (
          (rows as Array<{ script_kr?: string }>).some((r) =>
            String(r.script_kr || "").startsWith("#title;")
          )
        ) {
          count++;
        }
      }
      return { eventId: ev.eventId, title: ev.title, episodeCount: count };
    });

    return NextResponse.json({
      available: true,
      students: t.studentsList,
      mainChapters,
      miniVolumes,
      groupVolumes,
      eventVolumes,
    });
  } catch (err) {
    console.error("Official import GET error:", err);
    return NextResponse.json(
      { available: false, error: "テーブル情報の取得に失敗しました。" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const authBlock = checkAuthBlock(clientIp);
    if (authBlock.blocked) {
      return createAuthRateLimitResponse(authBlock.retryAfterSec);
    }
    if (!(await verifyRequestPasscode(req))) {
      const failResult = recordAuthFailure(clientIp);
      if (failResult.blocked) {
        return createAuthRateLimitResponse(failResult.retryAfterSec);
      }
      return NextResponse.json(
        { error: "パスコードが正しくありません。" },
        { status: 401 }
      );
    }
    clearAuthFailures(clientIp);
    const body = await req.json();
    const t = getTables();
    const currentDb = JSON.parse(fs.readFileSync(STORIES_JSON_PATH, "utf8"));

    const newEpisodes = [...currentDb.episodes];
    const newCharacters = [...currentDb.characters];
    let addedCount = 0;
    let firstAddedEpId = "";

    if (body.kind === "student" && body.charId) {
      const charId = Number(body.charId);
      const stMeta = t.studentsList.find((s) => s.charId === charId);
      const stName = stMeta?.name || `生徒 #${charId}`;
      const stAff = stMeta?.affiliation || "";

      const existingPreset = newCharacters.find(
        (c) => c.charId === charId || (c.speaker === stName && c.affiliation === stAff)
      );
      const avatarUrl = toR2AssetUrl(
        existingPreset?.avatarUrl ||
          `https://schaledb.com/images/student/icon/${charId}.webp`
      );

      if (!existingPreset) {
        newCharacters.push({
          id: `c-${charId}`,
          charId,
          speaker: stName,
          affiliation: stAff,
          avatarUrl,
          statusMessage: "",
        });
      }

      const stFavorList = t.favorSchedules
        .filter((f) => f.character_id === charId)
        .sort((a, b) => a.order_in_group - b.order_in_group);
      const stMomoRows = t.momoRows.filter((m) => m.character_id === charId);

      for (let idx = 0; idx < stFavorList.length; idx++) {
        const fav = stFavorList[idx];
        const epId = `bond-${charId}-ep${idx + 1}`;
        if (!firstAddedEpId) firstAddedEpId = epId;
        const prevFav = idx > 0 ? stFavorList[idx - 1] : null;
        const epNumStr = `第${idx + 1}話 (絆ランク${fav.favor_rank})`;
        const locTitle =
          t.localizeMap.get(fav.localize_scenario_id) || `絆エピソード ${idx + 1}`;

        const { preMomoBlock, postMomoBlock } = buildMomoTalkBlocksForSchedule(
          stName,
          avatarUrl,
          fav.id,
          prevFav?.id || 0,
          stMomoRows,
          locTitle,
          charId
        );

        const scriptRows = t.scriptRowsByGroup.get(fav.scenario_sript_group_id) || [];
        const converted = convertScenarioRowsToBlocks(
          scriptRows,
          t.charNameMap,
          t.bgmMap,
          t.bgNameMap,
          epId
        );

        const blocks = [];
        if (preMomoBlock) blocks.push(preMomoBlock);
        if (converted.blocks.length > 0) {
          blocks.push({
            id: `div-bond-${fav.id}`,
            type: "divider",
            label: `💖 絆ストーリー本編：${converted.episodeTitle || locTitle}`,
          });
          blocks.push(...converted.blocks);
        }
        if (postMomoBlock) {
          blocks.push({
            id: `div-postmomo-${fav.id}`,
            type: "divider",
            label: `🍑 第${idx + 1}話 後日談 MomoTalk`,
          });
          blocks.push(postMomoBlock);
        }

        const epObj = {
          id: epId,
          category: "bond",
          charId,
          volume: stName,
          chapter: stAff ? `絆ストーリー（${stAff}）` : "絆ストーリー",
          episodeNumber: epNumStr,
          title: converted.episodeTitle || locTitle,
          summary: `${stName}のMomoTalkと絆ストーリー第${idx + 1}話`,
          updatedAt: new Date().toISOString(),
          blocks,
        };

        const existIdx = newEpisodes.findIndex((e) => e.id === epId);
        if (existIdx !== -1) {
          newEpisodes[existIdx] = epObj;
        } else {
          newEpisodes.push(epObj);
        }
        addedCount++;
      }
    } else if (body.kind === "main") {
      const modeType = Number(body.modeType || 1);
      const subType = Number(body.subType || 2);
      const volId = Number(body.volumeId);
      const chId = Number(body.chapterId);

      // 階層定義から正式名称を特定
      let partTitle = body.partTitle || "第1部";
      let volName = body.volumeTitle || `Vol.${volId}`;
      let chName = body.chapterTitle || `${chId}章`;

      for (const p of MAIN_STORY_HIERARCHY) {
        for (const v of p.volumes) {
          for (const c of v.chapters) {
            if (
              c.modeType === modeType &&
              c.subType === subType &&
              c.volumeId === volId &&
              c.chapterId === chId
            ) {
              partTitle = p.partTitle;
              volName = v.volumeTitle;
              chName = c.chapterTitle;
            }
          }
        }
      }

      const chapterModes = t.modes
        .filter(
          (m) =>
            m.mode_type === modeType &&
            m.sub_type === subType &&
            m.volume_id === volId &&
            m.chapter_id === chId &&
            m.front_scenario_group_id?.length > 0
        )
        .sort((a, b) => a.episode_id - b.episode_id);

      for (const m of chapterModes) {
        const epId = `main-m${modeType}-s${subType}-v${volId}-c${chId}-e${m.episode_id}`;
        if (!firstAddedEpId) firstAddedEpId = epId;

        const frontRows: unknown[] = [];
        for (const gid of m.front_scenario_group_id || []) {
          const r = t.scriptRowsByGroup.get(gid) || [];
          frontRows.push(...r);
        }
        if (frontRows.length === 0) continue;

        const frontConverted = convertScenarioRowsToBlocks(
          frontRows,
          t.charNameMap,
          t.bgmMap,
          t.bgNameMap,
          `${epId}-f`
        );

        const blocks = [...frontConverted.blocks];

        // 戦闘後シナリオ（back_scenario_group_id）がある場合は繋げる
        if (m.back_scenario_group_id && m.back_scenario_group_id.length > 0) {
          const backRows: unknown[] = [];
          for (const gid of m.back_scenario_group_id) {
            const r = t.scriptRowsByGroup.get(gid) || [];
            backRows.push(...r);
          }
          if (backRows.length > 0) {
            const backConverted = convertScenarioRowsToBlocks(
              backRows,
              t.charNameMap,
              t.bgmMap,
              t.bgNameMap,
              `${epId}-b`
            );
            if (backConverted.blocks.length > 0) {
              blocks.push({
                id: `${epId}-battle-div`,
                type: "divider",
                label: "⚔️ 戦闘パート終了後",
              });
              blocks.push(...backConverted.blocks);
            }
          }
        }

        const isPrologue = modeType === 6;
        const epNum =
          frontConverted.episodeNumber ||
          (isPrologue ? `プロローグ (${m.episode_id})` : `第${m.episode_id}話`);
        const epTitle =
          frontConverted.episodeTitle ||
          (isPrologue
            ? m.episode_id === 1
              ? "プロローグ（１）"
              : `プロローグ（${m.episode_id}）`
            : `エピソード ${m.episode_id}`);

        const epObj = {
          id: epId,
          category: "main",
          part: partTitle,
          volume: volName,
          chapter: chName,
          episodeNumber: epNum,
          title: epTitle,
          summary: `${partTitle} / ${volName} / ${chName}`,
          updatedAt: new Date().toISOString(),
          blocks,
        };

        const existIdx = newEpisodes.findIndex((e) => e.id === epId);
        if (existIdx !== -1) {
          newEpisodes[existIdx] = epObj;
        } else {
          newEpisodes.push(epObj);
        }
        addedCount++;
      }
    } else if (body.kind === "mini" && body.volumeId) {
      const volId = Number(body.volumeId);
      const volTitle = MINI_STORY_NAMES[volId] || `ミニストーリー Vol.${volId}`;
      const miniModes = t.modes
        .filter(
          (m) =>
            m.mode_type === 4 &&
            m.sub_type === 1 &&
            m.volume_id === volId &&
            m.front_scenario_group_id?.length > 0
        )
        .sort((a, b) => a.episode_id - b.episode_id);

      for (const m of miniModes) {
        const epId = `mini-v${volId}-e${m.episode_id}`;
        if (!firstAddedEpId) firstAddedEpId = epId;
        const rows: unknown[] = [];
        for (const gid of m.front_scenario_group_id) {
          rows.push(...(t.scriptRowsByGroup.get(gid) || []));
        }
        if (rows.length === 0) continue;
        const converted = convertScenarioRowsToBlocks(
          rows,
          t.charNameMap,
          t.bgmMap,
          t.bgNameMap,
          epId
        );
        const epObj = {
          id: epId,
          category: "mini",
          volume: volTitle,
          chapter: "ミニストーリー",
          episodeNumber: converted.episodeNumber || `第${m.episode_id}話`,
          title: converted.episodeTitle || `${volTitle} (${m.episode_id})`,
          summary: `ミニストーリー：${volTitle}`,
          updatedAt: new Date().toISOString(),
          blocks: converted.blocks,
        };
        const existIdx = newEpisodes.findIndex((e) => e.id === epId);
        if (existIdx !== -1) newEpisodes[existIdx] = epObj;
        else newEpisodes.push(epObj);
        addedCount++;
      }
    } else if (body.kind === "group" && body.volumeId) {
      const volId = Number(body.volumeId);
      const clubTitle = GROUP_STORY_NAMES[volId] || `グループストーリー Vol.${volId}`;
      const groupModes = t.modes
        .filter(
          (m) =>
            m.mode_type === 2 &&
            m.sub_type === 1 &&
            m.volume_id === volId &&
            m.front_scenario_group_id?.length > 0
        )
        .sort((a, b) => a.episode_id - b.episode_id);

      for (const m of groupModes) {
        const epId = `group-v${volId}-e${m.episode_id}`;
        if (!firstAddedEpId) firstAddedEpId = epId;
        const rows: unknown[] = [];
        for (const gid of m.front_scenario_group_id) {
          rows.push(...(t.scriptRowsByGroup.get(gid) || []));
        }
        if (rows.length === 0) continue;
        const converted = convertScenarioRowsToBlocks(
          rows,
          t.charNameMap,
          t.bgmMap,
          t.bgNameMap,
          epId
        );
        const epObj = {
          id: epId,
          category: "group",
          volume: clubTitle,
          chapter: "グループストーリー",
          episodeNumber: converted.episodeNumber || `第${m.episode_id}話`,
          title: converted.episodeTitle || `${clubTitle} (${m.episode_id})`,
          summary: `グループストーリー：${clubTitle}`,
          updatedAt: new Date().toISOString(),
          blocks: converted.blocks,
        };
        const existIdx = newEpisodes.findIndex((e) => e.id === epId);
        if (existIdx !== -1) newEpisodes[existIdx] = epObj;
        else newEpisodes.push(epObj);
        addedCount++;
      }
    } else if (body.kind === "event" && body.eventId) {
      const eventId = Number(body.eventId);
      const evDef = EVENT_STORY_CATALOG.find((e) => e.eventId === eventId);
      if (evDef) {
        const evEpisodes = buildEventStoryEpisodesForDef(
          evDef,
          t.scriptRowsByGroup,
          t.charNameMap,
          t.bgmMap,
          t.bgNameMap
        );
        for (const ep of evEpisodes) {
          const epObj = { ...ep, updatedAt: new Date().toISOString() };
          if (!firstAddedEpId) firstAddedEpId = epObj.id;
          const existIdx = newEpisodes.findIndex((e) => e.id === epObj.id);
          if (existIdx !== -1) newEpisodes[existIdx] = epObj;
          else newEpisodes.push(epObj);
          addedCount++;
        }
      }
    }

    const updatedDb = {
      ...currentDb,
      characters: newCharacters,
      episodes: newEpisodes,
    };

    let localError: string | undefined;
    try {
      fs.writeFileSync(STORIES_JSON_PATH, JSON.stringify(updatedDb), "utf8");
    } catch (error) {
      localError = error instanceof Error ? error.message : String(error);
      if (!isCloudConfigured()) throw error;
      console.warn("Local save failed, falling back to cloud:", localError);
    }

    let cloudSynced = false;
    if (isCloudAutoSaveEnabled()) {
      const cloud = await uploadDbToCloud(updatedDb);
      cloudSynced = cloud.ok;
      if (!cloud.ok && localError) {
        throw new Error(cloud.error || localError);
      }
    } else if (localError) {
      throw new Error(localError);
    }

    return NextResponse.json({
      ok: true,
      addedCount,
      firstAddedEpId,
      db: updatedDb,
      cloudSynced,
    });
  } catch (err) {
    console.error("Official import POST error:", err);
    return NextResponse.json(
      { error: "公式データのインポート中にエラーが発生しました。" },
      { status: 500 }
    );
  }
}

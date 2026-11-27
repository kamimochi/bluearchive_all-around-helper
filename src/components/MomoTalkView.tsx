"use client";

import React, { useState } from "react";
import {
  MomoTalkBlock,
  MomoTalkStudentMessage,
  MomoTalkSenseiReply,
  CharacterPreset,
  StoryEpisode,
} from "@/types/story";
import { Search, ArrowUpDown, MessageSquare, User, Heart, X, ChevronLeft } from "lucide-react";
import { toR2AssetUrl } from "@/lib/r2Assets";
import { includesHiragana } from "@/lib/searchQueryParser";
import charProfileStatusMessages from "@/lib/charProfileStatusMessages.json";

const STATUS_MSG_BY_CHAR_ID = charProfileStatusMessages as Record<string, string>;

/** 桃アイコンSVG（MomoTalkロゴ横） */
function PeachLogoIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M12 3.5c-2.8-1.5-6.5-.5-7.8 2.7-1.4 3.4.3 7.8 4.2 10.7 1.4 1 2.7 1.8 3.6 2.3.9-.5 2.2-1.3 3.6-2.3 3.9-2.9 5.6-7.3 4.2-10.7-1.3-3.2-5-4.2-7.8-2.7z" />
      <path
        d="M12 21c-1.5 0-2.8-.8-3.5-2h7c-.7 1.2-2 2-3.5 2z"
        opacity="0.75"
      />
    </svg>
  );
}

const LEGACY_AVATAR_MAP: Record<string, string> = {
  "/assets/avatars/shiroko.png": "https://schaledb.com/images/student/icon/10010.webp",
  "/assets/avatars/otogi.png": "https://schaledb.com/images/student/icon/16020.webp",
  "/assets/avatars/erika.png": "https://schaledb.com/images/student/icon/20058.webp",
  "/assets/avatars/kaede.png": "https://schaledb.com/images/student/icon/20015.webp",
  "/assets/avatars/kazusa.png": "https://schaledb.com/images/student/icon/10049.webp",
  "/assets/avatars/kazusa_band.png": "https://schaledb.com/images/student/icon/10091.webp",
};

function normalizeAvatarUrl(url?: string, charId?: number): string {
  if (url && LEGACY_AVATAR_MAP[url]) {
    return toR2AssetUrl(LEGACY_AVATAR_MAP[url]);
  }
  if (url && !url.startsWith("/assets/avatars/")) {
    return toR2AssetUrl(url);
  }
  if (charId) {
    return toR2AssetUrl(`https://schaledb.com/images/student/icon/${charId}.webp`);
  }
  return url || "";
}

/** 生徒の丸アイコン（画像未設定時は頭文字の丸アイコン） */
export function StudentAvatar({
  name,
  avatarUrl,
  size = "md",
}: {
  name: string;
  avatarUrl?: string;
  size?: "sm" | "md" | "lg";
}) {
  const resolvedUrl = normalizeAvatarUrl(avatarUrl);
  const dims =
    size === "sm"
      ? "w-9 h-9 text-xs"
      : size === "lg"
      ? "w-12 h-12 text-base"
      : "w-11 h-11 text-sm";

  if (resolvedUrl) {
    return (
      <div
        className={`${dims} rounded-full overflow-hidden flex-shrink-0 bg-slate-200 border border-slate-200/80 shadow-2xs`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolvedUrl}
          alt={name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${dims} rounded-full flex-shrink-0 bg-gradient-to-br from-pink-400 to-rose-500 text-white font-bold flex items-center justify-center shadow-2xs select-none`}
    >
      {(name || "?").slice(0, 2)}
    </div>
  );
}

function applySenseiName(text: string, senseiName?: string): string {
  if (!text) return "";
  const resolved = (senseiName || "先生").trim() || "先生";
  return text
    .replace(/\[USERNAME\]先生/g, resolved === "先生" ? "先生" : `${resolved}先生`)
    .replace(/\[USERNAME\]/g, resolved);
}

/** 生徒側の1発言グループ（丸アイコン＋名前＋連続吹き出し） */
function StudentMessageGroup({
  msg,
  fallbackAvatar,
  searchQuery,
  senseiName,
}: {
  msg: MomoTalkStudentMessage;
  fallbackAvatar?: string;
  searchQuery?: string;
  senseiName?: string;
}) {
  const avatar = normalizeAvatarUrl(msg.avatarUrl || fallbackAvatar);
  const bubbles = msg.bubbles && msg.bubbles.length > 0 ? msg.bubbles : [""];

  const highlight = (rawText: string) => {
    const text = applySenseiName(rawText, senseiName);
    if (!searchQuery || !searchQuery.trim()) return text;
    const escaped = searchQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const parts = text.split(new RegExp(`(${escaped})`, "gi"));
    return parts.map((p, i) =>
      p.toLowerCase() === searchQuery.toLowerCase() ? (
        <mark key={i} className="bg-yellow-300 text-gray-900 rounded px-0.5">
          {p}
        </mark>
      ) : (
        p
      )
    );
  };

  return (
    <div className="flex items-start gap-2.5 my-2.5">
      {/* 左：丸アイコン */}
      <StudentAvatar name={msg.speaker} avatarUrl={avatar} size="md" />

      {/* 右：生徒名＋連続吹き出し */}
      <div className="flex flex-col items-start min-w-0 max-w-[85%] sm:max-w-[78%]">
        <span className="text-[13px] sm:text-[13.5px] font-bold text-[#222222] mb-1 leading-none">
          {highlight(msg.speaker)}
        </span>

        <div className="flex flex-col items-start gap-1.5 max-w-full">
          {bubbles.map((text, idx) => (
            <div key={idx} className="relative inline-block max-w-full">
              {/* 1つ目の吹き出しのみ左側に三角形のしっぽを付ける */}
              {idx === 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -left-[6px] top-[10px] w-0 h-0 border-t-[5px] border-t-transparent border-r-[7px] border-r-[#4c5b6f] border-b-[5px] border-b-transparent"
                />
              )}
              <div className="rounded-[7px] bg-[#4c5b6f] text-white px-3 py-1.5 text-[13.5px] sm:text-[14.5px] font-medium leading-snug shadow-2xs whitespace-pre-wrap break-words">
                {highlight(text)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** 先生側の返信（選択肢が複数ある場合はクリックで切り替え可能＋直後の生徒の反応も切り替わる） */
function SenseiReplyGroup({
  item,
  studentAvatar,
  searchQuery,
  senseiName,
}: {
  item: MomoTalkSenseiReply;
  studentAvatar?: string;
  searchQuery?: string;
  senseiName?: string;
}) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const options = item.options || [];
  if (options.length === 0) return null;

  const activeOpt = options[selectedIdx] || options[0];
  const resolvedSenseiLabel = (senseiName || "先生").trim() || "先生";

  return (
    <div className="my-2.5">
      {/* 選択肢が2つ以上ある場合：切り替えピルを表示 */}
      {options.length > 1 && (
        <div className="flex flex-wrap items-center justify-end gap-1.5 mb-1.5">
          <span className="text-[11px] text-slate-400 font-medium mr-1">
            {resolvedSenseiLabel}の返信切替:
          </span>
          {options.map((opt, idx) => {
            const active = idx === selectedIdx;
            return (
              <button
                key={opt.id || idx}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className={`text-xs px-2.5 py-0.5 rounded-full border transition-all ${
                  active
                    ? "bg-[#4a90d9] text-white border-[#3a7ec4] font-bold shadow-2xs"
                    : "bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200"
                }`}
              >
                {applySenseiName(opt.text, senseiName)}
              </button>
            );
          })}
        </div>
      )}

      {/* 右寄せの青い吹き出し（添付画像の先生の吹き出しを完全再現） */}
      <div className="flex justify-end">
        <div className="relative inline-block max-w-[85%] sm:max-w-[75%]">
          <span
            aria-hidden="true"
            className="absolute -right-[6px] top-[10px] w-0 h-0 border-t-[5px] border-t-transparent border-l-[7px] border-l-[#4a90d9] border-b-[5px] border-b-transparent"
          />
          <div className="rounded-[7px] bg-[#4a90d9] text-white px-3 sm:px-3.5 py-1.5 text-[13.5px] sm:text-[14.5px] font-medium leading-snug shadow-2xs whitespace-pre-wrap break-words">
            {applySenseiName(activeOpt.text, senseiName)}
          </div>
        </div>
      </div>

      {/* この選択肢を選んだ直後の生徒の返信があれば続けて表示 */}
      {activeOpt.replies && activeOpt.replies.length > 0 && (
        <div className="mt-2">
          {activeOpt.replies.map((rep) => (
            <StudentMessageGroup
              key={rep.id}
              msg={rep}
              fallbackAvatar={studentAvatar}
              searchQuery={searchQuery}
              senseiName={senseiName}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** ストーリー画面内に埋め込まれる MomoTalk ブロック */
export function MomoTalkEmbeddedBlock({
  block,
  characters,
  searchQuery,
  senseiName,
  onBondButtonClick,
}: {
  block: MomoTalkBlock;
  characters?: CharacterPreset[];
  searchQuery?: string;
  senseiName?: string;
  onBondButtonClick?: () => void;
}) {
  const matchedChar = characters?.find(
    (c) => (block.charId && c.charId === block.charId) || c.speaker === block.studentName
  );
  const resolvedAvatar = normalizeAvatarUrl(
    block.avatarUrl || matchedChar?.avatarUrl,
    block.charId || matchedChar?.charId
  );
  const isAfterword = block.showBondButton === false;

  return (
    <div id={`block-${block.id}`} className="my-5 w-full max-w-[680px]">
      {isAfterword && (
        <div className="mt-8 mb-3 flex items-center gap-3 select-none">
          <div className="h-px flex-1 border-t-2 border-dashed border-pink-300" />
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#fff5f7] border border-[#f4b8c3] text-[#d95b72] text-xs font-extrabold shadow-2xs">
            <MessageSquare className="w-3.5 h-3.5" />
            絆ストーリー終了後・後日談 MomoTalk
          </span>
          <div className="h-px flex-1 border-t-2 border-dashed border-pink-300" />
        </div>
      )}

      <div className="rounded-[10px] overflow-hidden border border-[#f29aa7]/70 bg-white shadow-md">
        {/* MomoTalk ピンクヘッダーバー */}
        <div className="bg-[#f58a9b] text-white px-4 py-2.5 flex items-center justify-between select-none">
          <div className="flex items-center gap-2">
            <PeachLogoIcon className="w-5 h-5 text-white" />
            <span className="font-black text-[18px] tracking-tight leading-none">
              MomoTalk
            </span>
            <span className="w-4 h-4 rounded-[3px] bg-white text-[#f58a9b] text-[11px] font-black flex items-center justify-center">
              ?
            </span>
            <span
              className={`ml-1 text-[10.5px] font-extrabold px-2 py-0.5 rounded-full ${
                isAfterword
                  ? "bg-amber-300 text-slate-900 shadow-2xs"
                  : "bg-white/20 text-white"
              }`}
            >
              {isAfterword ? "後日談トーク" : "導入トーク"}
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs font-bold bg-white/20 px-2.5 py-1 rounded-full">
            <span>{block.studentName}</span>
          </div>
        </div>

        {/* トークタイムライン本体 */}
        <div className="px-4 sm:px-6 py-4 bg-white space-y-1">
          {block.messages.map((item) =>
            item.role === "student" ? (
              <StudentMessageGroup
                key={item.id}
                msg={item}
                fallbackAvatar={resolvedAvatar}
                searchQuery={searchQuery}
                senseiName={senseiName}
              />
            ) : (
              <SenseiReplyGroup
                key={item.id}
                item={item}
                studentAvatar={resolvedAvatar}
                searchQuery={searchQuery}
                senseiName={senseiName}
              />
            )
          )}

          {/* 末尾の「絆ストーリーへ」ピンク枠（本家MomoTalkの絆イベント開始パネルを再現） */}
          {block.showBondButton !== false && (
            <div className="pt-3 pb-1">
              <div className="rounded-[8px] bg-[#fceef1] border border-[#f4b8c3] p-3 shadow-2xs">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#d95b72] mb-2 border-l-2 border-[#e86f88] pl-2">
                  <Heart className="w-3.5 h-3.5 fill-current" />
                  <span>絆イベント</span>
                </div>
                <button
                  type="button"
                  onClick={onBondButtonClick}
                  className="w-full py-2 px-4 rounded-[6px] bg-[#f47b90] hover:bg-[#ec687f] text-white font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2"
                >
                  <Heart className="w-4 h-4 fill-current" />
                  <span>
                    {block.bondButtonLabel || `${block.studentName}の絆ストーリーへ`}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** 添付画像そっくりの「MomoTalk専用ウィンドウ画面（左に生徒一覧・右にトーク履歴）」 */
export function MomoTalkWindowModal({
  episodes,
  characters = [],
  senseiName,
  onSelectEpisodeToRead,
  onClose,
  initialCharId,
  initialStudentName,
}: {
  episodes: StoryEpisode[];
  characters?: CharacterPreset[];
  senseiName?: string;
  onSelectEpisodeToRead: (episodeId: string) => void;
  onClose: () => void;
  initialCharId?: number;
  initialStudentName?: string;
}) {
  const [filterText, setFilterText] = useState("");
  const [sortAsc, setSortAsc] = useState(true);
  const [mobilePane, setMobilePane] = useState<"list" | "chat">(() =>
    initialCharId || initialStudentName ? "chat" : "list"
  );
  const [leftTab, setLeftTab] = useState<"chats" | "students">("chats");

  // 全エピソードからMomoTalkブロックを持つ生徒・トークを抽出、またはキャラクタープリセットを一覧化
  const studentList = React.useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        charId?: number;
        name: string;
        displayName: string;
        affiliation: string;
        avatarUrl: string;
        statusMessage: string;
        latestChatPreview: string;
        momoBlocks: { episode: StoryEpisode; block: MomoTalkBlock }[];
      }
    >();

    // 同名生徒（シロコ 10010 vs シロコ 10100 等）の判定用
    const nameCounts = new Map<string, number>();
    for (const c of characters) {
      if (c.charId === 10099) continue; // ホシノ(臨戦)の戦闘用サブID(10099)は10098に統合
      nameCounts.set(c.speaker, (nameCounts.get(c.speaker) || 0) + 1);
    }

    // 1. キャラクタープリセットから登録（"???" と "アロナ" 以外）
    for (const c of characters) {
      if (c.speaker === "???" || c.speaker === "アロナ") continue;
      if (c.charId === 10099) continue; // 10098側に絆ストーリーがあるため統合
      const key = c.charId ? `id-${c.charId}` : `name-${c.speaker}`;
      const isDuplicateName = (nameCounts.get(c.speaker) || 0) > 1;
      const displayName =
        isDuplicateName && c.affiliation
          ? `${c.speaker}（${c.affiliation}）`
          : c.speaker;
      const officialStatus =
        (c.charId ? STATUS_MSG_BY_CHAR_ID[String(c.charId)] : "") ||
        c.statusMessage ||
        "";

      map.set(key, {
        key,
        charId: c.charId,
        name: c.speaker,
        displayName,
        affiliation: c.affiliation,
        avatarUrl: normalizeAvatarUrl(c.avatarUrl, c.charId),
        statusMessage: officialStatus,
        latestChatPreview: "",
        momoBlocks: [],
      });
    }

    // 2. エピソード内のMomoTalkブロックを紐付け
    for (const ep of episodes) {
      for (const b of ep.blocks) {
        if (b.type === "momotalk") {
          const cid = b.charId || ep.charId;
          const key = cid ? `id-${cid}` : `name-${b.studentName}`;
          const existing =
            map.get(key) ||
            Array.from(map.values()).find((v) => v.name === b.studentName);
          if (existing) {
            existing.momoBlocks.push({ episode: ep, block: b });
            if (b.avatarUrl && !existing.avatarUrl) {
              existing.avatarUrl = normalizeAvatarUrl(b.avatarUrl, cid);
            }
            if (b.statusMessage && !existing.latestChatPreview) {
              existing.latestChatPreview = b.statusMessage;
            }
          } else {
            const officialStatus =
              (cid ? STATUS_MSG_BY_CHAR_ID[String(cid)] : "") || "";
            map.set(key, {
              key,
              charId: cid,
              name: b.studentName,
              displayName: b.studentName,
              affiliation: "",
              avatarUrl: normalizeAvatarUrl(b.avatarUrl, cid),
              statusMessage: officialStatus,
              latestChatPreview: b.statusMessage || "",
              momoBlocks: [{ episode: ep, block: b }],
            });
          }
        }
      }
    }

    let arr = Array.from(map.values());
    if (filterText.trim()) {
      const q = filterText.trim();
      arr = arr.filter((s) =>
        includesHiragana(
          `${s.name} ${s.displayName} ${s.statusMessage} ${s.latestChatPreview} ${s.affiliation} ${s.charId || ""}`,
          q
        )
      );
    }
    arr.sort((a, b) => {
      // アイコン画像設定済み ➔ MomoTalkあり ➔ 名前順
      const aHasAvatar = a.avatarUrl ? 1 : 0;
      const bHasAvatar = b.avatarUrl ? 1 : 0;
      if (aHasAvatar !== bHasAvatar) return bHasAvatar - aHasAvatar;
      if ((a.momoBlocks.length > 0) !== (b.momoBlocks.length > 0)) {
        return b.momoBlocks.length - a.momoBlocks.length;
      }
      return sortAsc
        ? a.displayName.localeCompare(b.displayName, "ja")
        : b.displayName.localeCompare(a.displayName, "ja");
    });
    return arr;
  }, [characters, episodes, filterText, sortAsc]);

  const [selectedStudentKey, setSelectedStudentKey] = useState<string>(() => {
    if (initialCharId) {
      const byId = studentList.find((s) => s.charId === initialCharId);
      if (byId) return byId.key;
    }
    if (initialStudentName) {
      const byName = studentList.find(
        (s) => s.name === initialStudentName || s.displayName === initialStudentName
      );
      if (byName) return byName.key;
    }
    return (
      studentList.find((s) => s.charId === 20058)?.key ||
      studentList[0]?.key ||
      "id-20058"
    );
  });

  const activeStudent =
    studentList.find((s) => s.key === selectedStudentKey) || studentList[0];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-0 sm:p-6">
      {/* 添付画像のMomoTalkウィンドウ全体を再現 */}
      <div className="w-full max-w-[960px] h-[100dvh] sm:h-[85vh] sm:max-h-[680px] rounded-none sm:rounded-[12px] overflow-hidden shadow-2xl border-0 sm:border sm:border-[#f58a9b] bg-white flex flex-col">
        {/* ピンク色のトップタイトルバー */}
        <div className="bg-[#f58a9b] text-white px-3 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between flex-shrink-0 select-none">
          <div className="flex items-center gap-2">
            <PeachLogoIcon className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
            <span className="font-black text-[19px] sm:text-[22px] tracking-tight leading-none">
              MomoTalk
            </span>
            <span className="w-5 h-5 rounded-[4px] bg-white text-[#f58a9b] text-xs font-black flex items-center justify-center shadow-2xs">
              ?
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white hover:text-white/80 p-1.5 transition-transform hover:scale-110 cursor-pointer"
            title="閉じる"
          >
            <X className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.5]" />
          </button>
        </div>

        {/* 3ペインボディ（デスクトップは3ペイン、スマホは一覧⇔トークの2画面切替） */}
        <div className="flex-1 flex overflow-hidden min-h-0">
          {/* 1. 左端ダークスレート色の縦ナビゲーションバー（タブレット/PC） */}
          <div className="hidden md:flex w-16 bg-[#4c5b6f] flex-col items-center py-3 gap-4 flex-shrink-0 select-none">
            <button
              type="button"
              onClick={() => setLeftTab("students")}
              className={`w-full py-3 flex items-center justify-center relative transition-colors ${
                leftTab === "students"
                  ? "bg-[#65768c] text-white"
                  : "text-slate-300/70 hover:text-white"
              }`}
              title="生徒一覧"
            >
              <User className="w-6 h-6" />
            </button>

            <button
              type="button"
              onClick={() => setLeftTab("chats")}
              className={`w-full py-3 flex items-center justify-center relative transition-colors ${
                leftTab === "chats"
                  ? "bg-[#65768c] text-white"
                  : "text-slate-300/70 hover:text-white"
              }`}
              title="メッセージ一覧"
            >
              <MessageSquare className="w-6 h-6 fill-current" />
            </button>
          </div>

          {/* 2. 中央左：生徒リストペイン */}
          <div
            className={`${
              mobilePane === "list" ? "flex w-full" : "hidden"
            } md:flex md:w-72 lg:w-80 border-r-0 md:border-r border-slate-200 bg-[#f6f8fa] flex-col flex-shrink-0 min-h-0`}
          >
            {/* スマホ専用上部タブ切替（生徒一覧 / メッセージ） */}
            <div className="md:hidden bg-[#4c5b6f] grid grid-cols-2 shrink-0 select-none">
              <button
                type="button"
                onClick={() => setLeftTab("students")}
                className={`py-2.5 flex items-center justify-center gap-1.5 text-xs font-bold transition-colors ${
                  leftTab === "students"
                    ? "bg-[#65768c] text-white border-b-2 border-[#f58a9b]"
                    : "text-slate-300/80"
                }`}
              >
                <User className="w-4 h-4" />
                <span>生徒一覧</span>
              </button>
              <button
                type="button"
                onClick={() => setLeftTab("chats")}
                className={`py-2.5 flex items-center justify-center gap-1.5 text-xs font-bold transition-colors ${
                  leftTab === "chats"
                    ? "bg-[#65768c] text-white border-b-2 border-[#f58a9b]"
                    : "text-slate-300/80"
                }`}
              >
                <MessageSquare className="w-4 h-4 fill-current" />
                <span>メッセージ</span>
              </button>
            </div>

            {/* 検索・ソートヘッダー */}
            <div className="p-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-bold text-slate-700 whitespace-nowrap">
                {leftTab === "chats"
                  ? `メッセージ (${studentList.length})`
                  : `生徒一覧 (${studentList.length})`}
              </span>

              <div className="flex items-center gap-1.5 flex-1 justify-end min-w-0">
                <div className="relative flex-1 max-w-[200px] md:max-w-[125px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder="名前"
                    className="w-full pl-6 pr-2 py-1.5 sm:py-1 text-sm sm:text-xs bg-slate-100 border border-slate-200 rounded outline-none focus:border-pink-400"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setSortAsc(!sortAsc)}
                  className="px-2 py-1.5 sm:py-1 border border-slate-200 rounded bg-white hover:bg-slate-50 text-xs font-bold text-slate-600 flex items-center gap-0.5 shadow-2xs shrink-0"
                  title="並び替え"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 生徒セル一覧 */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-200/80">
              {studentList.map((st) => {
                const isSelected = st.key === activeStudent?.key;
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => {
                      setSelectedStudentKey(st.key);
                      setMobilePane("chat");
                    }}
                    className={`w-full text-left px-3 py-2.5 flex items-center gap-3 transition-colors ${
                      isSelected
                        ? "bg-[#dfeaf2]"
                        : "bg-white/70 hover:bg-slate-100/80"
                    }`}
                  >
                    <StudentAvatar
                      name={st.name}
                      avatarUrl={st.avatarUrl}
                      size="lg"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[15px] font-bold text-[#1e293b] truncate">
                          {st.displayName}
                        </span>
                        {st.affiliation && (
                          <span className="text-[10px] font-bold text-sky-700 bg-sky-50 border border-sky-200 px-1.5 py-0.2 rounded flex-shrink-0">
                            {st.affiliation}
                          </span>
                        )}
                      </div>
                      <div className="text-[12.5px] text-slate-500 truncate mt-0.5">
                        {leftTab === "students"
                          ? st.statusMessage || " "
                          : st.latestChatPreview || st.statusMessage}
                      </div>
                    </div>
                    {leftTab === "chats" && st.momoBlocks.length > 0 && (
                      <span className="bg-[#f0461e] text-white text-xs font-black w-5 h-5 rounded-[4px] flex items-center justify-center flex-shrink-0 shadow-2xs">
                        {st.momoBlocks.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. 右側：トーク履歴ペイン */}
          <div
            className={`${
              mobilePane === "chat" ? "flex flex-col flex-1" : "hidden"
            } md:flex md:flex-col md:flex-1 bg-white min-w-0 min-h-0`}
          >
            {/* スマホ専用戻るバー */}
            <div className="md:hidden px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setMobilePane("list")}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 active:bg-slate-100 shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>一覧</span>
              </button>
              {activeStudent && (
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <StudentAvatar
                    name={activeStudent.name}
                    avatarUrl={activeStudent.avatarUrl}
                    size="sm"
                  />
                  <span className="text-sm font-black text-slate-800 truncate">
                    {activeStudent.displayName}
                  </span>
                  {activeStudent.affiliation && (
                    <span className="text-[10px] font-bold text-sky-700 bg-sky-50 border border-sky-200 px-1.5 py-0.2 rounded shrink-0">
                      {activeStudent.affiliation}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-6 min-h-0">
            {activeStudent ? (
              <>
                {leftTab === "students" && (
                  <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 flex items-center gap-3.5">
                    <StudentAvatar
                      name={activeStudent.name}
                      avatarUrl={activeStudent.avatarUrl}
                      size="lg"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-base font-black text-slate-800">
                          {activeStudent.displayName}
                        </span>
                        {activeStudent.affiliation && (
                          <span className="text-[11px] font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded">
                            {activeStudent.affiliation}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs font-medium text-slate-600 break-words">
                        ステータスメッセージ：
                        <span className="text-slate-800 font-bold">
                          {activeStudent.statusMessage || "（なし）"}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
                {activeStudent.momoBlocks.length > 0 ? (
                <div className="space-y-4">
                  {activeStudent.momoBlocks.map(({ episode, block }, idx) => {
                    const isNewEpisode =
                      idx === 0 ||
                      activeStudent.momoBlocks[idx - 1].episode.id !== episode.id;
                    const isAfterwordBlock = block.showBondButton === false;

                    return (
                      <div key={block.id || idx} className="space-y-2">
                        {/* 話（エピソード）が変わるタイミングの明確な区切りバー */}
                        {isNewEpisode && idx > 0 && (
                          <div className="pt-6 pb-3 flex items-center gap-3 select-none">
                            <div className="h-[2px] flex-1 bg-gradient-to-r from-transparent via-sky-300 to-sky-400" />
                            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-xs font-black shadow-2xs">
                              次のエピソード：{episode.episodeNumber}
                            </span>
                            <div className="h-[2px] flex-1 bg-gradient-to-l from-transparent via-sky-300 to-sky-400" />
                          </div>
                        )}

                        {/* エピソード開始ヘッダー または 絆ストーリー終了後の後日談区切り */}
                        {isNewEpisode ? (
                          <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 bg-slate-100/90 border border-slate-200/90 rounded-lg px-3 sm:px-3.5 py-2 mb-3">
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span className="text-[11px] font-black px-2 py-0.5 rounded bg-[#428bca] text-white flex-shrink-0">
                                {episode.episodeNumber}
                              </span>
                              <span className="text-xs sm:text-sm font-extrabold text-slate-800 truncate">
                                {episode.title}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectEpisodeToRead(episode.id);
                                onClose();
                              }}
                              className="text-xs text-sky-600 hover:text-sky-800 font-bold flex-shrink-0 ml-auto cursor-pointer"
                            >
                              ストーリー全文を開く →
                            </button>
                          </div>
                        ) : null}

                        {isAfterwordBlock && (
                          <div className="my-4 flex items-center gap-2 sm:gap-2.5 select-none">
                            <div className="h-px flex-1 border-t-2 border-dashed border-pink-300" />
                            <span className="inline-flex items-center justify-center text-center gap-1.5 px-3 py-1 rounded-full bg-[#fff5f7] border border-[#f4b8c3] text-[#d95b72] text-[11px] sm:text-[11.5px] font-extrabold shadow-2xs leading-snug max-w-[85%]">
                              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                              <span>絆ストーリー「{episode.title}」終了後の後日談トーク</span>
                            </span>
                            <div className="h-px flex-1 border-t-2 border-dashed border-pink-300" />
                          </div>
                        )}

                        {/* メッセージ一覧 */}
                        {block.messages.map((item) =>
                          item.role === "student" ? (
                            <StudentMessageGroup
                              key={item.id}
                              msg={item}
                              fallbackAvatar={activeStudent.avatarUrl}
                              senseiName={senseiName}
                            />
                          ) : (
                            <SenseiReplyGroup
                              key={item.id}
                              item={item}
                              studentAvatar={activeStudent.avatarUrl}
                              senseiName={senseiName}
                            />
                          )
                        )}

                        {/* 絆ストーリーへ進むピンクボックス */}
                        {block.showBondButton !== false && (
                          <div className="pt-3">
                            <div className="rounded-[8px] bg-[#fceef1] border border-[#f4b8c3] p-3.5 shadow-2xs">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-[#d95b72] mb-2 border-l-2 border-[#e86f88] pl-2">
                                <Heart className="w-3.5 h-3.5 fill-current" />
                                <span>絆イベント</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectEpisodeToRead(episode.id);
                                  onClose();
                                }}
                                className="w-full py-2 px-4 rounded-[6px] bg-[#f47b90] hover:bg-[#ec687f] text-white font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2"
                              >
                                <Heart className="w-4 h-4 fill-current" />
                                <span>
                                  {block.bondButtonLabel ||
                                    `${activeStudent.name}の絆ストーリーへ`}
                                </span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 space-y-2">
                  <StudentAvatar
                    name={activeStudent.name}
                    avatarUrl={activeStudent.avatarUrl}
                    size="lg"
                  />
                  <div className="font-bold text-slate-600">
                    {activeStudent.name}
                  </div>
                  <p className="text-xs max-w-xs">
                    まだこの生徒のMomoTalkトーク履歴は登録されていません。
                  </p>
                </div>
              )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

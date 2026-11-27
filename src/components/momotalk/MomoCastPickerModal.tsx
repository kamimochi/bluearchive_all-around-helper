"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ImagePlus, Loader2, Plus, Search, Sparkles, User, Users, X } from "lucide-react";
import studentsMiniRaw from "@/lib/studentsMiniCatalog.json";
import {
  compressImageFileToDataUrl,
  createSenseiCastMember,
  createStudentCastMember,
  createUid,
  type MomoCastMember,
  type MomoSide,
} from "@/lib/momotalkStudio";
import { getFastThumbUrl, getWikiFileUrl } from "@/lib/wikiImageUrl";
import { includesHiragana } from "@/lib/searchQueryParser";
import { fetchCachedJson } from "@/lib/clientDataCache";

interface StudentMiniItem {
  id: number;
  name: string;
  school: string;
}

interface GalleryMobItem {
  id: string;
  uid: string;
  name: string;
  baseName: string;
  variant: string;
  category: string;
  affiliation: string;
  spritePrefix: string;
  spriteSep: string;
  expressions: string[];
}

interface MomoCastPickerModalProps {
  existingStudentIds: Set<number>;
  hasSensei: boolean;
  defaultTargetSide?: MomoSide;
  onAddCast: (member: MomoCastMember) => void;
  onClose: () => void;
}

type PickerTab = "students" | "mobs" | "custom";

export function MomoCastPickerModal({
  existingStudentIds,
  hasSensei,
  defaultTargetSide = "left",
  onAddCast,
  onClose,
}: MomoCastPickerModalProps) {
  const [tab, setTab] = useState<PickerTab>("students");
  const [targetSide, setTargetSide] = useState<MomoSide>(defaultTargetSide);
  const [query, setQuery] = useState("");
  const [schoolFilter, setSchoolFilter] = useState("ALL");

  // Lazy Mobs
  const [mobs, setMobs] = useState<GalleryMobItem[] | null>(null);
  const [mobsLoading, setMobsLoading] = useState(false);

  // Custom character form
  const [customName, setCustomName] = useState("");
  const [customSubtitle, setCustomSubtitle] = useState("");
  const [customAvatarUrl, setCustomAvatarUrl] = useState("");
  const [uploading, setUploading] = useState(false);

  const studentsList = studentsMiniRaw as StudentMiniItem[];

  const schools = useMemo(() => {
    const s = new Set<string>();
    for (const st of studentsList) {
      if (st.school) s.add(st.school);
    }
    return ["ALL", ...Array.from(s).sort((a, b) => a.localeCompare(b, "ja"))];
  }, [studentsList]);

  const filteredStudents = useMemo(() => {
    const q = query.trim();
    return studentsList
      .filter((st) => {
        if (schoolFilter !== "ALL" && st.school !== schoolFilter) return false;
        if (!q) return true;
        return includesHiragana(`${st.name} ${st.school}`, q);
      })
      .slice(0, 96);
  }, [studentsList, query, schoolFilter]);

  useEffect(() => {
    if (tab !== "mobs" || mobs !== null || mobsLoading) return;
    setMobsLoading(true);
    fetchCachedJson<GalleryMobItem[]>("/data/galleryMobs.json")
      .then((data) => {
        if (Array.isArray(data)) {
          setMobs(data);
        } else {
          setMobs([]);
        }
      })
      .catch(() => setMobs([]))
      .finally(() => setMobsLoading(false));
  }, [tab, mobs, mobsLoading]);

  const filteredMobs = useMemo(() => {
    if (!mobs) return [];
    const q = query.trim();
    return mobs
      .filter((m) => {
        if (!q) return true;
        return includesHiragana(`${m.name} ${m.affiliation} ${m.spritePrefix}`, q);
      })
      .slice(0, 72);
  }, [mobs, query]);

  const getMobAvatarUrl = (mob: GalleryMobItem) => {
    const expr = mob.expressions?.[0] || "00";
    const fileUrl = getWikiFileUrl(`${mob.spritePrefix}${mob.spriteSep}${expr}.png`);
    return getFastThumbUrl(fileUrl, 160, 75);
  };

  const handleUploadCustomAvatar = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 160);
      setCustomAvatarUrl(dataUrl);
    } catch {
      alert("画像の読み込みに失敗しました。");
    } finally {
      setUploading(false);
    }
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = customName.trim();
    if (!cleanName) return;
    onAddCast({
      id: createUid("cast"),
      name: cleanName,
      subtitle: customSubtitle.trim() || undefined,
      avatarUrl: customAvatarUrl.trim() || undefined,
      defaultSide: targetSide,
    });
    setCustomName("");
    setCustomSubtitle("");
    setCustomAvatarUrl("");
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-1.5 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white rounded-2xl border border-sky-200 shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[86vh]"
      >
        {/* Header */}
        <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 bg-gradient-to-r from-[#f58a9b] to-[#f4728c] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4" />
            <h2 className="font-black text-sm">キャストを追加</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg bg-white/20 hover:bg-white/30 text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Default Side Bar + Tabs */}
        <div className="px-3 sm:px-4 py-2 sm:py-2.5 bg-sky-50/70 border-b border-sky-100 flex flex-wrap items-center justify-between gap-2">
          <div className="w-full sm:w-auto flex sm:inline-flex bg-white border border-sky-200/80 p-0.5 rounded-xl">
            {(
              [
                ["students", "生徒名簿", Users],
                ["mobs", "モブ・NPC", Sparkles],
                ["custom", "先生 / オリジナル", User],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex-1 sm:flex-none justify-center inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  tab === id
                    ? "bg-[#00aeef] text-white shadow-2xs"
                    : "text-slate-600 hover:text-sky-800"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-bold">
            <span className="text-slate-500">追加時の既定位置：</span>
            <button
              type="button"
              onClick={() => setTargetSide("left")}
              className={`px-2 sm:px-2.5 py-1 rounded-lg border transition cursor-pointer ${
                targetSide === "left"
                  ? "bg-[#4c5b6f] text-white border-[#4c5b6f]"
                  : "bg-white text-slate-600 border-slate-200"
              }`}
            >
              ◀ 左側（相手）
            </button>
            <button
              type="button"
              onClick={() => setTargetSide("right")}
              className={`px-2 sm:px-2.5 py-1 rounded-lg border transition cursor-pointer ${
                targetSide === "right"
                  ? "bg-[#4a90d9] text-white border-[#4a90d9]"
                  : "bg-white text-slate-600 border-slate-200"
              }`}
            >
              右側（発信者）▶
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
          {tab === "students" && (
            <>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="生徒名・学園で検索..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#00aeef]"
                  />
                </div>
                <select
                  value={schoolFilter}
                  onChange={(e) => setSchoolFilter(e.target.value)}
                  className="w-full sm:w-auto px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                >
                  {schools.map((sc) => (
                    <option key={sc} value={sc}>
                      {sc === "ALL" ? "すべての学園" : sc}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {filteredStudents.map((st) => {
                  const added = existingStudentIds.has(st.id);
                  const previewMember = createStudentCastMember(st, targetSide);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        onAddCast(previewMember);
                        onClose();
                      }}
                      className={`p-2 rounded-xl border text-left flex items-center gap-2.5 transition cursor-pointer ${
                        added
                          ? "bg-sky-50/60 border-sky-300 hover:border-[#00aeef]"
                          : "bg-white border-slate-200 hover:border-[#00aeef] hover:bg-sky-50/40"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewMember.avatarUrl}
                        alt={st.name}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover object-top bg-slate-100 border border-slate-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-black text-slate-800 truncate">
                          {st.name}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {st.school}
                          {added ? "（別枠追加可）" : ""}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {tab === "mobs" && (
            <>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="モブ生徒・NPC名で検索..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#00aeef]"
                />
              </div>

              {mobsLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-[#00aeef]" />
                  モブ・NPCデータを読み込み中...
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {filteredMobs.map((m) => {
                    const thumb = getMobAvatarUrl(m);
                    return (
                      <button
                        key={m.uid}
                        type="button"
                        onClick={() => {
                          onAddCast({
                            id: createUid("mob"),
                            name: m.name,
                            subtitle: m.affiliation || "キヴォトス",
                            avatarUrl: thumb,
                            defaultSide: targetSide,
                          });
                          onClose();
                        }}
                        className="p-2 rounded-xl border border-slate-200 hover:border-[#00aeef] hover:bg-sky-50/40 bg-white text-left flex items-center gap-2.5 transition cursor-pointer"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={thumb}
                          alt={m.name}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover object-top bg-slate-100 border border-slate-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-black text-slate-800 truncate">
                            {m.name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {m.affiliation}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {tab === "custom" && (
            <div className="space-y-4">
              {!hasSensei && (
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-black text-sky-900">
                      連邦捜査部〈シャーレ〉 先生を追加
                    </div>
                    <div className="text-[11px] text-slate-500">
                      標準の先生アイコン・青バブル設定ですぐに追加できます。
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onAddCast(createSenseiCastMember(targetSide));
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#00aeef] hover:bg-[#0284c7] text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    + 先生を追加
                  </button>
                </div>
              )}

              <form
                onSubmit={handleAddCustom}
                className="bg-slate-50/70 rounded-xl border border-slate-200 p-4 space-y-3"
              >
                <div className="text-xs font-black text-slate-800">
                  オリジナルキャラクターを作成
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      キャラクター名 *
                    </label>
                    <input
                      type="text"
                      required
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="例：アロナ / 〇〇モブ / オリジナル生徒"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      所属・ステータス（任意）
                    </label>
                    <input
                      type="text"
                      value={customSubtitle}
                      onChange={(e) => setCustomSubtitle(e.target.value)}
                      placeholder="例：シッテムの箱 / アビドス"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-600">
                    アイコン画像（URL入力 または ローカル画像アップロード）
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={customAvatarUrl}
                      onChange={(e) => setCustomAvatarUrl(e.target.value)}
                      placeholder="https://... （空欄でも可）"
                      className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-sky-700 text-xs font-bold cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5" />
                      {uploading ? "読込中..." : "ファイルを選択"}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadCustomAvatar}
                        className="hidden"
                      />
                    </label>
                  </div>
                  {customAvatarUrl && (
                    <div className="flex items-center gap-2 pt-1">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={customAvatarUrl}
                        alt="preview"
                        className="w-10 h-10 rounded-full object-cover border border-slate-300"
                      />
                      <button
                        type="button"
                        onClick={() => setCustomAvatarUrl("")}
                        className="text-[11px] text-rose-500 hover:underline cursor-pointer"
                      >
                        画像をクリア
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#f58a9b] hover:bg-[#eb7689] text-white text-xs font-black shadow-2xs cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    キャストに追加
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

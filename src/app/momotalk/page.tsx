"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Camera,
  Clock,
  Copy,
  Download,
  Heart,
  HelpCircle,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  MessageCircle,
  Plus,
  PlusCircle,
  Search,
  Send,
  Settings2,
  SlidersHorizontal,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from "lucide-react";
import { SchaleHeader } from "@/components/SchaleHeader";
import { includesHiragana } from "@/lib/searchQueryParser";
import { fetchCachedJson } from "@/lib/clientDataCache";
import { MomoPreviewPane } from "@/components/momotalk/MomoPreviewPane";
import { MomoCastPickerModal } from "@/components/momotalk/MomoCastPickerModal";
import { renderMomoThreadToPngDataUrl } from "@/lib/momotalkImageExport";
import {
  BUBBLE_THEME_META,
  compressImageFileToDataUrl,
  createBlankMomoThread,
  createUid,
  loadStoredMomoThreads,
  MOMO_ADVANCED_NOTICE_KEY,
  saveStoredMomoThreads,
  type MomoBubbleTheme,
  type MomoCastMember,
  type MomoMessageItem,
  type MomoMessageKind,
  type MomoSide,
  type MomoThread,
} from "@/lib/momotalkStudio";
import { getFastThumbUrl } from "@/lib/wikiImageUrl";
import { toR2AssetUrl } from "@/lib/r2Assets";

interface GalleryStillEntry {
  id: string;
  fileName: string;
  url: string;
  groupLabel: string;
}

type MobileTab = "edit" | "preview" | "cast";

const KIND_LABELS: { value: MomoMessageKind; label: string }[] = [
  { value: "text", label: "テキスト" },
  { value: "choice", label: "選択肢" },
  { value: "image", label: "画像・スチル" },
  { value: "system", label: "区切り・既読" },
];

export default function MomoTalkStudioPage() {
  const [threads, setThreads] = useState<MomoThread[]>(() => [
    createBlankMomoThread(1),
  ]);
  const [activeThreadId, setActiveThreadId] = useState<string>("");
  const [hydrated, setHydrated] = useState(false);

  const [mobileTab, setMobileTab] = useState<MobileTab>("edit");
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [editingCastId, setEditingCastId] = useState<string | null>(null);
  const [showCastPicker, setShowCastPicker] = useState(false);

  // Advanced Settings first-time caution modal
  const [showAdvancedNoticeModal, setShowAdvancedNoticeModal] = useState(false);

  // Single-image PNG export modal
  const [exportingImage, setExportingImage] = useState(false);
  const [exportedImageUrl, setExportedImageUrl] = useState<string | null>(null);

  // Lazy still picker modal for image messages
  const [stillTargetMsgId, setStillTargetMsgId] = useState<string | null>(null);
  const [stills, setStills] = useState<GalleryStillEntry[] | null>(null);
  const [stillsLoading, setStillsLoading] = useState(false);
  const [stillQuery, setStillQuery] = useState("");

  // Quick composer state
  const [quickSpeakerId, setQuickSpeakerId] = useState<string>("");
  const [quickSide, setQuickSide] = useState<MomoSide>("left");
  const [quickKind, setQuickKind] = useState<MomoMessageKind>("text");
  const [quickText, setQuickText] = useState("");

  const timelineEndRef = useRef<HTMLDivElement | null>(null);
  const messageCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const loaded = loadStoredMomoThreads();
    setThreads(loaded);
    setActiveThreadId(loaded[0]?.id || "");
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveStoredMomoThreads(threads);
  }, [threads, hydrated]);

  const activeThread =
    threads.find((t) => t.id === activeThreadId) || threads[0];

  // Keep quick composer speaker synced when switching threads
  useEffect(() => {
    if (!activeThread) return;
    const firstLeft =
      activeThread.cast.find((c) => c.defaultSide === "left") ||
      activeThread.cast[0];
    if (firstLeft) {
      setQuickSpeakerId(firstLeft.id);
      setQuickSide(firstLeft.defaultSide);
    }
  }, [activeThread?.id]);

  // Lazy load gallery stills when needed
  useEffect(() => {
    if (!stillTargetMsgId || stills !== null || stillsLoading) return;
    setStillsLoading(true);
    fetchCachedJson<GalleryStillEntry[]>("/data/galleryStills.json")
      .then((data) => {
        setStills(Array.isArray(data) ? data : []);
      })
      .catch(() => setStills([]))
      .finally(() => setStillsLoading(false));
  }, [stillTargetMsgId, stills, stillsLoading]);

  const updateActiveThread = (
    updater: (prev: MomoThread) => MomoThread
  ) => {
    if (!activeThread) return;
    setThreads((prevList) =>
      prevList.map((t) =>
        t.id === activeThread.id
          ? { ...updater(t), updatedAt: Date.now() }
          : t
      )
    );
  };

  const handleToggleAdvancedMode = (nextValue: boolean) => {
    if (!nextValue) {
      updateActiveThread((t) => ({ ...t, advancedMode: false }));
      return;
    }
    const acked =
      typeof window !== "undefined" &&
      window.localStorage.getItem(MOMO_ADVANCED_NOTICE_KEY) === "1";
    if (!acked) {
      setShowAdvancedNoticeModal(true);
      return;
    }
    updateActiveThread((t) => ({
      ...t,
      advancedMode: true,
      defaultTypingSeconds: t.defaultTypingSeconds ?? 1.5,
    }));
  };

  const confirmEnableAdvancedMode = () => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(MOMO_ADVANCED_NOTICE_KEY, "1");
    }
    updateActiveThread((t) => ({
      ...t,
      advancedMode: true,
      defaultTypingSeconds: t.defaultTypingSeconds ?? 1.5,
    }));
    setShowAdvancedNoticeModal(false);
  };

  const handleExportSingleImage = async () => {
    if (!activeThread || exportingImage) return;
    setExportingImage(true);
    try {
      const dataUrl = await renderMomoThreadToPngDataUrl(activeThread);
      setExportedImageUrl(dataUrl);
    } catch {
      alert("画像の作成に失敗しました。もう一度お試しください。");
    } finally {
      setExportingImage(false);
    }
  };

  const handleDownloadPng = () => {
    if (!exportedImageUrl || !activeThread) return;
    const a = document.createElement("a");
    a.href = exportedImageUrl;
    a.download = `momotalk_${activeThread.title || "talk"}.png`;
    a.click();
  };

  const handleCreateThread = () => {
    const next = createBlankMomoThread(threads.length + 1);
    setThreads((prev) => [next, ...prev]);
    setActiveThreadId(next.id);
    setActiveMessageId(null);
  };

  const handleDuplicateThread = () => {
    if (!activeThread) return;
    const copy: MomoThread = {
      ...JSON.parse(JSON.stringify(activeThread)),
      id: createUid("thread"),
      title: `${activeThread.title} (コピー)`,
      updatedAt: Date.now(),
    };
    setThreads((prev) => [copy, ...prev]);
    setActiveThreadId(copy.id);
  };

  const handleDeleteThread = (threadId: string) => {
    if (threads.length <= 1) {
      const fresh = createBlankMomoThread(1);
      setThreads([fresh]);
      setActiveThreadId(fresh.id);
      return;
    }
    const remaining = threads.filter((t) => t.id !== threadId);
    setThreads(remaining);
    if (activeThreadId === threadId) {
      setActiveThreadId(remaining[0].id);
    }
  };

  const handleExportThread = () => {
    if (!activeThread) return;
    const blob = new Blob([JSON.stringify(activeThread, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `momotalk_${activeThread.title || "thread"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list: MomoThread[] = Array.isArray(parsed) ? parsed : [parsed];
      const valid = list
        .filter((x) => x && Array.isArray(x.cast) && Array.isArray(x.messages))
        .map((x) => ({
          ...x,
          messages: x.messages.filter(
            (m) => (m.kind as string) !== "bond"
          ),
          id: createUid("thread"),
          updatedAt: Date.now(),
        }));
      if (valid.length === 0) {
        alert("有効なMomoTalk JSONが見つかりませんでした。");
        return;
      }
      setThreads((prev) => [...valid, ...prev]);
      setActiveThreadId(valid[0].id);
    } catch {
      alert("JSONファイルの読み込みに失敗しました。");
    }
  };

  const handleSetRightSender = (memberId: string) => {
    updateActiveThread((t) => {
      const target = t.cast.find((c) => c.id === memberId);
      const shouldShowAvatar = target ? !target.isSensei : true;
      return {
        ...t,
        defaultRightSpeakerId: memberId,
        showRightAvatar: shouldShowAvatar,
        cast: t.cast.map((c) =>
          c.id === memberId ? { ...c, defaultSide: "right" } : c
        ),
      };
    });
  };

  const handleAddCast = (member: MomoCastMember) => {
    updateActiveThread((t) => ({
      ...t,
      cast: [...t.cast, member],
    }));
    setQuickSpeakerId(member.id);
    setQuickSide(member.defaultSide);
  };

  const handleUpdateCastMember = (
    memberId: string,
    patch: Partial<MomoCastMember>
  ) => {
    updateActiveThread((t) => ({
      ...t,
      cast: t.cast.map((c) => (c.id === memberId ? { ...c, ...patch } : c)),
    }));
  };

  const handleRemoveCastMember = (memberId: string) => {
    if (!activeThread || activeThread.cast.length <= 1) {
      alert("最低1人のキャラクターが必要です。");
      return;
    }
    const fallback = activeThread.cast.find((c) => c.id !== memberId)!;
    updateActiveThread((t) => ({
      ...t,
      defaultRightSpeakerId:
        t.defaultRightSpeakerId === memberId
          ? fallback.id
          : t.defaultRightSpeakerId,
      cast: t.cast.filter((c) => c.id !== memberId),
      messages: t.messages.map((m) =>
        m.speakerId === memberId ? { ...m, speakerId: fallback.id } : m
      ),
    }));
  };

  const buildNewMessage = (
    kind: MomoMessageKind,
    speakerId: string,
    side: MomoSide,
    textSeed = ""
  ): MomoMessageItem => {
    const clean = textSeed.trim();
    if (kind === "choice") {
      return {
        id: createUid("msg"),
        kind: "choice",
        speakerId,
        side,
        bubbles: [],
        choices: clean
          ? clean.split("\n").filter(Boolean)
          : ["選択肢 1", "選択肢 2"],
        selectedChoiceIndex: 0,
      };
    }
    if (kind === "image") {
      return {
        id: createUid("msg"),
        kind: "image",
        speakerId,
        side,
        bubbles: [],
        imageUrl: "",
        imageCaption: clean || "",
      };
    }
    if (kind === "system") {
      return {
        id: createUid("msg"),
        kind: "system",
        speakerId,
        side,
        bubbles: [],
        systemText: clean || "既読",
      };
    }
    return {
      id: createUid("msg"),
      kind: "text",
      speakerId,
      side,
      bubbles: [clean || "新しいメッセージ"],
    };
  };

  const handleQuickAddMessage = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeThread) return;
    const spId = quickSpeakerId || activeThread.cast[0]?.id || "";
    const newMsg = buildNewMessage(quickKind, spId, quickSide, quickText);
    updateActiveThread((t) => ({
      ...t,
      messages: [...t.messages, newMsg],
    }));
    setQuickText("");
    setActiveMessageId(newMsg.id);
    setTimeout(() => {
      timelineEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }, 50);
  };

  const updateMessage = (msgId: string, patch: Partial<MomoMessageItem>) => {
    updateActiveThread((t) => ({
      ...t,
      messages: t.messages.map((m) => (m.id === msgId ? { ...m, ...patch } : m)),
    }));
  };

  const moveMessage = (index: number, delta: -1 | 1) => {
    updateActiveThread((t) => {
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= t.messages.length) return t;
      const copy = [...t.messages];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, item);
      return { ...t, messages: copy };
    });
  };

  const insertMessageBelow = (index: number) => {
    if (!activeThread) return;
    const prev = activeThread.messages[index];
    const nextSide: MomoSide = prev?.side === "left" ? "right" : "left";
    const matchingSpeaker =
      activeThread.cast.find((c) => c.defaultSide === nextSide) ||
      activeThread.cast[0];
    const created = buildNewMessage(
      "text",
      matchingSpeaker.id,
      nextSide,
      ""
    );
    updateActiveThread((t) => {
      const copy = [...t.messages];
      copy.splice(index + 1, 0, created);
      return { ...t, messages: copy };
    });
    setActiveMessageId(created.id);
  };

  const duplicateMessage = (index: number) => {
    if (!activeThread) return;
    const target = activeThread.messages[index];
    const cloned: MomoMessageItem = {
      ...JSON.parse(JSON.stringify(target)),
      id: createUid("msg"),
    };
    updateActiveThread((t) => {
      const copy = [...t.messages];
      copy.splice(index + 1, 0, cloned);
      return { ...t, messages: copy };
    });
    setActiveMessageId(cloned.id);
  };

  const deleteMessage = (msgId: string) => {
    updateActiveThread((t) => ({
      ...t,
      messages: t.messages.filter((m) => m.id !== msgId),
    }));
  };

  const handleUploadMessageImage = async (
    msgId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 640);
      updateMessage(msgId, { imageUrl: dataUrl });
    } catch {
      alert("画像の変換に失敗しました。");
    }
  };

  const handleUploadCastAvatar = async (
    memberId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 160);
      handleUpdateCastMember(memberId, { avatarUrl: dataUrl });
    } catch {
      alert("アイコン画像の読み込みに失敗しました。");
    }
  };

  const focusMessageInTimeline = (msgId: string) => {
    setActiveMessageId(msgId);
    setMobileTab("edit");
    setTimeout(() => {
      messageCardRefs.current[msgId]?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 40);
  };

  const existingStudentIds = new Set(
    activeThread?.cast.map((c) => c.studentId).filter((x): x is number => !!x) ||
      []
  );
  const hasSensei = Boolean(activeThread?.cast.some((c) => c.isSensei));

  const filteredStills = (stills || [])
    .filter((s) => {
      const q = stillQuery.trim();
      if (!q) return true;
      return includesHiragana(`${s.id} ${s.groupLabel} ${s.fileName}`, q);
    })
    .slice(0, 60);

  return (
    <div className="min-h-screen bg-[#e9eff6] text-slate-800 flex flex-col">
      <SchaleHeader
        activePage="momotalk"
        subTitle="ORIGINAL MOMOTALK STUDIO"
        extraRight={
          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={handleExportSingleImage}
              disabled={exportingImage}
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-[#0284c7] to-[#00aeef] hover:opacity-90 text-white text-[11px] sm:text-xs font-bold shadow-2xs transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {exportingImage ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Camera className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="sm:hidden">画像</span>
              <span className="hidden sm:inline">画像1枚にまとめる</span>
            </button>
            <button
              type="button"
              onClick={handleCreateThread}
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl bg-[#f58a9b] hover:bg-[#eb7689] text-white text-[11px] sm:text-xs font-bold shadow-2xs transition cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">新規</span>
              <span className="hidden sm:inline">新規トーク</span>
            </button>
            <button
              type="button"
              onClick={handleExportThread}
              title="現在のトークをJSON保存"
              className="inline-flex items-center gap-1 p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl border border-sky-200 bg-white hover:bg-sky-50 text-sky-800 text-xs font-bold transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">保存JSON</span>
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              title="JSONファイルを読み込む"
              className="inline-flex items-center gap-1 p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl border border-sky-200 bg-white hover:bg-sky-50 text-sky-800 text-xs font-bold transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">読込</span>
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportJson}
              className="hidden"
            />
          </div>
        }
      />

      {/* Mobile Tab Switcher */}
      <div className="lg:hidden bg-white border-b border-slate-200 px-2 py-1.5 flex items-center gap-1 sticky top-[86px] z-20 shadow-xs">
        {(
          [
            ["cast", "設定・キャスト", Users],
            ["edit", `編集 (${activeThread?.messages.length ?? 0})`, MessageCircle],
            ["preview", "プレビュー", Heart],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setMobileTab(id)}
            className={`flex-1 min-w-0 inline-flex items-center justify-center gap-1 px-1.5 py-2 rounded-xl text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
              mobileTab === id
                ? "bg-[#f58a9b] text-white shadow-2xs"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {activeThread && (
        <main className="max-w-[1480px] w-full mx-auto px-2.5 sm:px-5 py-3 sm:py-4 flex-1 grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)_410px] xl:grid-cols-[330px_minmax(0,1fr)_440px] gap-3 sm:gap-4 items-start">
          {/* LEFT WORKSPACE PANEL: Threads + Settings + Cast */}
          <aside
            className={`min-w-0 bg-white/95 rounded-2xl border-2 border-slate-300/90 shadow-md overflow-hidden ${
              mobileTab === "cast" ? "block" : "hidden lg:block"
            }`}
          >
            <div className="bg-gradient-to-r from-[#1e293b] to-[#334155] text-white px-4 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-black tracking-wide">
                <SlidersHorizontal className="w-3.5 h-3.5 text-sky-300" />
                <span>STEP 1 · キャスト ＆ 設定</span>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/15">
                {activeThread.cast.length}名参加
              </span>
            </div>

            <div className="p-3 sm:p-3.5 space-y-3.5 sm:space-y-4 bg-slate-50/70">
              {/* Saved Threads */}
              <section className="bg-white rounded-xl border border-slate-200/90 p-3 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                    <MessageCircle className="w-3.5 h-3.5 text-[#f58a9b]" />
                    制作中のトーク ({threads.length})
                  </h2>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleDuplicateThread}
                      title="現在のトークを複製"
                      className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateThread}
                      title="新しいトークを作成"
                      className="px-2 py-0.5 rounded-lg bg-pink-50 hover:bg-pink-100 text-[#d94d6a] text-[10.5px] font-bold cursor-pointer"
                    >
                      + 追加
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                  {threads.map((th) => {
                    const selected = th.id === activeThread.id;
                    return (
                      <div
                        key={th.id}
                        className={`group rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 transition ${
                          selected
                            ? "bg-pink-50/80 border-[#f58a9b] text-slate-900 shadow-2xs"
                            : "bg-slate-50/70 border-slate-200 hover:border-sky-300 text-slate-700"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveThreadId(th.id)}
                          className="flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <div className="text-xs font-bold truncate">
                            {th.title || "無題のトーク"}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {th.messages.length}メッセージ ・ {th.cast.length}名
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteThread(th.id)}
                          title="削除"
                          className="p-1 rounded hover:bg-rose-100 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Right-side Sender & Layout & Advanced Settings */}
              <section className="bg-white rounded-xl border border-slate-200/90 p-3 shadow-xs space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                  <Settings2 className="w-3.5 h-3.5 text-[#00aeef]" />
                  右側(発信側)・表示設計
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold text-slate-500 mb-1">
                    右側（発信側）のメイン話者
                  </label>
                  <select
                    value={activeThread.defaultRightSpeakerId}
                    onChange={(e) => handleSetRightSender(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
                  >
                    {activeThread.cast.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.subtitle ? `（${c.subtitle}）` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold text-slate-500 mb-1.5">
                    右側バブルの基本カラー
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      Object.entries(BUBBLE_THEME_META) as [
                        MomoBubbleTheme,
                        (typeof BUBBLE_THEME_META)[MomoBubbleTheme],
                      ][]
                    ).map(([key, meta]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          updateActiveThread((t) => ({
                            ...t,
                            rightBubbleTheme: key,
                          }))
                        }
                        className={`px-2 py-1.5 rounded-lg border text-[10.5px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
                          activeThread.rightBubbleTheme === key
                            ? "border-[#00aeef] bg-sky-50 text-sky-900 shadow-2xs"
                            : "border-slate-200 bg-white text-slate-600"
                        }`}
                      >
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${meta.previewDotClass}`}
                        />
                        <span className="truncate">{meta.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <label className="flex items-center justify-between text-[11px] font-bold text-slate-700 cursor-pointer">
                    <span>右側のアイコン・名前を表示</span>
                    <input
                      type="checkbox"
                      checked={activeThread.showRightAvatar}
                      onChange={(e) =>
                        updateActiveThread((t) => ({
                          ...t,
                          showRightAvatar: e.target.checked,
                        }))
                      }
                      className="accent-[#00aeef] w-4 h-4"
                    />
                  </label>
                  <label className="flex items-center justify-between text-[11px] font-bold text-slate-700 cursor-pointer">
                    <span>左側のアイコンを表示</span>
                    <input
                      type="checkbox"
                      checked={activeThread.showLeftAvatar}
                      onChange={(e) =>
                        updateActiveThread((t) => ({
                          ...t,
                          showLeftAvatar: e.target.checked,
                        }))
                      }
                      className="accent-[#00aeef] w-4 h-4"
                    />
                  </label>

                  {/* 高度な設定（入力中「...」自動進行演出） */}
                  <div className="pt-2 mt-1 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-1.5 text-[11px] font-black text-sky-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(activeThread.advancedMode)}
                          onChange={(e) =>
                            handleToggleAdvancedMode(e.target.checked)
                          }
                          className="accent-[#f58a9b] w-4 h-4"
                        />
                        <span>高度な設定（再生時「...」自動進行）</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowAdvancedNoticeModal(true)}
                        title="高度な設定の注意書きを見る"
                        className="text-slate-400 hover:text-[#00aeef] cursor-pointer"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {activeThread.advancedMode && (
                      <div className="rounded-xl bg-sky-50/80 border border-sky-200 p-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold text-slate-700">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-[#00aeef]" />
                            基本の「...」入力時間
                          </span>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={0.2}
                              max={30}
                              step={0.1}
                              value={activeThread.defaultTypingSeconds ?? 1.5}
                              onChange={(e) => {
                                const v = Math.max(
                                  0.2,
                                  Math.min(30, Number(e.target.value) || 1.5)
                                );
                                updateActiveThread((t) => ({
                                  ...t,
                                  defaultTypingSeconds: v,
                                }));
                              }}
                              className="w-14 px-1.5 py-0.5 rounded border border-sky-200 bg-white text-xs font-black text-right"
                            />
                            <span>秒</span>
                          </div>
                        </div>

                        <input
                          type="range"
                          min={0.3}
                          max={5.0}
                          step={0.1}
                          value={Math.min(
                            5.0,
                            activeThread.defaultTypingSeconds ?? 1.5
                          )}
                          onChange={(e) =>
                            updateActiveThread((t) => ({
                              ...t,
                              defaultTypingSeconds: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-[#00aeef] cursor-pointer"
                        />

                        <label className="flex items-center justify-between gap-2 text-[10.5px] font-bold text-slate-600 cursor-pointer pt-0.5">
                          <span>右側（発信側）も自動で進める</span>
                          <input
                            type="checkbox"
                            checked={Boolean(activeThread.autoAdvanceRightSide)}
                            onChange={(e) =>
                              updateActiveThread((t) => ({
                                ...t,
                                autoAdvanceRightSide: e.target.checked,
                              }))
                            }
                            className="accent-[#00aeef] w-3.5 h-3.5"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* Cast Manager */}
              <section className="bg-white rounded-xl border border-slate-200/90 p-3 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#00aeef]" />
                    登場キャラクター ({activeThread.cast.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowCastPicker(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#00aeef] hover:bg-[#0284c7] text-white text-[10.5px] font-bold shadow-2xs cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    キャスト追加
                  </button>
                </div>

                <div className="space-y-2">
                  {activeThread.cast.map((member) => {
                    const isEditing = editingCastId === member.id;
                    const isMainRight =
                      activeThread.defaultRightSpeakerId === member.id;
                    return (
                      <div
                        key={member.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          {member.avatarUrl ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={member.avatarUrl}
                              alt={member.name}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-full object-cover object-top bg-white border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-sky-500 text-white flex items-center justify-center text-[10px] font-black shrink-0">
                              {member.isSensei ? (
                                "先生"
                              ) : (
                                <User className="w-4 h-4" />
                              )}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <span className="text-xs font-black text-slate-800 truncate">
                                {member.name}
                              </span>
                              {isMainRight && (
                                <span className="px-1.5 py-0.2 rounded bg-sky-100 text-sky-700 text-[9px] font-black shrink-0">
                                  右側主役
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {member.subtitle || "所属未設定"}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateCastMember(member.id, {
                                  defaultSide:
                                    member.defaultSide === "left"
                                      ? "right"
                                      : "left",
                                })
                              }
                              title="既定の左右位置を切替"
                              className={`px-2 py-0.5 rounded-md text-[10px] font-black cursor-pointer transition ${
                                member.defaultSide === "right"
                                  ? "bg-[#4a90d9] text-white"
                                  : "bg-[#4c5b6f] text-white"
                              }`}
                            >
                              {member.defaultSide === "right" ? "右▶" : "◀左"}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingCastId(isEditing ? null : member.id)
                              }
                              className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-600 hover:border-sky-300 cursor-pointer"
                            >
                              編集
                            </button>
                          </div>
                        </div>

                        {isEditing && (
                          <div className="pt-2 border-t border-slate-200 space-y-2 text-[11px]">
                            <div className="grid grid-cols-2 gap-1.5">
                              <input
                                type="text"
                                value={member.name}
                                onChange={(e) =>
                                  handleUpdateCastMember(member.id, {
                                    name: e.target.value,
                                  })
                                }
                                placeholder="表示名"
                                className="px-2 py-1 rounded border border-slate-200 bg-white text-xs font-bold"
                              />
                              <input
                                type="text"
                                value={member.subtitle || ""}
                                onChange={(e) =>
                                  handleUpdateCastMember(member.id, {
                                    subtitle: e.target.value,
                                  })
                                }
                                placeholder="所属/メモ"
                                className="px-2 py-1 rounded border border-slate-200 bg-white text-xs"
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={member.avatarUrl || ""}
                                onChange={(e) =>
                                  handleUpdateCastMember(member.id, {
                                    avatarUrl: e.target.value || undefined,
                                  })
                                }
                                placeholder="アイコン画像URL"
                                className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-200 bg-white text-[11px]"
                              />
                              <label className="px-2 py-1 rounded border border-sky-200 bg-white hover:bg-sky-50 text-sky-700 font-bold cursor-pointer shrink-0">
                                画像
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) =>
                                    handleUploadCastAvatar(member.id, e)
                                  }
                                  className="hidden"
                                />
                              </label>
                            </div>
                            <div className="flex items-center justify-between pt-0.5">
                              <button
                                type="button"
                                onClick={() => handleSetRightSender(member.id)}
                                className="text-[10.5px] font-bold text-[#00aeef] hover:underline cursor-pointer"
                              >
                                このキャラを右側(発信側)に設定
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemoveCastMember(member.id)
                                }
                                className="text-[10.5px] font-bold text-rose-500 hover:underline cursor-pointer"
                              >
                                削除
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          </aside>

          {/* CENTER WORKSPACE PANEL: Message Timeline Designer + Quick Composer */}
          <section
            className={`min-w-0 bg-white/95 rounded-2xl border-2 border-sky-300/90 shadow-md overflow-hidden flex flex-col ${
              mobileTab === "edit" ? "flex" : "hidden lg:flex"
            }`}
          >
            <div className="bg-gradient-to-r from-[#0284c7] to-[#00aeef] text-white px-4 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-black tracking-wide">
                <MessageCircle className="w-3.5 h-3.5" />
                <span>STEP 2 · タイムライン ＆ セリフ構成</span>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20">
                全 {activeThread.messages.length} 件
              </span>
            </div>

            <div className="p-2.5 sm:p-3.5 space-y-3 sm:space-y-3.5 bg-slate-100/75 flex-1">
              {/* Thread Header Bar */}
              <div className="bg-white rounded-xl border border-sky-200/90 p-3 shadow-xs space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 mb-0.5">
                      トークタイトル（上部ピンクバーに表示）
                    </label>
                    <input
                      type="text"
                      value={activeThread.title}
                      onChange={(e) =>
                        updateActiveThread((t) => ({
                          ...t,
                          title: e.target.value,
                        }))
                      }
                      placeholder="タイトルを入力..."
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white text-xs font-black text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#f58a9b]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 mb-0.5">
                      サブタイトル / 補足（任意）
                    </label>
                    <input
                      type="text"
                      value={activeThread.subTitle || ""}
                      onChange={(e) =>
                        updateActiveThread((t) => ({
                          ...t,
                          subTitle: e.target.value,
                        }))
                      }
                      placeholder="例：放課後の対策委員会ルーム"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#f58a9b]"
                    />
                  </div>
                </div>
              </div>

              {/* Messages Timeline */}
              <div className="space-y-3">
                {activeThread.messages.map((msg, idx) => {
                  const isRight = msg.side === "right";
                  const isSystem = msg.kind === "system";
                  const isSelected = activeMessageId === msg.id;

                  const cardFrameClass = isSystem
                    ? "border-2 border-dashed border-slate-300 bg-white/90 mx-0 sm:mx-8 shadow-2xs"
                    : isRight
                      ? "border-y border-l border-sky-200 border-r-4 border-r-[#4a90d9] bg-gradient-to-l from-sky-50/60 to-white ml-0 sm:ml-6 shadow-sm"
                      : "border-y border-r border-slate-200 border-l-4 border-l-[#4c5b6f] bg-white mr-0 sm:mr-6 shadow-sm";

                  return (
                    <div
                      key={msg.id}
                      ref={(el) => {
                        messageCardRefs.current[msg.id] = el;
                      }}
                      onClick={() => setActiveMessageId(msg.id)}
                      className={`rounded-xl p-2.5 sm:p-3 transition space-y-2.5 ${cardFrameClass} ${
                        isSelected ? "ring-2 ring-[#00aeef]" : ""
                      }`}
                    >
                      {/* Card Top Controls: Side Toggle + Speaker + Kind + Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 pb-2 border-b border-slate-100">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="text-[10px] font-black text-slate-400 px-1.5 py-0.5 rounded bg-slate-100 shrink-0">
                            #{idx + 1}
                          </span>

                          {!isSystem && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateMessage(msg.id, {
                                  side: isRight ? "left" : "right",
                                });
                              }}
                              title="表示位置（左=受信 / 右=発信）を切替"
                              className={`px-2 sm:px-2.5 py-1 rounded-lg text-[11px] font-black transition cursor-pointer shrink-0 shadow-2xs ${
                                isRight
                                  ? "bg-[#4a90d9] text-white"
                                  : "bg-[#4c5b6f] text-white"
                              }`}
                            >
                              <span className="sm:hidden">
                                {isRight ? "発信 ▶" : "◀ 受信"}
                              </span>
                              <span className="hidden sm:inline">
                                {isRight ? "右側（発信）▶" : "◀ 左側（受信）"}
                              </span>
                            </button>
                          )}

                          {!isSystem && (
                            <select
                              value={msg.speakerId}
                              onChange={(e) =>
                                updateMessage(msg.id, {
                                  speakerId: e.target.value,
                                })
                              }
                              className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 max-w-[130px] sm:max-w-[160px] min-w-0"
                            >
                              {activeThread.cast.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          )}

                          <select
                            value={msg.kind}
                            onChange={(e) => {
                              const nextKind = e.target
                                .value as MomoMessageKind;
                              const patch: Partial<MomoMessageItem> = {
                                kind: nextKind,
                              };
                              if (
                                nextKind === "text" &&
                                (!msg.bubbles || msg.bubbles.length === 0)
                              ) {
                                patch.bubbles = [
                                  msg.systemText ||
                                    msg.choices?.[0] ||
                                    "メッセージ",
                                ];
                              } else if (
                                nextKind === "choice" &&
                                (!msg.choices || msg.choices.length === 0)
                              ) {
                                patch.choices = ["選択肢 1", "選択肢 2"];
                                patch.selectedChoiceIndex = 0;
                              } else if (
                                nextKind === "system" &&
                                !msg.systemText
                              ) {
                                patch.systemText = "既読";
                              }
                              updateMessage(msg.id, patch);
                            }}
                            className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-600"
                          >
                            {KIND_LABELS.map((kl) => (
                              <option key={kl.value} value={kl.value}>
                                {kl.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              moveMessage(idx, -1);
                            }}
                            disabled={idx === 0}
                            title="上へ"
                            className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30 text-slate-500 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              moveMessage(idx, 1);
                            }}
                            disabled={idx === activeThread.messages.length - 1}
                            title="下へ"
                            className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30 text-slate-500 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              insertMessageBelow(idx);
                            }}
                            title="直下にメッセージを挿入"
                            className="p-1.5 rounded-lg hover:bg-sky-50 text-[#00aeef] cursor-pointer"
                          >
                            <PlusCircle className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              duplicateMessage(idx);
                            }}
                            title="複製"
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteMessage(msg.id);
                            }}
                            title="削除"
                            className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Card Body by Kind */}
                      {msg.kind === "text" && (
                        <div className="space-y-1.5">
                          {(msg.bubbles?.length ? msg.bubbles : [""]).map(
                            (bText, bIdx) => (
                              <div
                                key={bIdx}
                                className="flex items-start gap-1.5"
                              >
                                <textarea
                                  rows={Math.min(
                                    4,
                                    Math.max(1, bText.split("\n").length)
                                  )}
                                  value={bText}
                                  onChange={(e) => {
                                    const nextBubbles = [...msg.bubbles];
                                    nextBubbles[bIdx] = e.target.value;
                                    updateMessage(msg.id, {
                                      bubbles: nextBubbles,
                                    });
                                  }}
                                  placeholder={`吹き出し ${bIdx + 1}...`}
                                  className="flex-1 min-w-0 px-3 py-2 sm:py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm sm:text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00aeef] resize-y"
                                />
                                {msg.bubbles.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateMessage(msg.id, {
                                        bubbles: msg.bubbles.filter(
                                          (_, i) => i !== bIdx
                                        ),
                                      })
                                    }
                                    className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateMessage(msg.id, {
                                  bubbles: [...(msg.bubbles || []), ""],
                                })
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00aeef] hover:underline cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              連続バブルを追加
                            </button>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {activeThread.advancedMode &&
                                (!isRight ||
                                  activeThread.autoAdvanceRightSide) && (
                                  <label
                                    title="この発言前に「〇〇...」を表示する秒数"
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-[10.5px] font-bold text-sky-900"
                                  >
                                    <Clock className="w-3 h-3 text-[#00aeef]" />
                                    <span>入力中:</span>
                                    <input
                                      type="number"
                                      min={0.2}
                                      max={30}
                                      step={0.1}
                                      value={msg.typingSeconds ?? ""}
                                      onChange={(e) => {
                                        const raw = e.target.value;
                                        updateMessage(msg.id, {
                                          typingSeconds:
                                            raw === ""
                                              ? undefined
                                              : Math.max(
                                                  0.2,
                                                  Math.min(30, Number(raw))
                                                ),
                                        });
                                      }}
                                      placeholder={String(
                                        activeThread.defaultTypingSeconds ?? 1.5
                                      )}
                                      className="w-11 px-1 py-0.2 rounded border border-sky-200 bg-white text-[10.5px] text-right font-black"
                                    />
                                    <span>秒</span>
                                  </label>
                                )}

                              <input
                                type="text"
                                value={msg.timestamp || ""}
                                onChange={(e) =>
                                  updateMessage(msg.id, {
                                    timestamp: e.target.value || undefined,
                                  })
                                }
                                placeholder="時刻/既読（例 14:32）"
                                className="w-28 px-2 py-0.5 rounded border border-slate-200 bg-slate-50 text-[10.5px]"
                              />
                              <select
                                value={msg.bubbleThemeOverride || "auto"}
                                onChange={(e) =>
                                  updateMessage(msg.id, {
                                    bubbleThemeOverride: e.target.value as
                                      | "auto"
                                      | MomoBubbleTheme,
                                  })
                                }
                                className="px-2 py-0.5 rounded border border-slate-200 bg-slate-50 text-[10.5px] font-semibold"
                              >
                                <option value="auto">色: 自動</option>
                                {(
                                  Object.entries(BUBBLE_THEME_META) as [
                                    MomoBubbleTheme,
                                    (typeof BUBBLE_THEME_META)[MomoBubbleTheme],
                                  ][]
                                ).map(([k, m]) => (
                                  <option key={k} value={k}>
                                    色: {m.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </div>
                      )}

                      {msg.kind === "choice" && (
                        <div className="space-y-1.5 bg-pink-50/40 rounded-xl p-2.5 border border-pink-100">
                          <div className="text-[10.5px] font-bold text-slate-500">
                            選択肢テキスト（チェックした項目がハイライト表示されます）
                          </div>
                          {(msg.choices || []).map((opt, cIdx) => (
                            <div
                              key={cIdx}
                              className="flex items-center gap-1.5"
                            >
                              <input
                                type="radio"
                                name={`choice-${msg.id}`}
                                checked={msg.selectedChoiceIndex === cIdx}
                                onChange={() =>
                                  updateMessage(msg.id, {
                                    selectedChoiceIndex: cIdx,
                                  })
                                }
                                title="選択済みにする"
                                className="accent-[#00aeef] cursor-pointer"
                              />
                              <input
                                type="text"
                                value={opt}
                                onChange={(e) => {
                                  const next = [...(msg.choices || [])];
                                  next[cIdx] = e.target.value;
                                  updateMessage(msg.id, { choices: next });
                                }}
                                placeholder={`選択肢 ${cIdx + 1}`}
                                className="flex-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs"
                              />
                              {(msg.choices?.length || 0) > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateMessage(msg.id, {
                                      choices: (msg.choices || []).filter(
                                        (_, i) => i !== cIdx
                                      ),
                                    })
                                  }
                                  className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                          <div className="flex items-center gap-3 pt-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateMessage(msg.id, {
                                  choices: [
                                    ...(msg.choices || []),
                                    "新しい選択肢",
                                  ],
                                })
                              }
                              className="text-[11px] font-bold text-[#00aeef] hover:underline cursor-pointer"
                            >
                              + 選択肢を追加
                            </button>
                            {msg.selectedChoiceIndex !== undefined && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateMessage(msg.id, {
                                    selectedChoiceIndex: undefined,
                                  })
                                }
                                className="text-[10.5px] text-slate-400 hover:text-slate-600 cursor-pointer"
                              >
                                未選択に戻す
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {msg.kind === "image" && (
                        <div className="space-y-2 bg-slate-50/70 rounded-xl p-2.5 border border-slate-200">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="text"
                              value={msg.imageUrl || ""}
                              onChange={(e) =>
                                updateMessage(msg.id, {
                                  imageUrl: e.target.value,
                                })
                              }
                              placeholder="画像URLを入力..."
                              className="flex-1 min-w-[160px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs"
                            />
                            <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-sky-700 text-[11px] font-bold cursor-pointer">
                              <ImagePlus className="w-3.5 h-3.5" />
                              アップロード
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) =>
                                  handleUploadMessageImage(msg.id, e)
                                }
                                className="hidden"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => setStillTargetMsgId(msg.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-pink-200 bg-white hover:bg-pink-50 text-[#d94d6a] text-[11px] font-bold cursor-pointer"
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                              公式スチルから選ぶ
                            </button>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={msg.imageCaption || ""}
                              onChange={(e) =>
                                updateMessage(msg.id, {
                                  imageCaption: e.target.value,
                                })
                              }
                              placeholder="キャプション / メモ（任意）"
                              className="flex-1 min-w-[150px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs"
                            />
                            {activeThread.advancedMode &&
                              (!isRight ||
                                activeThread.autoAdvanceRightSide) && (
                                <label className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-[10.5px] font-bold text-sky-900">
                                  <Clock className="w-3 h-3 text-[#00aeef]" />
                                  <span>入力中:</span>
                                  <input
                                    type="number"
                                    min={0.2}
                                    max={30}
                                    step={0.1}
                                    value={msg.typingSeconds ?? ""}
                                    onChange={(e) => {
                                      const raw = e.target.value;
                                      updateMessage(msg.id, {
                                        typingSeconds:
                                          raw === ""
                                            ? undefined
                                            : Math.max(
                                                0.2,
                                                Math.min(30, Number(raw))
                                              ),
                                      });
                                    }}
                                    placeholder={String(
                                      activeThread.defaultTypingSeconds ?? 1.5
                                    )}
                                    className="w-11 px-1 py-0.2 rounded border border-sky-200 bg-white text-[10.5px] text-right font-black"
                                  />
                                  <span>秒</span>
                                </label>
                              )}
                          </div>
                        </div>
                      )}

                      {msg.kind === "system" && (
                        <input
                          type="text"
                          value={msg.systemText || ""}
                          onChange={(e) =>
                            updateMessage(msg.id, {
                              systemText: e.target.value,
                            })
                          }
                          placeholder="例：既読 / 15分後 / 放課後のやりとり"
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 text-center"
                        />
                      )}
                    </div>
                  );
                })}
                <div ref={timelineEndRef} />
              </div>

              {/* Bottom Quick Composer Bar */}
              <form
                onSubmit={handleQuickAddMessage}
                className="sticky bottom-2 sm:bottom-3 bg-white/95 backdrop-blur-xs rounded-2xl border-2 border-[#00aeef] p-2.5 sm:p-3 shadow-xl space-y-2"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={quickSpeakerId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setQuickSpeakerId(nextId);
                      const found = activeThread.cast.find(
                        (c) => c.id === nextId
                      );
                      if (found) setQuickSide(found.defaultSide);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 max-w-[140px] sm:max-w-none min-w-0"
                  >
                    {activeThread.cast.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      setQuickSide((s) => (s === "left" ? "right" : "left"))
                    }
                    className={`px-2 sm:px-2.5 py-1 rounded-lg text-[11px] font-black transition cursor-pointer shrink-0 ${
                      quickSide === "right"
                        ? "bg-[#4a90d9] text-white"
                        : "bg-[#4c5b6f] text-white"
                    }`}
                  >
                    <span className="sm:hidden">
                      {quickSide === "right" ? "発信 ▶" : "◀ 受信"}
                    </span>
                    <span className="hidden sm:inline">
                      {quickSide === "right" ? "右側（発信）▶" : "◀ 左側（受信）"}
                    </span>
                  </button>

                  <select
                    value={quickKind}
                    onChange={(e) =>
                      setQuickKind(e.target.value as MomoMessageKind)
                    }
                    className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-700"
                  >
                    {KIND_LABELS.map((kl) => (
                      <option key={kl.value} value={kl.value}>
                        {kl.label}
                      </option>
                    ))}
                  </select>

                  <span className="text-[10px] text-slate-400 ml-auto hidden sm:inline">
                    Ctrl + Enter で追加
                  </span>
                </div>

                <div className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    value={quickText}
                    onChange={(e) => setQuickText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        handleQuickAddMessage();
                      }
                    }}
                    placeholder={
                      quickKind === "choice"
                        ? "選択肢を改行区切りで入力..."
                        : quickKind === "system"
                          ? "区切りやシステム表示を入力..."
                          : "メッセージを入力してタイムラインに追加..."
                    }
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm sm:text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00aeef] resize-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-xl bg-[#00aeef] hover:bg-[#0284c7] text-white text-xs font-black shadow-xs transition shrink-0 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    追加
                  </button>
                </div>
              </form>
            </div>
          </section>

          {/* RIGHT WORKSPACE PANEL: Live Authentic MomoTalk Preview Dock */}
          <aside
            className={`min-w-0 lg:sticky lg:top-[70px] bg-white/95 rounded-2xl border-2 border-pink-300/90 shadow-md p-2 sm:p-2.5 space-y-2 ${
              mobileTab === "preview" ? "block" : "hidden lg:block"
            }`}
          >
            <div className="flex items-center justify-between px-1.5 text-[11px] font-black text-slate-700">
              <span className="flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5 text-[#f58a9b] fill-[#f58a9b]" />
                STEP 3 · MomoTalk 実機プレビュー
              </span>
              {activeThread.advancedMode && (
                <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold">
                  入力中演出 ON ({activeThread.defaultTypingSeconds ?? 1.5}秒)
                </span>
              )}
            </div>

            <MomoPreviewPane
              thread={activeThread}
              activeMessageId={activeMessageId}
              onSelectMessage={focusMessageInTimeline}
              onSelectChoicePreview={(msgId, choiceIdx) =>
                updateMessage(msgId, { selectedChoiceIndex: choiceIdx })
              }
              onExportImage={handleExportSingleImage}
              exportingImage={exportingImage}
            />
          </aside>
        </main>
      )}

      {/* First-time Caution Modal for Advanced Settings */}
      {showAdvancedNoticeModal && (
        <div
          onClick={() => setShowAdvancedNoticeModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border-2 border-amber-300 shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 bg-gradient-to-r from-amber-500 to-orange-500 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-black">
                <AlertTriangle className="w-4 h-4" />
                <span>高度な設定についての注意書き</span>
              </div>
              <button
                type="button"
                onClick={() => setShowAdvancedNoticeModal(false)}
                className="p-1 rounded-lg bg-white/20 hover:bg-white/30 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs text-slate-700 leading-relaxed">
              <p className="font-bold text-slate-900">
                「再生」モード時の挙動が、実際のブルアカ（MomoTalk）に近い自動演出に切り替わります：
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
                <li>
                  左側（生徒側）のメッセージは、指定した秒数だけ
                  <strong className="text-slate-800">「〇〇…」の入力中表示</strong>
                  が出てから自動的に送信・進行します。
                </li>
                <li>
                  右側（先生・発信側）のメッセージや「選択肢」に到達すると一時停止し、画面をタッチ／選択することで次の会話へ進みます（設定で右側も自動進行にできます）。
                </li>
                <li>
                  入力中演出の待ち時間は、基本設定（秒）に加えて各メッセージカードごとに個別の秒数を指定できます。また再生中に入力中表示をタップすると待ち時間をスキップできます。
                </li>
              </ul>
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdvancedNoticeModal(false)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  キャンセル
                </button>
                <button
                  type="button"
                  onClick={confirmEnableAdvancedMode}
                  className="px-4 py-1.5 rounded-xl bg-[#00aeef] hover:bg-[#0284c7] text-white text-xs font-black shadow-2xs cursor-pointer"
                >
                  確認して高度な設定をオンにする
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Single-Image PNG Export Modal */}
      {exportedImageUrl && activeThread && (
        <div
          onClick={() => setExportedImageUrl(null)}
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-2xl border border-sky-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-4 py-3 bg-gradient-to-r from-[#0284c7] to-[#00aeef] text-white flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-black">
                <Camera className="w-4 h-4" />
                <span>会話全体を1枚のPNG画像にまとめました</span>
              </div>
              <button
                type="button"
                onClick={() => setExportedImageUrl(null)}
                className="p-1 rounded-lg bg-white/20 hover:bg-white/30 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 bg-slate-100 flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={exportedImageUrl}
                alt="Exported MomoTalk"
                className="max-w-full h-auto rounded-xl border border-slate-300 shadow-md bg-white"
              />
            </div>

            <div className="px-4 py-3 bg-white border-t border-slate-200 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                全 {activeThread.messages.length} メッセージを高解像度PNG出力
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setExportedImageUrl(null)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  閉じる
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#f58a9b] hover:bg-[#eb7689] text-white text-xs font-black shadow-2xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  PNG画像をダウンロード
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cast Picker Modal */}
      {showCastPicker && activeThread && (
        <MomoCastPickerModal
          existingStudentIds={existingStudentIds}
          hasSensei={hasSensei}
          onAddCast={handleAddCast}
          onClose={() => setShowCastPicker(false)}
        />
      )}

      {/* Lazy Still Picker Modal */}
      {stillTargetMsgId && (
        <div
          onClick={() => setStillTargetMsgId(null)}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white rounded-2xl border border-sky-200 shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
          >
            <div className="px-4 py-3 bg-gradient-to-r from-[#00aeef] to-[#0284c7] text-white flex items-center justify-between">
              <div className="text-xs font-black flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4" />
                公式スチル・1枚絵CGから選択
              </div>
              <button
                type="button"
                onClick={() => setStillTargetMsgId(null)}
                className="p-1 rounded-lg bg-white/20 hover:bg-white/30 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-slate-100">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={stillQuery}
                  onChange={(e) => setStillQuery(e.target.value)}
                  placeholder="ストーリー章名やファイル名で検索..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {stillsLoading ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  スチル一覧を読み込み中...
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {filteredStills.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        updateMessage(stillTargetMsgId, {
                          imageUrl: toR2AssetUrl(s.url),
                        });
                        setStillTargetMsgId(null);
                      }}
                      className="rounded-xl border border-slate-200 hover:border-[#00aeef] overflow-hidden bg-slate-50 text-left transition cursor-pointer group"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getFastThumbUrl(s.url, 300, 70)}
                        alt={s.id}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const r2Full = toR2AssetUrl(s.url);
                          if (e.currentTarget.src !== r2Full) {
                            e.currentTarget.src = r2Full;
                          }
                        }}
                        className="w-full h-24 object-cover bg-slate-200 group-hover:scale-105 transition"
                      />
                      <div className="p-1.5">
                        <div className="text-[10px] font-bold text-slate-700 truncate">
                          {s.groupLabel}
                        </div>
                        <div className="text-[9px] text-slate-400 truncate">
                          {s.id}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

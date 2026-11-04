"use client";

import React, { useState } from "react";
import {
  StoryDatabase,
  StoryEpisode,
  StoryBlock,
  StoryCategory,
  CharacterPreset,
  AssetItem,
  ChoiceOption,
  MomoTalkItem,
} from "@/types/story";
import { StudentAvatar } from "@/components/MomoTalkView";
import {
  compressJsonToGzipBlob,
  fetchAndParseGzipJson,
} from "@/lib/gzipClient";
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  Upload,
  Download,
  FileText,
  Music,
  Volume2,
  Image as ImageIcon,
  MessageSquare,
  GitBranch,
  Users,
  FolderOpen,
  X,
  Check,
  Sparkles,
  Heart,
  CloudUpload,
  CloudDownload,
} from "lucide-react";

interface StoryEditorProps {
  db: StoryDatabase;
  initialEpisodeId?: string | null;
  onSaveDb: (updatedDb: StoryDatabase, savedEpisodeId?: string) => Promise<void>;
  onDbLoaded?: (db: StoryDatabase) => void;
  onClose: () => void;
}

function uid(prefix = "id"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function StoryEditorModal({
  db,
  initialEpisodeId,
  onSaveDb,
  onDbLoaded,
  onClose,
}: StoryEditorProps) {
  const [activeTab, setActiveTab] = useState<
    "episode" | "official" | "characters" | "assets" | "json"
  >("episode");

  // 公式データワンクリックインポート用ステート
  const [officialCatalog, setOfficialCatalog] = useState<{
    available: boolean;
    students?: Array<{
      charId: number;
      name: string;
      affiliation: string;
      bondCount: number;
    }>;
    mainChapters?: Array<{
      partTitle: string;
      volumeTitle: string;
      chapterTitle: string;
      modeType: number;
      subType: number;
      volumeId: number;
      chapterId: number;
      episodeCount: number;
    }>;
    miniVolumes?: Array<{
      volumeId: number;
      title: string;
      episodeCount: number;
    }>;
    groupVolumes?: Array<{
      volumeId: number;
      title: string;
      episodeCount: number;
    }>;
    eventVolumes?: Array<{
      eventId: number;
      title: string;
      episodeCount: number;
    }>;
  } | null>(null);
  const [studentSearch, setStudentSearch] = useState("");
  const [eventSearch, setEventSearch] = useState("");
  const [showOnlyMissing, setShowOnlyMissing] = useState(false);
  const [epFilterText, setEpFilterText] = useState("");
  const [epFilterCat, setEpFilterCat] = useState<StoryCategory | "all">("all");
  const [charSearch, setCharSearch] = useState("");
  const [importingOfficial, setImportingOfficial] = useState(false);

  // Supabase クラウド同期
  const [cloudStatus, setCloudStatus] = useState<{
    configured: boolean;
    exists: boolean;
    updatedAt?: string;
    size?: number;
    error?: string;
  } | null>(null);
  const [cloudBusy, setCloudBusy] = useState<"push" | "pull" | null>(null);
  const [cloudMsg, setCloudMsg] = useState<string | null>(null);

  const [characters, setCharacters] = useState<CharacterPreset[]>(db.characters);
  const [assets, setAssets] = useState<AssetItem[]>(db.assets);
  const [episodes, setEpisodes] = useState<StoryEpisode[]>(db.episodes);
  const [passcode, setPasscode] = useState<string>(db.passcode || "");

  React.useEffect(() => {
    if (activeTab === "official" && !officialCatalog) {
      fetch("/api/official-import", {
        headers: { "x-passcode": passcode },
      })
        .then((r) => r.json())
        .then((data) => setOfficialCatalog(data))
        .catch(() => setOfficialCatalog({ available: false }));
    }
  }, [activeTab, officialCatalog, passcode]);

  const refreshCloudStatus = React.useCallback(async () => {
    try {
      const res = await fetch("/api/cloud-sync", {
        cache: "no-store",
        headers: { "x-passcode": passcode },
      });
      const data = await res.json();
      setCloudStatus(data);
    } catch {
      setCloudStatus({
        configured: false,
        exists: false,
        error: "クラウドの状態を取得できませんでした。",
      });
    }
  }, [passcode]);

  React.useEffect(() => {
    if (activeTab === "json") {
      void refreshCloudStatus();
    }
  }, [activeTab, refreshCloudStatus]);

  const handleImportOfficialItem = async (
    payload:
      | { kind: "student"; charId: number; label: string }
      | {
          kind: "main";
          partTitle: string;
          volumeTitle: string;
          chapterTitle: string;
          modeType: number;
          subType: number;
          volumeId: number;
          chapterId: number;
          label: string;
        }
      | { kind: "mini"; volumeId: number; label: string }
      | { kind: "group"; volumeId: number; label: string }
      | { kind: "event"; eventId: number; label: string }
  ) => {
    setImportingOfficial(true);
    try {
      const res = await fetch("/api/official-import", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-passcode": passcode,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.ok && data.db) {
        setCharacters(data.db.characters);
        setEpisodes(data.db.episodes);
        await onSaveDb(data.db);
        showToast(`「${payload.label}」(${data.addedCount}話) を取り込みました！`);
      } else {
        alert(data.error || "インポートに失敗しました");
      }
    } finally {
      setImportingOfficial(false);
    }
  };

  const [selectedEpId, setSelectedEpId] = useState<string>(
    initialEpisodeId || db.episodes[0]?.id || ""
  );

  const currentEp = episodes.find((e) => e.id === selectedEpId) || null;

  const [bulkText, setBulkText] = useState("");
  const [showBulkModal, setShowBulkModal] = useState(false);

  const [jsonInput, setJsonInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const updateCurrentEpisode = (updater: (ep: StoryEpisode) => StoryEpisode) => {
    setEpisodes((prev) =>
      prev.map((ep) =>
        ep.id === selectedEpId
          ? updater({ ...ep, updatedAt: new Date().toISOString() })
          : ep
      )
    );
  };

  const handleCreateEpisode = () => {
    const newEp: StoryEpisode = {
      id: uid("ep"),
      category: "bond",
      volume: "エリカ",
      chapter: "絆ストーリー",
      episodeNumber: `第${episodes.length + 1}話`,
      title: "新しい絆エピソード",
      summary: "",
      updatedAt: new Date().toISOString(),
      blocks: [
        {
          id: uid("momo"),
          type: "momotalk",
          studentName: "エリカ",
          avatarUrl: "/assets/avatars/erika.png",
          statusMessage: "また一緒に行こうね",
          showBondButton: true,
          bondButtonLabel: "エリカの絆ストーリーへ",
          messages: [
            {
              id: uid("mm"),
              role: "student",
              speaker: "エリカ",
              bubbles: ["やっほ、先生"],
            },
            {
              id: uid("mm"),
              role: "sensei",
              options: [{ id: uid("opt"), text: "こんにちは", replies: [] }],
            },
          ],
        },
        {
          id: uid("b"),
          type: "dialogue",
          speaker: "エリカ",
          affiliation: "帰宅部",
          text: "ここから絆ストーリー本編のセリフを入力します。",
        },
      ],
    };
    setEpisodes((prev) => [...prev, newEp]);
    setSelectedEpId(newEp.id);
    showToast("新しいエピソードを作成しました");
  };

  const handleDeleteEpisode = (epId: string) => {
    if (!confirm("このエピソードを削除してもよろしいですか？")) return;
    const next = episodes.filter((e) => e.id !== epId);
    setEpisodes(next);
    if (selectedEpId === epId) {
      setSelectedEpId(next[0]?.id || "");
    }
  };

  const handleAddBlock = (type: StoryBlock["type"]) => {
    if (!currentEp) return;
    let newBlock: StoryBlock;
    if (type === "dialogue") {
      const lastDialogue = [...currentEp.blocks]
        .reverse()
        .find((b) => b.type === "dialogue") as
        | Extract<StoryBlock, { type: "dialogue" }>
        | undefined;
      newBlock = {
        id: uid("b"),
        type: "dialogue",
        speaker: lastDialogue?.speaker || "シロコ",
        affiliation: lastDialogue ? lastDialogue.affiliation : "対策委員会",
        text: "",
      };
    } else if (type === "momotalk") {
      const preset =
        characters.find((c) => c.speaker === currentEp.volume) ||
        characters.find((c) => c.speaker !== "???") ||
        characters[0];
      const stName = preset?.speaker || "エリカ";
      newBlock = {
        id: uid("momo"),
        type: "momotalk",
        studentName: stName,
        avatarUrl: preset?.avatarUrl || "",
        statusMessage: preset?.statusMessage || "",
        showBondButton: true,
        bondButtonLabel: `${stName}の絆ストーリーへ`,
        messages: [
          {
            id: uid("mm"),
            role: "student",
            speaker: stName,
            bubbles: ["先生、今ちょっといいかな？"],
          },
          {
            id: uid("mm"),
            role: "sensei",
            options: [
              {
                id: uid("mopt"),
                text: "どうしたの？",
                replies: [],
              },
            ],
          },
        ],
      };
    } else if (type === "choice") {
      newBlock = {
        id: uid("b"),
        type: "choice",
        prompt: "Reply",
        options: [
          {
            id: uid("opt"),
            label: "選択肢 1",
            blocks: [
              {
                id: uid("b"),
                type: "dialogue",
                speaker: "シロコ",
                affiliation: "対策委員会",
                text: "選択肢1を選んだときのセリフ",
              },
            ],
          },
          {
            id: uid("opt"),
            label: "選択肢 2",
            blocks: [
              {
                id: uid("b"),
                type: "dialogue",
                speaker: "シロコ",
                affiliation: "対策委員会",
                text: "選択肢2を選んだときのセリフ",
              },
            ],
          },
        ],
      };
    } else if (type === "bgm") {
      newBlock = {
        id: uid("b"),
        type: "bgm",
        title: "Midsummer cat",
        src: "",
        duration: "2:18",
      };
    } else if (type === "se") {
      newBlock = {
        id: uid("b"),
        type: "se",
        title: "ratchet",
        src: "",
      };
    } else {
      newBlock = {
        id: uid("b"),
        type: "image",
        src: "",
        alt: "スチル画像",
      };
    }

    updateCurrentEpisode((ep) => ({
      ...ep,
      blocks: [...ep.blocks, newBlock],
    }));
  };

  const moveBlock = (idx: number, dir: -1 | 1) => {
    if (!currentEp) return;
    const target = idx + dir;
    if (target < 0 || target >= currentEp.blocks.length) return;
    const copy = [...currentEp.blocks];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    updateCurrentEpisode((ep) => ({ ...ep, blocks: copy }));
  };

  const removeBlock = (idx: number) => {
    if (!currentEp) return;
    updateCurrentEpisode((ep) => ({
      ...ep,
      blocks: ep.blocks.filter((_, i) => i !== idx),
    }));
  };

  const updateBlock = (idx: number, updated: StoryBlock) => {
    if (!currentEp) return;
    updateCurrentEpisode((ep) => ({
      ...ep,
      blocks: ep.blocks.map((b, i) => (i === idx ? updated : b)),
    }));
  };

  const handleBulkParse = () => {
    if (!currentEp || !bulkText.trim()) return;
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const parsedBlocks: StoryBlock[] = [];

    for (const line of lines) {
      if (/^BGM[:：]\s*(.+)$/i.test(line)) {
        const title = line.replace(/^BGM[:：]\s*/i, "").trim();
        parsedBlocks.push({ id: uid("b"), type: "bgm", title, src: "", duration: "2:00" });
        continue;
      }
      if (/^(SE|Sound effect)[:：]\s*(.+)$/i.test(line)) {
        const title = line.replace(/^(SE|Sound effect)[:：]\s*/i, "").trim();
        parsedBlocks.push({ id: uid("b"), type: "se", title, src: "" });
        continue;
      }

      const colonMatch = line.match(/^([^:：🔥「]+?)(?:[（(]([^）)]+)[）)])?\s*[:：]\s*(.+)$/);
      const bracketMatch = line.match(/^([^「（(]+?)(?:[（(]([^）)]+)[）)])?\s*「(.+)」$/);

      const m = colonMatch || bracketMatch;
      if (m) {
        const speakerName = m[1].trim();
        const explicitAff = m[2]?.trim();
        const text = m[3].trim();
        const preset = characters.find((c) => c.speaker === speakerName);
        parsedBlocks.push({
          id: uid("b"),
          type: "dialogue",
          speaker: speakerName,
          affiliation:
            explicitAff !== undefined ? explicitAff : preset?.affiliation || "",
          text,
        });
      } else {
        const prev = parsedBlocks[parsedBlocks.length - 1];
        const fallbackSpeaker = prev?.type === "dialogue" ? prev.speaker : "???";
        const fallbackAff = prev?.type === "dialogue" ? prev.affiliation : "";
        parsedBlocks.push({
          id: uid("b"),
          type: "dialogue",
          speaker: fallbackSpeaker,
          affiliation: fallbackAff,
          text: line,
        });
      }
    }

    updateCurrentEpisode((ep) => ({
      ...ep,
      blocks: [...ep.blocks, ...parsedBlocks],
    }));
    setBulkText("");
    setShowBulkModal(false);
    showToast(`${parsedBlocks.length} 個のブロックを一括追加しました！`);
  };

  const handleFileUpload = async (
    file: File,
    kind: "bgm" | "se" | "image" | "avatar",
    onUploaded: (src: string, fileName: string) => void
  ) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("kind", kind);
    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: { "x-passcode": passcode },
        body: formData,
      });
      const data = await res.json();
      if (data.ok && data.src) {
        onUploaded(data.src, data.fileName);
        showToast(`アップロード完了: ${data.fileName}`);
      } else {
        alert(data.error || "アップロードに失敗しました");
      }
    } catch {
      alert("ファイルアップロード中にエラーが発生しました");
    }
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      await onSaveDb(
        {
          passcode,
          characters,
          assets,
          episodes,
        },
        selectedEpId
      );
      showToast("変更をサーバー（stories.json）に保存しました！");
    } finally {
      setSaving(false);
    }
  };

  const handleExportJson = () => {
    const fullDb: StoryDatabase = { passcode, characters, assets, episodes };
    const blob = new Blob([JSON.stringify(fullDb, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ba-stories-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = () => {
    if (!jsonInput.trim()) return;
    try {
      const parsed = JSON.parse(jsonInput);
      if (Array.isArray(parsed.episodes)) {
        if (parsed.characters) setCharacters(parsed.characters);
        if (parsed.assets) setAssets(parsed.assets);
        setEpisodes(parsed.episodes);
        setSelectedEpId(parsed.episodes[0]?.id || "");
        showToast(
          `全データ（${parsed.episodes.length}話）を読み込みました！「保存」を押すと確定します。`
        );
      } else if (parsed.blocks && Array.isArray(parsed.blocks)) {
        const ep: StoryEpisode = {
          id: parsed.id || uid("ep"),
          category: parsed.category || "main",
          volume: parsed.volume || "Vol.1",
          chapter: parsed.chapter || "第1章",
          episodeNumber: parsed.episodeNumber || "第1話",
          title: parsed.title || "インポートされたエピソード",
          summary: parsed.summary || "",
          updatedAt: new Date().toISOString(),
          blocks: parsed.blocks,
        };
        setEpisodes((prev) => [...prev, ep]);
        setSelectedEpId(ep.id);
        showToast(`エピソード「${ep.title}」を取り込みました！`);
      } else {
        alert("JSONの形式が正しくありません（episodes配列またはblocks配列が必要です）。");
      }
      setJsonInput("");
    } catch {
      alert("JSONの解析に失敗しました。構文を確認してください。");
    }
  };

  const handleCloudPush = async () => {
    setCloudBusy("push");
    setCloudMsg(null);
    try {
      const updatedDb: StoryDatabase = { passcode, characters, assets, episodes };
      // 1. 署名付きアップロードURLを取得してブラウザから直接Supabase StorageへPUT（4.5MB制限対策）
      const res = await fetch("/api/cloud-sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-passcode": passcode,
        },
        body: JSON.stringify({
          action: "get-upload-url",
          passcode,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.signedUploadUrl) {
        setCloudMsg(data?.error || "クラウドへの保存準備に失敗しました。");
        return;
      }

      const gzBlob = await compressJsonToGzipBlob(updatedDb);
      const putRes = await fetch(data.signedUploadUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/gzip" },
        body: gzBlob,
      });

      if (!putRes.ok) {
        setCloudMsg("クラウドへのアップロードに失敗しました。");
        return;
      }

      // ローカル開発環境の場合はローカルファイルも同期
      await fetch("/api/stories?action=sync-from-cloud", {
        method: "POST",
        headers: { "x-passcode": passcode },
      }).catch(() => {});

      onDbLoaded?.(updatedDb);
      const sizeMb = (gzBlob.size / 1048576).toFixed(2);
      setCloudMsg(`クラウドへ保存しました（gzip ${sizeMb} MB）`);
      await refreshCloudStatus();
    } catch {
      setCloudMsg("クラウドへの保存中にエラーが発生しました。");
    } finally {
      setCloudBusy(null);
    }
  };

  const handleCloudPull = async () => {
    if (
      !confirm(
        "クラウドのデータをこの端末へダウンロードします。現在のローカルデータは stories.json.bak に退避されます。続行しますか？"
      )
    ) {
      return;
    }
    setCloudBusy("pull");
    setCloudMsg(null);
    try {
      const res = await fetch("/api/cloud-sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-passcode": passcode,
        },
        body: JSON.stringify({ action: "pull" }),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.signedUrl) {
        const pulledDb = await fetchAndParseGzipJson<StoryDatabase>(
          data.signedUrl
        );
        setCharacters(pulledDb.characters || []);
        setAssets(pulledDb.assets || []);
        setEpisodes(pulledDb.episodes || []);
        setPasscode(pulledDb.passcode || "");
        setSelectedEpId(pulledDb.episodes?.[0]?.id || "");
        onDbLoaded?.(pulledDb);
        setCloudMsg(
          `クラウドから復元しました（${(pulledDb.episodes || []).length}話 / ${(pulledDb.characters || []).length}人）`
        );
        await refreshCloudStatus();
      } else {
        setCloudMsg(data.error || "クラウドからの復元に失敗しました。");
      }
    } catch {
      setCloudMsg("クラウドからの復元中にエラーが発生しました。");
    } finally {
      setCloudBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white w-full max-w-6xl h-[92vh] rounded-xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* ヘッダー */}
        <div className="bg-[#1e293b] text-white px-5 py-3.5 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <span className="bg-sky-500 text-white text-xs font-bold px-2.5 py-1 rounded">
              STORY EDITOR
            </span>
            <h2 className="font-bold text-base sm:text-lg">
              ストーリー＆MomoTalk・アセット管理エディタ
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            {statusMsg && (
              <span className="text-xs bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 px-3 py-1 rounded-full flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> {statusMsg}
              </span>
            )}
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={saving}
              className="bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-white font-bold text-sm px-4 py-1.5 rounded-lg flex items-center gap-1.5 shadow transition-colors"
            >
              <Save className="w-4 h-4" />
              {saving ? "保存中..." : "保存して反映"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-300 hover:text-white p-1.5 rounded-lg hover:bg-slate-800"
              title="閉じる"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* タブバー */}
        <div className="bg-slate-100 border-b border-slate-200 px-5 flex items-center gap-2 overflow-x-auto flex-shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("episode")}
            className={`px-4 py-2.5 text-sm font-bold border-b-2 flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === "episode"
                ? "border-sky-600 text-sky-700 bg-white"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <FileText className="w-4 h-4" /> ストーリー編集 ({episodes.length}話)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("official")}
            className={`px-4 py-2.5 text-sm font-bold border-b-2 flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === "official"
                ? "border-pink-500 text-pink-600 bg-white"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <Sparkles className="w-4 h-4 text-pink-500" /> 公式データからワンクリック追加
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("characters")}
            className={`px-4 py-2.5 text-sm font-bold border-b-2 flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === "characters"
                ? "border-sky-600 text-sky-700 bg-white"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <Users className="w-4 h-4" /> 生徒アイコン・部活プリセット ({characters.length}人)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("assets")}
            className={`px-4 py-2.5 text-sm font-bold border-b-2 flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === "assets"
                ? "border-sky-600 text-sky-700 bg-white"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <FolderOpen className="w-4 h-4" /> BGM・SE・画像アセット紐付け ({assets.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("json")}
            className={`px-4 py-2.5 text-sm font-bold border-b-2 flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === "json"
                ? "border-sky-600 text-sky-700 bg-white"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <Download className="w-4 h-4" /> JSON一括入出力 ＆ パスコード設定
          </button>
        </div>

        {/* メインボディ */}
        <div className="flex-1 overflow-hidden flex">
          {activeTab === "episode" && (
            <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
              {/* 左サイド：エピソード一覧 */}
              <div className="w-full md:w-72 border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50 flex flex-col flex-shrink-0">
                <div className="p-3 border-b border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500 uppercase">
                      エピソード一覧 ({episodes.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleCreateEpisode}
                      className="bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold px-2.5 py-1 rounded flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> 新規作成
                    </button>
                  </div>
                  <div className="flex gap-1.5">
                    <select
                      value={epFilterCat}
                      onChange={(e) =>
                        setEpFilterCat(e.target.value as StoryCategory | "all")
                      }
                      className="border border-slate-300 rounded px-1.5 py-1 text-xs bg-white font-bold text-slate-700"
                    >
                      <option value="all">全カテゴリ</option>
                      <option value="main">メイン</option>
                      <option value="event">イベント</option>
                      <option value="bond">絆ストーリー</option>
                      <option value="mini">ミニストーリー</option>
                      <option value="group">グループストーリー</option>
                    </select>
                    <input
                      type="text"
                      value={epFilterText}
                      onChange={(e) => setEpFilterText(e.target.value)}
                      placeholder="タイトル・生徒名検索..."
                      className="flex-1 min-w-0 border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                    />
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto divide-y divide-slate-200/70 max-h-40 md:max-h-none">
                  {episodes
                    .filter((ep) => {
                      if (epFilterCat !== "all" && ep.category !== epFilterCat)
                        return false;
                      if (!epFilterText.trim()) return true;
                      const q = epFilterText.trim().toLowerCase();
                      return (
                        ep.title.toLowerCase().includes(q) ||
                        ep.volume.toLowerCase().includes(q) ||
                        ep.chapter.toLowerCase().includes(q) ||
                        ep.episodeNumber.toLowerCase().includes(q)
                      );
                    })
                    .slice(0, 150)
                    .map((ep) => (
                      <div
                        key={ep.id}
                        onClick={() => setSelectedEpId(ep.id)}
                        className={`p-3 cursor-pointer transition-colors flex items-start justify-between gap-2 ${
                          ep.id === selectedEpId
                            ? "bg-sky-50 border-l-4 border-sky-600"
                            : "hover:bg-slate-100"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] text-slate-500 truncate">
                            {ep.part ? `${ep.part} / ` : ""}
                            {ep.volume} / {ep.episodeNumber}
                          </div>
                          <div className="text-sm font-bold text-slate-800 truncate">
                            {ep.title}
                          </div>
                        </div>
                        {episodes.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteEpisode(ep.id);
                            }}
                            className="text-slate-400 hover:text-red-500 p-1"
                            title="削除"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                </div>
              </div>

              {/* 右メイン：選択中エピソードのブロック編集 */}
              {currentEp ? (
                <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 bg-white">
                  {/* エピソード基本メタ情報 */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        カテゴリー
                      </label>
                      <select
                        value={currentEp.category}
                        onChange={(e) =>
                          updateCurrentEpisode((ep) => ({
                            ...ep,
                            category: e.target.value as StoryCategory,
                          }))
                        }
                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white"
                      >
                        <option value="main">メイン</option>
                        <option value="event">イベント</option>
                        <option value="bond">絆ストーリー</option>
                        <option value="mini">ミニストーリー</option>
                        <option value="group">グループストーリー</option>
                      </select>
                    </div>
                    {currentEp.category === "main" && (
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">
                          部（メイン階層）
                        </label>
                        <select
                          value={currentEp.part || "第1部"}
                          onChange={(e) =>
                            updateCurrentEpisode((ep) => ({
                              ...ep,
                              part: e.target.value,
                            }))
                          }
                          className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white"
                        >
                          <option value="第1部">第1部</option>
                          <option value="最終編">最終編</option>
                          <option value="第2部">第2部</option>
                        </select>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        編・イベント・生徒・部活名
                      </label>
                      <input
                        type="text"
                        value={currentEp.volume}
                        onChange={(e) =>
                          updateCurrentEpisode((ep) => ({ ...ep, volume: e.target.value }))
                        }
                        placeholder="例: Vol.1 対策委員会編 / エリカ"
                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        章名（任意）
                      </label>
                      <input
                        type="text"
                        value={currentEp.chapter}
                        onChange={(e) =>
                          updateCurrentEpisode((ep) => ({ ...ep, chapter: e.target.value }))
                        }
                        placeholder="例: 1章 対策委員会の奇妙な一日"
                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        話数表記
                      </label>
                      <input
                        type="text"
                        value={currentEp.episodeNumber}
                        onChange={(e) =>
                          updateCurrentEpisode((ep) => ({
                            ...ep,
                            episodeNumber: e.target.value,
                          }))
                        }
                        placeholder="例: 第1話"
                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        サブタイトル
                      </label>
                      <input
                        type="text"
                        value={currentEp.title}
                        onChange={(e) =>
                          updateCurrentEpisode((ep) => ({ ...ep, title: e.target.value }))
                        }
                        placeholder="例: エリカとのお買い物"
                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-bold"
                      />
                    </div>
                  </div>

                  {/* 一括コピペ追加バー */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div className="text-sm font-bold text-slate-700">
                      タイムラインブロック ({currentEp.blocks.length})
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowBulkModal(!showBulkModal)}
                      className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      テキスト一括コピペ変換で追加
                    </button>
                  </div>

                  {showBulkModal && (
                    <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-4 space-y-2.5">
                      <div className="text-xs text-indigo-900 font-medium leading-relaxed">
                        💡 <b>時短コピペ入力</b>：以下のような形式で複数行貼り付けると、一気に吹き出しブロックへ変換します。<br />
                        <code className="bg-white px-1.5 py-0.5 rounded border text-[11px]">
                          シロコ：あ、生きてた。
                        </code>{" "}
                        または{" "}
                        <code className="bg-white px-1.5 py-0.5 rounded border text-[11px]">
                          BGM: Midsummer cat
                        </code>
                      </div>
                      <textarea
                        rows={5}
                        value={bulkText}
                        onChange={(e) => setBulkText(e.target.value)}
                        placeholder={`???：……ん。\nBGM: Midsummer cat\nシロコ：あ、生きてた。`}
                        className="w-full border border-indigo-300 rounded-lg p-2.5 text-sm bg-white"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowBulkModal(false)}
                          className="text-xs text-slate-600 px-3 py-1.5"
                        >
                          キャンセル
                        </button>
                        <button
                          type="button"
                          onClick={handleBulkParse}
                          className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-4 py-1.5 rounded-lg"
                        >
                          ブロックに変換して末尾に追加
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 各ブロックの編集カード一覧 */}
                  <div className="space-y-4">
                    {currentEp.blocks.map((block, idx) => (
                      <div
                        key={block.id}
                        className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/60 hover:bg-slate-50 transition-colors"
                      >
                        <div className="flex items-center justify-between mb-2.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono text-slate-400">
                              #{idx + 1}
                            </span>
                            {block.type === "momotalk" && (
                              <span className="bg-[#f58a9b] text-white text-[11px] font-bold px-2.5 py-0.5 rounded flex items-center gap-1">
                                <Heart className="w-3 h-3 fill-current" /> MomoTalk パート
                              </span>
                            )}
                            {block.type === "dialogue" && (
                              <span className="bg-slate-700 text-white text-[11px] font-bold px-2 py-0.5 rounded flex items-center gap-1">
                                <MessageSquare className="w-3 h-3" /> セリフ
                              </span>
                            )}
                            {block.type === "choice" && (
                              <span className="bg-sky-600 text-white text-[11px] font-bold px-2 py-0.5 rounded flex items-center gap-1">
                                <GitBranch className="w-3 h-3" /> Reply 選択肢（分岐）
                              </span>
                            )}
                            {block.type === "bgm" && (
                              <span className="bg-amber-600 text-white text-[11px] font-bold px-2 py-0.5 rounded flex items-center gap-1">
                                <Music className="w-3 h-3" /> BGM
                              </span>
                            )}
                            {block.type === "se" && (
                              <span className="bg-emerald-600 text-white text-[11px] font-bold px-2 py-0.5 rounded flex items-center gap-1">
                                <Volume2 className="w-3 h-3" /> SE (効果音)
                              </span>
                            )}
                            {block.type === "image" && (
                              <span className="bg-purple-600 text-white text-[11px] font-bold px-2 py-0.5 rounded flex items-center gap-1">
                                <ImageIcon className="w-3 h-3" /> スチル・背景画像
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveBlock(idx, -1)}
                              disabled={idx === 0}
                              className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                              title="上へ移動"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveBlock(idx, 1)}
                              disabled={idx === currentEp.blocks.length - 1}
                              className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                              title="下へ移動"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeBlock(idx)}
                              className="p-1 text-slate-400 hover:text-red-600 ml-1"
                              title="このブロックを削除"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* MomoTalk ブロックの専用編集UI */}
                        {block.type === "momotalk" && (
                          <div className="bg-[#fff5f7] border border-[#f5b5c0] rounded-xl p-3.5 space-y-3">
                            {/* トーク相手の生徒設定 */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center bg-white p-3 rounded-lg border border-pink-200">
                              <div>
                                <label className="block text-[11px] font-bold text-pink-800 mb-0.5">
                                  トーク相手の生徒名
                                </label>
                                <div className="flex gap-1.5">
                                  <select
                                    value=""
                                    onChange={(e) => {
                                      const c = characters.find(
                                        (ch) => ch.id === e.target.value
                                      );
                                      if (c) {
                                        updateBlock(idx, {
                                          ...block,
                                          studentName: c.speaker,
                                          avatarUrl: c.avatarUrl || block.avatarUrl,
                                          statusMessage:
                                            c.statusMessage || block.statusMessage,
                                          bondButtonLabel: `${c.speaker}の絆ストーリーへ`,
                                        });
                                      }
                                    }}
                                    className="border border-slate-300 rounded px-1.5 py-1 text-xs bg-slate-50"
                                  >
                                    <option value="">▼選択</option>
                                    {characters.map((c) => (
                                      <option key={c.id} value={c.id}>
                                        {c.speaker}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="text"
                                    value={block.studentName}
                                    onChange={(e) =>
                                      updateBlock(idx, {
                                        ...block,
                                        studentName: e.target.value,
                                      })
                                    }
                                    className="w-full border border-slate-300 rounded px-2 py-1 text-sm font-bold"
                                  />
                                </div>
                              </div>

                              <div>
                                <label className="block text-[11px] font-bold text-pink-800 mb-0.5">
                                  一言ステータス（一覧表示用）
                                </label>
                                <input
                                  type="text"
                                  value={block.statusMessage || ""}
                                  onChange={(e) =>
                                    updateBlock(idx, {
                                      ...block,
                                      statusMessage: e.target.value,
                                    })
                                  }
                                  placeholder="例: また一緒に行こうね"
                                  className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-bold text-pink-800 mb-0.5">
                                  末尾の「絆ストーリーへ」ピンク枠
                                </label>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={block.showBondButton !== false}
                                    onChange={(e) =>
                                      updateBlock(idx, {
                                        ...block,
                                        showBondButton: e.target.checked,
                                      })
                                    }
                                  />
                                  <input
                                    type="text"
                                    value={
                                      block.bondButtonLabel ??
                                      `${block.studentName}の絆ストーリーへ`
                                    }
                                    onChange={(e) =>
                                      updateBlock(idx, {
                                        ...block,
                                        bondButtonLabel: e.target.value,
                                      })
                                    }
                                    className="w-full border border-slate-300 rounded px-2 py-1 text-xs"
                                  />
                                </div>
                              </div>
                            </div>

                            {/* MomoTalk 内のメッセージ一覧 */}
                            <div className="space-y-2.5">
                              {block.messages.map((msgItem, mIdx) => (
                                <div
                                  key={msgItem.id}
                                  className={`p-3 rounded-lg border ${
                                    msgItem.role === "student"
                                      ? "bg-white border-slate-200"
                                      : "bg-sky-50/70 border-sky-200"
                                  }`}
                                >
                                  <div className="flex items-center justify-between mb-2">
                                    <span
                                      className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                                        msgItem.role === "student"
                                          ? "bg-[#4c5b6f] text-white"
                                          : "bg-[#4a90d9] text-white"
                                      }`}
                                    >
                                      {msgItem.role === "student"
                                        ? `💬 生徒の発言 (${msgItem.speaker})`
                                        : "🟦 先生の返信（右側・青吹き出し）"}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextMsgs = block.messages.filter(
                                          (_, i) => i !== mIdx
                                        );
                                        updateBlock(idx, {
                                          ...block,
                                          messages: nextMsgs,
                                        });
                                      }}
                                      className="text-slate-400 hover:text-red-500 p-0.5"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>

                                  {msgItem.role === "student" ? (
                                    <div className="space-y-1.5">
                                      <div className="flex items-center gap-2">
                                        <span className="text-xs text-slate-500">
                                          発言者名:
                                        </span>
                                        <input
                                          type="text"
                                          value={msgItem.speaker}
                                          onChange={(e) => {
                                            const nextMsgs: MomoTalkItem[] =
                                              block.messages.map((m, i) =>
                                                i === mIdx && m.role === "student"
                                                  ? { ...m, speaker: e.target.value }
                                                  : m
                                              );
                                            updateBlock(idx, {
                                              ...block,
                                              messages: nextMsgs,
                                            });
                                          }}
                                          className="border border-slate-300 rounded px-2 py-0.5 text-xs font-bold w-36"
                                        />
                                        <span className="text-[11px] text-slate-400">
                                          ※改行すると連続吹き出し（2個目以降はアイコン省略）になります
                                        </span>
                                      </div>
                                      <textarea
                                        rows={Math.max(2, msgItem.bubbles.length)}
                                        value={msgItem.bubbles.join("\n")}
                                        onChange={(e) => {
                                          const bubbles = e.target.value.split(/\r?\n/);
                                          const nextMsgs: MomoTalkItem[] =
                                            block.messages.map((m, i) =>
                                              i === mIdx && m.role === "student"
                                                ? { ...m, bubbles }
                                                : m
                                            );
                                          updateBlock(idx, {
                                            ...block,
                                            messages: nextMsgs,
                                          });
                                        }}
                                        placeholder={`1つ目の吹き出し\n2つ目の連続吹き出し`}
                                        className="w-full border border-slate-300 rounded p-2 text-xs"
                                      />
                                    </div>
                                  ) : (
                                    <div className="space-y-2">
                                      {msgItem.options.map((opt, optIdx) => (
                                        <div
                                          key={opt.id}
                                          className="bg-white border border-sky-200 rounded p-2.5 space-y-2"
                                        >
                                          <div className="flex items-center gap-2">
                                            <span className="text-[11px] font-bold text-sky-700">
                                              返信案 {optIdx + 1}:
                                            </span>
                                            <input
                                              type="text"
                                              value={opt.text}
                                              onChange={(e) => {
                                                const nextOpts = msgItem.options.map(
                                                  (o, oi) =>
                                                    oi === optIdx
                                                      ? { ...o, text: e.target.value }
                                                      : o
                                                );
                                                const nextMsgs: MomoTalkItem[] =
                                                  block.messages.map((m, i) =>
                                                    i === mIdx && m.role === "sensei"
                                                      ? { ...m, options: nextOpts }
                                                      : m
                                                  );
                                                updateBlock(idx, {
                                                  ...block,
                                                  messages: nextMsgs,
                                                });
                                              }}
                                              placeholder="先生の青い吹き出しテキスト（例: こんにちは）"
                                              className="flex-1 border border-slate-300 rounded px-2.5 py-1 text-xs font-bold"
                                            />
                                            {msgItem.options.length > 1 && (
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  const nextOpts =
                                                    msgItem.options.filter(
                                                      (_, oi) => oi !== optIdx
                                                    );
                                                  const nextMsgs: MomoTalkItem[] =
                                                    block.messages.map((m, i) =>
                                                      i === mIdx && m.role === "sensei"
                                                        ? { ...m, options: nextOpts }
                                                        : m
                                                    );
                                                  updateBlock(idx, {
                                                    ...block,
                                                    messages: nextMsgs,
                                                  });
                                                }}
                                                className="text-slate-400 hover:text-red-500"
                                              >
                                                <Trash2 className="w-3.5 h-3.5" />
                                              </button>
                                            )}
                                          </div>

                                          {/* この返信案を選んだ直後の生徒の分岐リアクション（任意） */}
                                          <div className="pl-3 border-l-2 border-sky-200 space-y-1">
                                            <label className="block text-[11px] text-slate-500">
                                              この返信を選んだ直後の生徒の反応（任意・改行で連続吹き出し）:
                                            </label>
                                            <textarea
                                              rows={2}
                                              value={
                                                opt.replies?.[0]?.bubbles.join("\n") || ""
                                              }
                                              onChange={(e) => {
                                                const val = e.target.value;
                                                const nextReplies = val.trim()
                                                  ? [
                                                      {
                                                        id:
                                                          opt.replies?.[0]?.id ||
                                                          uid("rep"),
                                                        role: "student" as const,
                                                        speaker: block.studentName,
                                                        bubbles: val.split(/\r?\n/),
                                                      },
                                                    ]
                                                  : [];
                                                const nextOpts = msgItem.options.map(
                                                  (o, oi) =>
                                                    oi === optIdx
                                                      ? { ...o, replies: nextReplies }
                                                      : o
                                                );
                                                const nextMsgs: MomoTalkItem[] =
                                                  block.messages.map((m, i) =>
                                                    i === mIdx && m.role === "sensei"
                                                      ? { ...m, options: nextOpts }
                                                      : m
                                                  );
                                                updateBlock(idx, {
                                                  ...block,
                                                  messages: nextMsgs,
                                                });
                                              }}
                                              placeholder="分岐がない場合は空欄のままでOK"
                                              className="w-full border border-slate-200 rounded p-1.5 text-xs bg-slate-50"
                                            />
                                          </div>
                                        </div>
                                      ))}

                                      <button
                                        type="button"
                                        onClick={() => {
                                          const nextOpts = [
                                            ...msgItem.options,
                                            {
                                              id: uid("mopt"),
                                              text: "もう一つの返信選択肢",
                                              replies: [],
                                            },
                                          ];
                                          const nextMsgs: MomoTalkItem[] =
                                            block.messages.map((m, i) =>
                                              i === mIdx && m.role === "sensei"
                                                ? { ...m, options: nextOpts }
                                                : m
                                            );
                                          updateBlock(idx, {
                                            ...block,
                                            messages: nextMsgs,
                                          });
                                        }}
                                        className="text-xs text-sky-700 font-bold flex items-center gap-1"
                                      >
                                        <Plus className="w-3.5 h-3.5" /> 先生の返信選択肢（2択目）を追加
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>

                            {/* MomoTalk内にメッセージを追加するボタン */}
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const nextMsgs: MomoTalkItem[] = [
                                    ...block.messages,
                                    {
                                      id: uid("mm"),
                                      role: "student",
                                      speaker: block.studentName,
                                      bubbles: [""],
                                    },
                                  ];
                                  updateBlock(idx, { ...block, messages: nextMsgs });
                                }}
                                className="bg-[#4c5b6f] hover:bg-[#3d4959] text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1"
                              >
                                <Plus className="w-3.5 h-3.5" /> 生徒のメッセージを追加
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextMsgs: MomoTalkItem[] = [
                                    ...block.messages,
                                    {
                                      id: uid("mm"),
                                      role: "sensei",
                                      options: [
                                        { id: uid("mopt"), text: "", replies: [] },
                                      ],
                                    },
                                  ];
                                  updateBlock(idx, { ...block, messages: nextMsgs });
                                }}
                                className="bg-[#4a90d9] hover:bg-[#3a7ec4] text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1"
                              >
                                <Plus className="w-3.5 h-3.5" /> 先生の返信（青吹き出し）を追加
                              </button>
                            </div>
                          </div>
                        )}

                        {block.type === "dialogue" && (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value=""
                                onChange={(e) => {
                                  const preset = characters.find(
                                    (c) => c.id === e.target.value
                                  );
                                  if (preset) {
                                    updateBlock(idx, {
                                      ...block,
                                      speaker: preset.speaker,
                                      affiliation: preset.affiliation,
                                    });
                                  }
                                }}
                                className="border border-slate-300 rounded px-2 py-1 text-xs bg-white text-slate-700"
                              >
                                <option value="">▼ 登録キャラから自動入力...</option>
                                {characters.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.speaker} {c.affiliation ? `（${c.affiliation}）` : ""}
                                  </option>
                                ))}
                              </select>

                              <input
                                type="text"
                                value={block.speaker}
                                onChange={(e) =>
                                  updateBlock(idx, { ...block, speaker: e.target.value })
                                }
                                placeholder="名前 (例: シロコ / ???)"
                                className="border border-slate-300 rounded px-2.5 py-1 text-sm font-bold w-40 bg-white"
                              />
                              <input
                                type="text"
                                value={block.affiliation || ""}
                                onChange={(e) =>
                                  updateBlock(idx, {
                                    ...block,
                                    affiliation: e.target.value,
                                  })
                                }
                                placeholder="所属・部活名 (例: 対策委員会)"
                                className="border border-slate-300 rounded px-2.5 py-1 text-sm text-[#00188f] font-semibold w-48 bg-white"
                              />
                            </div>
                            <textarea
                              rows={2}
                              value={block.text}
                              onChange={(e) =>
                                updateBlock(idx, { ...block, text: e.target.value })
                              }
                              placeholder="セリフ本文を入力..."
                              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                            />
                          </div>
                        )}

                        {block.type === "bgm" && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label className="block text-[11px] text-slate-500 mb-0.5">
                                BGM名（表示名）
                              </label>
                              <input
                                type="text"
                                value={block.title}
                                onChange={(e) =>
                                  updateBlock(idx, { ...block, title: e.target.value })
                                }
                                placeholder="例: Midsummer cat"
                                className="w-full border border-slate-300 rounded px-2.5 py-1 text-sm bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-slate-500 mb-0.5">
                                表示時間（任意）
                              </label>
                              <input
                                type="text"
                                value={block.duration || ""}
                                onChange={(e) =>
                                  updateBlock(idx, { ...block, duration: e.target.value })
                                }
                                placeholder="例: 2:18"
                                className="w-full border border-slate-300 rounded px-2.5 py-1 text-sm bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-slate-500 mb-0.5">
                                音声URL/パス（空欄でも枠表示OK）
                              </label>
                              <div className="flex gap-1">
                                <input
                                  type="text"
                                  value={block.src || ""}
                                  onChange={(e) =>
                                    updateBlock(idx, { ...block, src: e.target.value })
                                  }
                                  placeholder="後からアセットタブで一括紐付け可"
                                  className="w-full border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                                />
                                <label className="bg-slate-200 hover:bg-slate-300 text-slate-700 px-2 py-1 rounded text-xs cursor-pointer flex items-center flex-shrink-0">
                                  <Upload className="w-3.5 h-3.5" />
                                  <input
                                    type="file"
                                    accept="audio/*"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) {
                                        handleFileUpload(f, "bgm", (src) => {
                                          updateBlock(idx, { ...block, src });
                                        });
                                      }
                                    }}
                                  />
                                </label>
                              </div>
                            </div>
                          </div>
                        )}

                        {block.type === "se" && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] text-slate-500 mb-0.5">
                                効果音名（Sound effect: 〇〇）
                              </label>
                              <input
                                type="text"
                                value={block.title}
                                onChange={(e) =>
                                  updateBlock(idx, { ...block, title: e.target.value })
                                }
                                placeholder="例: ratchet / bird"
                                className="w-full border border-slate-300 rounded px-2.5 py-1 text-sm bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-slate-500 mb-0.5">
                                音声URL/パス（空欄でもボタン表示OK）
                              </label>
                              <div className="flex gap-1">
                                <input
                                  type="text"
                                  value={block.src || ""}
                                  onChange={(e) =>
                                    updateBlock(idx, { ...block, src: e.target.value })
                                  }
                                  placeholder="後から紐付け可"
                                  className="w-full border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                                />
                                <label className="bg-slate-200 hover:bg-slate-300 text-slate-700 px-2 py-1 rounded text-xs cursor-pointer flex items-center flex-shrink-0">
                                  <Upload className="w-3.5 h-3.5" />
                                  <input
                                    type="file"
                                    accept="audio/*"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) {
                                        handleFileUpload(f, "se", (src) => {
                                          updateBlock(idx, { ...block, src });
                                        });
                                      }
                                    }}
                                  />
                                </label>
                              </div>
                            </div>
                          </div>
                        )}

                        {block.type === "image" && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                            <div>
                              <label className="block text-[11px] text-slate-500 mb-0.5">
                                画像パス / URL
                              </label>
                              <div className="flex gap-1.5">
                                <input
                                  type="text"
                                  value={block.src}
                                  onChange={(e) =>
                                    updateBlock(idx, { ...block, src: e.target.value })
                                  }
                                  placeholder="/assets/stills/..."
                                  className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs bg-white"
                                />
                                <label className="bg-sky-600 hover:bg-sky-500 text-white px-2.5 py-1 rounded text-xs font-bold cursor-pointer flex items-center gap-1 flex-shrink-0">
                                  <Upload className="w-3.5 h-3.5" /> 画像選択
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) {
                                        handleFileUpload(f, "image", (src) => {
                                          updateBlock(idx, { ...block, src });
                                        });
                                      }
                                    }}
                                  />
                                </label>
                              </div>
                            </div>
                            <div>
                              <label className="block text-[11px] text-slate-500 mb-0.5">
                                説明・タイトル（任意）
                              </label>
                              <input
                                type="text"
                                value={block.alt || ""}
                                onChange={(e) =>
                                  updateBlock(idx, { ...block, alt: e.target.value })
                                }
                                placeholder="例: 自転車に乗るシロコ"
                                className="w-full border border-slate-300 rounded px-2.5 py-1 text-sm bg-white"
                              />
                            </div>
                          </div>
                        )}

                        {block.type === "choice" && (
                          <div className="space-y-3 bg-[#e5f0f6]/60 border border-[#c8dce8] rounded-lg p-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-sky-900">
                                選択肢リスト（クリックで切り替わる分岐セリフを各選択肢の下に設定できます）
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextOpts: ChoiceOption[] = [
                                    ...block.options,
                                    {
                                      id: uid("opt"),
                                      label: `選択肢 ${block.options.length + 1}`,
                                      blocks: [],
                                    },
                                  ];
                                  updateBlock(idx, { ...block, options: nextOpts });
                                }}
                                className="bg-sky-600 hover:bg-sky-500 text-white text-xs px-2.5 py-1 rounded font-bold flex items-center gap-1"
                              >
                                <Plus className="w-3 h-3" /> 選択肢を増やす
                              </button>
                            </div>

                            {block.options.map((opt, optIdx) => (
                              <div
                                key={opt.id}
                                className="bg-white border border-sky-200 rounded-lg p-3 space-y-2"
                              >
                                <div className="flex items-center gap-2">
                                  <span className="bg-sky-600 text-white text-xs font-bold px-2 py-0.5 rounded">
                                    分岐 {optIdx + 1}
                                  </span>
                                  <input
                                    type="text"
                                    value={opt.label}
                                    onChange={(e) => {
                                      const nextOpts = block.options.map((o, i) =>
                                        i === optIdx
                                          ? { ...o, label: e.target.value }
                                          : o
                                      );
                                      updateBlock(idx, { ...block, options: nextOpts });
                                    }}
                                    placeholder="選択肢のテキスト（例: うなずく。）"
                                    className="flex-1 border border-slate-300 rounded px-2.5 py-1 text-sm font-bold"
                                  />
                                  {block.options.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextOpts = block.options.filter(
                                          (_, i) => i !== optIdx
                                        );
                                        updateBlock(idx, { ...block, options: nextOpts });
                                      }}
                                      className="text-slate-400 hover:text-red-500 p-1"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  )}
                                </div>

                                <div className="pl-3 border-l-2 border-sky-300 space-y-2">
                                  {opt.blocks.map((subBlock, subIdx) =>
                                    subBlock.type === "dialogue" ? (
                                      <div
                                        key={subBlock.id}
                                        className="flex flex-col sm:flex-row gap-1.5 items-start sm:items-center bg-slate-50 p-2 rounded border border-slate-200"
                                      >
                                        <input
                                          type="text"
                                          value={subBlock.speaker}
                                          onChange={(e) => {
                                            const nextSub = opt.blocks.map((sb, si) =>
                                              si === subIdx && sb.type === "dialogue"
                                                ? { ...sb, speaker: e.target.value }
                                                : sb
                                            );
                                            const nextOpts = block.options.map((o, i) =>
                                              i === optIdx ? { ...o, blocks: nextSub } : o
                                            );
                                            updateBlock(idx, {
                                              ...block,
                                              options: nextOpts,
                                            });
                                          }}
                                          placeholder="話者"
                                          className="w-28 border border-slate-300 rounded px-2 py-1 text-xs font-bold bg-white"
                                        />
                                        <input
                                          type="text"
                                          value={subBlock.affiliation || ""}
                                          onChange={(e) => {
                                            const nextSub = opt.blocks.map((sb, si) =>
                                              si === subIdx && sb.type === "dialogue"
                                                ? { ...sb, affiliation: e.target.value }
                                                : sb
                                            );
                                            const nextOpts = block.options.map((o, i) =>
                                              i === optIdx ? { ...o, blocks: nextSub } : o
                                            );
                                            updateBlock(idx, {
                                              ...block,
                                              options: nextOpts,
                                            });
                                          }}
                                          placeholder="部活名"
                                          className="w-28 border border-slate-300 rounded px-2 py-1 text-xs text-[#00188f] bg-white"
                                        />
                                        <input
                                          type="text"
                                          value={subBlock.text}
                                          onChange={(e) => {
                                            const nextSub = opt.blocks.map((sb, si) =>
                                              si === subIdx && sb.type === "dialogue"
                                                ? { ...sb, text: e.target.value }
                                                : sb
                                            );
                                            const nextOpts = block.options.map((o, i) =>
                                              i === optIdx ? { ...o, blocks: nextSub } : o
                                            );
                                            updateBlock(idx, {
                                              ...block,
                                              options: nextOpts,
                                            });
                                          }}
                                          placeholder="分岐後のセリフ..."
                                          className="flex-1 w-full border border-slate-300 rounded px-2.5 py-1 text-xs bg-white"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const nextSub = opt.blocks.filter(
                                              (_, si) => si !== subIdx
                                            );
                                            const nextOpts = block.options.map((o, i) =>
                                              i === optIdx ? { ...o, blocks: nextSub } : o
                                            );
                                            updateBlock(idx, {
                                              ...block,
                                              options: nextOpts,
                                            });
                                          }}
                                          className="text-slate-400 hover:text-red-500 p-1"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    ) : null
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextSub: StoryBlock[] = [
                                        ...opt.blocks,
                                        {
                                          id: uid("b"),
                                          type: "dialogue",
                                          speaker: "シロコ",
                                          affiliation: "対策委員会",
                                          text: "",
                                        },
                                      ];
                                      const nextOpts = block.options.map((o, i) =>
                                        i === optIdx ? { ...o, blocks: nextSub } : o
                                      );
                                      updateBlock(idx, { ...block, options: nextOpts });
                                    }}
                                    className="text-xs text-sky-700 hover:text-sky-900 font-bold flex items-center gap-1 py-1"
                                  >
                                    <Plus className="w-3.5 h-3.5" /> この分岐にセリフを追加
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* 下部：ブロック追加ボタン群 */}
                  <div className="bg-slate-100 border-2 border-dashed border-slate-300 rounded-xl p-4 flex flex-wrap items-center justify-center gap-2.5">
                    <span className="text-xs font-bold text-slate-500 mr-1">
                      末尾に追加:
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAddBlock("momotalk")}
                      className="bg-[#f58a9b] hover:bg-[#ec7387] text-white text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-xs"
                    >
                      <Heart className="w-3.5 h-3.5 fill-current" /> ＋ MomoTalk（モモトーク）
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddBlock("dialogue")}
                      className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-xs"
                    >
                      <MessageSquare className="w-3.5 h-3.5" /> ＋ セリフ
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddBlock("choice")}
                      className="bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-xs"
                    >
                      <GitBranch className="w-3.5 h-3.5" /> ＋ Reply 選択肢（分岐）
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddBlock("bgm")}
                      className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-xs"
                    >
                      <Music className="w-3.5 h-3.5" /> ＋ BGMバー
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddBlock("se")}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-xs"
                    >
                      <Volume2 className="w-3.5 h-3.5" /> ＋ SE (効果音)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddBlock("image")}
                      className="bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-xs"
                    >
                      <ImageIcon className="w-3.5 h-3.5" /> ＋ スチル・背景画像
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center text-slate-400">
                  左のリストからエピソードを選択するか、新規作成してください。
                </div>
              )}
            </div>
          )}

          {/* タブ: 公式データからワンクリック追加 */}
          {activeTab === "official" && (
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="bg-pink-50 border border-pink-200 rounded-xl p-4 text-sm text-pink-950">
                ✨ <b>公式テーブルデータ（<code>tools_work/jp_tables</code>）からワンクリック取り込み</b>：<br />
                生徒名やメインストーリーの章ボタンを押すだけで、<b>MomoTalk（連続吹き出し・先生の選択肢分岐・後日談）＋絆ストーリー本編（またはメインストーリー各話）</b>を自動変換して <code>stories.json</code> に追加します！
              </div>

              {!officialCatalog ? (
                <div className="p-8 text-center text-slate-400 text-sm">
                  公式カタログを読み込み中...
                </div>
              ) : !officialCatalog.available ? (
                <div className="p-8 text-center text-red-500 text-sm">
                  tools_work/jp_tables が見つかりません。
                </div>
              ) : (
                <div className="space-y-8">
                  {/* 取り込み状況フィルター */}
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-lg px-3 py-2 w-fit cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showOnlyMissing}
                      onChange={(e) => setShowOnlyMissing(e.target.checked)}
                      className="accent-sky-600"
                    />
                    未取り込みの項目のみ表示
                  </label>

                  {/* 1. メインストーリー各章の取り込み */}
                  <div className="space-y-3">
                    <h3 className="font-bold text-slate-800 text-base">
                      📖 メインストーリー（部・編・章単位で一括取り込み）
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                      {officialCatalog.mainChapters
                        ?.filter(
                          (mc) =>
                            !showOnlyMissing ||
                            !episodes.some(
                              (e) =>
                                e.category === "main" &&
                                e.volume === mc.volumeTitle &&
                                e.chapter === mc.chapterTitle
                            )
                        )
                        .map((mc) => {
                        const label = `${mc.partTitle} / ${mc.volumeTitle} / ${mc.chapterTitle}`;
                        const alreadyAdded = episodes.some(
                          (e) =>
                            e.category === "main" &&
                            e.volume === mc.volumeTitle &&
                            e.chapter === mc.chapterTitle
                        );
                        return (
                          <div
                            key={`${mc.modeType}-${mc.subType}-${mc.volumeId}-${mc.chapterId}`}
                            className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-[11px] font-bold text-sky-700 truncate">
                                [{mc.partTitle}] {mc.volumeTitle}
                              </div>
                              <div className="text-xs font-bold text-slate-800 truncate">
                                {mc.chapterTitle} ({mc.episodeCount}話)
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={importingOfficial}
                              onClick={() =>
                                handleImportOfficialItem({
                                  kind: "main",
                                  partTitle: mc.partTitle,
                                  volumeTitle: mc.volumeTitle,
                                  chapterTitle: mc.chapterTitle,
                                  modeType: mc.modeType,
                                  subType: mc.subType,
                                  volumeId: mc.volumeId,
                                  chapterId: mc.chapterId,
                                  label,
                                })
                              }
                              className={`text-xs font-bold px-3 py-1.5 rounded-lg flex-shrink-0 ${
                                alreadyAdded
                                  ? "bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-200"
                                  : "bg-sky-600 hover:bg-sky-500 text-white"
                              }`}
                            >
                              {alreadyAdded ? "✓ 追加済" : "＋ 取り込む"}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. ミニストーリー・グループストーリーの取り込み */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-3">
                      <h3 className="font-bold text-slate-800 text-base">
                        📘 ミニストーリー取り込み ({officialCatalog.miniVolumes?.length || 0}編)
                      </h3>
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {officialCatalog.miniVolumes
                          ?.filter(
                            (mv) =>
                              !showOnlyMissing ||
                              !episodes.some((e) => e.id.startsWith(`mini-v${mv.volumeId}-`))
                          )
                          .map((mv) => {
                          const alreadyAdded = episodes.some((e) =>
                            e.id.startsWith(`mini-v${mv.volumeId}-`)
                          );
                          return (
                            <div
                              key={mv.volumeId}
                              className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-800 truncate">
                                  {mv.title}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  全{mv.episodeCount}話
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={importingOfficial}
                                onClick={() =>
                                  handleImportOfficialItem({
                                    kind: "mini",
                                    volumeId: mv.volumeId,
                                    label: `ミニストーリー「${mv.title}」`,
                                  })
                                }
                                className={`text-xs font-bold px-2.5 py-1 rounded-lg flex-shrink-0 ${
                                  alreadyAdded
                                    ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                    : "bg-indigo-600 hover:bg-indigo-500 text-white"
                                }`}
                              >
                                {alreadyAdded ? "✓ 追加済" : "＋ 取り込む"}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-3">
                      <h3 className="font-bold text-slate-800 text-base">
                        🏫 グループストーリー取り込み ({officialCatalog.groupVolumes?.length || 0}部活)
                      </h3>
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {officialCatalog.groupVolumes
                          ?.filter(
                            (gv) =>
                              !showOnlyMissing ||
                              !episodes.some((e) => e.id.startsWith(`group-v${gv.volumeId}-`))
                          )
                          .map((gv) => {
                          const alreadyAdded = episodes.some((e) =>
                            e.id.startsWith(`group-v${gv.volumeId}-`)
                          );
                          return (
                            <div
                              key={gv.volumeId}
                              className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-800 truncate">
                                  {gv.title}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  全{gv.episodeCount}話
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={importingOfficial}
                                onClick={() =>
                                  handleImportOfficialItem({
                                    kind: "group",
                                    volumeId: gv.volumeId,
                                    label: `グループストーリー「${gv.title}」`,
                                  })
                                }
                                className={`text-xs font-bold px-2.5 py-1 rounded-lg flex-shrink-0 ${
                                  alreadyAdded
                                    ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                    : "bg-teal-600 hover:bg-teal-500 text-white"
                                }`}
                              >
                                {alreadyAdded ? "✓ 追加済" : "＋ 取り込む"}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* 3. イベントストーリー取り込み */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-bold text-slate-800 text-base">
                        🎪 イベントストーリー取り込み ({officialCatalog.eventVolumes?.length || 0}件)
                      </h3>
                      <input
                        type="text"
                        value={eventSearch}
                        onChange={(e) => setEventSearch(e.target.value)}
                        placeholder="イベント名で絞り込み..."
                        className="border border-slate-300 rounded-lg px-3 py-1.5 text-xs w-64 bg-white"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-80 overflow-y-auto p-1">
                      {officialCatalog.eventVolumes
                        ?.filter(
                          (ev) =>
                            !eventSearch.trim() ||
                            ev.title.toLowerCase().includes(eventSearch.trim().toLowerCase()) ||
                            String(ev.eventId).includes(eventSearch.trim())
                        )
                        .filter((ev) => {
                          if (!showOnlyMissing) return true;
                          const added = episodes.filter(
                            (e) => e.category === "event" && e.eventId === ev.eventId
                          ).length;
                          return ev.episodeCount === 0 || added < ev.episodeCount;
                        })
                        .map((ev) => {
                          const addedCount = episodes.filter(
                            (e) => e.category === "event" && e.eventId === ev.eventId
                          ).length;
                          const alreadyAdded = addedCount > 0;
                          return (
                            <div
                              key={ev.eventId}
                              className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-800 truncate">
                                  {ev.title}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {alreadyAdded ? `${addedCount}/` : ""}
                                  {ev.episodeCount}話
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={importingOfficial || ev.episodeCount === 0}
                                onClick={() =>
                                  handleImportOfficialItem({
                                    kind: "event",
                                    eventId: ev.eventId,
                                    label: `イベント「${ev.title}」`,
                                  })
                                }
                                className={`text-xs font-bold px-2.5 py-1 rounded-lg flex-shrink-0 disabled:opacity-40 ${
                                  alreadyAdded
                                    ? "bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-200"
                                    : "bg-rose-600 hover:bg-rose-500 text-white"
                                }`}
                              >
                                {alreadyAdded ? "✓ 再取得" : "＋ 取り込む"}
                              </button>
                            </div>
                          );
                        })}
                    </div>
                  </div>

                  {/* 4. 全生徒のMomoTalk＆絆ストーリー取り込み */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-bold text-slate-800 text-base">
                        🍑 CSV生徒別 MomoTalk ＆ 絆ストーリー ({officialCatalog.students?.length || 0}人)
                      </h3>
                      <input
                        type="text"
                        value={studentSearch}
                        onChange={(e) => setStudentSearch(e.target.value)}
                        placeholder="生徒名・ID・部活名で絞り込み (例: アズサ / 10021 / 補習授業部)"
                        className="border border-slate-300 rounded-lg px-3 py-1.5 text-xs w-72 bg-white"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-[420px] overflow-y-auto p-1">
                      {officialCatalog.students
                        ?.filter(
                          (s) =>
                            !studentSearch.trim() ||
                            s.name.toLowerCase().includes(studentSearch.toLowerCase()) ||
                            String(s.charId).includes(studentSearch.trim()) ||
                            s.affiliation
                              .toLowerCase()
                              .includes(studentSearch.toLowerCase())
                        )
                        .filter(
                          (st) =>
                            !showOnlyMissing ||
                            !episodes.some((e) => e.id.startsWith(`bond-${st.charId}-`))
                        )
                        .map((st) => {
                          const alreadyAdded = episodes.some((e) =>
                            e.id.startsWith(`bond-${st.charId}-`)
                          );
                          return (
                            <div
                              key={st.charId}
                              className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-slate-800 truncate">
                                  {st.name}{" "}
                                  <span className="text-[10px] font-mono text-slate-400">
                                    #{st.charId}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {st.affiliation || "所属なし"} ・ 全{st.bondCount}話
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={importingOfficial || st.bondCount === 0}
                                onClick={() =>
                                  handleImportOfficialItem({
                                    kind: "student",
                                    charId: st.charId,
                                    label: `${st.name}の絆ストーリー`,
                                  })
                                }
                                className={`text-xs font-bold px-3 py-1.5 rounded-lg flex-shrink-0 ${
                                  alreadyAdded
                                    ? "bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-200"
                                    : "bg-[#f58a9b] hover:bg-[#ec7387] text-white"
                                }`}
                              >
                                {alreadyAdded ? "✓ 紐付済 (再取得)" : "＋ 取り込む"}
                              </button>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* タブ2: 登場人物・丸アイコン・部活名プリセット管理 */}
          {activeTab === "characters" && (
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <p className="text-sm text-slate-600">
                  CSVから登録された全生徒の「名前」「ID」「部活名」「MomoTalk用の丸アイコン」を管理できます。
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={charSearch}
                    onChange={(e) => setCharSearch(e.target.value)}
                    placeholder="生徒名・ID・部活名で検索..."
                    className="border border-slate-300 rounded-lg px-3 py-1.5 text-xs w-56 bg-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setCharacters((prev) => [
                        {
                          id: uid("char"),
                          speaker: "新しい生徒",
                          affiliation: "所属部活",
                          avatarUrl: "",
                          statusMessage: "",
                        },
                        ...prev,
                      ])
                    }
                    className="bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 flex-shrink-0"
                  >
                    <Plus className="w-4 h-4" /> 生徒を追加
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {characters
                  .map((c, i) => ({ c, i }))
                  .filter(({ c }) => {
                    if (!charSearch.trim()) return true;
                    const q = charSearch.trim().toLowerCase();
                    return (
                      c.speaker.toLowerCase().includes(q) ||
                      c.affiliation.toLowerCase().includes(q) ||
                      (c.charId && String(c.charId).includes(q))
                    );
                  })
                  .slice(0, 80)
                  .map(({ c, i }) => (
                  <div
                    key={c.id}
                    className="flex items-center gap-3 bg-slate-50 border border-slate-200 p-3 rounded-xl"
                  >
                    <div className="flex flex-col items-center gap-1 flex-shrink-0">
                      <StudentAvatar
                        name={c.speaker}
                        avatarUrl={
                          c.avatarUrl ||
                          (c.charId
                            ? `https://schaledb.com/images/student/icon/${c.charId}.webp`
                            : "")
                        }
                        size="lg"
                      />
                      {c.charId && c.avatarUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            const copy = [...characters];
                            copy[i] = { ...c, avatarUrl: "" };
                            setCharacters(copy);
                          }}
                          className="text-[10px] text-sky-600 hover:underline"
                          title="SchaleDBの公式アイコン表示に戻す"
                        >
                          公式に戻す
                        </button>
                      )}
                    </div>

                    <div className="flex-1 space-y-1.5 min-w-0">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={c.speaker}
                          onChange={(e) => {
                            const copy = [...characters];
                            copy[i] = { ...c, speaker: e.target.value };
                            setCharacters(copy);
                          }}
                          placeholder="名前 (例: エリカ)"
                          className="border border-slate-300 rounded px-2 py-1 text-sm font-bold w-32 bg-white"
                        />
                        <input
                          type="text"
                          value={c.affiliation}
                          onChange={(e) => {
                            const copy = [...characters];
                            copy[i] = { ...c, affiliation: e.target.value };
                            setCharacters(copy);
                          }}
                          placeholder="部活名 (例: 帰宅部)"
                          className="flex-1 border border-slate-300 rounded px-2 py-1 text-xs font-bold text-[#00188f] bg-white"
                        />
                      </div>

                      <div className="flex gap-1.5 items-center">
                        <input
                          type="text"
                          value={c.statusMessage || ""}
                          onChange={(e) => {
                            const copy = [...characters];
                            copy[i] = { ...c, statusMessage: e.target.value };
                            setCharacters(copy);
                          }}
                          placeholder="MomoTalk一言 (例: また一緒に行こうね)"
                          className="flex-1 border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                        />

                        <label className="bg-pink-500 hover:bg-pink-400 text-white text-[11px] font-bold px-2.5 py-1 rounded cursor-pointer flex items-center gap-1 flex-shrink-0">
                          <Upload className="w-3 h-3" /> アイコン画像
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) {
                                handleFileUpload(f, "avatar", (src) => {
                                  const copy = [...characters];
                                  copy[i] = { ...c, avatarUrl: src };
                                  setCharacters(copy);
                                });
                              }
                            }}
                          />
                        </label>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setCharacters(characters.filter((_, idx) => idx !== i))
                      }
                      className="text-slate-400 hover:text-red-500 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* タブ3: BGM・SE・画像アセットの一括紐付け管理 */}
          {activeTab === "assets" && (
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900">
                💡 <b>後から音声・画像を紐付けられるアセット辞書</b>：
                ストーリー本文では「BGM名（例: <code>Midsummer cat</code>）」や「SE名（例: <code>ratchet</code>）」だけを先に登録しておき、後からここで音声ファイル（mp3/ogg等）をアップロードまたはURL指定すると、<b>同じBGM名・SE名を使っている全ストーリーで自動的に再生可能</b>になります！
              </div>

              <div className="flex justify-between items-center">
                <h3 className="font-bold text-slate-800">登録済みアセット一覧</h3>
                <button
                  type="button"
                  onClick={() =>
                    setAssets((prev) => [
                      ...prev,
                      {
                        id: uid("asset"),
                        kind: "bgm",
                        title: "新規BGM",
                        src: "",
                        duration: "2:00",
                      },
                    ])
                  }
                  className="bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1"
                >
                  <Plus className="w-4 h-4" /> アセット枠を追加
                </button>
              </div>

              <div className="space-y-2.5">
                {assets.map((asset, i) => (
                  <div
                    key={asset.id}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 bg-slate-50 border border-slate-200 p-3 rounded-xl"
                  >
                    <select
                      value={asset.kind}
                      onChange={(e) => {
                        const copy = [...assets];
                        copy[i] = {
                          ...asset,
                          kind: e.target.value as AssetItem["kind"],
                        };
                        setAssets(copy);
                      }}
                      className="border border-slate-300 rounded px-2.5 py-1.5 text-xs font-bold bg-white"
                    >
                      <option value="bgm">🎵 BGM</option>
                      <option value="se">🔊 SE (効果音)</option>
                      <option value="image">🖼️ 画像</option>
                    </select>

                    <input
                      type="text"
                      value={asset.title}
                      onChange={(e) => {
                        const copy = [...assets];
                        copy[i] = { ...asset, title: e.target.value };
                        setAssets(copy);
                      }}
                      placeholder="BGM/SE/画像名 (例: Midsummer cat)"
                      className="border border-slate-300 rounded px-3 py-1.5 text-sm font-bold w-56 bg-white"
                    />

                    <input
                      type="text"
                      value={asset.src}
                      onChange={(e) => {
                        const copy = [...assets];
                        copy[i] = { ...asset, src: e.target.value };
                        setAssets(copy);
                      }}
                      placeholder="未設定（ファイルを選択するかURLを入力）"
                      className="flex-1 border border-slate-300 rounded px-3 py-1.5 text-xs bg-white"
                    />

                    <label className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer flex items-center gap-1 flex-shrink-0">
                      <Upload className="w-3.5 h-3.5" /> ファイル紐付け
                      <input
                        type="file"
                        accept={asset.kind === "image" ? "image/*" : "audio/*"}
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            handleFileUpload(f, asset.kind, (src) => {
                              const copy = [...assets];
                              copy[i] = { ...asset, src };
                              setAssets(copy);
                            });
                          }
                        }}
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() =>
                        setAssets(assets.filter((_, idx) => idx !== i))
                      }
                      className="text-slate-400 hover:text-red-500 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* タブ4: JSON一括インポート/エクスポート ＆ パスコード設定 */}
          {activeTab === "json" && (
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Supabase クラウド同期 */}
              <div
                className={`rounded-xl p-4 border space-y-2.5 ${
                  cloudStatus?.configured
                    ? "bg-emerald-50 border-emerald-200"
                    : "bg-amber-50 border-amber-200"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-bold text-slate-800 text-sm">
                      ☁ Supabase クラウド同期
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {cloudStatus === null
                        ? "接続状態を確認中..."
                        : cloudStatus.configured
                        ? cloudStatus.exists
                          ? `接続済み ／ 最終更新: ${
                              cloudStatus.updatedAt
                                ? new Date(cloudStatus.updatedAt).toLocaleString("ja-JP")
                                : "不明"
                            }${
                              cloudStatus.size
                                ? `（gzip ${(cloudStatus.size / 1048576).toFixed(2)} MB）`
                                : ""
                            }`
                          : "接続済み ／ クラウドにまだデータがありません"
                        : "未設定：.env.local に SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY を設定してください"}
                    </p>
                    {cloudStatus?.error && (
                      <p className="text-[11px] text-red-600 mt-1">{cloudStatus.error}</p>
                    )}
                    {cloudMsg && (
                      <p className="text-[11px] text-slate-700 font-bold mt-1">{cloudMsg}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      type="button"
                      disabled={
                        !cloudStatus?.configured || cloudBusy !== null || saving
                      }
                      onClick={handleCloudPush}
                      className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5"
                      title="現在のデータをクラウドへアップロード"
                    >
                      <CloudUpload className="w-4 h-4" />
                      {cloudBusy === "push" ? "保存中..." : "クラウドへ保存"}
                    </button>
                    <button
                      type="button"
                      disabled={
                        !cloudStatus?.configured ||
                        !cloudStatus.exists ||
                        cloudBusy !== null
                      }
                      onClick={handleCloudPull}
                      className="bg-white hover:bg-slate-50 disabled:opacity-40 border border-slate-300 text-slate-700 text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5"
                      title="クラウドのデータをこの端末へ復元"
                    >
                      <CloudDownload className="w-4 h-4" />
                      {cloudBusy === "pull" ? "復元中..." : "クラウドから復元"}
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  保存時は自動的にクラウドへもアップロードされます（
                  <code>BA_CLOUD_AUTO_SAVE=false</code> で無効化）。
                  クラウドから復元すると、現在のローカルデータは{" "}
                  <code>data/stories.json.bak</code> に退避されます。
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                <h3 className="font-bold text-slate-800 text-sm">
                  🔒 サイト閲覧・編集用パスコード
                </h3>
                <p className="text-xs text-slate-600">
                  自分専用URLを開いた際に入力を求めるパスコードです。変更後、右上の「保存して反映」を押すと有効になります。
                </p>
                <input
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="パスコードを入力..."
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-mono w-48 bg-white"
                />
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">
                    📦 全ストーリーデータのJSONエクスポート（バックアップ）
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    現在登録されている全エピソード・登場人物・アセット設定を1つのJSONファイルとしてダウンロードします。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 flex-shrink-0"
                >
                  <Download className="w-4 h-4" /> JSONをダウンロード
                </button>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <h3 className="font-bold text-slate-800 text-sm">
                  🤖 JSON一括インポート（データ抽出スクリプト連携用）
                </h3>
                <p className="text-xs text-slate-600">
                  将来データ抽出スクリプト等で生成したエピソードJSON（またはバックアップしたJSON）を貼り付けて一括で取り込めます。
                </p>
                <textarea
                  rows={7}
                  value={jsonInput}
                  onChange={(e) => setJsonInput(e.target.value)}
                  placeholder='{"title": "第2話", "blocks": [...]} またはバックアップJSON全体を貼り付け'
                  className="w-full border border-slate-300 rounded-lg p-3 text-xs font-mono bg-white"
                />
                <button
                  type="button"
                  onClick={handleImportJson}
                  className="bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold px-4 py-2 rounded-lg"
                >
                  JSONを読み込む
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

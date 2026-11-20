"use client";

import React, { useRef, useState } from "react";
import {
  Calendar,
  Download,
  Edit3,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import type { ScheduleItem } from "@/types/schedule";
import {
  dateKeyToUnixEnd,
  dateKeyToUnixStart,
  formatJstDate,
  toJstDateKey,
} from "@/lib/scheduleHelpers";

interface CustomScheduleManagerProps {
  items: ScheduleItem[];
  onChange: (next: ScheduleItem[]) => void;
  initialDateKey?: string;
}

const COLOR_OPTIONS = [
  { key: "cyan", label: "シアン", swatch: "bg-cyan-500" },
  { key: "amber", label: "アンバー", swatch: "bg-amber-500" },
  { key: "rose", label: "ローズ", swatch: "bg-rose-500" },
  { key: "emerald", label: "エメラルド", swatch: "bg-emerald-500" },
  { key: "violet", label: "バイオレット", swatch: "bg-violet-500" },
];

const TAG_SUGGESTIONS = [
  "ガチャ目標",
  "イベント周回",
  "総力戦・大決戦メモ",
  "生放送・リアル予定",
  "その他",
];

export default function CustomScheduleManager({
  items,
  onChange,
  initialDateKey,
}: CustomScheduleManagerProps) {
  const defaultDate = initialDateKey || toJstDateKey(Math.floor(Date.now() / 1000));

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState(defaultDate);
  const [tag, setTag] = useState("ガチャ目標");
  const [color, setColor] = useState("cyan");
  const [notes, setNotes] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setStartDate(defaultDate);
    setEndDate(defaultDate);
    setTag("ガチャ目標");
    setColor("cyan");
    setNotes("");
    setLinkUrl("");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const startAt = dateKeyToUnixStart(startDate);
    const safeEndKey = endDate >= startDate ? endDate : startDate;
    const endAt = dateKeyToUnixEnd(safeEndKey);

    const nextItem: ScheduleItem = {
      id: editingId || `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: "custom",
      title: cleanTitle,
      subTitle: notes.trim() || undefined,
      notes: notes.trim() || undefined,
      startAt,
      endAt,
      tag: tag.trim() || "マイ予定",
      color,
      linkUrl: linkUrl.trim() || undefined,
    };

    if (editingId) {
      onChange(items.map((it) => (it.id === editingId ? nextItem : it)));
    } else {
      onChange([nextItem, ...items]);
    }
    resetForm();
  };

  const handleEdit = (item: ScheduleItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setStartDate(toJstDateKey(item.startAt));
    setEndDate(toJstDateKey(item.endAt));
    setTag(item.tag || "その他");
    setColor(item.color || "cyan");
    setNotes(item.notes || item.subTitle || "");
    setLinkUrl(item.linkUrl || "");
  };

  const handleDelete = (id: string) => {
    onChange(items.filter((it) => it.id !== id));
    if (editingId === id) resetForm();
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(items, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ba-custom-schedules-${toJstDateKey(Math.floor(Date.now() / 1000))}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) return;
      const valid: ScheduleItem[] = parsed
        .filter((x) => x && x.title && x.startAt)
        .map((x) => ({
          ...x,
          id: x.id || `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          category: "custom",
          endAt: x.endAt || x.startAt,
        }));
      const mergedMap = new Map<string, ScheduleItem>();
      for (const existing of items) mergedMap.set(existing.id, existing);
      for (const imported of valid) mergedMap.set(imported.id, imported);
      onChange([...mergedMap.values()]);
    } catch {
      // ignore invalid JSON
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Add / Edit Form */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-5 bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3.5"
      >
        <div className="flex items-center justify-between border-b border-sky-100 pb-2.5">
          <h3 className="text-sm font-black text-slate-800 flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-[#00aeef]" />
            {editingId ? "マイ予定を編集" : "マイ予定をスケジュールに追加"}
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-bold text-slate-500 hover:text-slate-700 cursor-pointer"
            >
              キャンセル
            </button>
          )}
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-slate-600">
            タイトル *
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="例：周年フェス天井分(48000石)確保、〇〇コラボ視聴"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-400"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-600">開始日</label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (e.target.value > endDate) setEndDate(e.target.value);
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-600">終了日</label>
            <input
              type="date"
              required
              value={endDate}
              min={startDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-slate-600">タグ・ラベル</label>
          <div className="flex flex-wrap gap-1.5 mb-1.5">
            {TAG_SUGGESTIONS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTag(t)}
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                  tag === t
                    ? "bg-[#162235] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-slate-600">ラベル色</label>
          <div className="flex items-center gap-2">
            {COLOR_OPTIONS.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setColor(c.key)}
                className={`w-7 h-7 rounded-full ${c.swatch} transition cursor-pointer ${
                  color === c.key
                    ? "ring-2 ring-offset-2 ring-slate-800 scale-105"
                    : "opacity-70 hover:opacity-100"
                }`}
                title={c.label}
              />
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-slate-600">メモ</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="石の数・準備したい生徒・イベント詳細など..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-400"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-slate-600">
            参考URL（任意）
          </label>
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-400"
          />
        </div>

        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-[#00aeef] hover:bg-[#0284c7] text-white text-xs font-black transition cursor-pointer"
        >
          {editingId ? "変更を保存" : "マイ予定を追加"}
        </button>

        <p className="text-[11px] text-slate-400 leading-relaxed">
          ※ 追加した予定はブラウザ内（localStorage）に保存され、「スケジュール・タイムライン」上にも表示されます。
        </p>
      </form>

      {/* Saved List + Backup Controls */}
      <section className="lg:col-span-7 bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 pb-2.5">
          <div>
            <h3 className="text-sm font-black text-slate-800">
              登録済みマイ予定 ({items.length}件)
            </h3>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExport}
              disabled={items.length === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              書き出し
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              読み込み
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleImport}
              className="hidden"
            />
          </div>
        </div>

        {items.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400 space-y-1">
            <p>まだマイ予定はありません。</p>
            <p>左のフォームから目標やイベントメモを追加するとタイムラインに表示されます。</p>
          </div>
        ) : (
          <div className="space-y-2">
            {items
              .slice()
              .sort((a, b) => b.startAt - a.startAt)
              .map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 p-3 flex items-start justify-between gap-3 hover:border-sky-300 transition"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-700 border border-cyan-200 text-[10px] font-bold">
                        {item.tag || "マイ予定"}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                        <Calendar className="w-3 h-3" />
                        {formatJstDate(item.startAt)} 〜{" "}
                        {formatJstDate(item.endAt)}
                      </span>
                    </div>
                    <h4 className="text-xs sm:text-sm font-black text-slate-800">
                      {item.title}
                    </h4>
                    {item.notes && (
                      <p className="text-xs text-slate-600 whitespace-pre-wrap">
                        {item.notes}
                      </p>
                    )}
                    {item.linkUrl && (
                      <a
                        href={item.linkUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] font-bold text-sky-600 hover:underline break-all"
                      >
                        {item.linkUrl}
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEdit(item)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-sky-50 transition cursor-pointer"
                      title="編集"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      title="削除"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        )}
      </section>
    </div>
  );
}

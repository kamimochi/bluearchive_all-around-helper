"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import {
  applyLocalDataBackup,
  exportLocalDataBackup,
  getBackupSummary,
  validateBackupJson,
} from "@/lib/localDataBackup";

export function LocalDataBackupModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [mounted, setMounted] = useState(false);
  const [status, setStatus] = useState<{
    kind: "success" | "error";
    message: string;
    importedCount?: number;
  } | null>(null);
  const [summaryTick, setSummaryTick] = useState(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) {
      setStatus(null);
      setSummaryTick((n) => n + 1);
    }
  }, [open]);

  if (!open || !mounted) return null;

  const summary = getBackupSummary();
  void summaryTick;

  const handleExport = () => {
    const payload = exportLocalDataBackup();
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const d = new Date();
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}${String(d.getDate()).padStart(2, "0")}`;
    const a = document.createElement("a");
    a.href = url;
    a.download = `ba-helper-backup-${ymd}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatus({
      kind: "success",
      message: `${Object.keys(payload.data).length}件のローカル保存データをエクスポートしました。`,
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const text = await file.text();
      const verified = validateBackupJson(text);
      if (!verified.ok) {
        setStatus({ kind: "error", message: verified.error });
        return;
      }
      const applied = applyLocalDataBackup(verified.data);
      setSummaryTick((n) => n + 1);
      setStatus({
        kind: "success",
        message: `${applied}件のデータを復元しました。ページを再読み込みすると各画面に反映されます。`,
        importedCount: applied,
      });
    } catch {
      setStatus({
        kind: "error",
        message: "バックアップファイルの読み込みに失敗しました。",
      });
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="ローカル保存データのバックアップ"
        className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-sky-200 overflow-hidden"
      >
        <div className="px-4 py-3 bg-gradient-to-r from-[#163a63] to-[#0284c7] text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4" />
            <h2 className="text-sm font-black">
              ローカルデータのバックアップ・復元
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-white/15 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs text-slate-700">
          <div className="rounded-xl bg-sky-50/70 border border-sky-200/80 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-black text-[#163a63]">
                現在のブラウザ保存状況
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white border border-sky-200 text-[#0284c7] font-black text-[11px]">
                {summary.presentKeys.length} 項目（
                {(summary.totalBytes / 1024).toFixed(1)} KB）
              </span>
            </div>
            {summary.presentKeys.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {summary.presentKeys.map((spec) => (
                  <span
                    key={spec.key}
                    className="px-2 py-0.5 rounded-md bg-white border border-sky-100 text-[10px] font-bold text-slate-600"
                  >
                    {spec.label}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">
                まだ保存されているユーザーデータはありません。
              </p>
            )}
          </div>

          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 p-3 flex items-start gap-2 text-[11px] text-emerald-800">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>
              パスコード（<code>ba_story_passcode</code>）やセッション情報などの認証データは、セキュリティ保護のためエクスポート・インポートの対象から完全に除外されます。
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleExport}
              className="px-4 py-2.5 rounded-xl bg-[#00aeef] hover:bg-[#0284c7] text-white font-black flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
            >
              <Download className="w-4 h-4" />
              JSON エクスポート
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#163a63] font-black flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#00aeef]" />
              JSON インポート
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {status && (
            <div
              className={`rounded-xl border p-3 space-y-2 ${
                status.kind === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border-rose-200 text-rose-700"
              }`}
            >
              <div className="flex items-start gap-2 text-[11px] font-bold">
                {status.kind === "success" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                )}
                <span>{status.message}</span>
              </div>
              {status.importedCount !== undefined && status.importedCount > 0 && (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  今すぐページを再読み込みして反映
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

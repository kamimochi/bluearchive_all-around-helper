"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled route error:", error);
  }, [error]);

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12 bg-gradient-to-b from-sky-50/70 to-slate-50">
      <div className="w-full max-w-md rounded-2xl bg-white border border-sky-200/80 shadow-[0_8px_30px_-8px_rgba(2,132,199,0.18)] p-6 sm:p-8 text-center space-y-5">
        <div className="inline-flex items-center gap-2">
          <span className="-skew-x-6 inline-flex items-center px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#00aeef] to-[#38bdf8] text-white shadow-[0_2px_6px_rgba(0,174,239,0.3)]">
            <span className="skew-x-6 text-xs font-black tracking-widest">
              SCHALE
            </span>
          </span>
          <span className="text-[11px] font-bold text-slate-400 tracking-wider uppercase">
            System Alert
          </span>
        </div>

        <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-500">
          <AlertTriangle className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <h1 className="text-lg font-black text-[#163a63]">
            ページの表示中にエラーが発生しました
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            一時的な通信エラーまたは予期しない状態により処理が中断されました。再試行するか、ロビーへお戻りください。
          </p>
          {error.digest && (
            <p className="text-[10px] font-mono text-slate-400">
              Error ID: {error.digest}
            </p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#00aeef] hover:bg-[#0284c7] text-white text-xs font-black shadow-sm transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            再試行する
          </button>
          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#163a63] text-xs font-black transition"
          >
            <Home className="w-4 h-4 text-[#00aeef]" />
            ロビーへ戻る
          </Link>
        </div>
      </div>
    </div>
  );
}

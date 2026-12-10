import React from "react";
import Link from "next/link";
import { BookOpen, CalendarDays, Compass, Home, Users } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12 bg-gradient-to-b from-sky-50/70 to-slate-50">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-sky-200/80 shadow-[0_8px_30px_-8px_rgba(2,132,199,0.18)] p-6 sm:p-8 text-center space-y-5">
        <div className="inline-flex items-center gap-2">
          <span className="-skew-x-6 inline-flex items-center px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#00aeef] to-[#38bdf8] text-white shadow-[0_2px_6px_rgba(0,174,239,0.3)]">
            <span className="skew-x-6 text-xs font-black tracking-widest">
              SCHALE
            </span>
          </span>
          <span className="text-[11px] font-black text-sky-600/80 tracking-widest">
            404 NOT FOUND
          </span>
        </div>

        <div className="mx-auto w-14 h-14 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center text-[#00aeef]">
          <Compass className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-black text-[#163a63]">
            お探しのページが見つかりませんでした
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            URL が変更されたか、指定されたアーカイブデータが存在しない可能性があります。
          </p>
        </div>

        <div className="pt-1">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#00aeef] hover:bg-[#0284c7] text-white text-xs font-black shadow-sm transition"
          >
            <Home className="w-4 h-4" />
            ロビー（トップ）へ戻る
          </Link>
        </div>

        <div className="pt-4 border-t border-sky-100">
          <p className="text-[11px] font-bold text-slate-400 mb-2.5">
            主要コンテンツへ移動
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/story"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50/80 hover:bg-sky-100 border border-sky-200/80 text-xs font-bold text-[#163a63] transition"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#00aeef]" />
              ストーリー
            </Link>
            <Link
              href="/students"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50/80 hover:bg-sky-100 border border-sky-200/80 text-xs font-bold text-[#163a63] transition"
            >
              <Users className="w-3.5 h-3.5 text-[#00aeef]" />
              生徒名簿
            </Link>
            <Link
              href="/events"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50/80 hover:bg-sky-100 border border-sky-200/80 text-xs font-bold text-[#163a63] transition"
            >
              <CalendarDays className="w-3.5 h-3.5 text-[#00aeef]" />
              イベント・予定
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

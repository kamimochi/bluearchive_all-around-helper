import React from "react";

export function SchaleFooter() {
  return (
    <footer className="mt-auto w-full border-t border-slate-200/80 bg-white/85 backdrop-blur-sm text-slate-500">
      <div className="max-w-7xl mx-auto px-4 py-5 pb-16 sm:pb-6 text-center space-y-1.5">
        <div className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold tracking-wider">
          免責事項・著作権について
        </div>
        <p className="text-[11px] leading-relaxed text-slate-500">
          当サイトは『ブルーアーカイブ（Blue Archive）』の非公式ファンサイトであり、株式会社 NEXON Games、株式会社 Yostar、その他関係各社とは一切関係ありません。
        </p>
        <p className="text-[11px] leading-relaxed text-slate-400">
          当サイトに掲載されているゲーム内の画像・音声・テキスト・3Dモデル等に関する著作権・商標権その他一切の権利は、各権利所有者に帰属します。問題がある場合は速やかに対応いたします。
        </p>
      </div>
    </footer>
  );
}

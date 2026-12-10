"use client";

import React from "react";
import { Film, Play, Square } from "lucide-react";
import { formatVoiceGroupLabel, type VoiceEntry } from "./types";

interface StudentVoiceTabProps {
  currentVoices: Record<string, VoiceEntry[]>;
  voiceCategory: "Lobby" | "Normal" | "Battle" | "Event";
  onChangeCategory: (cat: "Lobby" | "Normal" | "Battle" | "Event") => void;
  onOpenSpine: () => void;
  loadingVoices: boolean;
  activeVoiceList: VoiceEntry[];
  playingVoiceClip: string | null;
  onPlayVoice: (audioClip: string) => void;
}

export function StudentVoiceTab({
  currentVoices,
  voiceCategory,
  onChangeCategory,
  onOpenSpine,
  loadingVoices,
  activeVoiceList,
  playingVoiceClip,
  onPlayVoice,
}: StudentVoiceTabProps) {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "Lobby" as const, label: "ロビー・季節" },
            { id: "Normal" as const, label: "通常・カフェ・育成・絆" },
            { id: "Battle" as const, label: "戦闘・戦術" },
            { id: "Event" as const, label: "イベント・特別" },
          ].map((vc) => {
            const count = (currentVoices[vc.id] || []).length;
            const active = voiceCategory === vc.id;
            return (
              <button
                key={vc.id}
                type="button"
                onClick={() => onChangeCategory(vc.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  active
                    ? "bg-sky-600 text-white border-sky-600 shadow-xs"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {vc.label} ({count})
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onOpenSpine}
          className="inline-flex items-center gap-1 text-xs font-bold text-pink-600 hover:underline cursor-pointer"
        >
          <Film className="w-3.5 h-3.5" />
          メモロビボイスは上部の「メモロビ」で再生可能
        </button>
      </div>

      {loadingVoices ? (
        <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
          <div className="w-6 h-6 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-bold">ボイスデータを取得中...</span>
        </div>
      ) : activeVoiceList.length > 0 ? (
        <div className="grid grid-cols-1 gap-2.5 max-h-[520px] overflow-y-auto pr-1 scrollbar-thin">
          {activeVoiceList.map((v, idx) => {
            const isPlaying = playingVoiceClip === v.AudioClip;
            return (
              <div
                key={`${v.Group}-${idx}`}
                className={`p-3.5 rounded-xl border transition flex items-start gap-3 ${
                  isPlaying
                    ? "bg-sky-50/90 border-sky-400 shadow-xs"
                    : "bg-white border-slate-200/80 hover:border-sky-200"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onPlayVoice(v.AudioClip)}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition cursor-pointer ${
                    isPlaying
                      ? "bg-sky-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-700 hover:bg-sky-500 hover:text-white"
                  }`}
                >
                  {isPlaying ? (
                    <Square className="w-4 h-4" />
                  ) : (
                    <Play className="w-4 h-4 ml-0.5" />
                  )}
                </button>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="text-xs font-black text-sky-700">
                    {formatVoiceGroupLabel(v.Group)}
                  </div>
                  {v.Transcription ? (
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {v.Transcription}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-400 italic">（字幕テキストなし）</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="py-12 text-center text-xs text-slate-400">
          このカテゴリのボイスはありません。
        </div>
      )}
    </div>
  );
}

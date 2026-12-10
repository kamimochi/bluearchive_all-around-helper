"use client";

import React from "react";
import Link from "next/link";
import { Calendar, ExternalLink, Heart } from "lucide-react";
import type { StudentCatalogItem } from "./types";

interface StudentProfileTabProps {
  student: StudentCatalogItem;
  toggleFilterToken: (token: string) => void;
  isFilterTokenActive: (token: string) => boolean;
}

export function StudentProfileTab({
  student,
  toggleFilterToken,
  isFilterTokenActive,
}: StudentProfileTabProps) {
  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Profile Attributes Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* 1. フルネーム */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400">フルネーム</span>
          <span className="text-xs sm:text-sm font-black text-slate-800 mt-0.5">
            {student.fullName} ({student.fullRuby || "-"})
          </span>
        </div>

        {/* 2. 学園 / 部活 */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400">学園 / 部活</span>
          <div className="flex flex-wrap items-center gap-1 text-xs sm:text-sm font-black mt-0.5">
            <button
              type="button"
              onClick={() => toggleFilterToken(`学園:${student.school}`)}
              className={`cursor-pointer hover:underline ${
                isFilterTokenActive(`学園:${student.school}`)
                  ? "text-sky-700 underline decoration-2 decoration-sky-400"
                  : "text-sky-600"
              }`}
              title={`クリックで「学園:${student.school}」を絞り込み（再クリックで解除）`}
            >
              {student.school}
            </button>
            <span className="text-slate-400">/</span>
            <button
              type="button"
              onClick={() => toggleFilterToken(`部活:${student.club}`)}
              className={`cursor-pointer hover:underline ${
                isFilterTokenActive(`部活:${student.club}`)
                  ? "text-sky-700 underline decoration-2 decoration-sky-400"
                  : "text-sky-600"
              }`}
              title={`クリックで「部活:${student.club}」を絞り込み（再クリックで解除）`}
            >
              {student.club}
            </button>
          </div>
        </div>

        {/* 3. 学年 / 年齢 */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400">学年 / 年齢</span>
          <div className="flex flex-wrap items-center gap-1 text-xs sm:text-sm font-black mt-0.5">
            {student.schoolYear && student.schoolYear !== "不明" && student.schoolYear !== "-" ? (
              <button
                type="button"
                onClick={() => toggleFilterToken(`学年:${student.schoolYear}`)}
                className={`cursor-pointer hover:underline ${
                  isFilterTokenActive(`学年:${student.schoolYear}`)
                    ? "text-sky-700 underline decoration-2 decoration-sky-400"
                    : "text-sky-600"
                }`}
                title={`クリックで「学年:${student.schoolYear}」を絞り込み（再クリックで解除）`}
              >
                {student.schoolYear}
              </button>
            ) : (
              <span className="text-slate-800">{student.schoolYear}</span>
            )}
            <span className="text-slate-400">/</span>
            {student.ageNum !== null ? (
              <button
                type="button"
                onClick={() => toggleFilterToken(`年齢:${student.ageNum}`)}
                className={`cursor-pointer hover:underline ${
                  isFilterTokenActive(`年齢:${student.ageNum}`)
                    ? "text-sky-700 underline decoration-2 decoration-sky-400"
                    : "text-sky-600"
                }`}
                title={`クリックで「年齢:${student.ageNum}」を絞り込み（再クリックで解除）`}
              >
                {student.characterAge}
              </button>
            ) : (
              <span className="text-slate-800">{student.characterAge}</span>
            )}
          </div>
        </div>

        {/* 4. 誕生日 */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400">誕生日</span>
          {student.birthday && student.birthday !== "不明" && student.birthday !== "-" ? (
            <button
              type="button"
              onClick={() => toggleFilterToken(`誕生日:${student.birthday}`)}
              className={`text-xs sm:text-sm font-black text-left mt-0.5 cursor-pointer hover:underline ${
                isFilterTokenActive(`誕生日:${student.birthday}`)
                  ? "text-sky-700 underline decoration-2 decoration-sky-400"
                  : "text-sky-600"
              }`}
              title={`クリックで「誕生日:${student.birthday}」を絞り込み（再クリックで解除）`}
            >
              {student.birthday}
            </button>
          ) : (
            <span className="text-xs sm:text-sm font-black text-slate-800 mt-0.5">
              {student.birthday}
            </span>
          )}
        </div>

        {/* 5. 身長 */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400">身長</span>
          {student.heightCm !== null ? (
            <button
              type="button"
              onClick={() => toggleFilterToken(`身長:${student.heightCm}`)}
              className={`text-xs sm:text-sm font-black text-left mt-0.5 cursor-pointer hover:underline ${
                isFilterTokenActive(`身長:${student.heightCm}`)
                  ? "text-sky-700 underline decoration-2 decoration-sky-400"
                  : "text-sky-600"
              }`}
              title={`クリックで「身長:${student.heightCm}」を絞り込み（再クリックで解除）`}
            >
              {student.heightMetric}
            </button>
          ) : (
            <span className="text-xs sm:text-sm font-black text-slate-800 mt-0.5">
              {student.heightMetric}
            </span>
          )}
        </div>

        {/* 6. CV (声優) */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400">CV (声優)</span>
          {student.cv && student.cv !== "不明" ? (
            <button
              type="button"
              onClick={() => toggleFilterToken(`cv:${student.cv}`)}
              className={`text-xs sm:text-sm font-black text-left mt-0.5 cursor-pointer hover:underline ${
                isFilterTokenActive(`cv:${student.cv}`)
                  ? "text-sky-700 underline decoration-2 decoration-sky-400"
                  : "text-sky-600"
              }`}
              title={`クリックで「cv:${student.cv}」を絞り込み（再クリックで解除）`}
            >
              {student.cv}
            </button>
          ) : (
            <span className="text-xs sm:text-sm font-black text-slate-800 mt-0.5">
              {student.cv}
            </span>
          )}
        </div>

        {/* 7. イラストレーター */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400">イラストレーター</span>
          {student.illustrator && student.illustrator !== "不明" ? (
            <button
              type="button"
              onClick={() => toggleFilterToken(`絵師:${student.illustrator}`)}
              className={`text-xs sm:text-sm font-black text-left mt-0.5 cursor-pointer hover:underline ${
                isFilterTokenActive(`絵師:${student.illustrator}`)
                  ? "text-sky-700 underline decoration-2 decoration-sky-400"
                  : "text-sky-600"
              }`}
              title={`クリックで「絵師:${student.illustrator}」を絞り込み（再クリックで解除）`}
            >
              {student.illustrator}
            </button>
          ) : (
            <span className="text-xs sm:text-sm font-black text-slate-800 mt-0.5">
              {student.illustrator}
            </span>
          )}
        </div>

        {/* 8. 趣味 */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400">趣味</span>
          <span className="text-xs sm:text-sm font-black text-slate-800 mt-0.5">
            {student.hobby}
          </span>
        </div>
      </div>

      {/* Gacha Quote & Profile Introduction */}
      <div className="space-y-3">
        {student.gachaQuote && (
          <div className="p-4 rounded-xl bg-sky-50/70 border border-sky-200/70 text-xs sm:text-sm text-sky-950 italic font-medium whitespace-pre-wrap">
            「{student.gachaQuote}」
          </div>
        )}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
          <h4 className="text-xs font-black text-slate-500">生徒紹介文</h4>
          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
            {student.profileIntroduction}
          </p>
        </div>
      </div>

      {/* Bond Story Episodes Direct Links */}
      <div className="space-y-2.5">
        <h4 className="text-sm font-black text-slate-800 flex items-center gap-1.5">
          <Heart className="w-4 h-4 text-pink-500" />
          絆ストーリー（モモトークエピソード）
        </h4>
        {student.bondEpisodes.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {student.bondEpisodes.map((ep) => (
              <Link
                key={ep.id}
                href={`/story?ep=${encodeURIComponent(ep.id)}`}
                className="flex items-center justify-between p-3 rounded-xl bg-white hover:bg-pink-50/60 border border-slate-200 hover:border-pink-300 transition group"
              >
                <div>
                  <div className="text-[10px] font-bold text-pink-600">{ep.episodeNumber}</div>
                  <div className="text-xs sm:text-sm font-bold text-slate-800 group-hover:text-pink-700">
                    {ep.title}
                  </div>
                </div>
                <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-pink-600 shrink-0" />
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">絆ストーリーデータがありません。</p>
        )}
      </div>

      {/* Appearing Events Links */}
      <div className="space-y-2.5">
        <h4 className="text-sm font-black text-slate-800 flex items-center gap-1.5">
          <Calendar className="w-4 h-4 text-sky-500" />
          登場・関連イベント ({student.appearingEvents.length}件)
        </h4>
        {student.appearingEvents.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {student.appearingEvents.map((ev) => (
              <Link
                key={ev.schaleId}
                href={
                  ev.storyEventId
                    ? `/story?eventId=${ev.storyEventId}`
                    : `/events?eventId=${ev.schaleId}`
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-300 text-xs font-bold text-slate-700 hover:text-sky-700 transition"
              >
                <span>{ev.name}</span>
                <ExternalLink className="w-3 h-3 opacity-60" />
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">関連イベントの記録はありません。</p>
        )}
      </div>
    </div>
  );
}

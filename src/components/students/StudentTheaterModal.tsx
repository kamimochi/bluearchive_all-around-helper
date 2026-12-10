"use client";

import React from "react";
import { X } from "lucide-react";
import { toR2AssetUrl } from "@/lib/r2Assets";
import { getStudentCollectionR2Url, type StudentCatalogItem } from "./types";

interface StudentTheaterModalProps {
  student: StudentCatalogItem;
  onClose: () => void;
  children: React.ReactNode;
}

export function StudentTheaterModal({
  student,
  onClose,
  children,
}: StudentTheaterModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/95 flex flex-col p-3 sm:p-6">
      <div className="flex items-center justify-between gap-4 pb-3 text-white">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={getStudentCollectionR2Url(student.id)}
            alt={student.name}
            onError={(e) => {
              const img = e.currentTarget as HTMLImageElement;
              const fb = toR2AssetUrl(
                `https://schaledb.com/images/student/icon/${student.id}.webp`
              );
              if (img.src !== fb) img.src = fb;
            }}
            className="w-10 h-10 rounded-xl object-cover object-center border border-sky-400/50"
          />
          <div>
            <h2 className="text-base sm:text-lg font-black flex items-center gap-2">
              <span>{student.name}</span>
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30">
                シアターモード
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              {student.schoolLong} / {student.club} （CV: {student.cv}）
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-xl bg-white/10 hover:bg-rose-600 text-white transition cursor-pointer"
          title="シアターモードを閉じる"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 min-h-0">{children}</div>
    </div>
  );
}

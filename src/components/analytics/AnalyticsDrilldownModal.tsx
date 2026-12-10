"use client";

import React from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { getStudentIconUrl } from "@/lib/scheduleHelpers";
import type { AnalyzedStudent } from "@/lib/analyticsEngine";
import { availabilityChipClass, BULLET_BADGE } from "./shared";

interface AnalyticsDrilldownModalProps {
  title: string;
  subtitle: string | null;
  students: AnalyzedStudent[];
  onClose: () => void;
}

export function AnalyticsDrilldownModal({
  title,
  subtitle,
  students,
  onClose,
}: AnalyticsDrilldownModalProps) {
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-sky-200 overflow-hidden flex flex-col max-h-[85vh]"
      >
        <div className="px-4 py-3 bg-gradient-to-r from-[#163a63] to-[#0284c7] text-white flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-black truncate">{title}</h3>
            {subtitle && (
              <p className="text-[11px] text-sky-100 truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-white/10 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2">
          {students.map((s) => (
            <Link
              key={s.id}
              href={`/students?id=${s.id}`}
              className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200 hover:border-[#00aeef] hover:bg-sky-50/50 transition"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getStudentIconUrl(s.id)}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-xl object-cover bg-slate-100 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-black text-slate-800 truncate">
                  {s.name}
                </div>
                <div className="text-[10px] text-slate-500 truncate">
                  {s.school} ・ {s.releaseDateLabel}
                </div>
                <div className="flex items-center gap-1 mt-0.5">
                  <span
                    className={`px-1.5 py-0.2 rounded-full border text-[9px] font-bold ${availabilityChipClass(
                      s.availability
                    )}`}
                  >
                    {s.availability}
                  </span>
                  <span
                    className={`px-1.5 py-0.2 rounded border text-[9px] font-bold ${
                      BULLET_BADGE[s.bulletType] || ""
                    }`}
                  >
                    {s.bulletType}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

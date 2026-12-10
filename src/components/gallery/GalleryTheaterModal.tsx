"use client";

import React from "react";
import { X } from "lucide-react";

interface GalleryTheaterModalProps {
  onClose: () => void;
  children: React.ReactNode;
}

export function GalleryTheaterModal({
  onClose,
  children,
}: GalleryTheaterModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-2 sm:p-6">
      <div className="relative w-full h-full max-w-6xl max-h-[92vh] flex flex-col">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 z-30 p-2 rounded-full bg-slate-900/90 hover:bg-slate-800 text-white border border-white/20 shadow-lg cursor-pointer"
          title="閉じる"
        >
          <X className="w-5 h-5" />
        </button>
        <div className="flex-1 min-h-0">{children}</div>
      </div>
    </div>
  );
}

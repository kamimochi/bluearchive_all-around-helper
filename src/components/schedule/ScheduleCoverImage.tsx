"use client";

import React from "react";
import type { ScheduleItem } from "@/types/schedule";
import { getScheduleHeadline, getSchedulePrimaryImage } from "@/lib/scheduleHelpers";
import { getFastThumbUrl } from "@/lib/wikiImageUrl";
import { toR2AssetUrl } from "@/lib/r2Assets";

interface ScheduleCoverImageProps {
  item: ScheduleItem;
  imgClassName?: string;
  logoPaddingClass?: string;
  alt?: string;
}

/**
 * Renders the schedule item thumbnail. For Story Events with logoUrl, renders the
 * exact Event Archive composite thumbnail (stage background + overlaid event logo).
 */
export function ScheduleCoverImage({
  item,
  imgClassName = "w-full h-full object-cover",
  logoPaddingClass = "p-1.5",
  alt,
}: ScheduleCoverImageProps) {
  const rawSrc = getSchedulePrimaryImage(item);
  if (!rawSrc) return null;

  const isWikiRaw =
    rawSrc.includes("/wiki/") ||
    rawSrc.startsWith("https://static.wikitide.net/");
  const displaySrc = isWikiRaw ? getFastThumbUrl(rawSrc, 360, 75) : rawSrc;
  const logoSrc = item.logoUrl ? toR2AssetUrl(item.logoUrl) : undefined;
  const isEventComposite = item.category === "event" && Boolean(logoSrc);

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={displaySrc}
        alt={isEventComposite ? "" : alt ?? getScheduleHeadline(item)}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={(e) => {
          if (e.currentTarget.src !== rawSrc) {
            e.currentTarget.src = rawSrc;
          }
        }}
        className={`${imgClassName} ${isEventComposite ? "brightness-95" : ""}`}
      />
      {isEventComposite && (
        <>
          <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-black/10 pointer-events-none" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logoSrc}
            alt={alt ?? item.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className={`absolute inset-0 w-full h-full object-contain ${logoPaddingClass} drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)] pointer-events-none`}
          />
        </>
      )}
    </>
  );
}

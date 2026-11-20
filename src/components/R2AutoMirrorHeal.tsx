"use client";

import { useEffect } from "react";
import { isR2AssetUrl, toR2MirrorApiUrl } from "@/lib/r2Assets";

/**
 * Capture-phase <img> error interceptor:
 * When an R2-hosted asset is not yet populated in the bucket (404),
 * intercepts the error before component fallback handlers run, fetches & persists
 * the asset via /api/r2-mirror, and serves it cleanly so subsequent visitors
 * load directly from Cloudflare R2 forever.
 */
export function R2AutoMirrorHeal() {
  useEffect(() => {
    const onErrorCapture = (ev: Event) => {
      const target = ev.target;
      if (!(target instanceof HTMLImageElement)) return;
      const rawSrc = target.currentSrc || target.getAttribute("src") || target.src;
      if (!isR2AssetUrl(rawSrc)) return;
      if (target.dataset.r2HealedSrc === rawSrc) return;

      ev.stopImmediatePropagation();
      target.dataset.r2HealedSrc = rawSrc;
      target.src = toR2MirrorApiUrl(rawSrc);
    };

    window.addEventListener("error", onErrorCapture, true);
    return () => {
      window.removeEventListener("error", onErrorCapture, true);
    };
  }, []);

  return null;
}

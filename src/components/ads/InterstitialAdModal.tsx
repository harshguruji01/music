"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Music2, Sparkles, X } from "lucide-react";
import { ADMOB_CONFIG } from "@/lib/ads-config";
import { useAds } from "@/context/AdContext";

const INTERSTITIAL_COUNTDOWN_SECONDS = 4;

export function InterstitialAdModal() {
  const { activeModalAd, dismissModalAd, isAdFree, platform } = useAds();
  const [secondsLeft, setSecondsLeft] = useState(INTERSTITIAL_COUNTDOWN_SECONDS);

  useEffect(() => {
    if (!activeModalAd) {
      setSecondsLeft(INTERSTITIAL_COUNTDOWN_SECONDS);
      return;
    }

    setSecondsLeft(INTERSTITIAL_COUNTDOWN_SECONDS);
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [activeModalAd]);

  if (!activeModalAd || isAdFree) {
    return null;
  }

  const canClose = secondsLeft === 0;
  const label =
    activeModalAd.type === "rewarded"
      ? "Rewarded Ad"
      : activeModalAd.type === "rewarded_interstitial"
      ? "Rewarded Interstitial"
      : "Interstitial Ad";

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sponsored Interstitial Ad"
      data-ad-app-id={ADMOB_CONFIG.appId}
      data-ad-unit={activeModalAd.unitId}
      data-ad-platform={platform}
    >
      <div className="w-full max-w-md rounded-3xl gm-surface gm-rainbow-border p-6 shadow-2xl space-y-5 relative">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
            <Sparkles className="h-3.5 w-3.5" />
            {label}
          </span>

          <button
            type="button"
            disabled={!canClose}
            onClick={() => dismissModalAd(true)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
              canClose
                ? "bg-white text-black hover:bg-white/90 cursor-pointer"
                : "bg-white/10 text-white/60 cursor-not-allowed"
            }`}
          >
            {canClose ? (
              <>
                <X className="h-3.5 w-3.5" />
                Continue to Music
              </>
            ) : (
              `Ad ends in ${secondsLeft}s`
            )}
          </button>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-purple-600/25 via-fuchsia-600/15 to-cyan-500/20 border border-white/10 p-6 text-center space-y-3">
          <div className="mx-auto h-14 w-14 rounded-2xl gm-rainbow-gradient flex items-center justify-center text-white shadow-lg">
            <Music2 className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-extrabold tracking-tight">
            Guru Music — Free Ad-Supported Streaming
          </h2>
          <p className="text-xs text-[var(--gm-text-muted)] leading-relaxed">
            Thanks for listening! Your next track will start automatically as soon as you continue.
          </p>
          <div className="pt-2 text-[10px] font-mono text-[var(--gm-text-muted)] opacity-75">
            Unit: {activeModalAd.unitId} · Platform: {platform.toUpperCase()}
          </div>
        </div>
      </div>
    </div>
  );
}

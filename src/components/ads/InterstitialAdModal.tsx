"use client";

import React, { useEffect, useState } from "react";
import { Lock, Music2, Sparkles, X } from "lucide-react";
import { ADMOB_CONFIG, INTERSTITIAL_DURATION_SECONDS } from "@/lib/ads-config";
import { useAds } from "@/context/AdContext";

export function InterstitialAdModal() {
  const { activeModalAd, dismissModalAd, isAdFree, platform } = useAds();
  const [secondsLeft, setSecondsLeft] = useState(INTERSTITIAL_DURATION_SECONDS);

  useEffect(() => {
    if (!activeModalAd) {
      setSecondsLeft(INTERSTITIAL_DURATION_SECONDS);
      return;
    }

    setSecondsLeft(INTERSTITIAL_DURATION_SECONDS);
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

  // Force-skip prevention: block Escape key while countdown is active
  useEffect(() => {
    if (!activeModalAd || secondsLeft <= 0) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [activeModalAd, secondsLeft]);

  // Trigger AdSense slot inside modal when available
  useEffect(() => {
    if (!activeModalAd) return;
    try {
      const w = window as unknown as { adsbygoogle?: unknown[] };
      if (Array.isArray(w.adsbygoogle)) {
        w.adsbygoogle.push({});
      }
    } catch {
      // ignore
    }
  }, [activeModalAd]);

  if (!activeModalAd || isAdFree) {
    return null;
  }

  const canClose = secondsLeft === 0;
  const progressPct = Math.round(
    ((INTERSTITIAL_DURATION_SECONDS - secondsLeft) / INTERSTITIAL_DURATION_SECONDS) * 100
  );

  const label =
    activeModalAd.type === "rewarded"
      ? "Rewarded Ad"
      : activeModalAd.type === "rewarded_interstitial"
      ? "Rewarded Interstitial"
      : "Sponsored Ad";

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Sponsored Interstitial Ad"
      data-ad-app-id={ADMOB_CONFIG.appId}
      data-ad-unit={activeModalAd.unitId}
      data-ad-platform={platform}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-md rounded-3xl gm-surface gm-rainbow-border p-6 shadow-2xl space-y-4 relative">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
            <Sparkles className="h-3.5 w-3.5" />
            {label}
          </span>

          <button
            type="button"
            disabled={!canClose}
            onClick={() => canClose && dismissModalAd(true)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
              canClose
                ? "bg-white text-black hover:bg-white/90 cursor-pointer shadow-md"
                : "bg-white/10 text-white/75 cursor-not-allowed"
            }`}
          >
            {canClose ? (
              <>
                <X className="h-3.5 w-3.5" />
                Skip Ad &amp; Play
              </>
            ) : (
              <>
                <Lock className="h-3 w-3 text-amber-300" />
                <span>Skip in {secondsLeft}s</span>
              </>
            )}
          </button>
        </div>

        {/* 15-Second Progress Bar */}
        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-purple-500 via-pink-500 to-cyan-400 transition-all duration-1000 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-purple-600/25 via-fuchsia-600/15 to-cyan-500/20 border border-white/10 p-5 text-center space-y-3">
          <div className="mx-auto h-12 w-12 rounded-2xl gm-rainbow-gradient flex items-center justify-center text-white shadow-lg">
            <Music2 className="h-6 w-6" />
          </div>
          <h2 className="text-base font-extrabold tracking-tight">
            Guru Music — Free Ad-Supported Streaming
          </h2>
          <p className="text-xs text-[var(--gm-text-muted)] leading-relaxed">
            {canClose
              ? "Thank you! Tap 'Skip Ad & Play' above to start your next song."
              : `Your song will unlock after the ${INTERSTITIAL_DURATION_SECONDS}s sponsored break (${secondsLeft}s remaining).`}
          </p>

          {/* Google AdSense Display Slot */}
          <div className="w-full min-h-[90px] rounded-xl bg-black/30 border border-white/10 flex items-center justify-center overflow-hidden">
            <ins
              className="adsbygoogle"
              style={{ display: "block", width: "100%", minHeight: "90px" }}
              data-ad-client={ADMOB_CONFIG.adsenseClient}
              data-ad-format="auto"
              data-full-width-responsive="true"
            />
          </div>

          <div className="pt-1 text-[10px] font-mono text-[var(--gm-text-muted)] opacity-75">
            AdMob Unit: {activeModalAd.unitId} · {platform.toUpperCase()}
          </div>
        </div>
      </div>
    </div>
  );
}

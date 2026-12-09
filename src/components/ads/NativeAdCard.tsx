"use client";

import React from "react";
import Link from "next/link";
import { Disc3, ExternalLink, Sparkles } from "lucide-react";
import { ADMOB_CONFIG } from "@/lib/ads-config";
import { useAds } from "@/context/AdContext";

interface NativeAdCardProps {
  className?: string;
  placement?: string;
}

export function NativeAdCard({ className = "", placement = "feed-native" }: NativeAdCardProps) {
  const { isFirstOpenSession, isAdFree, platform } = useAds();

  if (isFirstOpenSession || isAdFree) {
    return null;
  }

  return (
    <div
      data-ad-slot={placement}
      data-ad-app-id={ADMOB_CONFIG.appId}
      data-ad-unit={ADMOB_CONFIG.units.nativeAdvanced}
      data-ad-platform={platform}
      className={`rounded-2xl gm-surface border border-[var(--gm-border)] p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${className}`}
      role="complementary"
      aria-label="Native sponsored card"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="h-12 w-12 rounded-2xl gm-rainbow-gradient flex items-center justify-center shrink-0 text-white shadow-md">
          <Disc3 className="h-6 w-6" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-400 border border-purple-500/20">
              Sponsored · Native
            </span>
            <span className="text-[11px] text-[var(--gm-text-muted)] truncate">
              {ADMOB_CONFIG.units.nativeAdvanced}
            </span>
          </div>
          <h3 className="text-sm font-bold truncate">
            Get Guru Music App on Android, Windows, macOS &amp; Linux
          </h3>
          <p className="text-xs text-[var(--gm-text-muted)] line-clamp-1">
            Stream high-quality audio seamlessly across all your devices with Ad-Supported Free Access.
          </p>
        </div>
      </div>

      <Link
        href="/downloads/"
        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white transition-colors shrink-0"
      >
        <Sparkles className="h-3.5 w-3.5" />
        Get Apps
        <ExternalLink className="h-3 w-3" />
      </Link>
    </div>
  );
}

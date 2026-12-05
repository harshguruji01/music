"use client";

import React from "react";
import Link from "next/link";
import { Sparkles, Volume2 } from "lucide-react";
import { ADMOB_CONFIG } from "@/lib/ads-config";
import { useAds } from "@/context/AdContext";

interface AdBannerProps {
  className?: string;
  placement?: string;
}

export function AdBanner({ className = "", placement = "global-banner" }: AdBannerProps) {
  const { isNativeAndroid, isFirstOpenSession, isAdFree, platform } = useAds();

  // Android Native already renders the docked Google AdMob BannerView in activity_main.xml.
  // Also suppress on the very first app open or when Ad-Free is active.
  if (isNativeAndroid || isFirstOpenSession || isAdFree) {
    return null;
  }

  return (
    <div
      data-ad-slot={placement}
      data-ad-app-id={ADMOB_CONFIG.appId}
      data-ad-unit={ADMOB_CONFIG.units.banner}
      data-ad-platform={platform}
      className={`w-full rounded-2xl gm-surface border border-[var(--gm-border)] px-4 py-2.5 flex items-center justify-between gap-3 ${className}`}
      role="complementary"
      aria-label="Sponsored banner"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="h-9 w-9 rounded-xl gm-rainbow-gradient flex items-center justify-center shrink-0 text-white shadow-sm">
          <Volume2 className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-400 border border-purple-500/20">
              Ad
            </span>
            <p className="text-xs font-semibold truncate">
              Guru Music — Unlimited Streaming Across Web &amp; Apps
            </p>
          </div>
          <p className="text-[11px] text-[var(--gm-text-muted)] truncate">
            AdMob Banner Ready ({ADMOB_CONFIG.units.banner}) · {platform.toUpperCase()}
          </p>
        </div>
      </div>

      <Link
        href="/ad-free/"
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600/20 hover:bg-purple-600/35 border border-purple-500/30 text-[11px] font-bold text-purple-300 shrink-0 transition"
      >
        <Sparkles className="h-3 w-3" />
        Remove Ads (₹99)
      </Link>
    </div>
  );
}

"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ADMOB_CONFIG,
  AdPlatform,
  detectAdPlatform,
  evaluateFirstOpenSuppression,
  isAndroidNative,
  shouldTriggerSongAd,
} from "@/lib/ads-config";

export type ActiveModalAdType = "interstitial" | "rewarded_interstitial" | "rewarded";

interface AdContextValue {
  platform: AdPlatform;
  isNativeAndroid: boolean;
  isFirstOpenSession: boolean;
  activeModalAd: {
    type: ActiveModalAdType;
    unitId: string;
  } | null;
  runBeforeTrackStart: (startTrackFn: () => void) => void;
  showRewardedAd: (onComplete: (rewarded: boolean) => void) => void;
  showRewardedInterstitialAd: (onComplete: () => void) => void;
  dismissModalAd: (rewarded?: boolean) => void;
}

const AdContext = createContext<AdContextValue | null>(null);

export function AdProvider({ children }: { children: React.ReactNode }) {
  const [platform, setPlatform] = useState<AdPlatform>("web");
  const [isNativeAndroid, setIsNativeAndroid] = useState(false);
  const [isFirstOpenSession, setIsFirstOpenSession] = useState(true);
  const [activeModalAd, setActiveModalAd] = useState<{
    type: ActiveModalAdType;
    unitId: string;
  } | null>(null);

  const pendingStartCallbackRef = useRef<(() => void) | null>(null);
  const pendingRewardCallbackRef = useRef<((rewarded: boolean) => void) | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.__GURU_ADS_CONFIG__ = ADMOB_CONFIG;

    setPlatform(detectAdPlatform());
    setIsNativeAndroid(isAndroidNative());

    const allowedToShowStartupAds = evaluateFirstOpenSuppression(window.localStorage);
    setIsFirstOpenSession(!allowedToShowStartupAds);
  }, []);

  const clearPendingSafetyTimer = useCallback(() => {
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const flushPendingCallbacks = useCallback(
    (rewarded = false) => {
      clearPendingSafetyTimer();
      setActiveModalAd(null);

      const startFn = pendingStartCallbackRef.current;
      pendingStartCallbackRef.current = null;
      if (startFn) {
        startFn();
      }

      const rewardFn = pendingRewardCallbackRef.current;
      pendingRewardCallbackRef.current = null;
      if (rewardFn) {
        rewardFn(rewarded);
      }
    },
    [clearPendingSafetyTimer]
  );

  // Register global callbacks for Android Native WebView bridge
  useEffect(() => {
    if (typeof window === "undefined") return;

    window.__onGuruAdClosed = () => {
      flushPendingCallbacks(false);
    };

    window.__onGuruRewarded = (earned: boolean) => {
      flushPendingCallbacks(Boolean(earned));
    };

    return () => {
      delete window.__onGuruAdClosed;
      delete window.__onGuruRewarded;
    };
  }, [flushPendingCallbacks]);

  const runBeforeTrackStart = useCallback(
    (startTrackFn: () => void) => {
      if (typeof window === "undefined") {
        startTrackFn();
        return;
      }

      // Check whether this is the 3rd song (after 2 songs played)
      const showAd = shouldTriggerSongAd(window.localStorage);
      if (!showAd) {
        startTrackFn();
        return;
      }

      pendingStartCallbackRef.current = startTrackFn;

      // Try native Android AdMob Interstitial first
      if (isAndroidNative() && window.GuruMusicNative?.showInterstitialAd) {
        try {
          const shown = window.GuruMusicNative.showInterstitialAd();
          if (shown) {
            // Safety timeout in case native callback is ever missed
            clearPendingSafetyTimer();
            safetyTimerRef.current = setTimeout(() => {
              flushPendingCallbacks(false);
            }, 45000);
            return;
          }
        } catch {
          // Fall through to web modal fallback
        }
      }

      // Web & Desktop (Windows, Linux, macOS) interstitial pre-roll modal
      setActiveModalAd({
        type: "interstitial",
        unitId: ADMOB_CONFIG.units.interstitial,
      });
    },
    [clearPendingSafetyTimer, flushPendingCallbacks]
  );

  const showRewardedAd = useCallback(
    (onComplete: (rewarded: boolean) => void) => {
      pendingRewardCallbackRef.current = onComplete;

      if (isAndroidNative() && window.GuruMusicNative?.showRewardedAd) {
        try {
          const shown = window.GuruMusicNative.showRewardedAd();
          if (shown) return;
        } catch {
          // Fallback to web modal
        }
      }

      setActiveModalAd({
        type: "rewarded",
        unitId: ADMOB_CONFIG.units.rewarded,
      });
    },
    []
  );

  const showRewardedInterstitialAd = useCallback((onComplete: () => void) => {
    pendingStartCallbackRef.current = onComplete;

    if (isAndroidNative() && window.GuruMusicNative?.showRewardedInterstitialAd) {
      try {
        const shown = window.GuruMusicNative.showRewardedInterstitialAd();
        if (shown) return;
      } catch {
        // Fallback to web modal
      }
    }

    setActiveModalAd({
      type: "rewarded_interstitial",
      unitId: ADMOB_CONFIG.units.rewardedInterstitial,
    });
  }, []);

  const dismissModalAd = useCallback(
    (rewarded = true) => {
      flushPendingCallbacks(rewarded);
    },
    [flushPendingCallbacks]
  );

  const value = useMemo<AdContextValue>(
    () => ({
      platform,
      isNativeAndroid,
      isFirstOpenSession,
      activeModalAd,
      runBeforeTrackStart,
      showRewardedAd,
      showRewardedInterstitialAd,
      dismissModalAd,
    }),
    [
      platform,
      isNativeAndroid,
      isFirstOpenSession,
      activeModalAd,
      runBeforeTrackStart,
      showRewardedAd,
      showRewardedInterstitialAd,
      dismissModalAd,
    ]
  );

  return <AdContext.Provider value={value}>{children}</AdContext.Provider>;
}

export function useAds() {
  const ctx = useContext(AdContext);
  if (!ctx) {
    throw new Error("useAds must be used within AdProvider");
  }
  return ctx;
}

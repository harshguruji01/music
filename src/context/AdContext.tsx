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
  INTERSTITIAL_DURATION_SECONDS,
  detectAdPlatform,
  evaluateFirstOpenSuppression,
  isAndroidNative,
  shouldTriggerSongAd,
} from "@/lib/ads-config";
import {
  AdFreeEntitlement,
  fetchAdFreeEntitlement,
  isEntitlementActive,
  readCachedAdFreeEntitlement,
} from "@/lib/adfree-plans";
import { useAuth } from "@/context/AuthContext";

export type ActiveModalAdType = "interstitial" | "rewarded_interstitial" | "rewarded";

interface AdContextValue {
  platform: AdPlatform;
  isNativeAndroid: boolean;
  isFirstOpenSession: boolean;
  isAdFree: boolean;
  adFreeEntitlement: AdFreeEntitlement | null;
  refreshAdFreeStatus: () => Promise<void>;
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
  const { user } = useAuth();
  const [platform, setPlatform] = useState<AdPlatform>("web");
  const [isNativeAndroid, setIsNativeAndroid] = useState(false);
  const [isFirstOpenSession, setIsFirstOpenSession] = useState(true);
  const [adFreeEntitlement, setAdFreeEntitlement] = useState<AdFreeEntitlement | null>(null);
  const [isAdFree, setIsAdFree] = useState(false);
  const [activeModalAd, setActiveModalAd] = useState<{
    type: ActiveModalAdType;
    unitId: string;
  } | null>(null);

  const pendingStartCallbackRef = useRef<(() => void) | null>(null);
  const pendingRewardCallbackRef = useRef<((rewarded: boolean) => void) | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const modalUnlockAtRef = useRef<number>(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.__GURU_ADS_CONFIG__ = ADMOB_CONFIG;

    setPlatform(detectAdPlatform());
    setIsNativeAndroid(isAndroidNative());

    const allowedToShowStartupAds = evaluateFirstOpenSuppression(window.localStorage);
    setIsFirstOpenSession(!allowedToShowStartupAds);
  }, []);

  const syncNativeAdFree = useCallback((active: boolean) => {
    try {
      if (typeof window !== "undefined" && window.GuruMusicNative?.setAdFreeStatus) {
        window.GuruMusicNative.setAdFreeStatus(active);
      }
    } catch {
      // ignore
    }
  }, []);

  const refreshAdFreeStatus = useCallback(async () => {
    const email = user?.email;
    if (!email) {
      setAdFreeEntitlement(null);
      setIsAdFree(false);
      syncNativeAdFree(false);
      return;
    }

    const cached = readCachedAdFreeEntitlement(email);
    if (cached && isEntitlementActive(cached)) {
      setAdFreeEntitlement(cached);
      setIsAdFree(true);
      syncNativeAdFree(true);
    }

    const live = await fetchAdFreeEntitlement(email);
    const active = isEntitlementActive(live);
    setAdFreeEntitlement(live);
    setIsAdFree(active);
    syncNativeAdFree(active);
  }, [user?.email, syncNativeAdFree]);

  useEffect(() => {
    void refreshAdFreeStatus();
  }, [refreshAdFreeStatus]);

  const clearPendingSafetyTimer = useCallback(() => {
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const flushPendingCallbacks = useCallback(
    (rewarded = false) => {
      clearPendingSafetyTimer();
      modalUnlockAtRef.current = 0;
      setActiveModalAd(null);
      try {
        window.GuruMusicNative?.setAdPlayingLock?.(false);
      } catch {
        // ignore
      }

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
      if (typeof window === "undefined" || isAdFree) {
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

      // Web & Desktop (Windows, Linux, macOS) 15-second force-skip-protected modal
      modalUnlockAtRef.current = Date.now() + INTERSTITIAL_DURATION_SECONDS * 1000;
      try {
        window.GuruMusicNative?.setAdPlayingLock?.(true);
      } catch {
        // ignore
      }
      setActiveModalAd({
        type: "interstitial",
        unitId: ADMOB_CONFIG.units.interstitial,
      });
    },
    [isAdFree, clearPendingSafetyTimer, flushPendingCallbacks]
  );

  const showRewardedAd = useCallback(
    (onComplete: (rewarded: boolean) => void) => {
      if (isAdFree) {
        onComplete(true);
        return;
      }

      pendingRewardCallbackRef.current = onComplete;

      if (isAndroidNative() && window.GuruMusicNative?.showRewardedAd) {
        try {
          const shown = window.GuruMusicNative.showRewardedAd();
          if (shown) return;
        } catch {
          // Fallback to web modal
        }
      }

      modalUnlockAtRef.current = Date.now() + INTERSTITIAL_DURATION_SECONDS * 1000;
      try {
        window.GuruMusicNative?.setAdPlayingLock?.(true);
      } catch {
        // ignore
      }
      setActiveModalAd({
        type: "rewarded",
        unitId: ADMOB_CONFIG.units.rewarded,
      });
    },
    [isAdFree]
  );

  const showRewardedInterstitialAd = useCallback(
    (onComplete: () => void) => {
      if (isAdFree) {
        onComplete();
        return;
      }

      pendingStartCallbackRef.current = onComplete;

      if (isAndroidNative() && window.GuruMusicNative?.showRewardedInterstitialAd) {
        try {
          const shown = window.GuruMusicNative.showRewardedInterstitialAd();
          if (shown) return;
        } catch {
          // Fallback to web modal
        }
      }

      modalUnlockAtRef.current = Date.now() + INTERSTITIAL_DURATION_SECONDS * 1000;
      try {
        window.GuruMusicNative?.setAdPlayingLock?.(true);
      } catch {
        // ignore
      }
      setActiveModalAd({
        type: "rewarded_interstitial",
        unitId: ADMOB_CONFIG.units.rewardedInterstitial,
      });
    },
    [isAdFree]
  );

  const dismissModalAd = useCallback(
    (rewarded = true) => {
      // Force-skip prevention: block early dismissal before 15 seconds elapse
      if (modalUnlockAtRef.current > Date.now() + 250) {
        return;
      }
      flushPendingCallbacks(rewarded);
    },
    [flushPendingCallbacks]
  );

  const value = useMemo<AdContextValue>(
    () => ({
      platform,
      isNativeAndroid,
      isFirstOpenSession,
      isAdFree,
      adFreeEntitlement,
      refreshAdFreeStatus,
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
      isAdFree,
      adFreeEntitlement,
      refreshAdFreeStatus,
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

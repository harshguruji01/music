export type AdPlatform = "android" | "windows" | "linux" | "macos" | "web";

export const ADMOB_CONFIG = {
  appId: "ca-app-pub-4059513662965987~8959701926",
  publisherId: "pub-4059513662965987",
  adsenseClient: "ca-pub-4059513662965987",
  adsenseCustomerId: "538-651-7820",
  units: {
    banner: "ca-app-pub-4059513662965987/8520718223",
    interstitial: "ca-app-pub-4059513662965987/7569377442",
    rewardedInterstitial: "ca-app-pub-4059513662965987/2317050764",
    rewarded: "ca-app-pub-4059513662965987/1955309878",
    nativeAdvanced: "ca-app-pub-4059513662965987/1081211905",
    appOpen: "ca-app-pub-4059513662965987/7601167032",
  },
} as const;

export const FIRST_OPEN_STORAGE_KEY = "gm_first_open_completed_v1";
export const SONGS_PLAYED_COUNTER_KEY = "gm_songs_since_ad_v1";
export const SONGS_BEFORE_INTERSTITIAL = 2; // Show ad right before the 3rd song starts
export const INTERSTITIAL_DURATION_SECONDS = 15; // Strict 15-second minimum before skip

export interface GuruMusicNativeBridge {
  shareUrl?: (title: String, url: String) => void;
  showToast?: (message: String) => void;
  isNativeAdSupported?: () => boolean;
  showInterstitialAd?: () => boolean;
  showRewardedInterstitialAd?: () => boolean;
  showRewardedAd?: () => boolean;
  setAdFreeStatus?: (adFree: boolean) => void;
  isAdFree?: () => boolean;
  setAdPlayingLock?: (locked: boolean) => void;
  getAdDebugStatus?: () => string;
  getAdMobConfigJson?: () => string;
}

declare global {
  interface Window {
    GuruMusicNative?: GuruMusicNativeBridge;
    __GURU_ADS_CONFIG__?: typeof ADMOB_CONFIG;
    __onGuruAdClosed?: () => void;
    __onGuruRewarded?: (earned: boolean) => void;
  }
}

export function isAndroidNative(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.GuruMusicNative?.isNativeAdSupported?.());
}

export function detectAdPlatform(): AdPlatform {
  if (typeof window === "undefined") return "web";
  if (isAndroidNative()) return "android";

  const params = new URLSearchParams(window.location.search);
  const qPlatform = params.get("platform")?.toLowerCase();
  if (qPlatform === "windows" || qPlatform === "linux" || qPlatform === "macos") {
    return qPlatform;
  }

  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("android")) return "android";
  if (ua.includes("windows")) return "windows";
  if (ua.includes("macintosh") || ua.includes("mac os")) return "macos";
  if (ua.includes("linux")) return "linux";
  return "web";
}

/**
 * Pure helper for first-open suppression:
 * Returns true if an App Open / startup ad is allowed to show (i.e. NOT the 1st ever open).
 * Marks first open as completed when it is the first visit.
 */
export function evaluateFirstOpenSuppression(storage: Pick<Storage, "getItem" | "setItem">): boolean {
  try {
    const completed = storage.getItem(FIRST_OPEN_STORAGE_KEY);
    if (!completed) {
      storage.setItem(FIRST_OPEN_STORAGE_KEY, "1");
      return false; // 1st ever open: do NOT show any ad
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Pure helper for the every-3rd-song interstitial rule:
 * Plays 1st and 2nd songs normally. Right before the 3rd song starts,
 * returns `true` (should show ad) and resets the counter to 0.
 */
export function shouldTriggerSongAd(storage: Pick<Storage, "getItem" | "setItem">): boolean {
  try {
    const raw = storage.getItem(SONGS_PLAYED_COUNTER_KEY);
    const currentCount = raw ? Number.parseInt(raw, 10) : 0;
    const safeCount = Number.isFinite(currentCount) && currentCount >= 0 ? currentCount : 0;
    const nextCount = safeCount + 1;

    if (nextCount > SONGS_BEFORE_INTERSTITIAL) {
      // 3rd song is about to start -> trigger ad now and reset counter
      storage.setItem(SONGS_PLAYED_COUNTER_KEY, "0");
      return true;
    }

    storage.setItem(SONGS_PLAYED_COUNTER_KEY, String(nextCount));
    return false;
  } catch {
    return false;
  }
}

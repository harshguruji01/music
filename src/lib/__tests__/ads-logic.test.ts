import { describe, expect, it } from "vitest";
import {
  ADMOB_CONFIG,
  evaluateFirstOpenSuppression,
  shouldTriggerSongAd,
} from "../ads-config";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe("Google AdMob config & playback ad rules", () => {
  it("contains all required AdMob App ID and unit tokens", () => {
    expect(ADMOB_CONFIG.appId).toBe("ca-app-pub-7706204118195419~1139574156");
    expect(ADMOB_CONFIG.units.banner).toBe("ca-app-pub-7706204118195419/7658761379");
    expect(ADMOB_CONFIG.units.interstitial).toBe("ca-app-pub-7706204118195419/9948002462");
    expect(ADMOB_CONFIG.units.rewardedInterstitial).toBe("ca-app-pub-7706204118195419/1480365838");
    expect(ADMOB_CONFIG.units.rewarded).toBe("ca-app-pub-7706204118195419/2470013878");
    expect(ADMOB_CONFIG.units.nativeAdvanced).toBe("ca-app-pub-7706204118195419/3382594110");
    expect(ADMOB_CONFIG.units.appOpen).toBe("ca-app-pub-7706204118195419/7756778389");
  });

  it("does NOT show any ad on 1st ever app open, and allows ads from 2nd open onward", () => {
    const storage = createMemoryStorage();
    expect(evaluateFirstOpenSuppression(storage)).toBe(false);
    expect(evaluateFirstOpenSuppression(storage)).toBe(true);
    expect(evaluateFirstOpenSuppression(storage)).toBe(true);
  });

  it("plays 2 songs without an ad and triggers interstitial right before the 3rd song", () => {
    const storage = createMemoryStorage();
    // Song 1 -> no ad
    expect(shouldTriggerSongAd(storage)).toBe(false);
    // Song 2 -> no ad
    expect(shouldTriggerSongAd(storage)).toBe(false);
    // Song 3 about to start -> trigger ad and reset counter
    expect(shouldTriggerSongAd(storage)).toBe(true);

    // Next cycle: Song 4 & 5 -> no ad, Song 6 -> trigger ad
    expect(shouldTriggerSongAd(storage)).toBe(false);
    expect(shouldTriggerSongAd(storage)).toBe(false);
    expect(shouldTriggerSongAd(storage)).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import {
  ADMOB_CONFIG,
  evaluateFirstOpenSuppression,
  shouldTriggerSongAd,
} from "../ads-config";
import {
  ADFREE_PLANS,
  ADFREE_UPI_ID,
  buildAdFreeUpiUri,
  getAdFreePlan,
  isEntitlementActive,
} from "../adfree-plans";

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

  it("configures exact Ad-Free plans (₹99/28d, ₹199/180d, ₹399/365d) and 7525912141@fam UPI URI", () => {
    expect(ADFREE_UPI_ID).toBe("7525912141@fam");
    expect(ADFREE_PLANS.map((p) => [p.priceInr, p.days])).toEqual([
      [99, 28],
      [199, 180],
      [399, 365],
    ]);

    const uri = buildAdFreeUpiUri(getAdFreePlan("adfree-6m"), "GMAD_TEST123");
    expect(uri).toContain("pa=7525912141%40fam");
    expect(uri).toContain("am=199");
    expect(uri).toContain("tr=GMAD_TEST123");
  });

  it("validates active vs expired Ad-Free entitlements", () => {
    const now = Date.now();
    expect(
      isEntitlementActive({
        email: "user@example.com",
        planId: "adfree-28d",
        planName: "Monthly Pass",
        durationLabel: "28 Days",
        amount: 99,
        days: 28,
        utr: "123456789012",
        txRef: "GMAD_1",
        status: "Active",
        activatedAt: new Date(now - 1000).toISOString(),
        expiresAt: new Date(now + 86400000).toISOString(),
      })
    ).toBe(true);

    expect(
      isEntitlementActive({
        email: "user@example.com",
        planId: "adfree-28d",
        planName: "Monthly Pass",
        durationLabel: "28 Days",
        amount: 99,
        days: 28,
        utr: "123456789012",
        txRef: "GMAD_2",
        status: "Active",
        activatedAt: new Date(now - 90000).toISOString(),
        expiresAt: new Date(now - 1000).toISOString(),
      })
    ).toBe(false);
  });
});

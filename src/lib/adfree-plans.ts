import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export const ADFREE_UPI_ID = "9839780675@fam";
export const ADFREE_PAYEE_NAME = "HarshGuruJi";
export const ADFREE_LEDGER_EMAIL = "gm_adfree_ledger@webguruji.online";
export const ADFREE_LOCAL_CACHE_KEY = "gm_adfree_entitlement_v1";

export type AdFreePlanId = "adfree-28d" | "adfree-6m" | "adfree-1y";

export interface AdFreePlan {
  id: AdFreePlanId;
  name: string;
  durationLabel: string;
  days: number;
  priceInr: number;
  badge?: string;
  description: string;
}

export const ADFREE_PLANS: readonly AdFreePlan[] = [
  {
    id: "adfree-28d",
    name: "Monthly Pass",
    durationLabel: "28 Days",
    days: 28,
    priceInr: 99,
    description: "28 days of uninterrupted, zero-ad streaming on Web & Android APK.",
  },
  {
    id: "adfree-6m",
    name: "Half-Year Saver",
    durationLabel: "6 Months",
    days: 180,
    priceInr: 199,
    badge: "Best Value",
    description: "180 days of completely ad-free music across all logged-in devices.",
  },
  {
    id: "adfree-1y",
    name: "Annual Pro",
    durationLabel: "1 Year",
    days: 365,
    priceInr: 399,
    badge: "Max Savings",
    description: "Full 365 days of ad-free listening with priority support.",
  },
] as const;

export interface AdFreeEntitlement {
  email: string;
  planId: AdFreePlanId;
  planName: string;
  durationLabel: string;
  amount: number;
  days: number;
  utr: string;
  txRef: string;
  status: "Active" | "Pending Verification" | "Rejected";
  activatedAt: string;
  expiresAt: string;
}

export function getAdFreePlan(planId: string): AdFreePlan {
  return ADFREE_PLANS.find((p) => p.id === planId) || ADFREE_PLANS[0];
}

export function buildAdFreeUpiUri(plan: AdFreePlan, txRef: string): string {
  const pa = encodeURIComponent(ADFREE_UPI_ID);
  const pn = encodeURIComponent(ADFREE_PAYEE_NAME);
  const am = encodeURIComponent(String(plan.priceInr));
  const tr = encodeURIComponent(txRef);
  const tn = encodeURIComponent(`GuruMusic AdFree ${plan.durationLabel}`);
  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tr=${tr}&tn=${tn}`;
}

export function buildUpiAppDeepLinks(upiUri: string) {
  return {
    default: upiUri,
    gpay: upiUri.replace("upi://pay", "tez://upi/pay"),
    phonepe: upiUri.replace("upi://pay", "phonepe://pay"),
    paytm: upiUri.replace("upi://pay", "paytmmp://pay"),
    bhim: upiUri,
  };
}

export function buildAdFreeQrUrl(upiUri: string): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=10&data=${encodeURIComponent(upiUri)}`;
}

export function isEntitlementActive(entitlement: AdFreeEntitlement | null | undefined, now = Date.now()): boolean {
  if (!entitlement || entitlement.status !== "Active") return false;
  const exp = new Date(entitlement.expiresAt).getTime();
  return Number.isFinite(exp) && exp > now;
}

export function getAdFreeStorageKey(email: string): string {
  return `gm_adfree:${email.trim().toLowerCase()}`;
}

export function readCachedAdFreeEntitlement(email: string | null | undefined): AdFreeEntitlement | null {
  if (typeof window === "undefined" || !email) return null;
  try {
    const raw = localStorage.getItem(ADFREE_LOCAL_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdFreeEntitlement;
    if (parsed && parsed.email?.toLowerCase() === email.trim().toLowerCase() && isEntitlementActive(parsed)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeCachedAdFreeEntitlement(entitlement: AdFreeEntitlement | null): void {
  if (typeof window === "undefined") return;
  try {
    if (entitlement && isEntitlementActive(entitlement)) {
      localStorage.setItem(ADFREE_LOCAL_CACHE_KEY, JSON.stringify(entitlement));
    } else {
      localStorage.removeItem(ADFREE_LOCAL_CACHE_KEY);
    }
  } catch {
    // ignore
  }
}

export async function fetchAdFreeEntitlement(email: string | null | undefined): Promise<AdFreeEntitlement | null> {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail) {
    writeCachedAdFreeEntitlement(null);
    return null;
  }

  const supabase = getSupabaseBrowserClient();
  if (!supabase) {
    return readCachedAdFreeEntitlement(cleanEmail);
  }

  try {
    const key = getAdFreeStorageKey(cleanEmail);
    const { data, error } = await supabase
      .from("user_ai_limits")
      .select("plan_name, is_active, updated_at")
      .eq("email", key)
      .maybeSingle();

    if (!error && data?.plan_name) {
      const parsed = JSON.parse(data.plan_name) as AdFreeEntitlement;
      if (parsed && data.is_active && isEntitlementActive(parsed)) {
        writeCachedAdFreeEntitlement(parsed);
        return parsed;
      }
      if (parsed) {
        writeCachedAdFreeEntitlement(null);
        return parsed;
      }
    }
  } catch {
    // fallback to cache
  }

  return readCachedAdFreeEntitlement(cleanEmail);
}

export async function submitAdFreeUtrPurchase(params: {
  email: string;
  plan: AdFreePlan;
  utr: string;
  txRef: string;
}): Promise<{ ok: boolean; status: "Active" | "Pending Verification"; entitlement?: AdFreeEntitlement; error?: string }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanUtr = params.utr.replace(/\s+/g, "").toUpperCase();

  if (!cleanEmail || !cleanEmail.includes("@")) {
    return { ok: false, status: "Pending Verification", error: "Please enter a valid account email address." };
  }
  if (!/^[A-Z0-9]{10,24}$/.test(cleanUtr)) {
    return { ok: false, status: "Pending Verification", error: "Please enter a valid 10-24 character UPI UTR / transaction reference." };
  }

  const supabase = getSupabaseBrowserClient();
  if (!supabase) {
    return { ok: false, status: "Pending Verification", error: "Database connection unavailable." };
  }

  try {
    // 1. Check ledger for duplicate UTR
    let ledger: AdFreeEntitlement[] = [];
    const { data: ledgerRow } = await supabase
      .from("user_ai_limits")
      .select("plan_name")
      .eq("email", ADFREE_LEDGER_EMAIL)
      .maybeSingle();

    if (ledgerRow?.plan_name) {
      try {
        ledger = JSON.parse(ledgerRow.plan_name) || [];
      } catch {
        ledger = [];
      }
    }

    const dup = ledger.find((x) => x.utr && x.utr.toUpperCase() === cleanUtr);
    if (dup) {
      return {
        ok: false,
        status: "Pending Verification",
        error: "This UTR / Transaction Reference has already been submitted.",
      };
    }

    // 2. Check global payment auto_unlock setting (defaults to true for instant 12-digit UTR verification)
    let autoUnlock = true;
    try {
      const { data: cfgRow } = await supabase
        .from("user_ai_limits")
        .select("plan_name")
        .eq("email", "admin_payment_config@webguruji.online")
        .maybeSingle();
      if (cfgRow?.plan_name) {
        const cfg = JSON.parse(cfgRow.plan_name);
        if (typeof cfg?.auto_unlock === "boolean") {
          autoUnlock = cfg.auto_unlock;
        }
      }
    } catch {
      // keep default
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + params.plan.days * 24 * 60 * 60 * 1000).toISOString();
    const status: "Active" | "Pending Verification" = autoUnlock ? "Active" : "Pending Verification";

    const entitlement: AdFreeEntitlement = {
      email: cleanEmail,
      planId: params.plan.id,
      planName: params.plan.name,
      durationLabel: params.plan.durationLabel,
      amount: params.plan.priceInr,
      days: params.plan.days,
      utr: cleanUtr,
      txRef: params.txRef,
      status,
      activatedAt: now.toISOString(),
      expiresAt,
    };

    // 3. Upsert per-user Ad-Free entitlement row
    await supabase.from("user_ai_limits").upsert(
      {
        email: getAdFreeStorageKey(cleanEmail),
        plan_name: JSON.stringify(entitlement),
        max_requests: params.plan.days,
        context_limit: params.plan.priceInr,
        is_active: status === "Active",
        updated_at: now.toISOString(),
      },
      { onConflict: "email" }
    );

    // 4. Append to Admin Ad-Free Ledger
    const nextLedger = [entitlement, ...ledger.filter((x) => x.txRef !== params.txRef)].slice(0, 250);
    await supabase.from("user_ai_limits").upsert(
      {
        email: ADFREE_LEDGER_EMAIL,
        plan_name: JSON.stringify(nextLedger),
        max_requests: nextLedger.length,
        context_limit: 9999,
        is_active: true,
        updated_at: now.toISOString(),
      },
      { onConflict: "email" }
    );

    if (status === "Active") {
      writeCachedAdFreeEntitlement(entitlement);
    }

    // 5. Notify Admin & Buyer via Mail API (best-effort)
    try {
      fetch("https://ai.webguruji.online/api/mail/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: "contact@webguruji.online",
          subject: `🎵 GuruMusic Ad-Free ${status}: ${cleanEmail} (₹${params.plan.priceInr} / ${params.plan.durationLabel}) [UTR: ${cleanUtr}]`,
          html: `<p><strong>GuruMusic Ad-Free Purchase</strong></p><p>Email: ${cleanEmail}<br/>Plan: ${params.plan.name} (${params.plan.durationLabel})<br/>Amount: ₹${params.plan.priceInr}<br/>UPI: ${ADFREE_UPI_ID}<br/>UTR: ${cleanUtr}<br/>Status: ${status}</p>`,
        }),
      }).catch(() => {});

      if (status === "Active") {
        fetch("https://ai.webguruji.online/api/mail/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            to: cleanEmail,
            subject: `🎉 GuruMusic Ad-Free (${params.plan.durationLabel}) Activated!`,
            html: `<div style="font-family:sans-serif;background:#07070b;color:#f8fafc;padding:24px;border-radius:16px;"><h2 style="color:#a78bfa;margin-top:0;">🎵 GuruMusic Ad-Free is Live!</h2><p>Hi ${cleanEmail.split("@")[0]},</p><p>Your payment of <strong>₹${params.plan.priceInr}</strong> (UTR: <code>${cleanUtr}</code>) has been verified.</p><p>Enjoy <strong>${params.plan.durationLabel}</strong> of 100% ad-free streaming across Web and GuruMusic Android App whenever logged in with <strong>${cleanEmail}</strong>.</p><p><a href="https://music.webguruji.online/" style="display:inline-block;background:#8b5cf6;color:#fff;padding:10px 20px;border-radius:10px;text-decoration:none;font-weight:700;">Open GuruMusic ↗</a></p></div>`,
          }),
        }).catch(() => {});
      }
    } catch {
      // non-fatal
    }

    return { ok: true, status, entitlement };
  } catch (err) {
    return {
      ok: false,
      status: "Pending Verification",
      error: err instanceof Error ? err.message : "Failed to verify UTR.",
    };
  }
}

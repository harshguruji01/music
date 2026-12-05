"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Copy,
  Crown,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useAds } from "@/context/AdContext";
import {
  ADFREE_PLANS,
  ADFREE_UPI_ID,
  AdFreePlanId,
  buildAdFreeQrUrl,
  buildAdFreeUpiUri,
  buildUpiAppDeepLinks,
  fetchAdFreeEntitlement,
  getAdFreePlan,
  isEntitlementActive,
  submitAdFreeUtrPurchase,
} from "@/lib/adfree-plans";

export default function AdFreePage() {
  const { user } = useAuth();
  const { isAdFree, adFreeEntitlement, refreshAdFreeStatus } = useAds();

  const [selectedPlanId, setSelectedPlanId] = useState<AdFreePlanId>("adfree-6m");
  const [email, setEmail] = useState("");
  const [utr, setUtr] = useState("");
  const [txRef] = useState(() => "GMAD_" + Date.now().toString(36).toUpperCase());
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [pendingReview, setPendingReview] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    if (user?.email) {
      setEmail(user.email);
    }
  }, [user?.email]);

  const selectedPlan = useMemo(() => getAdFreePlan(selectedPlanId), [selectedPlanId]);
  const upiUri = useMemo(() => buildAdFreeUpiUri(selectedPlan, txRef), [selectedPlan, txRef]);
  const upiLinks = useMemo(() => buildUpiAppDeepLinks(upiUri), [upiUri]);
  const qrImageUrl = useMemo(() => buildAdFreeQrUrl(upiUri), [upiUri]);

  // Poll Supabase if payment is awaiting Admin verification
  useEffect(() => {
    if (!pendingReview || !email) return;
    const iv = setInterval(async () => {
      const ent = await fetchAdFreeEntitlement(email);
      if (isEntitlementActive(ent)) {
        clearInterval(iv);
        setPendingReview(false);
        setSuccessMsg(`Payment verified! Your ${selectedPlan.durationLabel} Ad-Free pass is now active.`);
        await refreshAdFreeStatus();
      }
    }, 4000);
    return () => clearInterval(iv);
  }, [pendingReview, email, selectedPlan.durationLabel, refreshAdFreeStatus]);

  function handleCopyUpi() {
    navigator.clipboard.writeText(ADFREE_UPI_ID).then(() => {
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    });
  }

  async function handleSubmitUtr(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    const cleanEmail = (user?.email || email).trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setError("Please sign in or enter the exact email address you use to log into GuruMusic.");
      return;
    }

    setSubmitting(true);
    const res = await submitAdFreeUtrPurchase({
      email: cleanEmail,
      plan: selectedPlan,
      utr,
      txRef,
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || "Could not verify payment reference.");
      return;
    }

    if (res.status === "Active") {
      await refreshAdFreeStatus();
      setSuccessMsg(
        `Purchase finished! ${selectedPlan.durationLabel} Ad-Free access is now active for ${cleanEmail} across Web & GuruMusic App.`
      );
    } else {
      setPendingReview(true);
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header */}
      <div className="text-center space-y-3 max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-purple-500/15 border border-purple-500/30 text-purple-300 text-xs font-bold">
          <Crown className="h-3.5 w-3.5" />
          <span>GuruMusic Ad-Free Pass</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
          Listen Without Interruptions
        </h1>
        <p className="text-sm text-[var(--gm-text-muted)] leading-relaxed">
          Remove all Banner, Interstitial, App-Open, and Native ads across{" "}
          <strong>music.webguruji.online</strong> and the <strong>GuruMusic Android App</strong>{" "}
          whenever you are logged in with your email.
        </p>
      </div>

      {/* Active Ad-Free Banner */}
      {isAdFree && adFreeEntitlement && (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/40 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-6 w-6 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-emerald-300">
                Ad-Free Active ({adFreeEntitlement.durationLabel})
              </h2>
              <p className="text-xs text-[var(--gm-text-muted)] mt-1">
                Account: <strong>{adFreeEntitlement.email}</strong> • Valid until{" "}
                <strong>{new Date(adFreeEntitlement.expiresAt).toLocaleDateString("en-IN")}</strong> • UTR:{" "}
                <code>{adFreeEntitlement.utr}</code>
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0"
          >
            Back to Music →
          </Link>
        </div>
      )}

      {/* Step 1: Plan Selector */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {ADFREE_PLANS.map((plan) => {
          const active = selectedPlanId === plan.id;
          return (
            <button
              key={plan.id}
              type="button"
              onClick={() => setSelectedPlanId(plan.id)}
              className={`relative text-left rounded-2xl p-5 border transition-all ${
                active
                  ? "gm-surface border-purple-500 ring-2 ring-purple-500/40 shadow-xl"
                  : "gm-surface border-[var(--gm-border)] hover:border-purple-500/40"
              }`}
            >
              {plan.badge && (
                <span className="absolute -top-2.5 right-4 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-gradient-to-r from-purple-500 to-cyan-500 text-white shadow">
                  {plan.badge}
                </span>
              )}
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-purple-300 uppercase tracking-wider">
                  {plan.durationLabel}
                </span>
                <span className="text-2xl font-extrabold">₹{plan.priceInr}</span>
              </div>
              <h3 className="text-base font-bold">{plan.name}</h3>
              <p className="text-xs text-[var(--gm-text-muted)] mt-1.5 leading-relaxed">
                {plan.description}
              </p>
              <div className="mt-4 text-xs font-semibold text-purple-300 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{active ? "Selected Plan ✓" : `Select ₹${plan.priceInr} Plan`}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Step 2: Direct UPI Payment & Verification */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: QR + Direct UPI App Requests */}
        <div className="rounded-3xl gm-surface border border-[var(--gm-border)] p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">Pay ₹{selectedPlan.priceInr} via UPI</h2>
              <p className="text-xs text-[var(--gm-text-muted)]">
                Scan QR or tap any UPI app below for instant request
              </p>
            </div>
            <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-purple-500/15 text-purple-300 border border-purple-500/30">
              {selectedPlan.durationLabel}
            </span>
          </div>

          <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-white text-slate-900">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrImageUrl}
              alt={`UPI QR Code for ₹${selectedPlan.priceInr} to ${ADFREE_UPI_ID}`}
              width={210}
              height={210}
              className="rounded-xl"
            />
            <p className="text-xs font-bold mt-2 text-slate-800">
              Pay ₹{selectedPlan.priceInr} to {ADFREE_UPI_ID}
            </p>
          </div>

          {/* Copy UPI ID */}
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-black/30 border border-[var(--gm-border)]">
            <div className="min-w-0">
              <span className="text-[10px] uppercase tracking-wider text-[var(--gm-text-muted)] block">
                Official UPI ID
              </span>
              <span className="text-sm font-mono font-bold text-cyan-300">{ADFREE_UPI_ID}</span>
            </div>
            <button
              type="button"
              onClick={handleCopyUpi}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold transition"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>{copiedUpi ? "Copied ✓" : "Copy"}</span>
            </button>
          </div>

          {/* Direct UPI Intent Buttons */}
          <div className="space-y-2.5">
            <a
              href={upiLinks.default}
              className="w-full py-3 px-4 rounded-xl gm-rainbow-gradient text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg hover:opacity-95 transition"
            >
              <Smartphone className="h-4 w-4" />
              <span>Pay ₹{selectedPlan.priceInr} with Any UPI App</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            <div className="grid grid-cols-4 gap-2">
              <a
                href={upiLinks.gpay}
                className="py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-[var(--gm-border)] text-center text-[11px] font-semibold"
              >
                GPay
              </a>
              <a
                href={upiLinks.phonepe}
                className="py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-[var(--gm-border)] text-center text-[11px] font-semibold"
              >
                PhonePe
              </a>
              <a
                href={upiLinks.paytm}
                className="py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-[var(--gm-border)] text-center text-[11px] font-semibold"
              >
                Paytm
              </a>
              <a
                href={upiLinks.bhim}
                className="py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-[var(--gm-border)] text-center text-[11px] font-semibold"
              >
                BHIM
              </a>
            </div>
          </div>
        </div>

        {/* Right: Verify UTR & Finish Purchase */}
        <div className="rounded-3xl gm-surface border border-[var(--gm-border)] p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
              <h2 className="text-lg font-bold">Verify Payment &amp; Unlock Ad-Free</h2>
            </div>
            <p className="text-xs text-[var(--gm-text-muted)] leading-relaxed">
              After paying <strong>₹{selectedPlan.priceInr}</strong> to{" "}
              <code>{ADFREE_UPI_ID}</code>, enter your 12-digit UPI UTR / Reference number below to
              finish your purchase.
            </p>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">
                {error}
              </div>
            )}

            {successMsg && (
              <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-300 font-medium">
                {successMsg}
              </div>
            )}

            {pendingReview && (
              <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200 flex items-center gap-2.5">
                <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                <span>
                  UTR submitted! Waiting for confirmation — Ad-Free will unlock automatically as soon
                  as verified.
                </span>
              </div>
            )}

            <form onSubmit={handleSubmitUtr} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Account Email (Ad-Free will bind to this login) *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  readOnly={Boolean(user?.email)}
                  placeholder="your-email@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/30 border border-[var(--gm-border)] text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/60"
                />
                {!user && (
                  <p className="text-[11px] text-amber-300 mt-1">
                    Tip:{" "}
                    <Link href="/auth/?next=/ad-free/" className="underline font-semibold">
                      Sign in first
                    </Link>{" "}
                    or enter the exact email you will log in with.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  12-Digit UPI UTR / Transaction Reference *
                </label>
                <input
                  type="text"
                  required
                  value={utr}
                  onChange={(e) => setUtr(e.target.value.replace(/[^a-zA-Z0-9]/g, "").slice(0, 24))}
                  placeholder="e.g. 432156789012"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/30 border border-[var(--gm-border)] text-sm font-mono focus:outline-none focus:ring-2 focus:ring-purple-500/60"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 transition shadow-lg"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Verifying Payment...</span>
                  </>
                ) : (
                  <span>Verify &amp; Activate Ad-Free (₹{selectedPlan.priceInr}) ✓</span>
                )}
              </button>
            </form>
          </div>

          <div className="pt-3 border-t border-[var(--gm-border)] text-[11px] text-[var(--gm-text-muted)] space-y-1">
            <p>• Works automatically on Web (`music.webguruji.online`) &amp; Android APK (`GuruMusic.apk`).</p>
            <p>• Reference ID: <span className="font-mono">{txRef}</span></p>
          </div>
        </div>
      </div>
    </div>
  );
}

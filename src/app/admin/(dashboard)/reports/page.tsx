"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Flag, ShieldAlert, XCircle } from "lucide-react";
import { useToast } from "@/context/ToastContext";
import {
  fetchAdminContentReportsClient,
  resolveAdminContentReportClient,
  type ContentReportRow,
} from "@/lib/admin-api";
import { normalizeErrorMessage } from "@/lib/errors";
import { formatDate } from "@/lib/format";

export default function AdminReportsPage() {
  const { showToast } = useToast();
  const [reports, setReports] = useState<ContentReportRow[]>([]);
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      setReports(await fetchAdminContentReportsClient());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAction = async (
    report: ContentReportRow,
    status: "REVIEWING" | "RESOLVED" | "DISMISSED",
    unpublishTrack = false
  ) => {
    try {
      await resolveAdminContentReportClient({
        reportId: report.id,
        status,
        adminNotes: notesMap[report.id],
        unpublishTrackId: unpublishTrack ? report.track_id : null,
      });
      showToast(
        unpublishTrack ? "Track unpublished & report resolved." : `Report marked ${status}.`,
        "success"
      );
      await load();
    } catch (err) {
      showToast(normalizeErrorMessage(err), "error");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black tracking-tight flex items-center gap-2.5">
          <Flag className="h-7 w-7 text-rose-400" />
          Copyright & Content Reports
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Review copyright complaints, restrict disputed songs, and record moderation decisions.
        </p>
      </div>

      {loading ? (
        <div className="h-36 rounded-2xl gm-surface animate-pulse" />
      ) : reports.length === 0 ? (
        <div className="gm-surface rounded-2xl p-8 text-center text-sm text-slate-400">
          No copyright or content reports filed.
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((r) => (
            <div key={r.id} className="gm-surface rounded-2xl p-5 space-y-3 border border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-sm">
                    {r.track?.title || "Reported Track"} —{" "}
                    <span className="text-rose-300">{r.reason}</span>
                  </p>
                  <p className="text-xs text-slate-400">
                    Filed {formatDate(r.created_at)}
                    {r.details ? ` • ${r.details}` : ""}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-bold">
                  {r.status}
                </span>
              </div>

              <input
                type="text"
                value={notesMap[r.id] || r.admin_notes || ""}
                onChange={(e) => setNotesMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                placeholder="Admin investigation notes..."
                className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleAction(r, "RESOLVED", true)}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  <ShieldAlert className="h-3.5 w-3.5" /> Unpublish & Resolve
                </button>
                <button
                  type="button"
                  onClick={() => handleAction(r, "RESOLVED", false)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Mark Resolved
                </button>
                <button
                  type="button"
                  onClick={() => handleAction(r, "DISMISSED", false)}
                  className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold inline-flex items-center gap-1"
                >
                  <XCircle className="h-3.5 w-3.5" /> Dismiss
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

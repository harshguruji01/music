"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Send } from "lucide-react";
import { fetchCreatorSongsClient } from "@/lib/creator-api";
import { formatDate } from "@/lib/format";
import type { SongSubmission, Track } from "@/types/music";

export default function StudioSubmissionsPage() {
  const [submissions, setSubmissions] = useState<SongSubmission[]>([]);
  const [tracksMap, setTracksMap] = useState<Map<string, Track>>(new Map());
  const [filter, setFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchCreatorSongsClient()
      .then((res) => {
        if (!active) return;
        setSubmissions(res.submissions);
        const map = new Map<string, Track>();
        for (const t of res.tracks) map.set(t.id, t);
        setTracksMap(map);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered =
    filter === "ALL" ? submissions : submissions.filter((s) => s.status === filter);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black tracking-tight flex items-center gap-2.5">
          <Send className="h-7 w-7 text-blue-400" />
          Submissions
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Track moderation decisions and reviewer notes for your releases.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {["ALL", "PENDING_REVIEW", "CHANGES_REQUESTED", "APPROVED", "REJECTED"].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold ${
              filter === st
                ? "gm-rainbow-gradient text-white"
                : "gm-surface text-slate-300 hover:text-white"
            }`}
          >
            {st.replace("_", " ")}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-32 rounded-2xl gm-surface animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="gm-surface rounded-2xl p-8 text-center text-sm text-slate-400">
          No submissions matching this status.
        </div>
      ) : (
        <div className="gm-surface rounded-2xl divide-y divide-white/10">
          {filtered.map((sub) => {
            const track = tracksMap.get(sub.track_id);
            return (
              <Link
                key={sub.id}
                href={`/studio/songs/view/?id=${encodeURIComponent(sub.track_id)}`}
                className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-white/5 transition-colors"
              >
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate">
                    {track?.title || `Submission #${sub.id.slice(0, 8)}`}
                  </p>
                  <p className="text-xs text-slate-400">
                    Submitted {formatDate(sub.submitted_at)}
                    {sub.reviewer_notes ? ` • Note: ${sub.reviewer_notes}` : ""}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-bold">
                  {sub.status}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

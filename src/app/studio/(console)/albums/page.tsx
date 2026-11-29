"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Disc3, Music } from "lucide-react";
import { fetchCreatorSongsClient } from "@/lib/creator-api";
import type { Track } from "@/types/music";

export default function StudioAlbumsPage() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchCreatorSongsClient()
      .then((res) => {
        if (active) setTracks(res.tracks);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const albumGroups = useMemo(() => {
    const map = new Map<string, { title: string; tracks: Track[] }>();
    for (const t of tracks) {
      const key = t.album?.id || "singles";
      const title = t.album?.title || "Singles & Standalone Releases";
      const entry = map.get(key) || { title, tracks: [] };
      entry.tracks.push(t);
      map.set(key, entry);
    }
    return Array.from(map.entries());
  }, [tracks]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black tracking-tight flex items-center gap-2.5">
          <Disc3 className="h-7 w-7 text-purple-400" />
          Albums & Releases
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Your uploaded singles and album collections.
        </p>
      </div>

      {loading ? (
        <div className="h-32 rounded-2xl gm-surface animate-pulse" />
      ) : albumGroups.length === 0 ? (
        <div className="gm-surface rounded-2xl p-8 text-center text-sm text-slate-400">
          No tracks uploaded yet.
        </div>
      ) : (
        <div className="space-y-4">
          {albumGroups.map(([key, group]) => (
            <div key={key} className="gm-surface rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">{group.title}</h2>
                <span className="text-xs text-slate-400">{group.tracks.length} track(s)</span>
              </div>
              <div className="divide-y divide-white/10">
                {group.tracks.map((t) => (
                  <Link
                    key={t.id}
                    href={`/studio/songs/view/?id=${encodeURIComponent(t.id)}`}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs hover:text-purple-300"
                  >
                    <span className="inline-flex items-center gap-2 font-semibold truncate">
                      <Music className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                      {t.title}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-bold">
                      {t.status}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

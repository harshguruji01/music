"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { PlaylistSlugView } from "@/components/music/PlaylistSlugView";
import { SongSlugView } from "@/components/music/SongSlugView";

export default function NotFound() {
  const pathname = usePathname() || "";
  const songMatch = pathname.match(/^\/songs\/([^/]+)\/?$/);
  const songSlug =
    songMatch && songMatch[1] && songMatch[1] !== "view" ? decodeURIComponent(songMatch[1]) : null;

  if (songSlug) {
    return <SongSlugView slug={songSlug} />;
  }

  const playlistMatch = pathname.match(/^\/playlists\/([^/]+)\/?$/);
  const playlistSlug =
    playlistMatch && playlistMatch[1] && playlistMatch[1] !== "view"
      ? decodeURIComponent(playlistMatch[1])
      : null;

  if (playlistSlug) {
    return <PlaylistSlugView slug={playlistSlug} />;
  }

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4 space-y-5">
      <BrandLogo variant="icon" />
      <h1 className="text-3xl font-black tracking-tight">Page Not Found</h1>
      <p className="text-sm text-[var(--gm-text-muted)] max-w-md">
        The track or page you requested is unavailable or has moved.
      </p>
      <Link
        href="/"
        className="px-6 py-2.5 rounded-full gm-rainbow-gradient text-white text-sm font-bold"
      >
        Back to Guru Music
      </Link>
    </div>
  );
}

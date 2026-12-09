"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import { ArrowRight, Compass, Download, Headphones, Play, Sparkles } from "lucide-react";
import type { Album, Artist, Genre, Playlist, SiteSettings, Track } from "@/types/music";
import { usePlayer } from "@/context/PlayerContext";
import { TrackCard } from "@/components/music/TrackCard";
import { NativeAdCard } from "@/components/ads/NativeAdCard";
import {
  AlbumCard,
  ArtistCard,
  EmptyLibraryState,
  GenreCard,
  PlaylistCard,
} from "@/components/music/CollectionCards";

interface HomeClientProps {
  settings: SiteSettings;
  allTracks: Track[];
  trendingTracks: Track[];
  featuredTracks: Track[];
  artists: Artist[];
  albums: Album[];
  playlists: Playlist[];
  genres: Genre[];
}

const GENRE_SECTION_MAP: Record<string, { slug: string; title: string }> = {
  genre_hindi: { slug: "hindi", title: "Hindi Music" },
  genre_english: { slug: "english", title: "English Music" },
  genre_bollywood: { slug: "bollywood", title: "Bollywood" },
  genre_independent: { slug: "independent", title: "Independent Artists" },
  genre_hip_hop_rap: { slug: "hip-hop-rap", title: "Hip-Hop and Rap" },
  genre_electronic_edm: { slug: "electronic-edm", title: "Electronic and EDM" },
  genre_instrumental: { slug: "instrumental", title: "Instrumental" },
  genre_chill: { slug: "chill", title: "Chill and Relax" },
  genre_romantic: { slug: "romantic", title: "Romantic Music" },
  genre_cinematic: { slug: "cinematic", title: "Cinematic Music" },
};

function SectionHeader({
  title,
  href,
}: {
  title: string;
  href?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 mb-4">
      <h2 className="text-lg sm:text-xl font-bold tracking-tight">{title}</h2>
      {href && (
        <Link
          href={href}
          className="text-xs font-semibold text-[var(--gm-text-muted)] hover:text-[var(--gm-text)] inline-flex items-center gap-1"
        >
          See all <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

export function HomeClient({
  settings,
  allTracks,
  trendingTracks,
  featuredTracks,
  artists,
  albums,
  playlists,
  genres,
}: HomeClientProps) {
  const { recentTracks, playQueue, playTrack } = usePlayer();
  const policy = settings.public_download_policy;
  const [activeMood, setActiveMood] = useState<string>("all");

  const startListeningList = trendingTracks.length > 0 ? trendingTracks : allTracks;
  const spotlightTrack = startListeningList[0] || null;
  const recommendedTracks =
    featuredTracks.length > 0 ? featuredTracks : allTracks.slice(0, 12);

  const moodChips = [
    { id: "all", label: "All Sounds" },
    { id: "hindi", label: "Hindi" },
    { id: "english", label: "English" },
    { id: "bollywood", label: "Bollywood" },
    { id: "hip-hop-rap", label: "Hip-Hop & Rap" },
    { id: "electronic-edm", label: "EDM" },
    { id: "chill", label: "Chill" },
    { id: "romantic", label: "Romantic" },
    { id: "instrumental", label: "Instrumental" },
  ];

  const moodFilteredTracks = useMemo(() => {
    if (activeMood === "all") return [];
    return allTracks.filter(
      (t) =>
        t.genre?.slug === activeMood ||
        t.language?.toLowerCase() === activeMood
    );
  }, [activeMood, allTracks]);

  const enabledMap = new Map(
    (settings.homepage_sections || []).map((s) => [s.key, s])
  );
  const orderedKeys =
    settings.homepage_order && settings.homepage_order.length > 0
      ? settings.homepage_order
      : (settings.homepage_sections || []).map((s) => s.key);

  const hasAnyLibraryContent =
    allTracks.length > 0 || artists.length > 0 || albums.length > 0 || playlists.length > 0;

  return (
    <div className="space-y-10">
      {/* HERO SECTION */}
      <section className="relative overflow-hidden rounded-3xl gm-surface gm-rainbow-border p-6 sm:p-10 lg:p-12">
        <div className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-purple-600/20 blur-[100px]" />
        <div className="pointer-events-none absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-blue-600/20 blur-[100px]" />

        <div className="relative z-10 grid lg:grid-cols-[1fr_auto] items-center gap-8">
          <div className="space-y-5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-[var(--gm-border)] text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span className="tracking-wider uppercase">
                GURU MUSIC • BY HARSHGURUJI
              </span>
            </div>

            <motion.h1
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.08]"
            >
              Music <span className="gm-rainbow-text">Beyond Limits.</span>
            </motion.h1>

            <p className="text-base sm:text-lg text-[var(--gm-text-muted)] leading-relaxed max-w-xl">
              {settings.site_description ||
                "Discover your sound. Explore your world. Feel every beat."}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/songs"
                className="px-6 py-3 rounded-full gm-rainbow-gradient text-white font-bold text-sm shadow-xl shadow-purple-500/25 hover:opacity-95 transition-opacity inline-flex items-center gap-2"
              >
                <Compass className="h-4 w-4" />
                Explore Music
              </Link>

              {startListeningList.length > 0 ? (
                <button
                  type="button"
                  onClick={() => playQueue(startListeningList, 0, false)}
                  className="px-6 py-3 rounded-full gm-surface hover:bg-[var(--gm-surface-hover)] font-bold text-sm inline-flex items-center gap-2 transition-colors"
                >
                  <Play className="h-4 w-4 fill-current text-emerald-400" />
                  Start Listening
                </button>
              ) : (
                <Link
                  href="/genres"
                  className="px-6 py-3 rounded-full gm-surface hover:bg-[var(--gm-surface-hover)] font-bold text-sm inline-flex items-center gap-2 transition-colors"
                >
                  <Headphones className="h-4 w-4 text-blue-400" />
                  Start Listening
                </Link>
              )}

              <Link
                href="/downloads/"
                className="px-5 py-3 rounded-full gm-surface hover:bg-[var(--gm-surface-hover)] font-semibold text-xs inline-flex items-center gap-1.5 text-purple-300 transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                Get App (All OS)
              </Link>
            </div>
          </div>

          <div className="hidden lg:flex flex-col items-center">
            {spotlightTrack ? (
              <div className="w-60 gm-ultra-glass gm-rainbow-border rounded-3xl p-3.5 shadow-2xl shadow-purple-500/20 space-y-3">
                <div className="relative aspect-square rounded-2xl overflow-hidden">
                  <Image
                    src={spotlightTrack.cover_url || "/brand/guru-music-logo.png"}
                    alt={spotlightTrack.title}
                    fill
                    sizes="220px"
                    className="object-cover"
                    priority
                  />
                  <button
                    type="button"
                    onClick={() => playTrack(spotlightTrack, startListeningList)}
                    aria-label={`Play spotlight ${spotlightTrack.title}`}
                    className="absolute bottom-2.5 right-2.5 h-10 w-10 rounded-full gm-rainbow-gradient text-white flex items-center justify-center shadow-xl hover:scale-105 transition-transform"
                  >
                    <Play className="h-4 w-4 fill-current ml-0.5" />
                  </button>
                </div>
                <div className="px-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-purple-300">
                    Spotlight Track
                  </p>
                  <Link
                    href={`/songs/${encodeURIComponent(spotlightTrack.slug)}/`}
                    className="text-sm font-bold truncate block hover:underline"
                  >
                    {spotlightTrack.title}
                  </Link>
                  <p className="text-xs text-[var(--gm-text-muted)] truncate">
                    {spotlightTrack.artist?.name || "HarshGuruJi"}
                  </p>
                </div>
              </div>
            ) : (
              <div className="relative p-1.5 rounded-3xl gm-rainbow-border shadow-2xl shadow-blue-500/20">
                <Image
                  src="/brand/guru-music-logo.png"
                  alt="Guru Music Official Logo"
                  width={220}
                  height={220}
                  className="rounded-2xl object-cover"
                  priority
                />
              </div>
            )}
          </div>
        </div>
      </section>

      <NativeAdCard placement="home-hero-below" />

      {/* Interactive Quick Mood & Language Filter Chips */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 gm-scrollbar">
          {moodChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setActiveMood(chip.id)}
              className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                activeMood === chip.id
                  ? "gm-rainbow-gradient text-white shadow-md shadow-purple-500/20"
                  : "gm-surface text-[var(--gm-text-muted)] hover:text-[var(--gm-text)]"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {activeMood !== "all" && (
          <div className="gm-surface rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-bold">
                {moodChips.find((m) => m.id === activeMood)?.label} Picks ({moodFilteredTracks.length})
              </h2>
              <div className="flex items-center gap-2">
                {moodFilteredTracks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => playQueue(moodFilteredTracks, 0, false)}
                    className="px-3.5 py-1.5 rounded-full gm-rainbow-gradient text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Play className="h-3 w-3 fill-current" /> Play All
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveMood("all")}
                  className="text-xs text-[var(--gm-text-muted)] hover:text-white"
                >
                  Reset
                </button>
              </div>
            </div>
            {moodFilteredTracks.length === 0 ? (
              <p className="text-xs text-[var(--gm-text-muted)]">
                No published songs in this mood yet.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
                {moodFilteredTracks.slice(0, 12).map((t) => (
                  <TrackCard
                    key={t.id}
                    track={t}
                    contextQueue={moodFilteredTracks}
                    downloadPolicy={policy}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Genre Quick Strip */}
      {genres.length > 0 && (
        <section>
          <SectionHeader title="Explore Sounds & Moods" href="/genres" />
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {genres.slice(0, 10).map((genre) => (
              <GenreCard key={genre.id} genre={genre} />
            ))}
          </div>
        </section>
      )}

      {/* Elegant Empty Library State until actual music is uploaded in Admin CMS */}
      {!hasAnyLibraryContent ? (
        <EmptyLibraryState />
      ) : (
        orderedKeys.map((key) => {
          const cfg = enabledMap.get(key);
          if (cfg && !cfg.enabled) return null;

          if (key === "recently_played") {
            if (recentTracks.length === 0) return null;
            return (
              <section key={key}>
                <SectionHeader title={cfg?.label || "Recently Played"} href="/library" />
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
                  {recentTracks.slice(0, 6).map((track) => (
                    <TrackCard
                      key={track.id}
                      track={track}
                      contextQueue={recentTracks}
                      downloadPolicy={policy}
                    />
                  ))}
                </div>
              </section>
            );
          }

          if (key === "trending_songs") {
            if (trendingTracks.length === 0) return null;
            return (
              <section key={key}>
                <SectionHeader title={cfg?.label || "Trending Songs"} href="/trending" />
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
                  {trendingTracks.slice(0, 6).map((track) => (
                    <TrackCard
                      key={track.id}
                      track={track}
                      contextQueue={trendingTracks}
                      downloadPolicy={policy}
                    />
                  ))}
                </div>
              </section>
            );
          }

          if (key === "recommended") {
            if (recommendedTracks.length === 0) return null;
            return (
              <section key={key}>
                <SectionHeader title={cfg?.label || "Recommended For You"} href="/featured" />
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
                  {recommendedTracks.slice(0, 6).map((track) => (
                    <TrackCard
                      key={track.id}
                      track={track}
                      contextQueue={recommendedTracks}
                      downloadPolicy={policy}
                    />
                  ))}
                </div>
              </section>
            );
          }

          if (key === "popular_artists") {
            if (artists.length === 0) return null;
            return (
              <section key={key}>
                <SectionHeader title={cfg?.label || "Popular Artists"} href="/artists" />
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
                  {artists.slice(0, 6).map((artist) => (
                    <ArtistCard key={artist.id} artist={artist} />
                  ))}
                </div>
              </section>
            );
          }

          if (key === "new_releases") {
            if (allTracks.length === 0) return null;
            return (
              <section key={key}>
                <SectionHeader title={cfg?.label || "New Releases"} href="/recent" />
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
                  {allTracks.slice(0, 6).map((track) => (
                    <TrackCard
                      key={track.id}
                      track={track}
                      contextQueue={allTracks}
                      downloadPolicy={policy}
                    />
                  ))}
                </div>
              </section>
            );
          }

          if (key === "featured_albums") {
            if (albums.length === 0) return null;
            return (
              <section key={key}>
                <SectionHeader title={cfg?.label || "Featured Albums"} href="/albums" />
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
                  {albums.slice(0, 6).map((album) => (
                    <AlbumCard key={album.id} album={album} />
                  ))}
                </div>
              </section>
            );
          }

          if (key === "trending_playlists") {
            if (playlists.length === 0) return null;
            return (
              <section key={key}>
                <SectionHeader title={cfg?.label || "Trending Playlists"} href="/playlists" />
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
                  {playlists.slice(0, 6).map((playlist) => (
                    <PlaylistCard key={playlist.id} playlist={playlist} />
                  ))}
                </div>
              </section>
            );
          }

          const genreInfo = GENRE_SECTION_MAP[key];
          if (genreInfo) {
            const matched = allTracks.filter(
              (t) => t.genre?.slug === genreInfo.slug
            );
            if (matched.length === 0) return null;
            return (
              <section key={key}>
                <SectionHeader
                  title={cfg?.label || genreInfo.title}
                  href={`/genres/view/?slug=${encodeURIComponent(genreInfo.slug)}`}
                />
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
                  {matched.slice(0, 6).map((track) => (
                    <TrackCard
                      key={track.id}
                      track={track}
                      contextQueue={matched}
                      downloadPolicy={policy}
                    />
                  ))}
                </div>
              </section>
            );
          }

          return null;
        })
      )}
    </div>
  );
}

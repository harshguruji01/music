import type { Metadata } from "next";
import { PlaylistSlugView } from "@/components/music/PlaylistSlugView";
import { BRAND_CONFIG, getSupabaseConfigValues } from "@/lib/supabase/config";

export const dynamicParams = false;

interface StaticPlaylistRow {
  slug: string;
  title?: string;
  description?: string | null;
  cover_url?: string | null;
}

async function fetchPublishedPlaylistSlugs(): Promise<StaticPlaylistRow[]> {
  try {
    const { url, anonKey } = getSupabaseConfigValues();
    const res = await fetch(
      `${url.replace(/\/$/, "")}/rest/v1/playlists?is_published=eq.true&select=slug,title,description,cover_url&limit=1000`,
      {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
      }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as StaticPlaylistRow[];
    return Array.isArray(data) ? data.filter((r) => Boolean(r.slug)) : [];
  } catch {
    return [];
  }
}

export async function generateStaticParams(): Promise<Array<{ slug: string }>> {
  const rows = await fetchPublishedPlaylistSlugs();
  if (rows.length === 0) {
    return [{ slug: "featured" }];
  }
  return rows.map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const rows = await fetchPublishedPlaylistSlugs();
  const match = rows.find((r) => r.slug === slug);
  const title = match?.title ? `${match.title} — ${BRAND_CONFIG.name}` : `Playlist on ${BRAND_CONFIG.name}`;
  const description = match?.description || `Listen to curated playlists on ${BRAND_CONFIG.name}.`;
  const image = match?.cover_url || BRAND_CONFIG.logoPath;
  const canonicalUrl = `${BRAND_CONFIG.siteUrl}/playlists/${encodeURIComponent(slug)}/`;

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: { title, description, url: canonicalUrl, images: [{ url: image }] },
  };
}

export default async function DedicatedPlaylistPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <PlaylistSlugView slug={decodeURIComponent(slug)} />;
}

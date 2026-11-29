import rawCatalog from "@/data/repo-catalog.json";
import type { Album, Artist, Track } from "@/types/music";

interface RepoCatalogShape {
  generated_at: string;
  tracks: Track[];
  artists: Artist[];
  albums: Album[];
}

const catalog = rawCatalog as unknown as RepoCatalogShape;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuidString(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function isRepoCatalogTrackId(trackId: string): boolean {
  return trackId.startsWith("repo-track-") || !isUuidString(trackId);
}

export function getAllRepoTracks(): Track[] {
  return Array.isArray(catalog.tracks) ? catalog.tracks : [];
}

export function getAllRepoArtists(): Artist[] {
  return Array.isArray(catalog.artists) ? catalog.artists : [];
}

export function getAllRepoAlbums(): Album[] {
  return Array.isArray(catalog.albums) ? catalog.albums : [];
}

export function sortAndFilterTracks(
  tracks: Track[],
  options?: {
    featuredOnly?: boolean;
    genreSlug?: string;
    sortBy?: "recent" | "trending" | "title";
    limit?: number;
  }
): Track[] {
  let result = tracks;
  if (options?.featuredOnly) {
    result = result.filter((t) => t.is_featured);
  }
  if (options?.genreSlug) {
    result = result.filter((t) => t.genre?.slug === options.genreSlug);
  }

  const sorted = [...result];
  if (options?.sortBy === "trending") {
    sorted.sort((a, b) => (b.play_count || 0) - (a.play_count || 0));
  } else if (options?.sortBy === "title") {
    sorted.sort((a, b) => a.title.localeCompare(b.title));
  } else {
    sorted.sort((a, b) => {
      const ta = new Date(a.created_at || 0).getTime();
      const tb = new Date(b.created_at || 0).getTime();
      return tb - ta;
    });
  }

  if (options?.limit && options.limit > 0) {
    return sorted.slice(0, options.limit);
  }
  return sorted;
}

export function mergeUniqueByKey<T>(primary: T[], secondary: T[], keyFn: (item: T) => string): T[] {
  const seen = new Set<string>();
  const merged: T[] = [];
  for (const item of primary) {
    const k = keyFn(item);
    if (!seen.has(k)) {
      seen.add(k);
      merged.push(item);
    }
  }
  for (const item of secondary) {
    const k = keyFn(item);
    if (!seen.has(k)) {
      seen.add(k);
      merged.push(item);
    }
  }
  return merged;
}

export function getRepoTrackBySlug(slug: string): { track: Track | null; related: Track[] } {
  const tracks = getAllRepoTracks();
  const track = tracks.find((t) => t.slug === slug) || null;
  if (!track) return { track: null, related: [] };

  const sameArtistOrGenre = tracks.filter(
    (t) => t.id !== track.id && (t.artist_id === track.artist_id || t.genre_id === track.genre_id)
  );
  const related = (sameArtistOrGenre.length > 0 ? sameArtistOrGenre : tracks.filter((t) => t.id !== track.id)).slice(
    0,
    8
  );
  return { track, related };
}

export function getRepoArtistBySlug(slug: string): { artist: Artist | null; tracks: Track[]; albums: Album[] } {
  const artist = getAllRepoArtists().find((a) => a.slug === slug) || null;
  if (!artist) return { artist: null, tracks: [], albums: [] };

  const tracks = getAllRepoTracks()
    .filter((t) => t.artist_id === artist.id || t.artist?.slug === slug)
    .sort((a, b) => (b.play_count || 0) - (a.play_count || 0));
  const albums = getAllRepoAlbums().filter((al) => al.artist_id === artist.id || al.artist?.slug === slug);
  return { artist, tracks, albums };
}

export function getRepoAlbumBySlug(slug: string): { album: Album | null; tracks: Track[] } {
  const album = getAllRepoAlbums().find((al) => al.slug === slug) || null;
  if (!album) return { album: null, tracks: [] };

  const tracks = getAllRepoTracks().filter((t) => t.album_id === album.id || t.album?.slug === slug);
  return { album, tracks };
}

export function resolveRepoTracksByIds(ids: string[]): Track[] {
  if (ids.length === 0) return [];
  const byId = new Map(getAllRepoTracks().map((t) => [t.id, t]));
  const found: Track[] = [];
  for (const id of ids) {
    const match = byId.get(id);
    if (match) found.push(match);
  }
  return found;
}

export function searchRepoCatalog(opts: {
  q?: string;
  type?: "all" | "songs" | "artists" | "albums" | "playlists" | "genres";
  genreSlug?: string;
  limit?: number;
}): { tracks: Track[]; artists: Artist[]; albums: Album[] } {
  const q = (opts.q || "").trim().toLowerCase();
  const type = opts.type || "all";
  const limit = opts.limit || 40;
  const shouldSearch = (target: string) => type === "all" || type === target;

  let tracks: Track[] = [];
  if (shouldSearch("songs")) {
    tracks = getAllRepoTracks().filter((t) => {
      if (opts.genreSlug && t.genre?.slug !== opts.genreSlug) return false;
      if (!q) return true;
      const haystack = [
        t.title,
        t.artist?.name,
        t.album?.title,
        t.genre?.name,
        t.language,
        t.description,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
    tracks = sortAndFilterTracks(tracks, { sortBy: "trending", limit });
  }

  let artists: Artist[] = [];
  if (shouldSearch("artists")) {
    artists = getAllRepoArtists()
      .filter((a) => !q || a.name.toLowerCase().includes(q) || (a.bio || "").toLowerCase().includes(q))
      .slice(0, limit);
  }

  let albums: Album[] = [];
  if (shouldSearch("albums")) {
    albums = getAllRepoAlbums()
      .filter(
        (al) =>
          !q ||
          al.title.toLowerCase().includes(q) ||
          (al.artist?.name || "").toLowerCase().includes(q)
      )
      .slice(0, limit);
  }

  return { tracks, artists, albums };
}

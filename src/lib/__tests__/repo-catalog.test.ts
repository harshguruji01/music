import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  getAllRepoAlbums,
  getAllRepoArtists,
  getAllRepoTracks,
  getRepoAlbumBySlug,
  getRepoArtistBySlug,
  getRepoTrackBySlug,
  isRepoCatalogTrackId,
  resolveRepoTracksByIds,
  searchRepoCatalog,
} from "../repo-catalog";

describe("repo-catalog integration", () => {
  it("loads all imported tracks with valid metadata and existing public files", () => {
    const tracks = getAllRepoTracks();
    expect(tracks.length).toBeGreaterThan(200);

    const publicDir = path.resolve(process.cwd(), "public");
    const slugs = new Set<string>();
    const ids = new Set<string>();

    for (const track of tracks) {
      expect(track.id).toBeTruthy();
      expect(isRepoCatalogTrackId(track.id)).toBe(true);
      expect(track.slug).toMatch(/^[a-z0-9-]+$/);
      expect(slugs.has(track.slug)).toBe(false);
      expect(ids.has(track.id)).toBe(false);
      slugs.add(track.slug);
      ids.add(track.id);

      expect(track.title.length).toBeGreaterThan(0);
      expect(track.duration_seconds).toBeGreaterThan(0);
      expect(track.is_published).toBe(true);
      expect(track.audio_url).toMatch(/^\/repo-music\/audio\//);

      const audioDiskPath = path.join(publicDir, track.audio_url!.replace(/^\//, ""));
      expect(fs.existsSync(audioDiskPath)).toBe(true);

      if (track.cover_url) {
        const coverDiskPath = path.join(publicDir, track.cover_url.replace(/^\//, ""));
        expect(fs.existsSync(coverDiskPath)).toBe(true);
      }
    }
  });

  it("extracts artists, albums, covers, and supports lookup/search", () => {
    const artists = getAllRepoArtists();
    const albums = getAllRepoAlbums();
    const tracks = getAllRepoTracks();

    expect(artists.length).toBeGreaterThan(50);
    expect(albums.length).toBeGreaterThan(20);
    expect(tracks.some((t) => Boolean(t.cover_url))).toBe(true);

    const sample = tracks[0];
    const songLookup = getRepoTrackBySlug(sample.slug);
    expect(songLookup.track?.id).toBe(sample.id);

    const artistLookup = getRepoArtistBySlug(artists[0].slug);
    expect(artistLookup.artist?.id).toBe(artists[0].id);
    expect(artistLookup.tracks.length).toBeGreaterThan(0);

    const albumLookup = getRepoAlbumBySlug(albums[0].slug);
    expect(albumLookup.album?.id).toBe(albums[0].id);
    expect(albumLookup.tracks.length).toBeGreaterThan(0);

    const resolved = resolveRepoTracksByIds([sample.id, "non-existent"]);
    expect(resolved.map((t) => t.id)).toEqual([sample.id]);

    const searchRes = searchRepoCatalog({ q: sample.title.slice(0, 6), type: "songs" });
    expect(searchRes.tracks.length).toBeGreaterThan(0);
  });
});

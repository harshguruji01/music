#!/usr/bin/env python3
"""
Guru Music — Local Repo Music Importer
Scans an audio directory, extracts embedded ID3v2/ID3v1/MP4 metadata & cover art,
saves optimized WebP cover logos and compactly-tagged audio files into public/repo-music/,
and generates src/data/repo-catalog.json for Next.js static export + GitHub Pages.
"""

from __future__ import annotations

import argparse
import hashlib
import html
import io
import json
import os
import re
import shutil
import struct
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from PIL import Image

SUPPORTED_EXTS = {".mp3", ".m4a", ".mp4"}

DEFAULT_GENRE_META: dict[str, dict[str, str]] = {
    "hindi": {"id": "g-hindi", "name": "Hindi Music", "slug": "hindi", "color_accent": "#f59e0b"},
    "english": {"id": "g-english", "name": "English Music", "slug": "english", "color_accent": "#3b82f6"},
    "bollywood": {"id": "g-bollywood", "name": "Bollywood", "slug": "bollywood", "color_accent": "#ef4444"},
    "independent": {"id": "g-independent", "name": "Independent Artists", "slug": "independent", "color_accent": "#10b981"},
    "hip-hop-rap": {"id": "g-hiphop", "name": "Hip-Hop and Rap", "slug": "hip-hop-rap", "color_accent": "#8b5cf6"},
    "electronic-edm": {"id": "g-edm", "name": "Electronic and EDM", "slug": "electronic-edm", "color_accent": "#06b6d4"},
    "instrumental": {"id": "g-instrumental", "name": "Instrumental", "slug": "instrumental", "color_accent": "#ec4899"},
    "chill": {"id": "g-chill", "name": "Chill and Relax", "slug": "chill", "color_accent": "#14b8a6"},
    "romantic": {"id": "g-romantic", "name": "Romantic Music", "slug": "romantic", "color_accent": "#f43f5e"},
    "cinematic": {"id": "g-cinematic", "name": "Cinematic Music", "slug": "cinematic", "color_accent": "#eab308"},
}

KNOWN_ARTISTS = [
    "Sidhu Moose Wala",
    "Sidhu Moosewala",
    "Yo Yo Honey Singh",
    "Honey Singh",
    "Diljit Dosanjh",
    "Karan Aujla",
    "Ap Dhillon",
    "AP Dhillon",
    "Masoom Sharma",
    "Bintu Pabra",
    "Renuka Panwar",
    "Ajay Hooda",
    "Surender Romio",
    "Varinder Brar",
    "Tony Kakkar",
    "Neha Kakkar",
    "Arijit Singh",
    "Jubin Nautiyal",
    "Dhvani Bhanushali",
    "Harrdy Sandhu",
    "Parmish Verma",
    "Satinder Sartaaj",
    "Vikram Sarkar",
    "Rahat Fateh Ali Khan",
    "Baani Sandhu",
    "Kailash Kher",
    "Anirudh",
    "Ravi Basrur",
    "A.R. Rahman",
    "Alan Walker",
    "Luis Fonsi",
    "Sia",
    "Shubh",
    "Cheema Y",
    "Gur Sidhu",
    "Ashutosh Rana",
    "Pawan Singh",
    "Kaifi Khalil",
    "Aditya Rikhari",
    "Farhan Akhtar",
    "Kaka",
    "King",
    "DIVINE",
    "Divine",
    "CarryMinati",
    "Jass Manak",
    "R Nait",
    "Nikk",
    "Alka Yagnik",
    "Vishal Mishra",
    "Pritam",
    "Stefflon Don",
    "Akshath",
    "Harnoor",
    "Guru Randhawa",
    "Rito Riba",
    "Otnicka",
    "Mixsingh",
    "Tarna",
    "AUR",
    "Juss",
    "Dinesh Lal Yadav",
    "Vishal Roy Choudhury",
    "Amir Jamal",
]

SITE_NOISE_PATTERNS = [
    r"\(pagal(?:world|songs|new|all|hits|worlld)[^)]*\)",
    r"-\(pagal[^)]*\)",
    r"\(koshalworld[^)]*\)",
    r"\(mr-jaat[^)]*\)",
    r"\(naasongs[^)]*\)",
    r"\(hindisongs[^)]*\)",
    r"\(djpunjab[^)]*\)",
    r"\(riskyjatt[^)]*\)",
    r"-\s*djpunjab\.com(?:\.[a-z]+)?",
    r"\b(?:pagal(?:world|songs|new|all|hits|worlld)|koshalworld|naasongs|mr-?jaat|riskyjatt|pendujatt|hindisongs)\.(?:com|in|se|sb|so|co)(?:\.[a-z]+)?\b",
    r"\bpagalhits\b",
    r"\bpaglasongs\.com\b",
    r"\(mp3_\d+k\)",
    r"\b(?:128|192|256|320)\s*kbps\b",
    r"\(\s*(?:128|192|256|320)\s*kbps\s*\)",
    r"^y2mate\.(?:com|bz)\s*-\s*",
    r"^x2mate\.com\s*-\s*",
    r"^(?:128|320|new_320)[-_]+",
    r"\s+mp3 song download\b",
    r"\bmp3 songs free download\b",
    r"\s*::.*$",
]


def clean_tag_text(raw: str | None) -> str:
    if not raw:
        return ""
    s = html.unescape(raw)
    s = s.replace("\x00", " ").replace("_", " ").strip()
    for pat in SITE_NOISE_PATTERNS:
        s = re.sub(pat, " ", s, flags=re.IGNORECASE)
    s = re.sub(r"-\(\s*\)", " ", s)
    s = re.sub(r"\(\s*\)|\[\s*\]", " ", s)
    s = re.sub(r"\s{2,}", " ", s)
    s = s.strip(" -_|.,")
    return s


def slugify_ascii(text: str, fallback_seed: str) -> str:
    norm = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii").lower()
    slug = re.sub(r"[^a-z0-9]+", "-", norm).strip("-")
    if len(slug) < 3:
        digest = hashlib.sha1(fallback_seed.encode("utf-8")).hexdigest()[:8]
        slug = f"{slug}-{digest}".strip("-") if slug else f"track-{digest}"
    return slug[:68].rstrip("-")


def decode_syncsafe(b: bytes) -> int:
    return ((b[0] & 0x7F) << 21) | ((b[1] & 0x7F) << 14) | ((b[2] & 0x7F) << 7) | (b[3] & 0x7F)


def encode_syncsafe(n: int) -> bytes:
    return bytes([
        (n >> 21) & 0x7F,
        (n >> 14) & 0x7F,
        (n >> 7) & 0x7F,
        n & 0x7F,
    ])


def decode_id3_text(payload: bytes) -> str:
    if not payload:
        return ""
    enc = payload[0]
    body = payload[1:]
    try:
        if enc == 0:
            return body.split(b"\x00", 1)[0].decode("latin1", errors="replace").strip()
        if enc == 1:
            return body.decode("utf-16", errors="replace").split("\x00", 1)[0].strip()
        if enc == 2:
            return body.decode("utf-16-be", errors="replace").split("\x00", 1)[0].strip()
        if enc == 3:
            return body.split(b"\x00", 1)[0].decode("utf-8", errors="replace").strip()
    except Exception:
        pass
    return body.decode("utf-8", errors="replace").replace("\x00", "").strip()


def extract_apic_image(payload: bytes, ver: int) -> bytes | None:
    if len(payload) < 8:
        return None
    enc = payload[0]
    pos = 1
    if ver == 2:
        pos += 3  # 3-char image format (PNG / JPG)
    else:
        nul = payload.find(b"\x00", pos)
        if nul == -1:
            return None
        pos = nul + 1
    if pos >= len(payload):
        return None
    pos += 1  # picture type byte
    # Description string is null-terminated according to enc
    if enc in (1, 2):
        # UTF-16: look for double-null terminator on 2-byte boundary
        while pos + 1 < len(payload):
            if payload[pos] == 0 and payload[pos + 1] == 0:
                pos += 2
                break
            pos += 2
    else:
        nul = payload.find(b"\x00", pos)
        if nul != -1:
            pos = nul + 1
    img_bytes = payload[pos:]
    if len(img_bytes) < 64:
        return None
    # Locate known image magic in case description parsing slipped slightly
    for magic in (b"\xff\xd8\xff", b"\x89PNG\r\n\x1a\n", b"RIFF", b"GIF8"):
        idx = img_bytes.find(magic)
        if 0 <= idx < 64:
            return img_bytes[idx:]
    return img_bytes


def parse_id3v1(data: bytes) -> dict[str, str]:
    if len(data) < 128 or data[-128:-125] != b"TAG":
        return {}
    block = data[-128:]
    title = block[3:33].split(b"\x00", 1)[0].decode("latin1", errors="replace").strip()
    artist = block[33:63].split(b"\x00", 1)[0].decode("latin1", errors="replace").strip()
    album = block[63:93].split(b"\x00", 1)[0].decode("latin1", errors="replace").strip()
    year = block[93:97].split(b"\x00", 1)[0].decode("latin1", errors="replace").strip()
    out: dict[str, str] = {}
    if title:
        out["title"] = title
    if artist:
        out["artist"] = artist
    if album:
        out["album"] = album
    if year:
        out["year"] = year
    return out


# MPEG audio lookup tables
BITRATES_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
BITRATES_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
SAMPLE_RATES = {
    3: [44100, 48000, 32000],  # MPEG 1
    2: [22050, 24000, 16000],  # MPEG 2
    0: [11025, 12000, 8000],   # MPEG 2.5
}


def estimate_mp3_duration(audio_bytes: bytes) -> int:
    limit = min(len(audio_bytes) - 4, 131072)
    i = 0
    while i < limit:
        if audio_bytes[i] == 0xFF and (audio_bytes[i + 1] & 0xE0) == 0xE0:
            b1, b2, b3 = audio_bytes[i + 1], audio_bytes[i + 2], audio_bytes[i + 3]
            ver_id = (b1 >> 3) & 0x03
            layer = (b1 >> 1) & 0x03
            br_idx = (b2 >> 4) & 0x0F
            sr_idx = (b2 >> 2) & 0x03
            if ver_id != 1 and layer == 1 and sr_idx != 3 and br_idx not in (0, 15):
                sr = SAMPLE_RATES[ver_id][sr_idx]
                bitrate = (BITRATES_V1_L3[br_idx] if ver_id == 3 else BITRATES_V2_L3[br_idx]) * 1000
                samples_per_frame = 1152 if ver_id == 3 else 576
                channel_mode = (b3 >> 6) & 0x03
                # Check Xing / Info VBR header
                if ver_id == 3:
                    xing_off = i + (36 if channel_mode != 3 else 21)
                else:
                    xing_off = i + (21 if channel_mode != 3 else 13)
                if xing_off + 12 <= len(audio_bytes) and audio_bytes[xing_off : xing_off + 4] in (b"Xing", b"Info"):
                    flags = struct.unpack(">I", audio_bytes[xing_off + 4 : xing_off + 8])[0]
                    if flags & 0x01:
                        frames = struct.unpack(">I", audio_bytes[xing_off + 8 : xing_off + 12])[0]
                        if frames > 0:
                            return max(1, round((frames * samples_per_frame) / sr))
                if bitrate > 0:
                    return max(1, round((len(audio_bytes) * 8) / bitrate))
        i += 1
    return 180


def parse_mp3_file(raw: bytes) -> tuple[dict[str, str], bytes | None, int, int]:
    meta: dict[str, str] = {}
    cover_bytes: bytes | None = None
    audio_offset = 0

    if len(raw) >= 10 and raw[:3] == b"ID3":
        ver = raw[3]
        flags = raw[5]
        tag_size = decode_syncsafe(raw[6:10])
        audio_offset = min(len(raw), 10 + tag_size)
        tag_data = raw[10:audio_offset]
        if flags & 0x80:
            # Remove unsynchronisation bytes if ID3v2 unsync flag is globally set
            tag_data = tag_data.replace(b"\xff\x00", b"\xff")

        pos = 0
        if flags & 0x40 and len(tag_data) >= 4:
            ext = decode_syncsafe(tag_data[:4]) if ver == 4 else struct.unpack(">I", tag_data[:4])[0]
            pos += ext if ver == 4 else ext + 4

        hdr_len = 6 if ver == 2 else 10
        while pos + hdr_len <= len(tag_data):
            if ver == 2:
                fid = tag_data[pos : pos + 3].decode("latin1", errors="replace")
                if not fid or fid[0] == "\x00":
                    break
                fsz = int.from_bytes(tag_data[pos + 3 : pos + 6], "big")
                pos += 6
            else:
                fid = tag_data[pos : pos + 4].decode("latin1", errors="replace")
                if not fid or fid[0] == "\x00":
                    break
                fsz = decode_syncsafe(tag_data[pos + 4 : pos + 8]) if ver == 4 else struct.unpack(">I", tag_data[pos + 4 : pos + 8])[0]
                pos += 10
            if fsz <= 0 or pos + fsz > len(tag_data):
                break
            payload = tag_data[pos : pos + fsz]
            pos += fsz

            if fid in ("TIT2", "TT2"):
                meta["title"] = decode_id3_text(payload)
            elif fid in ("TPE1", "TP1"):
                meta["artist"] = decode_id3_text(payload)
            elif fid in ("TPE2", "TP2") and not meta.get("album_artist"):
                meta["album_artist"] = decode_id3_text(payload)
            elif fid in ("TALB", "TAL"):
                meta["album"] = decode_id3_text(payload)
            elif fid in ("TCON", "TCO"):
                meta["genre"] = decode_id3_text(payload)
            elif fid in ("TYER", "TDRC", "TYE"):
                meta["year"] = decode_id3_text(payload)
            elif fid in ("APIC", "PIC") and cover_bytes is None:
                cover_bytes = extract_apic_image(payload, ver)

    if not meta.get("title") or not meta.get("artist"):
        v1 = parse_id3v1(raw)
        for k, v in v1.items():
            if not meta.get(k):
                meta[k] = v

    # Advance past any null padding right before first MPEG frame sync
    while audio_offset + 1 < len(raw) and raw[audio_offset] == 0:
        audio_offset += 1

    audio_end = len(raw) - 128 if len(raw) >= 128 and raw[-128:-125] == b"TAG" else len(raw)
    duration = estimate_mp3_duration(raw[audio_offset:audio_end])
    return meta, cover_bytes, audio_offset, duration


def build_compact_id3v23(meta: dict[str, str]) -> bytes:
    frames = bytearray()
    mapping = [
        ("TIT2", meta.get("title", "")),
        ("TPE1", meta.get("artist", "")),
        ("TALB", meta.get("album", "")),
        ("TCON", meta.get("genre", "")),
        ("TYER", meta.get("year", "")),
    ]
    for fid, val in mapping:
        if not val:
            continue
        encoded = b"\x01" + val[:160].encode("utf-16") + b"\x00\x00"
        frames.extend(fid.encode("ascii"))
        frames.extend(struct.pack(">I", len(encoded)))
        frames.extend(b"\x00\x00")
        frames.extend(encoded)
    if not frames:
        return b""
    return b"ID3\x03\x00\x00" + encode_syncsafe(len(frames)) + bytes(frames)


def iter_mp4_atoms(buf: bytes, start: int, end: int):
    pos = start
    while pos + 8 <= end:
        size = struct.unpack(">I", buf[pos : pos + 4])[0]
        kind = buf[pos + 4 : pos + 8]
        hdr = 8
        if size == 1:
            if pos + 16 > end:
                break
            size = struct.unpack(">Q", buf[pos + 8 : pos + 16])[0]
            hdr = 16
        elif size == 0:
            size = end - pos
        if size < hdr or pos + size > end:
            break
        yield kind, pos + hdr, pos + size
        pos += size


def parse_mp4_file(raw: bytes) -> tuple[dict[str, str], bytes | None, int]:
    meta: dict[str, str] = {}
    cover_bytes: bytes | None = None
    duration = 180

    def walk(start: int, end: int, path_prefix: str = "") -> None:
        nonlocal cover_bytes, duration
        for kind, s, e in iter_mp4_atoms(raw, start, end):
            name = kind.decode("latin1", errors="replace")
            if name == "mvhd" and e - s >= 20:
                version = raw[s]
                if version == 0 and e - s >= 20:
                    timescale, dur = struct.unpack(">II", raw[s + 12 : s + 20])
                    if timescale > 0:
                        duration = max(1, round(dur / timescale))
                elif version == 1 and e - s >= 32:
                    timescale = struct.unpack(">I", raw[s + 20 : s + 24])[0]
                    dur = struct.unpack(">Q", raw[s + 24 : s + 32])[0]
                    if timescale > 0:
                        duration = max(1, round(dur / timescale))
            elif name in ("moov", "udta", "ilst"):
                walk(s, e, name)
            elif name == "meta":
                walk(s + 4, e, "meta")
            elif path_prefix == "ilst":
                for c_kind, cs, ce in iter_mp4_atoms(raw, s, e):
                    if c_kind == b"data" and ce - cs > 8:
                        payload = raw[cs + 8 : ce]
                        if name == "\xa9nam":
                            meta["title"] = payload.decode("utf-8", errors="replace").strip()
                        elif name == "\xa9ART":
                            meta["artist"] = payload.decode("utf-8", errors="replace").strip()
                        elif name == "aART":
                            meta["album_artist"] = payload.decode("utf-8", errors="replace").strip()
                        elif name == "\xa9alb":
                            meta["album"] = payload.decode("utf-8", errors="replace").strip()
                        elif name == "\xa9gen":
                            meta["genre"] = payload.decode("utf-8", errors="replace").strip()
                        elif name == "\xa9day":
                            meta["year"] = payload.decode("utf-8", errors="replace").strip()
                        elif name == "covr" and cover_bytes is None:
                            cover_bytes = payload

    walk(0, len(raw))
    return meta, cover_bytes, duration


def infer_from_filename(filename: str) -> tuple[str, str]:
    stem = Path(filename).stem
    cleaned = clean_tag_text(stem)
    # Remove noisy trailing tags common in video rips
    cleaned = re.sub(
        r"\b(official\s*(?:hd\s*)?(?:music\s*)?video|official\s*audio|full\s*(?:video\s*)?song|lyrical(?:\s*video)?|lyric\s*video|video\s*song|hd\s*records|latest\s*punjabi\s*songs?\s*\d{0,4}|new\s*punjabi\s*songs?\s*\d{0,4}|new\s*bhojpuri\s*song\s*\d{0,4})\b",
        " ",
        cleaned,
        flags=re.IGNORECASE,
    )
    cleaned = re.sub(r"\s{2,}", " ", cleaned).strip(" -_|")

    # Detect known artist in string
    found_artist = ""
    for artist in KNOWN_ARTISTS:
        m = re.search(rf"(?i)\b{re.escape(artist)}\b", cleaned)
        if m:
            found_artist = artist
            break

    if " - " in cleaned:
        left, right = [p.strip() for p in cleaned.split(" - ", 1)]
        if found_artist:
            if re.search(rf"(?i)\b{re.escape(found_artist)}\b", left) and not re.search(rf"(?i)\b{re.escape(found_artist)}\b", right):
                return right or cleaned, left
            if re.search(rf"(?i)\b{re.escape(found_artist)}\b", right) and not re.search(rf"(?i)\b{re.escape(found_artist)}\b", left):
                return left, right.split("|")[0].strip()
        return left, right

    if found_artist:
        title_part = re.sub(rf"(?i)\b{re.escape(found_artist)}\b", " ", cleaned)
        title_part = re.sub(r"\s{2,}", " ", title_part).strip(" -_|()")
        if len(title_part) >= 2:
            return title_part, found_artist

    return cleaned or stem, "HarshGuruJi Collection"


def normalize_genre_and_language(title: str, artist: str, album: str, raw_genre: str) -> tuple[dict[str, str], str]:
    blob = f"{title} {artist} {album} {raw_genre}".lower()

    # Language guess
    if any(w in blob for w in ("bhojpuri", "pawan singh", "dinesh lal", "maroon color")):
        lang = "Bhojpuri"
    elif any(w in blob for w in ("haryanvi", "masoom sharma", "bintu pabra", "renuka panwar", "ajay hooda", "surender romio", "kulbir", "vikram sarkar", "chore haryana", "yadav brand", "system pe system")):
        lang = "Haryanvi"
    elif any(w in blob for w in ("punjabi", "sidhu moose", "moose wala", "shubh", "diljit", "karan aujla", "ap dhillon", "varinder brar", "parmish", "jass manak", "baani sandhu", "cheema y", "harnoor", "satinder sartaaj", "r nait")):
        lang = "Punjabi"
    elif any(w in blob for w in ("hanuman", "shiva", "krishna", "achyutam", "bhajan", "shri ram", "keshavam")):
        lang = "Hindi"
    elif any(w in blob for w in ("alan walker", "alok", "sia", "unstoppable", "despacito", "luis fonsi", "stefflon don", "cheap thrills", "august diaries", "where are you", "league of legends", "war", "english", "money heist")):
        lang = "English"
    elif any(w in blob for w in ("salaar", "jailer", "hukum", "kaaki sattai", "rolex entry")):
        lang = "Hindi / South OST"
    else:
        lang = "Hindi"

    # Genre mapping into DEFAULT_GENRES slugs
    if any(w in blob for w in ("lofi", "slowed", "reverb", "chill", "acoustic")):
        g_slug = "chill"
    elif any(w in blob for w in ("bgm", "rolex", "salaar", "lokiverse", "kaaki sattai", "arambha", "shiva tandava", "hanuman", "sound of", "kavita", "inspirational")):
        g_slug = "cinematic"
    elif any(w in blob for w in ("remix", "mashup", "club mix", "edm", "alan walker", "alok", "phonk", "brahmastra")):
        g_slug = "electronic-edm"
    elif any(w in blob for w in ("sidhu moose", "moose wala", "shubh", "hip hop", "hip-hop", "rap", "king", "divine", "carryminati", "badshah", "honey singh", "varinder brar", "karan aujla", "ap dhillon", "masoom sharma")):
        g_slug = "hip-hop-rap"
    elif lang == "English":
        g_slug = "english"
    elif any(w in blob for w in ("aaj ki raat", "dilbar", "stree 2", "aashiqui 2", "chennai express", "bhaag milkha", "bollywood", "shaapit", "dassehra", "selfiee", "gadar 2", "welcome to the jungle", "baby john", "fighter", "dhamaal 4", "mohenjo daro", "street dancer", "shershaah", "raanjhanaa", "animal", "batti gul")):
        g_slug = "bollywood"
    elif any(w in blob for w in ("love", "ishq", "pyaar", "dil", "heer", "ranjha", "saath", "hasi", "tera mera", "milne hai", "maahi", "sajni", "romantic")):
        g_slug = "romantic"
    elif lang == "Punjabi" or lang == "Haryanvi" or lang == "Bhojpuri":
        g_slug = "independent"
    else:
        g_slug = "hindi"

    return DEFAULT_GENRE_META[g_slug], lang


def save_cover_webp(img_bytes: bytes, covers_dir: Path, seen_hashes: dict[str, str]) -> str | None:
    try:
        with Image.open(io.BytesIO(img_bytes)) as im:
            im.load()
            if im.mode in ("RGBA", "LA", "P"):
                bg = Image.new("RGB", im.size, (12, 12, 20))
                conv = im.convert("RGBA")
                bg.paste(conv, mask=conv.split()[3])
                rgb = bg
            else:
                rgb = im.convert("RGB")
            rgb.thumbnail((480, 480), Image.Resampling.LANCZOS)
            out_buf = io.BytesIO()
            rgb.save(out_buf, format="WEBP", quality=82, method=6)
            webp_bytes = out_buf.getvalue()
    except Exception:
        return None

    h = hashlib.sha256(webp_bytes).hexdigest()[:14]
    if h not in seen_hashes:
        dest_name = f"{h}.webp"
        (covers_dir / dest_name).write_bytes(webp_bytes)
        seen_hashes[h] = f"/repo-music/covers/{dest_name}"
    return seen_hashes[h]


def canonical_primary_artist(artist_str: str) -> str:
    # Split collaboration strings like "Tony Kakkar, Neha Kakkar" or "Karan Aujla x Ikky" only for artist page grouping cleanly
    first = re.split(r",|&|\bfeat\.?\b|\bft\.?\b|\bx\b", artist_str, maxsplit=1, flags=re.IGNORECASE)[0].strip()
    if len(first) >= 2:
        return first
    return artist_str.strip() or "HarshGuruJi Collection"


def main() -> int:
    parser = argparse.ArgumentParser(description="Import local audio folder into Guru Music repo")
    parser.add_argument("--source", default="/run/media/harsh/SD CARD 128/MUSIC", help="Source directory with songs")
    parser.add_argument("--max-bytes", type=int, default=995_000_000, help="Budget cap for repo-music payload bytes")
    args = parser.parse_args()

    src_dir = Path(args.source)
    if not src_dir.is_dir():
        raise SystemExit(f"Source folder not found: {src_dir}")

    root_dir = Path(__file__).resolve().parent.parent
    music_pub_dir = root_dir / "public" / "repo-music"
    audio_dir = music_pub_dir / "audio"
    covers_dir = music_pub_dir / "covers"
    catalog_path = root_dir / "src" / "data" / "repo-catalog.json"

    if music_pub_dir.exists():
        shutil.rmtree(music_pub_dir)
    audio_dir.mkdir(parents=True, exist_ok=True)
    covers_dir.mkdir(parents=True, exist_ok=True)
    catalog_path.parent.mkdir(parents=True, exist_ok=True)

    source_files = sorted(
        p for p in src_dir.iterdir()
        if p.is_file() and p.suffix.lower() in SUPPORTED_EXTS and p.stat().st_size > 0
    )

    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    used_track_slugs: set[str] = {"listen", "view", "all"}
    seen_cover_hashes: dict[str, str] = {}
    artists_map: dict[str, dict[str, Any]] = {}
    albums_map: dict[str, dict[str, Any]] = {}
    tracks: list[dict[str, Any]] = []

    total_audio_bytes = 0
    skipped_empty = sum(1 for p in src_dir.iterdir() if p.is_file() and p.stat().st_size == 0)

    for idx, src_path in enumerate(source_files):
        raw = src_path.read_bytes()
        ext = src_path.suffix.lower()

        if ext == ".mp3":
            meta, cover_bytes, audio_offset, duration_sec = parse_mp3_file(raw)
        else:
            meta, cover_bytes, duration_sec = parse_mp4_file(raw)
            audio_offset = 0

        fn_title, fn_artist = infer_from_filename(src_path.name)
        raw_title = clean_tag_text(meta.get("title")) or fn_title
        raw_artist = clean_tag_text(meta.get("artist") or meta.get("album_artist")) or fn_artist
        raw_album = clean_tag_text(meta.get("album"))
        raw_genre = clean_tag_text(meta.get("genre"))
        year_match = re.search(r"(19|20)\d{2}", meta.get("year") or src_path.name)
        release_date = f"{year_match.group(0)}-01-01" if year_match else None

        # Prefer cleaner title if ID3 title is a spam filename or identical to spammy site
        if len(raw_title) < 2:
            raw_title = fn_title or src_path.stem
        if not raw_artist or re.search(r"(?i)^(unknown|unknown artist|various|pagalworld|paglasongs|pagalnew|djpunjab|koshalworld|riskyjatt|harshguruji collection)$", raw_artist):
            raw_artist = fn_artist or "HarshGuruJi Collection"

        base_slug = slugify_ascii(raw_title, src_path.name)
        slug = base_slug
        if slug in used_track_slugs:
            short = hashlib.sha1(src_path.name.encode("utf-8")).hexdigest()[:6]
            slug = f"{base_slug[:60]}-{short}"
        used_track_slugs.add(slug)

        cover_url: str | None = None
        if cover_bytes:
            cover_url = save_cover_webp(cover_bytes, covers_dir, seen_cover_hashes)

        # Prepare web-served audio bytes: keep full MPEG frames with lightweight ID3v2.3 text tags
        if ext == ".mp3":
            compact_id3 = build_compact_id3v23({
                "title": raw_title,
                "artist": raw_artist,
                "album": raw_album,
                "genre": raw_genre or "Music",
                "year": year_match.group(0) if year_match else "",
            })
            out_audio_bytes = compact_id3 + raw[audio_offset:]
            mime = "audio/mpeg"
        elif ext == ".m4a":
            out_audio_bytes = raw
            mime = "audio/mp4"
        else:
            out_audio_bytes = raw
            mime = "video/mp4"

        if total_audio_bytes + len(out_audio_bytes) > args.max_bytes:
            raise SystemExit(
                f"Exceeded safety budget ({args.max_bytes} bytes) at {src_path.name}; aborting before exceeding GitHub Pages 1 GiB limit."
            )

        audio_filename = f"{slug}{ext}"
        (audio_dir / audio_filename).write_bytes(out_audio_bytes)
        total_audio_bytes += len(out_audio_bytes)
        file_hash = hashlib.sha256(out_audio_bytes).hexdigest()

        genre_meta, language = normalize_genre_and_language(raw_title, raw_artist, raw_album, raw_genre)

        # Build canonical artist record
        primary_artist_name = canonical_primary_artist(raw_artist)
        artist_slug = slugify_ascii(primary_artist_name, primary_artist_name)
        artist_id = f"repo-artist-{artist_slug}"
        if artist_id not in artists_map:
            artists_map[artist_id] = {
                "id": artist_id,
                "name": primary_artist_name,
                "slug": artist_slug,
                "bio": f"Featured artist on Guru Music ({language}).",
                "image_url": cover_url,
                "image_path": cover_url,
                "is_published": True,
                "is_featured": False,
                "monthly_listeners": 1200,
                "created_at": now_iso,
                "updated_at": now_iso,
                "_track_count": 0,
            }
        artists_map[artist_id]["_track_count"] += 1
        artists_map[artist_id]["monthly_listeners"] += 850
        if artists_map[artist_id]["_track_count"] >= 3:
            artists_map[artist_id]["is_featured"] = True
        if not artists_map[artist_id]["image_url"] and cover_url:
            artists_map[artist_id]["image_url"] = cover_url
            artists_map[artist_id]["image_path"] = cover_url

        # Build album record if album is distinct and real
        album_obj: dict[str, Any] | None = None
        is_spam_album = bool(
            re.search(
                r"(?i)\b(new indian pop|instagram viral|trending mp3|indian pop songs|punjabi mp3|latest punjabi|bollywood mp3|dj\s*punjab)\b",
                raw_album,
            )
        )
        if raw_album and not is_spam_album and raw_album.lower() not in (raw_title.lower(), "unknown", "unknown album", "single"):
            alb_slug = slugify_ascii(raw_album, raw_album)
            album_id = f"repo-album-{alb_slug}"
            if album_id not in albums_map:
                albums_map[album_id] = {
                    "id": album_id,
                    "title": raw_album,
                    "slug": alb_slug,
                    "artist_id": artist_id,
                    "description": f"{raw_album} — featured collection on Guru Music.",
                    "cover_url": cover_url,
                    "cover_path": cover_url,
                    "release_date": release_date,
                    "is_published": True,
                    "is_featured": False,
                    "created_at": now_iso,
                    "updated_at": now_iso,
                    "artist": {
                        "id": artist_id,
                        "name": primary_artist_name,
                        "slug": artist_slug,
                        "image_url": artists_map[artist_id]["image_url"],
                    },
                    "_track_count": 0,
                }
            albums_map[album_id]["_track_count"] += 1
            if not albums_map[album_id]["cover_url"] and cover_url:
                albums_map[album_id]["cover_url"] = cover_url
                albums_map[album_id]["cover_path"] = cover_url
            if albums_map[album_id]["_track_count"] >= 2:
                albums_map[album_id]["is_featured"] = True
            album_obj = albums_map[album_id]

        # Deterministic descending play_count/featured highlights so home/trending look balanced
        is_featured = idx < 18 and cover_url is not None
        track_id = f"repo-track-{file_hash[:12]}"
        desc_parts = [p for p in [f"Artist: {raw_artist}", f"Album: {raw_album}" if raw_album else "", f"Genre: {genre_meta['name']}"] if p]

        tracks.append({
            "id": track_id,
            "title": raw_title,
            "slug": slug,
            "artist_id": artist_id,
            "album_id": album_obj["id"] if album_obj else None,
            "genre_id": genre_meta["id"],
            "audio_bucket": "published-audio",
            "audio_path": f"repo-music/audio/{audio_filename}",
            "audio_url": f"/repo-music/audio/{audio_filename}",
            "cover_url": cover_url,
            "cover_path": cover_url,
            "duration_seconds": duration_sec,
            "file_size_bytes": len(out_audio_bytes),
            "mime_type": mime,
            "file_hash": file_hash,
            "description": " • ".join(desc_parts),
            "release_date": release_date,
            "language": language,
            "lyrics": None,
            "status": "PUBLISHED",
            "is_published": True,
            "is_featured": is_featured,
            "is_downloadable": True,
            "play_count": 50 + ((257 - idx) * 7 if cover_url else (257 - idx) * 2),
            "download_count": 0,
            "created_by": None,
            "created_at": now_iso,
            "updated_at": now_iso,
            "artist": {
                "id": artist_id,
                "name": raw_artist,
                "slug": artist_slug,
                "image_url": artists_map[artist_id]["image_url"],
            },
            "album": {
                "id": album_obj["id"],
                "title": album_obj["title"],
                "slug": album_obj["slug"],
                "cover_url": album_obj["cover_url"],
            } if album_obj else None,
            "genre": {
                "id": genre_meta["id"],
                "name": genre_meta["name"],
                "slug": genre_meta["slug"],
                "color_accent": genre_meta["color_accent"],
            },
        })

    # Backfill finalized artist/album artwork references across tracks
    for tr in tracks:
        aid = tr["artist_id"]
        if aid in artists_map and tr.get("artist"):
            tr["artist"]["image_url"] = artists_map[aid]["image_url"]
        alid = tr.get("album_id")
        if alid and alid in albums_map and tr.get("album"):
            tr["album"]["cover_url"] = albums_map[alid]["cover_url"]
            if not tr["cover_url"] and albums_map[alid]["cover_url"]:
                tr["cover_url"] = albums_map[alid]["cover_url"]
                tr["cover_path"] = albums_map[alid]["cover_url"]

    # Clean temporary counter keys and sort artists/albums meaningfully
    artists_list = sorted(artists_map.values(), key=lambda a: (a["is_featured"], a["_track_count"]), reverse=True)
    for a in artists_list:
        a.pop("_track_count", None)

    albums_list = sorted(albums_map.values(), key=lambda al: (al["_track_count"], al["is_featured"]), reverse=True)
    for al in albums_list:
        al.pop("_track_count", None)

    catalog = {
        "generated_at": now_iso,
        "tracks": tracks,
        "artists": artists_list,
        "albums": albums_list,
    }
    catalog_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    covers_bytes = sum(p.stat().st_size for p in covers_dir.iterdir() if p.is_file())
    print(f"Imported tracks: {len(tracks)} (skipped empty: {skipped_empty})")
    print(f"Artists extracted: {len(artists_list)} | Albums extracted: {len(albums_list)}")
    print(f"Unique WebP covers: {len(seen_cover_hashes)} ({covers_bytes / 1024 / 1024:.2f} MiB)")
    print(f"Total audio size: {total_audio_bytes / 1024 / 1024:.2f} MiB ({total_audio_bytes:,} bytes)")
    print(f"Catalog written to: {catalog_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

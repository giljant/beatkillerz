"""Pull production credits from Genius into data/credits.json + media/covers/ + media/artists/.

Usage:  python scripts/sync_credits.py

Reads scripts/credits.config.json. A song is listed when Genius credits the
collective or one of its members as producer, arranger, mixing or mastering
engineer, or names the collective as its label. Writer-only mentions are
skipped. A song Genius credits to someone else is added through extraCredits
in the config. View counts come from the YouTube video linked on the Genius
page (or from youtubeOverrides in the config), fetched with yt-dlp. Genius has
no Spotify links, so Spotify track ids are kept by hand in `spotify` in the
config (Genius song id -> track id). The artists named in the config get their
Genius profile photo, scaled down with ffmpeg.

Genius credits are community edited: fix mistakes there, or drop a song with
excludeSongIds, then rerun.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
COVER_DIR = ROOT / "media" / "covers"
ARTIST_DIR = ROOT / "media" / "artists"
ARTIST_PHOTO_WIDTH = 640
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
    "Accept": "application/json",
}
# Genius custom-performance labels that count as a credit, and the roles shown for them.
# A BEATKILLERZ label release is mixed and mastered by the crew, so it shows as Mix and Master.
ROLE_LABELS = {
    "producer": ["Production"],
    "Beatmaker": ["Production"],
    "Arranger": ["Arrangement"],
    "Mixing Engineer": ["Mix"],
    "Mastering Engineer": ["Master"],
    "Label": ["Mix", "Master"],
}
ROLE_ORDER = ["Production", "Arrangement", "Mix", "Master"]


def fetch(url: str) -> bytes:
    request = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


def api(path: str) -> dict:
    return json.loads(fetch(f"https://genius.com/api/{path}"))["response"]


def artist_song_ids(artist_id: int) -> list[int]:
    ids: list[int] = []
    page: int | None = 1
    while page:
        result = api(f"artists/{artist_id}/songs?per_page=50&page={page}")
        ids += [song["id"] for song in result["songs"]]
        page = result["next_page"]
    return ids


def clean_artist(name: str) -> str:
    """Drop Genius disambiguation suffixes such as 'Tami (SRB)'."""
    return re.sub(r"\s*\((?:[A-Z]{2,3}|BiH)\)$", "", name).strip()


def roles_by_credit(song: dict, names: dict[int, str]) -> dict[str, list[str]]:
    found: dict[str, set[str]] = {}
    for artist in song.get("producer_artists") or []:
        if artist["id"] in names:
            found.setdefault(names[artist["id"]], set()).add("Production")
    for performance in song.get("custom_performances") or []:
        roles = ROLE_LABELS.get(performance["label"])
        if not roles:
            continue
        for artist in performance["artists"]:
            if artist["id"] in names:
                found.setdefault(names[artist["id"]], set()).update(roles)
    return {name: [r for r in ROLE_ORDER if r in roles] for name, roles in found.items()}


def youtube_id(song: dict, overrides: dict[str, str]) -> str | None:
    if str(song["id"]) in overrides:
        return overrides[str(song["id"])]
    for media in song.get("media") or []:
        if media.get("provider") == "youtube":
            match = re.search(r"[?&]v=([\w-]{11})", media["url"])
            if match:
                return match.group(1)
    return None


def save_artist_photo(artist: dict) -> str | None:
    """Download one performer's Genius photo as WebP; None when Genius only has its placeholder."""
    url = artist.get("image_url") or ""
    if not url or "/images/default_" in url:
        return None
    photo = ARTIST_DIR / f"{artist['id']}.webp"
    if not photo.exists():
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-i", "-", "-vf", f"scale='min({ARTIST_PHOTO_WIDTH},iw)':-2", "-quality", "82", str(photo)],
            input=fetch(url),
            check=True,
        )
    return f"media/artists/{photo.name}"


def youtube_views(video_ids: list[str]) -> dict[str, int]:
    """One yt-dlp call for all videos; unavailable videos are simply missing."""
    if not video_ids:
        return {}
    urls = [f"https://www.youtube.com/watch?v={video_id}" for video_id in video_ids]
    result = subprocess.run(
        ["yt-dlp", "--skip-download", "--ignore-errors", "--no-warnings", "--print", "%(id)s\t%(view_count)s", *urls],
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    views: dict[str, int] = {}
    for line in result.stdout.splitlines():
        video_id, _, count = line.partition("\t")
        if count.isdigit():
            views[video_id] = int(count)
    return views


def main() -> None:
    config = json.loads((ROOT / "scripts" / "credits.config.json").read_text(encoding="utf-8"))
    COVER_DIR.mkdir(parents=True, exist_ok=True)
    ARTIST_DIR.mkdir(parents=True, exist_ok=True)
    people = [config["collective"], *config["members"]]
    names = {person["geniusId"]: person["name"] for person in people}
    excluded = set(config["excludeSongIds"])
    # Songs the crew worked on that Genius credits to someone else: song id -> {crew member: [roles]}.
    extra_roles = {int(song_id): roles for song_id, roles in config["extraCredits"].items()}

    song_ids = {sid for person in people for sid in artist_song_ids(person["geniusId"])} - excluded
    print(f"{len(song_ids)} songs mention the crew on Genius, {len(extra_roles)} added by hand", flush=True)
    song_ids |= set(extra_roles)
    with ThreadPoolExecutor(6) as pool:
        songs = list(pool.map(lambda sid: api(f"songs/{sid}")["song"], sorted(song_ids)))

    credits: list[dict] = []
    crew_ids = set(names)
    performers: dict[str, dict] = {}  # display name -> Genius artist, first seen wins
    for song in songs:
        roles = {**roles_by_credit(song, names), **extra_roles.get(song["id"], {})}
        if not roles:
            continue
        primary_artists = song.get("primary_artists") or [song["primary_artist"]]
        featured_artists = song.get("featured_artists") or []
        for artist in [*primary_artists, *featured_artists]:
            if artist["id"] not in crew_ids:
                performers.setdefault(clean_artist(artist["name"]), artist)
        primary = [clean_artist(a["name"]) for a in primary_artists]
        title = song["title"].replace("\xa0", " ")
        if title.lower().startswith(primary[0].lower() + " - "):
            title = title[len(primary[0]) + 3 :]
        cover_rel = None
        thumb = song.get("song_art_image_thumbnail_url") or ""
        if thumb and "default_cover_image" not in thumb:
            cover = COVER_DIR / f"{song['id']}.jpg"
            if not cover.exists():
                cover.write_bytes(fetch(thumb))
            cover_rel = f"media/covers/{cover.name}"
        credits.append(
            {
                "id": song["id"],
                "title": title,
                "artists": primary,
                "featured": [clean_artist(a["name"]) for a in featured_artists],
                "date": song.get("release_date"),
                "album": (song.get("album") or {}).get("name"),
                "roles": roles,
                "genius": song["url"],
                "youtube": youtube_id(song, config["youtubeOverrides"]),
                "spotify": config["spotify"].get(str(song["id"])),
                "views": None,
                "cover": cover_rel,
            }
        )

    views = youtube_views([c["youtube"] for c in credits if c["youtube"]])
    for credit in credits:
        credit["views"] = views.get(credit["youtube"])

    keep = {str(credit["id"]) for credit in credits}
    for file in COVER_DIR.iterdir():
        if file.stem not in keep:
            file.unlink()

    # Only the artists named in the config are shown, in that order (biggest first).
    shown = [name for name in config["artists"] if name in performers]
    for name in set(config["artists"]) - set(shown):
        print(f"config artist not on any credited song: {name}", flush=True)
    with ThreadPoolExecutor(6) as pool:
        photos = list(pool.map(save_artist_photo, [performers[name] for name in shown]))
    artists = [{"name": name, "image": photo} for name, photo in zip(shown, photos)]
    keep = {Path(photo).name for photo in photos if photo}
    for file in ARTIST_DIR.iterdir():
        if file.name not in keep:
            file.unlink()

    credits.sort(key=lambda c: (c["date"] or "9999", c["id"]), reverse=True)
    output = {
        "syncedAt": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "people": [person["name"] for person in people],
        "artists": artists,
        "credits": credits,
    }
    (ROOT / "data").mkdir(exist_ok=True)
    (ROOT / "data" / "credits.json").write_text(
        json.dumps(output, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    with_views = sum(1 for c in credits if c["views"] is not None)
    with_photo = sum(1 for a in artists if a["image"])
    print(
        f"wrote data/credits.json: {len(credits)} credits, {with_views} with YouTube views, "
        f"{len(artists)} artists, {with_photo} with a photo",
        flush=True,
    )


if __name__ == "__main__":
    sys.exit(main())

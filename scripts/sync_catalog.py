"""Pull the beat catalog from BeatStars into data/beats.json + media/.

Usage:  python scripts/sync_catalog.py

Reads scripts/catalog.config.json, picks the newest + most played beats of
every listed BeatStars profile, then for each beat stores metadata, license
tiers, waveform peaks, cover art and a re-encoded copy of the public (tagged)
preview stream. Existing audio/art files are kept, so reruns only fetch what
is new. Beats that left the selection get their media files removed.

BeatStars has no public API: this uses the same search index and GraphQL
endpoint their website calls from the browser. If they change either, this
script is the only place to fix.
"""
from __future__ import annotations

import array
import json
import re
import subprocess
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = ROOT / "media" / "audio"
ART_DIR = ROOT / "media" / "art"

ALGOLIA_URL = (
    "https://nmmgzjq6qi-dsn.algolia.net/1/indexes/"
    "public_prod_inventory_track_index_bycustom/query"
    "?x-algolia-api-key=b3513eb709fe8f444b4d5c191b63ea47"
    "&x-algolia-application-id=NMMGZJQ6QI"
)
GRAPHQL_URL = "https://core.prod.beatstars.net/graphql"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
    "Origin": "https://www.beatstars.com",
    "Referer": "https://www.beatstars.com/",
}

PROFILE_QUERY = """
query getMemberProfileByUsername($username: String!) {
  profileByUsername(username: $username) { memberId displayName username location }
}"""

LICENSES_QUERY = """
query GetLicensesFromTrack($id: String!) {
  track(id: $id) {
    attachedContracts(page: 0, size: 50) {
      content { title price status offerOnly deliverables features { text value } }
    }
  }
}"""

GENRE_LABELS = {"HIP_HOP": "Hip-Hop", "POP_RAP": "Pop Rap", "RNB": "R&B", "UK_DRILL": "UK Drill"}
NOTE_ACCIDENTALS = {"SHARP": "♯", "FLAT": "♭"}
# BeatStars license terms arrive as a template with a gap plus a separate value.
TERM_LABELS = {
    "Used for Music Recording": "Music recording",
    "Distribute up to  copies": "Distribution copies",
    "Online Audio Streams": "Online audio streams",
    "Music Video": "Music videos",
    "For Profit Live Performances": "For-profit live shows",
    "Non-profit Live Performances only": "Non-profit live shows",
    "Radio Broadcasting rights ( Stations)": "Radio stations",
}


def fetch(url: str, payload: dict | None = None, timeout: int = 60) -> bytes:
    headers = dict(HEADERS)
    data = None
    if payload is not None:
        data = json.dumps(payload).encode()
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(url, data=data, headers=headers)
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return response.read()


def graphql(query: str, variables: dict) -> dict:
    result = json.loads(fetch(GRAPHQL_URL, {"query": query, "variables": variables}))
    if result.get("errors"):
        raise RuntimeError(f"BeatStars GraphQL error: {result['errors']}")
    return result["data"]


def profile_tracks(member_id: str) -> list[dict]:
    hits: list[dict] = []
    page = 0
    while True:
        result = json.loads(
            fetch(
                ALGOLIA_URL,
                {"page": page, "query": "", "hitsPerPage": 100, "facetFilters": [[f"profile.memberId:{member_id}"]]},
            )
        )
        hits += result["hits"]
        page += 1
        if page >= result["nbPages"]:
            return hits


def split_title(title: str) -> tuple[str, str]:
    """Split a BeatStars listing title into (beat name, 'type beat' style line)."""
    text = re.sub(r"^\s*\[free\]\s*", "", title, flags=re.I).split(" | ")[0].strip()
    quoted = re.search(r"[\"“]([^\"”]+)[\"”]|(?<!\w)'([^']+)'(?!\w)", text)
    parens = re.match(r"^([^(]+?)\s*\((.+?)\)+\s*$", text)
    if quoted:
        name, style = quoted.group(1) or quoted.group(2), text[: quoted.start()]
    elif parens:
        name, style = parens.group(1), parens.group(2)
    else:
        parts = re.split(r"\s+[–-]\s+", text, maxsplit=1)
        if len(parts) == 2:
            left, right = parts
            name, style = (right, left) if "type" in left.lower() else (left, right)
        else:
            name, style = text, ""
    style = re.sub(r"\b(type\s+)?(drill\s+)?beats?\b|\btype\b|\b20\d\d\b|\(\s*\)", " ", style, flags=re.I)
    style = re.sub(r"\s+(x|\+)\s+", " × ", style, flags=re.I)
    style = re.sub(r"\s+", " ", style).strip(" -–×#")
    return name.strip(" -–"), style


def key_label(key: str | None) -> str | None:
    if not key or key == "NONE":
        return None
    parts = key.split("_")
    mode = parts.pop()
    note = parts[0] + "".join(NOTE_ACCIDENTALS[p] for p in parts[1:])
    return note + ("m" if mode == "MINOR" else "")


def genre_label(genre: str) -> str:
    return GENRE_LABELS.get(genre, genre.replace("_", " ").title())


def term(text: str, value: str) -> list[str]:
    label = TERM_LABELS.get(text, re.sub(r"\s+", " ", text).strip())
    return [label, value.capitalize() if value.isalpha() else value]


def licenses_for(track_id: str) -> list[dict]:
    contracts = graphql(LICENSES_QUERY, {"id": track_id})["track"]["attachedContracts"]["content"]
    tiers = [
        {
            "title": c["title"],
            "price": c["price"],
            "offerOnly": c["offerOnly"],
            "files": sorted(c["deliverables"] or []),
            "terms": [term(f["text"], f["value"]) for f in c["features"] or []],
        }
        for c in contracts
        if c["status"] == "PUBLISHED"
    ]
    return sorted(tiers, key=lambda tier: tier["price"])


def waveform_peaks(audio: Path, bars: int) -> list[int]:
    """Decode the local preview to mono PCM and reduce it to `bars` loudness levels, 0-99.

    RMS rather than sample peaks: mastered beats sit at full scale almost
    everywhere, so true peaks draw as a solid block. The exponent widens the
    gap between drops and breakdowns further.
    """
    pcm = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(audio), "-ac", "1", "-ar", "4000", "-f", "s16le", "-"],
        check=True,
        capture_output=True,
    ).stdout
    samples = array.array("h", pcm[: len(pcm) // 2 * 2])
    step = max(1, len(samples) // bars)
    levels = [
        (sum(s * s for s in samples[i * step : (i + 1) * step]) / step) ** 0.5 for i in range(bars)
    ]
    top = max(levels) or 1
    return [round(99 * (level / top) ** 1.8) for level in levels]


def encode_audio(hls_url: str, target: Path, bitrate: str) -> None:
    partial = target.with_suffix(".part.mp3")
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", hls_url, "-vn", "-c:a", "libmp3lame", "-b:a", bitrate, str(partial)],
        check=True,
    )
    partial.replace(target)


def select(hits: list[dict], newest: int, top_played: int, exclude: list[str]) -> list[dict]:
    released = lambda h: h.get("releaseTimestamp") or h.get("createdTimestamp") or 0
    playable = [h for h in hits if h.get("bundle", {}).get("hls") and h["id"] not in exclude]
    chosen: dict[str, dict] = {}

    def take(pool: list[dict], count: int) -> None:
        for hit in pool:
            if count == 0:
                return
            name = split_title(hit["metadata"]["title"])[0].lower()
            if name not in chosen:
                chosen[name] = hit
                count -= 1

    take(sorted(playable, key=released, reverse=True), newest)
    take(sorted(playable, key=lambda h: h["activities"]["play"], reverse=True), top_played)
    return sorted(chosen.values(), key=released, reverse=True)


def main() -> None:
    config = json.loads((ROOT / "scripts" / "catalog.config.json").read_text(encoding="utf-8"))
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    ART_DIR.mkdir(parents=True, exist_ok=True)

    beats: list[dict] = []
    stores: list[dict] = []
    for entry in config["profiles"]:
        profile = graphql(PROFILE_QUERY, {"username": entry["username"]})["profileByUsername"]
        hits = profile_tracks(profile["memberId"])
        picked = select(hits, entry["newest"], entry["topPlayed"], entry.get("exclude", []))
        stores.append(
            {
                "producer": entry["producer"],
                "url": f"https://www.beatstars.com/{profile['username']}",
                "tracks": len(hits),
            }
        )
        print(f"{entry['username']}: {len(hits)} on BeatStars, {len(picked)} selected", flush=True)

        for hit in picked:
            meta, track_id = hit["metadata"], hit["id"]
            name, style = split_title(meta["title"])
            audio_path = AUDIO_DIR / f"{track_id}.mp3"
            if not audio_path.exists():
                print(f"  audio  {name}", flush=True)
                encode_audio(hit["bundle"]["hls"]["url"], audio_path, config["audioBitrate"])
            art_rel = None
            if hit.get("artwork") and not hit.get("fallbackArtwork"):
                art_path = ART_DIR / f"{track_id}.webp"
                if not art_path.exists():
                    art_path.write_bytes(fetch(hit["artwork"]["sizes"]["medium"]))
                art_rel = f"media/art/{art_path.name}"
            beats.append(
                {
                    "id": track_id,
                    "name": name,
                    "style": style,
                    "producer": entry["producer"],
                    "bpm": meta.get("bpm"),
                    "key": key_label(meta.get("keyNote")),
                    "genres": [genre_label(g) for g in meta.get("genres") or []],
                    "tags": meta.get("tags") or [],
                    "duration": hit["bundle"]["hls"]["duration"],
                    "released": (hit.get("releaseDate") or hit["created"])[:10],
                    "plays": hit["activities"]["play"],
                    "freeDownload": bool(hit.get("freeDownload")),
                    "url": f"https://www.beatstars.com/beat/{hit['v2Id']}",
                    "audio": f"media/audio/{audio_path.name}",
                    "art": art_rel,
                    "peaks": waveform_peaks(audio_path, config["waveformBars"]),
                    "licenses": licenses_for(track_id),
                }
            )

    keep = {beat["id"] for beat in beats}
    for folder in (AUDIO_DIR, ART_DIR):
        for file in folder.iterdir():
            if file.stem not in keep:
                file.unlink()

    beats.sort(key=lambda beat: beat["released"], reverse=True)
    output = {"syncedAt": datetime.now(timezone.utc).strftime("%Y-%m-%d"), "stores": stores, "beats": beats}
    (ROOT / "data").mkdir(exist_ok=True)
    (ROOT / "data" / "beats.json").write_text(
        json.dumps(output, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(f"wrote data/beats.json: {len(beats)} beats", flush=True)


if __name__ == "__main__":
    sys.exit(main())

# BEATKILLERZ

Site of the BEATKILLERZ producer collective: who the crew worked with, a beat store that plays in the page and checks out on BeatStars, production credits, contact. Static site, no build step, no dependencies.

## Pages

| Page | File | What is on it |
|---|---|---|
| Home | `index.html` | Logo over the globe, carousel of the best-known artists, the most played beats, the short contact. Each block ends in a "More" button to its own page |
| Beats | `beats.html` | The whole store: search, filters, tap tempo, license tiers |
| Credits | `credits.html` | Every artist with a photo (a click opens their biggest record), the biggest records, the full credit list |
| Contact | `contact.html` | Every channel plus the brief form |

The header, nav and footer markup is repeated in the four HTML files; a change to one goes into all four. Each page has its own script in `js/pages/`.

## Run it

Double-click `start.bat`, or:

```
python scripts/serve.py
```

then open http://localhost:4800. Opening `index.html` straight from disk does not work: browsers block module scripts and `fetch` on `file://`. Plain `python -m http.server` shows the site too, but cannot seek inside a preview that has not finished downloading.

## Deploy

Live at https://giljant.github.io/beatkillerz/ (GitHub Pages, public repo `giljant/beatkillerz`, branch `main`). To publish a change: commit and `git push`; the site updates in about a minute. `scripts/` and this README are not needed at runtime.

## Where the content lives

| What | File | How it gets there |
|---|---|---|
| Beats, prices, license tiers, previews, cover art | `data/beats.json`, `media/audio`, `media/art` | `python scripts/sync_catalog.py` |
| Production credits, YouTube views, record covers, artist photos | `data/credits.json`, `media/covers`, `media/artists` | `python scripts/sync_credits.py` |
| Globe pins, contact, bulk deals, services | `data/site.json` | edited by hand |
| Continent dots on the globe | `data/land.json` | `python scripts/build_land.py` (one-off) |
| Logo, favicon, share image | `assets/img/logo.webp`, `favicon.png`, `og.jpg` | cut from the logo render by hand |

### New beat on BeatStars

Run `python scripts/sync_catalog.py`. It picks the newest and the most played beats per BeatStars profile (counts in `scripts/catalog.config.json`), downloads only previews it does not have yet, and deletes media for beats that dropped out. To hide a beat, add its `TK…` id to `exclude`. Needs `ffmpeg` on PATH.

Prices and license terms are read from BeatStars on every sync, so change them there, not here.

### New placement

Credit it on Genius (producer, mixing, mastering or arranger credit for a crew member, or BEATKILLERZ as producer or label), then run `python scripts/sync_credits.py`. Needs `yt-dlp` and `ffmpeg` on PATH. If the Genius page has no YouTube link, map the Genius song id to a YouTube id in `youtubeOverrides` in `scripts/credits.config.json`. `excludeSongIds` hides a song.

If the song is on Genius but credited to someone else, add it by hand instead: put its Genius song id in `extraCredits` with who did what, e.g. `"8464376": { "jokxh": ["Production"] }` (ASKEt, "Кров": the video title says "Prod. Jokxh", Genius lists the artist as producer). Roles are `Production`, `Arrangement`, `Mix`, `Master`.

An artist's card opens their most viewed record with the crew on YouTube, or its Genius page when there is no upload. The photo is their Genius profile photo; artists Genius has no photo for get a letter tile.

The view counts are the slow part: yt-dlp needs about 20 seconds per video, so a full sync of 60 videos runs around 20 minutes.

### Which artists are shown

`artists` in `scripts/credits.config.json` is the whole list, biggest first (ordered by Spotify monthly listeners on 13 Dec 2026). The credits page shows them in that order and the home carousel takes the first six. To add, drop or reorder someone, edit the list and rerun the sync; names must match the Genius artist name.

### New city on the globe

Add an entry to `placements` in `data/site.json` with coordinates and the artist names exactly as they appear in `data/credits.json`. Routes to the crew's home cities are drawn from the credits.

## How buying works

The site never takes payment. A price button opens that beat's license tiers; every tier links to the beat on BeatStars, where checkout and file delivery happen. The brief form on the contact page builds a `mailto:` link to the address in `data/site.json`.

## Caveat

BeatStars has no public API. `sync_catalog.py` uses the search index and GraphQL endpoint that beatstars.com itself calls from the browser. If a sync starts failing after a BeatStars redesign, that script is the one place to fix; the site keeps working from the last synced data.

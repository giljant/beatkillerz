# BEATKILLERZ

Site of the BEATKILLERZ producer collective: who the crew worked with, a beat store that plays in the page and checks out on BeatStars, services with an FAQ, production credits, contact. Static site, no build step, no dependencies.

## Pages

| Page | File | What is on it |
|---|---|---|
| Home | `index.html` | Logo over the globe, the six best-known artists, the most played beats, the services, the short contact. Each block ends in a button to its own page |
| Beats | `beats.html` | The whole store: search, genre filter, tap tempo; the price on a row opens that beat's license tiers |
| Services | `services.html` | Beat leases plus every service from `data/site.json` as cards, three records the crew mixed (Spotify), mix and master prices, the FAQ |
| Credits | `credits.html` | Every artist with a photo (a click opens their biggest record), the biggest records, the full credit list with Spotify and YouTube links |
| Contact | `contact.html` | Two panels: every channel on the left, the brief on the right (name, email, a service from a dropdown, message, one button) |

The site presents the crew as one collective: in the store every beat is listed as BEATKILLERZ (`CREW` in `js/util.js`: row, license sheet, deal line, exclusive-rights brief, lock-screen player), and the FAQ asks for the credit "prod. BEATKILLERZ". `producer` in `data/beats.json` only picks the bundle deal of the BeatStars store the beat checks out in, and still matches in search. Credits show what the crew did on a record, not which member.

The header, nav and footer markup is repeated in the five HTML files; a change to one goes into all five. Each page has its own script in `js/pages/`.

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
| Globe pins, contact, bulk deals, services, mix and master prices | `data/site.json` | edited by hand |
| FAQ | `services.html` | edited by hand |
| Continent dots on the globe | `data/land.json` | `python scripts/build_land.py` (one-off) |
| Logo, favicon, share image | `assets/img/logo.webp`, `favicon.png`, `og.jpg` | cut from the logo render by hand |

### New beat on BeatStars

Run `python scripts/sync_catalog.py`. It picks the newest and the most played beats per BeatStars profile (counts in `scripts/catalog.config.json`), downloads only previews it does not have yet, and deletes media for beats that dropped out. To hide a beat, add its `TK…` id to `exclude`. Needs `ffmpeg` on PATH.

Prices and license terms are read from BeatStars on every sync, so change them there, not here.

### New placement

Credit it on Genius (producer, mixing, mastering or arranger credit for a crew member, or BEATKILLERZ as producer or label), then run `python scripts/sync_credits.py`. Needs `yt-dlp` and `ffmpeg` on PATH. A BEATKILLERZ label credit shows as Mix and Master. If the Genius page has no YouTube link, map the Genius song id to a YouTube id in `youtubeOverrides` in `scripts/credits.config.json`. `excludeSongIds` hides a song.

Genius has no Spotify links, so `spotify` in `scripts/credits.config.json` maps each Genius song id to its Spotify track id (the part after `open.spotify.com/track/`). Add the new song there, then sync. Songs without an entry show only their YouTube link. On 17 Dec 2026 65 of 83 records had one; the other 18 were not found on Spotify.

If the song is on Genius but credited to someone else, add it by hand instead: put its Genius song id in `extraCredits` with who did what, e.g. `"8464376": { "jokxh": ["Production"] }` (ASKEt, "Кров": the video title says "Prod. Jokxh", Genius lists the artist as producer). Roles are `Production`, `Arrangement`, `Mix`, `Master`.

An artist's card opens their most viewed record with the crew on YouTube, then Spotify, or its Genius page when it is on neither. The photo is their Genius profile photo; artists Genius has no photo for get a letter tile.

The view counts are the slow part: yt-dlp needs about 20 seconds per video, so a full sync of 60 videos runs around 20 minutes.

### Which artists are shown

`artists` in `scripts/credits.config.json` is the whole list, biggest first (ordered by Spotify monthly listeners on 13 Dec 2026). The credits page shows them in that order and the home page takes the first six. To add, drop or reorder someone, edit the list and rerun the sync; names must match the Genius artist name.

### New country on the globe

Pins are labelled with the country (`country`); the pin itself sits on the city's coordinates. Add an entry to `placements` in `data/site.json` with coordinates, the country and the artist names exactly as they appear in `data/credits.json`. Routes to the crew's home countries are drawn from the credits.

### Services

Each entry in `services` in `data/site.json` becomes a card on the services page (`name`, `text`, `points`) and a compact card on the home page. "Ask for a quote" opens the contact brief started with the service name; an entry can set its own `cta` and `url` instead (Mix & master points to the prices). The "Beat leases" card is built from the catalog (lowest price) and is not in the list.

`mixing` in `data/site.json` holds the per-song price cards and the album/EP line. The "Mixed by us" list takes the three most viewed records with a Mix credit and a Spotify link.

## How buying works

The site never takes payment. A price button opens that beat's license tiers; every tier links to the beat on BeatStars, where checkout and file delivery happen. The brief on the contact page turns name, email, the picked service and the message into a `mailto:` link to the address in `data/site.json`. The dropdown options are `brief` in `data/site.json`; links from service cards, price cards and the license sheet arrive with `?service=` (picks that option) and optionally `?message=` (starts the message).

## Caveat

BeatStars has no public API. `sync_catalog.py` uses the search index and GraphQL endpoint that beatstars.com itself calls from the browser. If a sync starts failing after a BeatStars redesign, that script is the one place to fix; the site keeps working from the last synced data.

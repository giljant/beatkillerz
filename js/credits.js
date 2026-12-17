import { $, compact, esc, reveal } from "./util.js";

const FIRST_PAGE = 12;
const GO_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l14-8z"/></svg>';

export const byline = (credit) =>
  credit.artists.join(", ") + (credit.featured.length ? ` ft. ${credit.featured.join(", ")}` : "");

const ROLE_ORDER = ["Production", "Arrangement", "Mix", "Master"];

/** What the crew did on a record, as one collective: "Production · Mix · Master". */
const roleList = (credit) => {
  const done = new Set(Object.values(credit.roles).flat());
  return ROLE_ORDER.filter((role) => done.has(role)).join(" · ");
};

const youtubeUrl = (credit) => `https://www.youtube.com/watch?v=${credit.youtube}`;
export const spotifyUrl = (credit) => `https://open.spotify.com/track/${credit.spotify}`;

/** Where a record can be heard: YouTube, then Spotify; the Genius page only for songs on neither. */
const listenUrl = (credit) =>
  credit.youtube ? youtubeUrl(credit) : credit.spotify ? spotifyUrl(credit) : credit.genius;

export const totalViews = (credits) => credits.reduce((sum, credit) => sum + (credit.views ?? 0), 0);

/**
 * The artists the crew shows as references, in the order the sync wrote them
 * (biggest first). Each entry carries the artist's records with the crew,
 * most viewed first; `record` is the one their card links to.
 */
export function workedWith({ artists, credits }) {
  return artists.map((artist) => {
    const records = credits
      .filter((credit) => credit.artists.includes(artist.name) || credit.featured.includes(artist.name))
      .sort((a, b) => (b.views ?? -1) - (a.views ?? -1));
    return { ...artist, record: records[0] };
  });
}

/** One artist card. `rank` adds the corner number used on the home page. */
export const faceHtml = (artist, rank) => `
  <a class="face" href="${esc(listenUrl(artist.record))}" target="_blank" rel="noopener" aria-label="${esc(artist.name)}: play ${esc(artist.record.title)}">
    ${artist.image ? `<img class="face__photo" src="${esc(artist.image)}" alt="" loading="lazy">` : `<span class="face__letter">${esc(artist.name[0])}</span>`}
    ${rank ? `<span class="face__rank mono">${String(rank).padStart(2, "0")}</span>` : ""}
    <span class="face__go">${GO_ICON}</span>
    <span class="face__body">
      <span class="face__name">${esc(artist.name)}</span>
    </span>
  </a>`;

const recordHtml = (credit) => `
  <a class="record" href="${youtubeUrl(credit)}" target="_blank" rel="noopener">
    ${credit.cover ? `<img class="record__cover" src="${esc(credit.cover)}" alt="" loading="lazy" width="112" height="112">` : `<div class="record__cover"></div>`}
    <div>
      <p class="record__views">${compact(credit.views)}<small>YouTube views</small></p>
      <p class="record__title">${esc(credit.title)}</p>
      <p class="record__by">${esc(byline(credit))}</p>
      <p class="record__role mono">${esc(roleList(credit))}</p>
    </div>
  </a>`;

const creditHtml = (credit) => `
  <li class="credit" data-cover="${esc(credit.cover ?? "")}">
    <p class="credit__year mono">${credit.date ? credit.date.slice(0, 4) : "—"}</p>
    <p class="credit__title">${esc(credit.title)} <span>${esc(byline(credit))}</span></p>
    <p class="credit__roles mono">${esc(roleList(credit))}</p>
    <p class="credit__views mono">${credit.views == null ? "" : compact(credit.views)}</p>
    <p class="credit__links">
      ${credit.spotify ? `<a href="${spotifyUrl(credit)}" target="_blank" rel="noopener">Spotify</a>` : ""}
      ${credit.youtube ? `<a href="${youtubeUrl(credit)}" target="_blank" rel="noopener">YouTube</a>` : ""}
    </p>
  </li>`;

/** The credits page's record section: the biggest placements plus the full list. */
export function initRecords({ credits }) {
  // Newest first; the few songs Genius has no date for go last.
  const ordered = [...credits].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));

  const top = $("#top-records");
  top.innerHTML = credits
    .filter((credit) => credit.views != null)
    .sort((a, b) => b.views - a.views)
    .slice(0, 6)
    .map(recordHtml)
    .join("");
  reveal(top.children, 0.06);

  const list = $("#credit-list");
  const more = $("#credits-more");
  let expanded = false;

  function render() {
    list.innerHTML = (expanded ? ordered : ordered.slice(0, FIRST_PAGE)).map(creditHtml).join("");
    more.hidden = expanded || ordered.length <= FIRST_PAGE;
  }

  more.addEventListener("click", () => {
    expanded = true;
    render();
  });

  // Cover art trails the cursor over the list (pointer devices only, see CSS).
  const peek = $("#cover-peek");
  list.addEventListener("pointermove", (event) => {
    const cover = event.target.closest(".credit")?.dataset.cover;
    peek.hidden = !cover;
    if (!cover) return;
    if (!peek.src.endsWith(cover)) peek.src = cover;
    const flip = event.clientX + 200 > innerWidth;
    peek.style.transform = `translate(${event.clientX + (flip ? -190 : 22)}px, ${event.clientY - 84}px)`;
  });
  list.addEventListener("pointerleave", () => (peek.hidden = true));

  render();
}

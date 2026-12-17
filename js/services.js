import { byline, spotifyUrl } from "./credits.js";
import { esc, lowestPrice, money } from "./util.js";

const MIX_EXAMPLES = 3;

/** The contact page with a service ticked in the brief and, optionally, the message started. */
export const briefLink = (service, message = "") =>
  `contact.html?${new URLSearchParams(message ? { service, message } : { service })}`;

const cardHtml = ({ name, text, points, cta, url }, compact) => `
  <article class="service">
    <h3 class="service__name">${esc(name)}</h3>
    <p class="service__text">${esc(text)}</p>
    ${compact ? "" : `<ul class="service__points">${points.map((point) => `<li>${esc(point)}</li>`).join("")}</ul>`}
    <a class="link mono service__cta" href="${esc(url)}">${esc(cta)} →</a>
  </article>`;

/**
 * Everything the crew offers as cards: the beat store first, then the services
 * from data/site.json. `compact` drops the bullet points (home page).
 */
export function servicesHtml(site, beats, { compact = false } = {}) {
  const from = Math.min(...beats.map(lowestPrice));
  const leases = {
    name: "Beat leases",
    text: "Ready-made beats with full-length previews. Pick a license and check out on BeatStars.",
    points: [`From ${money(from)}`, "MP3 and WAV tiers, limits listed on every beat", "Files and license arrive right after checkout"],
    cta: "Browse beats",
    url: "beats.html",
  };
  const offered = site.services.map((service) => ({
    ...service,
    cta: service.cta ?? "Ask for a quote",
    url: service.url ?? briefLink(service.name),
  }));
  return [leases, ...offered].map((card) => cardHtml(card, compact)).join("");
}

/** Released records the crew mixed that open on Spotify: the most viewed one per artist. */
export function mixExamplesHtml(credits) {
  const seen = new Set();
  return credits
    .filter((credit) => credit.spotify && Object.values(credit.roles).some((roles) => roles.includes("Mix")))
    .sort((a, b) => (b.views ?? 0) - (a.views ?? 0))
    .filter((credit) => !seen.has(credit.artists[0]) && seen.add(credit.artists[0]))
    .slice(0, MIX_EXAMPLES)
    .map(
      (credit) => `
        <li class="example">
          ${credit.cover ? `<img class="example__cover" src="${esc(credit.cover)}" alt="" loading="lazy" width="56" height="56">` : `<span class="example__cover"></span>`}
          <div>
            <p class="example__title">${esc(credit.title)}</p>
            <p class="example__by">${esc(byline(credit))}</p>
          </div>
          <a class="btn btn--solid" href="${spotifyUrl(credit)}" target="_blank" rel="noopener">Spotify ↗</a>
        </li>`,
    )
    .join("");
}

/** The per-song price cards plus the album/EP row. */
export function mixPricesHtml({ prices, album }) {
  const cards = prices
    .map(
      ({ name, price, text }) => `
        <article class="price">
          <h3 class="price__name">${esc(name)}</h3>
          <p class="price__amount">${esc(price)}</p>
          <p class="price__text">${esc(text)}</p>
          <a class="btn btn--solid" href="${esc(briefLink(name))}">Order</a>
        </article>`,
    )
    .join("");
  return `
    <div class="prices__grid">${cards}</div>
    <article class="price price--wide">
      <div>
        <h3 class="price__name">Mix &amp; master for an album or EP</h3>
        <p class="price__text">${esc(album)}</p>
      </div>
      <p class="price__amount">On agreement</p>
      <a class="btn btn--solid" href="${esc(briefLink("Album / EP"))}">Ask</a>
    </article>`;
}

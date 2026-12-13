import { $, compact, esc, load, reducedMotion, reveal } from "../util.js";
import { initFooter } from "../footer.js";
import { initPlayback } from "../playback.js";
import { initBeatList } from "../beat-list.js";
import { byline, faceHtml, totalViews, workedWith } from "../credits.js";
import { contactTiles } from "../contact.js";
import { initGlobe } from "../globe.js";

const HOME_ARTISTS = 6;
const BEATS_PER_STORE = 3;
const CAROUSEL_PAUSE_MS = 4200;

const [catalog, creditData, site, land] = await Promise.all(["beats", "credits", "site", "land"].map(load));
const { beats, stores } = catalog;
const { credits } = creditData;

initFooter(site, stores);
const { player, openSheet } = initPlayback(site);

// ---------- Globe ----------

// Pins: crew cities, plus cities a credited record came out of. A route links
// each release city to the home city of every crew member credited on it.
const crewPins = site.crew.map((member) => ({ ...member, kind: "crew", label: member.city }));
const placementPins = site.placements.map((place) => ({
  ...place,
  kind: "placement",
  label: place.city,
  records: credits
    .filter((credit) => credit.artists.some((artist) => place.artists.includes(artist)))
    .sort((a, b) => (b.views ?? 0) - (a.views ?? 0)),
}));
const routes = placementPins.flatMap((place) =>
  crewPins.filter((pin) => place.records.some((record) => record.roles[pin.name])).map((pin) => [pin, place]),
);

const pinCard = $("#pin-card");
let cardFor = null;
function showPin(pin, x, y) {
  pinCard.hidden = !pin;
  if (!pin) {
    cardFor = null;
    return;
  }
  if (pin !== cardFor) {
    cardFor = pin;
    const rows =
      pin.kind === "crew"
        ? ""
        : pin.records
            .slice(0, 4)
            .map(
              (record) =>
                `<li>${esc(byline(record))} — ${esc(record.title)}${record.views ? ` <span>${compact(record.views)} views</span>` : ""}</li>`,
            )
            .join("");
    pinCard.innerHTML = `
      <p class="pin-card__city">${esc(pin.city)}</p>
      <p class="pin-card__kind mono">${pin.kind === "crew" ? "Home base" : "Released from here"}</p>
      ${rows && `<ul>${rows}</ul>`}`;
  }
  // Keep the card inside the viewport when the pin sits near the right edge.
  pinCard.style.left = `${Math.min(x + 14, innerWidth - pinCard.offsetWidth - 8)}px`;
  pinCard.style.top = `${y}px`;
}

initGlobe($("#globe"), {
  land,
  pins: [...placementPins, ...crewPins],
  routes,
  level: () => player.level(),
  onPin: showPin,
});

// ---------- Worked with ----------

const everyone = workedWith(creditData);
const featured = everyone.slice(0, HOME_ARTISTS);
const faces = $("#faces");
faces.innerHTML = featured.map((artist, index) => faceHtml(artist, index + 1)).join("");
$("#artists-note").textContent =
  `${credits.length} released records carry the tag, with ${compact(totalViews(credits))} views on YouTube. Tap a face to hear the record.`;
$("#artists-more-note").textContent = `${featured.length} of ${everyone.length} artists`;

// The rest of the roster scrolls past as names.
const names = everyone.map((artist) => `<span>${esc(artist.name)}</span>`).join("");
$("#ticker").innerHTML = names + names; // doubled: the loop scrolls exactly one copy

/** Arrow buttons step one card; until the visitor touches it, the row also steps on its own. */
function initCarousel(track, previous, next) {
  const step = (direction) => {
    const card = track.firstElementChild.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap);
    const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
    if (direction > 0 && atEnd) track.scrollTo({ left: 0, behavior: "smooth" });
    else track.scrollBy({ left: direction * card, behavior: "smooth" });
  };
  let timer = reducedMotion.matches ? 0 : setInterval(() => !track.matches(":hover") && !document.hidden && step(1), CAROUSEL_PAUSE_MS);
  const takeOver = () => {
    clearInterval(timer);
    timer = 0;
  };
  for (const type of ["pointerdown", "wheel", "keydown", "focusin"]) track.addEventListener(type, takeOver, { passive: true });
  previous.addEventListener("click", () => (takeOver(), step(-1)));
  next.addEventListener("click", () => (takeOver(), step(1)));
}
initCarousel(faces, $("#faces-prev"), $("#faces-next"));

// ---------- Beats ----------

// The most played beats of each store, so both catalogs show up.
const picks = stores
  .flatMap((store) =>
    beats
      .filter((beat) => beat.producer === store.producer)
      .sort((a, b) => b.plays - a.plays)
      .slice(0, BEATS_PER_STORE),
  )
  .sort((a, b) => b.plays - a.plays);
initBeatList($("#beat-list"), player, { onBuy: openSheet }).render(picks);
$("#beats-more-note").textContent = `${picks.length} of ${beats.length} beats`;

// ---------- Contact ----------

$("#reach").innerHTML = contactTiles(site, stores);

reveal(document.querySelectorAll(".section__head, .reach"));
reveal(faces.children, 0.07);

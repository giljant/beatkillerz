import { $, compact, esc, load, reveal } from "../util.js";
import { initFooter } from "../footer.js";
import { initPlayback } from "../playback.js";
import { initBeatList } from "../beat-list.js";
import { byline, faceHtml, totalViews, workedWith } from "../credits.js";
import { contactTiles } from "../contact.js";
import { servicesHtml } from "../services.js";
import { initGlobe } from "../globe.js";

const HOME_ARTISTS = 6;
const HOME_BEATS = 6;

const [catalog, creditData, site, land] = await Promise.all(["beats", "credits", "site", "land"].map(load));
const { beats } = catalog;
const { credits } = creditData;

initFooter(site);
const { player, openSheet } = initPlayback(site);

// ---------- Globe ----------

// Pins: the crew's home countries, plus countries a credited record came out of.
// A route links each release pin to the home pin of every crew member credited on it.
const crewPins = site.crew.map((member) => ({ ...member, kind: "crew", label: member.country }));
const placementPins = site.placements.map((place) => ({
  ...place,
  kind: "placement",
  label: place.country,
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
      <p class="pin-card__city">${esc(pin.country)}</p>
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
  footprint: () => $("#artists .section__head").offsetWidth,
});

// ---------- Worked with ----------

const everyone = workedWith(creditData);
const featured = everyone.slice(0, HOME_ARTISTS);
const faces = $("#faces");
faces.innerHTML = featured.map((artist, index) => faceHtml(artist, index + 1)).join("");
$("#artists-note").textContent =
  `${credits.length} released records carry the tag, with ${compact(totalViews(credits))} views on YouTube. Tap a face to hear the record.`;
$("#artists-more-note").textContent = `${featured.length} of ${everyone.length} artists`;

// ---------- Beats ----------

const picks = [...beats].sort((a, b) => b.plays - a.plays).slice(0, HOME_BEATS);
initBeatList($("#beat-list"), player, { onBuy: openSheet }).render(picks);
$("#beats-more-note").textContent = `${picks.length} of ${beats.length} beats`;

// ---------- Services and contact ----------

const services = $("#services");
services.innerHTML = servicesHtml(site, beats, { compact: true });
$("#reach").innerHTML = contactTiles(site);

reveal(document.querySelectorAll(".section__head, .reach"));
reveal(faces.children, 0.07);
reveal(services.children, 0.05);

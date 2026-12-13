import { $, esc, load, money, reveal } from "../util.js";
import { initFooter } from "../footer.js";
import { initPlayback } from "../playback.js";
import { initBeatList } from "../beat-list.js";
import { initCatalog } from "../catalog.js";

const [catalog, site] = await Promise.all(["beats", "site"].map(load));
const { beats, stores } = catalog;

initFooter(site, stores);
const { player, openSheet } = initPlayback(site);
const store = initCatalog(beats, initBeatList($("#beat-list"), player, { onBuy: openSheet }));

$("#beats-note").innerHTML =
  `A hand-sized cut of the catalog: the newest drops and the most played. The full shelves are on BeatStars — ` +
  stores.map((shelf) => `<a href="${esc(shelf.url)}" target="_blank" rel="noopener">${esc(shelf.producer)} (${shelf.tracks})</a>`).join(", ") +
  ".";

// License tiers are set per store, so one beat per producer is enough for the overview.
$("#tier-summary").innerHTML = stores
  .flatMap((shelf) => {
    const sample = beats.find((beat) => beat.producer === shelf.producer);
    return sample.licenses.map(
      (tier) => `
        <div class="tier-sum">
          <p class="tier-sum__who mono">${esc(shelf.producer)}</p>
          <p class="tier-sum__name">${esc(tier.title)}</p>
          <p class="tier-sum__price">${money(tier.price)}</p>
          <p class="tier-sum__files mono">${esc(tier.files.join(" + "))}</p>
        </div>`,
    );
  })
  .join("");
$("#deals").innerHTML = Object.entries(site.deals)
  .map(([producer, deal]) => `<strong>${esc(producer)}:</strong> ${esc(deal)}`)
  .join(" &nbsp;/&nbsp; ");

reveal(document.querySelectorAll(".section__head, .steps, .tiers, .tools"));

/** #beat=TK123 cues that beat and brings it into view; shared links land here. */
function followHash() {
  const id = new URLSearchParams(location.hash.slice(1)).get("beat");
  const beat = beats.find((candidate) => candidate.id === id);
  if (!beat) return;
  player.cue(beat);
  store.show(beat);
}
addEventListener("hashchange", followHash);
followHash();

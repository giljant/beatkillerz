import { $, load, reveal } from "../util.js";
import { initFooter } from "../footer.js";
import { initPlayback } from "../playback.js";
import { initBeatList } from "../beat-list.js";
import { initCatalog } from "../catalog.js";

const [catalog, site] = await Promise.all(["beats", "site"].map(load));
const { beats } = catalog;

initFooter(site);
const { player, openSheet } = initPlayback(site);
const store = initCatalog(beats, initBeatList($("#beat-list"), player, { onBuy: openSheet }));

reveal(document.querySelectorAll(".section__head, .tools"));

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

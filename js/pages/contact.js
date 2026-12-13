import { $, load, reveal } from "../util.js";
import { initFooter } from "../footer.js";
import { contactTiles, initBrief } from "../contact.js";

const [catalog, site] = await Promise.all(["beats", "site"].map(load));

initFooter(site, catalog.stores);
$("#reach").innerHTML = contactTiles(site, catalog.stores, { full: true });
initBrief(site);

reveal(document.querySelectorAll(".section__head, .reach, .subhead, .brief"));

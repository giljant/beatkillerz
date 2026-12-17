import { $, load, reveal } from "../util.js";
import { initFooter } from "../footer.js";
import { mixExamplesHtml, mixPricesHtml, servicesHtml } from "../services.js";

const [catalog, creditData, site] = await Promise.all(["beats", "credits", "site"].map(load));

initFooter(site);
const cards = $("#services");
cards.innerHTML = servicesHtml(site, catalog.beats);
$("#mix-examples").innerHTML = mixExamplesHtml(creditData.credits);
$("#mix-prices").innerHTML = mixPricesHtml(site.mixing);

reveal(document.querySelectorAll(".section__head, .examples, .prices, .faq"));
reveal(cards.children, 0.05);

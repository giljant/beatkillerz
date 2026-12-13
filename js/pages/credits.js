import { $, compact, load, reveal } from "../util.js";
import { initFooter } from "../footer.js";
import { faceHtml, initRecords, totalViews, workedWith } from "../credits.js";

const [catalog, creditData, site] = await Promise.all(["beats", "credits", "site"].map(load));
const { credits } = creditData;

initFooter(site, catalog.stores);

const everyone = workedWith(creditData);
const faces = $("#faces");
faces.innerHTML = everyone.map((artist) => faceHtml(artist)).join("");
const withViews = credits.filter((credit) => credit.views != null);
$("#credits-note").textContent =
  `${everyone.length} artists on ${credits.length} released records. The ${withViews.length} records with a public YouTube upload add up to ${compact(totalViews(credits))} views. Tap a face to hear that artist's biggest one.`;

initRecords(creditData);

reveal(document.querySelectorAll(".section__head, .subhead"));
reveal(faces.children, 0.02);

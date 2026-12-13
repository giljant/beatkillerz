import { $, esc } from "./util.js";

/** Fill the footer links every page ends with. */
export function initFooter(site, stores) {
  const { instagram, youtube } = site.contact;
  $("#foot-meta").innerHTML = [
    ...stores.map((store) => [`BeatStars: ${store.producer}`, store.url]),
    ["Instagram", `https://www.instagram.com/${instagram}/`],
    ["YouTube", youtube],
  ]
    .map(([label, url]) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`)
    .join("");
}

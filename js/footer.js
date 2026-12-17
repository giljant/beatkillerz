import { $, esc } from "./util.js";

/** Fill the footer links every page ends with. */
export function initFooter(site) {
  const { email, instagram, youtube } = site.contact;
  $("#foot-meta").innerHTML = [
    ["Instagram", `https://www.instagram.com/${instagram}/`],
    ["YouTube", youtube],
    ["Email", `mailto:${email}`],
  ]
    .map(([label, url]) => `<a href="${esc(url)}"${url.startsWith("http") ? ' target="_blank" rel="noopener"' : ""}>${esc(label)}</a>`)
    .join("");
}

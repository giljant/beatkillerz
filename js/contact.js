import { $, esc } from "./util.js";

const tileHtml = ({ label, value, note, url }) => {
  const tag = url ? "a" : "div";
  const link = url ? ` href="${esc(url)}"${url.startsWith("mailto:") ? "" : ' target="_blank" rel="noopener"'}` : "";
  return `
    <${tag} class="reach__item"${link}>
      <span class="reach__label mono">${esc(label)}</span>
      <span class="reach__value">${esc(value)}</span>
      ${note ? `<span class="reach__note">${esc(note)}</span>` : ""}
    </${tag}>`;
};

/**
 * Ways to reach the crew as a row of tiles. The home page shows the two
 * direct lines and what can be asked for; `full` adds every other channel.
 */
export function contactTiles(site, stores, { full = false } = {}) {
  const { email, instagram, youtube } = site.contact;
  const tiles = [
    { label: "Email", value: email, note: "Briefs, exclusives, anything with a deadline.", url: `mailto:${email}` },
    { label: "Instagram", value: `@${instagram}`, note: "Send a DM.", url: `https://ig.me/m/${instagram}` },
    { label: "Ask us for", value: site.services.join(" · ") },
  ];
  if (full) {
    tiles.push(
      { label: "YouTube", value: "BEATKILLERZ channel", url: youtube },
      ...stores.map((store) => ({
        label: "BeatStars",
        value: store.producer,
        note: `${store.tracks} beats. ${site.deals[store.producer] ?? ""}`.trim(),
        url: store.url,
      })),
    );
  }
  return tiles.map(tileHtml).join("");
}

/** The brief form: it writes the email, the visitor's mail app sends it. */
export function initBrief(site) {
  const { email, instagram } = site.contact;
  const brief = $("#brief");
  const serviceChips = $("#service-chips");
  const fields = brief.elements;

  // The license sheet links here with the service and the beat already chosen.
  const asked = new URLSearchParams(location.search);
  let service = site.services.includes(asked.get("service")) ? asked.get("service") : site.services[0];
  fields.reference.value = asked.get("reference") ?? "";

  serviceChips.innerHTML = site.services
    .map((name) => `<button class="chip" type="button" aria-pressed="${name === service}">${esc(name)}</button>`)
    .join("");
  serviceChips.addEventListener("click", (event) => {
    const chip = event.target.closest(".chip");
    if (!chip) return;
    service = chip.textContent;
    for (const other of serviceChips.children) other.setAttribute("aria-pressed", String(other === chip));
  });
  $("#brief-alt").innerHTML =
    `or write straight to <a href="mailto:${esc(email)}">${esc(email)}</a> · DM <a href="https://ig.me/m/${esc(instagram)}" target="_blank" rel="noopener">@${esc(instagram)}</a>`;

  brief.addEventListener("submit", (event) => {
    event.preventDefault();
    const required = [fields.artist, fields.message];
    const missing = required.filter((field) => !field.value.trim());
    for (const field of required) field.classList.toggle("is-missing", missing.includes(field));
    if (missing.length) {
      missing[0].focus();
      return;
    }
    const reference = fields.reference.value.trim();
    const body = [
      `Artist: ${fields.artist.value.trim()}`,
      `Need: ${service}`,
      ...(reference ? [`Sounds like: ${reference}`] : []),
      "",
      fields.message.value.trim(),
    ];
    const subject = `${service} — ${fields.artist.value.trim()}`;
    location.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.join("\n"))}`;
  });

  if (asked.has("reference")) fields.artist.focus();
}

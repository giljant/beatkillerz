import { $, esc } from "./util.js";

const tileHtml = ({ label, value, note, url }) => {
  const tag = url ? "a" : "div";
  const link = url ? ` href="${esc(url)}"${url.startsWith("http") ? ' target="_blank" rel="noopener"' : ""}` : "";
  return `
    <${tag} class="reach__item"${link}>
      <span class="reach__label mono">${esc(label)}</span>
      <span class="reach__value">${esc(value)}</span>
      ${note ? `<span class="reach__note">${esc(note)}</span>` : ""}
    </${tag}>`;
};

/** Ways to reach the crew as a row of tiles (home page): the two direct lines and what can be asked for. */
export function contactTiles(site) {
  const { email, instagram } = site.contact;
  return [
    { label: "Email", value: email, note: "Briefs, exclusives, anything with a deadline.", url: `mailto:${email}` },
    { label: "Instagram", value: `@${instagram}`, note: "Send a DM.", url: `https://ig.me/m/${instagram}` },
    { label: "Ask us for", value: site.services.map((service) => service.name).join(" · "), url: "services.html" },
  ]
    .map(tileHtml)
    .join("");
}

/** The contact page's left panel: every direct channel. */
export function contactInfoHtml(site) {
  const { email, instagram, youtube } = site.contact;
  return `
    <dl class="contact__list">
      <div><dt>Email</dt><dd><a href="mailto:${esc(email)}">${esc(email)}</a></dd></div>
      <div><dt>Instagram</dt><dd><a href="https://ig.me/m/${esc(instagram)}" target="_blank" rel="noopener">@${esc(instagram)}</a></dd></div>
      <div><dt>YouTube</dt><dd><a href="${esc(youtube)}" target="_blank" rel="noopener">BEATKILLERZ channel</a></dd></div>
    </dl>
    <p class="contact__note">We reply as soon as we can.</p>`;
}

/** The brief: name, email, one service, a message. It becomes an email the visitor's mail app sends. */
export function initBrief(site) {
  const brief = $("#brief");
  const { name, email, service, message } = brief.elements;

  // Service cards, price cards and the license sheet link here with a service picked.
  const asked = new URLSearchParams(location.search);
  service.innerHTML = site.brief.map((option) => `<option>${esc(option)}</option>`).join("");
  if (site.brief.includes(asked.get("service"))) service.value = asked.get("service");
  message.value = asked.get("message") ?? "";
  if (asked.has("service")) name.focus();
  brief.addEventListener("input", (event) => event.target.classList.remove("is-missing"));

  brief.addEventListener("submit", (event) => {
    event.preventDefault();
    const missing = [name, email].filter((field) => !field.value.trim() || !field.checkValidity());
    for (const field of [name, email]) field.classList.toggle("is-missing", missing.includes(field));
    if (missing.length) {
      missing[0].focus();
      return;
    }
    const body = [
      `Name: ${name.value.trim()}`,
      `Email: ${email.value.trim()}`,
      `Need: ${service.value}`,
      ...(message.value.trim() ? ["", message.value.trim()] : []),
    ];
    const subject = `${service.value} — ${name.value.trim()}`;
    location.href = `mailto:${site.contact.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.join("\n"))}`;
  });
}

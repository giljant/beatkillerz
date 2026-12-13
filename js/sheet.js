import { $, clock, esc, money, toast } from "./util.js";

const SHEET_HTML = `
  <dialog class="sheet" id="sheet" aria-labelledby="sheet-name">
    <form method="dialog"><button class="sheet__close icon-btn" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6.4 6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6z"/></svg></button></form>
    <div id="sheet-body"></div>
  </dialog>`;

/** Shareable address of one beat in the store. */
const beatLink = (beat) => new URL(`beats.html#beat=${beat.id}`, location.href).href;

/** The contact page, with the form pre-filled for exclusive rights to this beat. */
const exclusiveLink = (beat) =>
  `contact.html?${new URLSearchParams({ service: "Exclusive rights", reference: `${beat.name} (${beat.producer}) ${beat.url}` })}`;

const tierHtml = (tier, beat) => `
  <li class="tier">
    <div class="tier__top">
      <h3 class="tier__title">${esc(tier.title)}</h3>
      <p class="tier__price">${tier.offerOnly ? "Offer" : money(tier.price)}</p>
    </div>
    <p class="tier__files mono">${esc(tier.files.join(" + "))}</p>
    <dl class="tier__terms">
      ${tier.terms.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}
    </dl>
    <a class="btn btn--solid" href="${esc(beat.url)}" target="_blank" rel="noopener">Get it on BeatStars</a>
  </li>`;

/** License drawer for one beat: tiers and limits here, payment on BeatStars. Returns the function that opens it. */
export function initSheet(player, { deals }) {
  document.body.insertAdjacentHTML("beforeend", SHEET_HTML);
  const sheet = $("#sheet");
  const body = $("#sheet-body");
  let beat = null;

  const listenLabel = () => (player.current === beat && player.playing ? "Pause preview" : "Play preview");

  body.addEventListener("click", async (event) => {
    if (event.target.closest("#sheet-listen")) player.toggle(beat);
    if (event.target.closest("#sheet-share")) {
      await navigator.clipboard.writeText(beatLink(beat));
      toast(`Link to ${beat.name} copied`);
    }
  });
  player.addEventListener("state", () => {
    const button = $("#sheet-listen");
    if (button) button.textContent = listenLabel();
  });
  // A click on the backdrop lands on the dialog element itself.
  sheet.addEventListener("click", (event) => {
    if (event.target === sheet) sheet.close();
  });

  return function open(selected) {
    beat = selected;
    const facts = [beat.producer, beat.bpm && `${beat.bpm} BPM`, beat.key, clock(beat.duration), ...beat.genres];
    body.innerHTML = `
      <header class="sheet__head">
        ${beat.art ? `<img class="sheet__art" src="${esc(beat.art)}" alt="">` : `<div class="sheet__art"></div>`}
        <div>
          <h2 class="sheet__name" id="sheet-name">${esc(beat.name)}</h2>
          <p class="sheet__style mono">${esc(beat.style)}</p>
        </div>
      </header>
      <p class="sheet__facts mono">${facts.filter(Boolean).map((fact) => `<span>${esc(fact)}</span>`).join("")}</p>
      <p class="sheet__actions">
        <button class="btn" id="sheet-listen" type="button">${listenLabel()}</button>
        <button class="link mono" id="sheet-share" type="button">Copy link to this beat</button>
      </p>
      <ul>${beat.licenses.map((tier) => tierHtml(tier, beat)).join("")}</ul>
      <div class="sheet__after">
        ${deals[beat.producer] ? `<p><strong>${esc(deals[beat.producer])}</strong> when you check out with ${esc(beat.producer)} on BeatStars.</p>` : ""}
        ${beat.freeDownload ? `<p>Just writing for now? <a href="${esc(beat.url)}" target="_blank" rel="noopener">Download the free tagged version</a> on BeatStars.</p>` : ""}
        <p>Want this one off the market, or the stems? <a href="${esc(exclusiveLink(beat))}">Ask for exclusive rights</a></p>
      </div>`;
    sheet.showModal();
    sheet.scrollTop = 0;
  };
}

export const $ = (selector, root = document) => root.querySelector(selector);

export async function load(name) {
  // "no-cache": ask the server every time. The host lets browsers keep files for ten
  // minutes, and a visitor must not see yesterday's beats and credits because of it.
  const response = await fetch(`data/${name}.json`, { cache: "no-cache" });
  if (!response.ok) throw new Error(`data/${name}.json: HTTP ${response.status}`);
  return response.json();
}

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
/** Escape text that goes into an HTML template string. */
export const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ENTITIES[char]);

export const clock = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

const compactFormat = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
export const compact = (number) => compactFormat.format(number);

export const money = (amount) => `$${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;

export const lowestPrice = (beat) => Math.min(...beat.licenses.map((tier) => tier.price));

/**
 * The name every beat is sold under. `beat.producer` stays in the data only to say
 * whose BeatStars store the beat checks out in: the bundle deals differ per store.
 */
export const CREW = "BEATKILLERZ";

export const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

export const isTyping = (target) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

let toastNode;
let toastTimer;
export function toast(message) {
  if (!toastNode) {
    toastNode = Object.assign(document.createElement("p"), { className: "toast mono", role: "status" });
    document.body.append(toastNode);
    void toastNode.offsetWidth; // start from the hidden state so the first toast fades in too
  }
  toastNode.textContent = message;
  toastNode.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastNode.classList.remove("is-on"), 2200);
}

const revealer = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("is-in");
      revealer.unobserve(entry.target);
    }
  },
  { rootMargin: "0px 0px -8% 0px" },
);

/** Fade elements up the first time they scroll into view; `stagger` delays siblings. */
export function reveal(elements, stagger = 0) {
  [...elements].forEach((element, index) => {
    element.classList.add("reveal");
    element.style.setProperty("--d", `${index * stagger}s`);
    revealer.observe(element);
  });
}

import { $, esc, isTyping, lowestPrice } from "./util.js";

const TEMPO_TOLERANCE = 5;
const TAP_RESET_MS = 2000;

/** A 140 BPM beat also fits a 70 or 280 BPM count, so compare all three readings. */
const fitsTempo = (bpm, target) =>
  bpm != null && [bpm, bpm * 2, bpm / 2].some((reading) => Math.abs(reading - target) <= TEMPO_TOLERANCE);

const SORTS = {
  new: (a, b) => b.released.localeCompare(a.released),
  plays: (a, b) => b.plays - a.plays,
  bpm: (a, b) => (a.bpm ?? 999) - (b.bpm ?? 999),
  price: (a, b) => lowestPrice(a) - lowestPrice(b),
};

/** The store's search, filters and tap tempo. Feeds whatever matches to the beat list. */
export function initCatalog(beats, rows) {
  const filters = { query: "", producer: null, genre: null, bpm: null, sort: "new" };

  const haystacks = new Map(
    beats.map((beat) => [
      beat,
      [beat.name, beat.style, beat.producer, beat.key, beat.bpm, ...beat.genres, ...beat.tags].join(" ").toLowerCase(),
    ]),
  );

  function visible() {
    const words = filters.query.toLowerCase().split(/\s+/).filter(Boolean);
    return beats
      .filter(
        (beat) =>
          (!filters.producer || beat.producer === filters.producer) &&
          (!filters.genre || beat.genres.includes(filters.genre)) &&
          (!filters.bpm || fitsTempo(beat.bpm, filters.bpm)) &&
          words.every((word) => haystacks.get(beat).includes(word)),
      )
      .sort(SORTS[filters.sort]);
  }

  function render() {
    const shown = visible();
    rows.render(shown, { bpmMatches: filters.bpm != null });
    $("#beats-empty").hidden = shown.length > 0;
    const narrowed = shown.length < beats.length;
    $("#list-status").textContent =
      (narrowed ? `${shown.length} of ${beats.length} beats match` : `${beats.length} beats`) +
      (filters.bpm ? ` · ${filters.bpm} BPM ±${TEMPO_TOLERANCE}, half and double time included` : "");
  }

  function chipGroup(container, options, key) {
    container.innerHTML = options
      .map(({ value, label, count }) => {
        const tally = count == null ? "" : `<span>${count}</span>`;
        return `<button class="chip" type="button" data-value="${esc(value ?? "")}" aria-pressed="${value === filters[key]}">${esc(label)}${tally}</button>`;
      })
      .join("");
    container.addEventListener("click", (event) => {
      const chip = event.target.closest(".chip");
      if (!chip) return;
      filters[key] = chip.dataset.value || null;
      for (const other of container.children) other.setAttribute("aria-pressed", String(other === chip));
      render();
    });
  }

  const tally = (values) => {
    const counts = new Map();
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]);
  };

  chipGroup(
    $("#producer-chips"),
    [
      { value: null, label: "All producers" },
      ...tally(beats.map((beat) => beat.producer)).map(([value, count]) => ({ value, label: value, count })),
    ],
    "producer",
  );
  chipGroup(
    $("#genre-chips"),
    [
      { value: null, label: "Any genre" },
      ...tally(beats.flatMap((beat) => beat.genres))
        .slice(0, 6)
        .map(([value, count]) => ({ value, label: value, count })),
    ],
    "genre",
  );

  const search = $("#search");
  search.addEventListener("input", () => {
    filters.query = search.value;
    render();
  });
  $("#sort").addEventListener("change", (event) => {
    filters.sort = event.target.value;
    render();
  });

  // ----- Tap tempo -----
  const pad = $("#tap");
  const slider = $("#bpm");
  let taps = [];

  function setTempo(bpm) {
    filters.bpm = bpm;
    $("#tap-value").textContent = bpm ?? "—";
    $("#tempo-fine").hidden = bpm == null;
    if (bpm != null) slider.value = String(bpm);
    render();
  }

  function tap() {
    const now = performance.now();
    if (taps.length && now - taps.at(-1) > TAP_RESET_MS) taps = [];
    taps.push(now);
    taps = taps.slice(-7);
    pad.classList.add("is-hit");
    requestAnimationFrame(() => requestAnimationFrame(() => pad.classList.remove("is-hit")));
    if (taps.length < 3) {
      $("#tap-value").textContent = "·".repeat(taps.length);
      return;
    }
    let bpm = 60000 / ((taps.at(-1) - taps[0]) / (taps.length - 1));
    // Fold wild taps back into the range beats are actually made in.
    while (bpm > Number(slider.max)) bpm /= 2;
    while (bpm < Number(slider.min)) bpm *= 2;
    setTempo(Math.round(bpm));
  }

  pad.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    tap();
  });
  pad.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) tap();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
    if (event.key.toLowerCase() === "t" && !event.repeat) tap();
    else if (event.key === "/") {
      event.preventDefault();
      search.focus();
    }
  });
  slider.addEventListener("input", () => setTempo(Number(slider.value)));
  $("#tempo-clear").addEventListener("click", () => {
    taps = [];
    setTempo(null);
  });

  function reset() {
    Object.assign(filters, { query: "", producer: null, genre: null });
    search.value = "";
    for (const group of [$("#producer-chips"), $("#genre-chips")]) {
      [...group.children].forEach((chip, index) => chip.setAttribute("aria-pressed", String(index === 0)));
    }
    taps = [];
    setTempo(null);
  }
  $("#reset-filters").addEventListener("click", reset);

  render();

  return {
    /** Scroll a beat into view, clearing filters first if they hide it. */
    show(beat) {
      if (!rows.has(beat)) reset();
      rows.scrollTo(beat);
    },
  };
}

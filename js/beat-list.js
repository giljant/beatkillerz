import { clock, esc, lowestPrice, money } from "./util.js";

const STATE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l14-8z"/></svg>';

function wavePath(peaks) {
  let path = "";
  for (let i = 0; i < peaks.length; i += 2) {
    const half = Math.max(0.5, (peaks[i] / 99) * 16);
    path += `M${i + 1},${(17 - half).toFixed(1)}V${(17 + half).toFixed(1)}`;
  }
  return path;
}

function rowHtml(beat, bpmMatches) {
  const wave = `viewBox="0 0 ${beat.peaks.length} 34" preserveAspectRatio="none"><path d="${wavePath(beat.peaks)}"/></svg>`;
  return `
  <li class="beat" data-id="${beat.id}">
    <button class="beat__play" type="button" aria-label="Play ${esc(beat.name)}">
      ${beat.art ? `<img src="${esc(beat.art)}" alt="" loading="lazy" width="56" height="56">` : `<span class="beat__letter">${esc(beat.name[0])}</span>`}
      <span class="beat__state">${STATE_ICON}</span>
    </button>
    <div class="beat__main">
      <p class="beat__name">${esc(beat.name)}</p>
      <p class="beat__style mono">${esc(beat.style || beat.genres.join(" · "))}</p>
    </div>
    <p class="beat__producer mono">${esc(beat.producer)}</p>
    <p class="beat__bpm mono${bpmMatches ? " is-match" : ""}">${beat.bpm ?? "—"}<small>BPM</small></p>
    <p class="beat__key mono">${esc(beat.key ?? "—")}</p>
    <p class="beat__len mono">${clock(beat.duration)}</p>
    <div class="beat__wave" aria-hidden="true">
      <svg ${wave}
      <svg class="beat__wave-played" ${wave}
    </div>
    <button class="btn beat__buy" type="button" aria-label="License ${esc(beat.name)}, from ${money(lowestPrice(beat))}">${money(lowestPrice(beat))}+</button>
  </li>`;
}

/**
 * A list of beat rows that doubles as the player: a click plays, the price
 * opens the licenses, the waveform shows the playhead and scrubs on drag.
 * Whatever is rendered becomes the player's queue.
 */
export function initBeatList(list, player, { onBuy }) {
  let byId = new Map();
  let frame = 0;

  const rowOf = (beat) => beat && list.querySelector(`[data-id="${beat.id}"]`);

  function markCurrent() {
    for (const row of list.children) {
      const beat = byId.get(row.dataset.id);
      const current = beat === player.current;
      row.classList.toggle("is-current", current);
      row.classList.toggle("is-playing", current && player.playing);
      row.firstElementChild.setAttribute("aria-label", `${current && player.playing ? "Pause" : "Play"} ${beat.name}`);
      if (!current) {
        row.style.removeProperty("--played");
        row.querySelector(".beat__len").textContent = clock(beat.duration);
      }
    }
    showPlayhead();
  }

  function showPlayhead() {
    const row = rowOf(player.current);
    if (!row) return;
    row.style.setProperty("--played", player.progress.toFixed(4));
    const elapsed = player.audio.currentTime;
    row.querySelector(".beat__len").textContent = clock(elapsed > 0 ? elapsed : player.duration);
  }

  // timeupdate fires about four times a second; redraw every frame while playing so the fill glides.
  function loop() {
    showPlayhead();
    frame = player.playing ? requestAnimationFrame(loop) : 0;
  }

  player.addEventListener("track", markCurrent);
  player.addEventListener("state", () => {
    markCurrent();
    if (player.playing && !frame) loop();
  });
  player.addEventListener("time", () => {
    if (!frame) showPlayhead();
  });

  const fractionAt = (wave, event) => {
    const box = wave.getBoundingClientRect();
    return Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
  };
  list.addEventListener("pointerdown", (event) => {
    const wave = event.target.closest(".beat__wave");
    if (!wave || event.button !== 0) return;
    const beat = byId.get(wave.closest(".beat").dataset.id);
    // Seek before play: seeking an unloaded track reloads it, which would cancel a play already under way.
    player.cue(beat);
    player.seek(fractionAt(wave, event));
    if (!player.playing) player.play();
    wave.setPointerCapture(event.pointerId);
  });
  list.addEventListener("pointermove", (event) => {
    const wave = event.target.closest(".beat__wave");
    if (wave?.hasPointerCapture(event.pointerId)) player.seek(fractionAt(wave, event));
  });

  // One listener for the whole list: the price opens licenses, the waveform scrubs, anything else plays.
  list.addEventListener("click", (event) => {
    const row = event.target.closest(".beat");
    if (!row || event.target.closest(".beat__wave")) return;
    const beat = byId.get(row.dataset.id);
    if (event.target.closest(".beat__buy")) onBuy(beat);
    else player.toggle(beat);
  });

  return {
    /** Replace the rows. `bpmMatches` highlights the tempo column while a tempo filter is on. */
    render(beats, { bpmMatches = false } = {}) {
      byId = new Map(beats.map((beat) => [beat.id, beat]));
      player.queue = beats;
      list.innerHTML = beats.map((beat) => rowHtml(beat, bpmMatches)).join("");
      markCurrent();
    },
    has: (beat) => Boolean(rowOf(beat)),
    scrollTo: (beat) => rowOf(beat)?.scrollIntoView({ block: "center" }),
  };
}

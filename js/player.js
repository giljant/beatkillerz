/**
 * One audio element for the whole site.
 *
 * Events: "track" (another beat was cued), "state" (play/pause flipped),
 * "time" (playhead moved). `queue` is whatever list the visitor is looking
 * at, so next/previous follow the filters.
 */
export class Player extends EventTarget {
  audio = new Audio();
  queue = [];
  current = null;
  #context = null;
  #analyser = null;
  #bins = null;

  constructor() {
    super();
    this.audio.preload = "none";
    for (const type of ["play", "pause"]) {
      this.audio.addEventListener(type, () => this.dispatchEvent(new Event("state")));
    }
    for (const type of ["timeupdate", "seeked", "loadedmetadata"]) {
      this.audio.addEventListener(type, () => this.dispatchEvent(new Event("time")));
    }
    this.audio.addEventListener("ended", () => this.step(1));
  }

  get playing() {
    return !this.audio.paused;
  }

  get duration() {
    return Number.isFinite(this.audio.duration) ? this.audio.duration : (this.current?.duration ?? 0);
  }

  /** Playhead position, 0..1. */
  get progress() {
    return this.duration ? this.audio.currentTime / this.duration : 0;
  }

  cue(beat) {
    if (beat === this.current) return;
    this.current = beat;
    this.audio.src = beat.audio;
    this.dispatchEvent(new Event("track"));
    this.dispatchEvent(new Event("time"));
  }

  play(beat = this.current) {
    if (!beat) return;
    this.cue(beat);
    this.#connectAnalyser();
    // Rejected when another play/pause interrupts this one; the state event covers it.
    this.audio.play().catch(() => {});
  }

  toggle(beat = this.current) {
    if (beat === this.current && this.playing) this.audio.pause();
    else this.play(beat);
  }

  step(direction) {
    if (!this.queue.length) return;
    const index = this.queue.indexOf(this.current);
    const next = index === -1 ? 0 : (index + direction + this.queue.length) % this.queue.length;
    this.play(this.queue[next]);
  }

  seek(fraction) {
    if (!this.current) return;
    const target = Math.min(1, Math.max(0, fraction)) * this.duration;
    // Before metadata arrives the element ignores currentTime; load first.
    if (this.audio.readyState === 0) {
      this.audio.addEventListener("loadedmetadata", () => (this.audio.currentTime = target), { once: true });
      this.audio.load();
    } else {
      this.audio.currentTime = target;
    }
  }

  nudge(seconds) {
    if (this.duration) this.seek((this.audio.currentTime + seconds) / this.duration);
  }

  /** Low-end energy of what is playing right now, 0..1. Drives the globe. */
  level() {
    if (!this.#analyser || !this.playing) return 0;
    this.#analyser.getByteFrequencyData(this.#bins);
    return (this.#bins[1] + this.#bins[2] + this.#bins[3]) / 765;
  }

  /** Needs a user gesture, so it happens on the first play instead of at load. */
  #connectAnalyser() {
    if (this.#context) {
      // A context that started suspended would mute the element routed through it.
      this.#context.resume();
      return;
    }
    this.#context = new AudioContext();
    this.#analyser = this.#context.createAnalyser();
    this.#analyser.fftSize = 256;
    this.#analyser.smoothingTimeConstant = 0.75;
    this.#bins = new Uint8Array(this.#analyser.frequencyBinCount);
    this.#context.createMediaElementSource(this.audio).connect(this.#analyser).connect(this.#context.destination);
    this.#context.resume();
  }
}

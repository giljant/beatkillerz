import { reducedMotion } from "./util.js";

const RAD = Math.PI / 180;
/**
 * Resting view. Wide canvases centre on the mid-Atlantic, so Chicago and the
 * Balkans share the dome; narrow ones cannot fit both and centre on Europe.
 */
const WIDE_YAW = 22 * RAD;
const NARROW_YAW = -14 * RAD;
/** How far the idle globe sways either side of its resting view. Narrow canvases sway less, or the pins leave the frame. */
const WIDE_SWAY = 0.34;
const NARROW_SWAY = 0.2;
const HOME_PITCH = -12 * RAD;
/** How far down the canvas the top of the sphere sits. Only the cap above the bottom edge is ever seen. */
const HORIZON = 0.62;
const ARC_POINTS = 64;
const HIT_RADIUS = 26;
/** Sky behind the globe: at most STAR_COUNT stars, one per STAR_AREA CSS pixels of canvas. */
const STAR_COUNT = 560;
const STAR_AREA = 3200;
const STAR_FIELDS = 4;

const unit = (lon, lat) => {
  const lambda = lon * RAD;
  const phi = lat * RAD;
  return [Math.cos(phi) * Math.sin(lambda), Math.sin(phi), Math.cos(phi) * Math.cos(lambda)];
};

/** Great-circle path between two unit vectors, lifted off the surface mid-flight. */
function arc(from, to) {
  const dot = from[0] * to[0] + from[1] * to[1] + from[2] * to[2];
  const angle = Math.acos(Math.min(1, Math.max(-1, dot)));
  const lift = Math.min(0.32, angle * 0.34);
  const points = new Float32Array(ARC_POINTS * 3);
  for (let i = 0; i < ARC_POINTS; i++) {
    const t = i / (ARC_POINTS - 1);
    const a = Math.sin((1 - t) * angle) / Math.sin(angle);
    const b = Math.sin(t * angle) / Math.sin(angle);
    const height = 1 + lift * Math.sin(Math.PI * t);
    for (let axis = 0; axis < 3; axis++) points[i * 3 + axis] = (a * from[axis] + b * to[axis]) * height;
  }
  return points;
}

function graticule() {
  const lines = [];
  for (let lon = -180; lon < 180; lon += 20) {
    const line = [];
    for (let lat = -90; lat <= 90; lat += 3) line.push(...unit(lon, lat));
    lines.push(new Float32Array(line));
  }
  for (let lat = -80; lat <= 80; lat += 20) {
    const line = [];
    for (let lon = -180; lon <= 180; lon += 3) line.push(...unit(lon, lat));
    lines.push(new Float32Array(line));
  }
  return lines;
}

/**
 * Stars as [x, y, depth, phase] with x and y in 0..1 of the canvas. Seeded, so
 * the sky is the same on every visit; most stars are far (small and faint).
 */
function starfield() {
  let seed = 0x2f6e2b1;
  const random = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 2 ** 32;
  };
  const stars = new Float32Array(STAR_COUNT * STAR_FIELDS);
  for (let i = 0; i < stars.length; i += STAR_FIELDS) {
    stars[i] = random();
    stars[i + 1] = random();
    stars[i + 2] = random() ** 3;
    stars[i + 3] = random() * Math.PI * 2;
  }
  return stars;
}

/**
 * The home masthead's globe, drawn live on a 2D canvas as a horizon: a sphere
 * wider than the canvas whose cap rises into view. Continents are dots, crew
 * cities and placement cities are pins, and every route runs from the
 * producer's city to where the record came out.
 *
 * pins:      [{ lon, lat, label, kind: "crew" | "placement", labelAt }]
 * routes:    [[fromPin, toPin]]
 * level:     () => 0..1, loudness of the beat that is playing
 * onPin:     (pin | null, x, y) => void, in CSS pixels relative to the canvas
 * footprint: () => CSS pixels, how wide the sphere is where it meets the bottom edge
 */
export function initGlobe(canvas, { land, pins, routes, level, onPin, footprint }) {
  const context = canvas.getContext("2d");
  const css = getComputedStyle(document.documentElement);
  const INK = css.getPropertyValue("--ink").trim();
  const HOT = css.getPropertyValue("--hot").trim();
  const BG = css.getPropertyValue("--bg").trim();
  const GLOW = css.getPropertyValue("--glow").trim();

  const dots = new Float32Array((land.length / 2) * 3);
  for (let i = 0; i < land.length; i += 2) dots.set(unit(land[i] / 10, land[i + 1] / 10), (i / 2) * 3);
  const lines = graticule();
  const stars = starfield();
  const marks = pins.map((pin, index) => ({ pin, at: unit(pin.lon, pin.lat), phase: index * 0.37, x: 0, y: 0, shown: false }));
  const flights = routes.map(([from, to], index) => ({
    points: arc(unit(from.lon, from.lat), unit(to.lon, to.lat)),
    phase: index * 0.45,
    sx: new Float32Array(ARC_POINTS),
    sy: new Float32Array(ARC_POINTS),
    seen: new Uint8Array(ARC_POINTS),
  }));

  let ratio = 1;
  let width = 0;
  let height = 0;
  let span = 0; // footprint in canvas pixels
  // What dragging has done to the resting view, as a rotation matrix (row-major). A matrix and not
  // two angles: the surface then follows the pointer in every direction, over the poles and around.
  const grip = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  let spinH = 0; // rotation still coasting after a release, per frame
  let spinV = 0;
  let energy = 0;
  let dragging = false;
  let travelled = 0;
  let last = { x: 0, y: 0 };
  let active = null;
  let visible = true;
  let frame = 0;
  const born = performance.now();

  // Per-frame view matrix and screen mapping, shared by everything that projects.
  const view = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  let cx = 0;
  let cy = 0;
  let radius = 0;
  const out = [0, 0, 0];

  function project(x, y, z) {
    out[0] = cx + radius * (view[0] * x + view[1] * y + view[2] * z);
    out[1] = cy - radius * (view[3] * x + view[4] * y + view[5] * z);
    out[2] = view[6] * x + view[7] * y + view[8] * z;
    return out;
  }

  /** Turn the dragged globe `h` radians about the screen's vertical axis, then `v` about its horizontal one. */
  function roll(h, v) {
    const cosH = Math.cos(h);
    const sinH = Math.sin(h);
    const cosV = Math.cos(v);
    const sinV = Math.sin(v);
    for (let column = 0; column < 3; column++) {
      const x = grip[column];
      const y = grip[3 + column];
      const z = grip[6 + column] * cosH - x * sinH;
      grip[column] = x * cosH + grip[6 + column] * sinH;
      grip[3 + column] = y * cosV - z * sinV;
      grip[6 + column] = y * sinV + z * cosV;
    }
  }

  function label(mark, x, y) {
    const text = mark.pin.label.toUpperCase();
    context.font = `500 ${10 * ratio}px "Martian Mono", monospace`;
    const textWidth = context.measureText(text).width;
    // Crew cities sit a few degrees apart, so labels stand off on a leader line.
    // Near the canvas edge the label slides back inside, up to just short of its pin.
    const side = mark.pin.labelAt ?? "right";
    const reach = 24 * ratio;
    const near = 10 * ratio;
    const pad = 4 * ratio;
    const inset = 8 * ratio + pad;
    const fit = (start) => Math.min(Math.max(start, inset), width - inset - textWidth);
    let left;
    let middle = y;
    let edgeX;
    let edgeY = y;
    if (side === "right") {
      left = Math.max(x + near, fit(x + reach));
      edgeX = left;
    } else if (side === "left") {
      left = Math.min(x - near - textWidth, fit(x - reach - textWidth));
      edgeX = left + textWidth;
    } else {
      const down = side === "below" ? 1 : -1;
      left = fit(x - textWidth / 2);
      middle = y + down * reach;
      edgeX = Math.min(Math.max(x, left), left + textWidth);
      edgeY = middle - down * 7 * ratio;
    }
    context.globalAlpha = 1;
    context.lineWidth = ratio;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(edgeX, edgeY);
    context.stroke();
    context.fillStyle = mark === active ? HOT : BG;
    context.fillRect(left - pad, middle - 7 * ratio - pad / 2, textWidth + pad * 2, 14 * ratio + pad);
    context.fillStyle = mark === active ? BG : INK;
    context.textBaseline = "middle";
    context.fillText(text, left, middle + ratio);
  }

  function draw(now) {
    if (!height) return; // not laid out yet: the radius below divides by the canvas height
    const still = reducedMotion.matches;
    const time = now / 1000;
    const intro = still ? 1 : 1 - (1 - Math.min(1, (now - born) / 1600)) ** 3;
    if (!dragging && (spinH || spinV)) {
      roll(spinH, spinV);
      spinH *= 0.94;
      spinV *= 0.94;
    }
    energy += (level() - energy) * 0.3;
    // The sphere leaves the bottom edge exactly as wide as the content column that starts under it.
    // Tall, narrow canvases would get a small ball that way, so they keep a horizon wider than the frame.
    const drop = height * (1 - HORIZON);
    radius = Math.max(height * 0.7, ((span / 2) ** 2 + drop ** 2) / (2 * drop));
    cx = width / 2;
    cy = height * HORIZON + radius + (1 - intro) * 60 * ratio;
    // Chicago and the Balkans sit about 0.6 radii either side of the mid-Atlantic.
    const wide = radius * 0.6 < width * 0.46;
    const sway = still ? 0 : Math.sin(time * 0.13) * (wide ? WIDE_SWAY : NARROW_SWAY);
    // Resting view: the globe turned about its own axis (home plus the idle sway), then tipped towards the viewer.
    const yaw = (wide ? WIDE_YAW : NARROW_YAW) + sway;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(HOME_PITCH);
    const sinP = Math.sin(HOME_PITCH);
    const rest = [cosY, 0, sinY, sinY * sinP, cosP, -cosY * sinP, -sinY * cosP, sinP, cosY * cosP];
    for (let row = 0; row < 9; row += 3) {
      for (let column = 0; column < 3; column++) {
        view[row + column] = grip[row] * rest[column] + grip[row + 1] * rest[3 + column] + grip[row + 2] * rest[6 + column];
      }
    }

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);

    // Stars first: the haze and the sphere are painted over them. They twinkle,
    // drift slowly (near ones faster) and brighten with the beat; the nearest are four-point sparkles.
    const used = Math.min(STAR_COUNT, Math.round((width * height) / (ratio * ratio * STAR_AREA)));
    const tinted = Math.floor(used / 6);
    const drift = still ? 0 : time * 0.0012;
    context.fillStyle = HOT;
    for (let i = 0; i < used; i++) {
      if (i === tinted) context.fillStyle = INK;
      const at = i * STAR_FIELDS;
      const depth = stars[at + 2];
      const x = ((stars[at] + drift * (0.3 + depth)) % 1) * width;
      const y = stars[at + 1] * height;
      if ((x - cx) ** 2 + (y - cy) ** 2 < radius ** 2) continue;
      const twinkle = still ? 1 : 0.7 + 0.3 * Math.sin(time * (0.7 + depth * 1.6) + stars[at + 3]);
      const size = (1 + depth * 1.4) * ratio;
      context.globalAlpha = Math.min(1, (0.34 + 0.6 * depth) * twinkle * (1 + energy * 0.6)) * intro;
      context.fillRect(x - size / 2, y - size / 2, size, size);
      if (depth < 0.7) continue;
      const ray = size * 2.6;
      const thin = size * 0.4;
      context.fillRect(x - ray, y - thin / 2, ray * 2, thin);
      context.fillRect(x - thin / 2, y - ray, thin, ray * 2);
    }

    // Atmosphere: a haze hugging the limb that swells with the beat.
    const haze = context.createRadialGradient(cx, cy, radius * 0.985, cx, cy, radius * 1.12);
    haze.addColorStop(0, `rgba(${GLOW}, ${0.5 + energy * 0.4})`);
    haze.addColorStop(1, `rgba(${GLOW}, 0)`);
    context.globalAlpha = intro;
    context.fillStyle = haze;
    context.beginPath();
    context.arc(cx, cy, radius * 1.12, 0, Math.PI * 2);
    context.fill();

    // Sphere body, lit from the top so it reads as a ball and not a disc.
    const shade = context.createRadialGradient(cx, cy - radius * 0.86, radius * 0.04, cx, cy - radius * 0.5, radius * 0.9);
    shade.addColorStop(0, "#17123a");
    shade.addColorStop(1, BG);
    context.globalAlpha = 1;
    context.fillStyle = shade;
    context.beginPath();
    context.arc(cx, cy, radius, 0, Math.PI * 2);
    context.fill();

    context.strokeStyle = INK;
    context.lineWidth = ratio;
    context.globalAlpha = 0.2 * intro;
    context.beginPath();
    for (const line of lines) {
      let pen = false;
      for (let i = 0; i < line.length; i += 3) {
        const [x, y, z] = project(line[i], line[i + 1], line[i + 2]);
        if (z <= 0) pen = false;
        else if (pen) context.lineTo(x, y);
        else {
          context.moveTo(x, y);
          pen = true;
        }
      }
    }
    context.stroke();

    context.fillStyle = INK;
    const dotSize = Math.max(1.5 * ratio, radius * 0.005) * (1 + energy * 1.1);
    for (let i = 0; i < dots.length; i += 3) {
      const [x, y, z] = project(dots[i], dots[i + 1], dots[i + 2]);
      if (z <= 0.02) continue;
      const size = dotSize * (0.5 + 0.8 * z);
      context.globalAlpha = (0.22 + 0.7 * z) * intro;
      context.fillRect(x - size / 2, y - size / 2, size, size);
    }

    context.globalAlpha = intro;
    context.lineWidth = 2 * ratio;
    context.beginPath();
    context.arc(cx, cy, radius, 0, Math.PI * 2);
    context.stroke();

    context.strokeStyle = HOT;
    context.lineCap = "round";
    for (const flight of flights) {
      context.globalAlpha = 0.45 * intro;
      context.lineWidth = ratio;
      context.beginPath();
      let pen = false;
      for (let i = 0; i < ARC_POINTS; i++) {
        const [x, y, z] = project(flight.points[i * 3], flight.points[i * 3 + 1], flight.points[i * 3 + 2]);
        // A lifted point past the limb is still in view while it clears the disc.
        const seen = z > 0 || (x - cx) ** 2 + (y - cy) ** 2 > radius ** 2;
        flight.sx[i] = x;
        flight.sy[i] = y;
        flight.seen[i] = seen ? 1 : 0;
        if (!seen) pen = false;
        else if (pen) context.lineTo(x, y);
        else {
          context.moveTo(x, y);
          pen = true;
        }
      }
      context.stroke();
      if (still) continue;
      // A bright head runs from the producer's city to the release city.
      const head = (time * 0.3 + flight.phase) % 1.4;
      context.lineWidth = 2.5 * ratio;
      for (let i = 1; i < ARC_POINTS; i++) {
        const behind = head - i / (ARC_POINTS - 1);
        if (behind < 0 || behind > 0.28 || !flight.seen[i] || !flight.seen[i - 1]) continue;
        context.globalAlpha = 1 - behind / 0.28;
        context.beginPath();
        context.moveTo(flight.sx[i - 1], flight.sy[i - 1]);
        context.lineTo(flight.sx[i], flight.sy[i]);
        context.stroke();
      }
    }

    for (const mark of marks) {
      const [x, y, z] = project(mark.at[0], mark.at[1], mark.at[2]);
      mark.x = x / ratio;
      mark.y = y / ratio;
      mark.shown = z > 0.1;
      if (!mark.shown) continue;
      const crew = mark.pin.kind === "crew";
      context.strokeStyle = context.fillStyle = crew ? HOT : INK;
      if (!still) {
        const ripple = (time * 0.7 + mark.phase) % 1;
        context.globalAlpha = (1 - ripple) * 0.9;
        context.lineWidth = 1.5 * ratio;
        context.beginPath();
        context.arc(x, y, (5 + ripple * 15 + energy * 10) * ratio, 0, Math.PI * 2);
        context.stroke();
      }
      context.globalAlpha = 1;
      const size = (crew ? 4.5 : 3.5) * ratio;
      context.beginPath();
      if (crew) {
        context.moveTo(x, y - size);
        context.lineTo(x + size, y);
        context.lineTo(x, y + size);
        context.lineTo(x - size, y);
      } else {
        context.arc(x, y, size, 0, Math.PI * 2);
      }
      context.fill();
      label(mark, x, y);
    }

    if (active) {
      if (active.shown) onPin(active.pin, active.x, active.y);
      else setActive(null);
    }
  }

  function loop(now) {
    draw(now);
    frame = visible && !reducedMotion.matches ? requestAnimationFrame(loop) : 0;
  }
  const kick = () => {
    if (!frame) frame = requestAnimationFrame(loop);
  };

  function setActive(mark) {
    if (mark === active) return;
    active = mark;
    canvas.style.cursor = mark ? "pointer" : "";
    if (!mark) onPin(null, 0, 0);
    kick();
  }

  function nearest(event) {
    const box = canvas.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    let best = null;
    let bestDistance = HIT_RADIUS;
    for (const mark of marks) {
      const distance = Math.hypot(mark.x - x, mark.y - y);
      if (mark.shown && distance < bestDistance) {
        best = mark;
        bestDistance = distance;
      }
    }
    return best;
  }

  canvas.addEventListener("pointerdown", (event) => {
    dragging = true;
    travelled = 0;
    spinH = spinV = 0;
    last = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("is-dragging");
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!dragging) {
      if (event.pointerType === "mouse") setActive(nearest(event));
      return;
    }
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    last = { x: event.clientX, y: event.clientY };
    travelled += Math.abs(dx) + Math.abs(dy);
    roll(dx * 0.0052, dy * 0.0052);
    spinH = dx * 0.0026;
    spinV = dy * 0.0026;
    kick();
  });
  const release = (event) => {
    if (!dragging) return;
    dragging = false;
    canvas.classList.remove("is-dragging");
    // The browser took the gesture over to scroll the page: that swipe must not fling the globe.
    if (event.type === "pointercancel") spinH = spinV = 0;
    // A press that barely moved is a tap: select the pin under it, or clear.
    if (event.type === "pointerup" && travelled < 6) setActive(nearest(event));
    kick();
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("pointerleave", (event) => {
    if (!dragging && event.pointerType === "mouse") setActive(null);
  });

  new ResizeObserver(() => {
    ratio = Math.min(2, devicePixelRatio);
    width = canvas.width = Math.round(canvas.clientWidth * ratio);
    height = canvas.height = Math.round(canvas.clientHeight * ratio);
    span = footprint() * ratio;
    kick();
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) kick();
  }).observe(canvas);
  document.fonts.ready.then(kick);
}

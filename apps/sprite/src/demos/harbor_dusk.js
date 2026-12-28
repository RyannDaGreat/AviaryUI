/**
 * Demo: "Aurora Harbor". A looping 192x108 polar harbour at dusk: dithered sky, rippling aurora, twinkling stars,
 * moonlit mountains, a lighthouse whose beam sweeps, an ice shelf with a penguin colony, and a calm sea that mirrors it all.
 * Every motion is a periodic function of frame / FRAMES, so the last frame flows into the first.
 */
import {Raster, rng, toPixel} from "./draw.js";

export const meta = {id: "harbor_dusk", name: "Aurora Harbor", description: "Looping polar harbour at dusk: aurora, lighthouse, penguins."};

const W = 192, H = 108;
const FRAMES = 16;
const FRAME_MS = 120;
const TAU = Math.PI * 2;

// Palette, as ramps dark -> light. Hue shifts from indigo shadows to violet/rose glow, cyan ice and warm lamp light.
const HEX = {
  ink0: "#07071a", ink1: "#0e1030", ink2: "#161a44", ink3: "#1f2656", ink4: "#2b3168", ink5: "#3c3a78",
  dusk0: "#564484", dusk1: "#7a4f8a", dusk2: "#a35e8c", dusk3: "#cf7f8f",
  haze1: "#5a5f96", haze2: "#8088bc",
  ice0: "#1c2f5a", ice1: "#2b4a7c", ice2: "#3f6c9e", ice3: "#6097c4", ice4: "#93c2e2", ice5: "#cfeaf6", snow: "#f4fbff",
  aur0: "#134a55", aur1: "#18756a", aur2: "#25a37a", aur3: "#55d68e", aur4: "#a6f5b0", aur5: "#e6ffe0",
  warm0: "#6a2c3a", warm1: "#a83c48", warm2: "#e0803c", warm3: "#f6c45a", warm4: "#fff1b8",
  moon0: "#d9d0c4", moon1: "#fbf6e6",
};
const C = Object.fromEntries(Object.entries(HEX).map(([k, v]) => [k, toPixel(v)]));
const PALETTE = Object.values(HEX);
/**
 * Pure function. Palette names -> pixels, for a ramp.
 *
 * @example ramp(["ink0"])[0] === C.ink0 // true
 */
const ramp = keys => keys.map(k => C[k]);

const SKY_RAMP = ramp(["ink0", "ink1", "ink2", "ink3", "ink4", "ink5", "dusk0", "dusk1", "dusk2", "dusk3"]);
const AURORA_RAMP = ramp(["aur0", "aur1", "aur2", "aur3", "aur4", "aur5"]);
const SEA_RAMP = ramp(["ink0", "ink1", "ink2", "ink3", "ink4", "ink5"]);

// Scene geometry.
const HORIZON = 66;                          // first sea row
const MOON = {x: 132, y: 15, r: 6};
const MOON_GLOW = {amount: 1.6, sigma: 15};  // sky ramp steps added at the moon, and the glow's falloff in px
const SKY_GAMMA = 1.5;                       // >1 keeps most of the sky dark and the rose glow near the horizon
const DITHER_SPREAD = 0.45;                  // fraction of each ramp step that is dithered (the rest is solid band)
const LAMP = {x: 174, y: 26};                // lighthouse lantern centre

// 4x4 Bayer matrix: ordered dither thresholds.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/**
 * Pure function. Ordered-dither threshold in (0, 1) for a pixel.
 *
 * @example bayer(0, 0) // 0.03125
 * @example bayer(1, 0) // 0.53125
 */
function bayer(x, y) {
  return (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
}

/**
 * Pure function. Bayer threshold stretched 3x horizontally, so dithered water reads as horizontal dashes.
 *
 * @example waterDither(0, 0) === waterDither(2, 0) // true
 */
function waterDither(x, y) {
  return bayer(Math.floor((x + 7 * (y >> 2)) / 3), y);
}

/**
 * Pure function. Clamp v into [lo, hi].
 *
 * @example clamp(5, 0, 3) // 3
 */
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Pure function. Pick a colour from a ramp at fractional position v with ordered dithering between neighbouring steps;
 * only the middle `spread` of each step is dithered, so bands stay clean. `threshold` is the dither value for the pixel.
 *
 * @param {number[]} ramp - pixels, dark -> light @param {number} v - position, 0..ramp.length-1
 * @example rampAt([1, 2], 0.0, 0.5) // 1
 * @example rampAt([1, 2], 0.9, 0.5) // 2
 */
function rampAt(ramp, v, threshold, spread = DITHER_SPREAD) {
  const vc = clamp(v, 0, ramp.length - 1);
  const i = Math.floor(vc), t = clamp((vc - i - 0.5) / spread + 0.5, 0, 1);
  return ramp[Math.min(ramp.length - 1, i + (t > threshold ? 1 : 0))];
}

/**
 * Pure function. Integer hash of two ints into [0, 1).
 *
 * @example hash2(3, 4) === hash2(3, 4) // true
 */
function hash2(a, b) {
  return rng(Math.imul(a, 73856093) ^ Math.imul(b, 19349663))();
}

/**
 * Pure function. Smooth 1D value noise in [0, 1): random values at every `cell` px, cosine-interpolated.
 *
 * @example noise1(0, 7, 4) === hash2(0, 7) // true (exact at cell corners)
 */
function noise1(x, seed, cell) {
  const i = Math.floor(x / cell), t = x / cell - i, s = (1 - Math.cos(t * Math.PI)) / 2;
  return hash2(i, seed) * (1 - s) + hash2(i + 1, seed) * s;
}

// ---------------------------------------------------------------- Sky

/** Pure function. The static sky: dithered indigo -> rose gradient, moon glow and the moon disc. Returns a full Raster. */
function drawSky() {
  const r = new Raster(W, H);
  for (let y = 0; y < HORIZON; y++) for (let x = 0; x < W; x++) {
    const d2 = (x - MOON.x) ** 2 + (y - MOON.y) ** 2;
    const glow = MOON_GLOW.amount * Math.exp(-d2 / (2 * MOON_GLOW.sigma ** 2));
    const v = (SKY_RAMP.length - 1) * (y / HORIZON) ** SKY_GAMMA + glow;
    r.data[y * W + x] = rampAt(SKY_RAMP, v, bayer(x, y));
  }
  r.circle(MOON.x, MOON.y, MOON.r, C.moon1);
  r.art(MOON.x - 5, MOON.y - 5, [
    "...........",
    "....mm.....",
    "...mmmm....",
    "....mmm.mm.",
    "......mmm..",
    "........m..",
    "...........",
    "m.....m....",
    "m....mm....",
    ".m.........",
    "..mm.......",
  ], {m: C.moon0});
  return r;
}

/** Pure function. Star list: position, size class and twinkle phase, avoiding the moon. */
function makeStars() {
  const r = rng(11), stars = [];
  const STAR_COUNT = 90, MOON_CLEAR = 11, LOWEST = 50;
  while (stars.length < STAR_COUNT) {
    const x = Math.floor(r() * W), y = Math.floor(r() ** 1.4 * LOWEST);
    if (Math.hypot(x - MOON.x, y - MOON.y) < MOON_CLEAR) continue;
    const roll = r();
    stars.push({x, y, kind: roll < 0.07 ? "big" : roll < 0.45 ? "twinkle" : "dim", phase: r(), speed: r() < 0.5 ? 1 : 2});
  }
  return stars;
}

/** Command. Draw the stars for frame f onto a sky raster (mutates r). */
function drawStars(r, stars, f) {
  const TWINKLE = ramp(["ink5", "haze1", "haze2", "ice4", "ice5"]);
  for (const s of stars) {
    const b = 0.5 + 0.5 * Math.cos(TAU * (f * s.speed / FRAMES + s.phase));
    if (s.kind === "dim") r.set(s.x, s.y, s.y < 30 ? C.ink5 : C.haze1);
    else if (s.kind === "twinkle") r.set(s.x, s.y, TWINKLE[Math.round(b * (TWINKLE.length - 1))]);
    else {
      r.set(s.x, s.y, b > 0.4 ? C.snow : C.ice4);
      if (b > 0.55) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) r.set(s.x + dx, s.y + dy, b > 0.85 ? C.haze2 : C.ink5);
    }
  }
}

// ---------------------------------------------------------------- Aurora

const RIBBONS = [  // two curtains: a faint high fold behind, and the main ribbon
  {x0: 30, x1: 118, base: 19, rise: 8, wave: 2.5, height: 9, gain: 0.55, k: 0.07, seed: 1.7},
  {x0: -6, x1: 128, base: 36, rise: 18, wave: 4, height: 16, gain: 1, k: 0.05, seed: 0.6},
];

/**
 * Pure function. Aurora curtain shape at column x and loop phase p: its bright lower edge y, its height and brightness.
 *
 * @example auroraColumn(RIBBONS[1], 60, 0).height > 0 // true
 */
function auroraColumn(rb, x, p) {
  const u = (x - rb.x0) / (rb.x1 - rb.x0);
  const envelope = Math.sin(Math.PI * clamp(u, 0, 1)) ** 0.8;
  const base = rb.base - rb.rise * u + rb.wave * Math.sin(x * rb.k + rb.seed) + 2 * Math.sin(x * 0.11 - p) + Math.sin(x * 0.23 + 2 * p);
  const height = rb.height * (0.5 + 0.5 * envelope) + 3 * Math.sin(x * 0.07 + p);
  const ray = 0.5 + 0.3 * Math.sin(x * 0.42 - 2 * p + 1.3 * Math.sin(x * 0.05)) + 0.2 * Math.sin(x * 1.3 + p + rb.seed);
  return {base, height, bright: rb.gain * envelope * (0.45 + 0.55 * ray)};
}

/** Pure function. The aurora for frame f: vertical curtains, bright green at the lower edge, dissolving to violet on top. */
function drawAurora(f) {
  const r = new Raster(W, H), p = TAU * f / FRAMES;
  for (const rb of RIBBONS) for (let x = Math.max(0, rb.x0); x <= Math.min(W - 1, rb.x1); x++) {
    const {base, height, bright} = auroraColumn(rb, x, p);
    const bottom = Math.round(base);
    for (let y = Math.floor(base - height); y < bottom; y++) {
      const t = (base - y) / height;  // 0 at the lower edge, 1 at the top
      const v = bright * (1 - t) ** 1.2 * AURORA_RAMP.length;
      if (bayer(x, y) > v * 1.4 || Math.hypot(x - MOON.x, y - MOON.y) < MOON.r + 3) continue;  // dissolve upward; spare the moon
      r.set(x, y, t > 0.6 ? (t > 0.8 ? C.dusk0 : C.dusk1) : rampAt(AURORA_RAMP, v - 0.6, bayer(x, y)));
    }
    if (bright > 0.3) r.set(x, bottom, bright > 0.65 ? C.aur5 : C.aur4);
  }
  return r;
}

// ---------------------------------------------------------------- Mountains

const FAR_PEAKS = [
  {x: 8, y: 44, sl: 0.9, sr: 0.8}, {x: 44, y: 35, sl: 0.8, sr: 0.9}, {x: 74, y: 41, sl: 0.9, sr: 0.7},
  {x: 114, y: 38, sl: 0.8, sr: 0.9}, {x: 140, y: 44, sl: 0.7, sr: 0.8}, {x: 168, y: 40, sl: 0.9, sr: 0.8},
  {x: 194, y: 45, sl: 0.8, sr: 0.8},
];
const NEAR_PEAKS = [  // shoulders first, so the main peaks overlap them
  {x: 38, y: 50, sl: 0.8, sr: 0.9}, {x: 106, y: 45, sl: 0.9, sr: 0.8}, {x: 72, y: 52, sl: 0.9, sr: 0.9},
  {x: 18, y: 41, sl: 1.0, sr: 0.9}, {x: 58, y: 47, sl: 0.9, sr: 1.0}, {x: 90, y: 34, sl: 1.1, sr: 0.95},
  {x: 128, y: 51, sl: 0.9, sr: 0.8},
];
const FAR_LOOK = {snowLit: C.haze2, rim: C.ice4, snowShade: C.haze1, rockLit: C.dusk0, rockShade: C.ink5, mist: C.dusk1, snowDepth: 5};
const NEAR_LOOK = {snowLit: C.ice4, rim: C.ice5, snowShade: C.haze1, rockLit: C.ice1, rockShade: C.ink2, mist: C.ink5, snowDepth: 6};
const MIST_ROWS = 6;

/**
 * Pure function. A mean-reverting random-walk profile of length n, so edges stay crisp but irregular.
 *
 * @example jagWalk(3, 4).length // 4
 */
function jagWalk(seed, n, step = 1.6, revert = 0.8) {
  const r = rng(seed), out = [];
  let v = 0;
  for (let i = 0; i < n; i++) { v = v * revert + (r() - 0.5) * step; out.push(v); }
  return out;
}

/** Command. Draw one peak onto r: lit and shaded faces split by a jagged ridge, snow fingers, rim light and base mist. */
function drawPeak(r, peak, look, base, seed) {
  const left = jagWalk(seed, W), right = jagWalk(seed + 1, W), ridge = jagWalk(seed + 2, H, 1.2, 0.9);
  const litRight = peak.x < MOON.x;
  const top = x => {
    const d = Math.abs(x - peak.x);
    const jag = (x < peak.x ? left : right)[Math.min(d, W - 1)];
    return Math.round(peak.y + d * (x < peak.x ? peak.sl : peak.sr) + jag * Math.min(1, d / 3));
  };
  for (let x = 0; x < W; x++) {
    const t = top(x);
    if (t >= base) continue;
    const fingers = Math.floor(noise1(x, seed + 3, 3) ** 1.5 * 10);
    for (let y = Math.max(t, 0); y < base; y++) {
      const ridgeX = peak.x + (y - peak.y) * (litRight ? -0.25 : 0.25) + ridge[clamp(y - peak.y, 0, H - 1)];
      const lit = litRight ? x > ridgeX : x < ridgeX;
      const snow = y - t < 2 || y < peak.y + look.snowDepth + fingers + (lit ? 2 : 0);
      let c = snow ? (lit ? look.snowLit : look.snowShade) : (lit ? look.rockLit : look.rockShade);
      if (y === t && lit) c = look.rim;
      if (y >= base - MIST_ROWS && bayer(x, y) < (y - (base - MIST_ROWS) + 1) / MIST_ROWS) c = look.mist;
      r.set(x, y, c);
    }
  }
}

/** Pure function. The static mountain layer: a hazy far range, a crisp moonlit near range and a dark far shore. */
function drawMountains() {
  const r = new Raster(W, H);
  FAR_PEAKS.forEach((p, i) => drawPeak(r, p, FAR_LOOK, HORIZON - 2, 100 + i * 10));
  NEAR_PEAKS.forEach((p, i) => drawPeak(r, p, NEAR_LOOK, HORIZON, 300 + i * 10));
  for (let x = 0; x < W; x++) {
    const shore = HORIZON - 1 - Math.floor(noise1(x, 9, 4) ** 2 * 3);
    for (let y = shore; y < HORIZON; y++) r.set(x, y, y === shore && y < HORIZON - 1 ? C.ice2 : C.ink2);
  }
  return r;
}

// ---------------------------------------------------------------- Lighthouse

const HEADLAND = {x: 150, plateau: 52};
const TOWER = {top: 31, stripe: 4};

/** Pure function. The headland (rocky point with a snow cap), keeper's hut and the striped lighthouse, lamp at `lampLevel` 0..1. */
function drawLighthouse(lampLevel) {
  const r = new Raster(W, H);
  for (let x = HEADLAND.x; x < W; x++) {
    const rise = clamp((x - HEADLAND.x) / 14, 0, 1);
    const t = Math.round(HORIZON - (HORIZON - HEADLAND.plateau) * Math.sin(rise * Math.PI / 2) + noise1(x, 21, 3) * 2 - 1);
    for (let y = t; y < HORIZON; y++) {
      const depth = y - t;
      const strata = noise1(x * 0.4 + y * 1.7, 22, 2) > 0.62;
      let c = depth < 2 ? (depth === 0 ? C.ice5 : C.ice4) : depth < 3 ? C.ice2 : strata ? C.ice0 : C.ink2;
      if (depth >= 3 && x < HEADLAND.x + 16 && bayer(x, y) < 0.5 - (x - HEADLAND.x) / 32) c = C.ice1;  // moonlit west face
      r.set(x, y, c);
    }
  }
  r.art(181, 44, [
    "....ss.....",
    "..ssssss...",
    "sssssssssss",
    ".WWWWWWWWW.",
    ".WwwWyWwwW.",
    ".WwwWyWwwW.",
    ".WwwwwwwwW.",
    ".WwwwwwwwW.",
  ], {s: C.ice5, W: C.ink3, w: C.ink4, y: C.warm3});
  // Tower: tapered, striped, lit from the moon on the left.
  for (let y = TOWER.top; y <= HEADLAND.plateau; y++) {
    const half = 2 + Math.round((y - TOWER.top) / (HEADLAND.plateau - TOWER.top) * 1.5);
    const red = Math.floor((y - TOWER.top) / TOWER.stripe) % 2 === 1;
    for (let x = LAMP.x - half; x <= LAMP.x + half; x++) {
      const lit = x < LAMP.x, edge = x === LAMP.x + half;
      r.set(x, y, edge ? C.ink1 : red ? (lit ? C.warm1 : C.warm0) : (lit ? C.ice5 : C.ice3));
    }
  }
  const glass = lampLevel > 0.6 ? C.warm4 : C.warm3;
  r.art(LAMP.x - 4, LAMP.y - 5, [
    "....k....",
    "...LRk...",
    "..LLRRk..",
    ".kkkkkkk.",
    "..kgggk..",
    "..kgGgk..",
    "..kgggk..",
    ".k.k.k.k.",
    "kkkkkkkkk",
  ], {k: C.ink0, L: C.warm1, R: C.warm0, g: glass, G: lampLevel > 0.3 ? C.snow : C.warm4});
  return r;
}

// ---------------------------------------------------------------- Beam

const BEAM = {length: 84, spread: 0.1, droop: 0.04};
const BEAM_RAMP = ramp(["haze1", "haze2", "moon0", "moon1", "warm4"]);  // dim tail -> bright core

/**
 * Pure function. Lighthouse beam state at loop phase p: horizontal direction (-1 left, 1 right), visible length, and
 * how much it faces the viewer (flare, 0..1).
 *
 * @example beamState(0).dir // -1
 */
function beamState(p) {
  const c = Math.cos(p), s = Math.sin(p);
  return {dir: c >= 0 ? -1 : 1, length: BEAM.length * Math.abs(c), flare: Math.max(0, s) * (1 - Math.abs(c))};
}

/** Pure function. The beam layer for frame f: a widening wedge from the lamp that dissolves at its far end, plus a flare. */
function drawBeam(f) {
  const r = new Raster(W, H), {dir, length, flare} = beamState(TAU * f / FRAMES);
  for (let d = 3; d < length; d++) {
    const x = LAMP.x + dir * d, cy = LAMP.y + d * BEAM.droop, half = 1 + d * BEAM.spread;
    for (let y = Math.floor(cy - half); y <= Math.ceil(cy + half); y++) {
      const edge = Math.abs(y - cy) / half;
      if (edge > 1) continue;
      // Brightness falls off along and across the beam; banded through the ramp with ordered dither between bands.
      const v = (BEAM_RAMP.length - 0.01) * (1 - d / length) * (1 - 0.5 * edge ** 2) + 0.5;
      const c = rampAt(BEAM_RAMP, v - 1, bayer(x, y), 0.6);
      if (v >= 1) r.set(x, y, c);
    }
  }
  // Flare when the beam faces us: a soft disc and a four-point star whose rays grow with the flare.
  const FLARE = {rays: 11, disc: 3};
  if (flare > 0.15) {
    r.circle(LAMP.x, LAMP.y, Math.round(FLARE.disc * flare), C.moon1).set(LAMP.x, LAMP.y, C.warm4);
    const reach = Math.round(FLARE.rays * flare);
    for (let i = 1; i <= reach; i++) {
      const c = i < reach / 2 ? C.warm4 : C.moon0;
      r.set(LAMP.x + i, LAMP.y, c).set(LAMP.x - i, LAMP.y, c);
      if (i <= reach / 2) r.set(LAMP.x, LAMP.y + i, c).set(LAMP.x, LAMP.y - i, c);
    }
  }
  return r;
}

// ---------------------------------------------------------------- Sea

/** Pure function. Map from an above-water colour to its darker reflection on the sea. */
function reflectionMap() {
  const m = new Map();
  const shift = (keys, by) => keys.forEach((k, i) => m.set(C[k], C[keys[Math.max(i - by, 0)]]));
  shift(["ink0", "ink1", "ink2", "ink3", "ink4", "ink5", "dusk0", "dusk1", "dusk2", "dusk3"], 2);
  shift(["ice0", "ice1", "ice2", "ice3", "ice4", "ice5", "snow"], 2);
  shift(["warm1", "warm2", "warm3", "warm4"], 1);
  m.set(C.aur0, C.ink2); m.set(C.aur1, C.ink3); m.set(C.aur2, C.aur0); m.set(C.aur3, C.aur1); m.set(C.aur4, C.aur2); m.set(C.aur5, C.aur3);
  m.set(C.ice0, C.ink1); m.set(C.ice1, C.ink2);
  m.set(C.haze1, C.ink4); m.set(C.haze2, C.haze1);
  m.set(C.warm0, C.ink2);
  m.set(C.moon0, C.haze2); m.set(C.moon1, C.moon0);
  return m;
}
const REFLECT = reflectionMap();

/** Pure function. Horizontal ripple offset of the mirrored image at sea row depth d (rows below the horizon), phase p. */
function rippleAt(x, d, p) {
  const amp = 0.3 + d * 0.05;
  return Math.round(amp * Math.sin(d * 0.9 - 2 * p + Math.sin(x * 0.06 + d * 0.5) * 1.2));
}

/** Pure function. Base sea colour level at depth d: lighter near the horizon (it mirrors the glow), dark close by. */
function seaLevel(d) {
  return 4.2 - Math.sqrt(d) * 0.62;
}

/** Pure function. The sea for frame f: rippled reflections of everything above water, a moon path and drifting glints. */
function drawSea(f, above) {
  const r = new Raster(W, H), p = TAU * f / FRAMES;
  for (let y = HORIZON; y < H; y++) {
    const d = y - HORIZON, mirror = HORIZON - 1 - d, strength = 1.05 - d * 0.014;
    for (let x = 0; x < W; x++) {
      const sx = clamp(x + rippleAt(x, d, p), 0, W - 1);
      let src = 0;
      if (mirror >= 0) for (const layer of above) { const s = layer.get(sx, mirror); if (s) { src = s; break; } }
      const keep = src && waterDither(x + rippleAt(x, d + 3, p), y) < strength;
      r.data[y * W + x] = keep ? REFLECT.get(src) ?? C.ink1 : rampAt(SEA_RAMP, seaLevel(d), waterDither(x, y));
    }
  }
  drawGlints(r, p);
  drawMoonPath(r, p);
  return r;
}

/** Command. Short horizontal glints drifting back and forth on open water (mutates r). */
function drawGlints(r, p) {
  const g = rng(55), GLINT_COUNT = 40;
  for (let i = 0; i < GLINT_COUNT; i++) {
    const y = HORIZON + 4 + Math.floor(g() ** 0.8 * (H - HORIZON - 4)), len = 2 + Math.floor(g() * 4);
    const x = Math.round(g() * W + 3 * Math.sin(p + g() * TAU));
    const lit = Math.sin(p * 2 + g() * TAU) > -0.3;
    if (lit) r.rect(x, y, len, 1, y - HORIZON < 18 ? C.ink5 : C.ink4);
  }
}

/** Command. Draw the shimmering moon path straight below the moon onto the sea raster r (mutates r). */
function drawMoonPath(r, p) {
  for (let y = HORIZON; y < H; y++) {
    const d = y - HORIZON, half = 1 + d * 0.15, seed = hash2(y, 31) * TAU;
    if (d > 2 && Math.sin(d * 1.7 + seed - 2 * p) < -0.35) continue;  // dark gap rows between wavelets
    const shift = Math.round(Math.sin(2 * p + seed) * half * 0.35);
    const len = half * (0.65 + 0.35 * Math.sin(p + seed * 2));
    const cx = MOON.x + shift;
    for (let x = Math.floor(cx - len); x <= Math.ceil(cx + len); x++) {
      const e = Math.abs(x - cx) / len;
      if (e > 1) continue;
      r.set(x, y, e < 0.35 ? C.moon1 : e < 0.75 ? C.moon0 : C.haze2);
    }
  }
}

const LAMP_PATH_TOP = HORIZON + HORIZON - HEADLAND.plateau;  // below the headland's own reflection

/** Command. A narrow warm column of glints under the lighthouse, brighter while the lamp faces us (mutates r). */
function drawLampPath(r, p, level) {
  for (let y = LAMP_PATH_TOP; y < H; y++) {
    const d = y - LAMP_PATH_TOP, seed = hash2(y, 37) * TAU;
    if (Math.sin(d * 2.1 + seed + 2 * p) < 0.1 - level * 0.4) continue;
    const len = Math.round((0.5 + d * 0.08) * (0.6 + 0.4 * Math.sin(p + seed)));
    const cx = LAMP.x + Math.round(Math.sin(2 * p + seed) * 1.5);
    r.rect(cx - len, y, 2 * len + 1, 1, level > 0.6 ? C.warm2 : C.warm1);
    r.set(cx, y, level > 0.6 ? C.warm4 : C.warm3);
  }
}

// ---------------------------------------------------------------- Boat, floes, ripples (sea furniture)

const BOAT = {x: 98, y: 72};

/** Command. Draw the small moored boat (bobbing with phase p) and its lantern reflection onto r (mutates r). */
function drawBoat(r, p) {
  const bob = Math.round(Math.sin(p) * 0.9);
  const sprite = [
    ".......k........",
    ".......k........",
    ".....l.k........",
    ".....k.kk.......",
    ".......k.k......",
    "....kkkkkkk.....",
    "....kwwkwwk...r.",
    "r...kwwkwwk..rk.",
    "krrrrrrrrrrrrhk.",
    ".khhhhhhhhhhhk..",
    "..kkkkkkkkkkk...",
  ];
  r.art(BOAT.x, BOAT.y + bob, sprite, {k: C.ink0, w: C.warm3, l: C.warm4, r: C.ice2, h: C.ink2});
  const waterline = BOAT.y + bob + sprite.length;
  r.rect(BOAT.x + 1, waterline, 13, 1, C.ink1);
  for (let k = 0; k < 5; k++) {
    const len = 1 + ((k * 2 + Math.round(p * 2 / Math.PI)) % 3);
    r.rect(BOAT.x + 5 - (len >> 1), waterline + 1 + k * 2, len, 1, k < 2 ? C.warm3 : k < 4 ? C.warm2 : C.warm1);
  }
}

const FLOES = [{x: 82, y: 72, w: 9}, {x: 120, y: 70, w: 5}, {x: 140, y: 76, w: 7}];

/** Command. Draw small ice floes (static) onto r (mutates r). */
function drawFloes(r) {
  for (const {x, y, w} of FLOES) {
    r.rect(x + 1, y, w - 2, 1, C.ice4);
    r.set(x + w - 2, y, C.ice5);
    r.rect(x, y + 1, w, 1, C.ice2);
    r.rect(x + 1, y + 2, w - 2, 1, C.ink3);
  }
}

const RINGS = {x: 96, y: 103, maxR: 10};

/** Command. Expanding ripple rings where a penguin just dove, looping (mutates r). */
function drawRings(r, f) {
  for (const offset of [0, FRAMES / 2]) {
    const age = ((f + offset) % FRAMES) / FRAMES, rad = 1.5 + age * RINGS.maxR;
    const c = age < 0.35 ? C.ice2 : age < 0.7 ? C.ice1 : C.ink4;
    r.ellipse(RINGS.x, RINGS.y, rad, rad * 0.28, c, false);
  }
}

// ---------------------------------------------------------------- Foreground: ice shelf and penguins

const SHELF = {front: 78, back: 77, lip: 90, water: 102, depth: 6};

/** Pure function. The static ice shelf: snowy top, striated front wall, moonlit side face and its reflection. */
function drawShelf() {
  const r = new Raster(W, H);
  const rise = (SHELF.lip - SHELF.back) / SHELF.depth / 2;
  // Front wall: vertical striations, darker toward the water.
  for (let y = SHELF.lip; y < SHELF.water; y++) for (let x = 0; x <= SHELF.front; x++) {
    const v = 2.4 - (y - SHELF.lip) * 0.17 + (noise1(x, 41, 3) - 0.5) * 1.4 + (hash2(x, 46) < 0.1 ? -1 : 0);
    r.set(x, y, rampAt(ramp(["ice0", "ice1", "ice2", "ice3"]), v, bayer(x, y >> 1), 0.3));
    const stratum = [4, 8].some(row => y === SHELF.lip + row + Math.round(Math.sin(x * 0.13 + row) * 0.8));  // old snow layers
    if (stratum && hash2(x, y) < 0.8) r.set(x, y, C.ice1);
    if (y === SHELF.water - 1) r.set(x, y, C.ice0);  // wave-cut notch
  }
  // Side face, facing the moon.
  for (let i = 1; i <= SHELF.depth; i++) {
    const x = SHELF.front + i, lift = Math.round(i * rise);
    for (let y = SHELF.lip - lift; y < SHELF.water - lift; y++) {
      r.set(x, y, i === SHELF.depth ? C.ice5 : rampAt(ramp(["ice2", "ice3", "ice4"]), 2.2 - (y - SHELF.lip + lift) * 0.15, bayer(x, y)));
    }
  }
  // Snowy top surface with drifts; brighter toward the moon (right).
  for (let x = 0; x <= SHELF.front + SHELF.depth; x++) {
    const backY = SHELF.back + Math.round(noise1(x, 42, 7) * 3);
    const lipY = x > SHELF.front ? SHELF.lip - Math.round((x - SHELF.front) * rise) : SHELF.lip;
    for (let y = backY; y < lipY; y++) {
      const drift = noise1(x * 0.7 + (y - backY) * 4, 43, 6) + x / 300;
      const c = y === backY ? C.ice5 : drift > 0.66 ? C.ice4 : drift < 0.16 ? C.ice2 : C.ice3;
      r.set(x, y, c);
    }
  }
  // Lip overhang and icicles.
  for (let x = 0; x <= SHELF.front; x++) {
    r.set(x, SHELF.lip, C.ice4);
    if (hash2(x, 44) < 0.35) r.set(x, SHELF.lip + 1, C.ice3);
    if (hash2(x, 45) < 0.12) r.set(x, SHELF.lip + 2, C.ice3);
  }
  // Reflection of the front wall below the waterline (mirrored, darkened, in dashes).
  for (let y = SHELF.water; y < H; y++) {
    const mirror = 2 * SHELF.water - 1 - y;
    for (let x = 0; x <= SHELF.front + SHELF.depth; x++) {
      const s = r.get(x, mirror);
      if (s && waterDither(x, y) < 0.9 - (y - SHELF.water) * 0.1) r.set(x, y, REFLECT.get(s) ?? C.ink2);
      else if (x <= SHELF.front) r.set(x, y, C.ink1);
    }
  }
  return r;
}

// k outline/back, b back sheen, r rim light, w/W belly, s belly shade, y ear patch, o beak and feet, g/G/f chick down.
const PENGUIN_LEGEND = {k: C.ink0, b: C.ink3, r: C.ice2, w: C.ice5, W: C.snow, s: C.ice3, y: C.warm3, o: C.warm2, g: C.haze1, G: C.haze2, f: C.ice5};
const PENGUIN = {
  stand: [
    "...kr...",
    "..kkkr..",
    "..kkkyoo",
    "..kkyw..",
    ".bkkwWW.",
    ".bkkwWW.",
    "kbkkwWW.",
    "kbkkwww.",
    ".kkkwws.",
    ".kkkwss.",
    "..kkss..",
    "..o.oo..",
  ],
  call: [
    "......o.",
    ".....oo.",
    "....kr..",
    "...kky..",
    "..kkyw..",
    ".bkkwWW.",
    "kbkkwWW.",
    "kbkkwww.",
    ".kkkwws.",
    ".kkkwss.",
    "..kkss..",
    "..o.oo..",
  ],
  flap: [
    "...kr...",
    "..kkkr..",
    "..kkkyoo",
    "..kkyw..",
    "..kkwWW.",
    "k.kkwWW.",
    ".kkkwWW.",
    "..kkwww.",
    ".kkkwws.",
    ".kkkwss.",
    "..kkss..",
    "..o.oo..",
  ],
  chick: [
    ".kkr.",
    "kkffk",
    ".kff.",
    "gGGGg",
    "gGGGG",
    "gGGGg",
    ".gGg.",
    "..o.o",
  ],
};

/**
 * Pure function. Which sprite and x nudge each colony member uses at frame f (all periodic in FRAMES).
 *
 * @example colony(0).length // 7
 */
function colony(f) {
  const q = f % FRAMES;
  return [
    {x: 4, y: 71, pose: "stand", flip: false},
    {x: 14, y: 76, pose: "chick", flip: false},
    {x: 22, y: 73, pose: q >= 4 && q < 10 ? "call" : "stand", flip: true},
    {x: 37, y: 70, pose: q % 4 < 2 ? "flap" : "stand", flip: false},
    {x: 48, y: 74, pose: "stand", flip: true, nudge: q % 8 < 4 ? 0 : 1},
    {x: 57, y: 79, pose: "chick", flip: true, nudge: q < 8 ? 0 : -1},
    {x: 66, y: 72, pose: q >= 12 ? "call" : "stand", flip: false},
  ];
}

/** Pure function. The foreground for frame f: the shelf with the penguin colony and their cast shadows. */
function drawForeground(shelf, f) {
  const r = shelf.clone();
  for (const m of colony(f)) {
    const sprite = PENGUIN[m.pose], x = m.x + (m.nudge ?? 0), feet = m.y + sprite.length;
    r.rect(x - 1, feet - 1, 4, 1, C.ice2);  // shadow cast away from the moon
    r.art(x, m.y, sprite, PENGUIN_LEGEND, {flipX: m.flip});
  }
  return r;
}

// ---------------------------------------------------------------- Snow

/** Pure function. Snowflakes: start position, fall speed, sway and phase. */
function makeFlakes() {
  const r = rng(77), FLAKE_COUNT = 34;
  return Array.from({length: FLAKE_COUNT}, () => ({x: r() * W, y: r() * (H - 20), fall: 0.4 + r() * 0.5, sway: 0.5 + r(), phase: Math.floor(r() * FRAMES)}));
}

/** Pure function. The snow layer for frame f: each flake drifts down over one loop, fading in and out at its ends. */
function drawSnow(flakes, f) {
  const r = new Raster(W, H);
  for (const s of flakes) {
    const age = (f + s.phase) % FRAMES, life = age / (FRAMES - 1);
    const x = s.x + s.sway * Math.sin(TAU * life), y = s.y + s.fall * age;
    const edge = Math.min(life, 1 - life);
    r.set(x, y, edge < 0.12 ? C.haze1 : edge < 0.25 ? C.ice3 : C.ice5);
  }
  return r;
}

// ---------------------------------------------------------------- Build

const LAYERS = [
  {name: "Sky", opacity: 1}, {name: "Aurora", opacity: 0.8}, {name: "Mountains", opacity: 1}, {name: "Sea", opacity: 1},
  {name: "Lighthouse", opacity: 1}, {name: "Beam", opacity: 0.6}, {name: "Foreground", opacity: 1}, {name: "Snow", opacity: 1},
];

/** Pure function. Build the demo project. Returns ProjectData. */
export default function build() {
  const skyBase = drawSky(), mountains = drawMountains(), shelf = drawShelf();
  const stars = makeStars(), flakes = makeFlakes();
  const cels = {};
  for (let f = 0; f < FRAMES; f++) {
    const p = TAU * f / FRAMES;
    const sky = skyBase.clone();
    drawStars(sky, stars, f);
    const aurora = drawAurora(f);
    const level = beamState(p).flare + (1 - Math.abs(Math.cos(p))) * 0.3;  // lamp brightness: peaks facing us
    const lighthouse = drawLighthouse(level);
    const sea = drawSea(f, [lighthouse, mountains, aurora]);
    drawLampPath(sea, p, level);
    drawFloes(sea);
    drawBoat(sea, p);
    drawRings(sea, f);
    [sky, aurora, mountains, sea, lighthouse, drawBeam(f), drawForeground(shelf, f), drawSnow(flakes, f)]
      .forEach((layer, i) => { cels[`${i}:${f}`] = layer.data; });
  }
  return {
    name: "Aurora Harbor", width: W, height: H, palette: PALETTE,
    layers: LAYERS.map(l => ({name: l.name, kind: "pixels", visible: true, opacity: l.opacity})),
    frames: Array.from({length: FRAMES}, () => ({duration: FRAME_MS})),
    tags: [{name: "Loop", from: 0, to: FRAMES - 1, color: "#7bd389", direction: "forward"}],
    cels, tileset: null,
  };
}

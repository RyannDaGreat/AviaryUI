/**
 * From ray results to a description of the space around the listener, and from that description to reverb settings.
 * Everything here is a pure function of numbers, so it runs in node tests without a browser.
 *
 * The room model: from the mean ray length l we take V/S = l / 3, and from the mean absorption a (rays that
 * escape count as absorption 1: an open window swallows everything) the Eyring reverberation time
 *     RT60 = 0.161 * (V/S) / -ln(1 - a).
 */

/** Rays that leave through the upper hemisphere count for sky exposure; this is the smallest upward component of such a ray. */
export const UP_MIN = 0.35;
/** "Flat" rays point from the horizon up to this component (they show whether walls stand around the listener; rays pointing down would only find the ground). */
export const FLAT_MAX = 0.3;
/** Rays pointing down further than this component are "down" rays: they find the ground, which says nothing about whether the place is rock or built. */
export const DOWN_MIN = -0.35;
/** A flat ray counts as hitting a wall only when it hits within this many blocks (a courtyard, a canyon, a street; not a far hill). */
export const WALL_NEAR = 16;
/** V/S of a convex room from the mean length of rays cast from an interior point: V/S = mean ray length / 3 (exact for a sphere centre: R/3). */
const VOLUME_PER_SURFACE = 1 / 3;
/** Share of the sky a ray that hits leaves counts as seeing: a leaf roof lets sound (and the open-air ambience) through. */
const LEAF_SKY_PASS = 0.6;
/** Sabine constant: seconds per (metre of V/S) per unit absorption; blocks are taken as metres. */
const SABINE = 0.161;
/** The absorption an Eyring estimate is capped at (1 would give zero reverberation time and a log of zero). */
const ALPHA_CAP = 0.97;
/** Reverberation time limits in seconds (a few ticks of echo at least; no tail longer than the longest impulse response). */
export const RT_MIN = 0.1, RT_MAX = 9;

/** Share of the preset blend by outdoor exposure: below SKY_LOW the place counts as indoors, above SKY_HIGH as outdoors. */
const SKY_LOW = 0.25, SKY_HIGH = 0.7;
/** Leaf share of all rays (hits on leaves) where a place starts and stops counting as forest. */
const LEAF_LOW = 0.1, LEAF_HIGH = 0.4;
/** Reverberation times (s) that separate the indoor presets: small room up to SMALL, then mid (hall or cave), then cavern from LARGE. */
const RT_SMALL = [0.7, 1.4], RT_LARGE = [3.5, 5.5];
/** Share of horizontal rays that hit something above which an open-sky place is a courtyard or canyon, and where that is full. */
const WALLED_LOW = 0.5, WALLED_HIGH = 0.9;

/** Pure function. Limits x to [lo, hi]. @example clamp(5, 0, 1) // 1 */
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/**
 * Pure function. Smooth 0..1 ramp: 0 at or below a, 1 at or above b.
 *
 * @example smoothstep(0, 1, 0.5) // 0.5
 * @example smoothstep(0.25, 0.7, 0.1) // 0
 * @example smoothstep(0.25, 0.7, 0.9) // 1
 */
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Pure function. Eyring reverberation time from the mean ray length and the mean absorption.
 *
 * @param {number} meanDist - mean ray length in blocks (escaped rays counted at their cap)
 * @param {number} alpha - mean absorption per bounce, 0..1 (escaped rays count 1)
 * @returns {number} seconds to -60 dB, within [RT_MIN, RT_MAX]
 * @example reverbTime(5.5, 0.1) // about 2.8 (a stone cave)
 * @example reverbTime(2.3, 0.2) // about 0.6 (a small wooden room)
 * @example reverbTime(30, 0.9) // about 0.7 (open ground: little comes back, so the "room" is short)
 */
export function reverbTime(meanDist, alpha) {
  const a = clamp(alpha, 1e-3, ALPHA_CAP);
  return clamp(SABINE * VOLUME_PER_SURFACE * meanDist / (-Math.log(1 - a)), RT_MIN, RT_MAX);
}

/**
 * Pure function. Describes the space from one sweep of rays.
 *
 * @param {{dist: Float32Array, cls: Uint8Array, esc: Uint8Array, up: Uint8Array, flat: Uint8Array, down: Uint8Array}} rays - per ray: length (blocks), class of the block hit,
 *   1 when it escaped (nothing hit within the cap), 1 when it points up (dy > UP_MIN), 1 when it is flat, 1 when it points down (dy < DOWN_MIN)
 * @param {number} count - rays in the sweep
 * @param {{absorbByClass: Float32Array, dampByClass: Float32Array, naturalByClass: Uint8Array}} tables
 * @param {{leaves: number, snow: number, water: number, stone: number}} classIds - class ids the analysis looks for
 * @returns {{sky: number, openness: number, meanDist: number, nearest: number, absorb: number, damp: number, natural: number, leaf: number, snow: number, water: number, walled: number, rt60: number}}
 *   sky: share of upward rays that escaped; openness: share of all rays that escaped; absorb: mean per-bounce absorption with escapes as 1;
 *   damp: mean high-frequency damping of the hits; natural: share of the hits on walls and ceilings (not the ground) that are rock or soil; leaf, snow, water: share of all rays that hit them;
 *   walled: share of flat rays that hit something within WALL_NEAR blocks; nearest: shortest ray
 */
export function summarize(rays, count, tables, classIds) {
  let sumDist = 0, esc = 0, sumAbsorb = 0, sumDamp = 0, hits = 0, natural = 0, leaf = 0, snow = 0, water = 0;
  let up = 0, upEsc = 0, flat = 0, flatHit = 0, nearest = Infinity, wallHits = 0, wallNatural = 0;
  for (let i = 0; i < count; i++) {
    const d = rays.dist[i], c = rays.cls[i], escaped = rays.esc[i] === 1;
    sumDist += d;
    if (d < nearest) nearest = d;
    if (rays.up[i]) { up++; if (escaped) upEsc++; else if (c === classIds.leaves) upEsc += LEAF_SKY_PASS; }
    if (rays.flat[i]) { flat++; if (!escaped && d < WALL_NEAR) flatHit++; }
    if (escaped) { esc++; sumAbsorb += 1; continue; }
    hits++;
    sumAbsorb += tables.absorbByClass[c]; sumDamp += tables.dampByClass[c]; natural += tables.naturalByClass[c];
    if (!rays.down[i]) { wallHits++; wallNatural += tables.naturalByClass[c]; }
    if (c === classIds.leaves) leaf++;
    else if (c === classIds.snow) snow++;
    else if (c === classIds.water) water++;
  }
  const meanDist = sumDist / count, absorb = sumAbsorb / count;
  return {
    sky: up ? upEsc / up : 0, openness: esc / count, meanDist, nearest, absorb, damp: hits ? sumDamp / hits : 0, natural: wallHits ? wallNatural / wallHits : hits ? natural / hits : 0,
    leaf: leaf / count, snow: snow / count, water: water / count, walled: flat ? flatHit / flat : 0, rt60: reverbTime(meanDist, absorb),
  };
}

/** The reverb presets, in the order of reverbs.js. */
export const PRESET_NAMES = ["smallRoom", "hall", "cave", "cavern", "field", "forest", "underwater"];

/**
 * Pure function. How much of each reverb preset the described space gets. The weights sum to 1.
 * Outdoors (sky exposure high) is field or forest (by leaf share), with a courtyard or canyon pulling in hall; indoors the
 * estimated reverberation time picks small room, then hall (built) or cave (natural rock), then cavern; underwater is its own preset.
 *
 * @param {object} m - a summarize() result (or a smoothed copy of one)
 * @param {boolean} underwater - the listener's head is in water
 * @returns {Record<string, number>} weight per name of PRESET_NAMES
 * @example presetWeights({sky: 1, leaf: 0, walled: 0, rt60: 1, natural: 1}, false).field // 1 (open meadow)
 * @example presetWeights({sky: 0, leaf: 0, walled: 1, rt60: 3.2, natural: 1}, false).cave // 1 (rock cave)
 * @example presetWeights({sky: 0, leaf: 0, walled: 1, rt60: 2.2, natural: 0}, false).hall // 1 (castle hall)
 * @example presetWeights({sky: 0, leaf: 0, walled: 1, rt60: 0.4, natural: 0}, false).smallRoom // 1 (a small house)
 */
export function presetWeights(m, underwater) {
  const w = Object.fromEntries(PRESET_NAMES.map(n => [n, 0]));
  if (underwater) { w.underwater = 1; return w; }
  const forest = smoothstep(LEAF_LOW, LEAF_HIGH, m.leaf);
  // a leaf canopy is not a roof: with enough leaves around, the place counts as outdoors
  const out = Math.max(smoothstep(SKY_LOW, SKY_HIGH, m.sky), forest), indoor = 1 - out;
  // outdoors, only built walls make a hall; hillsides and cliffs leave the open-air sound
  const walled = smoothstep(WALLED_LOW, WALLED_HIGH, m.walled) * (1 - m.natural);
  w.forest = out * forest;
  w.hall += out * (1 - forest) * walled;
  w.field = out * (1 - forest) * (1 - walled);
  const small = 1 - smoothstep(RT_SMALL[0], RT_SMALL[1], m.rt60), large = smoothstep(RT_LARGE[0], RT_LARGE[1], m.rt60), mid = 1 - small - large;
  w.smallRoom = indoor * small;
  w.cavern = indoor * large;
  w.cave = indoor * mid * m.natural;
  w.hall += indoor * mid * (1 - m.natural);
  const total = PRESET_NAMES.reduce((s, n) => s + w[n], 0);
  for (const n of PRESET_NAMES) w[n] /= total;
  return w;
}

/** Share of rays on snow at which the snow effect is full, and the share of the reverb it removes then. */
const SNOW_FULL = 0.5, SNOW_REVERB_LOSS = 0.6;

/**
 * Pure function. Factor on the whole reverb return from the ground cover: snow takes reverb away.
 *
 * @param {number} snow - share of rays that hit snow
 * @example wetScale(0) // 1
 * @example wetScale(0.5) // 0.4 (a snow field)
 * @example wetScale(0.25) // 0.7
 */
export const wetScale = snow => 1 - SNOW_REVERB_LOSS * clamp(snow / SNOW_FULL, 0, 1);

/** Octaves the return low-pass drops at full damping (the mean damp of the hits is 0..1; snow is about 0.6). */
const DAMP_OCTAVES = 3;
/** Return low-pass cutoff with nothing damping the highs. */
const RETURN_CUTOFF_OPEN = 16000;

/**
 * Pure function. Low-pass cutoff (Hz) of the reverb return: soft surfaces (snow, leaves, cloth) darken it.
 *
 * @param {number} damp - mean high-frequency damping of the hit surfaces, 0..1
 * @example returnCutoff(0) // 16000
 * @example returnCutoff(0.6) // about 4600
 */
export const returnCutoff = damp => RETURN_CUTOFF_OPEN * 2 ** (-DAMP_OCTAVES * clamp(damp, 0, 1));

/** Ambience (wind, birds, rain heard through a roof) cutoff and gain: indoors it is muffled and quieter. */
const AMBIENCE_INDOOR_CUTOFF = 1100, AMBIENCE_OUTDOOR_CUTOFF = 20000, AMBIENCE_INDOOR_GAIN = 0.55;

/**
 * Pure function. Low-pass cutoff and gain of the ambience bus from sky exposure.
 *
 * @param {number} sky - 0 (roofed) to 1 (open sky)
 * @returns {{cutoff: number, gain: number}}
 * @example ambienceFilter(1) // {cutoff: 20000, gain: 1}
 * @example ambienceFilter(0) // {cutoff: 1100, gain: 0.55}
 */
export function ambienceFilter(sky) {
  const out = smoothstep(SKY_LOW, SKY_HIGH, sky);
  return {cutoff: AMBIENCE_INDOOR_CUTOFF * (AMBIENCE_OUTDOOR_CUTOFF / AMBIENCE_INDOOR_CUTOFF) ** out, gain: AMBIENCE_INDOOR_GAIN + (1 - AMBIENCE_INDOOR_GAIN) * out};
}

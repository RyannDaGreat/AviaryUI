/**
 * The material x action matrix: dig, break, place, step, land and hit for every material family (stone, dirt, grass, sand, gravel, wood,
 * leaves, glass, metal, cloth (wool), snow, ice, water, crystal, mushroom, brick, clay, mud, bone, lava). 20 x 6 = 120 effects named
 * `<action>_<material>` (`step_brick`, `hit_glass`...), built from one table of material recipes and one table of action shapes.
 *
 * Every play differs: a round-robin flavour (crisp, dull, loose, ringy, plain; never the same twice in a row), random pitch, random
 * partial amplitudes and tiny detune of the modal part, random grain times, random filter, heel and toe timing for steps. The model is
 * modal synthesis for hard materials (a struck body rings in a few inharmonic partials that die at material-specific rates), granular noise
 * for loose ones (sand, gravel, snow, leaves), and short noise bursts, low sine drops and glides for the rest. See research.md.
 *
 * Options read from `game.sound(name, x, y, z, opts)`: `size` (1 = a block; 0.3 a pebble, 3 a boulder: lower and longer) and `intensity`
 * (0..1, land: how hard the fall was; others: how hard the hit).
 */
import {pickRound, sizeScale} from "./vary.js";

/**
 * Recipes of the materials. Layers (all optional):
 *   click   {type, f, q, d, g}                  noise tick (the contact)
 *   thump   {f, f1, d, g}                       low sine drop (the body)
 *   modes   {f, ratios, d, g, tilt}             ringing partials: ratios are the mode ratios, d the decay of the first, tilt the factor per partial
 *   grains  {n, span, f, q, type, gd, g}        cloud of noise grains (loose material)
 *   swish   {type, f, f1, a, d, q, g}           slow noise swell (soft material, water)
 *   squelch {f, f1, d, g}                       wet low glide (mud, lava)
 *   blips   {n, f, span, rise, d, g}            rising bubbles (water, lava)
 *   crack   {n, span, f, q, g}                  few narrow, bright grains (ice cracking)
 * Extras: shimmer (cents of a detuned twin on every partial), rumble (low noise under a break), wet (reverb send), cut (low-pass Hz of the
 * whole sound), jit (pitch spread of a play), deb (debris of a break, as `grains`).
 */
export const MATERIALS = {
  stone: {click: {f: 3200, q: 0.9, d: 0.05, g: 0.8}, thump: {f: 130, f1: 60, d: 0.12, g: 0.2}, modes: {f: 1400, ratios: [1, 1.58, 2.3, 3.4], d: 0.08, g: 0.25, tilt: 0.55},
    grains: {n: 4, span: 0.08, f: 3600, q: 1.2, gd: 0.02, g: 0.4}, rumble: 0.25, cut: 13000, jit: 0.05},
  dirt: {click: {type: "lowpass", f: 1400, q: 0.7, d: 0.08, g: 0.5}, thump: {f: 110, f1: 55, d: 0.14, g: 0.45}, grains: {n: 5, span: 0.07, f: 1800, q: 0.8, gd: 0.03, g: 0.3},
    rumble: 0.3, cut: 8000, jit: 0.07},
  grass: {swish: {f: 3000, f1: 1400, a: 0.02, d: 0.14, q: 0.7, g: 0.38}, thump: {f: 90, f1: 60, d: 0.08, g: 0.25},
    grains: {n: 5, span: 0.1, f: 5500, q: 0.6, type: "highpass", gd: 0.015, g: 0.14}, rumble: 0.05, cut: 11000, jit: 0.08},
  sand: {grains: {n: 12, span: 0.12, f: 5500, q: 0.6, gd: 0.012, g: 0.3}, thump: {f: 100, f1: 60, d: 0.08, g: 0.1}, swish: {type: "bandpass", f: 3500, a: 0.01, d: 0.1, q: 0.6, g: 0.15},
    rumble: 0.06, cut: 11000, jit: 0.08},
  gravel: {grains: {n: 7, span: 0.13, f: 2800, q: 1.8, gd: 0.02, g: 0.45}, click: {f: 2000, q: 1, d: 0.04, g: 0.25}, thump: {f: 100, f1: 60, d: 0.1, g: 0.3},
    rumble: 0.2, cut: 11000, jit: 0.07},
  wood: {modes: {f: 240, ratios: [1, 2.35, 3.9, 5.8], d: 0.4, g: 0.5, tilt: 0.6}, click: {f: 900, q: 2.5, d: 0.02, g: 0.3}, thump: {f: 180, f1: 110, d: 0.07, g: 0.2},
    rumble: 0.1, cut: 9000, jit: 0.05},
  leaves: {grains: {n: 12, span: 0.16, f: 6000, q: 0.5, type: "highpass", gd: 0.012, g: 0.24}, swish: {f: 4500, f1: 3000, a: 0.03, d: 0.13, q: 0.5, g: 0.2},
    rumble: 0, cut: 14000, jit: 0.09},
  glass: {modes: {f: 2400, ratios: [1, 2.32, 3.89, 5.7], d: 0.35, g: 0.3, tilt: 0.7}, click: {type: "highpass", f: 5000, q: 0.7, d: 0.012, g: 0.25}, rumble: 0, wet: 0.25, cut: 20000, jit: 0.04,
    deb: {n: 9, f: 6200, q: 3, type: "bandpass", gd: 0.02, g: 0.2}},
  cloth: {swish: {type: "lowpass", f: 500, f1: 250, a: 0.015, d: 0.12, q: 0.5, g: 0.5}, thump: {f: 70, f1: 45, d: 0.1, g: 0.2}, rumble: 0.15, cut: 3500, jit: 0.08},
  snow: {grains: {n: 4, span: 0.07, f: 2600, q: 4, gd: 0.02, g: 0.6}, swish: {type: "lowpass", f: 1200, f1: 600, a: 0.02, d: 0.12, q: 0.5, g: 0.22}, thump: {f: 95, f1: 60, d: 0.08, g: 0.05},
    rumble: 0.05, cut: 7000, jit: 0.07},
  ice: {click: {type: "highpass", f: 6000, q: 0.7, d: 0.012, g: 0.3}, modes: {f: 2000, ratios: [1, 2.4, 4.1, 6.2], d: 0.28, g: 0.3, tilt: 0.6}, thump: {f: 150, f1: 90, d: 0.06, g: 0.1},
    crack: {n: 3, span: 0.06, f: 5200, q: 6, g: 0.35}, rumble: 0.1, wet: 0.25, cut: 19000, jit: 0.05, deb: {n: 8, f: 5600, q: 4, type: "bandpass", gd: 0.015, g: 0.2}},
  water: {swish: {f: 900, f1: 450, a: 0.02, d: 0.25, q: 0.6, g: 0.35}, blips: {n: 4, f: 700, span: 0.22, rise: 1.9, d: 0.08, g: 0.16}, thump: {f: 90, f1: 55, d: 0.14, g: 0.2},
    grains: {n: 6, span: 0.2, f: 2500, q: 1.5, gd: 0.03, g: 0.12}, rumble: 0.1, wet: 0.1, cut: 9000, jit: 0.08, deb: {n: 8, f: 1800, q: 2, type: "bandpass", gd: 0.03, g: 0.14}},
  metal: {modes: {f: 640, ratios: [1, 2.756, 5.404, 8.933], d: 0.9, g: 0.35, tilt: 0.75}, click: {type: "highpass", f: 4000, q: 0.7, d: 0.01, g: 0.3}, rumble: 0, wet: 0.1, cut: 20000, jit: 0.05,
    deb: {n: 6, f: 4500, q: 2, type: "bandpass", gd: 0.02, g: 0.18}},
  crystal: {modes: {f: 2400, ratios: [1, 1.003, 2.01, 3.02, 4.17], d: 1.0, g: 0.28, tilt: 0.7}, click: {type: "highpass", f: 8000, q: 0.7, d: 0.01, g: 0.1}, shimmer: 8, rumble: 0, wet: 0.35, cut: 20000, jit: 0.06,
    deb: {n: 10, f: 7000, q: 4, type: "bandpass", gd: 0.02, g: 0.14}},
  mushroom: {thump: {f: 160, f1: 85, d: 0.12, g: 0.5}, swish: {type: "lowpass", f: 900, f1: 500, a: 0.015, d: 0.12, q: 0.5, g: 0.3}, modes: {f: 320, ratios: [1, 1.9, 2.8], d: 0.07, g: 0.18, tilt: 0.5},
    blips: {n: 1, f: 520, span: 0.02, rise: 1.5, d: 0.08, g: 0.1}, rumble: 0.15, cut: 7000, jit: 0.09},
  brick: {click: {f: 2600, q: 1, d: 0.045, g: 0.7}, thump: {f: 120, f1: 70, d: 0.1, g: 0.25}, modes: {f: 1150, ratios: [1, 1.9, 3.1, 4.4], d: 0.1, g: 0.3, tilt: 0.5},
    grains: {n: 5, span: 0.09, f: 3000, q: 1.4, gd: 0.02, g: 0.35}, rumble: 0.25, cut: 12000, jit: 0.05},
  clay: {click: {type: "lowpass", f: 1800, q: 0.7, d: 0.04, g: 0.5}, modes: {f: 520, ratios: [1, 2.18, 3.6], d: 0.16, g: 0.38, tilt: 0.5}, thump: {f: 140, f1: 70, d: 0.1, g: 0.3},
    swish: {type: "lowpass", f: 1200, f1: 600, a: 0.01, d: 0.1, q: 0.6, g: 0.2}, rumble: 0.2, cut: 8000, jit: 0.06},
  mud: {squelch: {f: 220, f1: 90, d: 0.16, g: 0.6}, swish: {type: "lowpass", f: 500, f1: 300, a: 0.02, d: 0.1, q: 0.6, g: 0.3}, thump: {f: 80, f1: 50, d: 0.1, g: 0.25},
    rumble: 0.25, cut: 6000, jit: 0.08},
  bone: {modes: {f: 1100, ratios: [1, 1.8, 3.1], d: 0.05, g: 0.45, tilt: 0.5}, click: {f: 3500, q: 1.5, d: 0.015, g: 0.4}, thump: {f: 200, f1: 130, d: 0.04, g: 0.2}, rumble: 0.06, cut: 14000, jit: 0.05},
  lava: {squelch: {f: 160, f1: 60, d: 0.22, g: 0.6}, blips: {n: 3, f: 220, span: 0.3, rise: 1.5, d: 0.12, g: 0.22}, grains: {n: 10, span: 0.3, f: 3800, q: 2, gd: 0.012, g: 0.15},
    swish: {type: "lowpass", f: 500, f1: 300, a: 0.03, d: 0.2, q: 0.6, g: 0.25}, rumble: 0.3, cut: 6000, jit: 0.08},
};

/** Names of the materials, in table order. */
export const MATERIAL_NAMES = Object.keys(MATERIALS);

/**
 * Action shapes: gain, time (length scale), n (grain count scale), pitch, low (thump scale), ring (modal scale), click scale.
 */
export const ACTIONS = {
  dig: {gain: 0.85, time: 0.6, n: 0.5, pitch: 1, low: 0.8, ring: 0.6, click: 1},
  place: {gain: 0.85, time: 0.9, n: 0.7, pitch: 0.86, low: 1.1, ring: 0.8, click: 0.6},
  break: {gain: 1, time: 1.5, n: 1.8, pitch: 0.95, low: 1.3, ring: 1, click: 1},
  step: {gain: 0.6, time: 0.75, n: 0.6, pitch: 1, low: 0.6, ring: 0.5, click: 0.6},
  land: {gain: 0.8, time: 1, n: 1, pitch: 0.9, low: 1.3, ring: 0.8, click: 0.8},
  hit: {gain: 1, time: 0.8, n: 0.7, pitch: 1.05, low: 0.5, ring: 1.3, click: 1.4},
};

/** Layer weights of the five flavours (a flavour is a different character of the same material). */
const FLAVOURS = [
  {click: 1, low: 1, ring: 1, grain: 1, bright: 1},
  {click: 1.35, low: 0.8, ring: 1.15, grain: 0.9, bright: 1.18},
  {click: 0.65, low: 1.3, ring: 0.8, grain: 1.1, bright: 0.82},
  {click: 0.9, low: 0.9, ring: 0.9, grain: 1.6, bright: 1},
  {click: 0.8, low: 0.9, ring: 1.5, grain: 0.7, bright: 1.05},
];
/** Footstep low-pass in Hz: footsteps are soft, so the top is rolled off (a quiet value for cloth and snow comes from their own `cut`). */
const STEP_CUT = 5500;
/** Heel to toe delay range in seconds, toe level and toe pitch factor. */
const TOE_DELAY = [0.04, 0.085], TOE_LEVEL = 0.55, TOE_PITCH = 1.1;
/** Chance (0..1) that a step adds a scuff of grains, and its level. */
const SCUFF_CHANCE = 0.5, SCUFF_LEVEL = 0.4;
/** Chance (0..1) that a dig is a double tick, the delay range of the second and its level. */
const DOUBLE_CHANCE = 0.3, DOUBLE_DELAY = [0.03, 0.07], DOUBLE_LEVEL = 0.6;
/** Debris of a break: grains after the hit. */
const DEBRIS = {n: 7, span: 0.32, at: 0.06, gd: 0.03, level: 0.8};
/** Level of a footstep for each new surface (the sound agent's footsteps.js reads these). */
export const STEP_VOLUME = {ice: 0.4, water: 0.5, mushroom: 0.35, brick: 0.5, clay: 0.45, lava: 0.45};

/** Key patterns that move a block into a finer family, and the base sounds they may refine. */
const KEY_RULES = [
  [/^(ice|icicle|glacier|frost_ice)/, "ice"],
  [/brick/, "brick"],
  [/clay|terracotta|plaster|ceramic|pottery/, "clay"],
  [/^cap_|toadcap|lumcap|lumstem|lumgill|mushroom|shroom|fungus|sporecap/, "mushroom"],
];
const REFINABLE = new Set(["stone", "glass", "dirt", "mud", "wood"]);

/**
 * Pure function. The sound material of a block definition: its own `sound`, refined by its key (ice, brick, clay, mushroom), with liquids
 * split into water and lava.
 *
 * @param {{key: string, sound: string}} def - block definition
 * @returns {string} a key of MATERIALS
 * @example materialOfDef({key: "ice", sound: "glass"}) // "ice"
 * @example materialOfDef({key: "red_brick_stair_n", sound: "stone"}) // "brick"
 * @example materialOfDef({key: "lava_8", sound: "liquid"}) // "lava"
 * @example materialOfDef({key: "oak_log", sound: "wood"}) // "wood"
 * @example materialOfDef({key: "glass", sound: "glass"}) // "glass"
 */
export function materialOfDef(def) {
  const s = def.sound;
  if (s === "liquid") return /lava|magma/.test(def.key) ? "lava" : "water";
  if (REFINABLE.has(s)) for (const [re, mat] of KEY_RULES) if (re.test(def.key)) return mat;
  return s in MATERIALS ? s : "stone";
}

/**
 * Command. Registers all `<action>_<material>` effects.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} P - synthesis voices
 * @param {Function} blips - bubble voice from prims.js
 */
export function registerMaterials(sfx, {tone, noise, grains, modal}, blips) {
  /** Command. One strike of a material at time `at`: all layers, weighted by k. */
  function layers(v, M, k, at) {
    const r = v.r;
    if (M.click) noise(v, {at, a: 0.001, d: M.click.d * k.time, g: M.click.g * k.g * k.click, filt: [[M.click.type || "bandpass", M.click.f * k.bright * r(0.9, 1.1), M.click.q]]});
    if (M.thump && k.low > 0) tone(v, {at, f: M.thump.f * r(0.93, 1.07), f1: M.thump.f1, glide: M.thump.d * k.time, d: M.thump.d * k.time * 1.3, g: M.thump.g * k.g * k.low});
    if (M.modes && k.ring > 0) {
      const ratios = M.modes.ratios.map((x, i) => (i ? x * r(0.985, 1.015) : 1));
      modal(v, {at, f: M.modes.f * r(0.94, 1.06) * Math.sqrt(k.bright), ratios, amps: ratios.map((_, i) => r(0.55, 1) / (1 + i * 0.6)), d: M.modes.d * k.time, tilt: M.modes.tilt, g: M.modes.g * k.g * k.ring, cents: M.shimmer});
    }
    if (M.swish) { const s = M.swish; noise(v, {at, color: "pink", a: s.a, d: s.d * k.time, g: s.g * k.g, filt: [[s.type || "bandpass", s.f * k.bright, s.q, s.f1 && s.f1 * k.bright]]}); }
    if (M.grains) { const q = M.grains; grains(v, {at, n: Math.max(1, Math.round(q.n * k.n * k.grain * r(0.8, 1.25))), span: q.span * k.time, f: q.f, q: q.q, type: q.type, gd: q.gd, g: q.g * k.g}); }
    if (M.squelch) {
      const s = M.squelch;
      tone(v, {at, type: "sawtooth", f: s.f, f1: s.f1, glide: s.d * k.time, a: 0.01, d: s.d * k.time * 1.2, g: s.g * k.g * 0.5, filt: ["lowpass", 520, 4, 160]});
      tone(v, {at: at + 0.02, f: 140, f1: 340, glide: 0.07 * k.time, d: 0.09 * k.time, g: 0.25 * k.g});
    }
    if (M.blips) { const b = M.blips; blips(v, {at, n: Math.max(1, Math.round(b.n * k.n)), f: b.f * k.bright, span: b.span * k.time, rise: b.rise, d: b.d, g: b.g * k.g}); }
    if (M.crack) { const c = M.crack; grains(v, {at, n: c.n, span: c.span * k.time, f: c.f * k.bright, q: c.q, gd: 0.012, g: c.g * k.g}); }
  }

  /**
   * Command. Builds one effect of a material and an action into the voice.
   *
   * @param {string} mat - key of MATERIALS
   * @param {string} action - key of ACTIONS
   */
  function materialSound(v, mat, action) {
    const M = MATERIALS[mat], A = ACTIONS[action], o = v.o ?? {}, r = v.r;
    const sz = sizeScale(o.size ?? 1), inten = o.intensity ?? 0.5;
    const F = FLAVOURS[pickRound(`${mat}/${action}`, FLAVOURS.length, v.rand)];
    v.pitch *= A.pitch * sz.pitch * (1 + (v.rand() * 2 - 1) * M.jit);
    v.lowpass = Math.min(M.cut * r(0.8, 1.2), action === "step" ? STEP_CUT : Infinity);
    const k = {g: A.gain * r(0.9, 1.1), time: A.time * sz.time, n: A.n, low: A.low * F.low, ring: A.ring * F.ring, click: A.click * F.click, bright: F.bright, grain: F.grain};
    if (action === "land") { const w = 0.6 + 0.8 * inten; k.g *= w; k.low *= 0.8 + inten; k.time *= 0.9 + 0.5 * inten; k.n *= 0.6 + inten; }
    if (action === "hit") k.g *= 0.7 + 0.6 * inten;
    layers(v, M, k, 0);
    if (action === "step") {
      const toe = {...k, g: k.g * TOE_LEVEL, click: k.click * 0.9, low: k.low * 0.35, ring: k.ring * 0.5, n: k.n * 0.7, time: k.time * 0.8, bright: k.bright * TOE_PITCH};
      layers(v, M, toe, r(...TOE_DELAY));
      if (M.grains && v.rand() < SCUFF_CHANCE) grains(v, {at: 0.12, n: 3, span: 0.07, f: M.grains.f, q: M.grains.q, type: M.grains.type, gd: M.grains.gd, g: M.grains.g * k.g * SCUFF_LEVEL});
    }
    if (action === "dig" && v.rand() < DOUBLE_CHANCE) layers(v, M, {...k, g: k.g * DOUBLE_LEVEL, bright: k.bright * r(0.95, 1.1)}, r(...DOUBLE_DELAY));
    if (action === "break" || (action === "land" && inten > 0.5)) {
      const q = M.deb || M.grains || {f: M.click ? M.click.f : 2000, q: 1, gd: 0.03, g: 0.18, type: "bandpass"};
      const part = action === "break" ? 1 : inten * 0.6;
      grains(v, {n: Math.max(2, Math.round(DEBRIS.n * part * r(0.8, 1.3))), span: DEBRIS.span * sz.time, at: DEBRIS.at, f: q.f, q: q.q, type: q.type, gd: DEBRIS.gd, g: q.g * DEBRIS.level * part});
      if (M.rumble > 0) noise(v, {color: "brown", at: 0.02, a: 0.01, d: 0.22 * sz.time, g: M.rumble * k.g * part, filt: [["lowpass", 500, 0.7]]});
    }
  }

  for (const mat of MATERIAL_NAMES) for (const action of Object.keys(ACTIONS)) sfx(`${action}_${mat}`, v => materialSound(v, mat, action), MATERIALS[mat].wet || 0);
}

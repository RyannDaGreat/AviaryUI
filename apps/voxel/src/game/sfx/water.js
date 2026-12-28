/**
 * Water: the splash of something going in (a plop, a splash, a big splash) and the drips of a wet body. Recordings of splashes put through the
 * shared chain of agents/plans/sound_palette.md (cut to one action, band-limited 90 Hz - 7 kHz, lightly saturated, levelled; no room baked in),
 * the layers of the "water" group (`samples/layers.js`). Until the group is decoded the older synthesized sounds of the same names play.
 *
 *   splash_plop    a step or a stumble into water, a creature or an item dropping in
 *   splash         wading or a short fall in; also what a bullet makes in water (guns.js)
 *   splash_big     a long fall in: the splash, then the water settling (a few drips and bubbles)
 *   water_drip     one drip of a wet body
 *   step_puddle    a footstep in a rain puddle: the heel splash, the toe a moment later, a drip (the splash recording at a higher rate, quieter)
 */
import {playLayer} from "./samples.js";
import {layerReady} from "./guns.js";

/** Name -> [layer, the older sound to fall back to]. */
const WATER = {splash_plop: ["splash_plop", "water_drop"], splash: ["splash_small", "splash"], splash_big: ["splash_big", "splash"], water_drip: ["water_drip", "water_drop"]};
/** After a big splash the water settles: DRIPS drips follow, starting SETTLE_START seconds in and SETTLE_GAP apart, quieter than the splash by SETTLE_LEVEL. */
const DRIPS = 4, SETTLE_START = 0.35, SETTLE_GAP = 0.13, SETTLE_LEVEL = 0.5;
/** A puddle step: the heel's playback rate and level, the toe's rate, level and delay (seconds), the drip's level, delay and spread, and the low-pass (Hz) that keeps a step softer than a dive. */
const PUDDLE = {heelRate: 1.3, heelLevel: 0.8, toeRate: 1.55, toeLevel: 0.45, toeAt: 0.07, dripLevel: 0.5, dripAt: 0.14, dripSpread: 0.08, lowpass: 5500};

/**
 * Command. Registers the water sounds. Each falls back to the sound of its name registered before (or the fallback named in WATER).
 *
 * @param {Function} sfx - `sfx(name, run, wet, trim, extra)`
 * @param {object} table - audio.js SFX table (the earlier sounds)
 */
export function registerWaterSfx(sfx, table) {
  for (const [name, [layer, fallbackName]] of Object.entries(WATER)) {
    const old = (table[name] ?? table[fallbackName])?.run ?? (() => {});
    sfx(name, v => {
      if (!layerReady(v, layer)) { old(v); return; }
      playLayer(v, layer);
      if (name === "splash_big") for (let i = 0; i < DRIPS; i++) playLayer(v, "water_drip", {at: SETTLE_START + i * SETTLE_GAP + v.rand() * SETTLE_GAP / 2, g: SETTLE_LEVEL});
    }, 0.1);
  }
  const step = table.step_water.run; // the synthesized water step plays until the splash recording is decoded (the materials are registered before this runs)
  sfx("step_puddle", v => {
    if (!layerReady(v, "splash_plop")) { step(v); return; }
    playLayer(v, "splash_plop", {rate: PUDDLE.heelRate, g: PUDDLE.heelLevel, lp: PUDDLE.lowpass});
    playLayer(v, "splash_plop", {rate: PUDDLE.toeRate, g: PUDDLE.toeLevel, at: PUDDLE.toeAt, lp: PUDDLE.lowpass});
    playLayer(v, "water_drip", {at: PUDDLE.dripAt + v.rand() * PUDDLE.dripSpread, g: PUDDLE.dripLevel});
  }, 0.1);
}

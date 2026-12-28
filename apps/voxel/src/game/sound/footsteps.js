/**
 * Footsteps by surface: which effect to play for the block under the feet, how loud, and how it changes with sneaking, sprinting and
 * the foot. The effects are the `step_<material>` sounds of audio.js (plus `step_liquid` in sfx.js); the reverb of the place is added
 * by the audio graph, so the same step rings in a cave and dies in snow.
 */

import {STEP_VOLUME} from "../sfx/materials.js";

/** Loudness of a footstep on each surface (1 = a normal step on stone): hard floors ring, soft ground thuds. */
export const SURFACE_VOLUME = {
  stone: 0.5, wood: 0.55, metal: 0.55, glass: 0.4, crystal: 0.35, gravel: 0.5, bone: 0.4, dirt: 0.4, mud: 0.45, sand: 0.35, grass: 0.35, leaves: 0.38, snow: 0.34, cloth: 0.28, liquid: 0.5, puddle: 0.55,
  ...STEP_VOLUME, // ice, water, mushroom, brick, clay, lava (sfx/materials.js)
};
/** Factor on the loudness while sprinting and while sneaking. */
const SPRINT_VOLUME = 1.35, SNEAK_VOLUME = 0.45;
/** Pitch range of the random variation, and the small difference between left and right foot. */
const PITCH_MIN = 0.92, PITCH_SPREAD = 0.2, FOOT_PITCH = 0.03;

/**
 * Pure function. The effect and options for one footstep.
 *
 * @param {string} material - block `sound` of the surface ("stone", "grass", "liquid"...)
 * @param {{sprint: boolean, sneak: boolean, foot: number, u: number}} how - foot: step counter (even left, odd right); u: random number in [0, 1)
 * @returns {{name: string, volume: number, pitch: number}}
 * @example stepSound("stone", {sprint: false, sneak: false, foot: 0, u: 0.5}).name // "step_stone"
 * @example stepSound("snow", {sprint: true, sneak: false, foot: 1, u: 0}).volume // about 0.46
 * @example stepSound("liquid", {sprint: false, sneak: true, foot: 0, u: 0}).name // "step_liquid"
 */
export function stepSound(material, {sprint, sneak, foot, u}) {
  const volume = (SURFACE_VOLUME[material] ?? SURFACE_VOLUME.stone) * (sprint ? SPRINT_VOLUME : 1) * (sneak ? SNEAK_VOLUME : 1);
  return {name: `step_${material in SURFACE_VOLUME ? material : "stone"}`, volume, pitch: (PITCH_MIN + PITCH_SPREAD * u) * (foot % 2 === 0 ? 1 - FOOT_PITCH : 1 + FOOT_PITCH)};
}

/** The push of the feet at a take-off sounds a step as a sprinter makes it, this much louder than a plain step and this much higher in pitch (a quick hard push, not a plod). */
const JUMP_LOUDER = 1.3, JUMP_HIGHER = 1.12;

/**
 * Pure function. The effect and options for the sound of a jump: the step of the surface the player leaves, pushed hard. A jump has no voice (sfx/body.js).
 *
 * @param {string} material - block `sound` of the surface under the feet
 * @param {{foot: number, u: number}} how - foot: step counter; u: random number in [0, 1)
 * @returns {{name: string, volume: number, pitch: number}}
 * @example jumpSound("grass", {foot: 0, u: 0.5}).name // "step_grass"
 * @example jumpSound("stone", {foot: 0, u: 0.5}).volume > stepSound("stone", {sprint: true, sneak: false, foot: 0, u: 0.5}).volume // true
 * @example jumpSound(undefined, {foot: 0, u: 0}).name // "step_stone"
 */
export function jumpSound(material, {foot, u}) {
  const s = stepSound(material, {sprint: true, sneak: false, foot, u});
  return {name: s.name, volume: s.volume * JUMP_LOUDER, pitch: s.pitch * JUMP_HIGHER};
}

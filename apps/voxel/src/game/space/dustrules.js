/**
 * Moon dust, as rules. Nothing in this file touches the DOM or three.js: the runtime (dust.js), the sky (sky.js `dustSky`), the HUD and the node
 * tests import it.
 *
 * Three things happen with dust on the Moon:
 * - Kick-up: boots, landings and jumps throw regolith. With no air to slow it, each grain flies a plain arc in the Moon's weak gravity, so a cloud
 *   rises, hangs and comes down slowly.
 * - Dust storms: near sunrise and sunset the sun's light charges the dust and lifts it off the ground (electrostatic levitation). It shows as a low
 *   glowing haze with a soft crackle, and cuts the view. A storm needs the terminator (the line between day and night) over you, so it can only
 *   happen at dawn and dusk, and the Moon's clock decides which ones are stormy, the same for every player.
 * - The visor: dust clings to the suit. The visor and the hand darken with kicked dust and storms, and the dirt wears off once you are in the lock
 *   (any shelter: a base, a cave, the ship).
 *
 * Nothing is saved: the storm is a pure function of the clock and the hour, and the dirt is a few minutes' memory of what you walked through.
 *
 * Glossary: storm level = how thick the haze is now, 0 (none) to 1 (the worst); dirt = how much dust sits on the visor, 0 clean to 1 caked.
 */
import {hash3, rand01, smoothstep} from "../noise.js";

/** Day angle is `timeOfDay` times a turn (0 sunrise, 0.25 noon, 0.5 sunset). The storm lives where |sin| of it is small: full inside the first number, gone past the second. */
export const STORM_BAND = [0.05, 0.3];
/** Seconds the Moon's clock holds one roll of the dice: whether this stretch is stormy, and how hard. */
export const STORM_SLOT = 900;
/** Share of the slots that are stormy, and the weakest storm (0..1) of a stormy slot (the hash spreads the rest up to 1). */
export const STORM_SHARE = 0.5, STORM_MIN = 0.45;
/** Seconds the level takes to follow its target: haze rolls in and clears, it does not switch. */
export const STORM_EASE = 8;
/** Share of the view distance a full storm takes away (0..1): at a level of 1 you see this much less far. */
export const HAZE_FOG_PULL = 0.7;
/** Salt of the storm hash (the same for every world and every player). */
const SALT_STORM = 0x5d057;

/**
 * Pure function. The storm level the clock and the hour ask for (the target the runtime eases toward).
 *
 * @param {number} timeOfDay - 0..1 (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight)
 * @param {number} clock - the Moon's clock, seconds
 * @returns {number} 0..1
 *
 * @example stormTarget(0.25, 100) // 0 (noon: no terminator, no storm, whatever the slot)
 * @example stormTarget(0, 5 * STORM_SLOT) === stormTarget(0.5, 5 * STORM_SLOT) // true (dawn and dusk are alike)
 * @example [0, 1, 2, 3, 4, 5, 6, 7].some(k => stormTarget(0, k * STORM_SLOT) > 0.4) // true (some slots are stormy)
 * @example [0, 1, 2, 3, 4, 5, 6, 7].some(k => stormTarget(0, k * STORM_SLOT) === 0) // true (and some are calm)
 */
export function stormTarget(timeOfDay, clock) {
  const band = 1 - smoothstep(STORM_BAND[0], STORM_BAND[1], Math.abs(Math.sin(timeOfDay * Math.PI * 2)));
  if (band === 0) return 0;
  const r = rand01(hash3(SALT_STORM, Math.floor(clock / STORM_SLOT), 0, 0));
  return r < STORM_SHARE ? band * (STORM_MIN + (1 - STORM_MIN) * (r / STORM_SHARE)) : 0;
}

/**
 * Pure function. One step of the level toward its target.
 *
 * @param {number} level - now
 * @param {number} target - stormTarget
 * @param {number} dt - seconds
 * @returns {number}
 *
 * @example easeStorm(0, 1, STORM_EASE) // 1 (a full ease time later it has arrived)
 * @example easeStorm(0, 1, 1) // 0.125 (one second of eight)
 * @example easeStorm(0.5, 0, 4) // 0.25
 */
export const easeStorm = (level, target, dt) => level + Math.sign(target - level) * Math.min(Math.abs(target - level), dt / STORM_EASE);

/**
 * Pure function. How much of the view distance is left in a storm (a multiplier for the fog distance).
 *
 * @example fogLeft(0) // 1
 * @example fogLeft(1) // 0.3
 */
export const fogLeft = level => 1 - HAZE_FOG_PULL * level;

/* ---------------- kick-up ---------------- */

/** Blocks per second of walking speed under which boots throw nothing (a slow shuffle stays quiet). */
export const KICK_FROM_SPEED = 1.2;
/** Grains per block walked, and per second of walking at full speed they are thrown at this rate: the rate is speed times this. */
export const KICK_PER_BLOCK = 1.6;
/** Fall speed (blocks per second) under which a landing throws no cloud, and grains a landing throws per block per second of that speed. */
export const LAND_FROM_SPEED = 2, LAND_PER_SPEED = 2.2;
/** Most grains one landing or jump throws at once (the pool is shared: a technical cap so a long fall in the Moon's gravity cannot flood the sprite pool). */
export const BURST_MAX = 40;
/** Grains a jump throws as the feet leave the ground. */
export const JUMP_GRAINS = 8;

/**
 * Pure function. Grains thrown by walking over a frame (a fraction is a chance: the caller rolls it).
 *
 * @param {number} speed - horizontal speed, blocks per second
 * @param {number} dt - seconds
 * @returns {number}
 *
 * @example kickGrains(0.5, 1) // 0 (too slow)
 * @example kickGrains(4, 0.5) // 3.2
 */
export const kickGrains = (speed, dt) => speed < KICK_FROM_SPEED ? 0 : speed * KICK_PER_BLOCK * dt;

/**
 * Pure function. Grains a landing throws.
 *
 * @param {number} fall - downward speed at the landing, blocks per second (positive)
 * @returns {number} whole grains
 *
 * @example landGrains(1) // 0
 * @example landGrains(5) // 11
 * @example landGrains(100) // 40 (BURST_MAX)
 */
export const landGrains = fall => fall < LAND_FROM_SPEED ? 0 : Math.min(BURST_MAX, Math.round(fall * LAND_PER_SPEED));

/* ---------------- the visor ---------------- */

/** Dirt (0..1) one grain adds when it is thrown at the player's own feet and visor, and dirt per second at a storm level of 1. */
export const DIRT_PER_GRAIN = 0.0025, STORM_DIRT = 0.02;
/** Dirt lost per second while in shelter: ten seconds in the lock take a full visor clean. */
export const WEAR_RATE = 0.1;
/** Share of the hand's light a fully dirty visor and glove keep (the hand turns dust grey-brown), and the dust colour it blends toward (screen values). */
export const HAND_KEEP = 0.55, HAND_DUST = [0.62, 0.58, 0.52];

/**
 * Pure function. The dirt after one step.
 *
 * @param {number} dirt - now, 0..1
 * @param {{grains: number, storm: number, sheltered: boolean}} what - grains thrown this step, storm level now, whether the player is in shelter
 * @param {number} dt - seconds
 * @returns {number} 0..1
 *
 * @example stepDirt(0, {grains: 40, storm: 0, sheltered: false}, 0.1) // 0.1
 * @example stepDirt(0, {grains: 0, storm: 1, sheltered: false}, 10) // 0.2 (ten seconds of the worst storm)
 * @example stepDirt(0.5, {grains: 0, storm: 0, sheltered: true}, 3) // 0.2 (the lock wipes it off)
 * @example stepDirt(0.99, {grains: 100, storm: 1, sheltered: false}, 1) // 1
 */
export function stepDirt(dirt, {grains, storm, sheltered}, dt) {
  const next = sheltered ? dirt - WEAR_RATE * dt : dirt + grains * DIRT_PER_GRAIN + storm * STORM_DIRT * dt;
  return Math.min(1, Math.max(0, next));
}

/**
 * Pure function. The colour multiplier of the hand for a dirt level: a clean hand is [1, 1, 1], a caked one is dusty.
 *
 * @param {number} dirt - 0..1
 * @returns {number[]} [r, g, b]
 *
 * @example handTint(0) // [1, 1, 1]
 * @example handTint(1).map(v => +v.toFixed(2)) // [0.34, 0.32, 0.29]
 */
export const handTint = dirt => HAND_DUST.map(c => 1 + (c * HAND_KEEP - 1) * dirt);

/**
 * Pure function. Text for the HUD chip while a storm blows.
 *
 * @param {number} level - storm level
 * @returns {string} "" when there is no storm worth a line
 *
 * @example stormText(0.02) // ""
 * @example stormText(0.3) // "Dust haze"
 * @example stormText(0.9) // "Dust storm: low view"
 */
export const stormText = level => level < 0.1 ? "" : level < 0.6 ? "Dust haze" : "Dust storm: low view";

/**
 * How loud the wind is, from where the player stands. One place for every level that the wind sounds read, so the ambience wind, the gust
 * whooshes and the glider's wind move together and stay under the sounds a player must hear (footsteps, music, voices).
 *
 * The levels below are amplitudes of the ambience wind layer (audio.js AMBIENCE.wind), where 1 renders at about -31.6 dB on the game's meter
 * at the default volumes. Footsteps render at about -37 dB and music at about -30 dB; tests/wind295.mjs measures all of it and fails when a
 * wind sound is louder than its budget (the budgets are written there).
 */

/**
 * Level of the ambience wind in dead calm (exposure 0) and in a full gale on a summit (exposure 1). Calm renders at about -51 dB (14 dB under
 * footsteps: a breath of air you notice when you listen), the gale at about -42.5 dB (5 dB under footsteps: the wind is plainly there and never
 * covers a footstep).
 */
export const WIND_CALM_LEVEL = 0.095, WIND_GALE_LEVEL = 0.27;
/**
 * Height in blocks where altitude starts to expose a place to the wind (the sea and the low land) and the span over which it grows to its
 * full share; the share is ALTITUDE_EXPOSURE of the exposure range: a summit in calm weather is as exposed as a quarter of a gale.
 */
export const ALTITUDE_FROM = 40, ALTITUDE_SPAN = 80, ALTITUDE_EXPOSURE = 0.25;
/** Level of the wind in a roofed place against the open (wind heard through a roof and walls: about 10 dB less). */
export const ROOFED_WIND_SHARE = 0.3;
/** Share of the wind that thick leaves take away (woods shelter from the wind). */
export const LEAF_SHELTER = 0.4;
/** Seconds the wind level takes to follow the weather (the director decides every 1.2 s; a gust that comes and goes in seconds swells, it does not jump). */
export const WIND_TAU = 3;
/**
 * Volume of a gust whoosh (random event of the soundscape, sound/index.js) as a range of `wind_gust` play volumes, and the gusts per minute in a
 * full wind. At the top of the range a gust renders about 5 dB under footsteps.
 */
export const GUST_VOLUME = [0.12, 0.25], GUST_RATE = 5;

/** Pure function. Smooth 0..1 step between a and b. @example smooth01(0, 10, 5) // 0.5 */
const smooth01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Pure function. How exposed a place is to the wind, 0..1: the weather's wind, plus a share for height (a summit is windier than the valley
 * at the same weather).
 *
 * @param {number} wind - weather wind strength 0..1 (weather/index.js `wind.strength`; 0.12 in calm weather)
 * @param {number} y - height of the player in blocks
 * @returns {number} 0..1
 * @example windExposure(0.12, 40) // 0.12 (valley, calm)
 * @example windExposure(0.12, 120) // 0.37 (summit, calm)
 * @example windExposure(0.9, 120) // 1 (summit, storm)
 */
export const windExposure = (wind, y) => Math.min(1, Math.max(0, wind) + ALTITUDE_EXPOSURE * smooth01(ALTITUDE_FROM, ALTITUDE_FROM + ALTITUDE_SPAN, y));

/**
 * Pure function. The level of the ambience wind under open sky, from the exposure: geometric between calm and gale (equal steps in dB).
 *
 * @param {number} exposure - 0..1 (`windExposure`)
 * @returns {number} amplitude 0..1 of the ambience wind layer
 * @example windLevel(0) // 0.095
 * @example windLevel(1) // 0.27
 * @example windLevel(0.5) // about 0.16
 */
export const windLevel = exposure => WIND_CALM_LEVEL * (WIND_GALE_LEVEL / WIND_CALM_LEVEL) ** Math.min(1, Math.max(0, exposure));

/**
 * Pure function. The share of the wind that reaches a place: all of it under open sky, ROOFED_WIND_SHARE under a roof, less in thick leaves.
 *
 * @param {number} open - how open the sky is, 0 (roofed) .. 1 (open sky)
 * @param {number} leaf - how much leaf there is around, 0..1
 * @returns {number} 0..1
 * @example windShelter(1, 0) // 1
 * @example windShelter(0, 0) // 0.3
 * @example windShelter(1, 1) // 0.6
 */
export const windShelter = (open, leaf) => (ROOFED_WIND_SHARE + (1 - ROOFED_WIND_SHARE) * open) * (1 - LEAF_SHELTER * smooth01(0.1, 0.4, leaf));

/**
 * Pure function. One step of a value toward a target with a time constant (an exponential approach, steady at any frame rate).
 *
 * @param {number} value - now
 * @param {number} target
 * @param {number} dt - seconds since the last step
 * @param {number} tau - time constant in seconds
 * @returns {number}
 * @example smoothToward(0, 1, 3, 3) // about 0.63
 * @example smoothToward(0.5, 0.5, 1, 3) // 0.5
 */
export const smoothToward = (value, target, dt, tau) => value + (target - value) * (1 - Math.exp(-dt / tau));

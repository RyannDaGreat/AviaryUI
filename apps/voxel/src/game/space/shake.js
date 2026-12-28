/**
 * How hard the view shakes for the engines of a ship near the player. A shuttle's burn is felt only close to it: the shake is zero beyond SHAKE_RANGE
 * blocks, falls off smoothly toward the ship, and stops once the ship climbs out of reach, so a ship on the far side of the yard is only heard.
 * It runs only while the engines burn (power over zero): a ship that sits or waits on its pad never shakes the view. The player's own Settings
 * "Screen shake" slider scales every shake of the game (game.js shakeView), so it is not applied here.
 */

/** The strongest shake (0..1, game.js shakeView) at the engines at full power, and the distance (blocks) beyond which nothing is felt. */
export const SHAKE_PEAK = 0.25, SHAKE_RANGE = 100;
/** A ship higher than this over the ground (blocks) is not felt. */
export const SHAKE_HEIGHT = 150;

/**
 * Pure function. View shake (0..1) from a ship's engines: zero beyond SHAKE_RANGE blocks and above SHAKE_HEIGHT blocks, otherwise the peak times the
 * engine power, falling off with the square of the closeness (0 at the edge of the range, smooth, never rising with distance) and fading out with
 * height.
 *
 * @param {object} o
 * @param {number} o.distance - blocks from the player to the ship's pad (sideways)
 * @param {number} o.height - the ship's height over its pad (blocks)
 * @param {number} o.power - engine power 0..1 (0 when the engines are off)
 * @returns {number} 0..SHAKE_PEAK
 *
 * @example engineShake({distance: 0, height: 0, power: 1}) // 0.25 (right at the engines)
 * @example engineShake({distance: 50, height: 0, power: 1}) // 0.0625 (half way out: a quarter)
 * @example engineShake({distance: 100, height: 0, power: 1}) // 0 (the edge of the range)
 * @example engineShake({distance: 10, height: 0, power: 0}) // 0 (engines off: a parked ship never shakes the view)
 */
export function engineShake({distance, height, power}) {
  if (power <= 0 || distance >= SHAKE_RANGE || height >= SHAKE_HEIGHT) return 0;
  const close = 1 - distance / SHAKE_RANGE, low = 1 - height / SHAKE_HEIGHT;
  return SHAKE_PEAK * Math.min(1, power) * close * close * low;
}

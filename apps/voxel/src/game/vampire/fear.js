/**
 * What a vampire fears: light (owner msg 152: "they die in the light, and they know that. And that's a cheat: if you want to kill the vampires you can
 * shadow them with light"). Pure rules, no world and no three.js: creatures.js reads the world and calls these, tests/vampire.mjs checks them.
 *
 * Three kinds of fear, strongest first:
 *   sun      direct daylight (the same rule as the zombie: enemies/night.js `burnsInDaylight`): it burns fast and the vampire runs for shade;
 *   scorch   a very bright lamp at arm's length (a torch or lantern within a block or two, or a lamp in the visitor's hand held at its face): it burns slowly;
 *   shy      a lamp nearby (a torch 3 to 5 blocks away): it will not come into it and backs away; cornered in light with nowhere dark to go, it burns too.
 * Light falls by 1 per block (rgblight.js), so a level is also a reach: a torch (14) scorches within 1 block and shies vampires within 5.
 */

/** Light levels (0..15) that scare. SHY 9: a torch (14) five blocks away. SCORCH 13: the torch's own corner. */
export const LIGHT = {shy: 9, scorch: 13};
/** Damage per second of each fear that burns. A vampire has 28 health: the sun kills it in about 11 s, a scorching lamp in 28 s, a cornered one in 56 s. */
export const BURN = {sun: 2.5, scorch: 1, cornered: 0.5};

/**
 * Pure function. The light a lamp of a given level gives at a distance: it falls by one per block.
 *
 * @param {number} level - 0..15 @param {number} dist - blocks
 * @returns {number} 0 or more
 * @example lightAt(14, 3) // 11
 * @example lightAt(12, 20) // 0
 */
export const lightAt = (level, dist) => Math.max(0, level - dist);

/**
 * Pure function. What a vampire feels: "sun", "scorch", "shy" or "none".
 *
 * @param {{sun: boolean, lit: number}} o - sun: direct daylight on its head; lit: the brightest lamp light at its place (0..15)
 * @returns {"sun"|"scorch"|"shy"|"none"}
 * @example feel({sun: true, lit: 0}) // "sun"
 * @example feel({sun: false, lit: 14}) // "scorch"
 * @example feel({sun: false, lit: 10}) // "shy"
 * @example feel({sun: false, lit: 4}) // "none"   (a dim corner is fine)
 */
export const feel = ({sun, lit}) => sun ? "sun" : lit >= LIGHT.scorch ? "scorch" : lit >= LIGHT.shy ? "shy" : "none";

/**
 * Pure function. The damage per second of a feeling; a vampire that cannot get away from "shy" light is `cornered` and burns at half the scorch rate.
 *
 * @param {"sun"|"scorch"|"shy"|"none"} feeling @param {boolean} cornered
 * @returns {number}
 * @example burnRate("sun", false) // 2.5
 * @example burnRate("shy", false) // 0
 * @example burnRate("shy", true) // 0.5
 */
export const burnRate = (feeling, cornered) => feeling === "sun" ? BURN.sun : feeling === "scorch" ? BURN.scorch : feeling === "shy" && cornered ? BURN.cornered : 0;

/**
 * Pure function. The way out of the light: the sample with the least fear, or null when nothing beats staying where it is (cornered).
 *
 * @param {Array<{heading: number, cost: number}>} samples - headings (radians) round the vampire and how bad the place that way is (lower is better)
 * @param {number} here - the cost of its own place
 * @param {number} [margin] - how much better the way out must be to be worth leaving for
 * @returns {number|null} the heading
 * @example escapeHeading([{heading: 0, cost: 12}, {heading: 1.5, cost: 3}, {heading: 3, cost: 9}], 12) // 1.5
 * @example escapeHeading([{heading: 0, cost: 12}, {heading: 1.5, cost: 12}], 12) // null
 */
export function escapeHeading(samples, here, margin = 1) {
  let best = null;
  for (const s of samples) if (s.cost <= here - margin && (best === null || s.cost < best.cost)) best = s;
  return best === null ? null : best.heading;
}

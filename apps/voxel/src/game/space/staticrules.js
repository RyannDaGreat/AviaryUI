/**
 * Static electricity on the Moon, as rules. Sunlight knocks electrons off the dust and the bare metal, so a hull on the Moon holds a charge and
 * lets it go in small blue sparks. They are harmless: a flicker and a tick, no damage. The charge is always a little (a hull sparks now and then
 * in plain daylight) and rises with a dust storm, when the dust itself is charged; in a storm the player's own suit sparks as well and the metal hums.
 *
 * Plain data and pure functions (no DOM, no three.js): the runtime (staticfx.js) and the node tests import it.
 *
 * Glossary: charge = how much static there is now, 0..1; bolt = one spark drawn as a short jagged line of bright specks.
 */

/** Charge in plain daylight, with no storm: a hull sparks, rarely. */
export const BASE_CHARGE = 0.25;
/** Sparks per second, in all, near the player at a charge of 1 (the runtime spreads them over the metal in reach). */
export const SPARK_RATE = 2.4;
/** The player's suit starts to spark from this storm level (0..1), and throws this many bits per second at a level of 1. */
export const SUIT_FROM = 0.3, SUIT_RATE = 7;
/** Storm level from which the metal hums, and the seconds between hums (the hum itself lasts about a second). */
export const HUM_FROM = 0.4, HUM_GAP = 5;
/** Blocks around the player in which metal sparks: sideways and up and down, and the share of the spark tries a spaceship takes when one is near. */
export const SPARK_REACH = 12, SPARK_REACH_UP = 6, SPARK_REACH_DOWN = 4, SHIP_REACH = 28, SHIP_SHARE = 0.5;
/** A bolt is made of this many specks (a range), and is this long (blocks, a range). */
export const BOLT_SPECKS = [4, 7], BOLT_LENGTH = [0.35, 0.9];
/** How far (blocks) a speck strays from the straight line of its bolt. */
export const BOLT_JITTER = 0.12;

/**
 * Pure function. The charge for a storm level.
 *
 * @param {number} storm - 0..1 (dustrules.js stormTarget)
 * @returns {number} 0..1
 *
 * @example chargeOf(0) // 0.25
 * @example chargeOf(1) // 1
 */
export const chargeOf = storm => BASE_CHARGE + (1 - BASE_CHARGE) * storm;

/**
 * Pure function. Sparks expected in a frame.
 *
 * @example sparkCount(1, 1) // 2.4
 * @example sparkCount(0.25, 0.5) // 0.3
 */
export const sparkCount = (charge, dt) => SPARK_RATE * charge * dt;

/**
 * Pure function. Bits per second the player's suit throws: none in a calm, rising to SUIT_RATE in the worst storm.
 *
 * @example suitRate(0.1) // 0
 * @example suitRate(1) // 7
 * @example suitRate(0.65) // 3.5
 */
export const suitRate = storm => storm <= SUIT_FROM ? 0 : SUIT_RATE * (storm - SUIT_FROM) / (1 - SUIT_FROM);

/**
 * Pure function. Whether a block is bare metal, which holds a charge (the block's own `sound` says metal: hull plates, iron, rails, lamps).
 *
 * @param {{sound?: string}|undefined} def - a block definition
 * @returns {boolean}
 *
 * @example isMetal({sound: "metal"}) // true
 * @example isMetal({sound: "gravel"}) // false
 * @example isMetal(undefined) // false
 */
export const isMetal = def => def?.sound === "metal";

/**
 * Pure function. The specks of one bolt: a jagged line from a point along a direction.
 *
 * @param {number[]} from - [x, y, z]
 * @param {number[]} dir - unit direction [x, y, z]
 * @param {number} length - blocks
 * @param {number} specks - how many points (2 or more)
 * @param {() => number} rnd - a random source in [0, 1)
 * @returns {number[][]} points [x, y, z], the first at `from`
 *
 * @example boltPoints([0, 0, 0], [0, 1, 0], 1, 3, () => 0.5) // [[0, 0, 0], [0, 0.5, 0], [0, 1, 0]] (no jitter at 0.5)
 * @example boltPoints([1, 2, 3], [1, 0, 0], 0.6, 4, Math.random).length // 4
 */
export function boltPoints(from, dir, length, specks, rnd) {
  return Array.from({length: specks}, (_, i) => {
    const u = specks > 1 ? i / (specks - 1) : 0, wobble = i === 0 ? 0 : BOLT_JITTER;
    return from.map((c, a) => c + dir[a] * length * u + (rnd() - 0.5) * 2 * wobble);
  });
}

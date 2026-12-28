/**
 * Where a lightning bolt lands when lightning rods stand near. Pure functions, no world and no game: `weather/index.js` finds the point a bolt
 * would reach (the tallest thing near the aimed spot, as it always did), and asks here whether a rod takes it instead. With no rod near, nothing
 * here changes anything, so a world with no rods behaves exactly as before.
 *
 * The rule is the "rolling sphere" of real lightning protection: a rod covers every point a sphere of radius SPHERE can touch while it also
 * touches the rod's tip. A tip `h` blocks above a point covers it out to sqrt(h * (2 * SPHERE - h)) blocks sideways; from SPHERE blocks up the
 * reach stays at SPHERE. A tall rod covers a wide round patch; a rod lower than the thing it should guard covers nothing of it.
 */

/** Radius of the protection sphere in blocks (a bolt in the game reaches ground over about this scale; about a block per metre, real rods use 20 to 60 m). */
export const SPHERE = 24;
/** Rods further than this from a point are never looked at (the widest reach there is). */
export const REACH = SPHERE;
/** A storm field: rods within this many blocks of a struck rod may take the following strokes of the same flash (several rods close together, a "lightning field"). */
export const FIELD_RADIUS = 48;
/** Chance a neighbouring rod of a field takes a stroke after the first one (the rest of a flash does not reach every rod). */
export const FIELD_CHANCE = 0.7;
/** Seconds between two strokes of one field: a range, shorter than a flash (a stroke is about 0.5 s long, strokes overlap). */
export const FIELD_GAP = [0.12, 0.45];

/**
 * Pure function. Sideways reach of a rod tip over a point `h` blocks below it.
 *
 * @param {number} h - blocks from the point up to the rod tip (zero or less: the rod is not higher, it covers nothing)
 * @returns {number} blocks
 *
 * @example protectRadius(0) // 0
 * @example protectRadius(3) // sqrt(3 * 45) = 11.62
 * @example protectRadius(12) // sqrt(12 * 36) = 20.78
 * @example protectRadius(40) // 24 (a very tall rod reaches no further than the sphere)
 */
export const protectRadius = h => h <= 0 ? 0 : h >= SPHERE ? SPHERE : Math.sqrt(h * (2 * SPHERE - h));

/**
 * Pure function. Whether a rod covers a point.
 *
 * @param {{x: number, y: number, z: number}} rod - the rod's block; its tip is the top of the block, y + 1
 * @param {number} x @param {number} z - the point (blocks)
 * @param {number} top - height of the thing the bolt would hit there (the top face of the highest block)
 * @returns {boolean}
 *
 * @example covers({x: 0, y: 10, z: 0}, 5, 0, 5) // true (tip at 11 is 6 above the point, reach 15.9, the rod is 4.5 away)
 * @example covers({x: 0, y: 10, z: 0}, 20, 0, 5) // false
 * @example covers({x: 0, y: 10, z: 0}, 0, 0, 40) // false (the thing is higher than the rod)
 */
export const covers = (rod, x, z, top) => rod.y + 1 > top && Math.hypot(rod.x + 0.5 - x, rod.z + 0.5 - z) <= protectRadius(rod.y + 1 - top);

/**
 * Pure function. The rod that takes a bolt headed for a point: among the rods that cover it, the highest tip, then the nearest.
 *
 * @param {Array<{x: number, y: number, z: number}>} rods - the rods near the point
 * @param {number} x @param {number} z - where the bolt would land
 * @param {number} top - top face of what it would hit
 * @returns {object|null} the rod, or null (no rod covers the point: the bolt goes where it always went)
 *
 * @example pickRod([], 0, 0, 5) // null
 * @example pickRod([{x: 3, y: 9, z: 0}, {x: 1, y: 14, z: 0}], 0, 0, 5).y // 14 (the higher tip wins)
 */
export function pickRod(rods, x, z, top) {
  let best = null, bestDist = Infinity;
  for (const r of rods) {
    if (!covers(r, x, z, top)) continue;
    const d = Math.hypot(r.x + 0.5 - x, r.z + 0.5 - z);
    if (!best || r.y > best.y || (r.y === best.y && d < bestDist)) { best = r; bestDist = d; }
  }
  return best;
}

/**
 * Pure function. Where a bolt lands and whether it may start a fire: a rod that covers the point takes it (at the rod tip, no fire); with no rod
 * covering it the bolt lands where it was headed and may start a fire as it always did.
 *
 * @param {{x: number, z: number, top: number}} land - the column the bolt would hit and the top face of what it hits there
 * @param {Array<{x: number, y: number, z: number}>} rods - the rods near the point
 * @returns {{x: number, y: number, z: number, rod: object|null, fire: boolean}} y is the top face of the hit thing
 *
 * @example resolveStrike({x: 5, z: 5, top: 30}, []) // {x: 5, y: 30, z: 5, rod: null, fire: true}
 * @example resolveStrike({x: 5, z: 5, top: 12}, [{x: 7, y: 20, z: 5}]).fire // false (the rod takes it)
 */
export function resolveStrike(land, rods) {
  const rod = pickRod(rods, land.x + 0.5, land.z + 0.5, land.top);
  return rod ? onRod(rod) : {x: land.x, y: land.top, z: land.z, rod: null, fire: true};
}

/**
 * Pure function. A bolt aimed at a rod (a storm picks it): lands on its tip and starts no fire.
 *
 * @param {{x: number, y: number, z: number}} rod
 * @returns {{x: number, y: number, z: number, rod: object, fire: boolean}}
 *
 * @example onRod({x: 1, y: 9, z: 2}) // {x: 1, y: 10, z: 2, rod: {x: 1, y: 9, z: 2}, fire: false}
 */
export const onRod = rod => ({x: rod.x, y: rod.y + 1, z: rod.z, rod, fire: false});

/**
 * Pure function (given the random function). The later strokes of a flash that hit one rod of a field: some of the other rods within FIELD_RADIUS,
 * each after a short delay, in the order of the delays. A single rod has no field.
 *
 * @param {Array<{x: number, y: number, z: number}>} rods - every rod near the first one (the first may be included)
 * @param {{x: number, y: number, z: number}} first - the rod that was struck
 * @param {() => number} rand - random numbers in [0, 1)
 * @returns {Array<{rod: object, delay: number}>} delay in seconds after the first stroke
 *
 * @example fieldStrokes([{x: 0, y: 5, z: 0}], {x: 0, y: 5, z: 0}, Math.random) // []
 * @example fieldStrokes(row, row[0], () => 0).length // row.length - 1 (a fixed 0 always passes the chance)
 */
export function fieldStrokes(rods, first, rand) {
  const out = [];
  let delay = 0;
  for (const rod of rods) {
    if (rod === first || (rod.x === first.x && rod.y === first.y && rod.z === first.z)) continue;
    if (Math.hypot(rod.x - first.x, rod.z - first.z) > FIELD_RADIUS || rand() >= FIELD_CHANCE) continue;
    delay += FIELD_GAP[0] + rand() * (FIELD_GAP[1] - FIELD_GAP[0]);
    out.push({rod, delay});
  }
  return out;
}


/**
 * Moorings of the Glowworm Cave: where a rowboat may lie tied at a pool (deep/biomes/glowworm_cave.js). The spots are a pure function of the seed on a grid of
 * MOORING_CELL blocks; boats/index.js `adoptCave` puts a boat at the first free water near a spot once, when the player is in the cave and the spot's chunks are loaded.
 */
import {hash3, rand01} from "../noise.js";

/** Cell size (blocks) of the mooring grid, the share of cells that hold a spot, and the search for water round a spot: a square of SEARCH_STEPS steps each way, SEARCH_STEP blocks apart. */
export const MOORING_CELL = 64, MOORING_CHANCE = 0.4, SEARCH_STEPS = 4, SEARCH_STEP = 6;
/** A spot gets no boat when another boat lies within this many blocks (one boat to a pool, not a harbour). */
export const MOORING_APART = 96;
/** Hash salt of the mooring cells. */
const SALT_MOORING = 4417;

/**
 * Pure function. The mooring spots of the 3 x 3 cells round a point, as {key, x, z, yaw} (key names the cell, for the list of boats already put out).
 *
 * @param {number} seed @param {number} x @param {number} z - a point (blocks)
 * @returns {{key: string, x: number, z: number, yaw: number}[]}
 * @example mooringSpots(1, 0, 0).every(s => s.key.startsWith("cave:")) // true
 * @example mooringSpots(1, 0, 0).length <= 9 // true
 * @example JSON.stringify(mooringSpots(7, 100, 100)) === JSON.stringify(mooringSpots(7, 100, 100)) // true: the same every time
 */
export function mooringSpots(seed, x, z) {
  const ix0 = Math.floor(x / MOORING_CELL), iz0 = Math.floor(z / MOORING_CELL), out = [];
  for (let iz = iz0 - 1; iz <= iz0 + 1; iz++) for (let ix = ix0 - 1; ix <= ix0 + 1; ix++) {
    const h = hash3(seed + SALT_MOORING, ix, 0, iz), roll = k => rand01(hash3(h, k, 0, 0));
    if (roll(0) >= MOORING_CHANCE) continue;
    out.push({key: `cave:${ix},${iz}`, x: (ix + roll(1)) * MOORING_CELL, z: (iz + roll(2)) * MOORING_CELL, yaw: roll(3) * Math.PI * 2});
  }
  return out;
}

/**
 * Pure function. The height the water of a biome's pool stands at in a lake: the lake's middle plus the pool's `top` (a number; a function top gives the middle).
 *
 * @param {{mid: number, biome: {pool?: {top: number|Function}}}} lake - a biomeAt answer
 * @returns {number}
 * @example waterLevel({mid: -137, biome: {pool: {top: -6}}}) // -143
 * @example waterLevel({mid: -167, biome: {pool: {top: 0}}}) // -167
 * @example waterLevel({mid: -50, biome: {}}) // -50
 */
export const waterLevel = lake => lake.mid + (typeof lake.biome.pool?.top === "number" ? lake.biome.pool.top : 0);

/**
 * Pure function. The points searched for water round a spot, nearest first: a square grid centred on it.
 *
 * @param {{x: number, z: number}} spot
 * @returns {number[][]} [x, z] pairs
 * @example searchPoints({x: 10, z: 20})[0] // [10, 20]
 * @example searchPoints({x: 0, z: 0}).length // 81
 */
export function searchPoints(spot) {
  const out = [];
  for (let dz = -SEARCH_STEPS; dz <= SEARCH_STEPS; dz++) for (let dx = -SEARCH_STEPS; dx <= SEARCH_STEPS; dx++) out.push([spot.x + dx * SEARCH_STEP, spot.z + dz * SEARCH_STEP]);
  return out.sort((a, b) => Math.hypot(a[0] - spot.x, a[1] - spot.z) - Math.hypot(b[0] - spot.x, b[1] - spot.z));
}

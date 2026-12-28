/**
 * Shores for the coastal wild places (lighthouse, stilt huts, tide pools, sea cave, wreck beach, sea stacks). A coastal site is the last land cell before
 * open water, with the quarter turn that faces the water: local -v runs out over the sea and +v is inland (the frame of structures/pier.js, whose `toLocal`
 * is reused). The search walks from an anchor, on land or in the bay, until the ground crosses the sea level.
 */
import {SEA} from "../constants.js";
import {BIOME} from "../biomes.js";
import {STEP, levelTerrain, rotateOffset} from "../structures/kit.js";
import {toLocal} from "../structures/pier.js";
import {boxAround} from "../structures/finds/common.js";

export {toLocal};

/** How far (blocks) the walk from an anchor looks for a shore, rows of open water a site needs seaward, the shore cell's highest ground over the sea (a beach or low bluff, not a cliff). */
const SEARCH = 64, OPEN_WATER = 10, SHORE_TOP = SEA + 5;
/** The land behind the shore cell that is sampled: half width, depth, step between samples, and the most the samples may differ from their median (the yard evens out the rest). */
const LAND_HALF = 8, LAND_DEPTH = 9, LAND_STEP = 4, LAND_RANGE = 5;
/** Blocks over the levelled yard that are cleared (trees, bushes) and the blend back to the natural ground. */
const CLEAR_ABOVE = 14, BLEND = 3;

/** Query. Whether the column at (x, z) is open sea or lake water (its ground under the sea level). */
const isWater = (gen, x, z) => gen.surfaceY(x, z) < SEA;

/** Query. Whether the column is plain usable land: not a bay, an island of the sky, a landmark site, a canyon or a frozen coast. */
const usableLand = (gen, x, z) => {
  const p = gen.profile(x, z);
  return p.biome !== BIOME.BAY && p.biome !== BIOME.FROST && p.canF === 0 && !p.isl && !p.lm;
};

/**
 * Query. The shore on one direction from an anchor: walks `dir` (0 n, 1 e, 2 s, 3 w) until the ground crosses the sea level. From land it stops at the last
 * land cell, facing the way it walked (the water is ahead); from the water it stops at the first land cell, facing back the way it came.
 *
 * @param {object} gen @param {number} x @param {number} z - anchor @param {number} dir
 * @returns {{x: number, z: number, rot: number}|null} the shore cell and the quarter turn that faces the water
 */
function marchToShore(gen, x, z, dir) {
  const [dx, dz] = STEP[dir], fromLand = !isWater(gen, x, z);
  for (let k = 1; k <= SEARCH; k++) {
    const cx = x + dx * k, cz = z + dz * k, wet = isWater(gen, cx, cz);
    if (fromLand && wet) return {x: cx - dx, z: cz - dz, rot: dir};
    if (!fromLand && !wet) return {x: cx, z: cz, rot: (dir + 2) & 3};
  }
  return null;
}

/**
 * Query. Whether a shore suits a place: a beach or low bluff, open water for OPEN_WATER rows ahead, and usable, even land behind. Gives the level of the yard.
 *
 * @param {object} gen @param {{x: number, z: number, rot: number}} at
 * @returns {number|null} the yard level (the median of the land samples, at least one block over the sea), or null
 */
function yardLevel(gen, at) {
  const g = gen.surfaceY(at.x, at.z);
  if (g < SEA || g > SHORE_TOP || !usableLand(gen, at.x, at.z)) return null;
  const [wx, wz] = STEP[at.rot];
  for (let j = 1; j <= OPEN_WATER; j++) if (!isWater(gen, at.x + wx * j, at.z + wz * j)) return null;
  const ys = [];
  for (let v = 1; v <= LAND_DEPTH; v += LAND_STEP) for (let u = -LAND_HALF; u <= LAND_HALF; u += LAND_STEP) {
    const [dx, dz] = rotateOffset(u, v, at.rot);
    if (isWater(gen, at.x + dx, at.z + dz) || !usableLand(gen, at.x + dx, at.z + dz)) return null;
    ys.push(gen.surfaceY(at.x + dx, at.z + dz));
  }
  ys.sort((a, b) => a - b);
  const level = ys[ys.length >> 1];
  return ys[ys.length - 1] - ys[0] <= LAND_RANGE ? Math.max(SEA + 1, level) : null;
}

/**
 * Query. A shore site near an anchor, or null: tries the four directions from a random start (`rnd`) and takes the first shore that suits.
 *
 * @param {object} gen @param {number} x @param {number} z - anchor @param {() => number} rnd - random floats in [0, 1)
 * @returns {{x: number, z: number, L: number, rot: number}|null} the shore cell, the yard level and the quarter turn facing the water
 */
export function shoreSite(gen, x, z, rnd) {
  const start = Math.floor(rnd() * 4);
  for (let i = 0; i < 4; i++) {
    const at = marchToShore(gen, x, z, (start + i) & 3), L = at && yardLevel(gen, at);
    if (L !== null && at) return {...at, L};
  }
  return null;
}

/**
 * Pure function. The part that levels the yard on the land behind a shore cell (local u in -half..half, v in 0..depth, never the water side) to the site's level.
 *
 * @param {{x: number, z: number, L: number, rot: number}} spec - the shore cell, level and facing
 * @param {number} half @param {number} depth @param {number} [blend] - blocks the yard blends back to the natural ground
 * @returns {{rect: number[], draw: Function}}
 * @example shoreYard({x: 0, z: 0, L: 34, rot: 0}, 8, 9).rect // [-12, -12, 12, 12]
 */
export function shoreYard(spec, half, depth, blend = BLEND) {
  const target = (x, z, g) => {
    const [u, v] = toLocal(x - spec.x, z - spec.z, spec.rot);
    if (v < 0) return null;
    const d = Math.hypot(Math.max(Math.abs(u) - half, 0), Math.max(v - depth, 0));
    if (d === 0) return spec.L;
    if (d >= blend) return null;
    const t = d / blend;
    return Math.round(spec.L + (g - spec.L) * t * t * (3 - 2 * t));
  };
  const reach = Math.max(half, depth) + blend;
  return {rect: boxAround(spec.x, spec.z, reach), draw: b => levelTerrain(b, target, CLEAR_ABOVE)};
}

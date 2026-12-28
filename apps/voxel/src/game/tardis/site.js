/**
 * Where the insides of the Tardises are: in the SAME world as the boxes, in a reserved far region (owner msg 255: "it can be in the same world"). Pure numbers, no blocks, so the world
 * workers, the game and the tests all read the same places.
 *
 * Why a far region and not "below the floor" or "high above": the deep band under y 0 is real land with caves and lava that the world generates for every column near the eye, and a column
 * above a box would be loaded and meshed whenever the box is (a whole building of rooms for every box in view). A region far to the east of the home land is loaded only when someone is there
 * or pinned it (world.js `pin`), the terrain generator replaces every column in it (tardis/sites.js: no land, no creatures, no weather, no structures, the deep band solid), and nothing else
 * ever walks there. Mesh vertices keep x and z relative to their column, so far x and z cost no precision (the limit is y, constants.js Y_LIMIT); the region lies inside the World.columnKey reach
 * (|cx| < 32768), which is the hard technical limit on how far east it may be.
 *
 * The region is a GRID x GRID square of blocks of STRIDE x STRIDE. Interior number k has block (k % GRID, floor(k / GRID)); its plan (plan.js, in its own local coordinates) is put at ORIGIN_IN_BLOCK
 * inside it. Local (x, y, z) -> world (origin.x + x, y, origin.z + z); y is the same everywhere (FLOOR 64).
 */
import {CS} from "../constants.js";
import {FLOOR} from "./plan.js";

/** First block of the region (a multiple of CS), and how many interiors fit along one side. GRID is the hard limit on the number of Tardises of one world: 65536. */
export const SITE_X0 = 327680, SITE_Z0 = 327680, GRID = 256;
/** Size in blocks of one interior's block: the plan reaches 63 by 66 blocks with its walls, so 128 leaves a wall of air between neighbours. A multiple of CS. */
export const STRIDE = 128;
/** Where the plan's local (0, 0) lies inside its block: the plan reaches x -48..14 and z -14..51 (gen.js FOOTPRINT), so this puts it in the middle. Multiples of CS, so a world column is one plan column. */
export const ORIGIN_IN_BLOCK = {x: 64, z: 32};
/** The number of interiors the region holds. */
export const SITE_COUNT = GRID * GRID;
if (STRIDE % CS || ORIGIN_IN_BLOCK.x % CS || ORIGIN_IN_BLOCK.z % CS || SITE_X0 % STRIDE || SITE_Z0 % STRIDE) throw new Error("tardis/site: the grid must lie on whole columns");

/**
 * Pure function. The world position of the local (0, 0) of interior k.
 *
 * @param {number} k - 0 .. SITE_COUNT - 1
 * @returns {{x: number, z: number}}
 * @example originOf(0) // {x: 327744, z: 327712}
 * @example originOf(1).x - originOf(0).x // 128
 * @example originOf(GRID).z - originOf(0).z // 128
 */
export function originOf(k) {
  if (!Number.isInteger(k) || k < 0 || k >= SITE_COUNT) throw new Error(`tardis/site: no interior ${k}`);
  return {x: SITE_X0 + (k % GRID) * STRIDE + ORIGIN_IN_BLOCK.x, z: SITE_Z0 + Math.floor(k / GRID) * STRIDE + ORIGIN_IN_BLOCK.z};
}

/**
 * Pure function. The interior whose block holds a world point, or -1 (outside the region).
 *
 * @example interiorAt(327744, 327712) // 0
 * @example interiorAt(327744 + 128, 327712) // 1
 * @example interiorAt(0, 0) // -1
 */
export function interiorAt(x, z) {
  const gx = Math.floor((x - SITE_X0) / STRIDE), gz = Math.floor((z - SITE_Z0) / STRIDE);
  return gx < 0 || gz < 0 || gx >= GRID || gz >= GRID ? -1 : gx + gz * GRID;
}

/** Pure function. A local plan point as a world point, for interior k. @example toWorld(0, [1, 65, 2]) // [327745, 65, 327714] */
export function toWorld(k, [x, y, z]) { const o = originOf(k); return [o.x + x, y, o.z + z]; }
/** Pure function. A world point as a local plan point of interior k. @example toLocal(0, [327745, 65, 327714]) // [1, 65, 2] */
export function toLocal(k, [x, y, z]) { const o = originOf(k); return [x - o.x, y, z - o.z]; }

/**
 * Pure function. Whether a world column is in the region (the terrain generator asks this for every column).
 * @example columnInRegion(20480, 20480) // true
 * @example columnInRegion(0, 0) // false
 */
export const columnInRegion = (cx, cz) => interiorAt(cx * CS, cz * CS) >= 0;

/**
 * Pure function. The slot a box starts its search for an interior at: a hash of its place, so two boxes of two players that both place one in the same unshared world find the same interior. The
 * registry (registry.js) moves on from it when that interior is taken by another box.
 *
 * @param {{x: number, y: number, z: number}} box
 * @returns {number} 0 .. SITE_COUNT - 1
 * @example startSlot({x: 10, y: 64, z: 20}) === startSlot({x: 10, y: 64, z: 20}) // true
 */
export function startSlot({x, y, z}) {
  let h = 2166136261;
  for (const v of [x, y, z]) { h ^= v | 0; h = Math.imul(h, 16777619); h ^= h >>> 15; }
  return (h >>> 0) % SITE_COUNT;
}

/** The floor row of every interior (the plan's FLOOR), for callers that only have this file. */
export {FLOOR};

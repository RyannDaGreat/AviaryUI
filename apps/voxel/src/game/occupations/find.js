/**
 * Finding a gnome's workplace: the block of its trade (a desk, a bed, an oven, an anvil, a fish tank) near its home, and the spot to stand at.
 * A workplace is any such block, generated or built by the player: the search reads the world, nothing is registered. The search is spread
 * over several ticks (a few columns each) so it never costs a frame more than a few thousand block reads.
 */
import {requireFinite} from "../finite.js";
import {blocks} from "../blocks.js";
import {occupationOfBlock} from "./table.js";

/** How far from its home (blocks) a gnome looks for a workplace, and how far above and below its feet. */
export const SEARCH_RADIUS = 14, SEARCH_DOWN = 1, SEARCH_UP = 3; // 3 up: a tower floor is 5 blocks high, the desks one floor up are not this gnome's
/** Columns one search reads per step (each column is SEARCH_DOWN + SEARCH_UP + 1 blocks). */
export const COLUMNS_PER_STEP = 160;
/** Cells round a block, in the order a stand spot is tried: the four sides (toward -z, +z, -x, +x), then the four corners. */
const NEIGHBOURS = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];

/** The occupation of each block id (null for the many blocks that are no workplace), built once. */
let occupationById = null;

/**
 * Query. The occupation whose workplace a block id is (null when none).
 *
 * @param {number} id - block id
 * @returns {string|null}
 */
export function occupationAt(id) {
  occupationById ??= blocks.map(b => (b ? occupationOfBlock(b.furn ?? b.key) : null));
  return occupationById[id] ?? null;
}

/**
 * Pure function. A new search around (x, y, z): the box to read and where it stands.
 *
 * @param {number} x @param {number} y @param {number} z - feet of the gnome (blocks)
 * @returns {{x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, x: number, z: number, found: object[]}}
 *
 * @example const s = newSearch(10.5, 64, 20.5); [s.x0, s.x1, s.y0, s.y1] // [-4, 24, 63, 67]
 */
export function newSearch(x, y, z) {
  requireFinite("newSearch", x, y, z); // an Infinity y makes the scan `for (y = y0; y <= y1; y++)` stay at Infinity for ever
  const cx = Math.floor(x), cz = Math.floor(z), cy = Math.floor(y);
  return {x0: cx - SEARCH_RADIUS, z0: cz - SEARCH_RADIUS, x1: cx + SEARCH_RADIUS, z1: cz + SEARCH_RADIUS, y0: cy - SEARCH_DOWN, y1: cy + SEARCH_UP, x: cx - SEARCH_RADIUS, z: cz - SEARCH_RADIUS, found: []};
}

/**
 * Command. Reads the next columns of a search and adds the workplace blocks it meets to `search.found` ({x, y, z, id, occ}). Returns whether the search is done.
 *
 * @param {object} search - from newSearch
 * @param {(x: number, y: number, z: number) => number} getBlock - the world's block lookup (-1 for an unloaded cell)
 * @param {number} [columns] - columns to read this step
 * @returns {boolean}
 *
 * @example
 *   const world = {getBlock: (x, y, z) => (x === 12 && y === 64 && z === 20 ? DESK : 0)};
 *   const s = newSearch(10, 64, 20); while (!stepSearch(s, world.getBlock)) {}
 *   s.found.length // 1 (the desk)
 */
export function stepSearch(search, getBlock, columns = COLUMNS_PER_STEP) {
  for (let n = 0; n < columns; n++) {
    if (search.z > search.z1) return true;
    for (let y = search.y0; y <= search.y1; y++) {
      const id = getBlock(search.x, y, search.z), occ = id > 0 ? occupationAt(id) : null;
      if (occ) search.found.push({x: search.x, y, z: search.z, id, occ});
    }
    if (++search.x > search.x1) { search.x = search.x0; search.z++; }
  }
  return search.z > search.z1;
}

/**
 * Query. Where a gnome stands to use a block: a neighbouring cell with air at the feet and at the head and a solid block under it
 * (so never inside a chair or a cabinet). Null when the block has no such neighbour.
 *
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {{x: number, y: number, z: number}} at - the workplace block
 * @param {number} [prefer] - index into the neighbour order to try first (spreads gnomes over the sides)
 * @returns {{x: number, z: number, y: number, face: number}|null} x, z the cell centre; face the yaw that looks at the block (yaw 0 faces -z)
 *
 * @example
 *   const air = {getBlock: (x, y, z) => (y === 63 ? 1 : 0)}; // a floor of stone under air
 *   standSpot(air.getBlock, {x: 5, y: 64, z: 5})?.x // 5.5 (the first neighbour: toward -z)
 */
export function standSpot(getBlock, at, prefer = 0) {
  for (let i = 0; i < NEIGHBOURS.length; i++) {
    const [dx, dz] = NEIGHBOURS[(i + prefer) % NEIGHBOURS.length], x = at.x + dx, z = at.z + dz;
    if (getBlock(x, at.y, z) !== 0 || getBlock(x, at.y + 1, z) !== 0 || getBlock(x, at.y - 1, z) <= 0) continue;
    return {x: x + 0.5, z: z + 0.5, y: at.y, face: Math.atan2(dx, dz)};
  }
  return null;
}

/** Cells of a straight walk are checked at this many steps per block (a diagonal crosses at most two cells per block). */
const WALK_STEPS_PER_BLOCK = 2;

/**
 * Query. Whether a straight walk from (x0, z0) to (x1, z1) at standing height `y` is free: air at the feet and the head all the way
 * (gnomes do not find paths: a wall or a closed door between a gnome and its workplace makes the workplace no use to it).
 *
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {number} x0 @param {number} z0 @param {number} x1 @param {number} z1 - cell centres (blocks)
 * @param {number} y - feet level
 * @returns {boolean}
 *
 * @example clearWalk(() => 0, 0, 0, 10, 4, 64) // true (all air)
 * @example clearWalk((x, y) => (x === 5 && y === 64 ? 1 : 0), 0.5, 0.5, 10.5, 0.5, 64) // false (a block at x 5)
 */
export function clearWalk(getBlock, x0, z0, x1, z1, y) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) * WALK_STEPS_PER_BLOCK));
  for (let i = 0; i <= n; i++) {
    const x = Math.floor(x0 + (x1 - x0) * i / n), z = Math.floor(z0 + (z1 - z0) * i / n);
    if (getBlock(x, y, z) !== 0 || getBlock(x, y + 1, z) !== 0) return false;
  }
  return true;
}

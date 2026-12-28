/**
 * Where a new world's player stands: the search for open ground around a requested spot. Used by the game when a start gives no height
 * (`Game.settleOnGround`) and by the demo checker (tests/demos_node.mjs), so both agree.
 *
 * The search prefers safe footing: flat-ish ground away from any cliff edge, with an open view. Only where no such spot is in reach (a mountain
 * side, a dense wood) does it take open ground that is not flat, and then any surface cell.
 */
import {blocks} from "./blocks.js";
import {BIOME} from "./biomes.js";
import {SEA} from "./constants.js";
import {AHEAD, MAX_STEP_DOWN} from "./startcheck.js";

/** The rough start search (findSpawnSpot): rings around the world origin every SPAWN_STEP blocks out to SPAWN_SEARCH, points SPAWN_STEP apart on each ring. The reach bounds the cost of a world with no safe land near the origin (it then takes the first dry land, as before). */
export const SPAWN_SEARCH = 400, SPAWN_STEP = 4;
/** A start stands below this height (blocks): not on a peak. Height where the player waits when the search finds no land at all. */
const SPAWN_MAX_Y = 70, SKY_START = 80;

/** How far (blocks) the search looks for open ground around the requested spot. */
export const SETTLE_RADIUS = 24;
/** A start spot is open when no solid block stands this far around it, this high (so the first view is not a tree trunk). It is searched with an open view (3 blocks clear all round), then with just standing room (1): dense woods have no open view within reach. */
export const CLEAR_RADII = [3, 1], CLEAR_HEIGHT = 4;
/**
 * Safe footing: within FLAT_RADIUS blocks the ground is at most FLAT_STEP above or below the spot (flat-ish), and within EDGE_RADIUS blocks
 * no ground lies more than MAX_STEP_DOWN below it (startcheck.js: the safe step down of every start, checked AHEAD blocks ahead), so no first steps lead off a cliff.
 */
export const FLAT_RADIUS = 2, FLAT_STEP = 1, EDGE_RADIUS = AHEAD;
/** How far below a spot the ground of a neighbouring column is looked for; deeper ground counts as a drop of this much (a cliff either way). */
const DROP_SEARCH = 32;
/**
 * The passes of the search, best first: footing "flat" (flat-ish and away from a cliff edge), then "edge" (away from a cliff edge, a slope is
 * fine), then "any", each with an open view and then with standing room. Every pass spirals out from the requested spot. The reach of the
 * search (SETTLE_RADIUS + EDGE_RADIUS = 30 blocks) stays within two columns of the spot's column, which the game loads before it starts
 * (game.js LOAD_RADIUS = 2), so waiting for those columns always ends.
 */
const PASSES = ["flat", "edge", "any"].flatMap(footing => CLEAR_RADII.map(clear => ({clear, footing})));

/**
 * Query. Whether nothing solid stands within `radius` blocks of a standing spot, at body height (so the view is open).
 *
 * @param {{getBlock: Function}} world
 * @param {number} x @param {number} y - the feet cell @param {number} z
 * @param {number} radius - blocks kept clear on every side
 * @returns {boolean}
 */
export function openAround(world, x, y, z, radius) {
  for (let dy = 0; dy < CLEAR_HEIGHT; dy++) for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) {
    const id = world.getBlock(x + dx, y + dy, z + dz);
    if (id > 0 && blocks[id].solid) return false;
  }
  return true;
}

/**
 * Query. The highest solid or liquid cell of a column at or below `fromY`, within DROP_SEARCH blocks; -Infinity when there is none.
 *
 * @param {{getBlock: Function}} world
 * @param {number} x @param {number} fromY @param {number} z
 * @returns {number}
 */
export function groundAtOrBelow(world, x, fromY, z) {
  for (let y = fromY; y >= fromY - DROP_SEARCH; y--) { const b = blocks[world.getBlock(x, y, z)]; if (b && (b.solid || b.liquid)) return y; }
  return -Infinity;
}

/**
 * Pure function (when `groundAt` is). Whether ground at height y is safe footing: no drop deeper than MAX_STEP_DOWN within EDGE_RADIUS (not
 * at a cliff edge) and, when `flat`, the ground within FLAT_RADIUS at most FLAT_STEP higher or lower (flat-ish).
 *
 * @param {number} y - height of the ground cell (the feet stand on top of it)
 * @param {(dx: number, dz: number) => number} groundAt - height of the ground of the column at an offset from the cell
 * @param {boolean} [flat] - also ask for flat-ish ground
 * @returns {boolean}
 *
 * @example isSafeFooting(40, () => 40) // true (a flat field)
 * @example isSafeFooting(40, (dx, dz) => (dx === 4 ? 30 : 40)) // false (a 10 block drop 4 blocks east: a cliff edge)
 * @example isSafeFooting(40, (dx, dz) => (dx >= 3 ? 41 : 40)) // true (a one-block bank 3 blocks east)
 * @example isSafeFooting(40, (dx, dz) => (dx === 1 ? 44 : 40), false) // true (a wall beside it is not a drop; with flat it is false)
 */
export function isSafeFooting(y, groundAt, flat = true) {
  for (let dz = -EDGE_RADIUS; dz <= EDGE_RADIUS; dz++) for (let dx = -EDGE_RADIUS; dx <= EDGE_RADIUS; dx++) {
    const near = flat && Math.max(Math.abs(dx), Math.abs(dz)) <= FLAT_RADIUS, ground = groundAt(dx, dz);
    if (y - ground > MAX_STEP_DOWN || (near && Math.abs(y - ground) > FLAT_STEP)) return false;
  }
  return true;
}

/**
 * Query. Whether a ground cell of a loaded world is safe footing (isSafeFooting on the blocks: trees, structures and water count).
 *
 * @param {{getBlock: Function}} world
 * @param {number} x @param {number} y - the ground cell @param {number} z
 * @param {boolean} [flat] - also ask for flat-ish ground
 * @returns {boolean}
 */
export const safeFooting = (world, x, y, z, flat = true) => isSafeFooting(y, (dx, dz) => groundAtOrBelow(world, x + dx, y + FLAT_STEP + 1, z + dz), flat);

/**
 * Query (reads the terrain generator, caches surface heights for the call). The rough start of a new world, before any column exists: spiral
 * out from the world origin for dry land (above the sea, below SPAWN_MAX_Y, not a bay) with safe footing on the bare terrain (isSafeFooting on
 * `surfaceY`), so the start is not a cliff top or a peak. Without such a cell in reach, the first dry land cell; without any, the sky over the
 * origin. Trees and structures are not known yet: `findOpenGround` settles the feet once the columns are there.
 *
 * @param {{surfaceY: Function, biomeAt: Function}} terrain
 * @returns {number[]} [x, y, z] of the feet (y is a guess until the column loads)
 */
export function findSpawnSpot(terrain) {
  const heights = new Map(), surface = (x, z) => {
    const key = `${x},${z}`;
    if (!heights.has(key)) heights.set(key, terrain.surfaceY(x, z));
    return heights.get(key);
  };
  let firstLand = null;
  for (let r = 0; r <= SPAWN_SEARCH; r += SPAWN_STEP) {
    const points = Math.max(1, Math.round(2 * Math.PI * r / SPAWN_STEP));
    for (let k = 0; k < points; k++) {
      const a = (k / points) * 2 * Math.PI, x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r), y = surface(x, z);
      if (y <= SEA || y >= SPAWN_MAX_Y || terrain.biomeAt(x, z) === BIOME.BAY) continue;
      firstLand ??= [x + 0.5, y + 1, z + 0.5];
      if (isSafeFooting(y, (dx, dz) => surface(x + dx, z + dz))) return [x + 0.5, y + 1, z + 0.5];
    }
  }
  return firstLand ?? [0.5, SKY_START, 0.5];
}

/**
 * Query. The feet position on open ground nearest to (x0, z0): spiral outward for a cell where the highest solid block is the terrain surface
 * itself, or a snow layer on it (not a roof or a tree; flowers, grass tufts, pebbles and thin snow on top do not count), and not a liquid, in
 * the order of PASSES (flat ground, then away from an edge, then any; an open view before standing room). Without any of them
 * it takes the first surface cell found, and with none the top of the column at (x0, z0).
 *
 * @param {{column: Function, getBlock: Function, topY: Function, terrain: {surfaceY: Function}}} world - `column(cx, cz)` is undefined or `.ready` false while the column loads
 * @param {number} x0 @param {number} z0 - integer cell of the requested spot
 * @returns {number[]|null} [x, y, z] of the feet (cell centre, one block above the ground), or null while a column within reach of the search is still loading
 */
export function findOpenGround(world, x0, z0) {
  const reach = SETTLE_RADIUS + EDGE_RADIUS;
  for (let cz = (z0 - reach) >> 4; cz <= (z0 + reach) >> 4; cz++) for (let cx = (x0 - reach) >> 4; cx <= (x0 + reach) >> 4; cx++) {
    const col = world.column(cx, cz);
    if (!col || !col.ready) return null;
  }
  const t = world.terrain;
  let fallback = null;
  for (const {clear, footing} of PASSES) for (let r = 0; r <= SETTLE_RADIUS; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    const x = x0 + dx, z = z0 + dz, surface = t.surfaceY(x, z), y = groundAtOrBelow(world, x, world.topY(x, z), z), def = blocks[world.getBlock(x, y, z)];
    if (def?.liquid || !(y === surface || (y === surface + 1 && def.shape === "layer"))) continue;
    fallback ??= [x, y, z];
    if (openAround(world, x, y + 1, z, clear) && (footing === "any" || safeFooting(world, x, y, z, footing === "flat"))) return [x + 0.5, y + 1, z + 0.5];
  }
  if (fallback) return [fallback[0] + 0.5, fallback[1] + 1, fallback[2] + 0.5];
  return [x0 + 0.5, world.topY(x0, z0) + 1, z0 + 0.5];
}

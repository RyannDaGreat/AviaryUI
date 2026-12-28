/**
 * Ship hulls for Low Tide: the wrecked ferry at the start and the wrecks of the Wreckfields. One hull shape, clipped to the column being
 * generated (ages/kit.js), so the same code draws every column of a ship.
 *
 * A hull runs along x or z from its stern (u = 0) to its bow (u = length). Across it (v) the half width narrows toward the bow and toward
 * the keel; `lean` slides each layer sideways (a ship settled on its side in the mud). Shell, a deck, an empty inside; holes where
 * plates have rusted through.
 */
import {hash3, rand01} from "../../noise.js";

/** Bow taper: the last share of the length narrows to a point. */
const BOW_SHARE = 0.25;
/** Keel rounding: the bottom layers narrow by this many blocks per layer. */
const KEEL_STEP = 1.5, KEEL_LAYERS = 3;

/**
 * Pure function. Half width of a hull at a point along it and a layer above its keel.
 *
 * @param {{length: number, beam: number}} hull
 * @param {number} u - blocks from the stern
 * @param {number} k - layers above the keel (0 = keel)
 * @returns {number} half width in blocks (0 or less: nothing here)
 * @example halfWidth({length: 40, beam: 12}, 10, 5) // 6
 * @example halfWidth({length: 40, beam: 12}, 40, 5) // 0
 * @example halfWidth({length: 40, beam: 12}, 10, 0) // 1.5
 */
export function halfWidth(hull, u, k) {
  if (u < 0 || u > hull.length) return 0;
  const bow = hull.length * (1 - BOW_SHARE), taper = u > bow ? 1 - (u - bow) / (hull.length - bow) : 1;
  const keel = k < KEEL_LAYERS ? (KEEL_LAYERS - k) * KEEL_STEP : 0;
  return Math.max(0, hull.beam / 2 * taper - keel);
}

/**
 * Pure function. The hull frame of a world cell: u from the stern along the ship, v across it, k layers above the keel.
 * @param {{x: number, z: number, dir: "x"|"z", keel: number}} hull - stern centre and the axis it runs along
 * @example hullFrame({x: 10, z: 5, dir: "x", keel: 30}, 14, 33, 6) // {u: 4, v: 1, k: 3}
 */
export const hullFrame = (hull, x, y, z) => hull.dir === "x" ? {u: x - hull.x, v: z - hull.z, k: y - hull.keel} : {u: z - hull.z, v: hull.x - x, k: y - hull.keel};

/**
 * Pure function. The world cell of a hull frame point (the inverse of hullFrame).
 * @example hullCell({x: 10, z: 5, dir: "x", keel: 30}, 4, 3, 1) // [14, 33, 6]
 */
export const hullCell = (hull, u, k, v) => hull.dir === "x" ? [hull.x + u, hull.keel + k, hull.z + v] : [hull.x - v, hull.keel + k, hull.z + u];

/**
 * Command. Fills the inside of a hull (inside its shell) over a range of layers: the sand in its bottom, a floor.
 *
 * @param {object} c - ages/kit.js column
 * @param {object} hull - as drawHull
 * @param {number} k0 @param {number} k1 - first and last layer above the keel
 * @param {number} id - block id
 */
export function fillInside(c, hull, k0, k1, id) {
  for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) for (let k = k0; k <= k1; k++) {
    const f = hullFrame(hull, x, hull.keel + k, z), w = halfWidth(hull, f.u, k) - 1;
    if (f.u >= 1 && w > 0 && Math.abs(f.v - hull.lean * k) <= w && halfWidth(hull, f.u + 1, k) >= Math.abs(f.v - hull.lean * k)) c.set(x, hull.keel + k, z, id);
  }
}

/**
 * Command. Draws a hull into a column: shell plates, deck, hollow inside, rust holes.
 *
 * @param {object} c - ages/kit.js column
 * @param {{x: number, z: number, dir: "x"|"z", keel: number, length: number, beam: number, height: number, lean: number,
 *   shell: number, deck: number, holes: number, seed: number}} hull - `shell`/`deck` block ids; `holes` share of shell cells rusted open; `lean` blocks of sideways slide per layer
 */
export function drawHull(c, hull) {
  const reach = hull.beam / 2 + Math.abs(hull.lean) * hull.height + 1;
  const ends = [hullCell(hull, -1, 0, -reach), hullCell(hull, hull.length + 1, 0, reach)];
  const x0 = Math.min(ends[0][0], ends[1][0]), x1 = Math.max(ends[0][0], ends[1][0]), z0 = Math.min(ends[0][2], ends[1][2]), z1 = Math.max(ends[0][2], ends[1][2]);
  if (!c.hits(x0, z0, x1, z1)) return;
  for (let z = Math.max(z0, c.z0); z <= Math.min(z1, c.z1); z++) for (let x = Math.max(x0, c.x0); x <= Math.min(x1, c.x1); x++) {
    for (let k = 0; k <= hull.height; k++) {
      const f = hullFrame(hull, x, hull.keel + k, z), w = halfWidth(hull, f.u, k), v = Math.abs(f.v - hull.lean * k);
      if (w <= 0 || v > w) continue;
      const y = hull.keel + k, edge = v > w - 1 || k === 0 || f.u < 1 || halfWidth(hull, f.u + 1, k) < v;
      if (k === hull.height) c.set(x, y, z, hull.deck);
      else if (edge) c.set(x, y, z, rand01(hash3(hull.seed, x, y, z)) < hull.holes ? 0 : hull.shell);
      else c.set(x, y, z, 0);
    }
  }
}

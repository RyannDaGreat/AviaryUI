/**
 * Hexagon columns: the ground of Amateria is a field of basalt hexagons (flat-top, like a causeway), each with its own height. Pure maths
 * on a hexagon grid: which cell a point is in, how near it is to the cell's edge, and the height of the cell.
 */
import {hash3, rand01} from "../../noise.js";

/** Circumradius of a hexagon (blocks): the corner to the middle. Radius 3.6 puts about 6 cells across a column. */
export const HEX_SIZE = 3.6;
const SQRT3 = Math.sqrt(3);
/** Distance from a hexagon's middle to the middle of an edge. */
const INRADIUS = HEX_SIZE * SQRT3 / 2;
/** A cell whose distance to the edge is below this (blocks) is part of the seam (the dark outline between two columns). */
export const SEAM = 0.62;

/**
 * Pure function. The hexagon a point lies in: axial cell (q, r) and the middle of the cell.
 *
 * @param {number} x - world x (block, may be fractional)
 * @param {number} z - world z
 * @returns {{q: number, r: number, cx: number, cz: number}}
 * @example hexCell(0, 0) // {q: 0, r: 0, cx: 0, cz: 0}
 * @example hexCell(HEX_SIZE * 1.5, INRADIUS).q // 1
 */
export function hexCell(x, z) {
  const fq = (2 / 3 * x) / HEX_SIZE, fr = (-1 / 3 * x + SQRT3 / 3 * z) / HEX_SIZE;
  let q = Math.round(fq), r = Math.round(fr);
  const s = Math.round(-fq - fr), dq = Math.abs(q - fq), dr = Math.abs(r - fr), ds = Math.abs(s - (-fq - fr));
  if (dq > dr && dq > ds) q = -r - s; else if (dr > ds) r = -q - s;
  return {q, r, cx: HEX_SIZE * 1.5 * q, cz: HEX_SIZE * SQRT3 * (r + q / 2)};
}

/**
 * Pure function. How far inside its hexagon a point lies: the distance to the nearest edge, in blocks (0 on an edge).
 *
 * @param {number} x @param {number} z - world position
 * @returns {number}
 * @example edgeDistance(0, 0) // 3.117 (the inradius: the middle of a cell)
 */
export function edgeDistance(x, z) {
  const {cx, cz} = hexCell(x, z), dx = x - cx, dz = z - cz;
  return INRADIUS - Math.max(Math.abs(dz), Math.abs(dx * SQRT3 / 2 + dz / 2), Math.abs(-dx * SQRT3 / 2 + dz / 2));
}

/**
 * Pure function. A stable number in 0..1 for a cell and a seed (its own height roll).
 *
 * @example cellRoll(7, 2, -3) === cellRoll(7, 2, -3) // true
 */
export const cellRoll = (seed, q, r) => rand01(hash3(seed, q, 0, r));

/**
 * Pure function. The top block y of the island's hexagon at a point, or -1 outside the island. Cells step down in terraces away from
 * the middle and each has a roll of 0..2 blocks on top of that; inside `plateau` of the middle the ground is flat at `deck`; past the
 * rim a few single columns stand as stepping stones just over the sea.
 *
 * @param {number} seed - the world's integer seed
 * @param {{x: number, z: number, r: number, plateau: number}} isle - the island
 * @param {number} x @param {number} z - world position
 * @param {number} deck - the flat height (block y of the top)
 * @param {number} sea - the sea's top water block
 * @returns {number}
 * @example islandTop(1, {x: 0, z: 0, r: 46, plateau: 15}, 0, 0, 45, 36) // 45
 * @example islandTop(1, {x: 0, z: 0, r: 46, plateau: 15}, 300, 0, 45, 36) // -1
 */
export function islandTop(seed, isle, x, z, deck, sea) {
  const dx = x - isle.x, dz = z - isle.z, d = Math.hypot(dx, dz);
  if (d <= isle.plateau) return deck;
  const a = Math.atan2(dz, dx), rim = isle.r * (1 + 0.07 * Math.sin(a * 3 + seed % 7) + 0.04 * Math.sin(a * 5 + seed % 5));
  const cell = hexCell(x, z), roll = cellRoll(seed, cell.q, cell.r), dc = Math.hypot(cell.cx - isle.x, cell.cz - isle.z);
  if (dc <= rim) {
    const terrace = Math.floor(Math.max(0, dc - isle.plateau) / 6), top = deck - terrace - Math.floor(roll * 3);
    return Math.max(top, sea + 1);
  }
  return dc <= rim + 14 && roll > 0.8 ? sea + 1 + (roll > 0.93 ? 1 : 0) : -1;
}

/**
 * Pure function. Whether a point is on a seam (the outline between two hexagon columns).
 * @example isSeam(0, 0) // false
 */
export const isSeam = (x, z) => edgeDistance(x, z) < SEAM;

/**
 * Shapes of Kilnglass shared by its generator and its machine: where the lens's bright spot falls for each heading, the pointer on the
 * roof that shows the heading, and the cells the poured glass fills, column by column. All pure.
 */
import {KILN, KILN_TEMPLE, KILN_RING, KILN_FURNACE, KILN_BRIDGE} from "../placeLayouts.js";

/** Headings of the lens: eight, clockwise from north. Cells of the pointer on the roof beyond the lens. */
export const HEADINGS = 8;
const POINTER = 3;

/**
 * Pure function. Unit step [dx, dz] of a heading, rounded to the grid (diagonals are [1, -1] etc.).
 *
 * @example headingStep(0) // [0, -1]
 * @example headingStep(3) // [1, 1]
 */
export function headingStep(h) {
  const a = h * Math.PI * 2 / HEADINGS;
  return [Math.round(Math.sin(a)), Math.round(-Math.cos(a))];
}

/**
 * Pure function. Where the bright spot falls for a heading: on the ring round the temple, at the ground's top block.
 *
 * @example spotCell(1) // [10, 45, -10]
 * @example spotCell(4) // [0, 45, 14]
 */
export function spotCell(h) {
  const a = h * Math.PI * 2 / HEADINGS;
  return [Math.round(Math.sin(a) * KILN_RING.r) + 0, KILN.top, Math.round(-Math.cos(a) * KILN_RING.r) + 0]; // "+ 0" turns -0 into 0
}

/**
 * Pure function. The brass pointer on the roof: POINTER cells from the lens toward the heading, at the lens height.
 *
 * @example pointerCells(2) // [[1, 54, 0], [2, 54, 0], [3, 54, 0]]
 */
export function pointerCells(h) {
  const [lx, ly, lz] = KILN_TEMPLE.lens, [dx, dz] = headingStep(h), out = [];
  for (let k = 1; k <= POINTER; k++) out.push([lx + dx * k, ly, lz + dz * k]);
  return out;
}

/**
 * Pure function. The pour in order: one column of cells per step, first along the channel from the kiln (one wide), then across the gorge
 * (three wide). Each cell is at the bridge's top height.
 *
 * @returns {number[][][]} columns of [x, y, z] cells
 *
 * @example pourColumns()[0] // [[14, 45, -10]]
 * @example pourColumns().at(-1).length // 3
 */
export function pourColumns() {
  const out = [], y = KILN.top, c = KILN_FURNACE.channel, b = KILN_BRIDGE;
  for (let x = c.x0; x < b.x0; x++) out.push([[x, y, c.z]]);
  for (let x = b.x0; x <= b.x1; x++) { const col = []; for (let dz = -b.half; dz <= b.half; dz++) col.push([x, y, b.z + dz]); out.push(col); }
  return out;
}

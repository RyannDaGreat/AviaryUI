/**
 * Block geometry of the cell rail pieces: the one quad the mesher draws, quarter turns of boxes and tiles. Pure functions.
 */
import {RAIL_Y} from "./pieces.js";

/** Tile corners (u, v) in clockwise order from the north-west corner: v grows toward the south. */
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
/** Cell corners (x, z) in the same order: north-west, north-east, south-east, south-west. */
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]];

/**
 * Pure function. A box (16ths, [x0, y0, z0, x1, y1, z1]) turned by `k` quarter turns clockwise seen from above (north to east).
 *
 * @example turnBox([0, 0, 0, 16, 5, 6], 1) // [10, 0, 0, 16, 5, 16]
 */
export function turnBox(box, k) {
  let [x0, y0, z0, x1, y1, z1] = box;
  for (let i = 0; i < ((k % 4) + 4) % 4; i++) [x0, z0, x1, z1] = [16 - z1, x0, 16 - z0, x1];
  return [x0, y0, z0, x1, y1, z1];
}

/**
 * Pure function. The quad of a rail block: four corners [x, y, z] inside the cell (0..1) and four uv pairs. The tile is turned `rot`
 * quarter turns clockwise; a slope rises toward direction `hi` (0 north, 1 east, ...) by one block.
 *
 * @param {number} rot - quarter turns of the tile
 * @param {number|undefined} hi - high end of a slope
 * @returns {{pts: number[][], uvs: number[][]}}
 *
 * @example railQuad(0).pts[0] // [0, 0.125, 0]
 * @example railQuad(0, 0).pts.map(p => p[1]) // [1.125, 1.125, 0.125, 0.125] (north edge is the high one)
 */
export function railQuad(rot, hi) {
  const rise = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const pts = CORNERS.map(([x, z]) => {
    const along = hi === undefined ? 0 : ((x - 0.5) * rise[hi][0] + (z - 0.5) * rise[hi][1]) + 0.5; // 0 at the low edge, 1 at the high edge
    return [x, RAIL_Y + along, z];
  });
  const uvs = CORNERS.map((_, i) => UV[(((i - rot) % 4) + 4) % 4]);
  return {pts, uvs};
}

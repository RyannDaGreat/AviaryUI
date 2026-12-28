/**
 * Giant glowing fungus of the Glowcap Deep: much taller than the Moonspore Fen's mushroom trees (biomes2/worldgen.js mushroomTree, which the
 * forest also uses for its middle storey). Same palette: glow stem, a cap of blue, violet or pink glowcap block, glowing gills under it.
 */
import {ID} from "../blocks.js";

/** Stem heights (blocks) of a giant, the share of the stem that is thick (a plus of five stems), and the cap radius range (blocks). */
export const GIANT_HEIGHT = [10, 24], THICK_SHARE = 0.45, CAP_RADIUS = [4, 7];
/** The tallest a giant stands over its foot: the tallest stem plus three cap layers. */
export const GIANT_REACH_UP = GIANT_HEIGHT[1] + 3;
/** Cap colours. */
const CAPS = [ID.lumcap_blue, ID.lumcap_violet, ID.lumcap_pink];
/** Steps to the four neighbours of the stem. */
const PLUS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Pure function. Whether (dx, dz) lies inside a cap disc of radius R (a little fuller than a circle, so small discs are not diamonds).
 *
 * @example inDisc(3, 0, 3) // true @example inDisc(3, 3, 3) // false
 */
export const inDisc = (dx, dz, R) => dx * dx + dz * dz <= R * R + R * 0.4;

/**
 * Pure function of the rolls. Cells `[dx, dy, dz, id, leaf]` of a giant with its foot at (0, 0, 0): a stem of `height` blocks (thick at the
 * base), a domed cap of three layers, and gills under the cap. `leaf` cells only go into air.
 *
 * @param {number} height - stem height in blocks @param {number} capIndex - 0 blue, 1 violet, 2 pink
 * @returns {Array<Array>} cells; the widest reach is CAP_RADIUS[1] blocks
 * @example giantFungus(12, 0).some(([dx, dy, dz, id]) => dy === 12 && id === ID.lumcap_blue) // true
 * @example giantFungus(12, 1).every(([dx, , dz]) => Math.abs(dx) <= 7 && Math.abs(dz) <= 7) // true
 */
export function giantFungus(height, capIndex) {
  const cells = [], cap = CAPS[capIndex % CAPS.length], R = Math.min(CAP_RADIUS[1], CAP_RADIUS[0] + Math.floor(height / 7));
  for (let y = 0; y < height; y++) {
    cells.push([0, y, 0, ID.lumstem, false]);
    if (y < height * THICK_SHARE) for (const [dx, dz] of PLUS) cells.push([dx, y, dz, ID.lumstem, false]);
  }
  [R, R - 1, R - 3].forEach((r, layer) => {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (inDisc(dx, dz, r)) cells.push([dx, height + layer, dz, cap, true]);
  });
  for (let dz = -(R - 1); dz <= R - 1; dz++) for (let dx = -(R - 1); dx <= R - 1; dx++) if ((dx || dz) && inDisc(dx, dz, R - 1)) cells.push([dx, height - 1, dz, ID.lumgill, true]);
  return cells;
}

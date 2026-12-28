/**
 * What a set piece built of voxels needs (the ruins of the Ash Dunes, the battlefield of the Ash Plains): a voxel set in the piece's own frame, and its columns turned by quarter turns,
 * so a chunk column asks "what part of this piece stands at my cell?" and writes only that (every write a pure function of the seed and the cell: slab independent).
 */
import {packUV} from "./fossil_bones.js";

/**
 * Pure function. A set of voxels by (x, y, z) in a piece's frame: x across, z along, y up from the first air cell over the floor. A `key` of null is an air hole. Negative y is dropped.
 *
 * @returns {{cells: Map, set: Function, box: Function}}
 * @example (() => { const v = voxels(); v.box(0, 0, 0, 1, 1, 0, "a"); return v.cells.size })() // 4
 */
export const voxels = () => {
  const cells = new Map();
  return {
    cells,
    set(x, y, z, key) { if (y >= 0) cells.set(`${x},${y},${z}`, [x, y, z, key]); },
    box(x0, y0, z0, x1, y1, z1, key) { for (let y = y0; y <= y1; y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.set(x, y, z, key); },
  };
};

/** Pure function. A small stable number from a cell, for jagged tops of broken things. @example jag(1, 2) === jag(1, 2) // true */
export const jag = (x, z) => (Math.imul(x + 99, 73856093) ^ Math.imul(z + 99, 19349663)) >>> 0;

/**
 * Pure function. The columns of a voxel set turned `rot` quarter turns about its middle: a map from packUV(x, z) to [y, key, y, key, ...].
 *
 * @param {{cells: Map}} v @param {number} rot - 0 to 3
 * @example (() => { const v = voxels(); v.set(2, 5, 0, "a"); return columnsOfVoxels(v, 1).get(packUV(0, 2)) })() // [5, "a"]
 */
export function columnsOfVoxels(v, rot) {
  const cols = new Map();
  for (const [x0, y, z0, key] of v.cells.values()) {
    let x = x0, z = z0;
    for (let r = 0; r < rot; r++) [x, z] = [-z, x];
    const k = packUV(x, z);
    if (!cols.has(k)) cols.set(k, []);
    cols.get(k).push(y, key);
  }
  return cols;
}

/** Pure function. The `at(x, z)` accessor over a columns map. */
export const columnReader = cols => ({at: (x, z) => cols.get(packUV(x, z))});

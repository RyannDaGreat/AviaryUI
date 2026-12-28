/**
 * The column mask of far terrain: which chunk columns around the camera show their real chunk, so far land must not be drawn there.
 * One byte per column: 0 = far land, 255 = the chunk, values between = a column whose far land is fading out (shader.js dithers it).
 * `columnLoadedAt` is the shader's rule in JavaScript, for tests.
 */
import {CS} from "../constants.js";

/** Mask byte of a column whose far land is gone: 255 reads as 1.0 in the shader's normalised 8-bit texture. */
export const MASK_ON = 255;

/**
 * Query (reads the column's job state). Whether a column's surface band is drawn completely: it has meshes, and no section at or above
 * y 0 that the world can mesh now waits for a mesh job or is in one. A column whose surface is still partly unmeshed keeps its far land
 * (masking it then opened holes to the sky while its sections arrived one by one). A section the world cannot mesh now does not count:
 * the bottom section of the surface band (y 0 .. 15) needs the deep slab under it, which loads only when the eye comes near. Counting
 * it kept far land under almost every loaded column: 9 of 289 were masked at the mountain's foot, 25 of 322 at the spawn.
 *
 * @param {{meshes: object|null, dirty: Set<number>, jobOf: Map<number, number>}} col - world.js column (section indices: y = sy * 16)
 * @param {(sy: number) => boolean} [meshable] - whether the world can mesh a section now (the blocks around it are loaded)
 * @returns {boolean}
 *
 * @example surfaceMeshed({meshes: {}, dirty: new Set([-3]), jobOf: new Map()}) // true (only a deep section waits)
 * @example surfaceMeshed({meshes: {}, dirty: new Set([2]), jobOf: new Map()}) // false
 * @example surfaceMeshed({meshes: {}, dirty: new Set([0]), jobOf: new Map()}, sy => sy > 0) // true (section 0 waits for a deep slab)
 * @example surfaceMeshed({meshes: null, dirty: new Set(), jobOf: new Map()}) // false
 */
export function surfaceMeshed(col, meshable = () => true) {
  if (!col.meshes) return false;
  for (const sy of col.dirty) if (sy >= 0 && meshable(sy)) return false;
  for (const sy of col.jobOf.keys()) if (sy >= 0) return false;
  return true;
}

/**
 * Pure function. The fade byte of a column that started showing its chunk at `since` (ms), at time `now`: 1 .. MASK_ON over `fadeMs`.
 * @example fadeByte(0, 0, 400) // 1
 * @example fadeByte(0, 200, 400) // 128
 * @example fadeByte(-Infinity, 5, 400) // 255
 */
export const fadeByte = (since, now, fadeMs) => Math.max(1, Math.min(MASK_ON, Math.round(MASK_ON * (now - since) / fadeMs)));

/**
 * Pure function. The mask around a column: one byte per column (window 2 * half + 1 wide), and the radius of the square around the
 * centre in which every column is fully masked (-1 when the centre column is not).
 *
 * @param {Iterable<{cx: number, cz: number, v: number}>} values - mask bytes of the columns that have one (others are 0)
 * @param {number} ccx @param {number} ccz - centre column
 * @param {number} half - half width of the window in columns
 * @returns {{x0: number, z0: number, w: number, data: Uint8Array, solid: number}}
 *
 * @example columnMask([{cx: 0, cz: 0, v: 255}, {cx: 1, cz: 0, v: 9}], 0, 0, 1).solid // 0
 * @example columnMask([{cx: 0, cz: 0, v: 255}], 0, 0, 1).data // Uint8Array [0, 0, 0, 0, 255, 0, 0, 0, 0]
 */
export function columnMask(values, ccx, ccz, half) {
  const w = 2 * half + 1, x0 = ccx - half, z0 = ccz - half, data = new Uint8Array(w * w);
  for (const {cx, cz, v} of values) {
    const x = cx - x0, z = cz - z0;
    if (x >= 0 && z >= 0 && x < w && z < w) data[z * w + x] = v;
  }
  let solid = -1;
  for (let d = 0; d <= half && ringMasked(data, w, half, d); d++) solid = d;
  return {x0, z0, w, data, solid};
}

/** Pure function. Whether every column of ring d around the centre of a w-wide mask is fully masked. @example ringMasked(Uint8Array.of(0, 0, 0, 0, 255, 0, 0, 0, 0), 3, 1, 0) // true */
const ringMasked = (data, w, half, d) => {
  for (let z = half - d; z <= half + d; z++) for (let x = half - d; x <= half + d; x++) if (Math.max(Math.abs(x - half), Math.abs(z - half)) === d && data[z * w + x] !== MASK_ON) return false;
  return true;
};

/**
 * Pure function. Whether a level lies wholly inside the square of fully masked columns (then none of it can show).
 *
 * @param {{cell: number, x0: number, z0: number, n: number}} level
 * @param {number} ccx @param {number} ccz - centre column @param {number} solid - every column within this Chebyshev radius is masked
 * @returns {boolean}
 *
 * @example levelCovered({cell: 2, x0: -32, z0: -32, n: 64}, 0, 0, 4) // true (blocks -64..64 inside columns -4..4)
 * @example levelCovered({cell: 2, x0: -32, z0: -32, n: 64}, 0, 0, 3) // false
 */
export function levelCovered(level, ccx, ccz, solid) {
  if (solid < 0) return false;
  const lo = c => (c - solid) * CS, hi = c => (c + solid + 1) * CS, a = level.x0 * level.cell, b = level.z0 * level.cell, e = level.n * level.cell;
  return a >= lo(ccx) && a + e <= hi(ccx) && b >= lo(ccz) && b + e <= hi(ccz);
}

/**
 * Pure function. Whether the column holding a point shows its chunk, by the mask: the JavaScript twin of the shader's `maskAt` > 0.
 *
 * @param {{x0: number, z0: number, w: number, data: Uint8Array}} mask - from `columnMask`
 * @param {number} x @param {number} z - world position in blocks
 * @returns {boolean}
 *
 * @example columnLoadedAt(columnMask([{cx: 0, cz: 0, v: 255}], 0, 0, 1), 15.9, 0) // true
 * @example columnLoadedAt(columnMask([{cx: 0, cz: 0, v: 255}], 0, 0, 1), 16, 0) // false
 */
export function columnLoadedAt(mask, x, z) {
  const cx = Math.floor(x / CS) - mask.x0, cz = Math.floor(z / CS) - mask.z0;
  if (cx < 0 || cz < 0 || cx >= mask.w || cz >= mask.w) return false;
  return mask.data[cz * mask.w + cx] > 0;
}

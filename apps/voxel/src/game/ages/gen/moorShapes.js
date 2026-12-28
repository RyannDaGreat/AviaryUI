/**
 * Shapes of Tallow Moor shared by its generator and its machine: where each cairn's lamp sits, the side its niche faces, the cells of the
 * causeway segments, and the order rule of the cairns. All pure.
 */
import {MOOR, MOOR_CAIRNS, MOOR_LAMP_UP, MOOR_CAUSEWAY} from "../placeLayouts.js";

/** Pure function. Sign of a number as -1, 0 or 1 after rounding a unit share. @example unitStep(0.8) // 1 */
const unitStep = v => Math.round(v);

/**
 * Pure function. The [dx, dz] side of a cairn that faces the bog's centre (its lamp niche is on that side).
 *
 * @param {number[]} cairn - [x, z]
 * @returns {number[]}
 *
 * @example cairnFace([36, -40]) // [0, 1]
 * @example cairnFace([-48, 18]) // [1, 0]
 */
export function cairnFace([x, z]) {
  const dx = MOOR.bog.x - x, dz = MOOR.bog.z - z, len = Math.hypot(dx, dz);
  return Math.abs(dx) > Math.abs(dz) ? [unitStep(dx / len) || Math.sign(dx), 0] : [0, unitStep(dz / len) || Math.sign(dz)];
}

/**
 * Pure function. The lamp cell of cairn i (in band order): in the niche on the bog side, MOOR_LAMP_UP above the ground.
 *
 * @param {number} i
 * @returns {number[]} [x, y, z]
 *
 * @example cairnLamp(1) // [-46, 42, 18]
 */
export function cairnLamp(i) {
  const [x, z] = MOOR_CAIRNS[i], [fx, fz] = cairnFace([x, z]);
  return [x + fx * 2, MOOR.ground + MOOR_LAMP_UP, z + fz * 2];
}

/**
 * Pure function. The cells of causeway segment k, bottom layer first (so raising it in this order looks like it climbs out of the bog).
 *
 * @param {number} k - 0..3, from the shore out
 * @returns {number[][]} [x, y, z] cells
 *
 * @example causewayCells(0).length // 108
 * @example causewayCells(0)[0][1] // 34
 */
export function causewayCells(k) {
  const [za, zb] = MOOR_CAUSEWAY.segments[k], out = [];
  for (let y = MOOR.bog.floor; y <= MOOR_CAUSEWAY.top; y++) for (let z = Math.min(za, zb); z <= Math.max(za, zb); z++) for (let x = -MOOR_CAUSEWAY.half; x <= MOOR_CAUSEWAY.half; x++) out.push([x, y, z]);
  return out;
}

/**
 * Pure function. What a causeway cell holds when its segment lies sunk: the mud floor, the bog water over it, air above.
 *
 * @example sunkBlock(34) // "mud"
 * @example sunkBlock(36) // "water_8"
 * @example sunkBlock(39) // "air"
 */
export const sunkBlock = y => y === MOOR.bog.floor ? "mud" : y <= MOOR.bog.water ? "water_8" : "air";

/**
 * Pure function. What lighting cairn i does when `n` cairns are lit in order: "light" (it is the next), "lit" (already burning) or "wrong".
 *
 * @example cairnRule(0, 0) // "light"
 * @example cairnRule(2, 1) // "wrong"
 * @example cairnRule(0, 3) // "lit"
 */
export const cairnRule = (i, n) => i === n ? "light" : i < n ? "lit" : "wrong";

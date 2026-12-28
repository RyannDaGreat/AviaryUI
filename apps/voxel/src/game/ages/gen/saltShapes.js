/**
 * Shapes of Saltcellar shared by its generator and its machine: the hall's dome, the crystal stair's steps and segments, the brine
 * channels, and the rule that decides what the brine does. All pure.
 */
import {SALT, SALT_STAIR, SALT_VALVES} from "../placeLayouts.js";

/**
 * Pure function. Ceiling y over a cell of the hall (the top air block), or undefined outside the hall.
 *
 * @example hallCeiling(0, 0) // 54
 * @example hallCeiling(40, 0) // undefined
 */
export function hallCeiling(x, z) {
  const e = (x / SALT.rx) ** 2 + (z / SALT.rz) ** 2;
  return e < 1 ? SALT.floor + SALT.wall + Math.round(SALT.dome * Math.sqrt(1 - e)) : undefined;
}

/**
 * Pure function. Top y and z of stair step j (0 first): each step one up and one north of the last.
 *
 * @example stepAt(0) // {y: 31, z: -3}
 * @example stepAt(14) // {y: 45, z: -17}
 */
export const stepAt = j => ({y: SALT_STAIR.y0 + j, z: SALT_STAIR.z0 - j});

/**
 * Pure function. Cells of crystal stair segment k, bottom layer first: each step a salt column topped with rose crystal.
 *
 * @returns {Array<[number, number, number, string]>} [x, y, z, block key]
 *
 * @example segmentCells(0)[0] // [-1, 31, -3, "crystal_rose"]
 * @example segmentCells(2).length // 195
 */
export function segmentCells(k) {
  const out = [];
  for (let j = k * SALT_STAIR.perSegment; j < (k + 1) * SALT_STAIR.perSegment; j++) {
    const {y: top, z} = stepAt(j);
    for (let y = SALT.floor + 1; y <= top; y++) for (let x = -SALT_STAIR.half; x <= SALT_STAIR.half; x++) out.push([x, y, z, y === top ? "crystal_rose" : "salt_brick"]);
  }
  return out.sort((a, b) => a[1] - b[1]);
}

/**
 * Pure function. The floor cells of valve k's channel, from the valve to the foot of its segment (corners of its path joined).
 *
 * @example channelCells(2).length // 13
 * @example channelCells(0).at(-1) // [2, 30, -3]
 */
export function channelCells(k) {
  const path = SALT_VALVES[k].path, out = [[path[0][0], SALT.floor, path[0][1]]];
  for (let i = 1; i < path.length; i++) {
    let [x, z] = path[i - 1];
    const [tx, tz] = path[i];
    while (x !== tx || z !== tz) { x += Math.sign(tx - x); z += Math.sign(tz - z); out.push([x, SALT.floor, z]); }
  }
  return out;
}

/**
 * Pure function. What the brine of valve k does: "idle" (shut), "split" (another valve is open too: the cistern cannot feed two),
 * "full" (its segment has grown), "soak" (nothing below to grow on), or "grow".
 *
 * @example brineRule([true, false, false], [false, false, false], 0) // "grow"
 * @example brineRule([false, true, false], [false, false, false], 1) // "soak"
 * @example brineRule([true, true, false], [true, false, false], 1) // "split"
 */
export function brineRule(open, grown, k) {
  if (!open[k]) return "idle";
  if (open.filter(Boolean).length > 1) return "split";
  if (grown[k]) return "full";
  return k > 0 && !grown[k - 1] ? "soak" : "grow";
}

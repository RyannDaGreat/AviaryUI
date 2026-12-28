/**
 * Shapes of Ropeway shared by its generator and its machine: the counterweights, the spring drum, the stop a set of weights picks,
 * and which ledge lamps a car has passed. All pure.
 */
import {ROPE_STATION, ROPE_LEDGE_THINGS} from "../placeLayouts.js";

/**
 * Pure function. Cell of counterweight k: up on its hook when hung, else resting on the station floor.
 *
 * @example weightCell(0, true) // [-25, 54, -4]
 * @example weightCell(2, false) // [-25, 51, 0]
 */
export function weightCell(k, hung) {
  const w = ROPE_STATION.weights;
  return [w.x, hung ? w.hung : w.rest, w.zs[k]];
}

/** Pure function. The lever beside counterweight k. @example weightLever(1) // [-24, 51, -2] */
export const weightLever = k => [ROPE_STATION.weights.leverX, ROPE_STATION.weights.rest, ROPE_STATION.weights.zs[k]];

/** Pure function. The chain cells above hook k (from the hook up to the frame). @example chainCells(0) // [[-25, 55, -4], [-25, 56, -4]] */
export const chainCells = k => [1, 2].map(dy => [ROPE_STATION.weights.x, ROPE_STATION.weights.hung + dy, ROPE_STATION.weights.zs[k]]);

/**
 * Pure function. Water cells of the spring drum, bottom up.
 *
 * @example drumCells().length // 7
 * @example drumCells()[0] // [-28, 51, 3]
 */
export function drumCells() {
  const d = ROPE_STATION.drum, out = [];
  for (let y = d.y0; y <= d.y1; y++) out.push([d.x, y, d.z]);
  return out;
}

/**
 * Pure function. The stop a car is sent to by the hung weights: one per weight (stop 0 is the station, so no weights sends nowhere).
 *
 * @example stopFor([true, true, false]) // 2
 * @example stopFor([false, false, false]) // 0
 */
export const stopFor = hung => hung.filter(Boolean).length;

/**
 * Pure function. Index of the ledge (1..3) whose lever is at a cell, or -1.
 *
 * @example ledgeOfLever([21, 59, -21]) // 2
 * @example ledgeOfLever([0, 0, 0]) // -1
 */
export function ledgeOfLever([x, y, z]) {
  return ROPE_LEDGE_THINGS.findIndex(t => t && t.lever[0] === x && t.lever[1] === y && t.lever[2] === z);
}

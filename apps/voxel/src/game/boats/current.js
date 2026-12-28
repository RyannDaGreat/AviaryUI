/**
 * The current: which way, and how fast, the water carries a boat. It comes from the same data the shader reads for the flow of water (the level
 * steps between neighbouring water cells, mesher.js `waterLayer`): water runs from a higher level to a lower one. Still water (a pond, the sea,
 * a lake) has no current. Water that pours off a ledge (air beside it with nothing solid under that air) runs toward the edge at the full level, the
 * same rule the shader uses, so the steps of rapids and the lip of a fall carry a boat and a swimmer.
 */
import {blocks, OPAQUE} from "../blocks.js";

/** Blocks per second of current for each level of step between a cell and its neighbours (summed over the four sides): a river that drops one level per block runs this fast. */
export const CURRENT_PER_STEP = 1.1;
/** The fastest current a boat is carried by, blocks per second (a waterfall's lip: faster water is white water, and the boat is carried at this and no faster). */
export const CURRENT_MAX = 5;

/**
 * Pure function (reads cells through `idAt`). The current at a water cell, in x and z.
 *
 * @param {(x: number, y: number, z: number) => number} idAt - block id at a cell
 * @param {number} cx @param {number} cy @param {number} cz - the water cell
 * @returns {{x: number, z: number}} blocks per second
 *
 * @example currentAt((x, y, z) => y === 5 ? ID.water_8 : 0, 3, 5, 3) // {x: 0, z: 0}: a pond is still
 * @example currentAt((x, y, z) => y === 5 ? (x < 3 ? ID.water_8 : ID.water_5) : 0, 2, 5, 3) // {x: 3.3, z: 0}: level 8 beside level 5: three steps toward +x
 * @example currentAt((x, y, z) => y === 5 && x < 3 ? ID.water_6 : 0, 2, 5, 3) // {x: 5, z: 0}: a lip: air beside it with air under that, so it runs off at its full level, capped at CURRENT_MAX
 */
export function currentAt(idAt, cx, cy, cz) {
  const here = blocks[idAt(cx, cy, cz) | 0];
  if (here.liquid !== "water") return {x: 0, z: 0};
  let x = 0, z = 0;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const thereId = idAt(cx + dx, cy, cz + dz) | 0, there = blocks[thereId];
    // positive: this cell is higher, the water runs toward the neighbour; off a ledge it runs at its full level
    const step = there.liquid === "water" ? here.level - there.level : thereId === 0 && !OPAQUE[idAt(cx + dx, cy - 1, cz + dz) | 0] ? here.level : 0;
    x += step * dx; z += step * dz;
  }
  const speed = Math.hypot(x, z) * CURRENT_PER_STEP;
  if (speed === 0) return {x: 0, z: 0};
  const scale = Math.min(speed, CURRENT_MAX) / Math.hypot(x, z);
  return {x: x * scale, z: z * scale};
}

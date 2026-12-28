/**
 * Tokyo: the numbers of the layout (world/era.js ERA_TOKYO). Pure geometry, no blocks. The district is drawn in a local frame (kit.js makeFrame): u runs east, v runs south
 * ("north" is -v), the middle of the big crossing is (0, 0). Streets run on a grid of five lines in each direction:
 *
 *   one wide avenue (13 blocks) through the middle each way, crossing at the scramble crossing, and four narrow lanes (7 blocks) at +-40 and +-76. Each road has a
 *   sidewalk of WALK blocks on both sides. What lies between the streets is a city block (36 of them): lots of buildings, with a few special blocks
 *   (the tower park, the lantern alley, the shrine between two towers, the konbini lot).
 *   The rail line runs on a viaduct over the lane at v = -40 (landmarks.js).
 *
 * Every number here is read by plan.js, streets.js, buildings.js, landmarks.js, folk.js and tests/tokyo.mjs.
 */

import {rotateOffset} from "../structures/kit.js";

/** The district spans u and v from -HALF to HALF (a square of 2 * HALF + 1 blocks). */
export const HALF = 100;
/** Sidewalk blocks on each side of a road, and blocks a storey of a building is high (windows take two of them), and the ground storey's height (shops). */
export const WALK = 2, STOREY = 3, GROUND_STOREY = 4;
/** The five lines of the grid, the same for u and for v: centre `c` and half width `half` of its road (the road is 2 * half + 1 blocks wide). */
export const AXIS = [{c: -76, half: 3}, {c: -40, half: 3}, {c: 0, half: 6}, {c: 40, half: 3}, {c: 76, half: 3}];
/** The line of the rail viaduct: the lane at v = RAIL_V (landmarks.js). Lots keep their signs off the faces that look at it. */
export const RAIL_V = -40;
/** Highest a lot's building may be (storeys), and the height of the lattice tower (blocks above the ground); structures stop at Y_MAX of kit.js (126), so MAX_GROUND is 126 less the tallest and 2. */
export const MAX_STOREYS = 12, TOWER_H = 56;
/** Blocks above the plateau of the highest thing drawn: the tower's antenna (the building roofs and their masts are lower: tests/tokyo.mjs checks it). */
export const TALLEST = TOWER_H + 2;

/**
 * Pure function. What one coordinate (u or v) is on the grid: the nearest line, the signed distance to it `d` and the kind of the cell along this axis: "road" (within the road),
 * "walk" (the sidewalks) or "block" (beyond them).
 *
 * @param {number} c - u or v
 * @returns {{line: {c: number, half: number}, d: number, kind: "road"|"walk"|"block"}}
 *
 * @example axisOf(0) // {line: {c: 0, half: 6}, d: 0, kind: "road"}
 * @example axisOf(-37).kind // "road" (the lane at -40 is 7 wide: -43 .. -37)
 * @example axisOf(-36).kind // "walk"
 * @example axisOf(9).kind // "block"
 * @example axisOf(8).kind // "walk"
 */
export function axisOf(c) {
  let line = AXIS[0];
  for (const l of AXIS) if (Math.abs(c - l.c) < Math.abs(c - line.c)) line = l;
  const d = c - line.c, a = Math.abs(d);
  return {line, d, kind: a <= line.half ? "road" : a <= line.half + WALK ? "walk" : "block"};
}

/**
 * Pure function. What a local cell is: "road" when either of its coordinates is on a road, else "walk" when either is on a sidewalk, else "block".
 *
 * @param {number} u @param {number} v
 * @returns {"road"|"walk"|"block"}
 *
 * @example cellKind(0, 0) // "road" (the crossing)
 * @example cellKind(8, 30) // "walk"
 * @example cellKind(20, 20) // "block"
 * @example cellKind(20, 0) // "road"
 */
export const cellKind = (u, v) => {
  const a = axisOf(u).kind, b = axisOf(v).kind;
  return a === "road" || b === "road" ? "road" : a === "walk" || b === "walk" ? "walk" : "block";
};

/**
 * Pure function. The spans of the city blocks along one axis: [from, to] (inclusive) between the sidewalks of two lines, and out to the edge of the district.
 *
 * @example BLOCK_SPANS // [[-100, -82], [-70, -46], [-34, -9], [9, 34], [46, 70], [82, 100]]
 */
export const BLOCK_SPANS = (() => {
  const out = [];
  let from = -HALF;
  for (const l of AXIS) { out.push([from, l.c - l.half - WALK - 1]); from = l.c + l.half + WALK + 1; }
  out.push([from, HALF]);
  return out;
})();

/** Special blocks, as [i, j] (i counts along u from the west, j along v from the north, both 0..5): the tower park, the lantern alley and the block of the shrine between two towers. */
export const TOWER_BLOCK = [4, 1], ALLEY_BLOCK = [4, 3], SHRINE_BLOCK = [1, 4];
/** The block whose south-west lot holds the konbini (its glass front faces the avenue), and the four blocks that touch the crossing (their corner lots carry the big screens). */
export const KONBINI_BLOCK = [3, 3], CROSSING_BLOCKS = [[2, 2], [3, 2], [2, 3], [3, 3]];
/** The middle (u, v) of the lattice tower: the middle of the tower park. */
export const TOWER_AT = (() => { const [i, j] = TOWER_BLOCK; return [Math.round((BLOCK_SPANS[i][0] + BLOCK_SPANS[i][1]) / 2), Math.round((BLOCK_SPANS[j][0] + BLOCK_SPANS[j][1]) / 2)]; })();

/** The grid of districts: one cell per Kyoto cell (a Tokyo stands beside its Kyoto, plan.js), so a cell is as big as the Kyoto cell. The cell must hold the district turned any way (its far corner is HALF * sqrt 2 from the origin). */
export const MARGIN = Math.ceil(HALF * Math.SQRT2) + 8;
export const TOKYO_GRID = {salt: 8128, tries: 60};

/** Blocks south of the crossing, on the avenue, where a visitor arrives, and the pitch of the arrival view (radians, positive looks up). */
export const ARRIVE_DV = 30, ARRIVE_PITCH = 0.12;

/**
 * Pure function. The arrival of a district anchored at (x, z) turned `rot` quarter turns, on ground level L: standing on the avenue ARRIVE_DV blocks south of the crossing, looking north at it.
 *
 * @param {number} x @param {number} z @param {number} rot @param {number} L
 * @returns {{x: number, y: number, z: number, yaw: number, pitch: number}} feet position (the middle of a cell) and yaw (0 looks toward -z)
 *
 * @example viewOf(100, 200, 0, 50) // {x: 100.5, y: 51, z: 230.5, yaw: 0, pitch: 0.12}
 * @example viewOf(100, 200, 1, 50).x // 70.5 (turned once, "south" of the district is west of the crossing)
 */
export function viewOf(x, z, rot, L) {
  const [du, dv] = rotateOffset(0, ARRIVE_DV, rot), north = rotateOffset(0, -1, rot);
  return {x: x + du + 0.5, y: L + 1, z: z + dv + 0.5, yaw: Math.atan2(-north[0], -north[1]), pitch: ARRIVE_PITCH};
}

/**
 * The shape of a ring gate and how to find one in the world (owner msg 162: ring gates that open a shimmering horizon onto another world).
 *
 * A gate stands in a vertical plane. Seen from the front, with `a` the cell offset to the right and `row` the height over the floor row:
 *
 *       row 6      . R R R .          R  Gate Ring block (13 of them)
 *       row 5..1   R . . . R          .  open: the horizon fills the 3 by 5 inside
 *       row 0      . F F F .          F  floor: any solid block (the ground)
 *                 a: -2 -1 0 1 2
 *
 * The ring has cut corners, so it reads as a ring and not a doorframe. The gate is complete when all 13 ring cells hold Gate Rings, the 15 inside cells
 * are not solid, and the 3 floor cells are solid. The horizon is the 3 by 5 rectangle through the middle of the plane's cells; it is two-sided.
 *
 * Pure functions only (no DOM, no three.js): the world workers (ruin generator), the main thread and the node tests import it. Cells are read through
 * `kindAt(x, y, z)`, which returns "ring" | "solid" | "open" | "liquid", so these functions know nothing about block ids.
 */

/** Inside of the ring, in cells: 3 wide (a from -1 to 1) and 5 tall (rows 1 to 5). */
export const GATE_W = 3, GATE_H = 5;
/** Offset of the two uprights from the middle (cells), and the row of the lintel. */
const UPRIGHT_A = 2, LINTEL_ROW = GATE_H + 1;
/** The cells of the ring as [a, row], uprights first. */
export const RING_CELLS = [
  ...[-UPRIGHT_A, UPRIGHT_A].flatMap(a => Array.from({length: GATE_H}, (_, k) => [a, k + 1])),
  ...[-1, 0, 1].map(a => [a, LINTEL_ROW]),
];
/** The cells inside the ring as [a, row]. */
export const INSIDE_CELLS = [-1, 0, 1].flatMap(a => Array.from({length: GATE_H}, (_, k) => [a, k + 1]));
/** The floor cells under the inside, as [a, 0]. */
export const FLOOR_CELLS = [-1, 0, 1].map(a => [a, 0]);
/** Rows the uprights also stand on when a gate is stamped into a world: the floor row, so an upright beside a raised floor still touches the ground (as [a, row]). */
const FEET_ROWS = [0];
/** Which way the plane runs: "x" spans x with its horizon facing +z or -z; "z" spans z and faces +x or -x. */
export const AXES = ["x", "z"];
/** Distance (blocks) to the cell a Gate Dialer stands from the middle of the gate, along the plane. */
export const DIALER_A = 3;
/** Most blocks from a Gate Dialer to a ring block of its gate (the dialer finds its gate within this reach). */
export const DIAL_REACH = 6;

/**
 * Pure function. The world cell of a gate-local [a, row] cell.
 *
 * @param {{axis: string, origin: number[]}} gate - origin: the floor row's middle cell [x, y, z]
 * @param {number} a - cells to the right (along the plane)
 * @param {number} row - cells over the floor row
 * @returns {number[]} [x, y, z]
 * @example cellOf({axis: "x", origin: [10, 64, 20]}, 2, 3) // [12, 67, 20]
 * @example cellOf({axis: "z", origin: [10, 64, 20]}, -1, 0) // [10, 64, 19]
 */
export function cellOf({axis, origin: [x, y, z]}, a, row) { return axis === "x" ? [x + a, y + row, z] : [x, y + row, z + a]; }

/**
 * Pure function. Whether the 13 ring cells, the 15 inside cells and the 3 floor cells of a gate at `origin` are right, and what is wrong.
 *
 * @param {Function} kindAt - (x, y, z) => "ring" | "solid" | "open" | "liquid"
 * @param {string} axis @param {number[]} origin
 * @returns {{ring: number, inside: number, floor: number, complete: boolean}} ring: ring cells present (of 13); inside: inside cells blocked (should be 0); floor: floor cells not solid (should be 0)
 * @example const k = (x, y, z) => y === 1 && Math.abs(x) <= 1 ? "solid" : "open";
 * gateStatus(k, "x", [0, 0, 0]).ring // 0
 */
export function gateStatus(kindAt, axis, origin) {
  const at = ([a, row]) => kindAt(...cellOf({axis, origin}, a, row));
  const ring = RING_CELLS.filter(c => at(c) === "ring").length;
  const inside = INSIDE_CELLS.filter(c => at(c) !== "open").length;
  const floor = FLOOR_CELLS.filter(c => at(c) !== "solid" && at(c) !== "ring").length;
  return {ring, inside, floor, complete: ring === RING_CELLS.length && inside === 0 && floor === 0};
}

/**
 * Pure function. The horizon's centre of a gate, in world coordinates: the middle of its middle cell, halfway up the inside.
 *
 * @example gateCentre({axis: "x", origin: [10, 64, 20]}) // [10.5, 67.5, 20.5]
 */
export function gateCentre(gate) { const [x, y, z] = gate.origin; return [x + 0.5, y + 1 + GATE_H / 2, z + 0.5]; }

/**
 * Pure function. The unit normal of a gate's horizon on one side: for an "x" gate +z (side 1) or -z (side -1), for a "z" gate +x or -x.
 *
 * @example gateNormal("x", 1) // [0, 0, 1]
 * @example gateNormal("z", -1) // [-1, 0, 0]
 */
export const gateNormal = (axis, side) => axis === "x" ? [0, 0, side] : [side, 0, 0];

/**
 * Pure function. The side (1 or -1) of a gate's plane a point stands on: positive when the point is on the horizon's +normal side.
 *
 * @example gateSide({axis: "x", origin: [10, 64, 20]}, [10.5, 65, 24]) // 1
 * @example gateSide({axis: "x", origin: [10, 64, 20]}, [10.5, 65, 18]) // -1
 */
export function gateSide(gate, p) { const c = gateCentre(gate), k = gate.axis === "x" ? 2 : 0; return p[k] >= c[k] ? 1 : -1; }

/**
 * Pure function. How much better one reading of a gate is than another: complete beats incomplete, then more ring cells, then fewer blocked or floorless cells.
 * Positive when `s` is better than `t`.
 * @example betterGate({complete: true, ring: 13, inside: 0, floor: 0}, {complete: false, ring: 12, inside: 0, floor: 0}) > 0 // true
 */
export const betterGate = (s, t) => (s.complete - t.complete) * 1e6 + (s.ring - t.ring) * 1e3 - (s.inside + s.floor - t.inside - t.floor);

/**
 * Pure function. The gate a block belongs to, when the block is one of its ring cells: tries every ring cell the block could be, in both
 * orientations, and returns the reading with the most ring cells present. A gate that is not complete (a missing ring block, something inside the ring,
 * no floor) is returned with its status, so the dialer can say what is wrong.
 *
 * @param {Function} kindAt - (x, y, z) => "ring" | "solid" | "open" | "liquid"
 * @param {number} x @param {number} y @param {number} z - a ring block
 * @returns {{axis: string, origin: number[], status: object}}
 * @example // a complete gate with its floor-row middle at [10, 64, 20], found from its first upright block:
 * // matchGate(kindAt, 8, 65, 20) // {axis: "x", origin: [10, 64, 20], status: {ring: 13, inside: 0, floor: 0, complete: true}}
 */
export function matchGate(kindAt, x, y, z) {
  let best = null;
  for (const axis of AXES) for (const [a, row] of RING_CELLS) {
    const origin = axis === "x" ? [x - a, y - row, z] : [x, y - row, z - a], status = gateStatus(kindAt, axis, origin);
    if (!best || betterGate(status, best.status) > 0) best = {axis, origin, status};
  }
  return best;
}

/**
 * Pure function. The gate nearest a point (a dialer's cell): the best reading over every ring block within `reach` of it (see betterGate), nearer blocks first.
 *
 * @param {Function} kindAt @param {number[]} at - the dialer's cell @param {number} [reach]
 * @returns {{axis: string, origin: number[], status: object}|null} null when there is no ring block in reach
 */
export function findGate(kindAt, at, reach = DIAL_REACH) {
  let best = null, bestD = Infinity;
  for (let dx = -reach; dx <= reach; dx++) for (let dy = -reach; dy <= reach; dy++) for (let dz = -reach; dz <= reach; dz++) {
    const x = at[0] + dx, y = at[1] + dy, z = at[2] + dz;
    if (kindAt(x, y, z) !== "ring") continue;
    const m = matchGate(kindAt, x, y, z), d = Math.hypot(dx, dy, dz), better = best ? betterGate(m.status, best.status) : 1;
    if (better > 0 || (better === 0 && d < bestD)) { best = m; bestD = d; }
  }
  return best;
}

/**
 * Pure function. The cells to stamp for a gate built into a world: the ring, and a foot under each upright on the floor row.
 *
 * @param {{axis: string, origin: number[]}} gate
 * @returns {number[][]} [[x, y, z], ...]
 * @example stampCells({axis: "x", origin: [0, 10, 0]}).length // 15
 */
export function stampCells(gate) {
  const feet = [-UPRIGHT_A, UPRIGHT_A].flatMap(a => FEET_ROWS.map(row => [a, row]));
  return [...RING_CELLS, ...feet].map(([a, row]) => cellOf(gate, a, row));
}

/**
 * Pure function. The cell a Gate Dialer is stamped into beside a gate, one row under the floor row (on a pedestal's floor, which lies two rows under it).
 *
 * @example dialerCell({axis: "x", origin: [10, 64, 20]}) // [13, 63, 20]
 */
export const dialerCell = gate => cellOf(gate, DIALER_A, -1);

/**
 * Pure function. The gate that stands with its floor-row middle over the cell (x, z) with feet at `feetY`, its horizon's normal pointing the way the yaw looks
 * (a walker who comes out of the horizon walks on in their heading: yaw 0 looks toward -z, so the normal is -z).
 *
 * @param {number} x @param {number} z - whole cell @param {number} feetY - height a player's feet stand at on the floor row's top
 * @param {number} yaw - radians, as the player's yaw
 * @returns {{axis: string, origin: number[], side: number}}
 * @example arrivalGate(10, 20, 65, 0) // {axis: "x", origin: [10, 64, 20], side: -1}: the player walks toward -z, so they leave the horizon on its -z side
 * @example arrivalGate(10, 20, 65, Math.PI / 2).axis // "z"
 */
export function arrivalGate(x, z, feetY, yaw) {
  const dx = -Math.sin(yaw), dz = -Math.cos(yaw), alongZ = Math.abs(dz) >= Math.abs(dx);
  return {axis: alongZ ? "x" : "z", origin: [x, feetY - 1, z], side: alongZ ? Math.sign(dz) : Math.sign(dx)};
}

/**
 * The shape of a Cinder Gate and how to find one in the world. A gate stands in a vertical plane. Seen from the front, `a` is the cell offset to the right and `row`
 * the height over the sill:
 *
 *       row 5     c F F F c        F  Cinder Frame block (14 of them, required)
 *       row 4..1  F . . . F        .  the opening: 3 wide, 4 tall (it fills with gate light when lit)
 *       row 0     c F F F c        c  corner: stamped for looks, not required
 *                a: -2 -1 0 1 2
 *
 * The sill is part of the frame, so a gate may stand on any ground, a bridge or a ledge: the player walks over the sill, whose top is row 1's floor.
 * A gate is complete when all 14 frame cells hold frame blocks and the 12 opening cells are open (air, or the gate light itself).
 *
 * Pure functions only (no DOM, no three.js): the world workers (the arrival gate of the generator), the main thread and the node tests import it. Cells are read
 * through `kindAt(x, y, z)`, which returns "frame" | "gate" | "open" | "solid" | "liquid", so these functions know nothing about block ids.
 */

/** Opening size, in cells. */
export const OPENING_W = 3, OPENING_H = 4;
/** Offset of the two pillars from the middle (cells), the sill row and the lintel row. */
const PILLAR_A = 2, SILL_ROW = 0, LINTEL_ROW = OPENING_H + 1;
/** The required frame cells as [a, row]: two pillars, the sill and the lintel. */
export const FRAME_CELLS = [
  ...[-PILLAR_A, PILLAR_A].flatMap(a => Array.from({length: OPENING_H}, (_, k) => [a, k + 1])),
  ...[-1, 0, 1].flatMap(a => [[a, SILL_ROW], [a, LINTEL_ROW]]),
];
/** The four corner cells (stamped, not required), the cells of the opening, and the cells a walker needs free in front and behind the opening (the approach). */
export const CORNER_CELLS = [[-PILLAR_A, SILL_ROW], [PILLAR_A, SILL_ROW], [-PILLAR_A, LINTEL_ROW], [PILLAR_A, LINTEL_ROW]];
export const INSIDE_CELLS = [-1, 0, 1].flatMap(a => Array.from({length: OPENING_H}, (_, k) => [a, k + 1]));
/** Which way the plane runs: "x" spans x (its opening faces +z or -z); "z" spans z (faces +x or -x). */
export const AXES = ["x", "z"];
/** Most blocks from the aimed block that a frame is searched for (a spark lights the frame whose block you hit; this is the far end of it). */
const REACH = 6;

/**
 * Pure function. The world cell of a gate-local [a, row] cell.
 *
 * @param {{axis: string, origin: number[]}} gate - origin: the sill's middle cell [x, y, z]
 * @returns {number[]} [x, y, z]
 * @example cellOf({axis: "x", origin: [10, 64, 20]}, 2, 3) // [12, 67, 20]
 * @example cellOf({axis: "z", origin: [10, 64, 20]}, -1, 0) // [10, 64, 19]
 */
export function cellOf({axis, origin: [x, y, z]}, a, row) { return axis === "x" ? [x + a, y + row, z] : [x, y + row, z + a]; }

/**
 * Pure function. How many frame cells are present, how many opening cells are blocked, and whether the gate is complete.
 *
 * @param {Function} kindAt - (x, y, z) => "frame" | "gate" | "open" | "solid" | "liquid"
 * @example const k = (x, y, z) => "open"; gateStatus(k, "x", [0, 0, 0]) // {frame: 0, inside: 0, complete: false}
 */
export function gateStatus(kindAt, axis, origin) {
  const at = ([a, row]) => kindAt(...cellOf({axis, origin}, a, row));
  const frame = FRAME_CELLS.filter(c => at(c) === "frame").length;
  const inside = INSIDE_CELLS.filter(c => at(c) !== "open" && at(c) !== "gate").length;
  return {frame, inside, complete: frame === FRAME_CELLS.length && inside === 0};
}

/** Pure function. How much better a reading is than another (positive when `s` is better): complete beats incomplete, then more frame cells, then fewer blocked cells. */
export const betterGate = (s, t) => (s.complete - t.complete) * 1e6 + (s.frame - t.frame) * 1e3 - (s.inside - t.inside);

/**
 * Pure function. The gate a frame block belongs to: tries every frame cell the block could be, in both orientations, and returns the reading with the most
 * frame cells present (an unfinished gate comes back with its status, so the player can be told what is missing).
 *
 * @param {Function} kindAt @param {number} x @param {number} y @param {number} z - a frame block
 * @returns {{axis: string, origin: number[], status: object}}
 * @example // a complete gate with its sill's middle at [10, 64, 20], found from its first pillar block:
 * // matchGate(kindAt, 8, 65, 20) // {axis: "x", origin: [10, 64, 20], status: {frame: 14, inside: 0, complete: true}}
 */
export function matchGate(kindAt, x, y, z) {
  let best = null;
  for (const axis of AXES) for (const [a, row] of FRAME_CELLS) {
    const origin = axis === "x" ? [x - a, y - row, z] : [x, y - row, z - a], status = gateStatus(kindAt, axis, origin);
    if (!best || betterGate(status, best.status) > 0) best = {axis, origin, status};
  }
  return best;
}

/**
 * Pure function. The text for a reading that is not complete, in plain words, or null when it is complete.
 *
 * @example gateProblem({frame: 11, inside: 0, complete: false}) // "The frame is missing 3 Cinder Frame blocks."
 * @example gateProblem({frame: 14, inside: 2, complete: false}) // "Something is in the opening. Clear the 3 by 4 space."
 */
export function gateProblem(status) {
  if (status.complete) return null;
  const missing = FRAME_CELLS.length - status.frame;
  if (missing) return `The frame is missing ${missing} Cinder Frame ${missing === 1 ? "block" : "blocks"}.`;
  return `Something is in the opening. Clear the ${OPENING_W} by ${OPENING_H} space.`;
}

/**
 * Pure function. The cells to stamp for a gate built into a world: the frame and its four corners.
 *
 * @example stampCells({axis: "x", origin: [0, 10, 0]}).length // 18
 */
export const stampCells = gate => [...FRAME_CELLS, ...CORNER_CELLS].map(([a, row]) => cellOf(gate, a, row));

/** Pure function. The cells of the opening. @example openingCells({axis: "x", origin: [0, 10, 0]}).length // 12 */
export const openingCells = gate => INSIDE_CELLS.map(([a, row]) => cellOf(gate, a, row));

/**
 * Pure function. The cells a walker needs free on each side of the opening (a 3 wide, 4 tall slab 1 and 2 blocks in front and behind), so an arrival is never inside a wall.
 *
 * @example approachCells({axis: "x", origin: [0, 10, 0]}).length // 48
 */
export function approachCells(gate) {
  const out = [];
  for (const d of [-2, -1, 1, 2]) for (const [a, row] of INSIDE_CELLS) {
    const [x, y, z] = cellOf(gate, a, row);
    out.push(gate.axis === "x" ? [x, y, z + d] : [x + d, y, z]);
  }
  return out;
}

/**
 * Pure function. The unit normal of the opening on one side: for an "x" gate +z (side 1) or -z (side -1), for a "z" gate +x or -x.
 *
 * @example gateNormal("x", 1) // [0, 0, 1]
 */
export const gateNormal = (axis, side) => axis === "x" ? [0, 0, side] : [side, 0, 0];

/**
 * Pure function. Where a traveller steps out: two blocks from the opening's middle on one side, feet on the sill's top.
 *
 * @example arrivalSpot({axis: "x", origin: [10, 64, 20]}, 1) // [10.5, 65, 22.5]
 * @example arrivalSpot({axis: "z", origin: [10, 64, 20]}, -1) // [8.5, 65, 20.5]
 */
export function arrivalSpot(gate, side) {
  const [nx, , nz] = gateNormal(gate.axis, side), [x, y, z] = gate.origin;
  return [x + 0.5 + nx * 2, y + 1, z + 0.5 + nz * 2];
}

/**
 * Pure function. The gate that stands with its sill's middle at the cell (x, y, z) and its opening facing the way a yaw looks (a traveller who steps out of it walks on
 * in their heading: yaw 0 looks toward -z, so they leave on the -z side).
 *
 * @returns {{axis: string, origin: number[], side: number}}
 * @example arrivalGate(10, 64, 20, 0) // {axis: "x", origin: [10, 64, 20], side: -1}
 * @example arrivalGate(10, 64, 20, Math.PI / 2).axis // "z"
 */
export function arrivalGate(x, y, z, yaw) {
  const dx = -Math.sin(yaw), dz = -Math.cos(yaw), alongZ = Math.abs(dz) >= Math.abs(dx);
  return {axis: alongZ ? "x" : "z", origin: [x, y, z], side: alongZ ? Math.sign(dz) || -1 : Math.sign(dx) || -1};
}

/** Pure function. The side (1 or -1) of a gate's plane a point stands on. @example gateSide({axis: "x", origin: [10, 64, 20]}, [10.5, 65, 24]) // 1 */
export function gateSide(gate, p) { const k = gate.axis === "x" ? 2 : 0, c = gate.origin[k] + 0.5; return p[k] >= c ? 1 : -1; }

/**
 * Pure function. The best gate reading among the frame blocks within a few cells of a point (the block a spark struck, or the one a traveller stands in).
 *
 * @param {Function} kindAt @param {number[]} at - [x, y, z] @param {number} [reach]
 * @returns {{axis: string, origin: number[], status: object}|null} null when no frame block is near
 */
export function findGate(kindAt, at, reach = REACH) {
  let best = null, bestD = Infinity;
  for (let dx = -reach; dx <= reach; dx++) for (let dy = -reach; dy <= reach; dy++) for (let dz = -reach; dz <= reach; dz++) {
    const x = at[0] + dx, y = at[1] + dy, z = at[2] + dz;
    if (kindAt(x, y, z) !== "frame") continue;
    const m = matchGate(kindAt, x, y, z), d = Math.hypot(dx, dy, dz), better = best ? betterGate(m.status, best.status) : 1;
    if (better > 0 || (better === 0 && d < bestD)) { best = m; bestD = d; }
  }
  return best;
}

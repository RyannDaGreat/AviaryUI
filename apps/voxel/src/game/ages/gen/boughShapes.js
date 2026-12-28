/**
 * Pure shapes of Greatbough: the spiral stair around the trunk, the radial rooms, and the sap circuit (four wheels, the channels
 * between them and the lamps at their ends). The generator draws them; the sap runtime (mech/bough.js) drives them.
 */
import {BOUGH, BOUGH_RAMP} from "../layouts.js";

/** Radius of the ring the sap channels run on, inside the bark. */
export const SAP_RADIUS = 9.2;
/** Angular spacing between a wheel and its input and output channel cells, and the length (radians) of a channel arc to a lamp. */
const WHEEL_GAP = 0.2, LAMP_ARC = 0.7;
/** The wheel angles (radians): the centres of four of the six rooms, so partitions never touch a wheel. */
export const WHEEL_ANGLES = [2.09, 3.14, 4.19, 5.24];
/** Level (walking height) of each wheel's floor. */
export const WHEEL_LEVELS = [31, 48, 64, 80];

/**
 * Pure function. A cell on the sap ring at an angle and height.
 *
 * @example ringCell(0, 40) // [9, 40, 0]
 */
export const ringCell = (angle, y) => [BOUGH.x + Math.round(SAP_RADIUS * Math.cos(angle)), y, BOUGH.z + Math.round(SAP_RADIUS * Math.sin(angle))];

/**
 * Pure function. Cells on the ring from one angle to another at one height (consecutive duplicates removed).
 *
 * @example arcCells(0, 0.5, 40).length > 1 // true
 */
export function arcCells(a0, a1, y) {
  const out = [], n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 0.04));
  for (let i = 0; i <= n; i++) {
    const c = ringCell(a0 + (a1 - a0) * (i / n), y), last = out[out.length - 1];
    if (!last || last[0] !== c[0] || last[2] !== c[2]) out.push(c);
  }
  return out;
}

/** Pure function. Cells straight up a wall at one angle from y0 to y1 (inclusive, either order). @example verticalCells(0, 40, 42).length // 3 */
export function verticalCells(angle, y0, y1) {
  const [x, , z] = ringCell(angle, 0), out = [];
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) out.push([x, y, z]);
  return out;
}

/**
 * Pure function. The cells strictly between two cells, as a path of face-adjacent steps. Sideways steps come before vertical ones (a channel that
 * hops over a doorway comes down at the far side, not through the doorway), and among sideways steps the one nearest the sap ring wins.
 *
 * @param {number[]} a - [x, y, z]
 * @param {number[]} b - [x, y, z]
 * @returns {number[][]} empty when a and b are the same cell or touch
 *
 * @example cellsBetween([0, 5, 0], [0, 5, 1]) // []
 * @example cellsBetween([0, 5, 0], [0, 5, 3]) // [[0, 5, 1], [0, 5, 2]]
 * @example cellsBetween([0, 5, 0], [0, 7, 0]) // [[0, 6, 0]]
 */
export function cellsBetween(a, b) {
  const out = [], off = c => Math.abs(Math.hypot(c[0] - BOUGH.x, c[2] - BOUGH.z) - SAP_RADIUS);
  let c = a;
  while (c.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) > 1) {
    const moves = [0, 2, 1].filter(i => c[i] !== b[i]).map(i => c.map((v, j) => (j === i ? v + Math.sign(b[i] - v) : v)));
    const sideways = moves.filter(m => m[1] === c[1]);
    c = (sideways.length ? sideways : moves).reduce((best, m) => (off(m) < off(best) ? m : best));
    out.push(c);
  }
  return out;
}

/**
 * Pure function. A list of channel cells made one connected run: the cells are joined to each other and to the two parts the channel runs between by
 * cells in between (a pipe joins its neighbours face to face, so a rounded ring and a hop over a door need their corner cells).
 *
 * @param {number[][]} cells - channel cells in order
 * @param {number[]|null} from - the cell of the part before the channel (a wheel), or null
 * @param {number[]|null} to - the cell of the part after it
 * @returns {number[][]} the channel cells with the missing ones added (no duplicates)
 *
 * @example connectRun([[0, 5, 0], [1, 5, 1]], null, null) // [[0, 5, 0], [1, 5, 0], [1, 5, 1]] or the other corner (the one nearer the ring)
 */
export function connectRun(cells, from, to) {
  const chain = [...(from ? [from] : []), ...cells, ...(to ? [to] : [])], seen = new Set(), out = [];
  const add = c => { const k = c.join(","); if (!seen.has(k)) { seen.add(k); out.push(c); } };
  chain.forEach((c, i) => {
    if (i > 0) cellsBetween(chain[i - 1], c).forEach(add);
    if (c !== from && c !== to) add(c);
  });
  return out;
}

/**
 * Pure function. The sap circuit: wheel positions, the segments of channel (each a list of cells), and the lamps.
 * Segment ids: s0 (source to wheel 0), a0 b0 (wheel 0 left and right), a1 b1, a2 b2, a3 b3.
 * Wheel i sends sap along segment `a<i>` in state 0 (A) and `b<i>` in state 1 (B). Segment a0 ends at the input of wheel 1,
 * a1 at wheel 2, b2 at wheel 3. Lamps: decoys d0, d1, d3 (ends of b0, b1, b3), the motor m (end of a2), the crown c (end of a3).
 *
 * @returns {{wheels: number[][], segments: Object<string, number[][]>, lamps: Object<string, number[]>, source: number[]}}
 */
export function sapPlan() {
  const A = WHEEL_ANGLES, F = WHEEL_LEVELS, wy = i => F[i] + 1;
  const wheels = A.map((a, i) => ringCell(a, wy(i)));
  const inAngle = i => A[i] - WHEEL_GAP, outA = i => A[i] + WHEEL_GAP;
  const segments = {};
  segments.s0 = arcCells(A[0] - 0.7, inAngle(0), wy(0));
  const climb = (i, j) => [...verticalCells(outA(i), wy(i), wy(j)), ...arcCells(outA(i), inAngle(j), wy(j))]; // a wheel's A output climbs to the next wheel's input
  segments.a0 = overDoors(climb(0, 1)); segments.a1 = climb(1, 2); // a0 would cross the second landing's stair door
  segments.b2 = [...verticalCells(A[2], wy(2) + 1, wy(3)), ...arcCells(A[2], inAngle(3), wy(3))];
  segments.a2 = arcCells(outA(2), outA(2) + LAMP_ARC, wy(2));
  segments.a3 = arcCells(outA(3), outA(3) + LAMP_ARC, wy(3));
  for (const i of [0, 1, 3]) segments[`b${i}`] = verticalCells(A[i], wy(i) + 1, wy(i) + 3);
  const last = id => segments[id][segments[id].length - 1];
  const lamps = {d0: last("b0"), d1: last("b1"), d3: last("b3"), m: last("a2"), c: last("a3")};
  // the lamp sits in the last cell of its segment, so the segment's own cells exclude it
  for (const [id, key] of [["b0", "d0"], ["b1", "d1"], ["b3", "d3"], ["a2", "m"], ["a3", "c"]]) segments[id] = segments[id].slice(0, -1);
  // pipes join face to face: each channel is made one connected run from the part it leaves to the part it ends at
  const [w0, w1, w2, w3] = wheels, ends = {s0: [null, w0], a0: [w0, w1], a1: [w1, w2], b2: [w2, w3], a2: [w2, lamps.m], a3: [w3, lamps.c], b0: [w0, lamps.d0], b1: [w1, lamps.d1], b3: [w3, lamps.d3]};
  for (const [id, [from, to]] of Object.entries(ends)) segments[id] = connectRun(segments[id], from, to);
  return {wheels, segments, lamps, source: segments.s0[0]};
}

/**
 * Pure function. Steps of the spiral stair: angle, walking height `top` and whether the step is a half block (slab).
 * Steps inside the gap are left out.
 *
 * @returns {Array<{angle: number, top: number, slab: boolean}>}
 *
 * @example rampSteps()[0].top // 31.5
 */
export function rampSteps() {
  const {steps, arc, rise, y0, start, r0, r1, gapFrom, gapTo} = BOUGH_RAMP, mid = (r0 + r1) / 2, out = [];
  for (let i = 0; i < steps; i++) {
    const top = y0 + rise * (i + 1);
    if (top > gapFrom && top < gapTo) continue;
    out.push({angle: start + (i * arc) / mid, top, slab: Math.abs(top - Math.round(top)) > 0.25});
  }
  return out;
}

/** Pure function. The ramp angle at which the stair's walking height equals `y` (the door of that level), or null. */
export function doorAngle(y) {
  const s = rampSteps().find(step => Math.abs(step.top - y) < 0.01);
  return s ? s.angle : null;
}

/** Initial wheel states: 0 sends sap along A, 1 along B. All wheels start on B except the third (it feeds the lift motor). */
export const SAP_START = [1, 1, 0, 1];

/**
 * Pure function. Which segments and lamps carry sap for a set of wheel states.
 *
 * @param {number[]} states - wheel states (0 A, 1 B), four of them
 * @returns {{segments: Set<string>, lamps: Set<string>}}
 *
 * @example [...litState([1, 1, 0, 1]).lamps] // ["d0"]
 * @example [...litState([0, 0, 0, 1]).lamps].sort() // ["m"]
 * @example [...litState([0, 0, 1, 0]).lamps] // ["c"]
 */
export function litState(states) {
  const segments = new Set(["s0"]), lamps = new Set();
  let input = true;
  const feed = (i, nextWhenA, nextWhenB) => {
    const id = states[i] === 0 ? `a${i}` : `b${i}`;
    if (input) segments.add(id);
    input = input && (states[i] === 0 ? nextWhenA : nextWhenB);
  };
  feed(0, true, false); feed(1, true, false); feed(2, false, true); feed(3, false, false);
  const map = {b0: "d0", b1: "d1", b3: "d3", a2: "m", a3: "c"};
  for (const [seg, lamp] of Object.entries(map)) if (segments.has(seg)) lamps.add(lamp);
  return {segments, lamps};
}

/** The carved stair door spans about 0.1 rad each side of its angle; the cells of the sap ring are rounded, so a channel keeps 0.2 rad clear. The channel hops this many blocks over a door. */
const DOOR_HALF = 0.2, DOOR_LIFT = 2;

/**
 * Pure function. Raises the cells of a sap channel that lie in a stair door's doorway (at the walking height of a landing, y = floor + 1)
 * over the doorway, with a riser on the neighbouring cells, so the channel crosses the door at head height + 1 instead of blocking it.
 *
 * @param {number[][]} cells - [x, y, z] cells in channel order
 * @returns {number[][]}
 *
 * @example overDoors([[0, 5, 0]]) // [[0, 5, 0]] (no door there)
 */
export function overDoors(cells) {
  const inDoor = ([x, y, z]) => {
    const floor = BOUGH.floors.find(F => y === F + 1), door = floor === undefined ? null : floor === BOUGH.floors[0] ? BOUGH_RAMP.start - 0.35 : doorAngle(floor);
    if (door === null) return false;
    const d = Math.atan2(z - BOUGH.z, x - BOUGH.x) - (door % (2 * Math.PI));
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < DOOR_HALF;
  };
  const flags = cells.map(inDoor), out = [];
  cells.forEach(([x, y, z], i) => {
    if (flags[i]) { out.push([x, y + DOOR_LIFT, z]); return; }
    out.push([x, y, z]);
    if (flags[i - 1] || flags[i + 1]) for (let k = 1; k <= DOOR_LIFT; k++) out.push([x, y + k, z]);
  });
  return out;
}

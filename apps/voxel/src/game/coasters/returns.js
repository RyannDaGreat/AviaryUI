/**
 * The way back of a coaster (owner R297: "there should also be some portal that lets you go from the end to the beginning"). A great coaster is a line, not a circuit: it ends where its course ends,
 * which may be thousands of blocks from the station it started at. So each end station has a RETURN GATE beside its deck: a ring gate (gates/frame.js) the player walks out of the car to, and the pair
 * of the two ends is a same-world portal pair (portals.js, the machinery of the ring gates and of the Tardis's door): walking into either horizon comes out of the other, seamlessly, with both ends kept loaded.
 *
 * This file is the part the planner worker needs (where the gates stand, what is drawn for them); the pair of portals and the run time are in returns_runtime.js (main thread only).
 */
import {ID} from "../blocks.js";
import {cellOf, RING_CELLS} from "../gates/frame.js";
import {DECK_HALF, stationZones} from "./tunnels.js";

/** Blocks from the middle of the track to the middle of a return gate: the deck's edge, then a pad of PAD_HALF either side of the gate, so the pad touches the deck. */
export const RETURN_SIDE = DECK_HALF + 4, PAD_HALF = 3;
/** Rows over the pad that are cleared in front of and behind the gate (a walker is 2 blocks tall; the ring's inside is 5). */
const CLEAR_ROWS = 5;
/** Blocks over the pad's level that a return gate's drawing reaches (the ring is 6 rows, and the cleared space one more). */
export const RETURN_TOP = 8;
/** Blocks of the pad that a gate stands over the ground it is built on before the pad rests on posts (as the deck, tunnels.js drawStation). */
const PAD_FILL = 3;

/**
 * Pure function. The return gate beside a station: a ring gate RETURN_SIDE blocks to the right of the track (looking the way it runs), on the level of the deck, its horizon facing the track.
 *
 * @param {(i: number) => number[]} pointAt - sample i of the course, [x, y, z] @param {number} h - blocks between samples @param {{from: number, to: number}} zone - the station, blocks along the course
 * @returns {{axis: string, origin: number[], side: number, centre: number[], s: number}} `side`: the sign of the horizon's normal (the way a walker leaves it), `centre`: the middle of the pad, `s`: blocks along the course of its station
 *
 * @example
 * // a station on a track that runs north (-z) at x 100, deck level 63: the gate is 6 blocks to the east, in the plane x = 106, facing west
 * const g = returnGateOf(i => [100.5, 64.25, -i * 4], 4, {from: 0, to: 12}); [g.axis, g.origin[0], g.origin[1], g.side] // ["z", 106, 63, -1]
 */
export function returnGateOf(pointAt, h, {from, to}) {
  const i = Math.round((from + to) / 2 / h), p = pointAt(i), q = pointAt(i + 1), dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz) || 1, t = [dx / l, dz / l], right = [-t[1], t[0]];
  const gx = p[0] + right[0] * RETURN_SIDE, gz = p[2] + right[1] * RETURN_SIDE, floorY = Math.floor(p[1] - 0.25) - 1;
  const axis = Math.abs(right[1]) >= Math.abs(right[0]) ? "x" : "z", toward = axis === "x" ? -right[1] : -right[0]; // the horizon faces the track
  return {axis, origin: [Math.floor(gx), floorY, Math.floor(gz)], side: toward >= 0 ? 1 : -1, centre: [Math.floor(gx), floorY, Math.floor(gz)], s: (from + to) / 2};
}

/**
 * Pure function. The return gates of a course: [start, end].
 *
 * @param {(i: number) => number[]} pointAt @param {number} h @param {number} length - of the course
 * @returns {Array<ReturnType<typeof returnGateOf>>}
 */
export const returnGatesOf = (pointAt, h, length) => stationZones(length).map(zone => returnGateOf(pointAt, h, zone));

/** Pure function. The world rectangle [x0, z0, x1, z1] a return gate's drawing covers (its pad and the cleared space round the ring). @example gateRect({origin: [10, 5, 20]}) // [6, 16, 14, 24] */
export const gateRect = ({origin}) => [origin[0] - PAD_HALF - 1, origin[2] - PAD_HALF - 1, origin[0] + PAD_HALF + 1, origin[2] + PAD_HALF + 1];

/**
 * Command. Draws a return gate into a column: a pad of planks round it on the level of the deck (on posts where the ground is far under), the space round the ring cleared, the thirteen ring
 * blocks, and a lantern on the corners of the pad.
 *
 * @param {object} b - column builder (inside, groundAt, set, fill) @param {{axis: string, origin: number[]}} gate
 */
export function drawReturnGate(b, gate) {
  const [ox, floorY, oz] = gate.origin, along = gate.axis === "x" ? [1, 0] : [0, 1], across = [along[1], along[0]];
  for (let a = -PAD_HALF; a <= PAD_HALF; a++) for (let c = -PAD_HALF; c <= PAD_HALF; c++) {
    const x = ox + along[0] * a + across[0] * c, z = oz + along[1] * a + across[1] * c;
    if (!b.inside(x, z)) continue;
    const ground = b.groundAt(x, z);
    b.fill(x, Math.max(ground, floorY - PAD_FILL), z, x, floorY, z, ID.oak_planks);
    if (floorY - ground > PAD_FILL && (x + z) % 3 === 0) b.fill(x, ground - 1, z, x, floorY - 1, z, ID.oak_log);
    for (let y = floorY + 1; y <= floorY + CLEAR_ROWS + 1; y++) b.set(x, y, z, 0); // the walking space round the ring (the ring is drawn after)
  }
  for (const [a, row] of RING_CELLS) { const [x, y, z] = cellOf(gate, a, row); if (b.inside(x, z)) b.set(x, y, z, ID.gate_ring); }
  for (const [a, c] of [[-PAD_HALF, -PAD_HALF], [PAD_HALF, -PAD_HALF], [-PAD_HALF, PAD_HALF], [PAD_HALF, PAD_HALF]]) {
    const x = ox + along[0] * a + across[0] * c, z = oz + along[1] * a + across[1] * c;
    if (b.inside(x, z)) b.set(x, floorY + 1, z, ID.lantern);
  }
}

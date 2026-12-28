/**
 * Pure helpers of the test facility: launch arcs, the light bridge trace, a box test and a few mirror helpers.
 * Nothing here touches the world; the runtime hands in a `solid(x, y, z)` query and the portal list.
 */
import {GRAVITY, BRIDGE_MAX} from "./constants.js";
import {PORTAL_W, PORTAL_H} from "../portals.js";

/**
 * Pure function. Velocity [vx, vy, vz] (blocks per second) that sends a body from `from` to `to` along a parabola whose highest point
 * is `apexY` (world y), under gravity `g`. The flight time follows from the rise and the fall.
 *
 * @param {number[]} from - [x, y, z] of the feet at the launch
 * @param {number[]} to - [x, y, z] of the feet at the landing
 * @param {number} apexY - height of the highest point; must be above both ends
 * @param {number} [g] - gravity in blocks per second squared
 * @returns {{vel: number[], time: number}}
 *
 * @example ballistic([0, 0, 0], [10, 0, 0], 4).time.toFixed(2) // "1.03"
 * @example ballistic([0, 0, 0], [10, 0, 0], 4).vel.map(v => +v.toFixed(1)) // [9.7, 15.5, 0]
 */
export function ballistic(from, to, apexY, g = GRAVITY) {
  const rise = apexY - from[1], fall = apexY - to[1];
  if (rise <= 0 || fall < 0) throw new Error(`ballistic: the apex ${apexY} must lie above the launch ${from[1]} and the landing ${to[1]}`);
  const vy = Math.sqrt(2 * g * rise), time = vy / g + Math.sqrt(2 * fall / g);
  return {vel: [(to[0] - from[0]) / time, vy, (to[2] - from[2]) / time], time};
}

/**
 * Pure function. Whether a point lies inside an inclusive block box {x0, y0, z0, x1, y1, z1} (cells, so the box reaches x1 + 1).
 *
 * @example inBox({x0: 0, y0: 0, z0: 0, x1: 2, y1: 2, z1: 2}, [2.9, 1, 0.1]) // true
 * @example inBox({x0: 0, y0: 0, z0: 0, x1: 2, y1: 2, z1: 2}, [3.1, 1, 0.1]) // false
 */
export const inBox = (b, [x, y, z]) => x >= b.x0 && x < b.x1 + 1 && y >= b.y0 && y < b.y1 + 1 && z >= b.z0 && z < b.z1 + 1;

/**
 * Pure function. The boxes that make up "inside the facility" (where the steward may talk): every room grown by `pad` blocks on the sides and
 * top (its hull) and by `depth` below (its pits), every lift shaft from under its low plate to above its top stop, and every entry zone the
 * plan lists (the surface entrance and its shaft). Each box is inclusive in cells (see `inBox`) and carries the kind of thing it covers.
 *
 * @param {{rooms: object[], lifts: object[], entries?: object[]}} lab - plan.js lab: rooms {x0..z1}, lifts {x, z, half, yTopFloor, yBotFloor}, entries {x0..z1}
 * @param {number} pad - blocks around a room
 * @param {number} depth - blocks under a room floor
 * @returns {Array<{kind: "room"|"lift"|"entry", x0: number, y0: number, z0: number, x1: number, y1: number, z1: number}>}
 *
 * @example facilityZones({rooms: [{x0: 0, y0: 10, z0: 0, x1: 4, y1: 16, z1: 4}], lifts: []}, 2, 6)[0] // {kind: "room", x0: -2, y0: 4, z0: -2, x1: 6, y1: 18, z1: 6}
 * @example facilityZones({rooms: [], lifts: [{x: 5, z: 5, half: 1, yTopFloor: 30, yBotFloor: 10}]}, 2, 6)[0].y1 // 33
 */
export function facilityZones(lab, pad, depth) {
  const LIFT_HEADROOM = 3; // a rider's head above the top stop
  return [
    ...lab.rooms.map(r => ({kind: "room", x0: r.x0 - pad, y0: r.y0 - depth, z0: r.z0 - pad, x1: r.x1 + pad, y1: r.y1 + pad, z1: r.z1 + pad})),
    ...lab.lifts.map(l => ({kind: "lift", x0: l.x - l.half - 1, y0: l.yBotFloor - 2, z0: l.z - l.half - 1, x1: l.x + l.half + 1, y1: l.yTopFloor + LIFT_HEADROOM, z1: l.z + l.half + 1})),
    ...(lab.entries ?? []).map(e => ({kind: "entry", x0: e.x0, y0: e.y0, z0: e.z0, x1: e.x1, y1: e.y1, z1: e.z1})),
  ];
}

/**
 * Pure function. The facing of a part (0..7 clockwise from north) after the east-west mirror of a west-to-east plan: east and west swap.
 *
 * @example mirrorFacingEW(2) // 6 (east becomes west)
 * @example mirrorFacingEW(1) // 7 (north-east becomes north-west)
 * @example mirrorFacingEW(0) // 0 (north stays)
 */
export const mirrorFacingEW = f => (8 - f) % 8;

/**
 * Pure function. The wall cells behind a wall portal's opening (PORTAL_W wide along its right axis, PORTAL_H tall: 1 by 2), and the row of
 * its lowest cell. A portal {c, n, u, r} (portals.js) has its centre c on the face of the wall, mid-cell along r (odd width) and on a
 * cell edge up the wall (even height).
 *
 * @param {{c: number[], n: number[], r: number[]}} P
 * @returns {{cells: number[][], y0: number}|null} null for a floor or ceiling portal (a bridge only runs through walls)
 *
 * @example wallCells({c: [10, 6, 4.5], n: [-1, 0, 0], r: [0, 0, 1]}).cells // [[10, 5, 4], [10, 6, 4]] (the wall block behind a west-facing face at x = 10)
 * @example wallCells({c: [10, 6, 4.5], n: [-1, 0, 0], r: [0, 0, 1]}).y0 // 5
 */
export function wallCells(P) {
  if (P.n[1] !== 0) return null;
  const y0 = Math.round(P.c[1] - PORTAL_H / 2), cells = [], side = i => i - (PORTAL_W - 1) / 2;
  for (let i = 0; i < PORTAL_W; i++) for (let j = 0; j < PORTAL_H; j++) cells.push([Math.floor(P.c[0] + P.r[0] * side(i) - P.n[0] * 0.5), y0 + j, Math.floor(P.c[2] + P.r[2] * side(i) - P.n[2] * 0.5)]);
  return {cells, y0};
}

/**
 * Pure function. Where a wall cell of portal A's opening comes out of portal B: the cell in front of B on the same row and the mirrored side
 * (a gate flips left and right).
 *
 * @param {object} A - portal entered
 * @param {object} B - portal left
 * @param {number[]} cell - [x, y, z] wall cell of A's opening
 * @returns {number[]} [x, y, z] cell in front of B
 *
 * @example exitCell({c: [10, 6, 4.5], n: [-1, 0, 0], r: [0, 0, 1]}, {c: [0, 6, 8.5], n: [1, 0, 0], r: [0, 0, -1]}, [10, 5, 4]).join() // "0,5,8" (the cell in front of B, whose wall block is at x = -1)
 */
export function exitCell(A, B, cell) {
  const s = (cell[0] + 0.5 - A.c[0]) * A.r[0] + (cell[2] + 0.5 - A.c[2]) * A.r[2];
  const row = cell[1] - wallCells(A).y0, y0 = wallCells(B).y0;
  return [Math.floor(B.c[0] + B.r[0] * -s + B.n[0] * 0.5), y0 + row, Math.floor(B.c[2] + B.r[2] * -s + B.n[2] * 0.5)];
}

/**
 * Pure function. The cells of a light bridge, traced from an emitter along a horizontal direction.
 *
 * The bridge is a strip of `width` cells (lanes) on one layer. It runs cell by cell on the lanes that are free ahead (a lane stops at an
 * obstacle, the strip ends when no lane is free). Where lanes meet the walls of a wall portal's opening that faces the strip, those lanes go on
 * out of the linked portal (same row, sides flipped) and the others end. A portal pair carries both ways.
 *
 * @param {object} o
 * @param {number[]} o.at - [x, y, z] cell of the emitter
 * @param {number[]} o.dir - [dx, dz] unit step
 * @param {number} o.width - strip width in cells (odd, centred on the emitter line)
 * @param {(x: number, y: number, z: number) => boolean} o.free - whether a cell lets the bridge through
 * @param {Array<object|null>} [o.portals] - the two portals (portals.js shape) or nulls
 * @param {number} [o.max] - most steps of the run
 * @returns {number[][]} [x, y, z] cells of the bridge (the emitter's cell is not one of them)
 *
 * @example traceBridge({at: [0, 5, 0], dir: [1, 0], width: 3, free: (x) => x < 4}).length // 9
 */
export function traceBridge({at, dir, width, free, portals = [], max = BRIDGE_MAX}) {
  const cells = [], seen = new Set(), half = (width - 1) / 2, pair = portals.length === 2 && portals[0] && portals[1] ? portals : null;
  let step = [...dir], y = at[1], origin = [at[0], at[2]], lanes = Array.from({length: width}, (_, i) => i - half);
  const latOf = s => [-s[1], s[0]];
  for (let run = 0; run < max; run++) {
    const lat = latOf(step), next = [origin[0] + step[0], origin[1] + step[1]];
    const at2 = l => [next[0] + lat[0] * l, y, next[1] + lat[1] * l];
    const open = lanes.filter(l => free(...at2(l)));
    const gate = pair && pair.find(P => wallCells(P) && P.n[0] === -step[0] && P.n[2] === -step[1] && lanes.some(l => !open.includes(l) && wallCells(P).cells.some(w => w.join() === at2(l).join())));
    if (!gate) { // no gate: the free lanes grow, and the strip ends when none is free
      if (!open.length) break;
      for (const l of open) { const c = at2(l), key = c.join(); if (!seen.has(key)) { seen.add(key); cells.push(c); } }
      origin = next; lanes = open;
      continue;
    }
    const to = pair[1 - pair.indexOf(gate)], toWall = wallCells(to);
    const covered = lanes.map(at2).filter(c => wallCells(gate).cells.some(w => w.join() === c.join()));
    if (!toWall || !covered.length) break;
    const out = covered.map(c => exitCell(gate, to, c)), nstep = [to.n[0], to.n[2]], nlat = latOf(nstep);
    const first = out[0];
    step = nstep; y = first[1];
    lanes = out.map(c => (c[0] - first[0]) * nlat[0] + (c[2] - first[2]) * nlat[1]);
    origin = [first[0] - nstep[0], first[2] - nstep[1]];
  }
  return cells;
}

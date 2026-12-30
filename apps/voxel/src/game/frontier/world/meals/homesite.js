/**
 * The eating place of a house in world coordinates: where each person of the household sits, where their dish stands on the table, where the pantry counter and the hearth are stood at, and
 * the way a person walks between them through the hall (over open cells, round the furniture). All read from the one hall plan (hall.js, drawn by homes.js), so the meal walks where the furniture is.
 *
 * Glossary: site = the world coordinates of one house's hall; stand = where a person's feet are; slot = one of the places on the pantry counter where a dish waits; face = unit vector [x, z] a person looks along;
 * cell = a hall cell [u, v] (homes.js), world(u + 0.5, v + 0.5) is its centre. Every number here is invented and not approved by owner.
 */
import {lotDesign, homeFrame} from "../homepaint.js";
import {routeOver} from "./grid.js";
import {BENCH_SIDE} from "./hall.js";
import {SEAT_SHIFT} from "./seatpose.js";

/** Blocks from the seat's centre to the dish on the table (the slab's near edge is 0.5 away and a dish is about 0.35 wide: the dish stands just inside the edge), and across to the right of the sitter (the right hand reaches the dish, the arm is not crossed). */
export const DISH_AHEAD = 0.62, DISH_ASIDE = 0.2;
/** Blocks a person at the pantry counter stands towards it from the middle of their cell, so a hand reaches the counter top. */
export const COUNTER_SHIFT = 0.33;
/**
 * The dishes are kept in the pantry counter (a cupboard in it): a gnome's shoulder (0.8) is lower than the counter top (1.0), so nobody could lift a dish off the top, but everybody reaches the cupboard
 * at DRAWER_HEIGHT. DRAWER_DEPTH = blocks the dish lies behind the counter's front face (inside the block, so it is not seen until the hand brings it out).
 */
export const DRAWER_HEIGHT = 0.5, DRAWER_DEPTH = 0.35;
/** Height (blocks above the floor block) of a pantry counter's top and of a table's top. */
export const COUNTER_TOP = 1, TABLE_SURFACE = 14 / 16;
/** Blocks a person stands to the left of the cupboard's middle, so the dish is in front of their right shoulder (a gnome's shoulder is about 0.3 off its middle). */
const SHOULDER_ALIGN = 0.3;

/** The sites already worked out, by lot: a lot's design never changes while it stands. */
const SITES = new WeakMap();

/** Pure function. A unit vector. @example unit([3, 4]) // [0.6, 0.8] */
const unit = ([x, z]) => { const d = Math.hypot(x, z) || 1; return [x / d, z / d]; };
/** Pure function. The vector to the right of a facing vector (a figure facing (fx, fz) has its right hand at (-fz, fx)). @example rightOf([0, -1]) // [1, 0] */
export const rightOf = ([fx, fz]) => [-fz, fx];

/**
 * Query. The eating place of a house lot.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string, home?: object}} lot - a house lot
 * @returns {{seats: Array<{stand: number[], face: number[], dish: number[], top: number, cell: number[]}>, larder: {stand: number[], face: number[], drawer: number[], top: number}, hearth: {stand: number[], face: number[]},
 *   out: number[], door: number[], lane: number[], walk: (from: number[], to: number[]) => number[][], contains: (x: number, z: number) => boolean}}
 *   seats in the order the household fills them (hall.js); out = the cell centre outside the door, door = in the doorway, lane = inside the door; walk(from, to) = waypoints after `from` up to `to` over the hall's open cells
 * @example homeSite({x0: 0, z0: 0, x1: 8, z1: 8, face: "s", home: {people: [{id: 1, age: 30, slot: 0, partner: null}, {id: 2, age: 30, slot: 1, partner: 1}], tier: 1}}).seats.length // 2
 */
export function homeSite(lot) {
  if (!SITES.has(lot)) SITES.set(lot, buildSite(lot));
  return SITES.get(lot);
}

/** Query. homeSite without the cache. @param {object} lot - as homeSite @returns {object} as homeSite */
function buildSite(lot) {
  const d = lotDesign(lot), fr = homeFrame(lot, d.W, d.D), hall = d.hall, iw = d.W - 2, rows = d.hallRows;
  const at = ([u, v]) => fr.world(u + 0.5, v + 0.5);
  const seatKeys = new Set(hall.seats.map(s => s.u + "," + s.v)), blocked = hall.blocked;
  const inHall = (u, v) => (u >= 1 && u <= iw && v >= 1 && v <= rows) || (u === d.doorU && (v === 0 || v === -1));
  const open = (u, v) => inHall(u, v) && !blocked.has(u + "," + v) && !seatKeys.has(u + "," + v);
  const nearestCell = p => { let best = null, bestD = Infinity; for (let u = 1; u <= iw; u++) for (let v = 0; v <= rows; v++) { const c = at([u, v]), e = Math.hypot(c[0] - p[0], c[1] - p[1]); if (e < bestD) { bestD = e; best = [u, v]; } } return best; };
  const cellRoute = (a, b) => routeOver(open, a, b) ?? routeOver((u, v) => inHall(u, v) && (!blocked.has(u + "," + v) || seatKeys.has(u + "," + v)), a, b); // a deep seat is reached past a seat that is empty then (hall.js: seats are filled deepest first)
  const walk = (from, to) => {
    const a = nearestCell(from), b = nearestCell(to), cells = cellRoute(a, b);
    if (!cells) throw new Error(`homeSite: no way through the hall from ${a} to ${b}`);
    return [...cells.slice(1, -1).map(at), to];
  };
  const seats = hall.seats.map(s => {
    const centre = at([s.u, s.v]), tc = at(s.table), face = unit([tc[0] - centre[0], tc[1] - centre[1]]), right = rightOf(face), side = (s.side ?? 0) * BENCH_SIDE;
    return {cell: [s.u, s.v], top: s.top, face, stand: [centre[0] + face[0] * SEAT_SHIFT + right[0] * side, centre[1] + face[1] * SEAT_SHIFT + right[1] * side],
      dish: [centre[0] + face[0] * DISH_AHEAD + right[0] * (side + DISH_ASIDE), centre[1] + face[1] * DISH_AHEAD + right[1] * (side + DISH_ASIDE)]};
  });
  const counter = at(hall.larder.cell), cstand = at(hall.larder.stand), cface = unit([counter[0] - cstand[0], counter[1] - cstand[1]]), cright = rightOf(cface);
  const drawer = [counter[0] - cface[0] * DRAWER_DEPTH, counter[1] - cface[1] * DRAWER_DEPTH];
  const hstand = at(hall.hearth.stand), hhearth = at(hall.hearth.cell), hface = unit([hhearth[0] - hstand[0], hhearth[1] - hstand[1]]);
  const door = at([d.doorU, 0]), box = [at([0, 0]), at([d.W - 1, d.D - 1])]; // the whole house
  const x0 = Math.min(box[0][0], box[1][0]) - 0.5, x1 = Math.max(box[0][0], box[1][0]) + 0.5, z0 = Math.min(box[0][1], box[1][1]) - 0.5, z1 = Math.max(box[0][1], box[1][1]) + 0.5;
  return {seats, hall, design: d,
    larder: {stand: [cstand[0] + cface[0] * COUNTER_SHIFT - cright[0] * SHOULDER_ALIGN, cstand[1] + cface[1] * COUNTER_SHIFT - cright[1] * SHOULDER_ALIGN], face: cface, drawer, top: COUNTER_TOP},
    hearth: {stand: [hstand[0] + hface[0] * COUNTER_SHIFT, hstand[1] + hface[1] * COUNTER_SHIFT], face: hface},
    out: at([d.doorU, -1]), door, lane: at([d.doorU, 1]), walk, cellAt: nearestCell, contains: (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1};
}

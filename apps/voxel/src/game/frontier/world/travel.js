/**
 * Where a traveller of the Frontier is at a clock: pure functions, no three.js. The sim says a journey leaves town A on sim day `start` and
 * arrives in town B at sim day `end` (snapshot.travellers, travellers.js); the world draws the party on the road, and their place is a
 * function of the clock alone (never of a timer), so a jump of years puts every party where the sim has it.
 *
 * The sim's pace is 0.08 to 0.17 blocks per second at 1x, far below a gnome's walk. So a party walks at its natural pace in legs and spends the
 * rest of the day in stops, and camps at night. At the start of every sim day a party stands exactly where the sim's linear progress puts it;
 * during the day it walks that day's share of the road. Every number here is invented, not approved by owner.
 *
 * Glossary: leg = one walk from one town to the next (the sim's start and end day); day share = the road length divided by the days of the
 * leg; stride = one stretch walked between two stops; window = the part of a sim day a party is on the move (morning to sunset); camp = the
 * night stop, with a fire.
 */
import {walkAlong} from "./pathfind.js";
import {DAY_SECONDS} from "../../weather/model.js";

/** Walking pace (blocks per second) on foot (the same as the residents') and with a handcart. */
export const FOOT_SPEED = 1.7, CART_SPEED = 1.2;
/** Share of a sim day a party is on the move: the sim day starts at time of day 0.1 (calendar.js START_TIME) and sunset is at 0.5. */
export const WINDOW = 0.4;
/** Blocks walked between two stops. */
export const STRIDE = 45;
/** Seconds in a game day: the game's own (weather/model.js DAY_SECONDS, the same as game.js), re-exported so there is one copy here. */
export {DAY_SECONDS};
/** What a party does in a stop on foot, and what it does besides when it pulls a cart. */
export const FOOT_STOPS = ["rests by the road", "eats some bread", "drinks from a flask", "ties a boot", "looks at the sky"];
export const CART_STOPS = ["checks the load", "mends a wheel", "rests in the shade of the cart", "greases an axle"];
/** What a party does at night. */
export const CAMP = "sits by the camp fire";

/**
 * Pure function. A number in [0, 1) from three integers (the same inputs always give the same number).
 * @param {number} a @param {number} b @param {number} c
 * @returns {number}
 * @example hash3(1, 2, 3) === hash3(1, 2, 3) // true
 */
export function hash3(a, b, c) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/**
 * Pure function. Length of a polyline.
 * @param {number[][]} pts - [[x, z], ...]
 * @returns {number}
 * @example polyLength([[0, 0], [3, 4], [3, 10]]) // 11
 */
export function polyLength(pts) {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return len;
}

/**
 * Pure function. Where a party is after walking `dist` blocks of a polyline (the end if it is longer).
 * @param {number[][]} pts - [[x, z], ...] at least two points @param {number} dist
 * @returns {{x: number, z: number, dx: number, dz: number}} position and unit heading
 * @example pointAt([[0, 0], [10, 0], [10, 10]], 15) // {x: 10, z: 5, dx: 0, dz: 1}
 */
export function pointAt(pts, dist) {
  const {x, z, dx, dz} = walkAlong(pts[0], pts.slice(1), dist);
  return {x, z, dx, dz};
}

/**
 * Pure function. How far along a leg of `len` blocks a party is, and what it is doing, `t` days after the leg started.
 *
 * Day k of the leg runs from `len * k / days` to `len * (k + 1) / days`. In the morning window the day's share is walked in strides with
 * stops between, spaced evenly through the window; after the window the party camps where the share ended. A stride is walked at `speed`
 * unless the window is too short for that (very short roads, long days), then as fast as it needs.
 *
 * @param {number} len - blocks of the leg @param {number} days - whole sim days the leg takes (at least 1) @param {number} t - days since the leg began
 * @param {number} speed - blocks per second the party walks at @param {number} key - integer that picks the stops' kinds
 * @param {number} [daySeconds]
 * @returns {{s: number, moving: boolean, stop: number|null, night: boolean, done: boolean, arrived: number|null}} s = blocks from the start; stop = index of the stop in the day (kind from `key`), null when moving or camping; arrived = seconds since the party reached the end (last day only), else null
 * @example progressAt(500, 5, 0, 1.2, 1) // {s: 0, moving: true, stop: null, night: false, done: false, arrived: null}
 * @example progressAt(500, 5, 1, 1.2, 1).s // 100 (a new day starts where the share of the day before ended)
 * @example progressAt(500, 5, 0.9, 1.2, 1) // {s: 100, moving: false, stop: null, night: true, done: false, arrived: null}
 * @example progressAt(500, 5, 4.39, 1.2, 1).arrived > 0 // true (the last stride ended before the window did)
 * @example progressAt(500, 5, 5, 1.2, 1).done // true
 */
export function progressAt(len, days, t, speed, key, daySeconds = DAY_SECONDS) {
  if (t >= days) return {s: len, moving: false, stop: null, night: false, done: true, arrived: null};
  const k = Math.floor(t), u = t - k, share = len / days, base = share * k;
  if (u >= WINDOW) return {s: base + share, moving: false, stop: null, night: k < days - 1, done: false, arrived: k === days - 1 ? Infinity : null};
  const strides = Math.max(1, Math.ceil(share / STRIDE)), stride = share / strides, period = WINDOW / strides;
  const walking = Math.min(stride / speed / daySeconds, period), i = Math.min(strides - 1, Math.floor(u / period)), w = u - i * period;
  if (w < walking) return {s: base + i * stride + stride * w / walking, moving: true, stop: null, night: false, done: false, arrived: null};
  const last = k === days - 1 && i === strides - 1; // the last stride of the last day has ended: the party is there
  return {s: base + (i + 1) * stride, moving: false, stop: last ? null : i + k * strides, night: false, done: false, arrived: last ? (w - walking) * daySeconds : null};
}

/**
 * Pure function. What a party at a stop is doing (a text for the click card), from the kinds a pace allows.
 * @param {number} stop - progressAt's stop index @param {number} key - integer @param {boolean} cart - pulls a cart
 * @returns {string}
 * @example stopText(3, 7, false) // one of FOOT_STOPS
 */
export function stopText(stop, key, cart) {
  const kinds = cart ? [...FOOT_STOPS, ...CART_STOPS] : FOOT_STOPS;
  return kinds[Math.floor(hash3(key, stop, 5) * kinds.length)];
}

/**
 * Pure function. The share of a leg's time a party is walking at 1x, over the sim's whole days (not only the window).
 * @param {number} len @param {number} days @param {number} speed
 * @returns {number} 0..1
 * @example movingShare(560, 5, 1.2) // 0.1296...
 */
export function movingShare(len, days, speed) {
  const share = len / days, strides = Math.max(1, Math.ceil(share / STRIDE)), stride = share / strides, period = WINDOW / strides;
  return Math.min(stride / speed / DAY_SECONDS, period) * strides;
}

/**
 * Pure function. The part of a polyline outside a circle, from where it leaves the circle (the first point is on the circle). The polyline starts inside.
 * @param {number[][]} pts - [[x, z], ...] @param {{cx: number, cz: number}} centre @param {number} radius
 * @returns {number[][]|null} null when no point of the polyline is outside the circle
 * @example leaveCircle([[0, 0], [50, 0], [100, 0]], {cx: 0, cz: 0}, 12) // [[12, 0], [50, 0], [100, 0]]
 * @example leaveCircle([[0, 0], [5, 0]], {cx: 0, cz: 0}, 12) // null
 */
export function leaveCircle(pts, centre, radius) {
  const d = p => Math.hypot(p[0] - centre.cx, p[1] - centre.cz), i = pts.findIndex(p => d(p) >= radius);
  if (i < 0) return null;
  if (i === 0) return pts;
  const [p, q] = [pts[i - 1], pts[i]], dp = d(p), dq = d(q), f = (radius - dp) / (dq - dp);
  return [[p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f], ...pts.slice(i)];
}

/**
 * Pure function. The road of a leg as a polyline from town `from` to the other end, outside both towns' reach (the lanes inside are the
 * towns' own): the plan road's segments in order, reversed when the leg runs from the road's b end to its a end.
 *
 * A road can be shorter than the two reaches (a town grows with its people, the road's length is fixed by the sim's distance), so that the
 * stretch outside the first town's reach lies wholly inside the second's: the plan has no road cells there (paint.js skips cells inside a reach)
 * and the party goes from the lanes of one town straight into the lanes of the other. The line is then the single point where the party leaves
 * the first town's reach. A road wholly inside the first town's reach is not that case (the other town's centre would lie inside it: the towns overlap) and throws.
 *
 * @param {{a: number, b: number, segs: Array<{x0: number, z0: number, x1: number, z1: number}>}} road - layout.js roadPlan entry
 * @param {number} from - town id the leg starts at @param {Array<{id: number, cx: number, cz: number, reach: number}>} towns
 * @param {number} stop - blocks past a town's reach where the road's cells start (paint.js ROAD_STOP)
 * @returns {number[][]} [[x, z], ...] from the gate of `from` to the gate of the other end (one point when the reaches meet on the road)
 * @example roadLine({a: 0, b: 1, segs: [{x0: 0, z0: 0, x1: 50, z1: 0}, {x0: 50, z0: 0, x1: 100, z1: 0}]}, 1, [{id: 0, cx: 0, cz: 0, reach: 10}, {id: 1, cx: 100, cz: 0, reach: 10}], 2) // [[88, 0], [50, 0], [12, 0]]
 * @example roadLine({a: 0, b: 1, segs: [{x0: 0, z0: 0, x1: 60, z1: 0}]}, 0, [{id: 0, cx: 0, cz: 0, reach: 40}, {id: 1, cx: 60, cz: 0, reach: 40}], 2) // [[42, 0]]
 */
export function roadLine(road, from, towns, stop) {
  const pts = [[road.segs[0].x0, road.segs[0].z0], ...road.segs.map(s => [s.x1, s.z1])];
  if (road.a !== from) pts.reverse();
  const A = towns.find(t => t.id === from), B = towns.find(t => t.id === (road.a === from ? road.b : road.a));
  const head = leaveCircle(pts, A, A.reach + stop);
  if (!head) throw new Error("frontier travel: a road lies wholly inside a town's reach");
  const tail = leaveCircle([...head].reverse(), B, B.reach + stop);
  return tail ? tail.reverse() : [head[0]];
}

/**
 * Pure function. The clock day (days since the world opened) a sim day starts at.
 * @param {number} simDay @param {number} day0 - the sim day at clock 0
 * @returns {number}
 * @example clockOf(1207, 1200) // 7
 */
export const clockOf = (simDay, day0) => simDay - day0;

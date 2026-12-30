/**
 * The ride check of a great coaster: the game's own cart physics (rails/cart.js) rides the packed course (plan.js packCourse) station to station, headless, in fixed steps, and judges the ride.
 * A generator calls it so a coaster that cannot be ridden is never shipped (plan.js: the planner drops the course and tries another), and the node tests call it over many seeds.
 * Judged: a derail, a NaN, a stall (crawling outside a station), a cart off its rails, a cart that never gets to the end, the speed and the forces over what the physics holds, and rails
 * that run through themselves (a loop, helix or corkscrew whose turns come closer than the cart and the bore are wide).
 */
import {Track} from "../rails/track.js";
import {RailNet} from "../rails/net.js";
import {Cart, PHYS} from "../rails/cart.js";
import {segmentData, segmentRanges} from "./plan.js";

/** The physics step of the check (seconds): the game's frame at 30 fps (Cart.step subdivides it into 1/120 s sub-steps, so the check sees what the game does at any frame rate). */
export const CHECK_DT = 1 / 30;
/** A cart slower than CRAWL (blocks per second) outside a station for longer than STALL_SECONDS is stalled (the slowest honest speeds are a brake run's crawl of 6 and the chain at 10 or more). */
const CRAWL = 1.5, STALL_SECONDS = 3;
/** The drawn cart may be this far (blocks) from the nearest rail sample of its track: the cart is a point on the curve, so more than a sample's spacing is a bug. */
const OFF_TRACK = 1.5;
/** A ride whose mean speed over the whole length is under this (blocks per second) is given up as stuck. */
const MIN_MEAN_SPEED = 2;
/** The most the physics holds: Cart's top speed on a spline (PHYS.maxSpline) and a margin for the step (a cart may overshoot a cap by one step's gravity). */
const SPEED_MARGIN = 1.1;
/** The zone kind whose speed is its own business (a boost zone throws the cart past the spline cap: the shipped hell course reaches 64 in its launch shaft). */
const BOOST = "boost";
/** Two samples this far apart along the track (blocks) are "a different stretch"; stretches closer than `selfClear` (rideCheck option, blocks) run through each other. Measured on the shipped designs: loops and corkscrews of the ridge, extreme and inverted styles close to 0.5 blocks by design, hell and spiral stay over 1.4, so only the hell family is held to it (plan.js). Not approved by owner. */
const FAR_ALONG = 40;
/** The clearance (blocks) the hell family keeps between stretches of its rails (see above). */
export const HELL_CLEAR = 1.4;

/**
 * Query. Whether a track passes through itself: the pairs of samples more than FAR_ALONG blocks apart along the track that are closer than `clear` in space (found with a grid of `clear` cells).
 * The stations (the first and last stretch, where the cart waits) may lie beside the track they join.
 *
 * @param {Float64Array} P - x, y, z triples of the samples @param {number} n @param {number} h - blocks between samples
 * @returns {{i: number, j: number, d: number}[]} up to the first few pairs (the check says that it happens, the pair says where)
 * @example selfIntersections(Float64Array.from([0,0,0, 1,0,0, 2,0,0]), 3, 1) // []
 */
export function selfIntersections(P, n, h, clear) {
  const cells = new Map(), found = [], gap = Math.ceil(FAR_ALONG / h), keyOf = (x, y, z) => `${Math.floor(x / clear)},${Math.floor(y / clear)},${Math.floor(z / clear)}`;
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], cx = Math.floor(x / clear), cy = Math.floor(y / clear), cz = Math.floor(z / clear);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (const j of cells.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) {
      const d = Math.hypot(x - P[j * 3], y - P[j * 3 + 1], z - P[j * 3 + 2]);
      if (i - j > gap && d < clear) found.push({i, j, d});
    }
    const key = keyOf(x, y, z); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(i);
  }
  return found;
}

/**
 * Query (steps its own cart, a copy of the course on a private rail network). Rides a packed course from its first station to its last, and judges the ride.
 *
 * @param {{n: number, h: number, P: Float64Array, U: Float64Array, zones: object[]}} course - plan.js packCourse
 * @param {{style?: string, dt?: number, selfClear?: number, record?: boolean}} [o] - selfClear: blocks that two different stretches of rails must keep apart (0: not checked); record: keep the ride as samples [seconds, blocks along the course, speed] in `trace` (the browser proof compares a real ride with it)
 * @returns {{ok: boolean, problems: string[], seconds: number, length: number, top: number, vertical: [number, number], lateral: number, scrubs: number, steps: number, trace: number[][]}} seconds ridden, top speed (blocks per second), the range of the vertical G and the largest lateral G, how many times a banked curve scrubbed speed
 *
 * @example rideCheck(packCourse(track, zones)).ok // true for a course the cart rides to the end station
 */
export function rideCheck(course, {style = "ridge", dt = CHECK_DT, selfClear = 0, record = false} = {}) {
  const problems = [], ranges = segmentRanges(course.n);
  const tracks = ranges.map(([a, b], k) => { const d = segmentData(course, a, b); return new Track({pts: d.pts, ups: d.ups, zones: d.zones, id: `check#${k}`, flags: {coaster: true, great: true, style}}); });
  const net = new RailNet({getBlock: () => 0}, () => undefined);
  tracks.forEach((t, k) => { net.addSpline(t); if (k) net.connect(tracks[k - 1], 1, t, 0); });
  const cart = new Cart({track: tracks[0], s: 6, v: 0}); cart.rider = true; cart.holdAt(tracks[0].zoneAt(6, "station"), tracks[0]);
  const length = tracks.reduce((sum, t) => sum + t.length, 0), endStation = course.zones.filter(z => z.kind === "station").at(-1);
  const before = tracks.map((_, k) => tracks.slice(0, k).reduce((sum, t) => sum + t.length, 0)); // blocks of all the tracks before each (a station may straddle two segments)
  const limit = length / MIN_MEAN_SPEED, speedLimit = PHYS.maxSpline * SPEED_MARGIN;
  const trace = [];
  let t = 0, slow = 0, top = 0, minV = 1, maxV = 1, lateral = 0, scrubs = 0, steps = 0, done = false;
  for (; t < limit && !problems.length; t += dt, steps++) {
    cart.step(dt, net, {});
    const f = cart.frame;
    if (![cart.s, cart.v, ...f.p, ...f.t, ...f.u, cart.gForce.vertical, cart.gForce.lateral].every(Number.isFinite)) { problems.push(`NaN at ${t.toFixed(1)} s`); break; }
    if (cart.derailed) { problems.push(`derailed at ${t.toFixed(1)} s (${cart.events.find(e => e.type === "derail")?.why})`); break; }
    if (cart.s < 0 || cart.s > cart.track.length) { problems.push(`s ${cart.s.toFixed(1)} outside its track at ${t.toFixed(1)} s`); break; }
    const i0 = Math.round(cart.s / cart.track.h), near = Math.min(...[-2, -1, 0, 1, 2].map(k => { const i = Math.max(0, Math.min(cart.track.n - 1, i0 + k)); return Math.hypot(...[0, 1, 2].map(a => f.p[a] - cart.track.P[i][a])); }));
    if (near > OFF_TRACK) { problems.push(`${near.toFixed(1)} blocks off the rails at ${t.toFixed(1)} s`); break; }
    if (record) trace.push([t, before[tracks.indexOf(cart.track)] + cart.s, cart.v]);
    top = Math.max(top, Math.abs(cart.v)); minV = Math.min(minV, cart.gForce.vertical); maxV = Math.max(maxV, cart.gForce.vertical); lateral = Math.max(lateral, Math.abs(cart.gForce.lateral));
    scrubs += cart.events.filter(e => e.type === "scrub").length;
    if (Math.abs(cart.v) > speedLimit && cart.track.zoneAt(cart.s)?.kind !== BOOST) { problems.push(`speed ${top.toFixed(0)} over what the physics holds (${PHYS.maxSpline})`); break; }
    slow = !cart.station && Math.abs(cart.v) < CRAWL ? slow + dt : 0;
    if (slow > STALL_SECONDS) { problems.push(`stalled at ${t.toFixed(1)} s on segment ${cart.track.id} s=${cart.s.toFixed(0)}`); break; }
    if (cart.station && before[tracks.indexOf(cart.track)] + cart.s >= endStation.from) { done = true; break; }
  }
  if (!done && !problems.length) problems.push(`did not reach the end station within ${limit.toFixed(0)} s`);
  const crossings = selfClear > 0 ? selfIntersections(course.P, course.n, course.h, selfClear) : [];
  if (crossings.length) problems.push(`the rails run through themselves (${crossings.length} sample pairs, the first at ${(crossings[0].i * course.h).toFixed(0)} blocks and ${(crossings[0].j * course.h).toFixed(0)} blocks)`);
  return {ok: problems.length === 0, problems, seconds: t, length, top, vertical: [minV, maxV], lateral, scrubs, steps, trace};
}

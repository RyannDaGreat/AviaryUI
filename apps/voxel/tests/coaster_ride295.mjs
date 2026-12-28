// Every roller coaster of the game is ridden once in node, station to station (the park's circuit: one lap), stepping the real cart physics. Fails on a stall, a NaN, a derail, a cart off its track, or a lap that takes far too long.
// Run: node tests/coaster_ride295.mjs     Exit code 1 when a check fails. Prints the lap time and mean speed of each coaster (the table of agents/reports/coaster295.md).
import {planAt} from "../src/game/structures.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {terrainFor} from "../src/game/places.js";
import {createTerrain} from "../src/game/terrain.js";
import {UNIVERSE_SEED} from "../src/game/universe/seed.js";
import {Track} from "../src/game/rails/track.js";
import {RailNet} from "../src/game/rails/net.js";
import {Cart} from "../src/game/rails/cart.js";
import {segmentData} from "../src/game/coasters/plan.js";
import {RIDGE_REQUEST, HYPER_REQUEST, EXTREME_REQUEST, WOODEN_REQUEST, INVERTED_REQUEST, LAUNCH_REQUEST, HELL_REQUEST, SPIRAL_REQUEST} from "../src/game/coasters/demos.js";
import {coasterTrack} from "../src/game/themepark/coaster.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/** The physics step (seconds): the game's frame at 60 fps. */
const DT = 1 / 60;
/** A cart slower than this (blocks per second) outside a station is crawling; crawling longer than STALL_SECONDS is a stall. A chain lift pulls at 10 or more and a brake run's crawl is 6, so nothing honest is this slow. */
const CRAWL = 1.5, STALL_SECONDS = 3;
/** The test must end: a lap slower than this mean speed (blocks per second) over its whole length is given up as stuck (the lift hill alone is 10 blocks per second, so honest laps are several times faster). */
const MIN_MEAN_SPEED = 2;
/** How far (blocks) the cart's drawn position may be from the nearest rail sample of its track (the cart is a point on the curve, so anything over the spacing of the samples is a bug). */
const OFF_TRACK = 1.5;
/** Natural coasters of the sample world: their grid cell (as tests/coaster_demos.mjs). */
const CELLS = {wild: [-1, 1], sky: [0, -3]};
const FORCED = {ridge: RIDGE_REQUEST, hyper: HYPER_REQUEST, extreme: EXTREME_REQUEST, wooden: WOODEN_REQUEST, inverted: INVERTED_REQUEST, launch: LAUNCH_REQUEST, hell: HELL_REQUEST, spiral: SPIRAL_REQUEST};

/** Pure function. True when every number is finite. @example allFinite([1, 2, 3]) // true  @example allFinite([1, NaN]) // false */
const allFinite = list => list.every(Number.isFinite);

/**
 * Command. Rides a cart (a rider is aboard) from the start station until `done(cart)`, checking every step; mutates only its own cart and the network.
 *
 * @param {Track[]} tracks - the tracks the cart may roll on (already linked in `net`) @param {Cart} cart @param {RailNet} net @param {number} length - blocks of track in all
 * @param {(cart: Cart, t: number) => boolean} done
 * @returns {{t: number, problems: string[], top: number}} seconds ridden, what went wrong, and the top speed
 */
function ride(tracks, cart, net, length, done) {
  const problems = [], limit = length / MIN_MEAN_SPEED;
  let t = 0, slow = 0, top = 0;
  for (; t < limit; t += DT) {
    cart.step(DT, net, {});
    const f = cart.frame;
    if (!allFinite([cart.s, cart.v, ...f.p, ...f.t, ...f.u, cart.gForce.vertical, cart.gForce.lateral])) { problems.push(`NaN at ${t.toFixed(1)} s`); break; }
    if (cart.derailed) { problems.push(`derailed at ${t.toFixed(1)} s (${cart.events.find(e => e.type === "derail")?.why})`); break; }
    if (cart.s < 0 || cart.s > cart.track.length) { problems.push(`s ${cart.s.toFixed(1)} outside its track (${cart.track.length.toFixed(1)}) at ${t.toFixed(1)} s`); break; }
    const near = Math.min(...[-2, -1, 0, 1, 2].map(k => { const i = Math.max(0, Math.min(cart.track.n - 1, Math.round(cart.s / cart.track.h) + k)); return Math.hypot(...[0, 1, 2].map(a => f.p[a] - cart.track.P[i][a])); }));
    if (near > OFF_TRACK) { problems.push(`${near.toFixed(1)} blocks off the rails at ${t.toFixed(1)} s`); break; }
    top = Math.max(top, Math.abs(cart.v));
    slow = !cart.station && Math.abs(cart.v) < CRAWL ? slow + DT : 0;
    if (slow > STALL_SECONDS) { problems.push(`stalled at ${t.toFixed(1)} s on ${cart.track.id} s=${cart.s.toFixed(0)}`); break; }
    if (done(cart, t)) return {t, problems, top};
  }
  if (!problems.length) problems.push(`did not finish within ${limit.toFixed(0)} s`);
  return {t, problems, top};
}

/** Command. One great coaster (a plan's course cut into segments like the game does), ridden from its start station to its end station. */
function rideGreat(name, plan) {
  const {course, ranges} = plan.coaster;
  const tracks = ranges.map(([a, b], k) => { const d = segmentData(course, a, b); return new Track({pts: d.pts, ups: d.ups, zones: d.zones, id: `${name}#${k}`, flags: {coaster: true, great: true, style: plan.coaster.style}}); });
  const net = new RailNet({getBlock: () => 0}, () => undefined);
  tracks.forEach((t, k) => { net.addSpline(t); if (k) net.connect(tracks[k - 1], 1, t, 0); });
  const cart = new Cart({track: tracks[0], s: 6, v: 0}); cart.rider = true; cart.holdAt(tracks[0].zoneAt(6, "station"), tracks[0]);
  const length = tracks.reduce((sum, t) => sum + t.length, 0), endStation = course.zones.filter(z => z.kind === "station").at(-1);
  const before = tracks.map((_, k) => tracks.slice(0, k).reduce((sum, t) => sum + t.length, 0)); // blocks of all the tracks before each (a station may straddle two segments)
  return {length, ...ride(tracks, cart, net, length, c => c.station && before[tracks.indexOf(c.track)] + c.s >= endStation.from)};
}

/** Command. The park's coaster, a circuit: boards in the station, leaves it, and one lap later holds in the station again. */
function ridePark() {
  const track = coasterTrack([0, 0, 0]), net = new RailNet({getBlock: () => 0}, () => undefined); net.addSpline(track);
  const cart = new Cart({track, s: 6, v: 0}); cart.rider = true; cart.holdAt(track.zoneAt(6, "station"), track);
  let left = false;
  return {length: track.length, ...ride([track], cart, net, track.length, c => { left ||= !c.station; return left && c.station; })};
}

/** Query. The natural coasters of the grid cells [cx0..cx1] x [cz0..cz1] of a terrain, as [name, ride] pairs. */
function scanCoasters(terrain, cx0, cx1, cz0, cz1) {
  const list = [];
  for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) { const plan = planAt(terrain, "greatcoaster", cx, cz); if (plan) list.push([`${plan.coaster.style} cell ${cx},${cz}`, () => rideGreat(`${plan.coaster.style}@${cx},${cz}`, plan)]); }
  return list;
}

/** The world seed and grid cells (x, z) of three sky coasters that derailed at the end before the brake run took the slope's pull. */
const RUN_OUT_SEED = 1234, FALLING_RUN_OUTS = [[-2, 2], [2, -2], [2, 3]];

/** Dev option: COASTER_SCAN="seed,cx0,cx1,cz0,cz1" rides every natural coaster of that world's grid cells instead (hunting stalls on the plans the game makes by itself). */
const SCAN = process.env.COASTER_SCAN?.split(",").map(Number);
const gen = terrainFor(UNIVERSE_SEED);
const coasters = SCAN ? scanCoasters(createTerrain(SCAN[0]), ...SCAN.slice(1)) : [
  ...["ridge", "wild", "hyper", "extreme", "sky", "wooden", "inverted", "launch", "hell", "spiral"].map(style => [style, () => rideGreat(style, FORCED[style] ? forcedPlan(gen, FORCED[style]) : planAt(gen, "greatcoaster", ...CELLS[style]))]),
  ["park (funfair circuit)", ridePark],
  ...FALLING_RUN_OUTS.flatMap(([cx, cz]) => scanCoasters(createTerrain(RUN_OUT_SEED), cx, cx, cz, cz)), // sky courses whose run-out fell steeply: the brake run once let the cart reach the end station at 25 blocks per second and leave the rails
];
for (const [name, run] of coasters) {
  const r = run();
  check(`${name}: a cart rides station to station without a stall, NaN, derail or leaving the rails`, r.problems.length === 0, `${r.length.toFixed(0)} blocks in ${r.t.toFixed(0)} s (mean ${(r.length / r.t).toFixed(1)} blocks/s, top ${r.top.toFixed(0)}) ${r.problems.join("; ")}`);
}
console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);

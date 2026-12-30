// Look-ahead streaming of rides (R272: "when im on to hell and back coster the world gen doesnt always keep up ... but we know where we're gonna go").
// A cart rides Sky to Hell and Back through the real World, whose workers are stubbed: a job runs the real worker code (src/game/worker.js) and its answer arrives after
// the time that job took (measured), on a virtual clock, three jobs at a time as in the game. Counts the columns the cart enters whose place is not ready (World.shownAt),
// with the old streaming (round the eye only) and the new (the route ahead first, the cart slowed or held when the land is late).
// Run: node tests/coaster_stream295.mjs     Env: STREAM_STYLE (hell, spiral, ridge, hyper, extreme, wooden, inverted, launch; default hell), STREAM_SECONDS (length of each ride simulated, default the whole ride),
// STREAM_WORKERS (default 3), STREAM_RIDES (default 2: the second ride shows what the first left in memory),
// STREAM_FROM (blocks into the route to start at, default 0: the station).  Exit code 1 when a check fails.
import {forcedPlan} from "../src/game/structures/kinds.js";
import {UNIVERSE_SEED} from "../src/game/universe/seed.js";
import {Track} from "../src/game/rails/track.js";
import {RailNet} from "../src/game/rails/net.js";
import {Cart} from "../src/game/rails/cart.js";
import {streamAhead} from "../src/game/rails/stream.js";
import {segmentData} from "../src/game/coasters/plan.js";
import {HELL_REQUEST, SPIRAL_REQUEST, RIDGE_REQUEST, HYPER_REQUEST, EXTREME_REQUEST, WOODEN_REQUEST, INVERTED_REQUEST, LAUNCH_REQUEST} from "../src/game/coasters/demos.js";
import {LAYERS} from "../src/game/deep/layers.js";
import {ERA_HELL} from "../src/game/world/era.js";
import {aheadFoci, lookAhead, brakingSpeed, courseRoute, AHEAD_MESH_RING} from "../src/game/world/lookahead.js";
import {CS} from "../src/game/constants.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---- the arithmetic ---- */
{
  const route = Array.from({length: 9}, (_, i) => ({x: 8 + 8 * i, y: 100 - 4 * i, z: 8, along: 8 * i})), foci = aheadFoci(route, 32);
  check("aheadFoci: one place at every column of the route, the last point too, tier 0 with the distance along the route", foci.length === 5 && foci[1].along === 16 && foci.at(-1).along === 64 && foci.every(f => f.tier === 0 && f.r === AHEAD_MESH_RING && f.V === 32), JSON.stringify(foci.map(f => f.cx)));
  check("aheadFoci: a column of the route is within the ring of a place", route.every(p => foci.some(f => Math.abs(f.cx - Math.floor(p.x / CS)) <= f.r && Math.abs(f.cz - Math.floor(p.z / CS)) <= f.r)));
  const a = lookAhead({speed: 50, climb: 20, workers: 4, stepMs: 400, footMs: 1600, busyMs: 400});
  check("lookAhead: spare workers give a finite look-ahead", a.sustained && Math.abs(a.seconds - 2 / 2.75) < 1e-9 && Math.abs(a.blocks - (50 + 20 * a.seconds) * a.seconds) < 1e-9 && a.maxSpeed === 160, JSON.stringify(a));
  check("lookAhead: a viewer faster than the workers can keep up with is flagged", !lookAhead({speed: 50, climb: 20, workers: 1, stepMs: 400, footMs: 1600, busyMs: 400}).sustained);
  check("lookAhead: faster means farther", lookAhead({speed: 50, climb: 20, workers: 4, stepMs: 400, footMs: 1600, busyMs: 0}).blocks > lookAhead({speed: 10, climb: 20, workers: 4, stepMs: 400, footMs: 1600, busyMs: 0}).blocks);
  check("brakingSpeed: v = sqrt(2 a d), 0 at the edge", Math.abs(brakingSpeed(50, 14) - Math.sqrt(1400)) < 1e-9 && brakingSpeed(0, 14) === 0 && brakingSpeed(-5, 14) === 0);
}

/* ---- the cart: the route ahead, the stream brake, the station hold ---- */
{
  const line = (id, x0, z0, dz) => new Track({pts: [[x0, 0, z0], [x0, 0, z0 + dz * 10], [x0, 0, z0 + dz * 20], [x0, 0, z0 + dz * 30], [x0, 0, z0 + dz * 40]], ups: Array(5).fill([0, 1, 0]), zones: [], id, flags: {coaster: true}});
  const a = line("a", 0, 0, 1), b = line("b", 0, 40, 1), net = new RailNet({getBlock: () => 0}, () => undefined);
  net.addSpline(a); net.addSpline(b); net.connect(a, 1, b, 0);
  const cart = new Cart({track: a, s: 30, v: 10}), pts = cart.routeAhead(net, 0, 40, 8);
  check("routeAhead: points every step along the route, over into the next track", pts.length === 6 && pts[0].along === 0 && pts[5].along === 40 && Math.abs(pts[5].z - 70) < 1e-6 && pts.every((p, i) => i === 0 || Math.abs(p.z - pts[i - 1].z - 8) < 1e-6), JSON.stringify(pts.map(p => p.z)));
  check("routeAhead: ends at a dead end", new Cart({track: b, s: 30, v: 10}).routeAhead(net, 0, 100, 8).at(-1).z <= 80 + 1e-6);
  cart.v = 30;
  check("streamLimit: a cart over the cap loses 2 x PHYS.brake a second, from the speed the step began with", Math.abs(cart.streamLimit(35, 0.1, {cap: 10}) - (30 - 2 * 14 * 0.1)) < 1e-9);
  check("streamLimit: no cap, or under it, changes nothing", cart.streamLimit(35, 0.1, {}) === 35 && cart.streamLimit(5, 0.1, {cap: 10}) === 5);
  check("streamLimit: never below the cap", cart.streamLimit(31, 10, {cap: 10}) === 10);
  cart.station = {zone: {}, track: a, hold: 0, dir: 1};
  check("holdStation: a station with the land ahead not loaded keeps the cart, however long it has waited", cart.holdStation(0.1, {cap: 0}) === true && cart.station !== null);
  check("holdStation: with the land loaded the cart leaves when its wait is over", cart.holdStation(0.1, {cap: undefined}) === false && cart.station === null);
}

/* ---- the stubbed workers: real jobs, virtual time ---- */
const clock = {now: 0};
let delivering = null;
globalThis.self = {onmessage: null, postMessage: reply => { if (reply.type !== "started") delivering.reply(reply); }}; // "started" is the page's loading bar, no job
class StubWorker {
  constructor() { this.onmessage = null; this.freeAt = 0; }
  addEventListener() {}
  terminate() {}
  /** Command. Runs the job now with the real worker code, hands its answer back when the job would have finished (the worker does one job at a time). */
  postMessage(m) {
    delivering = {reply: reply => { const start = Math.max(clock.now, this.freeAt), due = start + reply.ms / 1000; this.freeAt = due; pending.push({due, worker: this, reply}); }};
    self.onmessage({data: m});
  }
}
const pending = [];
globalThis.Worker = StubWorker;
await import("../src/game/worker.js");
const {World, bestFocus, shelfBytesOf} = await import("../src/game/world.js");
{
  const eye = {cx: 0, cz: 0, r: 6}, near = {cx: 1, cz: 0, r: 1, tier: 0, along: 9}, far = {cx: 1, cz: 0, r: 1, tier: 0, along: 90};
  check("bestFocus: the route ahead before the eye, the nearest along the route first, null outside every place", bestFocus({cx: 1, cz: 0}, [eye, far, near], 0) === near && bestFocus({cx: 5, cz: 0}, [eye, near], 0) === eye && bestFocus({cx: 9, cz: 0}, [eye, near], 0) === null);
}
const deliverDue = () => { pending.sort((a, b) => a.due - b.due); while (pending.length && pending[0].due <= clock.now) { const {worker, reply} = pending.shift(); worker.onmessage({data: reply}); } };

/* ---- the shelf: what the viewer left is kept for the way back ---- */
{
  const w = new World({seed: UNIVERSE_SEED, era: ERA_HELL, workers: 1}), key = 3 * 65536 + 4;
  const col = w.newColumn(3, 4);
  col.ready = true; col.putSections([[0, new Uint16Array(4096).fill(5)]]); col.spawns = [{kind: "test"}];
  const spawned = []; w.onSpawns = list => spawned.push(...list);
  w.shelve(key, col); w.columns.delete(key);
  check("shelve: the blocks of a dropped column are kept, and counted", w.shelf.has(key) && w.shelfBytes === shelfBytesOf(w.shelf.get(key).state) && w.shelfBytes >= 8192 && w.memory().shelf === w.shelfBytes, String(w.shelfBytes));
  const rawBytes = w.shelfBytes; w.packSome();
  check("packSome: a shelved column is packed, takes far less room, and the count follows", w.shelf.get(key).state.packed && w.shelf.get(key).state.secs === undefined && w.shelfBytes < rawBytes && w.shelfBytes === shelfBytesOf(w.shelf.get(key).state), `${rawBytes} -> ${w.shelfBytes} bytes`);
  const back = w.newColumn(3, 4);
  check("newColumn: a column on the shelf comes back ready with its blocks and its spawns, and is to be meshed", back.ready && back.requested && back.get(0, 0, 0) === 5 && spawned.length === 1 && back.dirty.size > 0 && w.shelfBytes === 0 && w.stats.shelved === 1);
  check("newColumn: a column that was never shelved is empty", !w.newColumn(9, 9).ready);
  w.shelfBudget = () => 0; w.shelve(key, back);
  check("shelve: a machine with no room keeps nothing", w.shelf.size === 0 && w.shelfBytes === 0);
  check("corridor: a column done and far goes on the shelf and the budget does not take it", (() => { const w = new World({seed: UNIVERSE_SEED, era: ERA_HELL, workers: 1}); w.setCorridor("t", [{x: 8, y: 100, z: 8, along: 0}, {x: 24, y: 100, z: 8, along: 16}]); const e = w.corridor.cols[0], col = w.newColumn(e.cx, e.cz); col.ready = true; col.putSections([[0, new Uint16Array(4096).fill(5)]]); col.deep.fill(2); w.shelve(e.key, col); w.columns.delete(e.key); w.shelfBudget = () => 0; w.shelve(e.key, col); return w.shelf.has(e.key) && w.corridorColumnDone(e) && !w.corridorOwes(e.key); })());
  check("shelfBudget: shrinks with every worker (the heap model's room)", (() => { const a = new World({seed: UNIVERSE_SEED, era: ERA_HELL, workers: 1}), b = new World({seed: UNIVERSE_SEED, era: ERA_HELL, workers: 3}); return a.shelfBudget() > b.shelfBudget() && b.shelfBudget() > 0; })());
}

/** The physics and streaming step (seconds): the game's frame at 30 fps, a slow page (software GL runs at 1 fps; a desktop at 60). */
const DT = 1 / 30;
/** The light level (0..15, the brighter of sky and block light) at or under which a rider sees next to nothing: counted as black in the light numbers. */
const BLACK_LEVEL = 2;
/** Eye height above the cart's rail (rails/runtime.js EYE). */
const EYE = 1.6;

/** Query. What kind of place a world position is, for the per-kind numbers: sky (more than SKY_GAP over the ground), surface, or the deep layer's id (flooded, crystal, glowcap, basalt, underworld). */
const SKY_GAP = 24;
const kindAt = (terrain, x, y, z) => y >= 0 ? (y > terrain.surfaceY(x, z) + SKY_GAP ? "sky" : "surface") : LAYERS.find(l => y >= l.bottom && y < l.top)?.id ?? LAYERS.at(-1).id;

/**
 * Command (runs workers' jobs). Rides a coaster from its start station in a world that streams either round the eye alone or with the route ahead, `rides` times
 * one after the other in the same world, and counts for each ride: the columns the cart enters whose place is not shown (World.shownAt), the ticks the cart is at
 * such a place, the share of the columns within the view distance that are meshed (view completeness), the jobs the workers did, all by kind of place.
 * @returns {Array<{ridden: number, seconds: number, jobs: object, kinds: object, held: number, slowed: number, top: number, worstLag: number}>} one per ride
 */
async function simulate({request, lookAheadOn, maxSeconds, workers, rides, slow = true}) {
  clock.now = 0; pending.length = 0;
  const world = new World({seed: UNIVERSE_SEED, era: ERA_HELL, extras: [request], workers});
  const plan = forcedPlan(world.terrain, request), {course, ranges} = plan.coaster;
  const tracks = ranges.map(([a, b], k) => { const d = segmentData(course, a, b); return new Track({pts: d.pts, ups: d.ups, zones: d.zones, id: `ride#${k}`, flags: {coaster: true, great: true, style: plan.coaster.style}}); });
  const net = new RailNet({getBlock: () => 0}, () => undefined);
  tracks.forEach((t, k) => { net.addSpline(t); if (k) net.connect(tracks[k - 1], 1, t, 0); });
  const endStation = course.zones.filter(z => z.kind === "station").at(-1);
  const before = tracks.map((_, k) => tracks.slice(0, k).reduce((sum, t) => sum + t.length, 0));
  const out = [];
  for (let ride = 0; ride < rides; ride++) {
    const cart = startCart(tracks, FROM), predicted = predictTrace(tracks, before, endStation);
    const eye =() => [cart.frame.p[0] + cart.frame.u[0] * EYE, cart.frame.p[1] + cart.frame.u[1] * EYE, cart.frame.p[2] + cart.frame.u[2] * EYE];
    const tick = () => { clock.now += DT; deliverDue(); world.update(...eye()); };
    if (lookAheadOn) world.setCorridor(plan.coaster.id, courseRoute(course)); // the player came near the station (coasters/runtime.js prepare): the corridor of the whole course is kept from now on
    for (let i = 0; i < 100000 && !world.shownAt(...cart.frame.p.map(Math.floor)); i++) tick(); // the loading screen: the place round the start station
    const jobs0 = {...world.stats}, seen = new Set(), kinds = {}, stats = {held: 0, prepared: 0, slowed: 0, top: 0, worstLag: 0, first: null, trace: [], departed: null};
    const start = clock.now;
    let ridden = 0, lag = 0;
    while (clock.now - start < maxSeconds) {
      const cap = lookAheadOn ? streamAhead(world, cart, net, 0, slow) : undefined;
      const speedBefore = Math.abs(cart.v);
      cart.step(DT, net, {go: true, cap});
      if (cart.derailed) throw new Error(`the cart derailed at ${(clock.now - start).toFixed(1)} s: ${cart.events.find(e => e.type === "derail")?.why}`);
      tick();
      const [x, y, z] = cart.frame.p.map(Math.floor), key = (x >> 4) * 65536 + (z >> 4), shown = world.shownAt(x, y, z), kind = kindAt(world.terrain, x, y, z);
      const k = kinds[kind] ??= {entered: 0, late: 0, lateTicks: 0, ticks: 0, completeSum: 0, completeMin: 1, lightMin: 15, lightSum: 0, black: 0};
      const l = world.getLight(x, y + 1, z), level = Math.max(l.sky, l.block);
      k.lightMin = Math.min(k.lightMin, level); k.lightSum += level; if (level <= BLACK_LEVEL) k.black++;
      if (!seen.has(key)) { seen.add(key); k.entered++; if (!shown) k.late++; }
      k.ticks++; if (!shown) { k.lateTicks++; lag += DT; stats.worstLag = Math.max(stats.worstLag, lag); } else lag = 0;
      let meshed = 0, within = 0;
      const R = world.viewDistance, ccx = x >> 4, ccz = z >> 4;
      for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) { within++; if (world.column(ccx + dx, ccz + dz)?.meshed) meshed++; }
      k.completeSum += meshed / within; k.completeMin = Math.min(k.completeMin, meshed / within);
      const waiting = cart.station && cap !== undefined && cap < 3.5; // the cart is held for land
      if (waiting && ridden < LEAVING) stats.prepared++; else if (waiting) stats.held++; else if (cap !== undefined && speedBefore > cap) stats.slowed++; // before leaving: the preparing of the ride; after: a stop in the ride for land (a hold) or a slowing of the cart
      stats.top = Math.max(stats.top, Math.abs(cart.v)); if (!cart.station && stats.departed === null) stats.departed = clock.now; if (stats.departed !== null) stats.trace.push(Math.abs(cart.v)); // the speed at every tick from the departure on
      ridden = before[tracks.indexOf(cart.track)] + cart.s;
      if (cart.station && ridden >= endStation.from) break;
    }
    out.push({...stats, predicted, ridden, seconds: clock.now - start, kinds, jobs: {gen: world.stats.genJobs - jobs0.genJobs, deep: world.stats.deepJobs - jobs0.deepJobs, mesh: world.stats.meshJobs - jobs0.meshJobs}, jobMs: {...world.jobMs}, memory: world.memory()});
  }
  for (const w of world.pool) w.unwatch?.();
  return out;
}

/**
 * Command (steps its own cart). The speed (blocks per second, absolute) at every DT tick of a ride on the same tracks with no loading at all: the physics' own prediction of the ride, from the tick the cart leaves the station to the end station.
 * @returns {number[]}
 */
function predictTrace(tracks, before, endStation) {
  const cart = startCart(tracks, FROM), net = new RailNet({getBlock: () => 0}, () => undefined), trace = [];
  tracks.forEach((t, k) => { net.addSpline(t); if (k) net.connect(tracks[k - 1], 1, t, 0); });
  for (let i = 0; i < 1e6; i++) {
    cart.step(DT, net, {go: true});
    if (!cart.station) trace.push(Math.abs(cart.v)); else if (trace.length && before[tracks.indexOf(cart.track)] + cart.s >= endStation.from) break;
  }
  return trace;
}

/** Command. The cart of a ride: held in the start station, or (from > 0) already rolling at the speed of the coaster's chain lift, `from` blocks into the route (to ride a stretch of it alone). */
const CHAIN_SPEED = 10;
function startCart(tracks, from) {
  if (from === 0) { const cart = new Cart({track: tracks[0], s: 6, v: 0}); cart.rider = true; cart.holdAt(tracks[0].zoneAt(6, "station"), tracks[0]); return cart; }
  let left = from, k = 0;
  while (k < tracks.length - 1 && left > tracks[k].length) left -= tracks[k++].length;
  const cart = new Cart({track: tracks[k], s: left, v: CHAIN_SPEED}); cart.rider = true;
  return cart;
}

/** Blocks into the route under which a cart held at a station is still waiting to leave (the preparing of the ride), not held in the middle of it. */
const LEAVING = 20;
const FROM = Number(process.env.STREAM_FROM ?? 0), SECONDS = Number(process.env.STREAM_SECONDS ?? 1e9), WORKERS = Number(process.env.STREAM_WORKERS ?? 3), RIDES = Number(process.env.STREAM_RIDES ?? 2);
const REQUESTS = {hell: HELL_REQUEST, spiral: SPIRAL_REQUEST, ridge: RIDGE_REQUEST, hyper: HYPER_REQUEST, extreme: EXTREME_REQUEST, wooden: WOODEN_REQUEST, inverted: INVERTED_REQUEST, launch: LAUNCH_REQUEST};
const request = REQUESTS[process.env.STREAM_STYLE ?? "hell"];
/** The ride with the route ahead must cover at least this share of what the old streaming covered in the same time (it slows only where the land is late; the old one outruns it into void). */
const MIN_PACE = 0.5;
/** The checks on the route ahead: this many times fewer late columns than the old streaming, and no stretch at a place not shown longer than this (a place can flicker to not shown for a tick when a neighbour's slab arrives; the old streaming stood 20 s at one). */
const LATE_FACTOR = 10, MAX_LAG_SECONDS = 5;
const f1 = n => n.toFixed(1);
const report = (name, rides) => rides.forEach((r, i) => {
  console.log(`${name}, ride ${i + 1}: ${r.ridden.toFixed(0)} blocks in ${r.seconds.toFixed(0)} s (top ${r.top.toFixed(0)} b/s, prepared ${(r.prepared / 30).toFixed(1)} s, held in the ride ${(r.held / 30).toFixed(1)} s, slowed ${(r.slowed / 30).toFixed(1)} s); worst stretch at an unshown place ${f1(r.worstLag)} s; jobs gen ${r.jobs.gen} deep ${r.jobs.deep} mesh ${r.jobs.mesh}; blocks held ${(r.memory.blocks / 1048576).toFixed(0)} MiB in ${r.memory.columns} columns`);
  for (const [kind, k] of Object.entries(r.kinds)) console.log(`    ${kind.padEnd(10)} columns entered ${String(k.entered).padStart(4)} not shown on entering ${String(k.late).padStart(3)}; unshown ticks ${String(k.lateTicks).padStart(4)} of ${String(k.ticks).padStart(5)}; view meshed mean ${(100 * k.completeSum / k.ticks).toFixed(0)}% min ${(100 * k.completeMin).toFixed(0)}%; light at the rider mean ${(k.lightSum / k.ticks).toFixed(1)} min ${k.lightMin}, ${(100 * k.black / k.ticks).toFixed(0)}% of the ride at or under ${BLACK_LEVEL}`);
});
/** STREAM_ONLY_AFTER=1 skips the ride of the old streaming (the slow half of the run): only the checks of the corridor run. */
const ONLY_AFTER = !!process.env.STREAM_ONLY_AFTER;
const old = ONLY_AFTER ? null : await simulate({request, lookAheadOn: false, maxSeconds: SECONDS, workers: WORKERS, rides: RIDES});
if (old) report("round the eye only (before)", old);
const next = await simulate({request, lookAheadOn: true, maxSeconds: SECONDS, workers: WORKERS, rides: RIDES});
report("route ahead first    (after) ", next);
check("the corridor: no stop and no slowing of the cart in either ride", next.every(r => r.held === 0 && r.slowed === 0), next.map(r => `held ${(r.held / 30).toFixed(1)} s, slowed ${(r.slowed / 30).toFixed(1)} s`).join("; "));
/* ---- the setting "Slow rides while the world loads" OFF (the default): the ride keeps the speed the physics gives it ---- */
const SPEED_TOLERANCE = 0.01, DURATION_TOLERANCE_S = 0.1; // blocks per second at any tick; seconds over the whole ride (the same physics on the same tracks: only a rounding error may differ)
const fast = await simulate({request, lookAheadOn: true, maxSeconds: SECONDS, workers: WORKERS, rides: RIDES, slow: false});
report("route ahead, no slowing (setting off)", fast);
fast.forEach((r, i) => {
  const n = Math.min(r.trace.length, r.predicted.length), dip = Math.max(...r.trace.slice(0, n).map((v, k) => Math.abs(v - r.predicted[k])));
  check(`setting off, ride ${i + 1}: the speed follows the physics at every tick (largest difference from the prediction)`, dip <= SPEED_TOLERANCE, `${dip.toFixed(3)} b/s over ${n} ticks`);
  check(`setting off, ride ${i + 1}: the ride lasts as long as predicted`, Math.abs(r.trace.length - r.predicted.length) / 30 <= DURATION_TOLERANCE_S, `${(r.trace.length / 30).toFixed(1)} s against ${(r.predicted.length / 30).toFixed(1)} s predicted`);
  check(`setting off, ride ${i + 1}: no hold and no slowing after the departure`, r.held === 0 && r.slowed === 0);
  const lateCols = Object.values(r.kinds).reduce((m, k) => m + k.late, 0), lateTicks = Object.values(r.kinds).reduce((m, k) => m + k.lateTicks, 0);
  check(`setting off, ride ${i + 1}: the land is there before the cart arrives (columns entered whose place was not shown)`, lateCols === 0, `${lateCols} columns, ${lateTicks} ticks at an unshown place`);
});
const late = rides =>rides.reduce((n, r) => n + Object.values(r.kinds).reduce((m, k) => m + k.late, 0), 0);
if (old) check("the old streaming does not keep up (the owner's report R272)", late(old) > 0, `${late(old)} columns late`);
if (old) check("the route ahead: at least ten times fewer columns entered before their place is shown", late(next) * LATE_FACTOR <= late(old), `${late(old)} -> ${late(next)} columns late`);
if (old) check("the route ahead: the longest stretch at a place not shown is short", Math.max(...next.map(r => r.worstLag)) < MAX_LAG_SECONDS, `${Math.max(...old.map(r => r.worstLag)).toFixed(1)} s -> ${Math.max(...next.map(r => r.worstLag)).toFixed(1)} s`);
if (old) check("the ride goes on (does not stop for good)", next[0].ridden > old[0].ridden * MIN_PACE, `${next[0].ridden.toFixed(0)} blocks against ${old[0].ridden.toFixed(0)} before`);
if (RIDES > 1) check("the corridor: the second ride generates almost nothing and waits for nothing", next[1].jobs.gen <= next[0].jobs.gen * 0.05 && next[1].prepared === 0, `gen ${next[0].jobs.gen} -> ${next[1].jobs.gen}, prepared ${(next[1].prepared / 30).toFixed(1)} s`);
if (RIDES > 1) check("the second ride generates less than the first (the shelf keeps what the viewer left)", next[1].jobs.gen < next[0].jobs.gen && next[1].jobs.deep < next[0].jobs.deep, `gen ${next[0].jobs.gen} -> ${next[1].jobs.gen}, deep ${next[0].jobs.deep} -> ${next[1].jobs.deep}`);
console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);

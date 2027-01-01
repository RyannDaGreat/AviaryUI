// A body that found no way searches again only when a block changed inside the window it searched (hang3; bodies.js stillShut, routecache.js changedIn).
// Seen on the page: the same blocked goal was searched again, with the same answer, up to 18 times in a day (11.6 s for one idle villager), because RouteCache.version counts a block change ANYWHERE.
// M1 cost: a body walled off from its goal is blocked; block changes far outside its window cause no new search (cells read through world.getBlock stay near the quiet baseline).
// M2 equality: the refusal words are the same with and without the far changes; a change inside the window (a gap in the wall) is searched at once and he walks through.
// M3 units: searchBox, RouteCache.changedIn.
// Run: node tests/frontier_retrymemo.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import * as bodiesModule from "../src/game/frontier/world/bodies.js"; // namespace import: M3 reads searchBox last, so the old code fails M1 on behaviour, not on a missing export
const {Bodies, BLOCK} = bodiesModule;
import {RouteCache} from "../src/game/frontier/world/routecache.js";
import {BODY} from "../src/game/frontier/world/walk.js";
import {ID} from "../src/game/blocks.js";

const GROUND = 40, TICK = 0.1, FULL_LIGHT = 15, WALL_X = 10, WALL_HALF_LENGTH = 300, WALL_TOP = GROUND + 4, GOAL = [20.5, 0.5], START = [2.5, 0.5];
const WARM_UP_SECONDS = 30, WATCH_SECONDS = 40, FAR_CHANGE_EVERY = 2.5, FAR_CELL = [4000, GROUND, 4000], GAP_SECONDS = 15;
const FAR_COST_FACTOR = 2; // far changes may cost up to this many times the quiet baseline's reads (the retries of a quiet body read nothing)
const WALKED_THROUGH = WALL_X + 2;

/** Command. A fixture: flat ground, a long wall at x WALL_X, a body at START that wants GOAL. `reads` counts world.getBlock calls (the cost of the searches). */
function fixture() {
  const state = {reads: 0, gap: false, listeners: []};
  const world = {
    getLight: () => ({sky: FULL_LIGHT, block: 0}), on: (type, fn) => { if (type === "block") state.listeners.push(fn); },
    getBlock: (x, y, z) => { state.reads++; return y < GROUND ? ID.stone : x === WALL_X && Math.abs(z) < WALL_HALF_LENGTH && y < WALL_TOP && !(state.gap && z === 0) ? ID.stone : 0; },
  };
  const events = [], bodies = new Bodies({g: {world, player: {body: {x: 1e6, y: GROUND, z: 1e6, w: 0.6, h: 1.8}}, mobs: {list: []}}, events, state: null});
  const e = {person: {id: 1, name: "P1"}, town: {id: 0}, mob: {body: {x: START[0], y: GROUND, z: START[1], vx: 0, vy: 0, vz: 0, w: BODY.w, h: BODY.h, onGround: true}}};
  const w = {x: GOAL[0], z: GOAL[1], dx: 0, dz: 1, moving: true, lift: 0, hidden: false, needs: null, climb: null, parent: null, meal: null, doing: "walks"};
  const changed = (x, y, z) => { for (const fn of state.listeners) fn(x, y, z, 0, 0); };
  const run = (seconds, farEvery = 0) => { let r = null, since = 0; for (let t = 0; t < seconds; t += TICK) { bodies.frame(TICK); r = bodies.step(e, w, TICK, 1, 4.4, false, GROUND); since += TICK; if (farEvery && since >= farEvery) { since = 0; changed(...FAR_CELL); } } return r; };
  return {state, bodies, e, run, changed};
}

// M1, M2: the same fixture twice, one left quiet, one with a block changing far away every FAR_CHANGE_EVERY seconds
const quiet = fixture(), noisy = fixture();
let rq = quiet.run(WARM_UP_SECONDS), rn = noisy.run(WARM_UP_SECONDS);
assert.equal(rq.blockCode, BLOCK.NO_ROUTE, `M1 the walled-off body is blocked (code ${rq.blockCode})`);
assert.equal(rn.blockCode, BLOCK.NO_ROUTE, "M1 the same in the second fixture");
const quietFrom = quiet.state.reads, noisyFrom = noisy.state.reads;
rq = quiet.run(WATCH_SECONDS); rn = noisy.run(WATCH_SECONDS, FAR_CHANGE_EVERY);
const quietCost = quiet.state.reads - quietFrom, noisyCost = noisy.state.reads - noisyFrom;
assert.ok(noisyCost <= FAR_COST_FACTOR * quietCost + 1, `M1 block changes far outside the window cause no new search: ${noisyCost} block reads with them, ${quietCost} without`);
console.log(`ok   M1 far changes cost ${noisyCost} reads against a quiet ${quietCost}`);
assert.equal(rn.blockReason, rq.blockReason, "M2 the refusal words are the same with the far changes");
assert.equal(rn.blockCode, rq.blockCode, "M2 the refusal code is the same");
assert.equal(noisy.e.mob.body.x < WALL_X, true, "M2 still on this side of the wall");
for (const f of [quiet, noisy]) { f.state.gap = true; for (let y = GROUND; y < WALL_TOP; y++) f.changed(WALL_X, y, 0); f.run(GAP_SECONDS); assert.ok(f.e.mob.body.x > WALKED_THROUGH, `M2 a gap opened inside the window is searched and he walks through (x ${f.e.mob.body.x.toFixed(1)})`); }
console.log("ok   M2 same refusals; a gap in the wall is found and walked through");

// M3
assert.deepEqual(bodiesModule.searchBox({x: 2.5, z: 0.5}, [15.5, 0.5], 12), {x0: -12, z0: -14, x1: 29, z1: 14});
const cache = new RouteCache({});
cache.blockChanged(500, 40, 500);
assert.equal(cache.changedIn({x0: 0, z0: 0, x1: 100, z1: 100}, 0), false, "M3 a change far outside the box");
cache.blockChanged(50, 40, 50);
assert.equal(cache.changedIn({x0: 0, z0: 0, x1: 100, z1: 100}, 0), true, "M3 a change inside the box");
assert.equal(cache.changedIn({x0: 0, z0: 0, x1: 100, z1: 100}, cache.version), false, "M3 nothing since the version");
console.log("ok   M3 searchBox, changedIn");
process.exit(0);

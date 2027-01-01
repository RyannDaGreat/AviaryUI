// A block change that no route search can see does not make a refused body search again (hang5; routecache.js walkNeutral, bodies.js stillShut).
// Seen on the page: a body refused for a goal 115 blocks off searched again every 2 s all day (55725 cells each, 1.0-1.5 s frames) because crops, torches and the like change somewhere in its 270 x 260 block window all the time.
// N1 cost: the body is walled off and blocked; a torch put up and taken down INSIDE the window every NOISE_EVERY seconds costs no new search (cells read stay near the quiet baseline); a wall block placed and removed in the window does.
// N2 equality: the refusal words are the same with and without the harmless changes; a gap opened in the wall (stone -> air) inside the window is searched at once and he walks through.
// N3 units: walkNeutral.
// Run: node tests/frontier_walkneutral.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import {Bodies, BLOCK} from "../src/game/frontier/world/bodies.js";
import * as routecache from "../src/game/frontier/world/routecache.js"; // namespace import: N3 reads walkNeutral last, so the old code fails N1 on behaviour, not on a missing export
const {RouteCache} = routecache, walkNeutral = (...ids) => routecache.walkNeutral(...ids);
import {BODY} from "../src/game/frontier/world/walk.js";
import {ID} from "../src/game/blocks.js";

const GROUND = 40, TICK = 0.1, FULL_LIGHT = 15, WALL_X = 10, WALL_HALF_LENGTH = 300, WALL_TOP = GROUND + 4, GOAL = [20.5, 0.5], START = [2.5, 0.5];
const WARM_UP_SECONDS = 30, WATCH_SECONDS = 40, NOISE_EVERY = 2.5, NOISE_CELL = [14, GROUND, 6], GAP_SECONDS = 15;
const NOISE_FACTOR = 2; // harmless changes may cost up to this many times the quiet baseline's reads (the retries of a quiet body read nothing)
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
  const changed = (x, y, z, oldId, newId) => { for (const fn of state.listeners) fn(x, y, z, oldId, newId); };
  const run = (seconds, noise = null) => { let r = null, since = 0; for (let t = 0; t < seconds; t += TICK) { bodies.frame(TICK); r = bodies.step(e, w, TICK, 1, 4.4, false, GROUND); since += TICK; if (noise && since >= NOISE_EVERY) { since = 0; changed(...NOISE_CELL, ...noise); } } return r; };
  return {state, bodies, e, run, changed};
}

// N1, N2: the same fixture three times: quiet, with a torch put up and down inside the window, with a stone placed and removed inside the window
const quiet = fixture(), torch = fixture(), stone = fixture();
let rq = quiet.run(WARM_UP_SECONDS), rt = torch.run(WARM_UP_SECONDS), rs = stone.run(WARM_UP_SECONDS);
for (const r of [rq, rt, rs]) assert.equal(r.blockCode, BLOCK.NO_ROUTE, `N1 the walled-off body is blocked (code ${r.blockCode})`);
const from = [quiet, torch, stone].map(f => f.state.reads);
rq = quiet.run(WATCH_SECONDS); rt = torch.run(WATCH_SECONDS, [ID.air, ID.torch]); rs = stone.run(WATCH_SECONDS, [ID.air, ID.stone]);
const [quietCost, torchCost, stoneCost] = [quiet, torch, stone].map((f, i) => f.state.reads - from[i]);
assert.ok(torchCost <= NOISE_FACTOR * quietCost + 1, `N1 a torch put up inside the window causes no new search: ${torchCost} block reads with it, ${quietCost} without`);
assert.ok(stoneCost > NOISE_FACTOR * quietCost + 1, `N1 a stone placed inside the window is searched again: ${stoneCost} block reads with it, ${quietCost} without`);
console.log(`ok   N1 torch changes cost ${torchCost} reads, stone changes ${stoneCost}, quiet ${quietCost}`);
assert.equal(rt.blockReason, rq.blockReason, "N2 the refusal words are the same with the torch");
assert.equal(rt.blockCode, rq.blockCode, "N2 the refusal code is the same");
assert.equal(torch.e.mob.body.x < WALL_X, true, "N2 still on this side of the wall");
for (const f of [quiet, torch, stone]) { f.state.gap = true; for (let y = GROUND; y < WALL_TOP; y++) f.changed(WALL_X, y, 0, ID.stone, ID.air); f.run(GAP_SECONDS); assert.ok(f.e.mob.body.x > WALKED_THROUGH, `N2 a gap opened inside the window is searched and he walks through (x ${f.e.mob.body.x.toFixed(1)})`); }
console.log("ok   N2 same refusals; a gap in the wall is found and walked through");

// N3
assert.equal(walkNeutral(ID.air, ID.torch), true, "N3 a torch put up");
assert.equal(walkNeutral(ID.torch, ID.air), true, "N3 a torch taken down");
assert.equal(walkNeutral(ID.stone, ID.dirt), true, "N3 two whole cubes look the same to a search");
assert.equal(walkNeutral(ID.air, ID.stone), false, "N3 a wall");
assert.equal(walkNeutral(ID.stone, ID.air), false, "N3 a wall opens");
assert.equal(walkNeutral(ID.air, ID.fence), false, "N3 a fence (its shape comes from the neighbours)");
assert.equal(walkNeutral(undefined, undefined), false, "N3 unknown blocks");
assert.equal(walkNeutral(ID.air, ID.air), false, "N3 the same id twice");
const cache = new RouteCache({});
cache.blockChanged(50, 40, 50, ID.air, ID.torch);
assert.equal(cache.changedIn({x0: 0, z0: 0, x1: 100, z1: 100}, 0), false, "N3 a torch inside the box is no change");
cache.blockChanged(50, 40, 50, ID.air, ID.stone);
assert.equal(cache.changedIn({x0: 0, z0: 0, x1: 100, z1: 100}, 0), true, "N3 a stone inside the box is a change");
const doors = new RouteCache({});
doors.skipAt = (x, y, z) => x === 60;
doors.blockChanged(60, 40, 50, ID.air, ID.stone);
assert.equal(doors.changedIn({x0: 0, z0: 0, x1: 100, z1: 100}, 0), false, "N3 a change in a cell the searches skip (a door's) is no change");
doors.blockChanged(61, 40, 50, ID.air, ID.stone);
assert.equal(doors.changedIn({x0: 0, z0: 0, x1: 100, z1: 100}, 0), true, "N3 a change in the next cell is");
console.log("ok   N3 walkNeutral, skipAt, changedIn");
process.exit(0);

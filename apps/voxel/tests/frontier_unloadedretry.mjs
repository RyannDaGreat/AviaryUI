// A refusal for land that is not loaded is searched again when a column in its window becomes ready (or a block changes in it), not on the clock (hang4; seen on the page, far spec, one sleeping
// villager: a margin 128 search, 55568 cells, 0.7 s, every RETRY_AFTER for 550 game minutes while the window touched a column that was not loaded).
// U1 the way round a wall lies over land that is not loaded and nothing changes for a minute: the block reads of that minute are a small part of the first search (old rule: one search every RETRY_AFTER).
// U2 the column then loads: he searches again once and walks round the wall to the goal.
// U3 loadedSignature: changes when a column in the box becomes ready.
// Run: node tests/frontier_unloadedretry.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import * as bodiesModule from "../src/game/frontier/world/bodies.js"; // namespace import: U3 reads the new helper last, so the old code fails U1 on behaviour
const {Bodies, BLOCK} = bodiesModule;
import {BODY} from "../src/game/frontier/world/walk.js";
import {ID} from "../src/game/blocks.js";

const GROUND = 40, TICK = 0.1, FULL_LIGHT = 15, UNLOADED = -1, WALL_X = 10, WALL_HEIGHT = 10, GAP_Z = 45, GOAL = [20.5, 0.5], START = [2.5, 0.5];
const FIRST_SECONDS = 8, QUIET_SECONDS = 60, WALK_SECONDS = 90, QUIET_SHARE = 20; // the quiet minute may read at most 1 / QUIET_SHARE of the first search's block reads
const CENTER = {cx: 0, cz: 0}, VIEW_DISTANCE = 7;

/** A wall across x = WALL_X for every z below GAP_Z; the land from z = GAP_Z on is not ready until state.ready, and the only way round the wall is over it. */
const state = {ready: false, reads: 0};
const getBlock = (x, y, z) => {
  state.reads++;
  if (z >= GAP_Z && !state.ready) return UNLOADED;
  if (y < GROUND) return ID.stone;
  return x === WALL_X && z < GAP_Z && y < GROUND + WALL_HEIGHT ? ID.stone : 0;
};
const bodies = new Bodies({g: {world: {getLight: () => ({sky: FULL_LIGHT, block: 0}), on: () => {}, center: CENTER, viewDistance: VIEW_DISTANCE, getBlock}, player: {body: {x: 1e6, y: GROUND, z: 1e6, w: 0.6, h: 1.8}}, mobs: {list: []}}, events: [], state: null});
const intent = goal => ({x: goal[0], z: goal[1], dx: 0, dz: 1, moving: true, lift: 0, hidden: false, needs: null, climb: null, parent: null, meal: null, doing: "walks"});
const s = {e: {person: {id: 1, name: "P1"}, town: {id: 0}, mob: {body: {x: START[0], y: GROUND, z: START[1], vx: 0, vy: 0, vz: 0, w: BODY.w, h: BODY.h, onGround: true}}}, w: intent(GOAL)};
let r = null;
const run = seconds => { for (let t = 0; t < seconds; t += TICK) { bodies.frame(TICK); r = bodies.step(s.e, s.w, TICK, 1, 4.4, false, GROUND); } };

// U1
state.reads = 0; run(FIRST_SECONDS);
const firstReads = state.reads;
assert.equal(r.blockCode, BLOCK.UNLOADED, `U1 the search met land that is not loaded (code ${r.blockCode})`);
state.reads = 0; run(QUIET_SECONDS);
assert.ok(state.reads * QUIET_SHARE < firstReads, `U1 a quiet minute reads ${state.reads} blocks, the first search ${firstReads}: no search again while nothing changes`);
console.log(`ok   U1 first ${FIRST_SECONDS} s read ${firstReads} blocks, the next ${QUIET_SECONDS} s read ${state.reads}`);

// U2
state.ready = true; state.reads = 0;
run(WALK_SECONDS);
assert.ok(state.reads > 0, "U2 a column became ready: he searched again");
assert.ok(s.e.mob.body.x > GOAL[0] - 2, `U2 he walked round the wall to the goal (x ${s.e.mob.body.x.toFixed(1)}, z ${s.e.mob.body.z.toFixed(1)})`);
console.log("ok   U2 the land loads: he searches and walks round the wall");

// U3
const {loadedSignature} = bodiesModule, box = {x0: 0, z0: 0, x1: 31, z1: 15};
assert.equal(loadedSignature({getBlock: (x) => (x < 16 ? 1 : UNLOADED)}, box), 1);
assert.equal(loadedSignature({getBlock: () => 1}, box), 100005);
console.log("ok   U3 loadedSignature");

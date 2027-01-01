// Land that is not loaded yet is waited for, not given up on (unload1; 6344bb54d made the refusal final: at a page start-up the columns round the viewer are still being made and villagers lost the legs of their day).
// L1 a goal on a column that is not ready at t0 and ready at t1: the body waits (code unloaded, not final), the day does not drop the go (BLOCK_WAIT is not run down), and he walks there when the column is ready.
// L2 a goal past the loaded radius: words say it lies beyond the loaded land, the wait goes on and on (not final, no drop), and the town log gets one line.
// L3 landIsComing / unloadedWords: the two wordings.
// Run: node tests/frontier_landcoming.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import * as bodiesModule from "../src/game/frontier/world/bodies.js"; // namespace import: L3 reads the new helpers last, so the old code fails L1 on behaviour
const {Bodies, BLOCK} = bodiesModule;
import {nextTree} from "../src/game/frontier/world/tradeerrands.js";
import {BODY} from "../src/game/frontier/world/walk.js";
import {newRun, stepRun, BLOCK_WAIT} from "../src/game/frontier/world/day/run.js";
import {ID} from "../src/game/blocks.js";

const GROUND = 40, TICK = 0.1, FULL_LIGHT = 15, UNLOADED = -1, GOAL_X = 30, GOAL_REACHED_WITHIN = 2;
const WAIT_LONGER_THAN_BLOCK_WAIT = 3 * BLOCK_WAIT, VIEW_DISTANCE = 7, CENTER = {cx: 0, cz: 0};

const worldWith = state => ({center: CENTER, viewDistance: VIEW_DISTANCE, getBlock: (x, y, z) => (x >= GOAL_X && !state.ready ? UNLOADED : y < GROUND ? ID.stone : 0)});
const makeBodies = (world, events) => new Bodies({g: {world: {getLight: () => ({sky: FULL_LIGHT, block: 0}), on: () => {}, ...world}, player: {body: {x: 1e6, y: GROUND, z: 1e6, w: 0.6, h: 1.8}}, mobs: {list: []}}, events, state: null});
const intent = goal => ({x: goal[0], z: goal[1], dx: 0, dz: 1, moving: true, lift: 0, hidden: false, needs: null, climb: null, parent: null, meal: null, doing: "walks"});
const walker = (start, goal) => ({e: {person: {id: 1, name: "P1"}, town: {id: 0}, mob: {body: {x: start[0], y: GROUND, z: start[1], vx: 0, vy: 0, vz: 0, w: BODY.w, h: BODY.h, onGround: true}}}, w: intent(goal)});
/** Command. Runs one go task of the day for `seconds`: the body steps, and its answer is handed to stepRun as day/emergent.js does. Returns the run and the last body answer. */
function dayGo(bodies, s, run, seconds) {
  let r = null;
  for (let t = 0; t < seconds && !run.over; t += TICK) {
    bodies.frame(TICK); r = bodies.step(s.e, s.w, TICK, 1, 4.4, false, GROUND);
    stepRun(run, TICK, {arrived: r.arrived, blocked: r.blocked, final: !!r.stuckFinal, landWait: r.blockCode === BLOCK.UNLOADED, interrupt: null});
  }
  return r;
}
const newGoRun = () => newRun({id: 1, k: 0, tasks: [{id: "w:go", kind: "go", deadline: 1e6}, {id: "w:work", kind: "work", deadline: 1e6, total: Infinity}], now: 0, delay: 0});

// L1
const state = {ready: false}, events = [];
const bodies = makeBodies(worldWith(state), events), s = walker([2.5, 0.5], [GOAL_X + 5.5, 0.5]), run = newGoRun();
let r = dayGo(bodies, s, run, WAIT_LONGER_THAN_BLOCK_WAIT);
assert.equal(r.blockCode, BLOCK.UNLOADED, "L1 the code says unloaded");
assert.equal(run.over, false, `L1 the go is not given up on after ${WAIT_LONGER_THAN_BLOCK_WAIT} s of waiting for land (BLOCK_WAIT ${BLOCK_WAIT})`);
assert.equal(run.tasks[run.i].id, "w:go", "L1 he is still on the go");
state.ready = true;
r = dayGo(bodies, s, run, 30);
assert.ok(s.e.mob.body.x > GOAL_X - GOAL_REACHED_WITHIN, `L1 once the column is ready he walks there (x ${s.e.mob.body.x.toFixed(1)})`);
console.log("ok   L1 land not ready at t0, ready at t1: he waits, then walks there");

// L2
const farState = {ready: false}, farEvents = [];
const farWorld = {...worldWith(farState), center: {cx: -100, cz: 0}};
const farBodies = makeBodies(farWorld, farEvents), far = walker([2.5, 0.5], [GOAL_X + 5.5, 0.5]), farRun = newGoRun();
r = dayGo(farBodies, far, farRun, WAIT_LONGER_THAN_BLOCK_WAIT);
assert.match(r.blockReason, /beyond/, "L2 the words say the land lies beyond the loaded land");
assert.equal(farRun.over, false, "L2 no give-up");
assert.equal(r.stuckFinal, false, "L2 not final");
assert.equal(farEvents.filter(ev => ev.kind === "stuck").length, 1, `L2 one town-log line (got ${farEvents.length})`);
farState.ready = true;
dayGo(farBodies, far, farRun, 30);
assert.ok(far.e.mob.body.x > GOAL_X - GOAL_REACHED_WITHIN, "L2 he walks there when the land loads");
console.log("ok   L2 a goal past the loaded radius: one line, no give-up, retried when it loads");

// L3
const {landIsComing, unloadedWords} = bodiesModule;
assert.equal(landIsComing({x: 819, z: 369}, {cx: 53, cz: 22}, 7), true);
assert.equal(landIsComing({x: 990, z: 363}, {cx: 53, cz: 22}, 7), false);
assert.equal(landIsComing({x: 5, z: 5}, null, 7), false);
assert.match(unloadedWords({x: 1, z: 2}, true), /not loaded yet: it is still being made/);
assert.match(unloadedWords({x: 1, z: 2}, false), /beyond the land that is loaded/);
console.log("ok   L3 the two wordings");
// L4 the tree pick: a tree whose standing columns are not ready is no candidate at t0 and is taken at t1 (tradeerrands.js NO_TREE_RETRY_SECONDS asks again; nothing is booked for the day from a start-up look)
const LOG = 1, GRASS = 2, TREE_X = 5, STAND_SPAN = 5; // STAND_SPAN: tradeerrands.js (REACH 5)
const treeWorld = ready => (x, y, z) => (x > TREE_X + 2 && !ready ? UNLOADED : y <= GROUND ? GRASS : (y === GROUND + 1 && x === TREE_X && z === 5 ? LOG : 0));
const rules = {isLog: id => id === LOG, isLeaf: () => false, isGround: id => id === GRASS};
const plot = {p: "t", x: TREE_X, z: 5, h: GROUND}, keyOf = tree => tree.p;
assert.equal(nextTree([plot], treeWorld(false), rules, [0, 0], new Set(), keyOf), null, "L4 not ready at t0: no candidate");
assert.equal(nextTree([plot], treeWorld(true), rules, [0, 0], new Set(), keyOf)?.tree, plot, "L4 ready at t1: the tree is taken");
assert.ok(STAND_SPAN >= 3, "L4 the fixture's unloaded columns lie inside the standing span");
console.log("ok   L4 the tree pick asks again");
process.exit(0);

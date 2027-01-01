// A body walled in whose goal drifts (the plan's spot walks on at the plan's speed while the body stands still) must end its search in "no way through the blocks" and wait: findRouteFor kept the window of a
// clipped search (it widens 12, 24, 48, 96, 128 blocks) under the EXACT goal point, so a goal that moved a few blocks a second made every frame start again at the small window, the widening never ended,
// st.blocked was never set and the body searched ~25000 cells every second all day (RIG match table, unlimited day, sawyer 513: 3201 failed searches, 9.9M of 10.3M cells).
// Run: node tests/frontier_goal_drift.mjs   Exit code 1 on a failure. Real Bodies.step on a flat world cut by a wall 700 blocks long (longer than the widest window), the body on one side, the goal on the other drifting 4.4 blocks a second.
import {ID} from "../src/game/blocks.js";
import {Bodies, goalMoved} from "../src/game/frontier/world/bodies.js";
import {BODY} from "../src/game/frontier/world/walk.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const GROUND = 40, WALL_X = 5, WALL_HALF_LENGTH = 350, WALL_HEIGHT = 12, GOAL_START_X = 100, DRIFT_PER_SECOND = 4.4, SECONDS = 40, TICK = 1, WALK_SPEED = 1.7;
const MAX_SEARCHES_WHEN_WALLED_IN = 40; // the widening takes five searches; the rest of the 40 s the body waits (RETRY_AFTER 2 s) for a block to change near its search: far below the 40+ of one a second
const world = {getBlock: (x, y, z) => (y < GROUND || (x === WALL_X && Math.abs(z) < WALL_HALF_LENGTH && y < GROUND + WALL_HEIGHT) ? ID.stone : 0), getLight: () => ({sky: 15, block: 0})};
const bodies = new Bodies({g: {world, player: {body: {x: 1e6, y: GROUND, z: 1e6, w: 0.6, h: 1.8}}, mobs: {list: []}}, events: [], state: null});
const body = {x: 0.5, y: GROUND, z: 0.5, vx: 0, vy: 0, vz: 0, w: BODY.w, h: BODY.h, onGround: true};
const e = {person: {id: 1, name: "Sawyer Test", job: "sawyer"}, town: {id: 0}, mob: {body}};
e.bd = {route: null, goal: null, since: 0, ref: null, refT: 0, retryAt: 0, noProgress: 0, blocked: null};

let searches = 0;
const findRouteFor = bodies.findRouteFor.bind(bodies);
bodies.findRouteFor = (...args) => { const searched = findRouteFor(...args); if (searched) searches++; return searched; }; // a call that ran a search (true), not one the gate turned away
for (let t = 0; t < SECONDS; t++) {
  const w = {x: GOAL_START_X + DRIFT_PER_SECOND * t, z: 0.5, dx: 1, dz: 0, moving: true, lift: 0, hidden: false, needs: null, climb: null, parent: null, meal: null, doing: "walks"};
  bodies.frame(TICK);
  bodies.step(e, w, TICK, 1, WALK_SPEED, false, GROUND);
}
// the reason goes on with where he stands and where the way ends (bodies.js noWayWords, 5f428dd79): it is checked by its start
check(!!e.bd.blocked && e.bd.blocked.reason.startsWith("no way through the blocks"), `the walled-in body ends in "no way through the blocks" (blocked: ${e.bd.blocked?.reason})`);
check(searches <= MAX_SEARCHES_WHEN_WALLED_IN, `it does not search again every second: ${searches} searches in ${SECONDS} s (at most ${MAX_SEARCHES_WHEN_WALLED_IN})`);

check(goalMoved([10, 10], 10.5, 10, undefined, 100) === false, "goalMoved: half a block of a 100 block trip is the same goal");
check(goalMoved([10, 10], 50, 10, undefined, 100) === true, "goalMoved: 40 blocks of a 100 block trip is a new goal");
check(goalMoved([10, 10, 41], 10, 10, 45, 100) === true, "goalMoved: another level is a new goal");
console.log(failed ? failed + " FAILED" : "all ok");
process.exit(failed ? 1 : 0);

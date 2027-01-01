// A body in a ONE-block-deep pool leaves it the way the player does: tread up and step onto a bank whose feet are up to the water-jump apex plus the auto-step above the bed
// (the player's own controller in this pool: bank feet 41 over bed feet 39 he climbs out; bank feet 42 he stays in; agents/.scratchpad/acts27/probe_player_pool.mjs). Not approved by the owner.
// P1 findRoute from the pool bed: bank +2 (feet 41) complete; bank +3 (feet 42) shut; bank +1 (feet 40) complete; a 2-deep pool with bank feet 41 complete (unchanged).
// P2 a real Bodies body put in the pool, goal on the bank: it arrives.
// Run: node tests/frontier_poolexit.mjs   Exit code 1 on a failure.
import {findRoute, BODY} from "../src/game/frontier/world/walk.js";
import {Bodies} from "../src/game/frontier/world/bodies.js";
import {PLAYER} from "../src/game/player.js";
import {ID} from "../src/game/blocks.js";

const BED_FEET = 39; // the pool bed's standing level: bed top y 38, water in the cell y 39
const POOL_EDGE_X = 5; // x of the bank's first column
const FULL_LIGHT = 15; // the light level of open sky
const ARRIVED = 0.3, TIMEOUT = 60, TICK = 0.05; // blocks, game seconds, seconds per frame
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

/** Pure function. A world: water `depth` blocks deep over a bed with feet at BED_FEET for x < POOL_EDGE_X, stone up to (not including) `bankTop` for x >= POOL_EDGE_X (the bank's feet are at bankTop). */
const poolWorld = (depth, bankTop) => ({getLight: () => ({sky: FULL_LIGHT, block: 0}), getBlock: (x, y, z) => (y < 0 ? ID.stone : x >= POOL_EDGE_X ? (y < bankTop ? ID.stone : 0) : y < BED_FEET ? ID.stone : y < BED_FEET + depth ? ID.water_8 : 0)});
const routeOut = (depth, bankTop) => findRoute(poolWorld(depth, bankTop), {x: 2.5, y: BED_FEET, z: 0.5}, [8.5, 0.5, bankTop], {goalY: bankTop, nearGoal: 1.5});

for (const [depth, bankTop, complete, label] of [[1, 41, true, "1-deep pool, bank feet 41 (2 above the bed): the player climbs out"], [1, 42, false, "1-deep pool, bank feet 42 (3 above the bed): the player stays in"], [1, 40, true, "1-deep pool, bank feet 40 (1 above the bed)"], [2, 41, true, "2-deep pool, bank feet 41: swum, pulled out"]]) {
  const r = routeOut(depth, bankTop);
  check(r.complete === complete, `P1 ${label}: route complete ${r.complete}`);
}

{ // P2 a body in the pool walks to the bank's goal
  const world = poolWorld(1, 41), bodies = new Bodies({g: {world, player: {body: {x: 1e6, y: 40, z: 1e6, w: 0.6, h: 1.8}}, mobs: {list: []}}, events: [], state: null});
  const body = {x: 2.5, y: BED_FEET, z: 0.5, vx: 0, vy: 0, vz: 0, w: BODY.w, h: BODY.h, onGround: true}, goal = [8.5, 0.5];
  const e = {person: {id: 1, name: "Ada"}, town: {id: 0}, mob: {body}}, w = {x: goal[0], z: goal[1], dx: 0, dz: 1, moving: true, lift: 0, hidden: false, needs: null, climb: null, parent: null, meal: null, doing: "walks"};
  let t = 0;
  while (t < TIMEOUT && Math.hypot(goal[0] - body.x, goal[1] - body.z) > ARRIVED) { bodies.frame(TICK); bodies.step(e, w, TICK, 1, PLAYER.walk, false, 41); t += TICK; }
  check(Math.hypot(goal[0] - body.x, goal[1] - body.z) <= ARRIVED, `P2 a body in the 1-deep pool reaches the bank's goal (ended at ${body.x.toFixed(1)}, ${body.y.toFixed(1)}, ${body.z.toFixed(1)} after ${t.toFixed(0)} s)`);
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);

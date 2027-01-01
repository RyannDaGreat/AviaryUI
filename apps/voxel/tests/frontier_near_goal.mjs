// A goal inside a block (a bed, a seat, a post): the route ends at the first reachable place within nearGoal of it instead of a search of the whole window (walk.js findRoute o.nearGoal; bodies.js findRouteFor).
// Run: node tests/frontier_near_goal.mjs
import {findRoute} from "../src/game/frontier/world/walk.js";
import {Bodies} from "../src/game/frontier/world/bodies.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const FLOOR = 40, GOAL = [5.5, 0.5], NEAR_GOAL = 1.5, CHEAP = 100, PILE_TOP = 44; // the floor is solid under y 40; the goal cell is solid up to PILE_TOP (a body does not fit in it)
const world = {getBlock: (x, y, z) => (y < FLOOR || (x === 5 && z === 0 && y < PILE_TOP) ? 1 : 0)}, from = {x: 0.5, y: FLOOR, z: 0.5};

const whole = findRoute(world, from, GOAL), near = findRoute(world, from, GOAL, {nearGoal: NEAR_GOAL});
check(!whole.complete && whole.expanded > 5 * CHEAP, `without nearGoal the search takes the whole window and does not reach the cell: complete ${whole.complete}, ${whole.expanded} cells`);
check(near.complete && near.near === true && near.expanded < CHEAP, `with nearGoal the route ends beside the cell: complete ${near.complete}, near ${near.near}, ${near.expanded} cells`);
const end = near.points.at(-1);
check(Math.hypot(end[0] - GOAL[0], end[2] - GOAL[1]) <= NEAR_GOAL, `the route ends within ${NEAR_GOAL} blocks of the goal point (${end.map(v => v.toFixed(1))})`);
const open = findRoute({getBlock: (x, y) => (y < FLOOR ? 1 : 0)}, from, GOAL, {nearGoal: NEAR_GOAL});
check(open.complete && !open.near, "a goal with a place to stand is searched as before (not near)");
// a kept route with no steps (the body already stands at the nearest place of the spot) is a known route, not a crash (cardeats, unfed: "Cannot read properties of undefined (reading '0')")
const kept = {points: [], complete: true, near: true}, known = Bodies.prototype.knownRoute.call({routeCache: {get: () => kept}, g: {world}, doorAt: () => null}, from, GOAL);
check(known === kept, "knownRoute gives a route with no steps back as it is");
console.log(failed ? failed + " FAILED" : "all ok");
process.exit(failed ? 1 : 0);

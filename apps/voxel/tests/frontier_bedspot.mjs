// A plan spot with no standing place (a bunk bed's far end: bed boxes in its cells, the nearest free floor farther than NEAR_ENOUGH) is never the route's goal:
// the body walks to the approach cell beside the bed (approach.js) and lies down from there. Before: no search could end "near", it read the whole window and the body never arrived (Ida Thatcher: 55725 cells, refused "unloaded").
// Run: node tests/frontier_bedspot.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import {Bodies, NEAR_ENOUGH} from "../src/game/frontier/world/bodies.js";
import {approachOf} from "../src/game/frontier/world/approach.js";
import {BODY} from "../src/game/frontier/world/walk.js";
import {ID} from "../src/game/blocks.js";

const GROUND = 40, TICK = 0.1, TRIP_SECONDS = 60, FULL_LIGHT = 15;
const BED_HEIGHT = 2, BED_LIFT = 1.8; // a bed two blocks high has no standing place on it (a hop is one block); BED_LIFT: the rest pose's lift, its top (2) within lift + 0.3 (bodies.js restTop probes that far)
const ALCOVE_HEIGHT = 3, BED = {x0: 10, x1: 11, z: 0}; // a bed two cells long, one wide, in an alcove: walls at z -1 and 1 along it and at x 12 past its end; open at x 9
const inBed = (x, y, z) => x >= BED.x0 && x <= BED.x1 && z === BED.z && y < GROUND + BED_HEIGHT;
const inAlcove = (x, y, z) => y < GROUND + ALCOVE_HEIGHT && ((x >= BED.x0 && x <= BED.x1 + 1 && Math.abs(z - BED.z) === 1) || (x === BED.x1 + 1 && z === BED.z));
const world = {getLight: () => ({sky: FULL_LIGHT, block: 0}), getBlock: (x, y, z) => (y < GROUND || inBed(x, y, z) || inAlcove(x, y, z) ? ID.stone : 0), on: () => {}};
const bodies = new Bodies({g: {world, player: {body: {x: 1e6, y: GROUND, z: 1e6, w: 0.6, h: 1.8}}, mobs: {list: []}}, events: [], state: null});
let cells = 0; // cells the searches took (the bank spent)
const orig = bodies.findRouteFor.bind(bodies);
bodies.findRouteFor = (e, st, b, w) => { const before = bodies.searchBank, ran = orig(e, st, b, w); cells += Math.max(0, before - bodies.searchBank); return ran; };

const SPOT = [BED.x1 + 0.5, BED.z + 0.5], START = [2.5, 0.5];
const e = {person: {id: 1, name: "Ida"}, town: {id: 0}, mob: {body: {x: START[0], y: GROUND, z: START[1], vx: 0, vy: 0, vz: 0, w: BODY.w, h: BODY.h, onGround: true}}};
const w = {x: SPOT[0], z: SPOT[1], dx: 0, dz: 1, moving: false, lift: BED_LIFT, hidden: false, needs: null, climb: null, parent: null, meal: null, doing: "is asleep", route: true};
const b = e.mob.body;

const approach = approachOf(world, SPOT[0], SPOT[1], GROUND, null);
assert.ok(approach && approach.dist > NEAR_ENOUGH, `the fixture's bed end has no standing place within NEAR_ENOUGH (nearest: ${JSON.stringify(approach)})`);
console.log(`ok   fixture: the spot ${SPOT} has its nearest standing place at ${approach.x},${approach.z}, ${approach.dist.toFixed(2)} away (NEAR_ENOUGH ${NEAR_ENOUGH})`);

let lay = null;
for (let t = 0; t < TRIP_SECONDS && !lay; t += TICK) {
  bodies.frame(TICK);
  const from = [b.x, b.z];
  bodies.step(e, w, TICK, 1, 4.4, false, GROUND);
  if (e.bd.resting) lay = {from, cells, seconds: t};
}
const walk = Math.hypot(SPOT[0] - START[0], SPOT[1] - START[1]);
console.log(`     cells read ${cells}, the walk is ${walk.toFixed(1)} blocks, ${lay ? `lay down at ${lay.seconds.toFixed(1)} s from ${lay.from.map(v => v.toFixed(2))}` : "never lay down"}, blocked: ${e.bd.blocked?.reason ?? null}`);
assert.ok(lay, "the body lies down on the bed (it never arrived)");
assert.ok(Math.hypot(lay.from[0] - approach.x, lay.from[1] - approach.z) <= NEAR_ENOUGH, `it lay down from the approach cell ${approach.x},${approach.z}, not from ${lay.from}`);
const WALK_CELLS = Math.ceil(walk) ** 2 * 4; // a search that goes to the spot's approach reads the cells round a walk this long, a few of each block of it
assert.ok(lay.cells <= WALK_CELLS, `the cells read (${lay.cells}) are of the order of the walk (${walk.toFixed(1)} blocks: ${WALK_CELLS}), not of the window`);
console.log("ok   the body walked to the approach cell beside the bed and lies down on it, reading the cells of a walk");

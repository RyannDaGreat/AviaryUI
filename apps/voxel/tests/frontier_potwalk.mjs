// A body standing in a cauldron (a workshop station: walls 0.69 over the pot floor, the floor is a standing level, and a 0.6 body fits the 0.75 inside) walks out of it. On the page build 5 villagers of 3 towns
// (3 farmers, a papermaker, a woodcutter) stood in the pots of a workshop row and the town log said "the body does not get on along a route that was found again 3 times": the route went from pot to pot over the
// walls (the search looked at the levels of two cells, not at the border between them) and the body pressed on the wall: canHop wanted a higher level ahead.
// Run: node tests/frontier_potwalk.mjs   Exit code 1 on a failure. The world: flat stone, a row of cauldrons along z = 2 with a gap at x = 4, a stone wall behind it (z = 3); the goal is 9 blocks east.
import assert from "node:assert/strict";
import {Bodies} from "../src/game/frontier/world/bodies.js";
import {BODY, findRoute, borderAt, OPEN_BORDER, HOP_BORDER, CLOSED_BORDER} from "../src/game/frontier/world/walk.js";
import {ID} from "../src/game/blocks.js";

const GROUND = 40, TICK = 0.1, SECONDS = 20, FULL_LIGHT = 15, POT_TOP = GROUND + 0.3125 /* the pot floor: the box [1/16, 3/16 .. 5/16] of the cauldron */, POTS = new Set([1, 2, 3, 5]), GOAL = [10.5, 2.5];
const world = {getLight: () => ({sky: FULL_LIGHT, block: 0}), getBlock: (x, y, z) => (y < GROUND ? ID.stone : y === GROUND && z === 2 && POTS.has(x) ? ID.cauldron : z === 3 && x >= 0 && x <= 8 && y < GROUND + 3 ? ID.stone : 0), on: () => {}};
const bodies = new Bodies({g: {world, player: {body: {x: 1e6, y: GROUND, z: 1e6, w: 0.6, h: 1.8}}, mobs: {list: []}}, events: [], state: null});
const intent = {x: GOAL[0], z: GOAL[1], goalY: GROUND + 1, dx: 0, dz: 1, moving: true, lift: 0, hidden: false, needs: null, climb: null, parent: null, meal: null, doing: "is gathering"};

/** Command. A fresh body in the pot at cell x walks to GOAL for SECONDS; returns where it ends and the last step result. */
function walkFrom(x) {
  const body = {x: x + 0.5, y: POT_TOP, z: 2.5, vx: 0, vy: 0, vz: 0, w: BODY.w, h: BODY.h, onGround: true}, e = {person: {id: x, name: `Pot${x}`}, town: {id: 0}, mob: {body}};
  let r = null;
  for (let t = 0; t < SECONDS; t += TICK) { bodies.frame(TICK); r = bodies.step(e, intent, TICK, 1, 4.4, false, GROUND); }
  return {body, r};
}

assert.equal(borderAt(world, 2, POT_TOP, 2.5), HOP_BORDER, "the rim between two pots is a wall that can be hopped");
assert.equal(borderAt(world, 4.5, GROUND, 2.5), OPEN_BORDER, "open ground");
assert.equal(borderAt(world, 4.5, GROUND, 3), CLOSED_BORDER, "a wall three high is no border to cross");
assert.ok(findRoute(world, {x: 1.5, y: POT_TOP, z: 2.5}, GOAL).complete, "a route from the pot reaches the goal");
for (const x of [...POTS]) {
  const {body, r} = walkFrom(x);
  assert.ok(Math.hypot(body.x - GOAL[0], body.z - GOAL[1]) < 0.5, `from the pot at x ${x} the body ends at ${body.x.toFixed(2)},${body.z.toFixed(2)} (blocked ${r.blockCode}), not at the goal`);
  console.log(`ok   from the pot at x ${x} the body walks out and reaches the goal`);
}
console.log("PASS");

// A body shut in a gallery (a pit's chamber under the ground) that the day sends to open ground: the walk is blocked, but NOT final and NOT worded "the spot is inside <block>": the spot has a place to stand, the way out is the
// trouble (acts26: miners Edda, Runa, Vera lost the work leg of 3 days to "inside dirt/stone" read at the level the route ended). A spot truly inside a wall keeps the final answer.
// Run: node tests/frontier_gallerywalk.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import * as bodyModule from "../src/game/frontier/world/bodies.js";
const {Bodies} = bodyModule;
import {BODY} from "../src/game/frontier/world/walk.js";
import {ID} from "../src/game/blocks.js";

const GROUND = 40, TICK = 0.1, SECONDS = 6, FULL_LIGHT = 15, FLOOR = 34;
const CHAMBER = {x0: 5, x1: 6, z: 5, y0: FLOOR, y1: FLOOR + 1}; // air cells shut in by rock: 2 x 1 x 2 blocks, 6 blocks under the surface
const WALL = [20, 22]; // a solid block of 3 x 3 x 3 cells above the ground: a spot inside it has nowhere to stand
const solid = (x, y, z) => {
  if (x >= CHAMBER.x0 && x <= CHAMBER.x1 && z === CHAMBER.z && y >= CHAMBER.y0 && y <= CHAMBER.y1) return false;
  return y < GROUND || (x >= WALL[0] && x <= WALL[1] && z >= WALL[0] && z <= WALL[1] && y < GROUND + 3);
};
const world = {getLight: () => ({sky: FULL_LIGHT, block: 0}), getBlock: (x, y, z) => (solid(x, y, z) ? ID.stone : 0), on: () => {}};
const bodies = new Bodies({g: {world, player: {body: {x: 1e6, y: GROUND, z: 1e6, w: 0.6, h: 1.8}}, mobs: {list: []}}, events: [], state: null});
const intent = goal => ({x: goal[0], z: goal[1], dx: 0, dz: 1, moving: true, lift: 0, hidden: false, needs: null, climb: null, parent: null, meal: null, doing: "works"});
/** Command. A body at (x, y, z) walks toward `goal` for SECONDS; returns its entry (e.bd holds the blocked state). */
function walkFrom(at, goal) {
  const e = {person: {id: 1, name: "P1"}, town: {id: 0}, mob: {body: {x: at[0], y: at[1], z: at[2], vx: 0, vy: 0, vz: 0, w: BODY.w, h: BODY.h, onGround: true}}}, w = intent(goal);
  for (let t = 0; t < SECONDS; t += TICK) { bodies.frame(TICK); bodies.step(e, w, TICK, 1, 4.4, false, GROUND); }
  return e;
}

const shut = walkFrom([5.5, FLOOR, CHAMBER.z + 0.5], [30.5, 30.5]);
assert.ok(shut.bd.blocked, "the body in the chamber is blocked");
assert.equal(shut.bd.blocked.final, false, "a way shut from where he stands is not final: a climb out or a changed block can open it");
assert.match(shut.bd.blocked.reason, /^no way through the blocks from where he stands \(5\.5,34,5\.5\)/, shut.bd.blocked.reason);
assert.doesNotMatch(shut.bd.blocked.reason, /inside/);
console.log(`ok   shut in a gallery: blocked, not final, says "${shut.bd.blocked.reason}"`);

const wall = walkFrom([14.5, GROUND, 21.5], [21.5, 21.5]);
assert.ok(wall.bd.blocked?.near || wall.bd.blocked?.final, "a spot inside a wall: still near or final");
console.log("ok   a spot inside a solid block keeps its answer");

assert.equal(bodyModule.noWayWords([232.5, 36, 667.5], [232.5, 36, 670.5], 2.2), "no way through the blocks from where he stands (232.5,36,667.5): the way ends at 232.5,36,670.5, 2.2 blocks short of the spot");
console.log("ok   noWayWords");

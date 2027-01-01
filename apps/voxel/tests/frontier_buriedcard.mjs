// A body that STARTS inside the ground has no route out. The town log blamed the goal ("the spot is inside dirt ... the nearest that can be reached is 136 blocks away"): bodies.js read the goal's column at the BODY's
// level (goalY = the route's end, which is the body when nothing is reachable). The card must say where the body is: "the body is stuck inside the ground (stone) at X,Y,Z".
// Run: node tests/frontier_buriedcard.mjs   Exit code 1 on a failure. The world: flat stone, top block at y 39 (feet at 40); the body's feet are at y 38 (two inside the ground: one inside it, the body climbs out by itself); the goal is 9 blocks east on open ground.
import assert from "node:assert/strict";
import {Bodies, buriedWords} from "../src/game/frontier/world/bodies.js";
import {BODY} from "../src/game/frontier/world/walk.js";
import {ID} from "../src/game/blocks.js";

const GROUND = 40, BURIED_Y = GROUND - 2, TICK = 0.1, SECONDS = 20, FULL_LIGHT = 15, GOAL = [10.5, 2.5];
const world = {getLight: () => ({sky: FULL_LIGHT, block: 0}), getBlock: (x, y, z) => (y < GROUND ? ID.stone : 0), on: () => {}};
const events = [], bodies = new Bodies({g: {world, player: {body: {x: 1e6, y: GROUND, z: 1e6, w: 0.6, h: 1.8}}, mobs: {list: []}}, events, state: null});
const intent = {x: GOAL[0], z: GOAL[1], dx: 0, dz: 1, moving: true, lift: 0, hidden: false, needs: null, climb: null, parent: null, meal: null, doing: "is gathering"}; // no goalY: the page's plans give none
const body = {x: 1.5, y: BURIED_Y, z: 2.5, vx: 0, vy: 0, vz: 0, w: BODY.w, h: BODY.h, onGround: true}, e = {person: {id: 1, name: "Vera Stone"}, town: {id: 0}, mob: {body}};
let r = null;
for (let t = 0; t < SECONDS; t += TICK) { bodies.frame(TICK); r = bodies.step(e, intent, TICK, 1, 4.4, false, GROUND); }

assert.equal(buriedWords("Stone", [1.5, 39, 2.5]), "the body is stuck inside the ground (stone) at 1.5,39,2.5");
const told = events.filter(ev => ev.kind === "stuck" && ev.actors?.[0] === 1);
console.log(`body ${body.x.toFixed(2)},${body.y.toFixed(2)},${body.z.toFixed(2)} blocked ${r.blocked} blockCode ${r.blockCode} moving ${r.moving}`);
console.log(`card: ${r.stuckReason}; town log: ${told.map(ev => ev.text).join(" | ")}`);
assert.ok(r.stuck, "the buried body is stuck");
assert.match(r.stuckReason, /the body is stuck inside the ground \(stone\) at 1\.5,38,2\.5/, "the card says the body is buried");
assert.ok(!/the spot is inside/.test(r.stuckReason), "the card does not blame the goal");
assert.equal(told.length, 1, "the town is told once");
assert.match(told[0].text, /stuck inside the ground/, "the town log says the body is buried");
console.log("PASS");

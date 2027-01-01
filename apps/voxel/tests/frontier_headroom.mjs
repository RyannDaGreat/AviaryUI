// A walk that ends short because leaves (or blocks) leave no room for the body box over a hop says so: "no room to stand or hop there: leaves or blocks overhead (at x,y,z)", with the reason code
// "no_headroom" (bodies.js BLOCK) in the step result (blockCode), goResult (code) and the errand's failure (errands.js `failed.code`), instead of "no way through the blocks".
// The farmers' refused walks of Glenrock were targets under or beside a tree canopy (body11's finding). Run: node tests/frontier_headroom.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import {Bodies, goResult, BLOCK, noRoomWords, whyShort} from "../src/game/frontier/world/bodies.js";
import {BODY, findRoute} from "../src/game/frontier/world/walk.js";
import {ActorRefusal} from "../src/game/actor/actor.js";
import {ID} from "../src/game/blocks.js";

const GROUND = 40, TICK = 0.1, SECONDS = 10, FULL_LIGHT = 15; // game seconds a body is stepped (a search takes the first frame)
const STEP_X = 10, CANOPY_X = STEP_X - 1, CANOPY_Y = GROUND + 2; // the ground is one block higher from STEP_X on (a hop of 1), over the whole window: the only way on is the hop from CANOPY_X, whose cell has leaves two blocks over the ground (a body box of 1.25 needs the hopped height GROUND + 1 plus 1.25)
const makeWorld = canopy => ({getLight: () => ({sky: FULL_LIGHT, block: 0}), getBlock: (x, y, z) => (y < GROUND || (x >= STEP_X && y < GROUND + 1) ? ID.stone : canopy && x === CANOPY_X && y === CANOPY_Y ? ID.oak_leaves : 0), on: () => {}});
const bodiesOn = world => new Bodies({g: {world, player: {body: {x: 1e6, y: GROUND, z: 1e6, w: 0.6, h: 1.8}}, mobs: {list: []}}, events: [], state: null});
const intent = goal => ({x: goal[0], z: goal[1], goalY: GROUND + 1, dx: 0, dz: 1, moving: true, lift: 0, hidden: false, needs: null, climb: null, parent: null, meal: null, doing: "is gathering"});
/** Command. A fresh body at x 2.5 walking to `goal` for SECONDS; returns the last step result. */
function walkTo(world, goal) {
  const bodies = bodiesOn(world), e = {person: {id: 1, name: "Ada"}, town: {id: 0}, mob: {body: {x: 2.5, y: GROUND, z: 2.5, vx: 0, vy: 0, vz: 0, w: BODY.w, h: BODY.h, onGround: true}}}, w = intent(goal);
  let r = null;
  for (let t = 0; t < SECONDS; t += TICK) { bodies.frame(TICK); r = bodies.step(e, w, TICK, 1, 4.4, false, GROUND); }
  return r;
}

const WORDS = new RegExp(`^no room to stand or hop there: leaves or blocks overhead \\(at ${CANOPY_X},${GROUND + 1},2\\)$`);
const FAR = [STEP_X + 4.5, 2.5], NEAR = [STEP_X + 0.5, 2.5]; // a spot 4 blocks past the hop (stuck), and the spot just over it (1 block from the nearest place reached: near)

assert.equal(findRoute(makeWorld(false), {x: 2.5, y: GROUND, z: 2.5}, FAR).complete, true, "control: without the canopy the hop is walked");
const route = findRoute(makeWorld(true), {x: 2.5, y: GROUND, z: 2.5}, FAR);
assert.ok(!route.complete && route.noRoom, "with the canopy the route ends short and says where there was no room");
assert.deepEqual(route.noRoom, {x: CANOPY_X, y: GROUND + 1, z: 2});

const far = walkTo(makeWorld(true), FAR);
assert.ok(far.stuck && far.blockCode === BLOCK.NO_HEADROOM, `stuck for lack of room: ${far.blockCode}`);
assert.match(far.stuckReason, WORDS, "the card's words are the true reason");
const gr = goResult(far, far.y, {x: FAR[0], z: FAR[1]});
assert.ok(gr.blocked && gr.code === "no_headroom" && WORDS.test(gr.reason), `goResult: ${gr.code} / ${gr.reason}`);
console.log(`ok   far spot behind the canopy: "${far.stuckReason}" (${far.blockCode})`);

const near = walkTo(makeWorld(true), NEAR);
assert.ok(!near.stuck && near.blocked && near.blockCode === BLOCK.NO_HEADROOM, `a spot one block past the hop: blocked (near), code ${near.blockCode}`);
const gn = goResult(near, near.y, {x: NEAR[0], z: NEAR[1]});
assert.ok(gn.code === "no_headroom" && WORDS.test(gn.reason), `goResult: ${gn.code} / ${gn.reason}`);
console.log(`ok   near spot behind the canopy: "${gn.reason}" (${gn.code})`);

const open = walkTo(makeWorld(false), FAR);
assert.ok(!open.blocked && open.blockCode === null, "control: no canopy, not blocked");

assert.equal(goResult({gap: 7, blocked: true}, 41, {x: 9, z: 4}).code, BLOCK.NO_ROUTE, "a step that does not say gives no_route");
assert.equal(whyShort(null, true, "w").code, BLOCK.INSIDE_BLOCK);
assert.equal(noRoomWords({x: 1, y: 2, z: 3}), "no room to stand or hop there: leaves or blocks overhead (at 1,2,3)");
assert.equal(new ActorRefusal("x", "no_headroom").code, "no_headroom");
assert.equal(new ActorRefusal("x").code, null);
console.log("ok   codes");

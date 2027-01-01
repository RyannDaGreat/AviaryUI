// A body that walks to a bed (a spot inside a block) presses against it a little over REST_REACH (0.7) from the spot, and lies down on it from there: restTop reach is NEAR_ENOUGH once the body is blocked "near".
// Before: it stood beside the bed for ever, the plan said asleep and the body was not resting (65 per 1000 adult-seconds). Real Bodies.step on a flat world with a one-block bed.
// Run: node tests/frontier_bed_snap.mjs   Exit code 1 on a failure.
import {ID} from "../src/game/blocks.js";
import {Bodies} from "../src/game/frontier/world/bodies.js";
import {BODY} from "../src/game/frontier/world/walk.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const GROUND = 40, BED_HEIGHT = 2, SPOT = [5.5, 0.5], BED_TOP = GROUND + BED_HEIGHT; // the bed is a pillar two blocks high (a body hops one block, so it cannot walk onto it) and the spot is its centre: a body does not fit in it
const TICK = 0.1, WALK_SPEED = 1.7, SECONDS = 60, LIE_LIFT = BED_HEIGHT; // invented, not approved: test frame, test walk speed, and how long a body may take to lie down
const world = {getBlock: (x, y, z) => (y < GROUND || (x === 5 && z === 0 && y < GROUND + BED_HEIGHT) ? ID.stone : 0), getLight: () => ({sky: 15, block: 0})};

/** Command. One body walks to the bed spot with the plan saying it rests there (lift on, not moving); returns its state after SECONDS or when it rests. */
function lieDown(from) {
  const bodies = new Bodies({g: {world, player: {body: {x: 1e6, y: GROUND, z: 1e6, w: 0.6, h: 1.8}}, mobs: {list: []}}, events: [], state: null});
  const body = {x: from[0], y: GROUND, z: from[1], vx: 0, vy: 0, vz: 0, w: BODY.w, h: BODY.h, onGround: true};
  const e = {person: {id: 1, name: "Ada"}, town: {id: 0}, mob: {body}}, w = {x: SPOT[0], z: SPOT[1], dx: 0, dz: 1, moving: false, lift: LIE_LIFT, hidden: false, needs: null, climb: null, parent: null, meal: null, doing: "sleeps"};
  for (let t = 0; t < SECONDS && !e.bd?.resting; t += TICK) { bodies.frame(TICK); bodies.step(e, w, TICK, 1, WALK_SPEED, false, GROUND); }
  return {body, st: e.bd};
}

const done = lieDown([SPOT[0] - 3, SPOT[1]]);
check(done.st.resting === true, `a body walking to a bed inside a block lies down on it (resting ${done.st.resting}, blocked ${JSON.stringify(done.st.blocked)}, at ${done.body.x.toFixed(2)},${done.body.z.toFixed(2)})`);
check(Math.abs(done.body.y - BED_TOP) < 1e-6, `and lies on the bed's top, ${BED_TOP} (y ${done.body.y})`);
{ // another body in the way is a wait that ends by itself, unless it lies in its bed (a bunk shared by two: one stood beside it for 220 s)
  const mate = {x: 5.8, y: GROUND, z: 0.5, w: BODY.w, h: BODY.h}, me = {x: 5.0, y: GROUND, z: 0.5}, wait = lying => Bodies.prototype.waitingCause.call({g: {player: {body: {x: 1e6, y: 0, z: 1e6}}, mobs: {list: [{body: {...mate, resting: lying}}]}}, doorAt: () => null}, {bd: {route: null}}, me, {x: 5.5, z: 0.5});
  check(wait(false) === "body in the way", "a body standing at the next step is a wait that ends by itself");
  check(wait(true) === null, "a body lying in its bed there is not");
}
console.log(failed ? failed + " FAILED" : "all ok");
process.exit(failed ? 1 : 0);

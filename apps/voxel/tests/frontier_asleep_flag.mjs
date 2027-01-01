// A body flagged "no progress along a route" (bodies.js watchProgress) that then lies down on its bed kept the flag: step()'s rest branch returns before the "a body at its spot is blocked by nothing" clear, so the card of a
// villager asleep in bed read "stuck: no progress along a route" (Edda Stone on the page: body = plan spot, on a bed, no route). A body at rest is blocked by nothing.
// Run: node tests/frontier_asleep_flag.mjs   Exit code 1 on a failure. Real Bodies.step on a flat world with a one-block bed; the stale flag is set by hand, as watchProgress sets it.
import {ID} from "../src/game/blocks.js";
import {Bodies, BLOCK} from "../src/game/frontier/world/bodies.js";
import {BODY} from "../src/game/frontier/world/walk.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const GROUND = 40, BED_HEIGHT = 2, SPOT = [5.5, 0.5], TICK = 0.1, WALK_SPEED = 1.7, NEXT_TO_BED = 0.2; // the bed is a pillar two blocks high; the body starts beside its spot, in reach of lying down
const world = {getBlock: (x, y, z) => (y < GROUND || (x === 5 && z === 0 && y < GROUND + BED_HEIGHT) ? ID.stone : 0), getLight: () => ({sky: 15, block: 0})};
const bodies = new Bodies({g: {world, player: {body: {x: 1e6, y: GROUND, z: 1e6, w: 0.6, h: 1.8}}, mobs: {list: []}}, events: [], state: null});
const body = {x: SPOT[0] - NEXT_TO_BED, y: GROUND, z: SPOT[1], vx: 0, vy: 0, vz: 0, w: BODY.w, h: BODY.h, onGround: true};
const e = {person: {id: 1, name: "Edda Stone"}, town: {id: 0}, mob: {body}}, w = {x: SPOT[0], z: SPOT[1], dx: 0, dz: 1, moving: false, lift: BED_HEIGHT, hidden: false, needs: null, climb: null, parent: null, meal: null, doing: "sleeps"};
e.bd = {route: null, goal: null, since: 0, ref: null, refT: 0, retryAt: 0, noProgress: 3, blocked: {since: 0, version: 0, near: false, kind: "stuck", reason: "no progress along a route", code: BLOCK.NO_PROGRESS, from: [body.x, body.z]}};

bodies.frame(TICK);
const out = bodies.step(e, w, TICK, 1, WALK_SPEED, false, GROUND);
check(e.bd.resting === true, "the body lies down on the bed");
check(out.stuck === false && out.stuckReason === null, `a body asleep on its bed does not read stuck (stuck ${out.stuck}, ${out.stuckReason})`);
check(out.blocked === false && e.bd.blocked === null, "and is not blocked");
check(e.bd.noProgress === 0, "and its no-progress count starts again");
console.log(failed ? failed + " FAILED" : "all ok");
process.exit(failed ? 1 : 0);

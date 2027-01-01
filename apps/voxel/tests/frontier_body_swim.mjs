// A villager body swims as the player does (swim.js swimStep through bodies.advance, walk.js water-surface nodes): it crosses a pond and climbs the bank, the crossing takes distance / PLAYER.swim,
// and no body put anywhere in a lake stays in it. Real Bodies over a block grid, no town.
// Run: node tests/frontier_body_swim.mjs   Exit code 1 on a failure.
import {Bodies} from "../src/game/frontier/world/bodies.js";
import {BODY} from "../src/game/frontier/world/walk.js";
import {PLAYER} from "../src/game/player.js";
import {ID} from "../src/game/blocks.js";

const GROUND = 40, BED = 37; // ground top at y = 40; a pond bed three blocks deep under the surface (water at y 37..39, surface 40)
const WALK_SPEED = PLAYER.walk; // the plan's walk speed given to the body
const TICKS = [0.016, 0.05, 0.1]; // walking is measured at ticks of at most 0.1 s
const TIMEOUT = 90; // game seconds: a body that has not arrived by then is stuck
const SPEED_TOLERANCE = 0.05; // share: the steady speed in water against PLAYER.swim (invented, not approved by the owner)
const SPLASH_DEPTH = 0.3; // blocks under the ground the feet are when the body is in the water
const ARRIVED = 0.3;

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

/** Pure function. A world of flat ground (top at GROUND) with a pond: water over a bed (BED) in the cells `inPond(x, z)` says. */
const FULL_LIGHT = 15; // the light level of open sky
const pondWorld = inPond => ({getLight: () => ({sky: FULL_LIGHT, block: 0}), getBlock: (x, y, z) => (inPond(x, z) ? (y < BED ? ID.stone : y < GROUND ? ID.water_8 : 0) : y < GROUND ? ID.stone : 0)});

/**
 * Command. Walks a body from `from` to `goal` (x, z) in frames of `tick` seconds with real Bodies.step until it is within ARRIVED or TIMEOUT passes.
 * @returns {{t: number, arrived: boolean, body: object, trace: {t: number, x: number, y: number}[]}} trace = the body's place at the end of each frame
 */
function swim(world, from, goal, tick) {
  const bodies = new Bodies({g: {world, player: {body: {x: 1e6, y: GROUND, z: 1e6, w: 0.6, h: 1.8}}, mobs: {list: []}}, events: [], state: null}), body = {x: from[0], y: GROUND, z: from[1], vx: 0, vy: 0, vz: 0, w: BODY.w, h: BODY.h, onGround: true};
  const e = {person: {id: 1, name: "Ada"}, town: {id: 0}, mob: {body}}, w = {x: goal[0], z: goal[1], dx: 0, dz: 1, moving: true, lift: 0, hidden: false, needs: null, climb: null, parent: null, meal: null, doing: "walks"};
  const trace = [];
  let t = 0;
  while (t < TIMEOUT && Math.hypot(goal[0] - body.x, goal[1] - body.z) > ARRIVED) {
    bodies.frame(tick); bodies.step(e, w, tick, 1, WALK_SPEED, false, GROUND); t += tick;
    trace.push({t, x: body.x, y: body.y});
  }
  return {t, arrived: Math.hypot(goal[0] - body.x, goal[1] - body.z) <= ARRIVED, body, trace};
}

{ // a six-block pond across the way: in the water the body swims at the player's swim speed (the steady stretch), at any frame length, and it climbs the far bank
  const POND_X0 = 10, POND_WIDTH = 6, world = pondWorld(x => x >= POND_X0 && x < POND_X0 + POND_WIDTH), predicted = POND_WIDTH / PLAYER.swim;
  const STEADY_FROM = 1, STEADY_TO_X = POND_X0 + POND_WIDTH - BODY.w; // the stretch measured: from this long after the splash (the entry speed fades at waterAccel) to short of the far bank (the pull-out)
  for (const tick of TICKS) {
    const r = swim(world, [6.5, 0.5], [22.5, 0.5], tick), splash = r.trace.find(p => p.y < GROUND - SPLASH_DEPTH), landed = r.trace.find(p => p.t > splash.t && p.y >= GROUND - SPLASH_DEPTH);
    const from = r.trace.find(p => p.t >= splash.t + STEADY_FROM), to = r.trace.find(p => p.x >= STEADY_TO_X), speed = (to.x - from.x) / (to.t - from.t);
    console.log(`tick ${tick} s: arrived ${r.arrived} at ${r.t.toFixed(1)} s; in the water ${(landed.t - splash.t).toFixed(2)} s (${POND_WIDTH} blocks at ${PLAYER.swim} would be ${predicted.toFixed(2)} s); steady swim speed ${speed.toFixed(2)} blocks per second`);
    check(r.arrived, `tick ${tick}: the body crosses the pond and climbs the bank to its goal`);
    check(Math.abs(speed / PLAYER.swim - 1) <= SPEED_TOLERANCE, `tick ${tick}: steady swim speed within ${100 * SPEED_TOLERANCE} percent of PLAYER.swim (${PLAYER.swim})`);
  }
}

{ // a body put anywhere in a lake gets out: a 15 x 15 lake, three blocks deep, banks level with the surface
  const LAKE = 15, world = pondWorld((x, z) => x >= 0 && x < LAKE && z >= 0 && z < LAKE), goal = [LAKE + 6.5, LAKE / 2], STEP = 3.5;
  let stuck = 0, worst = 0, count = 0;
  for (let x = 0.5; x < LAKE; x += STEP) for (let z = 0.5; z < LAKE; z += STEP) {
    const r = swim(world, [x, z], goal, 0.1), expected = Math.hypot(goal[0] - x, goal[1] - z) / PLAYER.swim; count++;
    if (!r.arrived) { stuck++; console.log(`stuck from (${x}, ${z}): ended at (${r.body.x.toFixed(1)}, ${r.body.y.toFixed(1)}, ${r.body.z.toFixed(1)})`); }
    worst = Math.max(worst, r.t / expected);
  }
  check(stuck === 0, `${count} bodies put in a ${LAKE} x ${LAKE} lake: ${stuck} stay in it (worst time ${worst.toFixed(2)} times distance / swim speed)`);
}

if (failed) { console.log(failed + " FAILED"); process.exit(1); }
console.log("all ok");

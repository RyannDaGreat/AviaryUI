// Body route searches are sliced (bodies.js findRouteFor: walk.js routeSearch advanced each frame by the cells the frame's search bank holds): no frame of a body spends more cells than the bank,
// a long but possible walk still arrives, and a goal nobody can reach ends in the same words as the unsliced search gave. Before: one findRoute took the whole window in one frame (a debt of thousands of cells).
// Run: node tests/frontier_slicedwalk.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import {Bodies} from "../src/game/frontier/world/bodies.js";
import {BODY} from "../src/game/frontier/world/walk.js";
import {ID} from "../src/game/blocks.js";

const GROUND = 40, TICK = 0.01, FULL_LIGHT = 15, TRIP_SECONDS = 120; // TICK: a 10 ms frame, whose bank (25000 cells a game second) holds 250 cells
const WALL = {x: 5, z0: -30, z1: 30, height: 3}; // a wall across x = 5, long: the way round it is 30 blocks out and back
const ROCK = {x0: 40, x1: 42, z0: 40, z1: 42, height: 3}; // a block of 3 x 3 x 3 cells: a spot in its middle has no standing place within reach
const solid = (x, y, z) => y < GROUND || (x === WALL.x && z >= WALL.z0 && z <= WALL.z1 && y < GROUND + WALL.height) || (x >= ROCK.x0 && x <= ROCK.x1 && z >= ROCK.z0 && z <= ROCK.z1 && y < GROUND + ROCK.height);
const world = {getLight: () => ({sky: FULL_LIGHT, block: 0}), getBlock: (x, y, z) => (solid(x, y, z) ? ID.stone : 0), on: () => {}};
const bodies = new Bodies({g: {world, player: {body: {x: 1e6, y: GROUND, z: 1e6, w: 0.6, h: 1.8}}, mobs: {list: []}}, events: [], state: null});
const intent = goal => ({x: goal[0], z: goal[1], dx: 0, dz: 1, moving: true, lift: 0, hidden: false, needs: null, climb: null, parent: null, meal: null, doing: "walks"});
const walker = (from, goal) => ({e: {person: {id: 1, name: "P"}, town: {id: 0}, mob: {body: {x: from[0], y: GROUND, z: from[1], vx: 0, vy: 0, vz: 0, w: BODY.w, h: BODY.h, onGround: true}}}, w: intent(goal), goal});

/** Command. Steps a walker frame by frame; returns the most cells one frame spent, the frame's grant, the frames it took, whether it arrived. */
function walk(s, seconds = TRIP_SECONDS) {
  const b = s.e.mob.body; let most = 0, grant = 0, frames = 0;
  for (let t = 0; t < seconds && Math.hypot(s.goal[0] - b.x, s.goal[1] - b.z) > 0.3; t += TICK) {
    bodies.frame(TICK); grant = bodies.searchBank; const before = bodies.searchBank;
    bodies.step(s.e, s.w, TICK, 1, 4.4, false, GROUND); frames++;
    most = Math.max(most, before - bodies.searchBank);
  }
  return {most, grant, frames, arrived: Math.hypot(s.goal[0] - b.x, s.goal[1] - b.z) <= 0.3};
}

const long = walk(walker([2.5, 0.5], [8.5, 0.5])); // round the end of the wall, 30 blocks out and 30 back
assert.ok(long.arrived, "the long walk round the wall arrives");
assert.ok(long.most <= long.grant + 1, `no frame spent more than the bank (${long.most} of ${long.grant})`);
console.log(`ok   a long walk (round a wall of ${WALL.z1 - WALL.z0 + 1} blocks) arrives in ${long.frames} frames; the most cells a frame spent: ${long.most} (the bank grants ${long.grant})`);

const rock = walker([30.5, 41.5], [41.5, 41.5]), refused = walk(rock, TRIP_SECONDS);
assert.ok(rock.e.bd.blocked, "a spot in the middle of a rock ends blocked, as the unsliced search ended");
assert.ok(refused.most <= refused.grant + 1, `no frame spent more than the bank (${refused.most} of ${refused.grant})`);
console.log(`ok   a spot in a rock is refused with "${rock.e.bd.blocked.reason.slice(0, 60)}"; the most cells a frame spent: ${refused.most} (the bank grants ${refused.grant})`);

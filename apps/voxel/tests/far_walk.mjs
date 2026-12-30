// The player walks the same 10 million blocks from the origin as at the origin: every step is the same size, and a wall stops the body at the same
// distance from its face. Physics runs in JS float64 (no Float32Array in player.js), so a step of 0.003 blocks must not vanish at 1e7.
// Run: node tests/far_walk.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";
import {Player} from "../src/game/player.js";
import {ID} from "../src/game/blocks.js";

const DT = 1 / 60;
const FLOOR_Y = 40;
const FRAMES = 300;
/** Offsets (blocks) from the origin to test: round, non-round, and one near 2^31, where the world's int32 block maths ends (origin.js). The body's physics itself is float64. */
const OFFSETS = [0, 1e5, 1e7, 12345678.25, 2e9];
/** The wall's face is this far in front of the start (blocks). */
const WALL_DISTANCE = 6;
/** The float64 spacing at 2e9 is 2.4e-7 blocks; a step may differ from the origin's by this much (the sum of the two roundings), no more. */
const STEP_TOLERANCE = 1e-6;
/** The body is at rest against the wall to this precision (blocks). */
const REST_TOLERANCE = 1e-6;

const input = down => ({isDown: a => down.includes(a), wasPressed: () => false});
const ctx = {glider: false, emit: () => {}};

/** Command (allocates). Walks (sprinting along -z) from `offset` and returns the per-frame steps and the final distance walked. A stone floor below FLOOR_Y; with `wall` a wall WALL_DISTANCE ahead. */
function walk(offset, wall) {
  const world = {getBlock: (x, y, z) => (y < FLOOR_Y || (wall && y < FLOOR_Y + 3 && z <= Math.floor(offset) - WALL_DISTANCE) ? ID.stone : 0), minY: -64, terrain: {gravityScale: 1}};
  const p = new Player(); p.mode = "creative"; p.teleport(0.5, FLOOR_Y, offset + 0.5);
  const start = p.body.z, steps = [], keys = input(["forward", "sprint"]);
  let last = start;
  for (let i = 0; i < FRAMES; i++) { p.update(DT, world, keys, ctx); steps.push(last - p.body.z); last = p.body.z; }
  return {steps, walked: start - last, y: p.body.y};
}

/** Pure function. The part of `offset` after the point: the origin walk starts at the same place inside its block, so the wall is the same distance away. */
const fractionOf = offset => offset - Math.floor(offset);
let failed = 0;
for (const offset of OFFSETS) {
  const base = walk(fractionOf(offset), false), baseWall = walk(fractionOf(offset), true); // the same walk at the origin
  assert.ok(base.walked > WALL_DISTANCE, "the walk covers more than the wall distance");
  const open = walk(offset, false), wall = walk(offset, true);
  const worst = Math.max(...open.steps.map((s, i) => Math.abs(s - base.steps[i])));
  const smallest = Math.min(...open.steps.filter(s => s > 0));
  const stop = Math.abs(wall.walked - baseWall.walked);
  const ok = worst < STEP_TOLERANCE && stop < REST_TOLERANCE && Math.abs(open.y - base.y) < REST_TOLERANCE && smallest > 0;
  console.log(ok ? "ok  " : "FAIL", `offset ${offset}: biggest step difference ${worst.toExponential(2)}, smallest step ${smallest.toFixed(6)} (at the origin ${Math.min(...base.steps.filter(s => s > 0)).toFixed(6)}), stop at the wall differs by ${stop.toExponential(2)}`);
  if (!ok) failed++;
}
process.exit(failed ? 1 : 0);

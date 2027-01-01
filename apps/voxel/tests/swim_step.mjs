// The swim step shared by the player and the villagers' bodies (swim.js): it is the rule player.js had inline (a linear approach of each velocity component, treading water vertically),
// taken out unchanged. The reference functions below are the old inline lines, copied; the new functions must give the same numbers over a grid of inputs.
// Run: node tests/swim_step.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import {PLAYER} from "../src/game/player.js";
import {approachVelocity, treadVy, swimStep, canPullOut, POOL_EXIT} from "../src/game/swim.js";
import {ID} from "../src/game/blocks.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** Reference: player.js before the extraction, horizontal `approach`. */
const oldApproach = (v, target, accel, dt) => v + clamp(target - v, -accel * dt, accel * dt);
/** Reference: player.js before the extraction, treading water vertically (jump 3.2, sneak -3.6, else -1.8, 26 per second squared). */
const oldTread = (vy, jump, sneak, dt) => { const target = jump ? 3.2 : sneak ? -3.6 : -1.8; return vy + clamp(target - vy, -26 * dt, 26 * dt); };

let compared = 0;
for (const dt of [0.001, 0.016, 0.05, 0.1, 1]) for (const v of [-9, -3.6, -1.8, 0, 1.2, 2.4, 3.2, 9]) {
  for (const target of [-4, 0, 2.4, 5]) { assert.equal(approachVelocity(v, target, PLAYER.waterAccel, dt), oldApproach(v, target, PLAYER.waterAccel, dt)); compared++; }
  for (const [jump, sneak] of [[false, false], [true, false], [false, true], [true, true]]) { assert.equal(treadVy(v, jump, sneak, dt), oldTread(v, jump, sneak, dt)); compared++; }
}
console.log(`ok   ${compared} inputs: approachVelocity and treadVy equal the old inline lines of player.js`);

const p = {speed: PLAYER.swim, accel: PLAYER.waterAccel};
let v = [0, 0, 0];
for (let i = 0; i < 100; i++) v = swimStep(v, {stream: null}, {x: 1, z: 0, jump: false, sneak: false}, 0.05, p);
assert.deepEqual(v.map(c => +c.toFixed(3)), [PLAYER.swim, -1.8, 0]);
console.log("ok   swimStep: held for 5 s it reaches PLAYER.swim horizontally and sinks at 1.8");
v = swimStep([0, 0, 0], {stream: [0, 1]}, {x: 0, z: 0, jump: false, sneak: false}, 10, p);
assert.deepEqual(v.map(c => +c.toFixed(3)), [0, -1.8, 1]);
console.log("ok   swimStep: running water carries a body that does not swim");

/** A bank: water over a bed at y 38 for x < 5 (surface at y 40), ground of top `bankTop` for x >= 5. */
const bank = bankTop => ({getBlock: (x, y, z) => (x >= 5 ? (y < bankTop ? ID.stone : 0) : y < 38 ? ID.stone : y < 40 ? ID.water_8 : 0)});
const body = {x: 4.8, y: 40 - 0.75, z: 0.5, w: 0.6, h: 1.25};
assert.equal(canPullOut(bank(40), body, 1, 0), true);
assert.equal(canPullOut(bank(42), body, 1, 0), false);
assert.equal(POOL_EXIT.speed, 9);
console.log("ok   canPullOut: a bank level with the water surface is climbed, a bank two blocks higher is not");
console.log("all passed");

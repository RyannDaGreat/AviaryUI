// The villagers' errands live in game seconds: a frame of the real clock at x1, x2, x5 and x10 hands the actors dt * speed seconds, in steps of at most 0.5 s (actorwork.js ActorWork.frame, runtime.js).
// Before, the actors were given the real dt while the bodies walked on dt * speed: at x10 a miner's pick swung at one tenth of the pace of his walk.
// Run: node tests/frontier_errand_speed.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import {ActorWork} from "../src/game/frontier/world/actorwork.js";

const MAX_STEP = 0.5, FRAME = 1 / 60, SPEEDS = [0, 1, 2, 5, 10];
/** Command. Runs `frames` frames of FRAME real seconds at a speed on a stand-in whose update only records its steps; returns the game seconds handed on and the longest step. */
function run(speed, frames) {
  const steps = [], work = Object.create(ActorWork.prototype);
  work.update = h => steps.push(h);
  for (let i = 0; i < frames; i++) work.frame(FRAME, speed);
  return {seconds: steps.reduce((s, h) => s + h, 0), longest: Math.max(0, ...steps)};
}
for (const speed of SPEEDS) {
  const {seconds, longest} = run(speed, 600), expected = 600 * FRAME * speed;
  console.log(`x${speed}: 10 real seconds -> ${seconds.toFixed(3)} game seconds (expected ${expected}), longest step ${longest.toFixed(3)} s`);
  assert.ok(Math.abs(seconds - expected) < 1e-6, `x${speed}: ${seconds} game seconds, expected ${expected}`);
  assert.ok(longest <= MAX_STEP + 1e-9, `x${speed}: a step of ${longest} s`);
}
// a long frame (a stall of 2 real seconds at x10) is cut in steps too
const stall = Object.create(ActorWork.prototype), steps = []; stall.update = h => steps.push(h); stall.frame(2, 10);
assert.ok(Math.abs(steps.reduce((s, h) => s + h, 0) - 20) < 1e-6 && Math.max(...steps) <= MAX_STEP + 1e-9, "a 2 s frame at x10 is 20 game seconds in steps of at most 0.5");
console.log("ok  the actors are given game seconds (dt * speed) in steps of at most 0.5 s");

// Run: node tests/origin.mjs. The helpers of src/game/origin.js: the examples of their docstrings, and the float32 claims they make.
import assert from "node:assert/strict";
import {phaseOf, phaseOffsets, PHASE_NAMES} from "../src/game/shaders/phases.js";
import {gustDriftFrame, GUST_PERIOD} from "../src/game/wind/index.js";
import {ORIGIN_STEP, originFor, originFor3, toLocal, splitCoordinate, splitPoint, cellOffset} from "../src/game/origin.js";

assert.equal(ORIGIN_STEP % 16, 0, "a chunk never straddles two origins");
assert.equal(originFor(100, 0), 0);
assert.equal(originFor(10_000_000.5, 0), 9_998_336);
assert.equal(originFor(9_998_336 + 300, 9_998_336), 9_998_336);
assert.equal(originFor(9_998_336 + ORIGIN_STEP + 1, 9_998_336), 10_002_432);
assert.deepEqual(originFor3([5, 70, -9000], [0, 0, 0]), [0, 0, -8192]);
assert.deepEqual(toLocal([9_998_337.5, 64, 3], [9_998_336, 0, 0]), [1.5, 64, 3]);
assert.deepEqual(splitCoordinate(9_998_337.5), {origin: 9_998_336, local: 1.5});
assert.deepEqual(splitCoordinate(-5000.25), {origin: -4096, local: -904.25});
assert.deepEqual(splitPoint([9_998_337.5, 64, -5000.25]), {hi: [9_998_336, 0, -4096], lo: [1.5, 64, -904.25]});
assert.deepEqual(splitPoint([3, 70, 4]), {hi: [0, 0, 0], lo: [3, 70, 4]});
assert.equal(cellOffset(9_998_336, 16), 159_973_376);
assert.equal(cellOffset(8192, 0.5), 4096);
assert.throws(() => cellOffset(4096, 1 / 3));

// the claim: the local part survives a float32 to well under a pixel, at any distance that a JS number holds exactly
for (const far of [1e5, 1e6, 1e7, 3e7, 2 ** 31, 2 ** 40]) {
  for (const frac of [0.0, 0.37, 0.999, 5.123456]) {
    const x = Math.floor(far) + frac, {origin, local} = splitCoordinate(x);
    assert.equal(origin + local, x, `split is exact at ${x}`);
    assert.ok(Math.abs(Math.fround(local) - local) < 0.0005, `float32 keeps the local part to 0.0005 block at ${x}`);
    assert.ok(Math.abs(local) <= ORIGIN_STEP / 2);
  }
}
// the problem it solves: a float32 of the world coordinate itself
const lost = Math.abs(Math.fround(1e7 + 0.37) - (1e7 + 0.37));
assert.ok(lost > 0.3, `at 1e7 a float32 world position is off by ${lost}`);
// water pattern phases: the origin part, worked out in float64, makes cos(k . (origin + local)) equal cos(k . local + phase)
assert.equal(phaseOf([1, 0], [0, 0, 0]), 0);
assert.ok(phaseOf([0.5, 0], [4 * Math.PI, 0, 0]) < 1e-9 || phaseOf([0.5, 0], [4 * Math.PI, 0, 0]) > 2 * Math.PI - 1e-9);
assert.equal(phaseOf([2, 1], [1, 0, 3]), 5);
assert.equal(phaseOffsets([0, 0, 0], {x: 1, y: 0}, new Array(PHASE_NAMES.length)).every(v => v === 0), true);
for (const far of [4096 * 3, 9_998_336, 4096 * 500_000]) {
  const k = [6.1, -2.3], origin = [far, 0, 4096], local = [1234.5678, -77.25];
  const direct = Math.cos(k[0] * (origin[0] + local[0]) + k[1] * (origin[2] + local[1])), split = Math.cos(k[0] * local[0] + k[1] * local[1] + phaseOf(k, origin));
  assert.ok(Math.abs(direct - split) < 1e-6, `the split phase gives the same wave at origin ${far}: ${direct} vs ${split}`);
}
assert.deepEqual(gustDriftFrame({x: 100, y: 200}, [0, 0, 0]), [100, 200]);
assert.deepEqual(gustDriftFrame({x: 100, y: 200}, [4096, 0, -4096]), [612, 4296]);
assert.equal(GUST_PERIOD, 4608);
console.log("origin: ok (float32 of 1e7 + 0.37 is off by " + lost.toFixed(2) + " block; the local part is off by under 0.0005)");

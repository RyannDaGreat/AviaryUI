import {test} from "node:test";
import assert from "node:assert/strict";
import {niceStep, tickValues, stepDecimals, formatTick} from "./ticks.js";

test("niceStep", () => {
  assert.equal(niceStep(10, 5), 2);
  assert.equal(niceStep(7.3, 6), 1);
  assert.equal(niceStep(0.03, 4), 0.01);
  assert.equal(niceStep(100, 4), 20);
  assert.throws(() => niceStep(0, 4));
});

test("tickValues", () => {
  assert.deepEqual(tickValues(-1, 1, 0.5), [-1, -0.5, 0, 0.5, 1]);
  assert.deepEqual(tickValues(0.05, 0.35, 0.1), [0.1, 0.2, 0.3]);
  assert.deepEqual(tickValues(-0.3, 0.3, 0.1), [-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3]);
});

test("stepDecimals and formatTick", () => {
  assert.equal(stepDecimals(0.25), 2);
  assert.equal(stepDecimals(5), 0);
  assert.equal(formatTick(-0.5, 0.5), "−0.5");
  assert.equal(formatTick(3, 1), "3");
  assert.equal(formatTick(0, 0.1), "0");
  assert.equal(formatTick(200000, 100000), "2e5");
  assert.equal(formatTick(-0.00005, 0.00005), "−5e−5");
});

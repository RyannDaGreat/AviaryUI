import {test} from "node:test";
import assert from "node:assert/strict";
import {boundsList, displayScale, displayMatrix, mathToWorld, worldToMath, worldHalfExtents, insideBounds} from "./transform.js";

const B = {x: [-10, 10], y: [-1, 1], z: [0, 4]};

test("boundsList validates", () => {
  assert.deepEqual(boundsList({x: [-5, 5], y: [0, 1], z: [-2, 2]}), [[-5, 5], [0, 1], [-2, 2]]);
  assert.throws(() => boundsList({x: [1, 1], y: [0, 1], z: [0, 1]}), /bounds.x must have lo < hi/);
});

test("displayScale cube and equal", () => {
  assert.deepEqual(displayScale(B, "cube"), [0.1, 1, 0.5]);
  assert.deepEqual(displayScale(B, "equal"), [0.1, 0.1, 0.1]);
  assert.throws(() => displayScale(B, "wide"), /aspect/);
});

test("displayMatrix maps math z to world up, math y away", () => {
  assert.deepEqual(displayMatrix({x: [0, 2], y: [0, 2], z: [0, 2]}, "cube"), [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, -1, -1, 1, 1]);
  assert.deepEqual(mathToWorld([2, 2, 2], {x: [0, 2], y: [0, 2], z: [0, 2]}, "cube"), [1, 1, -1]);
});

test("worldToMath inverts mathToWorld", () => {
  for (const aspect of ["cube", "equal"]) {
    const w = mathToWorld([3, -0.5, 1], B, aspect);
    worldToMath(w, B, aspect).forEach((v, i) => assert.ok(Math.abs(v - [3, -0.5, 1][i]) < 1e-12));
  }
});

test("worldHalfExtents and insideBounds", () => {
  assert.deepEqual(worldHalfExtents(B, "equal").map((v) => +v.toFixed(12)), [1, 0.2, 0.1]);
  assert.deepEqual(worldHalfExtents(B, "cube"), [1, 1, 1]);
  assert.equal(insideBounds([0, 0, 2.01], {x: [-1, 1], y: [-1, 1], z: [-2, 2]}, 0.01), true);
  assert.equal(insideBounds([0, 0, 2.5], {x: [-1, 1], y: [-1, 1], z: [-2, 2]}, 0.01), false);
});

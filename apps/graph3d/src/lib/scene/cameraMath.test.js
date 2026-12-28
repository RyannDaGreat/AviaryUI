import {test} from "node:test";
import assert from "node:assert/strict";
import {mathDirToWorld, easeInOutCubic, lerpAngle, lerpCamera, fitPoints, PRESETS} from "./cameraMath.js";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test("mathDirToWorld", () => {
  assert.deepEqual(mathDirToWorld([0, -1, 0]), [0, 0, 1]);
  assert.deepEqual(mathDirToWorld([0, 0, 2]), [0, 1, 0]);
  for (const d of Object.values(PRESETS)) close(Math.hypot(...mathDirToWorld(d)), 1);
});

test("easing and angles", () => {
  assert.equal(easeInOutCubic(0.5), 0.5);
  assert.equal(easeInOutCubic(0.25), 0.0625);
  assert.equal(easeInOutCubic(1), 1);
  close(Math.abs(lerpAngle(3, -3, 0.5)), Math.PI, 1e-3);
});


test("lerpCamera", () => {
  assert.deepEqual(lerpCamera({target: [0, 0, 0], radius: 2, theta: 0, phi: 1, zoom: 1}, {target: [2, 0, 0], radius: 4, theta: 1, phi: 1, zoom: 3}, 0.5),
    {target: [1, 0, 0], radius: 3, theta: 0.5, phi: 1, zoom: 2});
});

test("fitPoints", () => {
  const f = fitPoints([[1, 1, 0], [-1, -1, 0]], [0, 0, 1], [0, 1, 0], 90, 1, 1);
  close(f.distance, 1);
  close(f.halfHeight, 1);
  const wide = fitPoints([[2, 0, 0]], [0, 0, 1], [0, 1, 0], 90, 2, 1); // 2 wide on a 2:1 screen needs half-height 1
  close(wide.halfHeight, 1);
});

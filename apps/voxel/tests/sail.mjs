// Sails of block-built boats (assembly/sail.js), no browser: what counts as a mast and a sail, the push of the wind, a hull under sail in the rowing step.
// Run: node tests/sail.mjs
import assert from "node:assert/strict";
import {sailArea, sailPush, rudderRate, MAST_MIN} from "../src/game/assembly/sail.js";
import {stepBoat} from "../src/game/boats/rowing.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const MAST = 1, CLOTH = 2, isMast = id => id === MAST, isCloth = id => id === CLOTH;
const column = (x, z, y0, n) => Array.from({length: n}, (_, i) => [x, y0 + i, z, MAST]);

test("cloth beside a tall mast is sail; far cloth and short posts are not", () => {
  const cells = [...column(0, 0, 0, 4), [1, 1, 0, CLOTH], [1, 2, 0, CLOTH], [-2, 3, 0, CLOTH], [9, 1, 0, CLOTH]];
  assert.equal(sailArea(cells, isMast, isCloth), 3);
  assert.equal(sailArea([...column(0, 0, 0, MAST_MIN - 1), [1, 1, 0, CLOTH]], isMast, isCloth), 0);
});

test("cloth above or below the mast's height is not sail", () => {
  assert.equal(sailArea([...column(0, 0, 5, 3), [1, 4, 0, CLOTH], [1, 8, 0, CLOTH], [1, 6, 0, CLOTH]], isMast, isCloth), 1);
});

test("a broken mast gives two masts only where each part is tall enough", () => {
  const cells = [...column(0, 0, 0, 3), ...column(0, 0, 4, 2), [1, 0, 0, CLOTH], [1, 4, 0, CLOTH]];
  assert.equal(sailArea(cells, isMast, isCloth), 1);
});

test("sailPush: running, across and into the wind", () => {
  const run = sailPush(4, 10, [0, -5], 0), beam = sailPush(4, 10, [5, 0], 0), against = sailPush(4, 10, [0, 5], 0);
  assert.ok(Math.abs(run - 0.9) < 1e-9 && Math.abs(beam - 0.495) < 1e-9 && against === 0, `${run} ${beam} ${against}`);
  assert.equal(sailPush(0, 10, [0, -5], 0), 0);
  assert.ok(sailPush(8, 10, [0, -5], 0) > run, "more sail pushes more");
  assert.ok(sailPush(4, 40, [0, -5], 0) < run, "a heavier hull is pushed less");
});

test("rudderRate needs way on", () => {
  assert.equal(rudderRate(0, 1), 0);
  assert.ok(Math.abs(rudderRate(2, 1) + 0.24) < 1e-9);
  assert.equal(rudderRate(100, -1), 0.5);
});

test("a hull under sail picks up speed from rest in the rowing step and holds a heading", () => {
  let s = {x: 0, z: 0, yaw: 0, vx: 0, vz: 0, omega: 0, phase: 0};
  for (let i = 0; i < 600; i++) {
    const push = sailPush(6, 12, [0, -4], s.yaw), hx = -Math.sin(s.yaw), hz = -Math.cos(s.yaw);
    s = {...s, vx: s.vx + hx * push / 60, vz: s.vz + hz * push / 60};
    s = stepBoat(s, {forward: 0, turn: 0, power: 1, sailing: true}, {x: 0, z: 0}, 1 / 60).state;
  }
  assert.ok(s.vz < -1 && s.z < -10, `vz ${s.vz.toFixed(2)} z ${s.z.toFixed(1)}`);
  let still = {x: 0, z: 0, yaw: 0, vx: 0, vz: 0, omega: 0, phase: 0};
  still = stepBoat({...still, vz: -0.015}, {forward: 0, turn: 0, power: 1}, {x: 0, z: 0}, 1 / 60).state;
  assert.equal(still.vz, 0, "without sail a hull that slow comes to rest");
});

console.log(`${passed} passed`);

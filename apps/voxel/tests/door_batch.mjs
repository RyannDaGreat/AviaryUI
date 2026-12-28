// Moving door parts (node, no browser). The blended batch (glass doors, revolving door wings) sorts its quads far to near each frame; a
// regression (2.3.18, commit 170c6ddb1) sorted the whole scratch capacity (256 quads) instead of this frame's quads, so the drawn range held stale
// quads and the real glass was never drawn: glass doors popped open and shut with no motion, and the revolving door was invisible.
// Also checks that a swing and a slide give many distinct poses over their time, with the manager's easing.
// Run: node tests/door_batch.mjs
import assert from "node:assert/strict";
import * as THREE from "three";
import {QuadBatch, addBox} from "../src/game/multiblock/entity.js";
import {poseOf, applyPose} from "../src/game/multiblock/geometry.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const fakeRenderer = eye => ({scene: {add() {}, remove() {}}, blendMeshes: new Set(), camera: {position: new THREE.Vector3(...eye)}, opaqueMaterial: new THREE.MeshBasicMaterial(), blendMaterial: new THREE.MeshBasicMaterial()});
const LAYERS = [1, 1, 1, 1, 1, 1], LIGHT = {sky: 15, rgb: 0}, BOX_QUADS = 6;
const ease = t => t * t * (3 - 2 * t); // manager.js ease

/** Query. The quad numbers the batch will draw (its draw range read through the index buffer). */
const drawnQuads = batch => { const n = batch.geo.drawRange.count / 6, idx = batch.geo.index.array, out = []; for (let k = 0; k < n; k++) out.push(idx[k * 6] / 4); return out; };

test("a blended batch with a few quads draws exactly those quads, once each, from any eye", () => {
  for (const eye of [[0, 1, -20], [30, 5, 5], [-4, 40, 9], [3.5, 1, 3]]) {
    const batch = new QuadBatch(fakeRenderer(eye), true);
    batch.begin();
    for (let i = 0; i < 3; i++) addBox(batch, [i * 2, 0, 0, i * 2 + 1, 2, 0.2], LAYERS, p => p, LIGHT); // three panes: 18 quads, far fewer than the 256 the batch holds
    batch.end();
    const drawn = drawnQuads(batch);
    assert.equal(drawn.length, 3 * BOX_QUADS);
    assert.deepEqual([...drawn].sort((a, b) => a - b), Array.from({length: 18}, (_, k) => k), "every real quad, no stale one, eye " + eye);
    batch.dispose();
  }
});

test("drawn quads are in far to near order", () => {
  const eye = [0.5, 1, -30], batch = new QuadBatch(fakeRenderer(eye), true);
  batch.begin();
  for (const x of [0, 8, 4]) addBox(batch, [x, 0, 0, x + 1, 2, 1], LAYERS, p => p, LIGHT);
  batch.end();
  const drawn = drawnQuads(batch), box = q => Math.floor(q / BOX_QUADS), x = [0, 8, 4];
  const dist = q => { const b = box(q), cx = x[b] + 0.5, cz = 0.5; return Math.hypot(cx - eye[0], cz - eye[2]); };
  for (let k = 1; k < drawn.length; k++) assert.ok(dist(drawn[k - 1]) >= dist(drawn[k]) - 1.1, "quad " + k); // quads of one box are within one block of each other
});

test("the batch grows past its start capacity and still draws every quad", () => {
  const batch = new QuadBatch(fakeRenderer([0, 0, -10]), true);
  batch.begin();
  for (let i = 0; i < 60; i++) addBox(batch, [i, 0, 0, i + 0.5, 1, 0.5], LAYERS, p => p, LIGHT); // 360 quads, start capacity 256
  batch.end();
  assert.equal(drawnQuads(batch).length, 360);
  assert.equal(new Set(drawnQuads(batch)).size, 360);
});

test("a frame with fewer quads than the one before draws only the new ones", () => {
  const batch = new QuadBatch(fakeRenderer([0, 0, -10]), true);
  batch.begin(); for (let i = 0; i < 20; i++) addBox(batch, [i, 0, 0, i + 0.5, 1, 0.5], LAYERS, p => p, LIGHT); batch.end();
  batch.begin(); addBox(batch, [0, 0, 0, 1, 2, 0.2], LAYERS, p => p, LIGHT); batch.end();
  assert.deepEqual([...drawnQuads(batch)].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5]);
});

test("a swing opens through many distinct poses over its time (glass door leaf, 90 degrees about the hinge)", () => {
  const motion = {type: "swing", pivot: [0, 0], angle: 90}, tip = [16, 0, 0], steps = 30, seen = new Set();
  for (let k = 0; k <= steps; k++) seen.add(applyPose(poseOf(motion, ease(k / steps)), tip).map(v => v.toFixed(3)).join());
  assert.ok(seen.size > 3, "distinct poses " + seen.size);
  assert.equal(seen.size, steps + 1);
  const mid = applyPose(poseOf(motion, ease(0.25)), tip), end = applyPose(poseOf(motion, 1), tip);
  assert.ok(mid[0] > 1 && mid[2] > 1, "a quarter of the time is part way, not shut and not open");
  assert.ok(Math.abs(end[0]) < 1e-9 && Math.abs(end[2] - 16) < 1e-9, "open at the end");
});

test("a slide (automatic glass door) moves through many distinct positions, closing as well as opening", () => {
  const motion = {type: "slide", by: [14, 0, 0]}, steps = 20, open = new Set(), shut = new Set();
  for (let k = 0; k <= steps; k++) { open.add(poseOf(motion, ease(k / steps)).shift[0].toFixed(4)); shut.add(poseOf(motion, 1 - ease(k / steps)).shift[0].toFixed(4)); }
  assert.ok(open.size > 3 && shut.size > 3);
});

console.log(`${passed} passed`);

// Footprints without a browser: soft ground takes prints, hard ground does not, feet alternate left and right of the walking line, old prints shrink away.
// Run: node tests/footprints.mjs
import assert from "node:assert/strict";
import * as THREE from "three";
import {Footprints, footSpot, printScale, takesPrints} from "../src/game/effects/footprints.js";

assert.deepEqual(footSpot(0, 0, 0, true).map(v => +v.toFixed(2)), [-0.14, 0]);
assert.deepEqual(footSpot(0, 0, 0, false).map(v => +v.toFixed(2)), [0.14, 0]);
const [rx, rz] = footSpot(0, 0, Math.PI / 2, false); // facing -x: the right foot is at -z
assert.ok(Math.abs(rx) < 1e-9 && rz < -0.1, `${rx} ${rz}`);
assert.equal(printScale(0), 1); assert.equal(printScale(100), 0); assert.ok(printScale(23) > 0 && printScale(23) < 1);
assert.ok(takesPrints("snow") && takesPrints("sand") && takesPrints("mud") && !takesPrints("stone") && !takesPrints("grass"));
console.log("ok pure parts");

const scene = new THREE.Scene(), prints = new Footprints(scene);
assert.equal(scene.children.length, 1);
prints.step([0, 10, 0], 0, "stone", true, 1);
assert.equal(prints.mesh.count, 0, "stone takes no print");
prints.step([0, 10, 0], 0, "snow", true, 1);
prints.step([0, 10, 0.5], 0, "snow", false, 1);
assert.equal(prints.mesh.count, 2);
assert.ok(prints.prints[0].x < prints.prints[1].x, "left foot left of right foot");
const m = new THREE.Matrix4(), pos = new THREE.Vector3();
prints.mesh.getMatrixAt(0, m); pos.setFromMatrixPosition(m);
assert.ok(pos.y > 10 && pos.y < 10.05, `sits on the ground: ${pos.y}`);
prints.update(30); // older than a print lives
prints.mesh.getMatrixAt(0, m); assert.equal(pos.setFromMatrixScale(m).x, 0, "an old print has shrunk away");
for (let i = 0; i < 400; i++) prints.step([i, 10, 0], 0, "sand", i % 2 === 0, 1);
assert.equal(prints.mesh.count, 160, "the oldest prints are replaced when the slots are full");
console.log("ok footprints");

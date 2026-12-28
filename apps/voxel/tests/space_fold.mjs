// The world under a climbing ship is drawn as a net that folds up into its cube (owner msg 293: halfway up, the plane became a cube at once): space/unfold.js, sky.js cubeFold.
// Run: node tests/space_fold.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";
import * as THREE from "three";
import {unfoldMatrices} from "../src/game/space/unfold.js";
import {faceFolded} from "../src/game/space/view.js";
import {cubeFold, landVanish} from "../src/game/space/sky.js";
import {NORMALS} from "../src/game/space/cube.js";

const ok = name => console.log("ok", name);
const near = (a, b, what, eps = 1e-9) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) <= eps), `${what}: ${a.map(v => v.toFixed(4))} vs ${b.map(v => v.toFixed(4))}`);
const h = 8, I = new THREE.Matrix4();
const at = (m, p) => new THREE.Vector3(...p).applyMatrix4(m).toArray();

// folded up it is the cube: nothing moves, whatever face is on top
for (let top = 0; top < 6; top++) assert.ok(unfoldMatrices(top, 1, h).every(m => m.equals(I)));
ok("folded up, every matrix is the identity");

// laid flat, every face lies in the plane of the top face, faces up, and the net is the cross: the +x side beyond the +x edge of +y, the bottom beyond one side
{
  const m = unfoldMatrices(2, 0, h);
  near(faceFolded(m[2], 2, h).centre, [0, h, 0], "top stays"); near(faceFolded(m[0], 0, h).centre, [2 * h, h, 0], "+x side beyond the edge");
  near(faceFolded(m[1], 1, h).centre, [-2 * h, h, 0], "-x side"); near(faceFolded(m[4], 4, h).centre, [0, h, 2 * h], "+z side"); near(faceFolded(m[5], 5, h).centre, [0, h, -2 * h], "-z side");
  for (let f = 0; f < 6; f++) near(faceFolded(m[f], f, h).normal, [0, 1, 0], `face ${f} faces up`);
  assert.ok(Math.abs(faceFolded(m[3], 3, h).centre[1] - h) < 1e-9, "the bottom lies in the plane too");
  const c = faceFolded(m[3], 3, h).centre; assert.ok(Math.abs(Math.hypot(c[0], c[2]) - 4 * h) < 1e-9, "beyond the first side: 4 half widths from the middle");
  ok("a flat net: sides carry the top face on, all face up");
}

// the faces stay joined at every fold: the two ends of each hinge edge are the same point from both faces; and the faces never come apart or stretch (rigid turns)
for (const top of [2, 0, 5]) for (const fold of [0, 0.2, 0.5, 0.83, 1]) {
  const m = unfoldMatrices(top, fold, h), n = new THREE.Vector3(...NORMALS[top]), sides = [0, 1, 2, 3, 4, 5].filter(f => f !== top && f !== (top ^ 1));
  for (const s of sides) for (const t of [-h, 0, h]) {
    const mm = new THREE.Vector3(...NORMALS[s]), a = n.clone().cross(mm), p = n.clone().add(mm).multiplyScalar(h).add(a.multiplyScalar(t / h * h)).toArray();
    near(at(m[s], p), at(m[top], p), `top and side ${s} joined at fold ${fold}`);
  }
  const s0 = sides[0], m0 = new THREE.Vector3(...NORMALS[s0]), a0 = n.clone().cross(m0);
  for (const t of [-h, 0, h]) { const p = m0.clone().sub(n).multiplyScalar(h).add(a0.clone().multiplyScalar(t)).toArray(); near(at(m[top ^ 1], p), at(m[s0], p), `bottom and side ${s0} joined at fold ${fold}`); }
}
ok("the faces stay joined along their hinges at every fold");

// the share: a plane low, the cube high, only for a ship aloft; the net starts to fold after the cube starts to come in and is whole by the top of the air
near([cubeFold(4000, 13000, true)], [0], "low"); near([cubeFold(12900, 13000, true)], [1], "high"); near([cubeFold(4000, 13000, false)], [1], "walker");
for (let y = 0; y < 13000; y += 100) assert.ok(cubeFold(y + 100, 13000, true) >= cubeFold(y, 13000, true), "monotone");
assert.ok(cubeFold(0.6 * 13000, 13000, true) === 0 && landVanish(0.6 * 13000, 13000, true) === 0, "flat when the land starts to give way");
ok("cubeFold");

console.log("space fold checks pass");

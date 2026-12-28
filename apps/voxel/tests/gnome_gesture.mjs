// A gnome's wave and spear thrust reach FORWARD (the gnome faces -z): the hand ends up in front of the shoulder, never behind it. The wave once swung the arm up and behind the
// head (a negative x angle), which looked like scratching its back (owner playtest, msg 267). Measured on the real model through mobs.js animate. No browser.
// Run: node apps/voxel/tests/gnome_gesture.mjs   (exit code 1 on failure)
import assert from "node:assert/strict";
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {armRightPose, WAVE_RAISE, THRUST_RAISE} from "../src/game/people/gesture.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

class FlatWorld { constructor() { Object.assign(this, {minY: -64, seed: "penguin"}); } getBlock(x, y, z) { return y < 0 ? ID.stone : 0; } getLight() { return {sky: 15, block: 0}; } raycast() { return null; } }
const mobs = new Mobs(new THREE.Scene(), new FlatWorld(), {sound() {}, drop() {}, particles: {add() {}, burst() {}}, shoot() {}, say() {}, shake() {}, hurtPlayer() {}, standing: () => 0});
const gnome = mobs.spawn("gnome", 0, 0, 0, {spawnKey: "gnome:1,0,0", home: [0, 0]});
gnome.yaw = 0;

/** Query. The hand tip of the right arm relative to its shoulder, in world axes (x right, y up, z BACK) for a gnome facing -z, after posing it in `state`. */
function handIn(state, age = 0) {
  gnome.state = state; gnome.age = age; gnome.speedNow = 0; mobs.animate(gnome, 0);
  gnome.model.group.updateMatrixWorld(true);
  const arm = gnome.model.parts.armR, shoulder = new THREE.Vector3().setFromMatrixPosition(arm.matrixWorld);
  return new THREE.Vector3(0, -0.4, 0).applyMatrix4(arm.matrixWorld).sub(shoulder);
}

test("pure pose: wave raised, thrust level, else the walking swing", () => {
  assert.deepEqual(armRightPose("greet", 0, 0), [WAVE_RAISE, 0, 0]);
  assert.deepEqual(armRightPose("strike", 5, 0.3), [THRUST_RAISE, 0, 0]);
  assert.deepEqual(armRightPose("walk", 5, 0.3), [0.3, 0, 0]);
});
test("hanging at rest: the hand is straight below the shoulder", () => {
  const h = handIn("idle"); assert.ok(Math.abs(h.z) < 0.01 && h.y < -0.35, h.toArray().join());
});
test("the greeting wave lifts the hand above the shoulder and IN FRONT of it, at every moment of the wave", () => {
  for (let age = 0; age < 2; age += 0.1) { const h = handIn("greet", age); assert.ok(h.y > 0.2 && h.z < -0.1, `age ${age.toFixed(1)}: ${h.toArray().map(v => v.toFixed(2))}`); }
});
test("the spear thrust reaches level and straight ahead", () => {
  const h = handIn("strike"); assert.ok(h.z < -0.35 && Math.abs(h.y) < 0.1, h.toArray().join());
});
console.log(`${passed} tests passed`);

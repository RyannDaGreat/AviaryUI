// Wolves circle (bestiary/kit.js guardian `circle`): a wolf that warns walks round the player on a ring instead of turning on the spot (owner playtest, msg 267:
// "they spin in place instead of circling"). Measured on a flat block world: the angle a wolf sweeps round a standing player while it is in the warning state, how far it
// stays from the player, that a pack goes one way round, that a bear (no `circle`) still stands, and the pure heading rule. No browser.
// Run: node apps/voxel/tests/wolf_circle.mjs   (exit code 1 on failure)
import assert from "node:assert/strict";
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {circleHeading} from "../src/game/bestiary/kit.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

class FlatWorld { constructor() { Object.assign(this, {minY: -64, seed: "penguin"}); } getBlock(x, y, z) { return y < 0 ? ID.stone : 0; } getLight() { return {sky: 15, block: 0}; } raycast() { return null; } topY() { return -1; } }
const STEP = 0.05, DAY = {timeOfDay: 0.25, day: 1, lamp: 0, heldKey: null, spawning: false};
const arena = () => new Mobs(new THREE.Scene(), new FlatWorld(), {sound() {}, drop() {}, particles: {add() {}, burst() {}}, shoot() {}, say() {}, shake() {}, hurtPlayer() {}, standing: () => 0});
const player = {x: 0, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false};

/** Command. Runs `seconds` with a standing player and a creature of `kind` spawned `start` blocks away; returns what it did while in the warning state. */
function warning(kind, start, seconds, spawn = {}) {
  const mobs = arena(), m = mobs.spawn(kind, start, 0, 0, spawn);
  m.home = [start, 0];
  let swept = 0, alertTime = 0, last = Math.atan2(m.body.z - player.z, m.body.x - player.x), minD = Infinity, maxD = 0, yawTurn = 0, lastYaw = m.yaw;
  for (let t = 0; t < seconds; t += STEP) {
    mobs.update(STEP, {player, ...DAY});
    const ang = Math.atan2(m.body.z - player.z, m.body.x - player.x), d = Math.hypot(m.body.x - player.x, m.body.z - player.z);
    if (m.state === "alert") { swept += Math.atan2(Math.sin(ang - last), Math.cos(ang - last)); alertTime += STEP; minD = Math.min(minD, d); maxD = Math.max(maxD, d); }
    last = ang; yawTurn += Math.abs(Math.atan2(Math.sin(m.yaw - lastYaw), Math.cos(m.yaw - lastYaw))); lastYaw = m.yaw;
  }
  return {swept, alertTime, minD, maxD, yawTurn, m};
}

test("circleHeading: on the ring it goes sideways, too far it bends in, too close it bends out", () => {
  assert.equal(circleHeading(0, 4, 4, 1).toFixed(3), "-1.571");
  assert.equal(circleHeading(0, 4, 4, -1).toFixed(3), "1.571");
  assert.ok(circleHeading(0, 8, 4, 1) < 0 && circleHeading(0, 8, 4, 1) > -1.571);
  assert.ok(Math.abs(circleHeading(0, 1, 4, 1)) > 1.571);
});
test("a warning wolf sweeps a good part of a circle round the player and keeps near the ring", () => {
  const r = warning("wolf", 4.5, 2.4);
  console.log(`     alert ${r.alertTime.toFixed(2)} s, swept ${(r.swept * 180 / Math.PI).toFixed(0)} deg, distance ${r.minD.toFixed(1)}..${r.maxD.toFixed(1)}`);
  assert.ok(r.alertTime > 1, `alert ${r.alertTime}`);
  assert.ok(Math.abs(r.swept) > 0.5, `swept only ${(r.swept * 180 / Math.PI).toFixed(0)} degrees`);
  assert.ok(r.minD > 2.5 && r.maxD < 6, `${r.minD}..${r.maxD}`);
});
test("two wolves of one group go the same way round, wolves of the next group the other way", () => {
  const dir = group => Math.sign(warning("wolf", 4.5, 2.4, {group}).swept);
  assert.equal(dir(2), dir(4)); assert.equal(dir(1), -dir(2));
});
test("a bear still stands and turns to face (it has no circle)", () => {
  const r = warning("bear", 6, 1.5);
  assert.ok(Math.abs(r.swept) < 0.15, `swept ${r.swept}`);
});
console.log(`${passed} tests passed`);

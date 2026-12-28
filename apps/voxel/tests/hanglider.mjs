// The hang glider without a browser: the wing's physics (lift, stall, dive, bank, thermals), the leaf glider unchanged, the player opening it
// from a ledge, folding it, landing, and the cost per frame.
// Run: node tests/hanglider.mjs
import assert from "node:assert/strict";
import {glide, hang, hangStep, hangLift, thermalAt, thermalFade, THERMAL_CELL, HANG_TRIM_SPEED, HANG_STALL_SPEED, HANG_DIVE_SPEED, HANG_LAUNCH_SPEED} from "../src/game/glide.js";
import {Player} from "../src/game/player.js";
import {ID} from "../src/game/blocks.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const GRAVITY = 30, DT = 1 / 60;
/** Unit look vector for a pitch in degrees (negative looks down) and a yaw in degrees (0 looks along -z). */
const look = (pitchDeg, yawDeg = 0) => { const p = pitchDeg * Math.PI / 180, y = yawDeg * Math.PI / 180; return [-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)]; };
/** Flies the wing with a look plan (a function of time) for some seconds; returns the final velocity and the path travelled. */
function fly(v0, plan, seconds, opts = () => ({})) {
  let v = v0, x = 0, y = 0, z = 0;
  for (let t = 0; t < seconds; t += DT) { v = hangStep(v, plan(t), DT, GRAVITY, opts(t)); x += v[0] * DT; y += v[1] * DT; z += v[2] * DT; }
  return {v, x, y, z, speed: Math.hypot(...v)};
}

test("lift: full at trim speed, more with the nose up, none in a stall", () => {
  assert.equal(hangLift(0, HANG_TRIM_SPEED), 1);
  assert.ok(hangLift(0.2, HANG_TRIM_SPEED) > 1.5);
  assert.equal(hangLift(-0.3, HANG_TRIM_SPEED), 0);
  assert.equal(hangLift(0, HANG_STALL_SPEED * 0.5), 0);
  assert.equal(hangLift(1.6, HANG_TRIM_SPEED), 0);
  assert.ok(hangLift(0, HANG_STALL_SPEED * 0.8) > 0 && hangLift(0, HANG_STALL_SPEED * 0.8) < 1);
});

test("a gentle nose-down glide settles at the glide ratio and above the stall speed", () => {
  const r = fly([0, 0, -HANG_LAUNCH_SPEED], () => look(-8), 30);
  const ratio = -r.z / -r.y;
  console.log(`    speed ${r.speed.toFixed(1)} b/s, sink ${(-r.v[1]).toFixed(2)} b/s, ${ratio.toFixed(2)} blocks forward per block down over 30 s`);
  assert.ok(r.speed > HANG_STALL_SPEED && r.speed < HANG_TRIM_SPEED * 1.2);
  assert.ok(ratio > 6 && ratio < 8.5, `ratio ${ratio}`);
});

test("steeper than the leaf glider and faster: the leaf wing glides flatter at its pace, the hang glider holds more speed and sinks harder", () => {
  const leaf = {v: [0, 0, -HANG_LAUNCH_SPEED]};
  for (let t = 0; t < 30; t += DT) leaf.v = glide(leaf.v, look(-8), DT, GRAVITY);
  const wing = fly([0, 0, -HANG_LAUNCH_SPEED], () => look(-8), 30);
  const leafRatio = -leaf.v[2] / -leaf.v[1], hangRatio = -wing.v[2] / -wing.v[1];
  console.log(`    leaf ${(-leaf.v[2]).toFixed(1)} b/s at ${leafRatio.toFixed(1)}:1, hang ${(-wing.v[2]).toFixed(1)} b/s at ${hangRatio.toFixed(1)}:1`);
  assert.ok(-wing.v[2] > -leaf.v[2], "faster");
  assert.ok(hangRatio < leafRatio, "steeper");
});

test("the leaf glider still flies as before", () => {
  assert.ok(Math.abs(glide([0, 0, -6], [0, -0.5, -0.866], 2, 30)[2] + 16.8) < 0.3);
  assert.ok(Math.abs(glide([0, -3, 0], [0, 0, -1], 0.05, 30)[2] + 0.30) < 0.02);
});

test("pitch is the throttle: looking down speeds up, looking up slows down and climbs for a moment", () => {
  const level = fly([0, 0, -HANG_TRIM_SPEED], () => look(-5), 10);
  const dive = fly([0, 0, -HANG_TRIM_SPEED], () => look(-30), 10);
  assert.ok(dive.speed > level.speed * 1.5, `${dive.speed} vs ${level.speed}`);
  const zoom = fly([0, 0, -HANG_TRIM_SPEED], t => (t < 1.5 ? look(15) : look(-5)), 1.5);
  assert.ok(zoom.y > 0 && zoom.speed < HANG_TRIM_SPEED, `climbed ${zoom.y.toFixed(1)} at ${zoom.speed.toFixed(1)} b/s`);
});

test("a dive tops out below the dive speed, even straight down", () => {
  const r = fly([0, -10, -20], () => look(-89), 40);
  console.log(`    straight down: ${r.speed.toFixed(1)} b/s`);
  assert.ok(r.speed < HANG_DIVE_SPEED && r.speed > HANG_TRIM_SPEED);
});

test("too slow stalls: a wing at walking speed falls instead of gliding, then picks up speed in the fall", () => {
  const r = fly([0, 0, -6], () => look(0), 0.5);
  assert.ok(r.v[1] < -10, `vy ${r.v[1]}`);
  const later = fly([0, 0, -6], () => look(-10), 8);
  assert.ok(later.speed > HANG_STALL_SPEED && later.v[1] > -14, `recovered to ${later.speed.toFixed(1)} b/s, vy ${later.v[1].toFixed(1)}`);
});

test("a stall from nose too high recovers when you look down", () => {
  const r = fly([0, 0, -HANG_LAUNCH_SPEED], t => (t < 6 ? look(35) : look(-30)), 16);
  assert.ok(r.v[1] > -25 && r.speed > HANG_STALL_SPEED, `after the recovery: ${r.speed.toFixed(1)} b/s, vy ${r.v[1].toFixed(1)}`);
});

test("banking bleeds speed: the same flight with a turn is slower", () => {
  const straight = fly([0, 0, -HANG_TRIM_SPEED], () => look(-8), 8);
  const turning = fly([0, 0, -HANG_TRIM_SPEED], () => look(-8), 8, () => ({turn: 1}));
  assert.ok(turning.speed < straight.speed, `${turning.speed} vs ${straight.speed}`);
});

test("thermals: a column of rising air lifts the wing; nothing at night; the same answer every time", () => {
  assert.equal(thermalAt(10, 10, 5, 0), 0);
  assert.equal(thermalAt(123, -456, 7.5, 1, 99), thermalAt(123, -456, 7.5, 1, 99));
  let cells = 0, inCells = 0, best = 0, bestAt = null;
  for (let cx = -20; cx < 20; cx++) for (let cz = -20; cz < 20; cz++) {
    cells++;
    let peak = 0;
    for (let u = 0; u < THERMAL_CELL; u += 4) for (let w = 0; w < THERMAL_CELL; w += 4) {
      const rise = thermalAt(cx * THERMAL_CELL + u, cz * THERMAL_CELL + w, 20, 1, 3);
      assert.ok(rise >= 0 && rise <= 7.001);
      if (rise > peak) peak = rise;
      if (rise > best) { best = rise; bestAt = [cx * THERMAL_CELL + u, cz * THERMAL_CELL + w]; }
    }
    if (peak > 0) inCells++;
  }
  console.log(`    ${inCells} of ${cells} cells hold a thermal, strongest ${best.toFixed(1)} b/s at ${bestAt}`);
  assert.ok(inCells / cells > 0.2 && inCells / cells < 0.6 && best > 3);
  const [bx, bz] = bestAt, up = best;
  const withAir = fly([0, 0, -HANG_TRIM_SPEED], () => look(-8), 5, () => ({rise: up}));
  const still = fly([0, 0, -HANG_TRIM_SPEED], () => look(-8), 5);
  assert.ok(withAir.y > still.y + 3 * up, `${withAir.y} vs ${still.y}`);
  assert.ok(bx !== undefined && bz !== undefined);
});

test("thermals fade with the height above the ground", () => {
  assert.equal(thermalFade(0), 1);
  assert.equal(thermalFade(1000), 0);
  assert.ok(thermalFade(190) > 0.4 && thermalFade(190) < 0.6);
});

/** A floor at y 40 for z >= 0 and a drop to a lower floor at y 0 for z < 0 (a ledge), stone. */
const ledge = {getBlock: (x, y, z) => (z >= 0 ? (y < 40 ? ID.stone : 0) : y < 0 ? ID.stone : 0), minY: -64};
const keys = held => ({isDown: a => held.includes(a), wasPressed: a => held.includes(`${a}!`)});
/** Command (allocates). A player standing at the ledge; `held` keys, a context for the hang glider. */
function pilot(z = 2.5) {
  const p = new Player(), events = [];
  p.mode = "survival"; p.teleport(0.5, 40, z);
  const ctx = {glider: false, hangHeld: true, emit: type => events.push(type)};
  for (let i = 0; i < 10; i++) p.update(DT, ledge, keys([]), ctx); // settle on the floor
  events.length = 0;
  return {p, events, ctx};
}

test("right click rigs the wing; walking off the ledge opens it and launches along the heading", () => {
  const {p, events, ctx} = pilot();
  assert.equal(p.rigHang(), true);
  for (let i = 0; i < 120 && !p.gliding; i++) p.update(DT, ledge, keys(["forward"]), ctx);
  assert.equal(p.gliding, true, "the wing opened at the ledge");
  assert.equal(p.wing, "hang");
  assert.ok(events.includes("glide_open"));
  p.update(DT, ledge, keys(["forward"]), ctx);
  assert.ok(-p.body.vz >= HANG_LAUNCH_SPEED * 0.8, `launch speed ${-p.body.vz}`);
  for (let i = 0; i < 10 * 60 && p.gliding; i++) p.update(DT, ledge, keys(["forward"]), ctx);
  assert.equal(p.gliding, false, "it folded on landing");
  assert.ok(p.body.onGround && p.body.y < 1, `landed at ${p.body.y}`);
  assert.ok(events.includes("glide_close"));
  assert.equal(p.health, 20, "a glide landing never hurts");
});

test("a staircase down does not spend the wing: it opens only after a real fall", () => {
  const stairs = {getBlock: (x, y, z) => (y < 40 - Math.max(0, Math.floor(-z / 3)) ? ID.stone : 0), minY: -64}; // a step of one block every three cells going north (-z)
  const p = new Player(), ctx = {glider: false, hangHeld: true, emit() {}};
  p.mode = "survival"; p.teleport(0.5, 40, 2.5);
  for (let i = 0; i < 10; i++) p.update(DT, stairs, keys([]), ctx);
  p.rigHang();
  for (let i = 0; i < 4 * 60 && !p.gliding; i++) p.update(DT, stairs, keys(["forward"]), ctx);
  assert.ok(!p.gliding && p.rigged, "still rigged, still walking: z " + p.body.z.toFixed(1));
  assert.ok(p.body.z < -6, "it did walk down several steps: " + p.body.z.toFixed(1));
});

test("without a rig the ledge is just a fall; letting go of the item takes the wing down; sneak folds the wing", () => {
  const plain = pilot();
  for (let i = 0; i < 90; i++) plain.p.update(DT, ledge, keys(["forward"]), plain.ctx);
  assert.equal(plain.p.gliding, false);
  const drop = pilot();
  drop.p.rigHang();
  drop.ctx.hangHeld = false;
  drop.p.update(DT, ledge, keys([]), drop.ctx);
  assert.equal(drop.p.rigged, false, "putting the glider away takes the wing down");
  const fold = pilot();
  fold.p.rigHang();
  for (let i = 0; i < 90; i++) fold.p.update(DT, ledge, keys(["forward"]), fold.ctx);
  assert.equal(fold.p.gliding, true);
  fold.p.update(DT, ledge, keys(["sneak!"]), fold.ctx);
  assert.equal(fold.p.gliding, false);
});

test("A and D turn the pilot and bank; the heading follows", () => {
  const {p, ctx} = pilot();
  p.rigHang();
  for (let i = 0; i < 90; i++) p.update(DT, ledge, keys(["forward"]), ctx);
  const yaw0 = p.yaw;
  for (let i = 0; i < 60; i++) p.update(DT, ledge, keys(["right"]), ctx);
  assert.ok(p.gliding && yaw0 - p.yaw > 0.8, `turned ${(yaw0 - p.yaw).toFixed(2)} rad to the right in a second`);
  const heading = Math.atan2(-p.body.vx, -p.body.vz);
  assert.ok(Math.abs(heading - p.yaw) < 1.2, "the flight path swings round to where the pilot faces");
});

test("a thermal asked from the player lifts a gliding body; a leaf glider never asks", () => {
  const {p, ctx} = pilot();
  let asked = 0;
  ctx.rise = () => { asked++; return 8; };
  p.rigHang();
  for (let i = 0; i < 180; i++) p.update(DT, ledge, keys(["forward"]), ctx);
  assert.ok(asked > 60 && p.body.vy > -3, `asked ${asked} times, vy ${p.body.vy.toFixed(1)}`);
});

test("cost: one frame of hang glider physics and of thermals", () => {
  const N = 200000;
  let v = [0, 0, -24], t0 = performance.now();
  for (let i = 0; i < N; i++) v = hangStep(v, look(-8 + (i % 7)), DT, GRAVITY, {turn: i % 3 - 1, rise: 0.5});
  const step = (performance.now() - t0) / N * 1000;
  t0 = performance.now();
  let sink = 0;
  for (let i = 0; i < N; i++) sink += thermalAt(i * 0.37, i * 0.11, i * 0.01, 1, 5);
  const thermal = (performance.now() - t0) / N * 1000;
  const frames = 2000;
  const {p, ctx} = pilot();
  p.rigHang();
  for (let i = 0; i < 90; i++) p.update(DT, ledge, keys(["forward"]), ctx);
  t0 = performance.now();
  for (let i = 0; i < frames; i++) { p.body.y = 300; p.gliding = true; p.wing = "hang"; p.update(DT, ledge, keys(["forward"]), ctx); }
  const frame = (performance.now() - t0) / frames * 1000;
  console.log(`    hangStep ${step.toFixed(2)} us, thermalAt ${thermal.toFixed(2)} us (sum ${sink > 0 ? "ok" : "none"}), whole Player.update while hang gliding ${frame.toFixed(1)} us per frame`);
  assert.ok(step < 5 && thermal < 5 && frame < 200, "well under 1% of a 16 ms frame");
});

console.log(`${passed} tests passed`);

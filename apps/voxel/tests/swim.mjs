// Fast swimming without a browser: a double tap of forward (or the sprint key) in water lies the player flat and swims where they look; the flat body
// passes a one-block gap and stands up only where it fits; treading: jump rises, sneak sinks; at the surface a swimmer skims and climbs out at a low bank.
// Run: node tests/swim.mjs
import assert from "node:assert/strict";
import {Player, PLAYER} from "../src/game/player.js";
import {SWIM, swimWish, swimVelocity, swimBob, startsSwim} from "../src/game/swim.js";
import {ID} from "../src/game/blocks.js";

const DT = 0.05;
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

/** A world of cells: a function (x, y, z) -> id. */
const worldOf = cell => ({getBlock: (x, y, z) => cell(x, y, z), minY: -64});
/** A sea: stone below y 40, water from 40 to `top` (exclusive), air above. */
const sea = (top = 60, extra = () => null) => worldOf((x, y, z) => extra(x, y, z) ?? (y < 40 ? ID.stone : y < top ? ID.water_8 : 0));
/** Scripted keys: `down` is the set of held actions; a press is seen for one step. */
function keys() {
  const down = new Set(), pressed = new Set();
  return {
    down, isDown: a => down.has(a), wasPressed: a => pressed.has(a),
    press(a) { down.add(a); pressed.add(a); }, release(a) { down.delete(a); }, endStep() { pressed.clear(); },
  };
}
function setup(world, at, yaw = 0, pitch = 0) {
  const p = new Player(), events = [];
  p.mode = "creative"; p.teleport(...at); p.yaw = yaw; p.pitch = pitch;
  const input = keys(), ctx = {glider: false, emit: (type, data) => events.push({type, data})};
  const step = (n = 1) => { for (let i = 0; i < n; i++) { p.update(DT, world, input, ctx); input.endStep(); } };
  return {p, input, step, events};
}
/** Double tap of forward, then forward held. */
function doubleTap(s) { s.input.press("forward"); s.step(); s.input.release("forward"); s.step(); s.input.press("forward"); s.step(); }

test("pure parts: wish, drag, bob, start rule", () => {
  assert.deepEqual(swimWish([0, 0, -1], 0, 1, 0, 5, false), [0, 0, -5]);
  assert.deepEqual(swimWish([0, 0.6, -0.8], 0, 1, 0, 5, true).map(v => +v.toFixed(2)), [0, 0, -4]);
  assert.deepEqual(swimVelocity([0, 0, 0], [0, 0, -5], 1, 3).map(v => +v.toFixed(2)), [0, 0, -4.75]);
  assert.equal(swimBob(0.25), SWIM.bob);
  assert.equal(startsSwim({inWater: true, sprintHeld: true, fwd: 1, sneaking: false, flying: false, fed: true}), true);
  assert.equal(startsSwim({inWater: true, sprintHeld: true, fwd: 1, sneaking: true, flying: false, fed: true}), false);
});

test("double tap forward in deep water: lies flat and swims where it looks, smoothly up to top speed", () => {
  const s = setup(sea(), [0.5, 50, 0.5], 0, -0.3); // looking a little down, toward -z
  s.step(5);
  assert.equal(s.p.swimming, false, "treading before the tap");
  doubleTap(s);
  assert.equal(s.p.swimming, true, "the double tap starts swimming");
  assert.equal(s.p.body.h, SWIM.height, "flat body");
  const speeds = [];
  for (let i = 0; i < 30; i++) { s.step(); const b = s.p.body; speeds.push(Math.hypot(b.vx, b.vy, b.vz)); }
  const b = s.p.body;
  assert.ok(speeds.every((v, i) => i === 0 || v >= speeds[i - 1] - 1e-9), "speed rises without jumps");
  assert.ok(speeds.at(-1) > SWIM.speed * 0.9 && speeds.at(-1) <= SWIM.speed + 1e-6, `top speed ${speeds.at(-1)}`);
  assert.ok(b.vz < -4 && b.vy < -1, `swims forward and down: ${b.vx.toFixed(2)}, ${b.vy.toFixed(2)}, ${b.vz.toFixed(2)}`);
  assert.ok(Math.abs(s.p.eyeHeight - SWIM.eye) < 0.05, `eye lowered to ${s.p.eyeHeight}`);
  assert.ok(s.events.some(e => e.type === "swim_stroke" && e.data.underwater), "strokes reported (bubbles under water)");
});

test("the sprint key works too; letting go of forward glides to a stop and stands up in open water", () => {
  const s = setup(sea(), [0.5, 50, 0.5]);
  s.input.press("sprint"); s.input.press("forward"); s.step();
  assert.equal(s.p.swimming, true);
  s.step(20);
  s.input.release("forward"); s.step();
  assert.equal(s.p.swimming, false);
  assert.equal(s.p.body.h, PLAYER.height, "stands up: there is room");
  const v0 = Math.abs(s.p.body.vz);
  s.step(); assert.ok(Math.abs(s.p.body.vz) > 0.5 && Math.abs(s.p.body.vz) < v0, "the water slows it, no sudden stop");
});

test("a flat swimmer passes a one-block gap of water and stays flat inside it", () => {
  // a wall of stone from y 40 up, with a one-block-high, one-wide gap of water at y 45, from z = -2 to z = -8
  const gap = (x, y, z) => z <= -2 && z >= -8 ? (x === 0 && y === 45 ? ID.water_8 : ID.stone) : null;
  const s = setup(sea(60, gap), [0.5, 45.2, 0.5], 0, 0);
  s.input.press("sprint"); s.input.press("forward");
  s.step(60);
  const b = s.p.body;
  assert.ok(b.z < -9, `came out the far side: z ${b.z.toFixed(2)}`);
  assert.ok(Math.abs(b.y - 45) < 0.5, `kept its depth: y ${b.y.toFixed(2)}`);
  // stop inside the gap: no room to stand, it stays flat
  const t = setup(sea(60, gap), [0.5, 45.2, 0.5], 0, 0);
  t.input.press("sprint"); t.input.press("forward");
  for (let i = 0; i < 60 && t.p.body.z > -5; i++) t.step();
  t.input.release("forward"); t.input.release("sprint"); t.step(10);
  assert.equal(t.p.swimming, false);
  assert.equal(t.p.body.h, SWIM.height, "no room to stand in the gap: still flat");
});

test("treading water: jump rises, sneak sinks faster than resting", () => {
  const rise = setup(sea(), [0.5, 48, 0.5]); rise.input.press("jump"); rise.step(10);
  const rest = setup(sea(), [0.5, 48, 0.5]); rest.step(10);
  const sink = setup(sea(), [0.5, 48, 0.5]); sink.input.press("sneak"); sink.step(10);
  assert.ok(rise.p.body.y > 48.5, `rises: ${rise.p.body.y}`);
  assert.ok(sink.p.body.y < rest.p.body.y - 0.3 && rest.p.body.y < 48, `sneak ${sink.p.body.y.toFixed(2)} below resting ${rest.p.body.y.toFixed(2)}`);
});

test("at the surface a swimmer looking up skims along instead of leaving the water, and climbs out at a low bank", () => {
  // sea to y 50 (the surface is the top of y 49), a bank of stone from z = -10 on, its top level with the water (y 50)
  const bank = (x, y, z) => z <= -10 ? (y <= 49 ? ID.stone : 0) : null;
  const s = setup(sea(50, bank), [0.5, 49.3, 0.5], 0, 0.4);
  doubleTap(s);
  let maxY = -Infinity;
  for (let i = 0; i < 40 && s.p.body.z > -9; i++) { s.step(); maxY = Math.max(maxY, s.p.body.y); }
  assert.ok(maxY < 50.2, `stayed at the surface: highest feet ${maxY.toFixed(2)}`);
  s.step(30);
  const b = s.p.body;
  assert.ok(b.z < -10 && b.y >= 50 - 1e-3, `on the bank: z ${b.z.toFixed(2)}, y ${b.y.toFixed(2)}`);
  assert.equal(b.h, PLAYER.height, "stood up on land");
});

console.log(`${passed} swim tests passed`);

// View shake of ship engines without a browser: zero far away and above the climb limit, bounded close up, never rising with distance or height,
// zero with the engines off; and the show ship's cycle makes one landing and one lift-off per cycle (no landing loop).
// Run: node tests/shake.mjs
import assert from "node:assert/strict";
import {engineShake, SHAKE_PEAK, SHAKE_RANGE, SHAKE_HEIGHT} from "../src/game/space/shake.js";
import {showState, SHOW, SHOW_CYCLE} from "../src/game/space/show.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

test("shake is zero beyond the range and above the height limit", () => {
  for (const distance of [SHAKE_RANGE, SHAKE_RANGE + 1, 160, 400, 5000]) assert.equal(engineShake({distance, height: 0, power: 1}), 0, `distance ${distance}`);
  for (const height of [SHAKE_HEIGHT, SHAKE_HEIGHT + 1, 800]) assert.equal(engineShake({distance: 0, height, power: 1}), 0, `height ${height}`);
});

test("shake is bounded by the peak and zero with the engines off", () => {
  assert.equal(engineShake({distance: 0, height: 0, power: 1}), SHAKE_PEAK);
  assert.equal(engineShake({distance: 0, height: 0, power: 7}), SHAKE_PEAK, "power over 1 does not shake harder");
  for (const distance of [0, 5, 40]) assert.equal(engineShake({distance, height: 0, power: 0}), 0);
});

test("shake never rises with distance, height or falls with power", () => {
  let last = Infinity;
  for (let d = 0; d <= SHAKE_RANGE + 20; d += 1) { const v = engineShake({distance: d, height: 0, power: 1}); assert.ok(v <= last + 1e-12, `distance ${d}`); last = v; }
  last = Infinity;
  for (let h = 0; h <= SHAKE_HEIGHT + 20; h += 1) { const v = engineShake({distance: 10, height: h, power: 1}); assert.ok(v <= last + 1e-12, `height ${h}`); last = v; }
  last = -Infinity;
  for (let p = 0; p <= 1; p += 0.05) { const v = engineShake({distance: 10, height: 0, power: p}); assert.ok(v >= last - 1e-12, `power ${p}`); last = v; }
});

test("shake is gentle at the middle of the yard (50 blocks away is under a quarter of the peak)", () => {
  assert.ok(engineShake({distance: 50, height: 0, power: 1}) <= SHAKE_PEAK / 4 + 1e-12);
});

test("the show ship makes one landing and one lift-off per cycle (no landing loop)", () => {
  const STEP = 0.5, CYCLES = 6, phases = [];
  for (let t = 0; t < SHOW_CYCLE * CYCLES; t += STEP) phases.push(showState(t).phase);
  const count = (from, to) => phases.filter((p, i) => i > 0 && phases[i - 1] === from && p === to).length;
  assert.equal(count("descent", "park"), CYCLES, "landings");
  assert.equal(count("ignite", "ascent"), CYCLES, "lift-offs");
  const perMinute = count("descent", "park") * 60 / (SHOW_CYCLE * CYCLES);
  console.log(`   ${perMinute.toFixed(2)} landings per minute, ${(SHOW_CYCLE / 60).toFixed(2)} minutes per cycle`);
  assert.ok(perMinute <= 1, "never more than one landing a minute");
});

test("a landed show ship stays parked at least 3 minutes and the cycle is about 5 minutes", () => {
  const MIN_PARK = 180, STEP = 0.5;
  let parked = 0;
  for (let t = 0; t < SHOW_CYCLE; t += STEP) if (showState(t).phase === "park") parked += STEP;
  assert.ok(parked >= MIN_PARK, `parked ${parked} s`);
  assert.equal(showState(SHOW.descent + 1).height, 0, "parked on the pad");
  assert.ok(SHOW_CYCLE > parked, "the cycle holds more than the park");
});

console.log(`${passed} shake tests passed`);

// The hour a villager knows (day/felt.js; main's ruling 12-30, not approved by the owner): under open sky he knows it from the sun, under a roof only the hour he last saw the sky plus the seconds felt since, corrected the next time he sees the sky.
// The day's dusk rule (emergent.js stopRule -> tasks.js needStop) reads that hour, never the world clock, for a body that cannot see the sky.
// F1 the pure parts. F2 a body in the open behaves as the world clock says (the same stop as needStop on run.now). F3 a miner in a roofed gallery leaves by his FELT clock. F4 one held underground past dusk (his felt clock behind the world's: the
// world clock moved on without him knowing) does not leave by the world clock, learns the true hour at the shaft mouth and goes home. F5 a body with no creature (indoors) feels time pass under a roof.
// Run: node tests/frontier_felt.mjs
import assert from "node:assert/strict";
import {seesSky, feltHour} from "../src/game/frontier/world/day/felt.js";
import {EmergentDays} from "../src/game/frontier/world/day/emergent.js";
import {needStop, DARK_SHARE} from "../src/game/frontier/world/day/tasks.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const DS = 720, WALK = 5, FRAME = 1; // game seconds of a day (a test day); seconds the walk home takes; seconds of a frame
const DUSK = DARK_SHARE * DS;

const OPEN = {sky: 15, block: 0}, ROOFED = {sky: 0, block: 12};
const em = new EmergentDays({g: {ages: {daySeconds: DS}}, rt: {packsOn: false}, bodies: {lightAt: e => e.light}});
const body = light => ({person: {id: 1}, mob: {}, light, bar: {hunger: 20, saturation: 5}});
const run = now => ({now}), stopAt = (e, r) => em.stopRule(e, r, WALK, false, null);
/** Command. One frame: the world's clock for him moves by FRAME and he feels it. */
const frame = (e, r) => { r.now += FRAME; em.feel(e, r, FRAME); };

test("F1 seesSky and feltHour", () => {
  assert.equal(seesSky(OPEN), true); assert.equal(seesSky(ROOFED), false); assert.equal(seesSky(null), false);
  assert.equal(feltHour(100, true, 130, 1), 130); assert.equal(feltHour(100, false, 130, 1), 101);
});

test("F2 under open sky he knows the hour: the stop is the world clock's stop", () => {
  const e = body(OPEN), r = run(DUSK - WALK - 3);
  let stop = null, n = 0;
  while (!(stop = stopAt(e, r)) && n++ < 100) { assert.equal(em.hourOf(e, r) === r.now || n === 1, true); frame(e, r); }
  assert.equal(stop, "home");
  assert.equal(stop, needStop(r.now, DS, WALK, false, e.bar, false, DARK_SHARE), "the same answer as the world clock's");
  assert.equal(em.hourOf(e, r), r.now);
});

test("F3 a miner in a roofed gallery leaves by his felt clock (the hour he last saw the sky plus the seconds felt since)", () => {
  const e = body(OPEN), r = run(100);
  frame(e, r); assert.equal(em.hourOf(e, r), r.now); // at the shaft mouth: he knows the hour
  e.light = ROOFED; // he goes down
  const seen = em.hourOf(e, r); let felt = 0, stop = null;
  while (!(stop = stopAt(e, r)) && felt < DS) { frame(e, r); felt++; }
  assert.equal(stop, "home");
  assert.equal(em.hourOf(e, r), seen + felt, "his hour is the one he last saw plus the seconds felt");
  assert.ok(em.hourOf(e, r) + WALK >= DUSK && em.hourOf(e, r) - 1 + WALK < DUSK, `he left the first frame his felt hour plus the walk reached the dark (${em.hourOf(e, r)})`);
});

test("F4 held underground past dusk: he does not read the world clock; at the shaft mouth he learns the true hour and goes home", () => {
  const e = body(OPEN), r = run(100);
  frame(e, r); e.light = ROOFED; frame(e, r); // saw the sky at 101, down since
  const before = em.hourOf(e, r);
  r.now = DUSK + 50; // the world moved on (he was held, the feeling was broken): the true hour is past the dark, his felt one is not
  assert.equal(stopAt(e, r), null, "under the roof the world clock does not reach him: he works on");
  assert.equal(em.hourOf(e, r), before);
  e.light = OPEN; em.feel(e, r, FRAME); // he comes up to the shaft mouth and sees the sky
  assert.equal(em.hourOf(e, r), r.now, "he learns the true hour");
  assert.equal(stopAt(e, r), "home", "and goes home");
});

test("F5 a body with no creature (indoors) feels the time pass under the roof", () => {
  const e = {person: {id: 2}, mob: null, bar: {hunger: 20, saturation: 5}}, r = run(200);
  em.feel(e, r, FRAME); r.now += FRAME; em.feel(e, r, FRAME);
  assert.equal(em.hourOf(e, r), r.now);
});

console.log(`${passed} passed`);

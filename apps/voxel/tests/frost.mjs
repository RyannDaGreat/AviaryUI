// Fields under the real rules (farm/fields.js): crops grow by the world's clock (any speed, paused), frost kills what is not ripe, the dead crop shows as dry brush
// and is cleared, and the warning comes before the frost. The block simulation is the real Sim on a stand-in world. No browser. Run: node tests/frost.mjs
import assert from "node:assert/strict";
import {blocks, ID} from "../src/game/blocks.js";
import "../src/game/summon/register.js";
import {Sim} from "../src/game/sim.js";
import {CROP} from "../src/game/farm/numbers.js";
import {cropClockRate, daysToFrost, growthBeforeFrost, retimeCrops, tickFields} from "../src/game/farm/fields.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

/** Real seconds the sim steps at once. */
const STEP = 0.5;
/** A small world on a Map: dirt up to y 0, air above, open sky. */
function fakeWorld() {
  const cells = new Map();
  const w = {cells, terrain: {age: {id: "frontier"}},
    getBlock(x, y, z) { return cells.get(`${x},${y},${z}`) ?? (y <= 0 ? ID.dirt : 0); },
    setBlock(x, y, z, id) { const old = w.getBlock(x, y, z); cells.set(`${x},${y},${z}`, id); return old; },
    getLight() { return {sky: 15, block: 0}; }};
  return w;
}
const newSim = world => new Sim(world, {onBreak() {}, sound() {}, quench() {}});
/** Seconds until the block at (0, 1, 0) is `id`, stepping `STEP` s (capped at `cap`). */
function secondsUntil(sim, id, cap) { for (let t = 0; t < cap; t += STEP) { if (sim.world.getBlock(0, 1, 0) === id) return t; sim.update(STEP); } return Infinity; }
/** A sim with a carrot sprout on dry tilled soil at (0, 1, 0). */
function sproutSim() { const w = fakeWorld(), sim = newSim(w); w.setBlock(0, 0, 0, ID.tilled); sim.set(0, 1, 0, ID.crop_carrot_sprout); return sim; }

test("pure: the crop speed makes a dry crop take its game days, at any clock speed", () => {
  assert.ok(Math.abs(cropClockRate(1, 1, 720) - 90 / (CROP.daysToRipeDry * 720)) < 1e-12);
  assert.ok(Math.abs(cropClockRate(1, 100, 720) / cropClockRate(1, 1, 720) - 100) < 1e-9);
  assert.ok(Math.abs(cropClockRate(0.6, 1, 720) / cropClockRate(1, 1, 720) - 0.6) < 1e-9);
  assert.equal(cropClockRate(1, 0, 720), 0);
  assert.ok(Math.abs(daysToFrost(0.5, 12) - 3) < 1e-9);
  assert.ok(Math.abs(daysToFrost(0.9, 12) - 10.2) < 1e-9);
  assert.equal(growthBeforeFrost(0.8, 12), 0, "winter: the frost kills what is sown, no growth is left");
  assert.ok(growthBeforeFrost(0.05, 12) > 2 * CROP.daysToRipeDry, "early spring: more than two crops of growth to come (the plot clock: 8.3 growth-days from the first day of the year)");
  assert.ok(growthBeforeFrost(10 / 12, 12) > 2 * CROP.daysToRipeDry && growthBeforeFrost(9.5 / 12, 12) === 0, "the last two days of winter: a sprout lives to the thaw (plot clock: 20 of 20), earlier it dies");
  const g = d => growthBeforeFrost(d / 12, 12);
  assert.ok(g(4) > CROP.daysToRipeDry && g(5) < CROP.daysToRipeDry, `the plot clock (agents/.scratchpad/farm3/plotclock.mjs): a sowing at the start of day 4 of 12 has ${g(4).toFixed(2)} growth-days to the frost (a crop needs ${CROP.daysToRipeDry} on average) and ripens, day 5 has ${g(5).toFixed(2)} and mostly does not`);
});

test("a crop takes about 3 game days at clock speed 1 (2160 s), twice as fast on wet soil, and 100 times faster at x100", () => {
  const slow = [], fast = [], wet = [];
  for (let trial = 0; trial < 3; trial++) {
    const a = sproutSim(); a.retime(cropClockRate(1, 1, 720)); slow.push(secondsUntil(a, ID.crop_carrot, 4000));
    const b = sproutSim(); b.retime(cropClockRate(1, 100, 720)); fast.push(secondsUntil(b, ID.crop_carrot, 200));
    const w = fakeWorld(), c = newSim(w); w.setBlock(0, 0, 0, ID.tilled_wet); c.set(0, 1, 0, ID.crop_carrot_sprout); // wet from the start
    c.retime(cropClockRate(1, 1, 720)); wet.push(secondsUntil(c, ID.crop_carrot, 4000));
  }
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  assert.ok(Math.min(...slow) >= 1400 && Math.max(...slow) <= 2900, `x1: ${slow}`);
  assert.ok(Math.max(...fast) <= 30, `x100: ${fast}`);
  assert.ok(mean(wet) < mean(slow) * 0.7, `wet ${mean(wet)} s, dry ${mean(slow)} s`);
});

test("a stopped clock stops the crops; the same crop carries on when the clock runs again", () => {
  const sim = sproutSim();
  sim.retime(cropClockRate(1, 0, 720));
  assert.equal(secondsUntil(sim, ID.crop_carrot, 3000), Infinity, "no growth while stopped");
  assert.equal(sim.world.getBlock(0, 1, 0), ID.crop_carrot_sprout);
  sim.retime(cropClockRate(1, 1000, 720));
  assert.ok(secondsUntil(sim, ID.crop_carrot, 60) < 60, "it ripens when the clock runs");
});

test("a crop already growing keeps its share of the wait when the clock speeds up", () => {
  const sim = sproutSim();
  sim.retime(cropClockRate(1, 1, 720));
  for (let t = 0; t < 600; t += STEP) sim.update(STEP); // a fifth of the way at x1
  sim.retime(cropClockRate(1, 1000, 720));
  assert.ok(secondsUntil(sim, ID.crop_carrot, 100) < 100, "ripe within seconds at x1000");
});

test("frost: every crop that is not ripe dies the moment winter starts and stands as dry brush; ripe crops and soil are not touched", () => {
  const w = fakeWorld(), sim = newSim(w);
  for (const x of [0, 1, 2]) w.setBlock(x, 0, 0, ID.tilled);
  w.setBlock(3, 0, 0, ID.tilled_wet);
  sim.set(0, 1, 0, ID.crop_carrot_sprout); sim.set(1, 1, 0, ID.crop_wheat_young); sim.set(2, 1, 0, ID.crop_carrot); sim.set(3, 0, 0, ID.tilled_wet);
  sim.retime(cropClockRate(1, 1, 720));
  sim.frost = true; sim.frostSweep();
  assert.equal(w.getBlock(0, 1, 0), ID.dry_brush); assert.equal(w.getBlock(1, 1, 0), ID.dry_brush);
  assert.equal(w.getBlock(2, 1, 0), ID.crop_carrot, "ripe stays");
  assert.equal(w.getBlock(3, 0, 0), ID.tilled_wet, "soil stays");
  assert.deepEqual(sim.frozen.map(c => c.join()), ["0,1,0", "1,1,0"]);
});

test("frost in winter also kills a crop sown in winter when its stage is due, and no frost outside winter", () => {
  const a = sproutSim(); a.frost = true; a.retime(cropClockRate(1, 1000, 720));
  assert.equal(secondsUntil(a, ID.dry_brush, 100) < 100, true, "dies at its first stage");
  const b = sproutSim(); b.retime(cropClockRate(1, 1000, 720));
  assert.equal(secondsUntil(b, ID.crop_carrot, 100) < 100, true, "ripens with no frost");
});

/** A stand-in game for retimeCrops and tickFields. */
function gameAt(phase, speed, sim, extra = {}) {
  const says = [], world = sim.world;
  return {says, sim, world, say: t => says.push(t), seasons: {phase}, ages: {daySeconds: 720, run: {speed, clock: 0, state: {snap: {daysPerYear: 12}}}}, sundries: {days: 0}, timeOfDay: 0, ...extra};
}

test("retimeCrops: the real rules set the crop speed and start the frost at winter; other worlds are left alone", () => {
  const sim = sproutSim(), g = gameAt(0.3, 10, sim);
  assert.equal(retimeCrops(g, 1, 0.3), true);
  assert.ok(Math.abs(sim.seasonSpeed - cropClockRate(1, 10, 720)) < 1e-9); assert.equal(sim.frost, false);
  assert.equal(retimeCrops(g, 0.25, 0.8), true);
  assert.equal(sim.frost, true); assert.equal(sim.world.getBlock(0, 1, 0), ID.dry_brush, "the sweep killed the sprout");
  assert.equal(retimeCrops(g, 0.25, 0.1), true); assert.equal(sim.frost, false, "spring thaws");
  const home = sproutSim(), classic = gameAt(0.3, 10, home); classic.world.terrain.age.id = "home";
  assert.equal(retimeCrops(classic, 1, 0.3), false); assert.equal(home.seasonSpeed, 1);
});

test("the farm tick: a warning once, a day before the frost, only when crops that are not ripe stand; the dry brush goes after half a day", () => {
  const sim = sproutSim(), g = gameAt(0.6, 1, sim), farm = {g};
  tickFields(farm); assert.equal(g.says.length, 0, "winter is more than a day away");
  g.seasons.phase = 0.74; g.ages.run.clock = 8.9;
  tickFields(farm); assert.equal(g.says.length, 1); assert.match(g.says[0], /Frost is coming/);
  tickFields(farm); assert.equal(g.says.length, 1, "once a year");
  const empty = gameAt(0.74, 1, newSim(fakeWorld())); tickFields({g: empty}); assert.equal(empty.says.length, 0, "nothing to lose, no warning");
  sim.frost = true; sim.frostSweep(); g.ages.run.clock = 9.1;
  tickFields(farm); assert.equal(sim.world.getBlock(0, 1, 0), ID.dry_brush, "stays at first");
  g.ages.run.clock = 9.1 + CROP.deadDays + 0.01;
  tickFields(farm); assert.equal(sim.world.getBlock(0, 1, 0), 0, "cleared");
});

console.log(`frost: ${passed} tests passed`);

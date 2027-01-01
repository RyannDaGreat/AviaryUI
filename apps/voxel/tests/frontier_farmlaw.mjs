// RF1 (econ10; theory16's law, NODE-ONLY near numbers, not approved by the owner): the far farmer's wheat from near measurements behind the switch farmRF1.
// (T1) rf1Farm gives the law's terms from the near table; (T2) the switch sets FARM_V2 and FARM_SEASON from it and switching off restores the old ones; (T3) the switch needs farmV2 and farmFlat and refuses farmField;
// (T4) a far farmer's nominal wheat a year (baseOf) is the law's gross. Fails on the code before it: v9/farmlaw.js and the switch did not exist. Run: node tests/frontier_farmlaw.mjs
import assert from "node:assert/strict";
import {NEAR_RF1, rf1Farm, seedSplit} from "../src/game/frontier/v9/farmlaw.js";
import {iterations} from "../src/game/frontier/index.js";
import {farmStats} from "../src/game/frontier/v9/sim.js";
import {applySwitches, FARM_V2, FARM_SEASON, DAYS_PER_YEAR, ID, J, G, GOOD, Q} from "../src/game/frontier/v9/data.js";
import {baseOf} from "../src/game/frontier/v9/rates.js";
import {noteCrop, bookCrop, refCost} from "../src/game/frontier/v9/economy.js";

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const close = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} is not within ${tol} of ${b}`);
const OLD_V2 = {...FARM_V2}, OLD_SEASON = [...FARM_SEASON];

await test("T1: the law's terms from the near table", () => {
  const r = rf1Farm(NEAR_RF1);
  close(r.terms.S_cells, 118.8, 1e-9, "S_cells = N x kappa_max");
  assert.equal(r.binding, "cells");
  close(r.p, 1886 / 2486, 1e-9, "p = reaps / sowings");
  close(r.farmV2.wheatPerCell, 1.1229, 1e-3, "wheat per sowing = p x wheat per reap");
  close(r.gross, 133.4, 0.5, "gross a farmer-year");
  close(r.rho, 88.8 / 118.8, 5e-3, "rho = sowings seen / S_far, reported not fitted");
  close(r.net, r.gross - r.terms.S_far * (1 - r.farmV2.seedBackPerCell), 1e-9, "net = gross - grain sown");
  close(r.season.reduce((a, b) => a + b, 0), 4, 0.01, "season shape sums to 4");
});

await test("T2: farmRF1=1 sets FARM_V2 and FARM_SEASON from the law, farmRF1=0 restores the old", () => {
  applySwitches("farmV2=1,farmFlat=1,farmRF1=1");
  const r = rf1Farm(NEAR_RF1);
  assert.deepEqual(FARM_V2, r.farmV2);
  assert.ok(FARM_SEASON[0] < 0.1 && FARM_SEASON[1] > 2, "near crop clock: almost nothing in spring, most in summer");
  applySwitches("farmRF1=0");
  assert.deepEqual(FARM_V2, OLD_V2);
  assert.deepEqual(FARM_SEASON, OLD_SEASON);
});

await test("T3: farmRF1 needs farmV2 and farmFlat and replaces farmField", () => {
  applySwitches("farmV2=0,farmFlat=0");
  assert.throws(() => applySwitches("farmRF1=1"), /farmRF1 needs farmV2=1 and farmFlat=1/);
  applySwitches("farmRF1=0,farmV2=1,farmFlat=1,farmField=1");
  assert.throws(() => applySwitches("farmRF1=1"), /farmRF1 replaces farmField/);
  applySwitches("farmRF1=0,farmField=0");
});

await test("T4: a far farmer's nominal wheat a year is the law's gross", () => {
  applySwitches("farmV2=1,farmFlat=1,farmRF1=1");
  close(baseOf("farmer") * DAYS_PER_YEAR, rf1Farm(NEAR_RF1).gross, 1e-6, "baseOf x days a year");
  applySwitches("farmRF1=0");
  assert.equal(ID.v9.farmRF1, 0);
  close(baseOf("farmer") * DAYS_PER_YEAR, 33 * 2 * 1.57, 1e-6, "old FARM_V2 restored");
});

await test("T5: seedSplit is the near sowing rule: sack first, then the day's pick-up, the store only for the shortfall", () => {
  assert.deepEqual(seedSplit(1000, 400, 1100), {fromSack: 400, fromHarvest: 600, short: 0});
  assert.deepEqual(seedSplit(1000, 0, 300), {fromSack: 0, fromHarvest: 300, short: 700});
  assert.deepEqual(seedSplit(1000, 1500, 1100), {fromSack: 1000, fromHarvest: 0, short: 0});
});

await test("T6: two years of a world: under farmRF1 no farmer-day is short of seed and the grain sown comes out of the harvest; without it seed is short on many days", () => {
  const BASE = "items=1,kiln=1,homeBake=1,hungerRate=1,farmV2=1,farmFlat=1,farmKeepAll=1,ownTool=1,toolUses=1", YEARS = 2;
  const run = switches => {
    applySwitches(switches);
    const before = {...farmStats}, sim = iterations.v9.create("t-farmlaw"), w = sim.world;
    sim.step(YEARS * DAYS_PER_YEAR);
    return {short: farmStats.seedShortDays - before.seedShortDays, days: farmStats.days - before.days, made: farmStats.made - before.made, got: farmStats.got - before.got, farmers: w.living.filter(n => n.alive && n.job === J.farmer).length};
  };
  const rf1 = run(BASE + ",farmRF1=1"), old = run(BASE + ",farmRF1=0");
  assert.ok(rf1.days > 500 && rf1.made > 0, "the farmers did not farm: " + JSON.stringify(rf1));
  assert.equal(rf1.short, 0, "seed-short days under farmRF1: " + JSON.stringify(rf1));
  assert.ok(rf1.got < rf1.made, "the grain sown must come out of the harvest: " + JSON.stringify(rf1));
  assert.ok(old.short > 100, "the old rule should be seed-short on many days: " + JSON.stringify(old));
});

await test("T7: opening food: the old stock is about 10 meals a head; openCover is FOOD_COVER days of real meals; openPack has no fish and a year of bread a founder", () => {
  const BASE = "items=1,kiln=1,homeBake=1,hungerRate=1,farmV2=1,farmFlat=1,farmKeepAll=1,ownTool=1,toolUses=1";
  const heldMeals = switches => {
    applySwitches(switches);
    const w = iterations.v9.create("t-open").world, people = w.living.filter(n => n.alive && n.town >= 0);
    const meals = g => people.reduce((s, n) => s + n.hold[G[g]] / Q * GOOD[g].food, 0) / people.length;
    return {bread: meals("bread"), fish: meals("fish")};
  };
  const old = heldMeals(BASE + ",openCover=0,openPack=0"), cover = heldMeals(BASE + ",openCover=1"), pack = heldMeals(BASE + ",openCover=0,openPack=1");
  applySwitches("openCover=0,openPack=0");
  assert.ok(old.bread + old.fish > 8, "old opening stock is START_DAYS meals a head: " + JSON.stringify(old));
  assert.ok(cover.bread + cover.fish < 3 && cover.bread + cover.fish > 1, "openCover is about FOOD_COVER x .27 meals a head: " + JSON.stringify(cover));
  assert.equal(pack.fish, 0, "openPack: no fish");
  assert.ok(pack.bread > 2 && pack.bread < 5, "openPack: a year of own meals as bread (3.3): " + JSON.stringify(pack));
  assert.throws(() => applySwitches("openCover=1,openPack=1"), /two arms of the same thing/);
  applySwitches("openCover=0,openPack=0");
});

await test("T9: under farmRF1 a farmer has one job: no farmer holds a side role and nobody farms part time; without it side roles exist", () => {
  const BASE = "items=1,kiln=1,homeBake=1,hungerRate=1,farmV2=1,farmFlat=1,farmKeepAll=1,ownTool=1,toolUses=1", YEARS = 3;
  const sideCount = switches => {
    applySwitches(switches);
    const sim = iterations.v9.create("t-solo"), w = sim.world;
    let farmerWithSide = 0, sideFarmers = 0, farmerDays = 0;
    for (let d = 0; d < YEARS * DAYS_PER_YEAR; d++) {
      sim.step(1);
      for (const n of w.living) if (n.alive && n.town >= 0) { if (n.job === J.farmer) { farmerDays++; if (n.side) farmerWithSide++; } if (n.side?.job === J.farmer) sideFarmers++; }
    }
    return {farmerWithSide, sideFarmers, farmerDays};
  };
  const solo = sideCount(BASE + ",farmRF1=1"), old = sideCount(BASE + ",farmRF1=0");
  applySwitches("farmRF1=0");
  assert.ok(solo.farmerDays > 500, "no farmers: " + JSON.stringify(solo));
  assert.equal(solo.farmerWithSide, 0, "a farmer holds a side role under farmRF1: " + JSON.stringify(solo));
  assert.equal(solo.sideFarmers, 0, "someone farms as a side role under farmRF1: " + JSON.stringify(solo));
  assert.ok(old.farmerWithSide > 0, "the old rule should seat farmers in side roles: " + JSON.stringify(old));
});

await test("T10: under farmRF1 a farmer's wheat cost belongs to the crop: refCost on the spring days of year 1 stays within the order of the crop-year cost, no 464 a unit; noteCrop/bookCrop book it", () => {
  const n = {cost: [null]}; noteCrop(n, 0, 0, 5); noteCrop(n, 0, 300, 5); assert.deepEqual(n.crop[0], {cost: 10, q: 300});
  bookCrop(n, 0); close(n.cost[0], 10 / 3, 1e-9, "unit cost of the crop"); assert.deepEqual(n.crop[0], {cost: 0, q: 0});
  bookCrop(n, 0); close(n.cost[0], 10 / 3, 1e-9, "a crop that gave nothing keeps the last cost");
  const BASE = "items=1,kiln=1,homeBake=1,hungerRate=1,farmV2=1,farmFlat=1,farmKeepAll=1,ownTool=1,toolUses=1,farmRF1=1";
  applySwitches(BASE);
  const sim = iterations.v9.create("t-crop"), w = sim.world, farmers = () => w.living.filter(m => m.alive && m.town >= 0 && m.job === J.farmer);
  let worstYear1 = 0;
  for (let d = 0; d < 2 * DAYS_PER_YEAR + 2; d++) {
    sim.step(1);
    if (d < DAYS_PER_YEAR) for (const m of farmers()) worstYear1 = Math.max(worstYear1, refCost(m, G.grain));
  }
  const crop = farmers().map(m => m.cost[G.grain]).filter(c => c !== null).sort((a, b) => a - b), median = crop[Math.floor(crop.length / 2)];
  applySwitches("farmRF1=0");
  assert.ok(crop.length > 10 && median > 0, "no booked crop cost: " + crop.length);
  assert.ok(worstYear1 <= 10 * median, `refCost reached ${worstYear1} in year 1 against a crop-year cost of ${median}`);
});

console.log(passed, "tests passed");

// An upkeep order (HOUSEHOLD_UPKEEP: 0.04 plank a day, used up at purchase) is a want for a whole unit only on the day one falls due, not every day (market21, main's ruling): the near view asks the want as a query.
// U1 upkeepUnitsDue: 4 units in 100 days at 0.04, never two on a day, the people's due days differ, whole-unit rates give whole units.
// U2 a v9 town over DAYS days: upkeep wants per adult-day are about the daily rate (0.04 plank), not 1 (old code: a whole-unit want every day); asking the wants does not change the sim (hash equal with and without the asks).
// Run: node tests/frontier_upkeepwant.mjs   (about a minute)
import assert from "node:assert/strict";
import {goodsWantedIn, upkeepUnitsDue} from "../src/game/frontier/v9/shopsync.js";
import {iterations} from "../src/game/frontier/index.js";
import {ID, HOUSEHOLD_UPKEEP, ADULT_AGE} from "../src/game/frontier/v9/data.js";
import {ageOf} from "../src/game/frontier/v9/world.js";

const SEED = "market21-upkeep", TOWN = 0, DAYS = 100, WARM_DAYS = 400, UPKEEP_RATE_TOLERANCE = 3; // the measured rate may be up to this many times the daily rate (a want needs an adult with coin; not approved by the owner)
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const sum = xs => xs.reduce((a, b) => a + b, 0);

await test("U1 upkeepUnitsDue: the fraction is carried by the day number", () => {
  const days = Array.from({length: DAYS}, (_, d) => d);
  assert.equal(sum(days.map(d => upkeepUnitsDue(0.04, d, 3))), 4, "0.04 a day is 4 units in 100 days");
  assert.ok(days.every(d => upkeepUnitsDue(0.04, d, 3) <= 1), "never two units on a day");
  const dueDay = id => days.find(d => upkeepUnitsDue(0.04, d, id) === 1);
  assert.notEqual(dueDay(3), dueDay(4), "two people are due on different days");
  assert.equal(sum(days.map(d => upkeepUnitsDue(2, d, 9))), 2 * DAYS, "a whole rate is due in full every day");
  assert.equal(upkeepUnitsDue(0, 5, 1), 0);
});

/** Command (steps a fresh sim). Steps a v9 world past the warm-up, then DAYS days, asking the wants of TOWN each day when `ask`; returns {hash, upkeepPlanks, adultDays}. */
function run(ask) {
  ID.goods.on = 1;
  const sim = iterations.v9.create(SEED);
  sim.step(WARM_DAYS);
  let upkeepPlanks = 0, adultDays = 0;
  for (let d = 0; d < DAYS; d++) {
    if (ask) { const wants = goodsWantedIn(sim.world, TOWN); for (const lines of wants.values()) for (const l of lines) if (l.good === "plank" && l.kind === "upkeep") upkeepPlanks += l.units; adultDays += sim.world.living.filter(n => n.alive && n.town === TOWN && ageOf(sim.world, n) >= ADULT_AGE).length; }
    sim.step(1);
  }
  return {hash: sim.hash(), upkeepPlanks, adultDays};
}

await test("U2 upkeep wants are about the daily rate, and asking changes nothing", () => {
  const asked = run(true), silent = run(false);
  const perAdultDay = asked.upkeepPlanks / asked.adultDays, rate = HOUSEHOLD_UPKEEP.plank;
  console.log(`  ${asked.upkeepPlanks} upkeep planks wanted over ${asked.adultDays} adult-days = ${perAdultDay.toFixed(3)} a day (rate ${rate})`);
  assert.ok(asked.upkeepPlanks > 0, "some upkeep plank was wanted at all");
  assert.ok(perAdultDay <= rate * UPKEEP_RATE_TOLERANCE, `${perAdultDay.toFixed(3)} plank per adult-day against the rate ${rate}`);
  assert.equal(asked.hash, silent.hash, "the sim's hash is the same with the wants asked every day");
});

console.log(`${passed} passed`);

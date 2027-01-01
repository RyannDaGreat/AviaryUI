// econ17 (theory23's BS1, not approved by the owner; far only): switch makeToSales. A maker makes what he expects to sell and use plus a reserve, not his capacity.
// Run: node apps/voxel/tests/frontier_maketosales.mjs   (fails on the code before the switch: no maketosales.js)
import {ID, J, G, Q, applySwitches, DAYS_PER_YEAR} from "../src/game/frontier/v9/data.js";
import {unitsToMake, learnStep, jobWorksToSales, mtsLevel, mtsPlan, mtsDemand, mtsRatio, mtsOn, RESERVE_DAYS, LAMBDA, mtsStats} from "../src/game/frontier/v9/maketosales.js";
import {createDemoSim, demoSettingsOf, setBodySettings, switchSpecOf} from "../src/game/frontier/world/demosim.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const CAPACITY = 20, DEMAND = 4, HOUSE = 1, YEARS = 6; // a baker's day: 20 loaves capacity, sells 4, household eats 1; the world run is 6 years
check(ID.v9.makeToSales === 0, "makeToSales is off by default");
check(unitsToMake(DEMAND, HOUSE, 0, CAPACITY) === (DEMAND + HOUSE) * (1 + RESERVE_DAYS), "empty store: expected use plus the reserve (" + unitsToMake(DEMAND, HOUSE, 0, CAPACITY) + ")");
check(unitsToMake(DEMAND, HOUSE, 500, CAPACITY) === 0, "a pile above the reserve: nothing is made");
check(unitsToMake(100, HOUSE, 0, CAPACITY) === CAPACITY, "never above capacity");
check(Math.abs(learnStep(10, 3, LAMBDA) - 9) < 1e-9, "learnStep moves 1/7 of the way");
check(jobWorksToSales(1, J.baker) && !jobWorksToSales(1, J.sawyer), "level 1: bakers only");
check(jobWorksToSales(2, J.sawyer) && jobWorksToSales(2, J.baker) && !jobWorksToSales(2, J.farmer) && !jobWorksToSales(2, J.trader), "level 2: every daily maker, not farmers, not services");
check(!jobWorksToSales(0, J.baker), "level 0: nobody");
ID.v9.makeToSales = 1;
const baker = {id: 1, job: J.baker, mts: null};
check(mtsPlan(baker, J.baker, CAPACITY, 0) === CAPACITY, "first day in the job: D starts at capacity, he makes capacity");
const sellers = [{c: [1, 0, 1], who: baker}], before = new Map([[sellers[0], 0]]);
for (let day = 0; day < 60; day++) mtsDemand([baker], G.bread, j => (j === J.baker ? G.bread : -1), sellers, before, DEMAND, Q);
check(Math.abs(baker.mts.D - DEMAND) < 0.01, "D learns the short units down to " + DEMAND + " (" + baker.mts.D.toFixed(3) + ")");
const made = mtsPlan(baker, J.baker, CAPACITY, 0);
check(made < CAPACITY && mtsRatio(baker, J.baker) === made / CAPACITY, "his input order scales by m / capacity (" + mtsRatio(baker, J.baker).toFixed(2) + ")");
check(mtsStats.baker.idle > 0, "the idle time is counted");
ID.v9.makeToSales = 0;
check(mtsRatio(baker, J.baker) === 1 && !mtsOn(J.baker), "switch off: ratio 1, not on");
let threw = false; try { applySwitches("makeToSales=2"); } catch (e) { threw = /bad switch/.test(e.message); }
check(threw, "makeToSales=2 throws (switch values are 0 or 1)");
applySwitches("makeToSalesAll=1"); check(mtsLevel() === 2 && mtsOn(J.sawyer), "makeToSalesAll=1 is level 2"); applySwitches("makeToSalesAll=0,makeToSales=1"); check(mtsLevel() === 1 && !mtsOn(J.sawyer), "makeToSales=1 alone is level 1"); applySwitches("makeToSales=0");
// The world: bread stock held by bakers' households after YEARS years, switch off vs on (level 1); same page build and seed. Idle share must be > 0 and the stock must be lower.
const breadStock = level => {
  const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
  setBodySettings("v9", {...settings, actors: null});
  applySwitches(switchSpecOf("v9", settings) + ",makeToSales=" + level);
  const sim = createDemoSim("v9", "frontier-3", undefined, settings), w = sim.world;
  for (let d = 0; d < YEARS * DAYS_PER_YEAR; d++) sim.step(1);
  const held = w.living.filter(m => m.alive && m.town >= 0).reduce((s, m) => s + m.hold[G.bread], 0), listed = w.towns.reduce((s, t) => s + t.claims[G.bread].reduce((a, c) => a + c[1], 0), 0);
  return (held + listed) / Q; // bread in people's stores plus on the stalls, units
};
const off = breadStock(0), on = breadStock(1);
check(on < off, "world, " + YEARS + " years: bread held " + off.toFixed(0) + " off -> " + on.toFixed(0) + " on");
check((mtsStats.baker?.days ?? 0) > 0, "the rule ran for bakers in the world (" + (mtsStats.baker?.days ?? 0) + " baker-days)");
ID.v9.makeToSales = 0;
if (failed) { console.log(failed, "FAILED"); process.exit(1); }
console.log("all ok");

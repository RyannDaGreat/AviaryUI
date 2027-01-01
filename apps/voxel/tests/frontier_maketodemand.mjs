// Switch B of the T34-11 bar (NOT APPROVED BY THE OWNER; far only): makeToDemand. A maker makes what he expects to sell (his realized sales) plus what his household uses until he can make again, less what he holds; his input want follows.
// Run: node apps/voxel/tests/frontier_maketodemand.mjs   (fails on code before the switch: the baker with 2,900 unsold loaves still bakes)
import {ID, J, G, Q, applySwitches, DAYS_PER_YEAR} from "../src/game/frontier/v9/data.js";
import {unitsToMakeForDemand, mtdPlan, mtdKept, mtdSold, mtdRatio, mtdOn, mtdTargetStock, targetStock, unmetShares, refusedShares} from "../src/game/frontier/v9/maketodemand.js";
import {createDemoSim, demoSettingsOf, setBodySettings, switchSpecOf} from "../src/game/frontier/world/demosim.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const HEAP = 2900, CAPACITY = 63, SOLD = 10, USE = 2;
check(ID.v9.makeToDemand === 0, "makeToDemand is off by default");
check(unitsToMakeForDemand(0, 0, 1, HEAP, CAPACITY) === 0, "pure: 2,900 unsold loaves and no sales: makes 0");
check(unitsToMakeForDemand(SOLD, USE, 1, 0, 100) === SOLD + USE, "pure: sold 10 a day, holds 0: makes 10 plus own use");
check(unitsToMakeForDemand(0, USE, 1, 0, 100) === USE, "pure: no sales, own use 2: the household's food is still made");
check(unitsToMakeForDemand(SOLD, USE, 1, 500, 100) === 0 && unitsToMakeForDemand(100, USE, 1, 0, CAPACITY) === CAPACITY, "pure: never below 0, never above capacity");
check(targetStock(SOLD, USE, 12) === 144, "target stock = (sold + use) x interval");
ID.v9.makeToDemand = 1;
const baker = {id: 1, job: J.baker, mtd: null, hold: []};
baker.hold[G.bread] = 0;
check(mtdOn(J.baker) && !mtdOn(J.builder) && !mtdOn(J.hunter), "bakers on; builders (no output) and hunters (whole deer) not");
check(mtdTargetStock(baker, J.baker, DAYS_PER_YEAR) === null, "no memory: no evidence (null)");
check(mtdPlan(baker, J.baker, CAPACITY, 0, 1) === CAPACITY, "first day in the job: sales start at capacity");
const sellers = [{c: [1, 0, 1], who: baker, ask: 1}], before = new Map([[sellers[0], SOLD * Q]]);
for (let d = 0; d < 80; d++) { mtdKept(baker, USE, 0.2); mtdSold([baker], G.bread, j => (j === J.baker ? G.bread : -1), sellers, before, Q, 0.2, []); }
check(Math.abs(baker.mtd.sold - SOLD) < 0.01 && Math.abs(baker.mtd.use - USE) < 0.01, "sales and own use are learned (" + baker.mtd.sold.toFixed(2) + ", " + baker.mtd.use.toFixed(2) + ")");
check(Math.abs(mtdPlan(baker, J.baker, CAPACITY, 0, 1) - (SOLD + USE)) < 0.02, "the learned baker makes about 10 plus 2");
const UNMET = 5; // units buyers asked for and were refused each day, whose bid reached the ask
const BID = 9, REFUSED = [{units: UNMET, bid: BID}], learn = rows => { for (let d = 0; d < 80; d++) mtdSold([baker], G.bread, j => (j === J.baker ? G.bread : -1), sellers, before, Q, 0.2, rows); };
learn(REFUSED);
check(Math.abs(baker.mtd.sold - (SOLD + UNMET)) < 0.01, "a stocked-out baker: units buyers were refused count as demand: sales learned as " + baker.mtd.sold.toFixed(2) + " (10 sold + 5 refused)");
check(JSON.stringify(unmetShares([6, 2], 4)) === "[3,1]" && JSON.stringify(unmetShares([0, 0], 4)) === "[2,2]", "refused units are shared in proportion to sales, equally when nobody sold");
check(JSON.stringify(refusedShares([6, 2], REFUSED.map(r => ({...r, units: 4})), () => true)) === "[3,1]" && JSON.stringify(refusedShares([6, 2], [{units: 4, bid: BID}], i => i === 1)) === "[0,4]", "T35-7: refused units go only to the stocked-out makers");
baker.hold[G.bread] = 3 * Q; // he still holds bread: the buyer turned his price down
learn([]);
learn(REFUSED);
check(Math.abs(baker.mtd.sold - SOLD) < 0.01, "T35-7: a baker who still held stock gets no lost sales (learned " + baker.mtd.sold.toFixed(2) + ", sold 10)");
baker.hold[G.bread] = 0;
sellers[0].ask = BID + 1; // his ask was above the bid: priced out, not stocked out
learn(REFUSED);
check(Math.abs(baker.mtd.sold - SOLD) < 0.01, "T35-7: a baker whose ask was above the bid gets no lost sales");
sellers[0].ask = 1;
learn([]);
check(mtdPlan(baker, J.baker, CAPACITY, HEAP, 1) === 0 && mtdRatio(baker, J.baker, CAPACITY, DAYS_PER_YEAR) === 0, "holding the heap: makes 0 and his input want ratio is 0");
ID.v9.makeToDemand = 0;
check(mtdRatio(baker, J.baker, CAPACITY, DAYS_PER_YEAR) === 1 && !mtdOn(J.baker), "switch off: ratio 1");
let threw = false; try { applySwitches("makeToDemand=2"); } catch (e) { threw = /bad switch/.test(e.message); }
check(threw, "makeToDemand=2 throws (switch values are 0 or 1)");

// The world: give every baker of the busiest bread town a heap and no sales, run one day, count the loaves made and the grain bought for them.
const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
const WORLD_DAYS = 6 * DAYS_PER_YEAR;
const breadMade = (on, heap) => { // loaves the busiest bread town made in one day, the bakers holding `heap` loaves each (the other bread, from non-bakers' side work, is the same in both runs)
  applySwitches(switchSpecOf("v9", settings));
  ID.v9.makeToDemand = on; // set directly: the same line runs on code before the switch (where it does nothing)
  const sim = createDemoSim("v9", "frontier-3", undefined, settings), w = sim.world;
  for (let d = 0; d < WORLD_DAYS; d++) sim.step(1);
  const bakers = t => w.living.filter(m => m.alive && m.town === t.id && m.job === J.baker);
  const t = w.towns.filter(x => x.alive).sort((a, b) => bakers(b).length - bakers(a).length)[0];
  for (const m of bakers(t)) { m.hold[G.bread] = heap * Q; if (on) m.mtd = {job: J.baker, sold: 0, use: 0, carry: heap}; }
  sim.step(1);
  return t.madeToday[G.bread] / Q;
};
const [offClear, offHeap, onHeap] = [breadMade(0, 0), breadMade(0, HEAP), breadMade(1, HEAP)];
check(offHeap >= offClear * 0.7, "world, switch off: bakers with heaps bake as before (" + offClear.toFixed(1) + " -> " + offHeap.toFixed(1) + " loaves)");
check(onHeap < offHeap * 0.5, "world, switch on: bakers with heaps and no sales bake far less (" + offHeap.toFixed(1) + " -> " + onHeap.toFixed(1) + " loaves)");
ID.v9.makeToDemand = 0;
if (failed) { console.log(failed, "FAILED"); process.exit(1); }
console.log("all ok");

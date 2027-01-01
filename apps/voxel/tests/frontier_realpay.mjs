// econ28A realPay (theory34 row T34-6; the switch is not approved by the owner). A pay number counts realized prices; a maker's own pay is matched books (realpay.js).
// Run: node tests/frontier_realpay.mjs      (RP_MODE=off runs the behaviour half with the switch off: it must FAIL there, on behaviour)
import {createDemoSim, demoSettingsOf, setBodySettings, switchSpecOf} from "../src/game/frontier/world/demosim.js";
import {applySwitches, J, G, JOB, JOBS, WORK_AGE} from "../src/game/frontier/v9/data.js";
import {payWeight} from "../src/game/frontier/v9/mind.js";
import {ageOf} from "../src/game/frontier/v9/world.js";
import {newBook, bookMake, takeOut, settleBook, noteSold, realPrice, updateReal} from "../src/game/frontier/v9/realpay.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const near = (a, b) => Math.abs(a - b) < 1e-9;

// ---- pure helpers (the doc examples)
{
  const b = newBook();
  check(bookMake(b, 5, 0, 0, 0, true, null) === 0 && b.wip === 5, "a farmer's seed day books 0 and keeps the seed as work in progress");
  const c = newBook();
  check(bookMake(c, 10, 500, 100, 3, false, null) === 1 && c.u === 400 && c.cost === 8, "5 units made at 10 coin, 1 kept at the realized 3: pays 3 less its cost 2");
  const noPrice = newBook();
  check(bookMake(noPrice, 10, 500, 100, 0, false, null) === 0, "own use with no trade in the window is worth its cost: no gain");
  const heap = {u: 1000, cost: 10, wip: 0, w: 0};
  check(settleBook(heap, 0, 0) === -10 && heap.w === 10, "a full unsold heap with no trade books the markdown (-10), not the listed value");
  check(settleBook(heap, 0, 3) === 0 && heap.w === 10, "the price comes back: the markdown stays until the units sell (no pay from a heap)");
  const half = {u: 1000, cost: 10, wip: 0, w: 0};
  check(settleBook(half, 500, 3) === -5 && half.u === 500 && half.cost === 5, "half sold: it leaves at its cost 5; the rest holds at min(5, 15)");
  const t = {mk: {units: [200], value: [6]}};
  updateReal(t, 3, 0.2);
  check(near(t.real.c[0], 1.2) && t.real.last[0] === 3 && near(realPrice(t, 0, 5), 3), "updateReal: 6 coin for 2 units is a realized price of 3");
  t.real.day = 9;
  check(realPrice(t, 0, 5) === 0, "no trade for the whole window: realized price 0");
  const n = {}; noteSold(n, 5, 2, 150); noteSold(n, 5, 2, 50);
  check(n.sold.u[2] === 200, "noteSold sums a day's sales");
  const book = {u: 400, cost: 8, wip: 0, w: 2};
  check(near(takeOut(book, 100), 1.5) && near(book.w, 1.5), "takeOut: a quarter leaves at its carrying value");
}

// ---- behaviour in the sim: the pay a maker's belief took in a day (afterWork moves bp toward it by payWeight)
const ON = process.env.RP_MODE !== "off", DAYS = 120, EPS = 1e-6, WINDOW = Math.round(1 / 0.2); // the jobPay moving average (sim.js EMA 0.2)
const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1"); // the far build the bar runs on (ELRCM switches), realPay on or off
setBodySettings("v9", {...settings, actors: null});
applySwitches(switchSpecOf("v9", settings) + ",ledger=1,estateChain=1,leaveTakeBack=1,roundDeal=1,coinLand=1,noOutsidePurse=1,mendUpkeep=1,realPay=" + (ON ? 1 : 0));
const sim = createDemoSim("v9", "frontier-1", undefined, settings), w = sim.world;
let zeroSalePositive = 0, zeroSaleSeen = 0;
const byJob = {}; // which trades booked a positive pay on a 0-sale day
for (let d = 0; d < DAYS; d++) {
  const before = new Map();
  for (const n of w.living) if (n.alive && !n.naive && n.job !== J.idle && JOB[JOBS[n.job]].out && ageOf(w, n) >= WORK_AGE[0]) {
    const g = G[JOB[JOBS[n.job]].out], t = w.towns[n.town];
    before.set(n, {job: n.job, bp: n.bp[n.job], g, noTrade: realPrice(t, g, WINDOW) === 0, empty: !(n.books?.[g]?.u > 0)});
  }
  sim.step(1);
  for (const [n, b] of before) {
    if (n.job !== b.job || !n.alive || n.timeShare === 0 || n.inc !== 0) continue;
    const implied = b.bp + (n.bp[b.job] - b.bp) / payWeight(b.job); // the pay the belief took in (a full day's)
    if (b.noTrade && realPrice(w.towns[n.town], b.g, WINDOW) === 0) { zeroSaleSeen++; if (implied > EPS) { zeroSalePositive++; byJob[JOBS[b.job]] = (byJob[JOBS[b.job]] ?? 0) + 1; } } // sold 0 and his good traded nowhere in the window
  }
}
console.log("makers with 0 coin sold: " + zeroSaleSeen + " maker-days, positive pay on " + zeroSalePositive + " " + JSON.stringify(byJob));
check(zeroSaleSeen > 0, "the run has makers who sold nothing");
check(zeroSalePositive === 0, "a maker who sells 0 books <= 0 (no gain from a heap or from goods kept at a believed price)");
check(!ON || [...w.living].some(n => n.books && Object.values(n.books).some(b => b.w > 0)), "some maker's unsold stock carries a markdown");
process.exit(failed ? 1 : 0);

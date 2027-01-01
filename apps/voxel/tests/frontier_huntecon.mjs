// Frontier v9 far hunt economy (hunt12; switch hunt, NOT approved by the owner): a hunter, a bowyer and a fletcher are paid by the market what an honest day is worth.
// E1 a hunter's market pay counts the hide as well as the meat. E2 a hunter's bid for a bow or arrows is capped at making it himself. E3 an exact craft in a town that holds all it wants pays 0. E4 far herd regrowth. Run: node tests/frontier_huntecon.mjs   (page build, hunt=1)
import assert from "node:assert/strict";

process.env.FRONTIER_V9_SWITCHES = "hunt=1"; // before the sim loads: the hunt rows are read at import
const {createDemoSim, demoSettingsOf} = await import("../src/game/frontier/world/demosim.js");
const {J, G, JOBS, JOB, Q, ID, DAYS_PER_YEAR} =await import("../src/game/frontier/v9/data.js");
const {marketPay, want} =await import("../src/game/frontier/v9/sim.js");
const {output} = await import("../src/game/frontier/v9/econ.js");
const {HUNT} = await import("../src/game/frontier/v9/hunt.js");

const SEED = "frontier-6";
const sim = createDemoSim("v9", SEED, undefined, demoSettingsOf("v9", "?real=1&hunt=1"));
const w = sim.world;
const noOneWorks = () => new Array(JOBS.length).fill(0);
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
/** Command. marketPay is memoised per town and day: move to a fresh day so the next read sees the prices just set (the day is restored by the caller). */
const freshRead = (t, j) => { w.day += 1; return marketPay(w, t, j, noOneWorks()); };

test("E1 a hunter's market pay counts the hide", () => {
  const t = w.towns.find(t => t.alive && output(t, J.hunter, 1) > 0);
  assert.ok(t, "a town with woods and a herd exists at year 0");
  const day = w.day;
  t.price[G.hide] = 0;
  const meatOnly = freshRead(t, J.hunter);
  t.price[G.hide] = 50;
  const withHide = freshRead(t, J.hunter);
  w.day = day;
  const hideShare = output(t, J.hunter, 1) * JOB.hunter.by.per * 50;
  assert.ok(Math.abs(withHide - meatOnly - hideShare) < 1e-6, `hide at 50 added ${withHide - meatOnly}, expected ${hideShare}`);
});

const SOME_BOW_PRICE = 1000; // any high price: the old pay followed the last deal's price whatever the stock
test("E3 a craft whose town already holds all it wants pays nothing", () => {
  const t = w.towns.find(t => t.alive);
  const day = w.day, stockBefore = t.stock[G.bow], priceBefore = t.price[G.bow];
  t.price[G.bow] = SOME_BOW_PRICE;
  t.stock[G.bow] = 0;
  assert.ok(freshRead(t, J.bowyer) > 0, "a bowyer is paid at a high price while the town has no bow");
  t.stock[G.bow] = Math.ceil(want(t, G.bow) + 1) * Q;
  assert.equal(freshRead(t, J.bowyer), 0, "no pay for bows nobody wants");
  t.stock[G.bow] = stockBefore; t.price[G.bow] = priceBefore; w.day = day;
});

const FIRST_YEAR_DAYS = 12; // a sim day is a month: the first bow deal falls on day 5 or 6 (hunt12 firstbow probe)
const BOW_PRICE_BOUND = 10 * HUNT.seed.bow; // STAND-IN: a bow price within 10 times the seed price is a craft's cost; the bug was a price near 1000 (the income of the deer a bow lasts for)
test("E2 a hunter bids no more for a bow than making it costs, so the first deals are cheap", () => {
  sim.step(FIRST_YEAR_DAYS); // steps the world: keep this test last
  const top = Math.max(...w.towns.filter(t => t.alive).map(t => t.price[G.bow]));
  assert.ok(top < BOW_PRICE_BOUND, `top bow price ${top.toFixed(0)}, bound ${BOW_PRICE_BOUND}`);
});

const SLACK_DAYS = 5; // days either side of the wait the herd must be checked
test("E4 a grove hunted empty stays empty for the wait, then a pair walks in; a town with no wood never gets deer", () => {
  const alive = w.towns.filter(t => t.alive), groves = alive.filter(t => t.res.forest >= ID.siteMin), bare = alive.filter(t => t.res.forest < ID.siteMin);
  assert.ok(groves.length > 0 && bare.length > 0, "the seed has groves and towns with no wood");
  const waitDays = HUNT.pairWaitYears * DAYS_PER_YEAR, before = groves.map(t => t.herd.born);
  for (const t of groves) { t.herd.killed += t.herd.n; t.herd.n = 0; t.herd.found = false; t.herd.away = 0; } // hunted out today (the books stay balanced)
  sim.step(waitDays - SLACK_DAYS);
  groves.forEach((t, i) => assert.equal(t.herd.born, before[i], `grove ${t.id} stays empty during the wait`));
  sim.step(2 * SLACK_DAYS);
  groves.filter(t => t.alive).forEach(t => assert.ok(t.herd.born >= before[groves.indexOf(t)] + HUNT.breeders, `grove ${t.id}: a pair has walked in`));
  for (const t of bare) assert.equal(t.herd.born, 0, `town ${t.id} has no wood: no deer`);
});

console.log(`frontier_huntecon: ${passed} passed`);

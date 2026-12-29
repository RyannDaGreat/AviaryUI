// Frontier v2 invariants: adapter shape, determinism, chunked stepping, save/load, closed money, goods ledger, biome-bound hazards,
// and the two owner stories v1 lacked (musician_hired, raid_guards) firing at all. These hold even though v2 fails its specialization
// kill criterion (see agents/reports/frontier295.md section 18). Run: node tests/frontier_v2.mjs
import {validateIteration} from "../src/game/frontier/adapter.js";
import {iterations} from "../src/game/frontier/index.js";
import {moneyOf, goodsOf} from "../src/game/frontier/v2/index.js";
import {HAZARDS} from "../src/game/frontier/v2/data.js";
import {countStories} from "../src/game/frontier/harness/stories.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const v2 = iterations.v2;
const DAYS = 12 * 15; // 15 sim years: long enough for trade, births, hazards and camps to have happened

check(!!validateIteration(v2, "t-adapter"), "v2 passes validateIteration");

// determinism: same seed, same hash; different seed, different hash
{
  const a = v2.create("t-det"), b = v2.create("t-det"), c = v2.create("t-other");
  a.step(DAYS); b.step(DAYS); c.step(DAYS);
  check(a.hash() === b.hash(), "same seed gives the same state after " + DAYS + " days");
  check(a.hash() !== c.hash(), "another seed gives another state");
  check(a.eventCount() === b.eventCount() && a.eventCount() > 0, "same event history length (" + a.eventCount() + ")");
}

// chunked stepping equals one-day stepping (the time machine steps in chunks)
{
  const a = v2.create("t-chunk"), b = v2.create("t-chunk");
  a.step(DAYS);
  for (const n of [1, 7, 30, 2, DAYS - 40]) b.step(n);
  check(a.hash() === b.hash(), "step(" + DAYS + ") equals steps 1+7+30+2+rest");
}

// save/load continues identically
{
  const a = v2.create("t-save");
  a.step(60);
  const b = v2.load(JSON.parse(JSON.stringify(a.save())));
  check(a.hash() === b.hash(), "loaded sim has the same hash");
  a.step(90); b.step(90);
  check(a.hash() === b.hash(), "saved and loaded sims stay identical for 90 more days");
}

// closed money and the goods ledger (produced - used - spoiled = goods in the world, caravans and camp loot included), every year
{
  const sim = v2.create("t-ledger"), w = sim.world, money0 = moneyOf(w);
  let moneyOk = true, goodsOk = true;
  for (let y = 0; y < 15; y++) {
    sim.step(12);
    if (moneyOf(w) !== money0) moneyOk = false;
    const g = goodsOf(w), L = w.ledger;
    for (let i = 0; i < g.length; i++) if (g[i] !== L.produced[i] - L.used[i] - L.spoiled[i]) goodsOk = false;
  }
  check(moneyOk, "money is constant (" + money0 + ") for 15 years");
  check(goodsOk, "goods in the world = produced - used - spoiled, every year");
}

// hazards are biome-bound: no tornado outside plains, no storm outside coast; forcing a wrong one throws
{
  const sim = v2.create("t-haz"), w = sim.world;
  sim.step(12 * 40);
  const bad = sim.events(0).filter(e => e.kind === "hazard" && HAZARDS.some(h => h.kind === e.data.hazard) && !HAZARDS.some(h => h.kind === e.data.hazard && h.biome === w.towns[e.town].biome));
  check(bad.length === 0, "no hazard outside its biome in 40 years");
  const wrong = w.towns.find(t => !HAZARDS.some(h => h.kind === "tornado" && h.biome === t.biome));
  let threw = false;
  try { sim.command({kind: "hazard", hazard: "tornado", town: wrong.id}); } catch { threw = true; }
  check(threw, "forcing a tornado on a " + wrong.biome + " town throws");
  const plains = w.towns.find(t => t.biome === "plains" && t.alive);
  check(!!plains, "every v2 world has a plains town");
  const before = sim.eventCount();
  sim.command({kind: "hazard", hazard: "tornado", town: plains.id});
  sim.step(1);
  check(sim.events(before).some(e => e.kind === "hazard" && e.data.hazard === "tornado" && e.town === plains.id), "a forced tornado hits " + plains.name);

  // the two owner stories v1 never told (one 40-year run is enough for both to appear)
  const n = countStories(sim.events(0));
  check(n.musician_hired > 0, "musician_hired fires (" + n.musician_hired + " in 40 years)");
  check(n.raid_guards > 0, "raid_guards fires (" + n.raid_guards + " in 40 years)");
}

console.log(failed ? failed + " FAILED" : "all passed");
process.exit(failed ? 1 : 0);

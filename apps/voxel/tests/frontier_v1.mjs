// Frontier v1 invariants: adapter shape, determinism, chunked stepping, save/load, closed money, goods ledger, biome-bound hazards.
// These hold even though v1 fails its balance kill criteria (see agents/reports/frontier295.md). Run: node tests/frontier_v1.mjs
import {validateIteration} from "../src/game/frontier/adapter.js";
import {iterations} from "../src/game/frontier/index.js";
import {moneyOf, goodsOf} from "../src/game/frontier/v1/index.js";
import {HAZARDS} from "../src/game/frontier/v1/data.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const v1 = iterations.v1;
const DAYS = 12 * 15; // 15 sim years: long enough for trade, births, hazards and camps to have happened

check(!!validateIteration(v1, "t-adapter"), "v1 passes validateIteration");

// determinism: same seed, same hash; different seed, different hash
{
  const a = v1.create("t-det"), b = v1.create("t-det"), c = v1.create("t-other");
  a.step(DAYS); b.step(DAYS); c.step(DAYS);
  check(a.hash() === b.hash(), "same seed gives the same state after " + DAYS + " days");
  check(a.hash() !== c.hash(), "another seed gives another state");
  check(a.eventCount() === b.eventCount() && a.eventCount() > 0, "same event history length (" + a.eventCount() + ")");
}

// chunked stepping equals one-day stepping (the time machine steps in chunks)
{
  const a = v1.create("t-chunk"), b = v1.create("t-chunk");
  a.step(DAYS);
  for (const n of [1, 7, 30, 2, DAYS - 40]) b.step(n);
  check(a.hash() === b.hash(), "step(" + DAYS + ") equals steps 1+7+30+2+rest");
}

// save/load continues identically
{
  const a = v1.create("t-save");
  a.step(60);
  const b = v1.load(JSON.parse(JSON.stringify(a.save())));
  check(a.hash() === b.hash(), "loaded sim has the same hash");
  a.step(90); b.step(90);
  check(a.hash() === b.hash(), "saved and loaded sims stay identical for 90 more days");
}

// closed money and the goods ledger (produced - used - spoiled - lost = goods in the world), every year
{
  const sim = v1.create("t-ledger"), w = sim.world, money0 = moneyOf(w);
  let moneyOk = true, goodsOk = true;
  for (let y = 0; y < 15; y++) {
    sim.step(12);
    if (moneyOf(w) !== money0) moneyOk = false;
    const g = goodsOf(w);
    for (let i = 0; i < g.length; i++) { const L = w.ledger; if (g[i] !== L.produced[i] - L.used[i] - L.spoiled[i] - L.lost[i]) goodsOk = false; }
  }
  check(moneyOk, "money is constant (" + money0 + ") for 15 years");
  check(goodsOk, "goods in the world = produced - used - spoiled - lost, every year");
}

// hazards are biome-bound: no tornado outside plains, no storm outside coast; forcing a wrong one throws
{
  const sim = v1.create("t-haz"), w = sim.world;
  sim.step(12 * 40);
  const bad = sim.events(0).filter(e => e.kind === "hazard" && HAZARDS.some(h => h.kind === e.data.hazard) && !HAZARDS.some(h => h.kind === e.data.hazard && h.biome === w.towns[e.town].biome));
  check(bad.length === 0, "no hazard outside its biome in 40 years");
  const wrong = w.towns.find(t => !HAZARDS.some(h => h.kind === "tornado" && h.biome === t.biome));
  let threw = false;
  try { sim.command({kind: "hazard", hazard: "tornado", town: wrong.id}); } catch { threw = true; }
  check(threw, "forcing a tornado on a " + wrong.biome + " town throws");
  const plains = w.towns.find(t => t.biome === "plains" && t.alive);
  if (plains) {
    const before = sim.eventCount();
    sim.command({kind: "hazard", hazard: "tornado", town: plains.id});
    sim.step(1);
    check(sim.events(before).some(e => e.kind === "hazard" && e.data.hazard === "tornado" && e.town === plains.id), "a forced tornado hits " + plains.name);
  }
}

console.log(failed ? failed + " FAILED" : "all passed");
process.exit(failed ? 1 : 0);

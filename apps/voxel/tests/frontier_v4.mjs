// Frontier v4 invariants: adapter shape, determinism, chunked stepping, save/load, closed money, goods ledger, hunger before death,
// the famine command (blight), robbery chains (raid -> moved with the raid as cause), people() hunger/fear. These hold whether v4
// passes its balance kill criteria or not (see agents/reports/frontier295.md section 21). Run: node tests/frontier_v4.mjs
import {validateIteration} from "../src/game/frontier/adapter.js";
import {iterations} from "../src/game/frontier/index.js";
import {moneyOf, goodsOf} from "../src/game/frontier/v4/index.js";
import {hungerHarm, effort} from "../src/game/frontier/v4/sim.js";
import {BLIGHT} from "../src/game/frontier/v4/data.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const v4 = iterations.v4;
const DAYS = 12 * 15; // 15 sim years: long enough for trade, births, hazards and camps to have happened
const CHAIN_YEARS = 100; // robbery chains run about 0.3 per seed-year (section 21 results), so a century has several

check(!!validateIteration(v4, "t4-adapter"), "v4 passes validateIteration");

// the hunger curves (docstring examples)
check(hungerHarm(0.3) === 0 && Math.abs(hungerHarm(0.7) - 0.25) < 1e-12 && hungerHarm(1) === 1, "hungerHarm: 0 below 0.4, 0.25 at 0.7, 1 at no food");
check(effort({hunger: 0}) === 1 && effort({hunger: 0.5}) === 0.75, "effort: 1 fed, 0.75 at half the meals missed");

// determinism, chunked stepping, save/load
{
  const a = v4.create("t4-det"), b = v4.create("t4-det"), c = v4.create("t4-other");
  a.step(DAYS); for (const n of [1, 7, 30, 2, DAYS - 40]) b.step(n); c.step(DAYS);
  check(a.hash() === b.hash(), "same seed gives the same state; step(" + DAYS + ") equals steps 1+7+30+2+rest");
  check(a.hash() !== c.hash(), "another seed gives another state");
  const d = v4.load(JSON.parse(JSON.stringify(a.save())));
  a.step(90); d.step(90);
  check(a.hash() === d.hash(), "saved and loaded sims stay identical for 90 more days");
}

// closed money and the goods ledger, every year
{
  const sim = v4.create("t4-ledger"), w = sim.world, money0 = moneyOf(w);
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

// famine: blight rots stores and cuts yields for BLIGHT.days, then ends; hunger shows in people()
{
  const sim = v4.create("t4-famine"); sim.step(12 * 30);
  const w = sim.world, t = w.towns.filter(x => x.alive).reduce((a, b) => (sim.people(b.id).length > sim.people(a.id).length ? b : a));
  const ev0 = sim.eventCount();
  check(sim.command({kind: "famine", town: t.id}) === true, "the famine command is accepted");
  sim.step(1);
  check(sim.events(ev0).some(e => e.kind === "hazard" && e.data.hazard === "blight" && e.town === t.id), "a blight hazard event hits " + t.name);
  check(t.blight === BLIGHT.yield && t.blightUntil > w.day, "yields fall to " + BLIGHT.yield + " while the blight lasts");
  sim.step(BLIGHT.days);
  check(t.blight === 1 && t.blightUntil === -1, "the blight ends after " + BLIGHT.days + " days");
  const ppl = sim.people(t.id);
  check(ppl.length > 0 && ppl.every(p => p.hunger >= 0 && p.hunger <= 1 && p.fear >= 0), "people() reports hunger in [0,1] and fear");
  check(ppl.some(p => p.hunger > 0), "someone in " + t.name + " went hungry after the famine");
}

// robbery chains: some household moves away with a raid event as its cause
{
  const sim = v4.create("t4-chain"); sim.step(12 * CHAIN_YEARS);
  const ev = sim.events(0);
  const chains = ev.filter(e => e.kind === "moved" && e.cause >= 0 && ev[e.cause].kind === "raid");
  check(chains.length > 0, "raid -> moved chains with the raid as cause (" + chains.length + " in " + CHAIN_YEARS + " years)");
  check(ev.every(e => e.kind !== "moved" || ["fear", "hunger", "jobless", "life", undefined].includes(e.data.why)), "moved events name why: fear, hunger, jobless or life");
}

console.log(failed ? failed + " FAILED" : "all passed");
process.exit(failed ? 1 : 0);

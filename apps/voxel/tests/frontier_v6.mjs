// Frontier v6 invariants: adapter shape, determinism, chunked stepping, save/load, closed money, goods ledger, speech acts (every act
// has a known kind, a checkable effect and a motive), goals and needs, time budgets (role shares), the mind view in people(). These hold
// whether v6 passes its balance kill criteria or not (see agents/reports/frontier295.md section 23). Run: node tests/frontier_v6.mjs
import {validateIteration} from "../src/game/frontier/adapter.js";
import {iterations} from "../src/game/frontier/index.js";
import {moneyOf, goodsOf} from "../src/game/frontier/v6/index.js";
import {mainShare, mainLabor} from "../src/game/frontier/v6/sim.js";
import {crowdK, needsOf, expectedPay} from "../src/game/frontier/v6/mind.js";
import {ACTS, say} from "../src/game/frontier/v6/speech.js";
import {MIND, ROLES} from "../src/game/frontier/v6/data.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const v6 = iterations.v6;
const DAYS = 12 * 15; // 15 sim years: long enough for talk, loans, goals, trade and side roles to have happened
const near = (a, b) => Math.abs(a - b) < 1e-9;
const WARN_YEARS = 60; // raids are rare in the first decades (camps form with traffic), so warnings need a longer run

check(!!validateIteration(v6, "t6-adapter"), "v6 passes validateIteration");

// pure helpers (docstring examples)
check(crowdK(5, 5) === 1 && crowdK(16, 1) === MIND.crowdMax && near(crowdK(1.1, 10), 2.1 / 11), "crowdK: 1 at need, capped at crowdMax, falls with extra hands");
check(mainShare({side: null}) === 1 && near(mainShare({side: {job: 3, share: 0.3}}), 0.7) && near(mainLabor({side: {job: 3, share: 0.5}}), 0.5 * ROLES.splitEff), "mainShare / mainLabor of a split day");
check(needsOf({age: 20, married: false, kids: 0, coin: 30, trauma: 0, bold: 0.5, greed: 0.5, social: 0.8}).partner > 0 && needsOf({age: 8, married: false, kids: 0, coin: 0, trauma: 0, bold: 0.5, greed: 0.5, social: 0.5}).care === 1, "needsOf: a young single adult wants a partner; a child needs care");
check(expectedPay({bp: [8], skill: [50], tool: 0}, 0, 1) > 8, "expectedPay: a worker expects to learn a little over the horizon");
let threw = false; try { say("threaten", {topic: "nothing"}, {s: "A", n: "B"}); } catch { threw = true; }
check(threw, "say throws for an act without words (no silent filler lines)");

// determinism, chunked stepping, save/load
{
  const a = v6.create("t6-det"), b = v6.create("t6-det"), c = v6.create("t6-other");
  a.step(DAYS); for (const n of [1, 7, 30, 2, DAYS - 40]) b.step(n); c.step(DAYS);
  check(a.hash() === b.hash(), "same seed gives the same state; step(" + DAYS + ") equals steps 1+7+30+2+rest");
  check(a.hash() !== c.hash(), "another seed gives another state");
  const d = v6.load(JSON.parse(JSON.stringify(a.save())));
  a.step(90); d.step(90);
  check(a.hash() === d.hash(), "saved and loaded sims stay identical for 90 more days");
}

// closed money and the goods ledger, every year
{
  const sim = v6.create("t6-ledger"), w = sim.world, money0 = moneyOf(w);
  let moneyOk = true, goodsOk = true;
  for (let y = 0; y < 15; y++) {
    sim.step(12);
    if (moneyOf(w) !== money0) moneyOk = false;
    const g = goodsOf(w), L = w.ledger;
    for (let i = 0; i < g.length; i++) if (g[i] !== L.produced[i] - L.used[i] - L.spoiled[i]) goodsOk = false;
  }
  check(moneyOk, "money is constant (" + money0 + ") for 15 years (loans, bonuses, escorts and export premiums included)");
  check(goodsOk, "goods in the world = produced - used - spoiled, every year");
}

// speech acts, goals, needs, roles and the mind view, on one 15-year run
{
  const sim = v6.create("t6-mind"), w = sim.world;
  sim.step(DAYS);
  const ev = sim.events(0), sp = ev.filter(e => e.kind === "speech");
  check(sp.length > 0 && sp.every(e => ACTS.includes(e.data.act) && Object.keys(e.data.effect).length > 0 && e.actors.length === 2), "every speech event has a known act, two actors and an effect (" + sp.length + " acts)");
  check(sp.every(e => e.data.motive && ["need", "plan", "belief"].includes(e.data.motive.kind) && e.data.motive.ref !== undefined), "every speech event names its motive (need, plan or belief)");
  check(sp.some(e => e.data.act === "request") && sp.some(e => e.data.act === "inform"), "loan requests and information both happen");
  const loans = sp.filter(e => e.data.act === "request"), thanks = sp.filter(e => e.data.act === "thank");
  check(thanks.every(e => e.cause >= 0 && ev[e.cause].data.act === "request"), "every thanks for a repaid loan is caused by its loan request (" + thanks.length + " of " + loans.length + " loans)");
  check(ev.some(e => e.kind === "plan_set") && ev.some(e => e.kind === "need_shift") && ev.some(e => e.kind === "plan_done"), "goals are set and done, needs shift");
  check(ev.filter(e => e.kind === "plan_failed" || e.kind === "plan_revised").every(e => e.text.length > 0 && e.cause >= -1), "failed and revised plans carry a text");
  const naive = w.living.filter(n => n.naive).length / w.living.length;
  check(naive > 0.03 && naive < 0.2, "about a tenth of people are the naive control group (" + naive.toFixed(3) + ")");
  const town = w.towns.find(t => t.alive), ppl = sim.people(town.id);
  check(ppl.every(p => !p.roles.length || near(p.roles.reduce((a, r) => a + r.share, 0), 1)), "people() role shares sum to 1 for everyone with work");
  check(ppl.every(p => p.mind && p.mind.traits && "naive" in p.mind), "people() shows the mind (traits, naive flag)");
  const snap = sim.snapshot();
  check(snap.towns.filter(t => t.pop > 0).every(t => t.specialization === null || (t.specialization > 0 && t.specialization <= 1)), "snapshot towns report a specialization index in (0, 1]");
}

// road warnings: a warning goes back (through earlier warnings) to the raid that started the fear
{
  const sim = v6.create("t6-warn"); sim.step(12 * WARN_YEARS);
  const ev = sim.events(0), warns = ev.filter(e => e.kind === "speech" && e.data.act === "warn");
  const fromRaid = e => { for (let r = e; r.cause >= 0; r = ev[r.cause]) if (ev[r.cause].kind === "raid") return true; return false; };
  check(warns.length > 0 && warns.filter(e => e.cause >= 0).every(fromRaid), "road warnings trace back to a raid (" + warns.length + " warnings in " + WARN_YEARS + " years)");
}

console.log(failed ? failed + " FAILED" : "all passed");
process.exit(failed ? 1 : 0);

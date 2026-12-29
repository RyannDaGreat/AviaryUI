// Frontier v8 invariants: adapter shape, determinism, chunked stepping, save/load, closed money (with the outside account), goods
// ledger, speech motives, the mind view (goal, last reason) on every adult, possession (a policy-copying player agrees every time and
// changes nothing), homes and beds, merchant trips, named bandits, owned knowledge, nothing given, and the couple start. These hold
// whether v8 passes its balance kill criteria or not (see agents/reports/frontier295.md section 24). Run: node tests/frontier_v8.mjs
import {validateIteration} from "../src/game/frontier/adapter.js";
import {iterations} from "../src/game/frontier/index.js";
import {moneyOf, goodsOf} from "../src/game/frontier/v8/index.js";
import {traitsOf, orientationOf, mutual, TRAITS} from "../src/game/frontier/v8/identity.js";
import {householdsOf, houseIds, COMMON} from "../src/game/frontier/v8/sim.js";
import {ADULT_AGE, HOUSE_BEDS} from "../src/game/frontier/v8/data.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const v8 = iterations.v8;
const DAYS = 12 * 15; // 15 sim years: talk, goals, trips, homes and building have all happened
const LONG = 12 * 60; // camps and recipe spread need decades
const POSSESSED = 10, POSSESS_YEARS = 8; // people a copy agent plays, and for how long
const BED_SHARE = 0.9; // H1: share of people with a bed

check(!!validateIteration(v8, "t8-adapter"), "v8 passes validateIteration");

// determinism, chunked stepping, save/load
{
  const a = v8.create("t8-det"), b = v8.create("t8-det"), c = v8.create("t8-other");
  a.step(DAYS); for (const n of [1, 7, 30, 2, DAYS - 40]) b.step(n); c.step(DAYS);
  check(a.hash() === b.hash(), "same seed gives the same state; step(" + DAYS + ") equals steps 1+7+30+2+rest");
  check(a.hash() !== c.hash(), "another seed gives another state");
  const d = v8.load(JSON.parse(JSON.stringify(a.save())));
  a.step(90); d.step(90);
  check(a.hash() === d.hash(), "saved and loaded sims stay identical for 90 more days");
}

// closed money (outside account included) and the goods ledger, every year, for both starts
for (const [seed, opts] of [["t8-ledger", {}], ["t8-couple", {start: "couple"}]]) {
  const sim = v8.create(seed, opts), w = sim.world, money0 = moneyOf(w);
  let moneyOk = true, goodsOk = true;
  for (let y = 0; y < 15; y++) {
    sim.step(12);
    if (moneyOf(w) !== money0) moneyOk = false;
    const g = goodsOf(w), L = w.ledger;
    for (let i = 0; i < g.length; i++) if (g[i] !== L.produced[i] - L.used[i] - L.spoiled[i]) goodsOk = false;
  }
  const start = opts.start || "towns";
  check(moneyOk, start + " start: money is constant (" + money0 + ") for 15 years; newcomers' coin is the outside account's (" + w.outside + ")");
  check(goodsOk, start + " start: goods in the world = produced - used - spoiled, every year");
}

// speech motives, the mind view, homes, merchant trips and nothing given, on one 15-year run
{
  const sim = v8.create("t8-mind"), w = sim.world;
  const y0 = sim.snapshot();
  check(y0.towns.every(t => t.buildings.list.every(b => { const e = w.events[b.event ?? -1]; return e && e.kind === "prehistory"; })) && y0.towns.some(t => t.buildings.list.length > 0),
    "N1: every building standing at year 0 has a pre-history event (who built it, when)");
  sim.step(DAYS);
  const ev = sim.events(0), sp = ev.filter(e => e.kind === "speech");
  check(sp.length > 0 && sp.every(e => e.data.motive && ["need", "plan", "belief"].includes(e.data.motive.kind) && e.data.motive.ref !== undefined), "M1: every speech event names its motive (" + sp.length + " acts)");
  const ppl = w.towns.flatMap(t => sim.people(t.id)), adults = ppl.filter(p => p.age >= ADULT_AGE);
  const goodGoal = g => g === null || (typeof g.kind === "string" && g.step !== undefined && g.since !== undefined);
  const goodReason = r => r === null || (typeof r.text === "string" && ev[r.event] && ev[r.event].text === r.text);
  check(adults.length > 0 && adults.every(p => "goal" in p.mind && "lastReason" in p.mind && goodGoal(p.mind.goal) && goodReason(p.mind.lastReason)), "V1: every adult in people() has mind.goal and mind.lastReason (" + adults.length + " adults)");
  check(adults.filter(p => p.mind.lastReason).length > adults.length / 2, "V1: most adults have a last reason after 15 years");
  check(ppl.every(p => p.home && "building" in p.home && "bed" in p.home && p.income && p.income.workDays >= 0), "people() gives home (building, bed) and lifetime income");
  const withBed = ppl.filter(p => p.home.bed !== null).length / ppl.length;
  check(withBed >= BED_SHARE, "H1: " + (withBed * 100).toFixed(1) + "% of people have a bed (>= " + BED_SHARE * 100 + "%)");
  for (const t of w.towns.filter(t => t.alive)) {
    const ids = houseIds(t), res = w.living.filter(n => n.alive && n.town === t.id && n.bed >= 0);
    const perHouse = {}; for (const n of res) perHouse[n.home] = (perHouse[n.home] || 0) + 1;
    if (Object.values(perHouse).some(k => k > HOUSE_BEDS) || res.some(n => n.home >= ids.length)) { check(false, "H1: beds of " + t.name + " fit its houses"); break; }
  }
  check(householdsOf(w, w.living.filter(n => n.alive && n.town === 0)).every(f => f.length >= 1), "householdsOf groups every resident");
  const trips = ev.filter(e => e.kind === "caravan_arrived" && e.data.profit !== undefined);
  check(trips.length > 0 && trips.every(e => e.data.profit === e.data.paid - e.data.cost - e.data.fee), "merchant trips: profit = sale - cost - fees (" + trips.length + " trips)");
  check(ev.filter(e => e.kind === "trade_loss").every(e => ["robbed", "unpaid", "spoiled", "price"].includes(e.data.why)), "every trade loss names its cause");
  const built = ev.filter(e => e.kind === "building_done");
  check(built.length > 0 && built.every(e => e.actors.length > 0), "N1: every finished building names its crew (" + built.length + ")");
  check(built.filter(e => !["house", undefined].includes(e.data.kind)).every(e => e.data.leader >= 0 || e.data.count !== undefined), "N2: every building other than a house had a leader who knew how");
  check(sim.snapshot().homesteads instanceof Array, "H2: the snapshot has a homesteads list");
}

// named bandits and owned knowledge, on a longer run
{
  const sim = v8.create("t8-long"), w = sim.world;
  sim.step(LONG);
  const ev = sim.events(0), joins = ev.filter(e => e.kind === "bandit_joined");
  check(joins.length > 0 && joins.every(e => e.cause >= 0 && e.data.why !== undefined), "P1: every bandit joined for a reason of theirs (" + joins.length + " joined)");
  const camps = sim.snapshot().camps;
  check(camps.every(c => c.members.length >= 1 && c.leader !== null && c.members.every(m => sim.person(m.id).camp !== undefined)), "P1: every camp lists its members and leader, and each member is a person (" + camps.length + " camps now)");
  const learned = ev.filter(e => e.kind === "recipe_learned");
  check(learned.length > 0 && learned.every(e => typeof e.data.recipe === "string" && e.data.how), "N2: knowledge spreads by named ways (" + learned.length + " recipes learned)");
  check(w.living.filter(n => n.alive && n.grown).every(n => COMMON.every(r => n.know.includes(r))), "N2: every grown person knows how to build a house and a road");
  const walls = ev.filter(e => e.kind === "wall_done");
  check(walls.every(e => ev[e.cause] && ev[e.cause].kind === "wall_decided" && ev[ev[e.cause].cause]), "N3: every wall ring traces to a decision caused by a threat (" + walls.length + " rings)");
}

// possession: a player who always picks what the automated policy would pick agrees every time and changes nothing
{
  const A = v8.create("t8-possess"); A.step(POSSESS_YEARS * 12);
  const B = v8.create("t8-possess");
  const pick = B.world.living.filter(n => n.alive && !n.naive).slice(0, POSSESSED - 2).map(n => n.id).concat(B.world.living.filter(n => n.alive && n.naive).slice(0, 2).map(n => n.id));
  B.command({kind: "turns", on: true});
  for (const id of pick) B.command({kind: "possess", person: id, on: true});
  let asks = 0;
  for (let d = 0; d < POSSESS_YEARS * 12; d++) {
    let r = B.step(1);
    while (r && r.waiting) { asks++; B.command({kind: "act", person: r.waiting.person, action: r.waiting.auto}); r = B.step(0); }
  }
  const dec = B.world.events.filter(e => e.kind === "decision");
  check(asks > 0 && dec.length === asks && dec.every(e => e.data.agree), "possession: " + asks + " orders asked, every decision event agrees with the policy");
  const same = A.world.npcs.length === B.world.npcs.length && A.world.npcs.every((a, i) => { const b = B.world.npcs[i]; return a.earned === b.earned && a.coin === b.coin && a.job === b.job && a.alive === b.alive; });
  check(same, "possession: the copy agent's world has the same people, jobs, coin and lifetime income as the unpossessed one");
  const sheet = B.sheet(pick[0]);
  check(sheet && typeof sheet === "object" && Object.keys(sheet).length > 0, "possession: the situation sheet is available");
}

// couple start: nothing given, and it grows
{
  const sim = v8.create("t8-adam", {start: "couple"}), w = sim.world, t = w.towns[0];
  check(w.towns.length === 1 && w.living.length === 2 && w.living[0].spouse === w.living[1].id && t.houses === 0 && t.stock.every(q => q === 0) && t.treasury === 0 && t.plotCap === 1,
    "B1: a couple start is one married couple, one plot, no buildings, no stock, no treasury");
  sim.step(12 * 30);
  check(w.living.filter(n => n.alive).length >= 10 && t.plotCap > 1 && t.houses >= 1, "B1: after 30 years the couple's town has grown (" + w.living.filter(n => n.alive).length + " people, " + t.houses + " houses, " + t.plotCap + " plots)");
  let threw = false; try { v8.create("t8-bad", {start: "eden"}); } catch { threw = true; }
  check(threw, "an unknown start throws");
}


// v8 item 1: identity is sampled in code with the pre-registered shape; courtship, marriage and adoption are sex-blind; no "old age" for the young
{
  const N = 20000, ppl = Array.from({length: N}, (_, id) => ({tr: traitsOf(7, id, null, null), o: orientationOf(7, id, id % 2 ? "f" : "m")}));
  const share = f => ppl.filter(f).length / N, mean = k => ppl.reduce((s, p) => s + p.tr[k], 0) / N;
  const corr = (a, b) => { const ma = mean(a), mb = mean(b); let c = 0, va = 0, vb = 0; for (const p of ppl) { c += (p.tr[a] - ma) * (p.tr[b] - mb); va += (p.tr[a] - ma) ** 2; vb += (p.tr[b] - mb) ** 2; } return c / Math.sqrt(va * vb); };
  const queer = share(p => p.o.queer);
  check(queer >= 0.08 && queer <= 0.13, "identity: " + (queer * 100).toFixed(1) + "% of people are gay, bi or trans (owner: 5-10%; default about 10%)");
  check(TRAITS.every(k => Math.abs(mean(k) - 0.5) < 0.02), "identity: every trait has mean 0.5 in the population");
  check(TRAITS.every(a => TRAITS.every(b => a === b || Math.abs(corr(a, b)) < 0.3)), "identity: traits correlate only weakly (all |r| < 0.3)");
  const top = {}, hi = Object.fromEntries(TRAITS.map(k => [k, 1])), kid = traitsOf(7, 5, hi, hi), kids = Array.from({length: 4000}, (_, i) => traitsOf(7, i, hi, hi).bold);
  check(Math.abs(kids.reduce((s, x) => s + x, 0) / kids.length - 0.625) < 0.02, "identity: a child of parents at 1.0 averages 0.5 + 0.25 x 0.5 = 0.625 (a quarter of the parents' mean)");
  check(ppl.every(p => p.o.attract.length >= 1) && mutual({gender: "f", attract: ["f"]}, {gender: "f", attract: ["f", "m"]}) && !mutual({gender: "m", attract: ["f"]}, {gender: "m", attract: ["f"]}), "identity: attraction is by gender and must be mutual");
}
{
  let same = 0, marr = 0, adopted = 0, oldYoung = 0, orphansWithGuardian = true;
  for (const seed of ["t8-id-1", "t8-id-2", "t8-id-3"]) {
    const sim = v8.create(seed), w = sim.world; sim.step(12 * 60);
    for (const e of sim.events(0)) {
      if (e.kind === "married") { marr++; if (e.data.sexes[0] === e.data.sexes[1]) same++; }
      if (e.kind === "adopted") { adopted++; const o = w.npcs[e.actors[0]]; if (o.guardian < 0) orphansWithGuardian = false; }
      if (e.kind === "died" && e.data.cause === "old age" && (e.day - w.npcs[e.actors[0]].born) / 12 < 50) oldYoung++;
    }
    check(w.npcs.every(n => n.name && n.fam && n.values.length >= 2 && n.values.length <= 3 && n.likes.length >= 2 && n.defining.length <= 5), seed + ": every person has a name, 2-3 values, 2-3 likes, at most 5 defining memories");
  }
  check(same > 0 && same / marr < 0.2, "marriage is sex-blind: " + same + " of " + marr + " marriages are same-sex (3 seeds x 60 years)");
  check(adopted > 0 && orphansWithGuardian, "orphans are adopted: " + adopted + " adoptions, each child has a guardian");
  check(oldYoung === 0, "no death under 50 is labelled old age");
}
console.log(failed ? failed + " FAILED" : "all passed");
process.exit(failed ? 1 : 0);

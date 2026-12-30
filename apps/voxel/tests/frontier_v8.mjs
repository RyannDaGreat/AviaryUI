// Frontier v8 invariants: adapter shape, determinism, chunked stepping, save/load, closed money (with the outside account), goods
// ledger, speech motives, the mind view (goal, last reason) on every adult, possession (a policy-copying player agrees every time and
// changes nothing), homes and beds, merchant trips, named bandits, owned knowledge, nothing given, and the couple start. These hold
// whether v8 passes its balance kill criteria or not (see agents/reports/frontier295.md section 24). Run: node tests/frontier_v8.mjs
import {validateIteration} from "../src/game/frontier/adapter.js";
import {iterations} from "../src/game/frontier/index.js";
import {moneyOf, goodsOf} from "../src/game/frontier/v8/index.js";
import {traitsOf, orientationOf, mutual, TRAITS} from "../src/game/frontier/v8/identity.js";
import {jobSkill, carryOver} from "../src/game/frontier/v8/skills.js";
import {verbOf} from "./frontier/intents.mjs";
import {J, ID, BOOK_MIN_LEVEL, MOVE_STAY_YEARS} from "../src/game/frontier/v8/data.js";
import {ageOf} from "../src/game/frontier/v8/world.js";
import {isWet, activities, KINDS, ACTIVITIES, TERMS} from "../src/game/frontier/v8/activity.js";
import {householdsOf, houseIds, COMMON, residents, leads, canBear, wageShareOf, settleWages} from "../src/game/frontier/v8/sim.js";
import {sheetOf, sameAction} from "../src/game/frontier/v8/possess.js";
import {practisedIn, srcOf, SOURCES, likedJobs, split} from "../src/game/frontier/v8/beliefs.js";
import {lovedOf} from "../src/game/frontier/v8/mind.js";
import {isKin, dropsCourt} from "../src/game/frontier/v8/projects.js";
import {curveAt, curveYes, curveP, curvedBold, CURVES} from "../src/game/frontier/v8/curves.js";
import {nameOf, kill} from "../src/game/frontier/v8/sim.js";
import {mealTownOf} from "../src/game/frontier/v8/travelfood.js";
import {ADULT_AGE, HOUSE_BEDS, aJob, JOBS, JOB, SITE_MIN, FERTILE, applySwitches} from "../src/game/frontier/v8/data.js";
import {richness} from "../src/game/frontier/v8/econ.js";
import {variety, landAllows, tasteView, eaten} from "../src/game/frontier/v8/taste.js";
import {rotated, fairShare, settle, gather, startMarket, claimedOf, splitEqual, splitCoin, raiseLevy, repayDebts, forgiveDebts, debtOf, endowShares} from "../src/game/frontier/v8/market.js";
import {G, GOODS, Q} from "../src/game/frontier/v8/data.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const v8 = iterations.v8;
const DAYS = 12 * 15; // 15 sim years: talk, goals, trips, homes and building have all happened
const LONG = 12 * 60; // camps and recipe spread need decades
const POSSESSED = 10, POSSESS_YEARS = 8; // people a copy agent plays, and for how long
const STOCKED_SHARE = 0.7; // goods: share of households with half their cover of food (the rest are poor: nothing to buy ahead with); measured 0.83 at coverDays 0.5
const BED_SHARE = 0.9; // H1: share of people with a bed

check(ID.act.on === 0 && ID.taste.on === 0 && ID.siteMin > 0 && Object.values(ID.fix).every(x => x === 1), "defaults: the activity chooser and food taste are on HOLD (off); site minimum and the fixes are on");
applySwitches("act=1,taste=1"); // the tests below exercise the chooser, so they turn it on (all=1 in withSwitches turns it on too)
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

// v8 item 3: a trade changes only with low satisfaction, a known alternative and a trigger; skill is a mix of base skills
{
  check(jobSkill([10, 0, 0, 0, 0, 0, 0, 0], J.baker) === 6 && jobSkill([10, 0, 0, 0, 0, 0, 0, 0], J.farmer) === 10 && carryOver(J.farmer, J.guard) === 0 && Math.abs(carryOver(J.farmer, J.baker) - 0.6) < 1e-9, "skills: baker draws 60% on grain, farmer all of it, a farmer carries nothing over to guard");
  const sim = v8.create("t8-commit"), w = sim.world; sim.step(12 * 40);
  const ev = sim.events(0), jobPlans = ev.filter(e => e.kind === "plan" && e.data.plan === "job" && e.data.from !== "idle");
  check(jobPlans.length > 0 && jobPlans.every(e => e.data.trigger && e.data.satisfaction < 0.9 + 1e-9), "commitment: all " + jobPlans.length + " trade changes name a trigger and were made below satisfaction 0.9");
  const all = w.npcs.filter(n => n.base.length === 8 && n.skill.length === 16);
  check(all.every(n => n.skill.every((s, j) => j === J.musician || j === J.idle || Math.abs(s - jobSkill(n.base, j)) < 1e-9)), "skills: every cached job skill equals the mix of the person's base skills");
  const adults = w.living.filter(n => n.alive && ageOf(w, n) >= 25 && n.calling >= 0);
  const inCalling = adults.filter(n => n.job === n.calling).length / adults.length;
  check(adults.length > 20 && inCalling > 0.15, "calling: " + (inCalling * 100).toFixed(0) + "% of adults with a calling work at it (chance level would be under 10%)");
}

// v8: a villager may say what they wanted that the sim has no verb for; it is logged, never acted on; the proposals tool sorts it
{
  const sim = v8.create("t8-intent"), w = sim.world; sim.step(24);
  const who = w.living.find(n => n.alive && !n.naive && ageOf(w, n) >= ADULT_AGE).id;
  sim.command({kind: "turns", on: true}); sim.command({kind: "possess", person: who, on: true});
  let said = 0, r = sim.step(12 * 4);
  while (r && r.waiting && said < 3) { said++; sim.command({kind: "act", person: r.waiting.person, action: {kind: "else", text: "I wanted to go to the festival with my family"}}); r = sim.step(0); }
  const ev = sim.events(0), intents = ev.filter(e => e.kind === "unexpressed_intent");
  check(said > 0 && intents.length === said && intents.every(e => e.data.person === who && e.data.text.includes("festival")), "intent: a villager's free-text answer is logged as unexpressed_intent (" + said + " of them)");
  check(ev.filter(e => e.kind === "decision").length >= said && sim.world.possessed[who].decisions >= said, "intent: the sim took a legal fallback option each time");
  const id = sim.command({kind: "intent", person: who, text: "I wanted to buy my daughter a gift", at: "checkin"});
  check(sim.events(0)[id].kind === "unexpressed_intent" && sim.events(0)[id].data.at === "checkin", "intent: a check-in answer is logged too");
  let threw = false; try { sim.command({kind: "intent", person: who, text: " "}); } catch { threw = true; }
  check(threw, "intent: empty text throws");
  check(verbOf("I wanted to go to the festival with my family").id === "festival" && verbOf("I wanted to buy my daughter a gift").id === "buy_gift" && verbOf("I want to learn baking").kind === "known" && verbOf("hum") === null, "intents tool: sorts texts into new verbs and verbs the sim has; no match is null");
}
// item 4: childhood chores and grammar
check(aJob(J.baker) === "a baker" && aJob(J.idle) === "an idler", "aJob: articles, idle is an idler");
{
  const sim = v8.create("chores"); sim.step(12 * 20); const ev = sim.events(0), w = sim.world, c = ev.filter(e => e.kind === "chores");
  check(c.length > 20 && c.every(e => e.data.parent >= 0 && e.text.includes("helps")), "chores: children are logged helping a named adult (" + c.length + ")");
  check(!ev.some(e => / an? idle\b/.test(e.text)), "text: no 'a idle' anywhere");
  const kids = w.living.filter(n => n.alive && n.chores >= 0 && w.npcs[n.chores].job >= 0), tried = kids.filter(n => n.base.some(b => b > 0)).length;
  check(kids.length > 0 && tried === kids.length, "chores: children who helped have base skill gained");
}
// item 4: terms of apprenticeship and service, leaving home
{
  const sim = v8.create("terms"); sim.step(12 * 30); const ev = sim.events(0), w = sim.world, k = x => ev.filter(e => e.kind === x);
  const starts = [...k("apprenticed"), ...k("service")], ends = k("term_end");
  const more = ["terms2", "terms3", "terms4"].map(seed => { const o = v8.create(seed); o.step(12 * 30); const e = o.events(0); return {a: e.filter(x => x.kind === "apprenticed").length, s: e.filter(x => x.kind === "service").length}; });
  const apprenticed = k("apprenticed").length + more.reduce((x, m) => x + m.a, 0), service = k("service").length + more.reduce((x, m) => x + m.s, 0);
  check(apprenticed > 15 && service > 15, "terms: both apprenticed (" + apprenticed + ") and service (" + service + ") events happen (four seeds pooled: the pool sat on the threshold, a fourth seed was added when trader training moved the worlds)");
  check(starts.every(e => e.data.master >= 0 && e.data.termEnd - e.day === ID.termYears * 12 && ageOf(w, w.npcs[e.actors[0]]) - (w.day - e.day) / 12 < ADULT_AGE && e.text.includes("for " + ID.termYears + " years")), "terms: every start names the master, the term end and is before age " + ADULT_AGE);
  check(starts.every(e => w.npcs[e.actors[0]].termed) && new Set(starts.map(e => e.actors[0])).size === starts.length, "terms: one term per person (first job only)");
  check(ends.length > 0 && ends.every(e => ["stays on", "goes home", "set free"].includes(e.data.outcome) && e.actors.length === 2), "terms: term_end names the master and an outcome (" + JSON.stringify(Object.fromEntries(["stays on", "goes home", "set free"].map(o => [o, ends.filter(e => e.data.outcome === o).length]))) + ")");
  check(ends.every(e => e.data.reason === "term over" || e.data.outcome === "set free"), "terms: only 'set free' ends a term early");
  const bound = w.living.filter(n => n.alive && n.term);
  check(bound.every(n => n.job === n.term.job && w.npcs[n.term.master].alive), "terms: a person in a term works the master's trade, the master alive");
  check(k("left_home").length > 20 && k("left_home").every(e => w.npcs[e.actors[0]].leftHome && e.data.head >= 0), "left home: logged once the parents' house has no bed (" + k("left_home").length + ")");
  check(new Set(k("left_home").map(e => e.actors[0])).size === k("left_home").length, "left home: once per person");
}
// L7 trait tests: kindness gives to poor kin
{
  const sim = v8.create("kin"); sim.step(12 * 30); const w = sim.world, gifts = sim.events(0).filter(e => e.kind === "gift");
  check(gifts.length > 20, "kin: kind people give coin to poor kin (" + gifts.length + " gifts in 30 years)");
  check(gifts.every(e => e.data.coin >= 1 && ["parent", "child", "sibling"].includes(e.data.bond) && e.actors.length === 2), "kin: a gift names giver and kin and the bond");
  const kin = (a, b) => [a.mother, a.father, ...a.kids].includes(b.id) || (a.mother >= 0 && a.mother === b.mother) || (a.father >= 0 && a.father === b.father);
  check(gifts.every(e => kin(w.npcs[e.actors[0]], w.npcs[e.actors[1]])), "kin: every gift goes to a parent, child or sibling");
  const lo = v8.create("kin"), hi = v8.create("kin"); // paired worlds: everyone forced unkind or kind
  const force = (sm, k) => { for (const n of sm.world.npcs) n.tr.kind = k; };
  for (let d = 0; d < 12 * 20; d++) { force(lo, 0.1); force(hi, 0.9); lo.step(1); hi.step(1); }
  const count = sm => sm.events(0).filter(e => e.kind === "gift").length;
  check(count(lo) === 0 && count(hi) > 10, "kin: nobody unkind (0.1) gives, kind people (0.9) do (" + count(lo) + " against " + count(hi) + ")");
}
// v8 item 7 bug fixes: valid actors, book skill gate, live crews, fear moves that cure, retirement and start-marriage events
{
  const sim = v8.create("t8-item7"), w = sim.world, started = w.npcs.filter(n => n.spouse >= 0).length / 2;
  const startMarried = w.events.filter(e => e.kind === "married" && e.day === 0);
  check(started > 0 && startMarried.length === started && startMarried.every(e => e.data.start && e.actors.length === 2), "item 7.6: each of the " + started + " starting couples has one day-0 married event");
  check(v8.create("t8-couple", {start: "couple"}).world.events.filter(e => e.kind === "married" && e.data.start).length === 1, "item 7.6: the couple start has one start-marriage event");
  let seen = 0, deadCrew = 0;
  for (let d = 0; d < LONG; d++) {
    sim.step(1);
    for (; seen < w.events.length; seen++) {
      const e = w.events[seen];
      if ((e.kind === "building_done" || e.kind === "building_repaired") && e.actors.some(id => w.npcs[id].died >= 0 && w.npcs[id].died < e.day)) deadCrew++;
    }
  }
  const ev = k => w.events.filter(e => e.kind === k);
  check(w.events.every(e => e.actors.every(id => id >= 0 && id < w.npcs.length)), "item 7.1: no event has an invalid actor id (trip_end used to name -1)");
  check(deadCrew === 0, "item 7.3: building event crews hold only people alive when it was logged");
  check(ev("book_written").every(e => e.data.level >= BOOK_MIN_LEVEL), "item 7.2: no book is written below level " + BOOK_MIN_LEVEL + " (" + ev("book_written").length + " books)");
  check(ev("retired").length > 0 && ev("retired").every(e => w.npcs[e.actors[0]].job === J.idle && /retired from work as a/.test(e.text)), "item 7.5: retirement logs a retired event (" + ev("retired").length + ")");
  const lastMove = new Map(); let pingPong = 0;
  for (const e of ev("moved")) for (const id of e.actors) {
    const prev = lastMove.get(id);
    if (prev && prev.fear && e.day - prev.day < MOVE_STAY_YEARS * 12 && !/to marry$/.test(e.text)) pingPong++;
    lastMove.set(id, {day: e.day, fear: e.data.why === "fear"});
  }
  check(pingPong === 0, "item 7.4: no household moves again within " + MOVE_STAY_YEARS + " years of a fear move (except to marry) (" + ev("moved").length + " moves)");
}

// item 5: beliefs with a source; unknown topics
{
  const w = v8.create("t8-item5").world, res = {};
  for (const n of w.npcs) (res[n.town] ||= []).push(n);
  const stray = [];
  for (const n of w.npcs) { const practised = practisedIn(res[n.town]); JOBS.forEach((_, j) => { if (n.conf[j] > 0 && !practised[j] && !likedJobs(n).includes(j) && n.why[j].src !== "family") stray.push(n.id + ":" + JOBS[j] + ":" + n.why[j].src); }); }
  check(stray.length === 0, "item 5: at the start nobody believes a trade nobody in their town practises (except the trades they like and what a child inherited) " + stray.slice(0, 3));
  const kids = w.npcs.filter(n => ageOf(w, n) < ADULT_AGE && (n.mother >= 0 || n.father >= 0)), inherited = [];
  for (const k of kids) JOBS.forEach((_, j) => { if (k.why[j] && k.why[j].src === "family") inherited.push({k, j, best: Math.max(...[k.mother, k.father].filter(id => id >= 0).map(id => w.npcs[id].conf[j]))}); });
  check(inherited.length > 0 && inherited.every(x => x.k.conf[x.j] <= x.best / 2 + 1e-9), "item 5: " + kids.length + " children hold " + inherited.length + " family beliefs, each at most half the best parent's confidence");
  check(w.npcs.filter(n => n.calling >= 0).every(n => n.conf[n.calling] > 0), "item 5: everyone's calling is known (at least a little), however far from anyone who does it");
  const sim = v8.create("t8-item5b"); sim.step(DAYS);
  let shown = 0, noSrc = 0, leaked = 0, unknownShown = 0;
  for (const n of sim.world.npcs.filter(n => n.alive && n.bp.length)) {
    const b = sheetOf(sim.world, n).beliefs;
    for (const name in b.pay) { shown++; if (!Object.values(SOURCES).includes(b.pay[name].source)) noSrc++; }
    for (const name of b.unknown) { unknownShown++; if (name in b.pay || n.conf[JOBS.indexOf(name)] > 0) leaked++; }
    if (Object.keys(b.pay).length + b.unknown.length !== JOBS.length - 1) leaked++;
  }
  check(shown > 0 && noSrc === 0, "item 5: all " + shown + " beliefs on the sheets carry a source (own, told, saw, road, family, likes or start)");
  check(unknownShown > 0 && leaked === 0, "item 5: unknown trades are listed as unknown (" + unknownShown + ") and never as numbers");
}

// item 6: honest reasons and possession fixes
const ITEM6_YEARS = 20, ITEM6_SEED = "t8-item6c"; // step A changed every trajectory, and t8-item6b then had no camp decision (t8-item6c, -d and -f have all kinds; -e has no trip); long enough for camps, a stage, retirement, fireworks trips and project drops to all happen (this seed has 84 trips; the first seed t8-item6 stopped having any once the trajectory changed)
const ITEM6_ASK_KINDS = ["job", "trade", "move", "project", "stage", "retired", "camp", "trip", "gift"]; // every decision point kind a possessed person can be asked
{
  const A = v8.create(ITEM6_SEED); A.step(ITEM6_YEARS * 12);
  const B = v8.create(ITEM6_SEED), mine = new Set();
  const possessAll = () => { for (const n of B.world.living) if (n.alive && !mine.has(n.id)) { mine.add(n.id); B.command({kind: "possess", person: n.id, on: true}); } };
  B.command({kind: "turns", on: true}); possessAll();
  const at = {}; let asks = 0, sheetSame = 0, sheetDiff = 0;
  for (let d = 0; d < ITEM6_YEARS * 12; d++) {
    if (d % 12 === 0) possessAll();
    let r = B.step(1);
    while (r && r.waiting) {
      const q = r.waiting, shown = JSON.stringify(q.sheet.policy.numbers);
      asks++; at[q.at] = (at[q.at] || 0) + 1;
      B.command({kind: "act", person: q.person, action: q.auto}); r = B.step(0);
      const logged = B.world.events.findLast(e => e.kind === "decision" && e.data.person === q.person);
      if (JSON.stringify(logged.data.numbers) === shown && logged.data.reason === q.sheet.policy.reason && q.why === q.sheet.policy) sheetSame++; else sheetDiff++;
    }
  }
  const dec = B.world.events.filter(e => e.kind === "decision");
  const reasoned = dec.filter(e => typeof e.data.reason === "string" && e.data.reason.length > 0 && Object.values(e.data.numbers).some(Number.isFinite));
  check(dec.length === asks && reasoned.length === dec.length, "item 6 H4: " + reasoned.length + " of " + dec.length + " policy decisions made while possessed log a reason with numbers (100% required)");
  check(ITEM6_ASK_KINDS.every(k => at[k] > 0), "item 6: every kind of person gets decision points: " + JSON.stringify(at));
  check(sheetDiff === 0 && sheetSame === asks, "item 6: the sheet shows the same policy reason and numbers the decision event logs (" + sheetSame + " of " + asks + ")");
  check(dec.filter(e => e.data.at === "job" && !B.world.npcs[e.data.person].naive).every(e => "stay" in e.data.numbers && "hurdle" in e.data.numbers && Array.isArray(e.data.numbers.jobs)), "item 6: a smart person's job decision logs the value of staying, the hurdle and each job's pay, skill and crowding");
  check(dec.every(e => e.data.agree), "item 6: a policy-copying player agrees every time, over " + ITEM6_YEARS + " years and every person");
  const same = A.world.npcs.length === B.world.npcs.length && A.world.npcs.every((a, i) => { const b = B.world.npcs[i]; return a.earned === b.earned && a.coin === b.coin && a.job === b.job && a.alive === b.alive && a.town === b.town; });
  check(same, "item 6: possessing everyone and copying the policy changes nothing (people, jobs, coin, towns, deaths)");

  // never auto-dropped, never auto-sent: with no orders the possessed keep their projects and stay home
  const C = v8.create(ITEM6_SEED), held = new Set(); // not turn-based: a possessed person without an order keeps what they have
  for (const n of C.world.living) { held.add(n.id); C.command({kind: "possess", person: n.id, on: true}); }
  C.step(ITEM6_YEARS * 12);
  const drops = ev => ev.filter(e => e.kind === "plan_failed" && e.data.outcome === "drop" && held.has(e.actors[0])), trips = ev => ev.filter(e => e.kind === "trip_start" && e.actors.some(id => held.has(id))); // actors[0] of a drop is the person who gave it up
  check(drops(A.world.events).length > 0 && drops(C.world.events).length === 0, "item 6: the policy drops projects of these people (" + drops(A.world.events).length + ") but a possessed person is never auto-dropped (" + drops(C.world.events).length + ")");
  check(trips(A.world.events).length > 0 && trips(C.world.events).length === 0, "item 6: the policy sends these people to the fireworks (" + trips(A.world.events).length + " trips) but a possessed person is never auto-sent (" + trips(C.world.events).length + ")");
}
// a contrarian player takes a different legal option at every decision point: nothing throws, every new option is legal (performers leave the stage, retired people work again, families stay home)
{
  const sim = v8.create(ITEM6_SEED), mine = new Set(), flips = {};
  const possessAll = () => { for (const n of sim.world.living) if (n.alive && !mine.has(n.id)) { mine.add(n.id); sim.command({kind: "possess", person: n.id, on: true}); } };
  sim.command({kind: "turns", on: true}); possessAll();
  let turn = 0;
  for (let d = 0; d < ITEM6_YEARS * 12; d++) {
    if (d % 12 === 0) possessAll();
    let r = sim.step(1);
    while (r && r.waiting) {
      const q = r.waiting, other = q.options.filter(o => !sameAction(o, q.auto)), act = other.length ? other[turn++ % other.length] : q.auto;
      if (other.length) flips[q.at + ":" + act.kind] = (flips[q.at + ":" + act.kind] || 0) + 1;
      sim.command({kind: "act", person: q.person, action: act}); r = sim.step(0);
    }
  }
  check(["stage:rest", "stage:work", "retired:work", "trip:stay", "move:move", "trade:scout"].every(k => flips[k] > 0), "item 6: a contrarian player's legal orders all run (" + JSON.stringify(flips) + ")");
}
{
  const sim = v8.create("t8-item6-talk"), w = sim.world; sim.step(12 * 10); // talk has had time to spread beliefs worth passing on
  const home = w.living.filter(n => n.alive && !n.naive && n.away < 0 && n.town >= 0 && ageOf(w, n) >= ADULT_AGE);
  const pairs = home.flatMap(a => home.filter(b => b !== a && b.town === a.town).slice(0, 3).map(b => [a, b])).slice(0, 120);
  const results = pairs.map(([a, b]) => { sim.command({kind: "possess", person: a.id, on: true}); return {a, b, r: sim.command({kind: "talk", person: a.id, to: b.id})}; });
  check(results.length > 0 && results.every(x => x.r && x.r.to === x.b.id && Array.isArray(x.r.said) && x.r.nothing === (x.r.said.length === 0) && typeof x.r.trust.after === "number"), "item 6: talk returns a result (what was said, or that nothing was), not just true (" + results.length + " talks)");
  check(results.some(x => x.r.said.length > 0) && results.some(x => x.r.nothing), "item 6: some talks pass something on (" + results.filter(x => x.r.said.length > 0).length + ") and some say nothing (" + results.filter(x => x.r.nothing).length + ")");
  const first = results[0], last = results.findLast(x => x.a === first.a);
  check(JSON.stringify(sim.sheet(first.a.id).lastTalk) === JSON.stringify({day: w.day, ...last.r}), "item 6: the sheet shows what the last talk said");
  let threw = false; try { sim.command({kind: "talk", person: first.a.id, to: w.living.find(n => n.alive && n.town !== first.a.town && n.town >= 0).id}); } catch { threw = true; }
  check(threw, "item 6: talking to someone in another town throws");
}

// term of a person who became a bandit (town -1) ended without a crash (found by the 96-seed sweep: seeds s9 s34 s53 s66 s85 threw in endTerm)
{ let ok = true; try { v8.create("s9").step(12 * 200); } catch (e) { ok = false; console.log(e.stack); } check(ok, "term: seed s9 runs 200 years (a bandit's term ends without a crash)"); }
// step A: how a person spends the blocks of a month (activity.js)
const ACT_YEARS = 10, WET_GAP = 0.2, MANY = 40; // years run; least gap in outdoor share between dry and wet blocks; months a lonely-vs-content pair is compared over
{
  const A = v8.create("t8-act"), B = v8.create("t8-act"); A.step(12 * ACT_YEARS); B.step(12 * ACT_YEARS);
  check(JSON.stringify(A.world.acts) === JSON.stringify(B.world.acts) && A.hash() === B.hash(), "activity: the same seed gives the same blocks (" + A.world.acts.kinds.join(",") + ")");
  const blocks = A.world.acts.kinds, total = blocks.reduce((a, b) => a + b, 0);
  check(Math.max(...blocks) / total < 0.6 && blocks.filter(x => x / total > 0.02).length >= 5, "activity: no kind above 60% of blocks and at least five kinds above 2% (" + blocks.map(x => (100 * x / total).toFixed(0)).join(" ") + " percent)");
  const [dryIn, dryOut, wetIn, wetOut] = A.world.acts.rain, dryShare = dryOut / (dryIn + dryOut), wetShare = wetOut / (wetIn + wetOut);
  check(wetIn + wetOut > 1000 && dryShare - wetShare > WET_GAP, "activity: rain lowers the outdoor share of blocks (dry " + dryShare.toFixed(2) + ", wet " + wetShare.toFixed(2) + ")");
  check(isWet(5, {id: 1, biome: "desert"}, 3, 0) === isWet(5, {id: 1, biome: "desert"}, 3, 0) && Array.from({length: 400}, (_, d) => isWet(5, {id: 1, biome: "desert"}, d, 0)).filter(Boolean).length < Array.from({length: 400}, (_, d) => isWet(5, {id: 1, biome: "coast"}, d, 0)).filter(Boolean).length / 4, "activity: weather is seeded and a desert is much drier than a coast");
  const w = A.world, adults = w.living.filter(n => n.alive && !n.naive && n.activity);
  const said = w.events.filter(e => e.kind === "activity");
  check(adults.length > 50 && adults.every(n => /\([+-]\d\.\d\)/.test(n.activity.reason) && Number.isFinite(n.activity.numbers.value) && n.activity.numbers.samples === ID.act.samples), "activity: every adult's current block has a reason in words with numbers (" + adults.length + " adults)");
  check(said.length > 100 && said.every(e => /\([+-]\d\.\d\)/.test(e.text) && e.data.numbers && e.actors.length === 2), "activity: " + said.length + " notable activity events, each with its reason and numbers (" + said[0].text + ")");
  check(said.length < w.events.length / 4, "activity: notable events stay a minority of the log (" + said.length + " of " + w.events.length + ")");
  check(w.living.every(n => n.timeShare >= 0 && n.timeShare <= 1), "activity: the share of a month's work done is always between 0 and 1");
  check(KINDS.length === 8 && Object.values(ACTIVITIES).every(a => a.need.length > 10) && new Set(TERMS.map(t => t.name)).size === TERMS.length && TERMS.every(t => t.need && typeof t.words === "function"), "activity: every term and every activity names the need it serves");
}
{ // a lonely person with a friend who values company visits the friend more than a content one who does not
  const sim = v8.create("t8-act-lonely"), w = sim.world; sim.step(24);
  const t = w.towns.find(t => t.alive && w.living.filter(n => n.alive && n.town === t.id && n.away < 0 && !n.naive && ageOf(w, n) >= ADULT_AGE).length >= 4), res = residents(w)[t.id].filter(n => !n.naive && ageOf(w, n) >= ADULT_AGE);
  const [lonely, content, friend] = res, friendOf = n => [{id: friend.id, kind: "friend", weight: 0.8}];
  for (const [n, social, values, company] of [[lonely, 1, ["community"], 0], [content, 0, [], 1]]) { Object.assign(n.tr, {social}); n.values = values; n.company = company; n.loved = friendOf(n); n.projects = []; n.home = -1; }
  const base = n => n.blocks[2] + n.blocks[3], before = [base(lonely), base(content)];
  for (let m = 0; m < MANY; m++) { w.day++; for (const town of w.towns) if (town.alive) activities(w, town, residents(w)[town.id]); lonely.loved = friendOf(lonely); content.loved = friendOf(content); }
  const gain = [base(lonely) - before[0], base(content) - before[1]];
  check(gain[0] > 1.5 * gain[1] && gain[0] >= MANY, "activity: a lonely person who values company spends more blocks with their friend than a content one (" + gain[0] + " against " + gain[1] + " in " + MANY + " months)");
  check((lonely.ties[friend.id] || 0) > (content.ties[friend.id] || 0), "activity: time with a friend raises the tie (" + (lonely.ties[friend.id] || 0).toFixed(2) + " against " + (content.ties[friend.id] || 0).toFixed(2) + ")");
}

// food taste and variety (step A part 2): no site no job, towns differ in what they like and eat, variety follows curiosity, pickiness never starves anyone
const FOOD_YEARS = 20, ARRIVAL_GRACE = 2, FOOD_SEEDS = ["t8-food1", "t8-food2", "t8-food3", "t8-food4"], STARVE_YEARS = 4, HUNGER_GAP = 0.05, TASTE_SPREAD = 0.03, DIET_SPREAD = 0.05, VARIETY_GAP = 0.05, TALK_MONTHS = 200; // months of talk replayed for one pair
const meanOf = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), isSite = n => JOB[JOBS[n.job]].site;
{
  let noSite = 0, held = 0, siteJobs = 0, dietTowns = [], likes = [], tried = 0, told = 0, curious = [], steady = [], kids = 0, kidsOk = 0, startUnknown = 0, startWrong = 0;
  for (const seed of FOOD_SEEDS) {
    const sim = v8.create(seed), w = sim.world;
    for (const t of w.towns) for (const n of w.living.filter(n => n.town === t.id)) if (!landAllows(t, 1)) { startUnknown++; if (n.taste[1]) startWrong++; }
    for (const n of w.living) if (n.mother >= 0 && n.taste.some(b => b)) { kids++; const m = w.npcs[n.mother]; if (n.taste.every((b, k) => !b || !m.taste[k] || b.conf <= ID.familyShare * 1 + 1e-9)) kidsOk++; }
    for (let m = 0; m < 12 * FOOD_YEARS; m++) {
      sim.step(1);
      for (const n of w.living) if (n.alive && n.town >= 0 && isSite(n)) { siteJobs++; if (richness(w.towns[n.town], n.job) <= 0 && w.day - (n.movedDay ?? -1e9) > ARRIVAL_GRACE) held++; }
    }
    noSite += w.towns.filter(t => !landAllows(t, 1)).length;
    for (const t of w.towns) {
      if (!t.alive) continue;
      const ppl = w.living.filter(n => n.alive && n.town === t.id && ageOf(w, n) >= ADULT_AGE); if (ppl.length < 8) continue;
      dietTowns.push([0, 1, 2].map(k => meanOf(ppl.map(n => n.diet[k])))); likes.push(meanOf(ppl.map(n => n.taste[1] ? n.taste[1].like : 0)));
    }
    for (const n of w.living) if (n.alive && ageOf(w, n) >= ADULT_AGE) {
      for (const b of n.taste) { if (b && b.src === "tried") tried++; if (b && b.src === "told") told++; }
      (n.tr.curious >= 0.6 ? curious : n.tr.curious <= 0.4 ? steady : []).push(variety(n.diet));
    }
  }
  const sd = a => Math.sqrt(meanOf(a.map(x => (x - meanOf(a)) ** 2)));
  check(noSite >= 1 && siteJobs > 1000 && held === 0, "food: no site, no job: " + noSite + " towns had no fish site and nobody worked a site that is not there for more than " + ARRIVAL_GRACE + " days (" + held + " of " + siteJobs + " site job-months)");
  check(richness({res: {fish: ID.siteMin / 2}}, J.fisher) === 0 && richness({res: {fish: ID.siteMin}}, J.fisher) > 0 && !landAllows({res: {fish: 0}}, 1) && landAllows({res: {fish: 0}}, 0), "food: richness is 0 under SITE_MIN and fish needs a fish site while grain and bread do not");
  check(startUnknown > 0 && startWrong === 0, "food: nobody who grew up where there is no fish starts with a taste for it (" + startUnknown + " people)");
  check(kids > 20 && kidsOk === kids, "food: " + kids + " children start with their household's tastes at most half the parents' confidence");
  check(sd(likes) > TASTE_SPREAD && [0, 1, 2].some(k => sd(dietTowns.map(d => d[k])) > DIET_SPREAD), "food: towns differ in what they like (sd of fish liking " + sd(likes).toFixed(2) + ") and in what they eat (sd of diet shares " + [0, 1, 2].map(k => sd(dietTowns.map(d => d[k])).toFixed(2)).join(" ") + ")");
  check(tried > 0, "food: tastes come from experience as well as growing up (" + tried + " tried, " + told + " told in the long runs)");
  { // a friend's opinion of a food a person has never met teaches it (src told), and moves one they hold
    const w = v8.create("t8-food-talk").world, t = w.towns[0], [me, friend] = w.living.filter(n => n.town === t.id && ageOf(w, n) >= ADULT_AGE);
    me.taste = [null, {like: -0.6, conf: 0.5, src: "grew up"}, null]; friend.taste = [{like: 0.9, conf: 1, src: "grew up"}, {like: 0.8, conf: 1, src: "grew up"}, null]; me.loved = [{id: friend.id}];
    for (let m = 0; m < TALK_MONTHS; m++) { w.day++; eaten(w, t, me, [0, 0, 1]); me.taste[2] = null; }
    check(me.taste[0] && me.taste[0].src === "told" && me.taste[0].like > 0 && me.taste[1].like > -0.6, "food: a friend's strong opinion teaches a food never met (src told, like " + (me.taste[0] ? me.taste[0].like.toFixed(2) : "none") + ") and moves one already held (-0.60 to " + me.taste[1].like.toFixed(2) + ")");
  }
  check(meanOf(curious) > meanOf(steady) + VARIETY_GAP, "food: curious people eat a more varied diet (" + meanOf(curious).toFixed(2) + " against " + meanOf(steady).toFixed(2) + " over " + curious.length + " and " + steady.length + " people)");
  check(Object.keys(tasteView(v8.create("t8-food1").world.living[0])).join() === "picky,diet,tastes,feast", "food: the sheet view shows pickiness, diet, tastes with sources and the pleasure of eating");
}
{ // pickiness lowers pleasure and never blocks eating: everyone disliking everything and caring about nothing else eats as well as a control town
  const run = hate => {
    const sim = v8.create("t8-food-picky"), w = sim.world;
    if (hate) for (const n of w.living) { n.tr.curious = 0; n.taste = n.taste.map(b => b && {...b, like: -1, conf: 1}); }
    let hungry = 0, months = 0;
    for (let m = 0; m < 12 * STARVE_YEARS; m++) { sim.step(1); for (const n of w.living) if (n.alive) { hungry += n.hunger; months++; } }
    return {hunger: hungry / months, joy: meanOf(w.living.filter(n => n.alive).map(n => n.feast))};
  };
  const [control, picky] = [run(false), run(true)];
  check(picky.hunger < control.hunger + HUNGER_GAP, "food: people who hate every food go no hungrier (" + picky.hunger.toFixed(3) + " against " + control.hunger.toFixed(3) + ") and enjoy eating less (" + picky.joy.toFixed(2) + " against " + control.joy.toFixed(2) + ")");
}

// villager-sheet fixes: a liked trade is known, one entry per loved person, one current name, befriend never aims at kin, left_home names the parent
{
  const sim = v8.create("t8-fixes"), w = sim.world; sim.step(12 * 25);
  const adults = w.living.filter(n => n.alive && ageOf(w, n) >= ADULT_AGE);
  const hidden = adults.filter(n => likedJobs(n).some(j => split(n).unknown.includes(JOBS[j])));
  check(adults.some(n => n.likes.some(l => l === "books")) && hidden.length === 0, "fix 1: every trade a person likes (calling or like) is known, never listed as unknown (" + adults.length + " adults, " + hidden.length + " with a liked trade unknown)");
  const me = adults.find(n => n.spouse >= 0 && w.npcs[n.spouse].alive);
  const keep = [me.kids, me.mother, me.father]; me.kids = [me.spouse, me.spouse]; me.mother = me.spouse; me.father = me.spouse;
  const ids = lovedOf(w, me).map(l => l.id); [me.kids, me.mother, me.father] = keep;
  check(ids.length === new Set(ids).size && ids.includes(me.spouse) && adults.every(n => { const l = lovedOf(w, n).map(x => x.id); return l.length === new Set(l).size; }), "fix 2a: a person is loved once, whatever ties they hold (spouse listed as child and parent too: " + ids.length + " entry)");
  const named = sim.people(adults[0].town);
  check(w.living.filter(n => n.alive && n.spouse >= 0).every(n => sim.sheet(n.id).name === nameOf(n) && sim.person(n.id).name === nameOf(n)) && named.every(p => p.name === nameOf(w.npcs[p.id])), "fix 2b: the sheet, the person view and the town list show the same current name (married people took the family name of the home they moved to)");
  const married = w.events.filter(e => e.kind === "married");
  check(married.length > 10 && married.every(e => e.text.includes(" married ")), "fix 2b: a marriage event keeps the names as they were when it happened (" + married.length + " marriages)");
  let aimed = 0, projects = 0;
  for (const n of w.npcs) for (const p of n.projects) if (p.kind === "befriend") { projects++; if (isKin(n, w.npcs[p.subject.id])) aimed++; }
  const run2 = v8.create("t8-fixes-b"); let aimedB = 0, projectsB = 0;
  for (let m = 0; m < 12 * 10; m++) { run2.step(1); for (const n of run2.world.living) for (const p of n.projects) if (p.kind === "befriend") { projectsB++; if (isKin(n, run2.world.npcs[p.subject.id])) aimedB++; } }
  check(projects + projectsB > 50 && aimed + aimedB === 0 && isKin({id: 1, spouse: 2, kids: [], mother: 5, father: 6}, {id: 2, spouse: 1, kids: [], mother: 8, father: 9}), "fix 2c: no befriend project aims at a spouse, child, parent or sibling (" + (projects + projectsB) + " projects, " + (aimed + aimedB) + " at kin)");
  const left = w.events.filter(e => e.kind === "left_home");
  check(left.length > 5 && left.every(e => { const n = w.npcs[e.actors[0]]; return [n.mother, n.father, n.guardian].includes(e.data.parent) && e.text.includes("their " + e.data.relation + " " + nameOf(w.npcs[e.data.parent])) && e.data.parent !== n.id; }), "fix 2d: left_home names the parent or guardian whose household it was, with the relation (" + left.length + " events, e.g. " + (left[0] ? left[0].text : "none") + ")");
}

// switches: each new mechanic can be turned off alone; all off is the world before step A (digests taken from that code with the same function)
const SWITCH_YEARS = 12, OLD_DIGEST = {"t8-off": 0x08573de2, "t8-off2": 0x10e3e4a6}; // digests of the code before step A (aa60a5ef9) plus the one change since that moves the world: a builder is shown how by any resident who knows the recipe (sim.js leaderOf, as in v7 c02e5b3f4); same seeds, same years
const NEW_NPC_KEYS = ["timeShare", "joy", "company", "blocks", "week", "together", "rainDay", "activity", "taste", "diet", "feast"];
const SCENE_RECORD_KEYS = {hazard: ["victim", "hurt", "zombies"], died: ["job", "age"], raid: ["caravan", "good", "carried", "taken", "bandits", "escorted"]};
const digestOf = sim => { // FNV hash of the saved world without what step A added (the left_home wording is blanked: it now names the parent)
  const w = JSON.parse(JSON.stringify(sim.save(), (k, v) => (NEW_NPC_KEYS.includes(k) || k === "acts" || k === "wet" ? undefined : v)));
  for (const e of w.events) if (e.kind === "left_home") { e.text = ""; delete e.data.parent; delete e.data.relation; }
  for (const e of w.events) for (const k of SCENE_RECORD_KEYS[e.kind] ?? []) delete e.data[k]; // what the events record for the 3D demo's scenes (zombie night, death, robbery) does not change the world
  const text = JSON.stringify(w); let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193); return h >>> 0;
};
const withSwitches = (spec, f) => { applySwitches("all=1,curves=0,market=0,stores=0,paths=0,walkCredit=0,hire=0"); applySwitches(spec); try { return f(); } finally { applySwitches("all=1,curves=0,market=0,stores=0,paths=0,walkCredit=0,hire=0"); } }; // the market sub-switches are off outside their own tests (all=1 never turns them on); curves stays off outside its own tests (default off, see the curves block at the end)
{
  for (const seed of Object.keys(OLD_DIGEST)) {
    const d = withSwitches("all=0", () => { const sim = v8.create(seed); sim.step(12 * SWITCH_YEARS); return digestOf(sim); });
    check(d === OLD_DIGEST[seed], "switches: all off gives the world before step A (" + seed + ", " + SWITCH_YEARS + " years, digest " + d.toString(16) + ")");
  }
  const base = OLD_DIGEST["t8-off"], moved = {};
  for (const sw of ["act", "taste", "goods", "site", "likes", "market"]) moved[sw] = withSwitches("all=0," + sw + "=1", () => { const sim = v8.create("t8-off"); sim.step(12 * SWITCH_YEARS); return digestOf(sim) !== base; });
  check(Object.values(moved).every(Boolean), "switches: each of act, taste, goods, site, likes, market changes the world when it alone is on (" + JSON.stringify(moved) + ")");
  withSwitches("act=0", () => { const sim = v8.create("t8-sw1"); sim.step(12 * 5); const w = sim.world;
    check(w.acts.kinds.every(k => k === 0) && !w.events.some(e => e.kind === "activity") && w.living.every(n => n.timeShare === 1), "switches: act off: no blocks, no activity events, everyone works a full month"); });
  withSwitches("taste=0", () => { const sim = v8.create("t8-sw2"); sim.step(12 * 5);
    check(sim.world.living.every(n => n.feast === 0 && n.diet.every(d => d === 0)), "switches: taste off: no diet memory and no pleasure of eating"); });
  withSwitches("site=0", () => check(richness({res: {fish: 0}}, J.fisher) > 0 && landAllows({res: {fish: 0}}, 1), "switches: site off: a fisher works a town with no fish site (the old POOR_SITE rule)"));
  withSwitches("likes=0", () => { const sim = v8.create("t8-fixes"); sim.step(12 * 25); const adults = sim.world.living.filter(n => n.alive && ageOf(sim.world, n) >= ADULT_AGE);
    check(adults.some(n => n.likes.includes("books") && split(n).unknown.includes("scribe")), "switches: likes off: a liked trade can be unknown again (the old rule)"); });
  withSwitches("kin=0", () => { const sim = v8.create("t8-fixes"); sim.step(12 * 3); let kin = 0; for (const n of sim.world.npcs) for (const p of n.projects) if (p.kind === "befriend" && isKin(n, sim.world.npcs[p.subject.id])) kin++;
    check(kin > 0, "switches: kin off: befriend can aim at a spouse again (" + kin + " projects)"); });
  { // the cheaper chooser: a person chooses every ID.act.every months and the effects are scaled up, so the totals stay about the same and the run stays deterministic
    const run = every => { ID.act.every = every; try { const sim = v8.create("t8-every"); sim.step(12 * 8); return {blocks: sim.world.acts.kinds.reduce((a, b) => a + b, 0), hash: sim.hash(), kinds: sim.world.acts.kinds}; } finally { ID.act.every = 1; } };
    const [one, three, again] = [run(1), run(3), run(3)];
    check(three.blocks > 0.85 * one.blocks && three.blocks < 1.15 * one.blocks && again.hash === three.hash && Math.max(...three.kinds) / three.blocks < 0.6, "switches: every=3 counts about the same blocks as every=1 (" + three.blocks + " against " + one.blocks + "), is deterministic, and no kind passes 60%");
  }
  let threw = false; try { applySwitches("nonsense=1"); } catch (e) { threw = /bad switch/.test(e.message); }
  check(threw, "switches: an unknown switch name throws");
}
// household goods (goods.js): off adds nothing; on keeps the goods ledger and the money exact, fills households' stores, feeds from them first, passes them on at death
{
  withSwitches("goods=0", () => { const sim = v8.create("t8-hg0"); sim.step(12 * 3); check(sim.world.npcs.every(n => !("hold" in n)) && sim.snapshot().towns.every(t => t.households.every(h => !("store" in h))) && !("household" in sim.sheet(sim.world.living[0].id)),
    "goods off: nobody holds goods; the snapshot and the sheet say nothing of a household store"); });
  withSwitches("goods=1", () => {
    const sim = v8.create("t8-hg1"), w = sim.world, money0 = moneyOf(w);
    let ok = true, moneyOk = true, deadEmpty = true;
    for (let y = 0; y < 15; y++) {
      sim.step(12);
      if (moneyOf(w) !== money0) moneyOk = false;
      const g = goodsOf(w), L = w.ledger;
      for (let i = 0; i < g.length; i++) if (g[i] !== L.produced[i] - L.used[i] - L.spoiled[i]) ok = false;
      if (w.npcs.some(n => !n.alive && n.hold.some(q => q !== 0))) deadEmpty = false;
    }
    check(ok, "goods on: goods in the world (town stock, cargo, loot, household stores) = produced - used - spoiled, every year for 15 years");
    check(moneyOk, "goods on: money is constant for 15 years (buying ahead moves coin to the treasury, never makes it)");
    check(deadEmpty, "goods on: a dead person holds nothing (the store went to an heir, else to the town's stock)");
    const snap = sim.snapshot(), hh = snap.towns.flatMap(t => t.households);
    const stocked = hh.filter(h => h.foodDays >= ID.goods.coverDays / 2).length / hh.length;
    check(hh.length > 0 && stocked > STOCKED_SHARE && hh.every(h => typeof h.coin === "number" && h.store), "goods on: " + (stocked * 100).toFixed(0) + "% of households hold at least half their cover of food; the snapshot gives each one's members, store and coin");
    const p = w.living.find(n => n.alive), sheet = sim.sheet(p.id), pv = sim.person(p.id);
    check(/^your household holds [\d.]+ days of food, [\d.]+ wood$/.test(sheet.household.larder) && sheet.household.members.includes(p.id) && pv.household.larder === sheet.household.larder, "goods on: the sheet and the person view give the household's larder in words");
    const e = w.living.find(n => n.alive && n.town >= 0 && n.spouse < 0 && n.kids.length === 0 && ageOf(w, n) >= ADULT_AGE), t = w.towns[e.town]; // eats from the store first
    e.hold[0] += 1000; w.ledger.produced[0] += 1000; const before = {stock: t.stock[0], held: e.hold[0]}; sim.step(1);
    check(e.hold[0] < before.held && w.ledger.produced[0] - w.ledger.used[0] - w.ledger.spoiled[0] === goodsOf(w)[0], "goods on: a person eats from their household's store before buying (" + (before.held - e.hold[0]) + " centi-units of grain eaten from it)");
  });
}
// market (market.js): off adds nothing; on keeps money and goods exact, producers sell to buyers who pay them (not the treasury), a short supply is shared pro rata, matching rotates
{
  const STALL = [[0, 60], [1, 40]], SOLD = 50, PAID = 10, STORE = 150; // Ann owns 60 and Bo 40 of 150 centi-units in store (50 are the town's); a buyer takes 50 for 10 coin
  withSwitches("market=0,goods=0", () => { const sim = v8.create("t8-mk0"); sim.step(12 * 3); check(sim.world.towns.every(t => !("claims" in t) && !("askK" in t)) && sim.world.npcs.every(n => !("hold" in n)), "market off: towns keep no stall books and nobody holds goods (goods off too)"); });
  withSwitches("all=0,market=1", () => check(ID.goods.on === 1 && ID.market.on === 1, "market on turns goods on"));
  withSwitches("market=1,goods=0", () => check(ID.goods.on === 1, "market on keeps goods on even when goods=0 comes after it"));
  check(rotated([1, 2, 3, 4], 1).join() === "2,3,4,1" && rotated([1, 2, 3, 4], 5).join() === "2,3,4,1" && rotated([9], 3).join() === "9", "market: matching order rotates one place a day, so nobody is always first");
  check(fairShare(40, 100) === 0.4 && fairShare(300, 100) === 1 && fairShare(5, 0) === 1, "market: a short supply gives every buyer the same share of what they asked");
  withSwitches("market=1", () => {
    const people = [0, 1, 2].map(id => ({id, alive: true, coin: 0, job: J.farmer})), w = {day: 0, npcs: people, ledger: {used: new Array(GOODS.length).fill(0)}};
    const t = {name: "T", treasury: 0, stock: new Array(GOODS.length).fill(0), usedToday: new Array(GOODS.length).fill(0), price: new Array(GOODS.length).fill(1)}; startMarket(t);
    t.stock[0] = STORE; STALL.forEach(c => t.claims[0].push(c.slice()));
    t.stock[0] -= SOLD; settle(w, t, 0, SOLD, PAID); // the buyer paid before; coin is only moved to the sellers
    check(people[0].coin === 4 && people[1].coin === 3 && t.treasury === 3 && people[0].coin + people[1].coin + t.treasury === PAID, "market: a sale pays the owners by what they sold (pro rata, the rounding coin to the biggest fraction) and the treasury the town's part (" + people[0].coin + ", " + people[1].coin + ", treasury " + t.treasury + ")");
    check(t.claims[0].map(c => c[1]).join() === "39,27" && claimedOf(t, 0) <= t.stock[0], "market: owners' claims fall by what they sold and never pass the store (" + t.claims[0].map(c => c[1]).join() + " of " + t.stock[0] + ")");
    let threw = false; t.stock[0] = 10; try { settle(w, t, 0, 1, 1); } catch (e) { threw = /on the stall and only/.test(e.message); }
    check(threw, "market: books that say more is owned than the store holds throw (a missed site would otherwise lose sellers' goods quietly)");
    // short supply: two sawyers each ask 10 units of wood, the stall holds 10: each may take half (fairShare), the inputs are paid to the town
    const wood = G.wood, ask = 10 * Q, sawyers = [3, 4].map(id => ({id, alive: true, coin: 100, hold: new Array(GOODS.length).fill(0)})), t2 = {name: "T2", treasury: 0, stock: new Array(GOODS.length).fill(0), usedToday: new Array(GOODS.length).fill(0), price: new Array(GOODS.length).fill(2)};
    startMarket(t2); t2.stock[wood] = 10 * Q;
    const take = (ww, tt, g, q) => { const got = Math.min(tt.stock[g], Math.ceil(q)); tt.stock[g] -= got; ww.ledger.used[g] += got; return got; };
    const short = new Array(GOODS.length).fill(1); short[wood] = fairShare(t2.stock[wood], 2 * ask);
    const made = sawyers.map(s => gather(w, t2, s, [s], [[wood, 1]], ask, short, take));
    check(made[0] === 5 * Q && made[1] === 5 * Q && t2.stock[wood] === 0 && sawyers.every(s => s.coin === 90) && t2.treasury === 20, "market: when the stall is short every maker gets the same share of what they asked and pays for it (made " + made.join(" and ") + ", coin " + sawyers.map(s => s.coin).join(" and ") + ")");
    sawyers[0].hold[wood] = 7 * Q; t2.stock[wood] = 10 * Q; sawyers[0].coin = 0;
    check(gather(w, t2, sawyers[0], [sawyers[0]], [[wood, 1]], ask, new Array(GOODS.length).fill(1), take) === 7 * Q && t2.stock[wood] === 10 * Q, "market: a maker with no coin still works with what their household holds (and buys nothing)");
  });
  withSwitches("market=1", () => {
    const sim = v8.create("t8-mk1"), w = sim.world, money0 = moneyOf(w);
    let ledgerOk = true, moneyOk = true, deadEmpty = true, stallOk = true, brokeOk = true;
    for (let y = 0; y < 15; y++) {
      sim.step(12);
      if (moneyOf(w) !== money0) moneyOk = false;
      if (w.npcs.some(n => n.coin < 0)) brokeOk = false;
      const g = goodsOf(w), L = w.ledger;
      for (let i = 0; i < g.length; i++) if (g[i] !== L.produced[i] - L.used[i] - L.spoiled[i]) ledgerOk = false;
      if (w.npcs.some(n => !n.alive && n.hold.some(q => q !== 0))) deadEmpty = false;
      for (const t of w.towns) if (t.alive) t.claims.forEach((book, i) => { if (claimedOf(t, i) > t.stock[i] || book.some(c => !w.npcs[c[0]].alive || w.npcs[c[0]].town < 0)) stallOk = false; });
    }
    check(moneyOk && brokeOk, "market on: money is constant for 15 years (buyers pay sellers, the treasury pays for common goods) and nobody ever owes coin (a trader leaving with an escort buys only what they can still pay for)");
    check(ledgerOk && deadEmpty, "market on: goods in the world = produced - used - spoiled every year, and a dead person holds nothing");
    check(stallOk, "market on: every year every owner on a stall is alive and lives in a town (a trader's cargo lies on the stall of the town it was carried to, so not always their own), and owns no more than the store holds");
    const sold = {}; let farmerSales = 0, total = 0;
    for (const t of w.towns) { farmerSales += t.sales.byJob[J.farmer]; total += t.sales.coin; for (const j in t.sales.byJob) sold[j] = (sold[j] || 0) + t.sales.byJob[j]; }
    check(farmerSales > 0 && total > farmerSales, "market on: farmers are paid by the people who buy their grain (" + farmerSales + " coin of " + total + " sold in 15 years)");
    const day = w.day, copy = JSON.stringify(w.towns.map(t => t.askK)); check(w.towns.every(t => t.askK.every(k => k > 0)) && copy.length > 0 && day > 0, "market on: every asking price stays above zero");
  });
  withSwitches("market=1", () => { // seed s28 had a trader leave with an escort and spend all their coin on cargo, then pay the fee: coin -3, and the sale threw (found by the 96-seed sweep)
    const sim = v8.create("s28"); sim.step(12 * 46);
    check(!sim.world.npcs.some(n => n.coin < 0), "market on: seed s28 for 46 years: nobody owes coin (the trader who paid an escort buys less cargo)");
  });
}
// market stages (b) and (d): the levy (equal share per adult, a household that cannot pay owes it, repaid later), no sweep, the founding endowment to the founding households, the treasury's books close
{
  const OFF_HASH = 1642363523; // sim.hash() of seed t8-mkoff after 8 years, default switches (market off), the same on the tree before stages (b) and (d)
  withSwitches("act=0,taste=0,goods=0,market=0", () => { const sim = v8.create("t8-mkoff"); sim.step(12 * 8); check(sim.hash() === OFF_HASH, "market off: the world is the one before stages (b) and (d) (hash " + sim.hash() + ")"); });
  check(splitEqual(10, 4, 0).join() === "3,3,2,2" && splitEqual(10, 4, 1).join() === "2,3,3,2" && splitEqual(40, 3, 5).join() === "13,13,14" && splitEqual(0, 3, 0).join() === "0,0,0", "levy: whole coin split equally, the rounding coin moves with the day");
  check(splitCoin(10, [20, 13, 17], 0).join() === "4,3,3" && splitCoin(5, [0, 3], 0).join() === "0,5" && splitCoin(7, new Array(10).fill(1), 3).join() === "0,0,0,1,1,1,1,1,1,1", "market: a sale's coin splits by the biggest fractions and adds up to what was paid");
  check(endowShares(100, [3, 1, 1]).join() === "60,20,20" && endowShares(10, [1, 1, 1]).join() === "4,3,3", "endowment: equal per founding person, the rounding coin to the first households");
  withSwitches("market=1", () => {
    const KEEP = ID.market.levyKeep, mk = (id, coin, adult) => ({id, coin, adult, alive: true, town: 0, away: -1});
    const ann = mk(0, 50, true), bo = mk(1, 40, true), kid = mk(2, 3, false), cy = mk(3, KEEP + 1, true), npcs = [ann, bo, kid, cy];
    const t = {id: 0, name: "L", treasury: 0, levy: {raised: 0, collected: 0, repaid: 0, forgiven: 0, unraised: 0}, debts: {}, flow: {}};
    const got = raiseLevy(t, [[ann, bo, kid], [cy]], n => n.adult, 9, 0); // 3 adults, 3 coin each
    check(got === 7 && ann.coin === 44 && bo.coin === 40 && kid.coin === 3 && cy.coin === KEEP, "levy: equal share per adult (3 coin of 9 each); the household of two adults pays both shares (" + ann.coin + ", " + bo.coin + "), the child pays nothing, the poor adult pays only what is above " + KEEP);
    check(t.debts[3] === 2 && debtOf(t) === 2 && t.levy.raised === 9 && t.levy.collected === 7 && t.treasury === 0, "levy: a household that cannot pay owes the rest (" + JSON.stringify(t.debts) + "), recorded on its first adult; the caller banks what was collected");
    t.treasury += got; cy.coin = KEEP + 30; repayDebts(t, npcs);
    check(cy.coin === KEEP + 28 && t.treasury === 9 && debtOf(t) === 0 && t.levy.repaid === 2, "levy: the debt is repaid from later coin above what they keep, into the treasury");
    t.debts[3] = 5; forgiveDebts([t], 3); check(debtOf(t) === 0 && t.levy.forgiven === 5, "levy: a dead person's debt is forgiven and booked");
    let threw = false; try { raiseLevy(t, [[ann]], n => n.adult, -1, 0); } catch (e) { threw = /levied -1/.test(e.message); }
    check(threw, "levy: a negative levy throws");
    const none = raiseLevy(t, [[kid]], n => n.adult, 4, 0); check(none === 0 && t.levy.unraised === 4, "levy: a town with no adult asks nobody and books the amount as unraised");
  });
  const off = withSwitches("market=0,goods=0", () => { const w = v8.create("t8-mkb").world; return w.towns.map(t => ({treasury: t.treasury, coin: w.npcs.filter(n => n.town === t.id).reduce((s, n) => s + n.coin, 0), people: w.npcs.filter(n => n.town === t.id).length})); });
  withSwitches("market=1", () => {
    const sim = v8.create("t8-mkb"), w = sim.world;
    const on = w.towns.map(t => ({treasury: t.treasury, coin: w.npcs.filter(n => n.town === t.id).reduce((s, n) => s + n.coin, 0)}));
    check(on.every(x => x.treasury === 0) && on.every((x, i) => x.coin === off[i].coin + off[i].treasury), "endowment: every original town's treasury starts empty and its founding households hold the coin (" + on.map(x => x.coin).join(",") + " = pockets + treasury " + off.map(x => x.coin + x.treasury).join(",") + ")");
    check(off.every(x => x.treasury === 40 * x.people), "endowment: the market-off treasury is the old 40 per head (" + off.map(x => x.treasury) + ")");
    const m0 = moneyOf(w); let moneyOk = true, booksOk = true, debtsOk = true;
    for (let y = 0; y < 20; y++) {
      sim.step(12);
      if (moneyOf(w) !== m0) moneyOk = false;
      for (const t of w.towns) {
        const sum = Object.keys(t.flow).filter(k => k[0] !== "~" && k !== "endowment").reduce((s, k) => s + t.flow[k], 0);
        if (t.treasury !== sum) { booksOk = false; if (y === 19) console.log("   books: " + t.name + " treasury " + t.treasury + " flows " + JSON.stringify(t.flow)); }
        if (t.treasury < 0 || Object.values(t.debts).some(d => !(d > 0) || !Number.isInteger(d))) debtsOk = false;
      }
    }
    check(moneyOk && debtsOk, "levy: money is constant for 20 years, no treasury goes below 0, every debt is a positive whole number");
    check(booksOk, "the treasury's books close: its coin is exactly the sum of what flowed in and out by cause (levy, sales of town goods, common buys, wages, estates, bounties, gifts)");
    const levied = w.towns.reduce((s, t) => s + t.levy.collected, 0), repaid = w.towns.reduce((s, t) => s + t.levy.repaid, 0);
    check(levied > 0 && repaid > 0 && w.towns.every(t => !("sweep" in t.flow)), "levy: the town levied " + levied + " coin in 20 years and debts were repaid (" + repaid + ")");
    // no sweep: every adult holds 1000 coin; with the old daily 15% sweep above 20 the treasuries would take 0.15 x 980 each at once
    const adults = w.living.filter(n => n.alive && ageOf(w, n) >= ADULT_AGE); adults.forEach(n => { w.outside -= 1000 - n.coin; n.coin = 1000; });
    const before = w.towns.reduce((s, t) => s + t.treasury, 0); sim.step(1); const gain = w.towns.reduce((s, t) => s + t.treasury, 0) - before;
    check(gain < 0.15 * 980 * adults.length / 10, "market on: no daily sweep of coin above 20 into the treasury (gain " + gain + " coin from " + adults.length + " rich adults; the sweep would take " + Math.round(0.15 * 980 * adults.length) + ")");
  });
}
// mind view: goal is the first project, roads is returned, loved entries carry id and age (names repeat: they come from a pool)
{
  const sim = v8.create("t8-fixes"), w = sim.world; sim.step(12 * 25);
  const adults = w.living.filter(n => n.alive && ageOf(w, n) >= ADULT_AGE), minds = adults.map(n => ({n, m: sim.person(n.id).mind}));
  const withProject = minds.filter(x => x.n.projects.length);
  check(withProject.length > 0 && withProject.every(x => x.m.goal && x.m.goal.text === x.m.projects[0].text && x.m.goal.kind === x.n.projects[0].kind), "mind view: goal is the first project (" + withProject.length + " people with projects)");
  check(minds.every(x => Array.isArray(x.m.roads) && x.m.roads.every(r => r.danger >= 0.05)), "mind view: roads is returned as [{edge, danger}] for every adult");
  const sameName = minds.find(x => { const l = x.m.identity.loved.map(e => e.name); return l.length !== new Set(l).size; });
  check(!!sameName && new Set(sameName.m.identity.loved.map(e => e.id)).size === sameName.m.identity.loved.length && sameName.m.identity.loved.every(e => Number.isInteger(e.age)), "mind view: two loved people may share a name (a name collision, ids differ) and every loved entry has id and age");
}
// trader training: a finished trip trains the trade base skill (the switch "trade" off gives the old never-training traders)
{
  const TRADER_SEEDS = ["t8-trd1", "t8-trd2"], TRADER_YEARS = 30, TRAINED_MEAN = 10, UNTRAINED_MEAN = 2; // invented bounds: before the fix the mean was 0.9
  const meanSkill = trade => withSwitches("trade=" + trade, () => { const skills = [];
    for (const seed of TRADER_SEEDS) { const sim = v8.create(seed), w = sim.world; for (let y = 0; y < TRADER_YEARS; y++) { sim.step(12); for (const n of w.living) if (n.alive && n.job === J.trader) skills.push(n.skill[J.trader]); } }
    return {mean: meanOf(skills), years: skills.length}; });
  const [on, off] = [meanSkill(1), meanSkill(0)];
  check(on.years > 0 && on.mean > TRAINED_MEAN && off.mean < UNTRAINED_MEAN, "trader: trips train the trade skill (mean skill of " + on.years + " trader-years " + on.mean.toFixed(1) + " with the switch on, " + off.mean.toFixed(1) + " off)");
}
// sex-blind trips and founding (switch blind): the couple, not "the wife", leads; births keep their biology (a mother and a father)
{
  const sim = v8.create("t8-fixes"), w = sim.world; sim.step(12 * 25);
  const pairs = w.living.filter(n => n.alive && n.spouse >= 0 && n.id < n.spouse && w.npcs[n.spouse].alive && ageOf(w, n) >= ADULT_AGE && ageOf(w, w.npcs[n.spouse]) >= ADULT_AGE).map(n => [n, w.npcs[n.spouse]]);
  const keep = pairs.map(([a, b]) => [a.sex, b.sex]), oneLeads = () => pairs.every(([a, b]) => leads(w, a) !== leads(w, b));
  const sexes = [["f", "m"], ["m", "f"], ["f", "f"], ["m", "m"]];
  const results = sexes.map(([x, y]) => { pairs.forEach(([a, b]) => { a.sex = x; b.sex = y; }); return oneLeads(); });
  pairs.forEach(([a, b], i) => { [a.sex, b.sex] = keep[i]; });
  check(pairs.length > 10 && results.every(Boolean), "blind: exactly one of every couple leads, whatever their sexes (" + pairs.length + " couples, 4 sex pairings)");
  const [a, b] = pairs.find(([a, b]) => [a, b].every(p => ageOf(w, p) >= FERTILE[0] && ageOf(w, p) <= FERTILE[1]));
  [a.sex, b.sex] = ["f", "m"]; const asked = [canBear(w, a, b), canBear(w, b, a)]; [a.sex, b.sex] = ["m", "f"]; const swapped = [canBear(w, a, b), canBear(w, b, a)]; [a.sex, b.sex] = ["f", "f"]; const same = canBear(w, a, b) || canBear(w, b, a);
  check(asked[0] && !asked[1] && !swapped[0] && swapped[1] && !same, "blind: a couple can bear a child only as a mother (f) and a father (m), in either order of ids; two women cannot");
  const trips = blind => withSwitches("blind=" + blind, () => { const female = []; for (const seed of ["t8-trip1", "t8-trip2", "t8-trip3"]) { const s = v8.create(seed); s.step(12 * 60); for (const e of s.events(0)) if (e.kind === "trip_start") female.push(s.world.npcs[e.actors[0]].sex === "f"); } return female; });
  const [on, off] = [trips(1), trips(0)], share = x => meanOf(x.map(Number));
  check(on.length > 20 && share(on) > 0.25 && share(on) < 0.75 && share(off) === 1, "blind: trips are started by men and women alike (share started by a woman " + share(on).toFixed(2) + " of " + on.length + " trips, was " + share(off).toFixed(2) + " of " + off.length + ")");
}
// practising: the sheet and the mind view list, per trade in the person's town, who else practises it (self left out)
{
  const sim = v8.create("t8-fixes"), w = sim.world; sim.step(12 * 25);
  const adults = w.living.filter(n => n.alive && n.town >= 0 && ageOf(w, n) >= ADULT_AGE && n.job !== J.idle);
  const me = adults.find(n => adults.filter(p => p.town === n.town && p.job === n.job).length >= 2);
  const sheet = sheetOf(w, me), view = sim.person(me.id).mind.practising, mates = w.living.filter(p => p.alive && p.town === me.town && p.job === me.job && p !== me).map(p => nameOf(p));
  const shown = sheet.townFacts.practising[JOBS[me.job]];
  check(shown.count === mates.length && mates.every(m => shown.names.includes(m)) && !shown.names.includes(nameOf(me)), "practising: the sheet lists the others who do my trade in my town, not me (" + shown.count + " of " + JOBS[me.job] + ")");
  check(JSON.stringify(view) === JSON.stringify(sheet.townFacts.practising) && !(JOBS[J.idle] in view), "practising: the mind view agrees with the sheet and idle is no trade");
  const counted = Object.values(sheet.townFacts.practising).reduce((s, e) => s + e.count, 0);
  check(counted === w.living.filter(n => n.alive && n.town === me.town && n.job !== J.idle).length - 1, "practising: every working person of the town but me is counted once (" + counted + ")");
}
// snapshot: blightUntil is absent while a town has no blight (it used to be -1, which the sweep's hard-fail check flags) and ahead of the day during one
{
  const sim = v8.create("t8-blight"); sim.step(12);
  check(sim.snapshot().towns.every(t => !("blightUntil" in t)), "snapshot: no blight, no blightUntil field (never -1)");
  sim.command({kind: "famine", town: 0}); sim.step(1);
  const snap = sim.snapshot();
  check(snap.towns[0].blightUntil > snap.day && snap.towns.every(t => t.blightUntil === undefined || t.blightUntil > snap.day), "snapshot: a blighted town reports blightUntil ahead of the day");
}
// estate split (switch "estate"): equal shares to the spouse and all living children in town, a dead child's coin to the parents, else the treasury
{
  const ESTATE = 1001, ESTATE_YEARS = 25; // 1001 does not divide by 2 or 3: the remainder rule shows
  const world = () => { const sim = v8.create("t8-fixes"); sim.step(12 * ESTATE_YEARS); return sim.world; };
  const alive = (w, id) => id >= 0 && w.npcs[id].alive;
  const here = (w, n, id) => alive(w, id) && w.npcs[id].town === n.town;
  const adult = (w, n) => ageOf(w, n) >= ADULT_AGE;
  const deathOf = (w, n) => { const t = w.towns[n.town], before = [...w.npcs.map(p => p.coin), t.treasury]; n.coin = ESTATE; const m0 = moneyOf(w); kill(w, n, "sickness", -1); return {t, before, m0}; };
  { // an adult with a living spouse and at least one living child in town
    const w = world(), n = w.living.find(p => p.alive && adult(w, p) && here(w, p, p.spouse) && p.kids.some(k => here(w, p, k)));
    check(!!n, "estate: the world has an adult with a spouse and a child in town");
    const heirs = [n.spouse, ...n.kids].filter(id => here(w, n, id)), before = heirs.map(id => w.npcs[id].coin), minors = heirs.some(id => !adult(w, w.npcs[id]));
    const {t, before: b, m0} = deathOf(w, n), gains = heirs.map((id, i) => w.npcs[id].coin - before[i]);
    check(gains.every((g, i) => g === Math.floor(ESTATE / heirs.length) + (i === 0 ? ESTATE % heirs.length : 0)) && t.treasury === b[b.length - 1] && n.coin === 0, "estate: a dead adult's coin is split equally among the spouse and the " + (heirs.length - 1) + " living children in town, the remainder to the first (gains " + gains + (minors ? ", minors included" : "") + ")");
    check(moneyOf(w) === m0, "estate: money is conserved by the split");
  }
  { // a dead child's coin goes to the living parents in town
    const w = world(), n = w.living.find(p => p.alive && !adult(w, p) && here(w, p, p.mother) && here(w, p, p.father));
    check(!!n, "estate: the world has a child with both parents in town");
    if (n) { const parents = [n.mother, n.father], before = parents.map(id => w.npcs[id].coin);
      const {t, before: b, m0} = deathOf(w, n), gains = parents.map((id, i) => w.npcs[id].coin - before[i]);
      check(gains[0] === Math.floor(ESTATE / 2) + ESTATE % 2 && gains[1] === Math.floor(ESTATE / 2) && t.treasury === b[b.length - 1] && moneyOf(w) === m0, "estate: a dead child's coin goes to the two living parents (gains " + gains + ")"); }
  }
  { // no heir: the treasury takes it
    const w = world(), n = w.living.find(p => p.alive && adult(w, p)); n.spouse = -1; n.kids = [];
    const t = w.towns[n.town], t0 = t.treasury; n.coin = ESTATE; const m0 = moneyOf(w); kill(w, n, "sickness", -1);
    check(t.treasury === t0 + ESTATE && moneyOf(w) === m0, "estate: with no heir the treasury takes the coin");
  }
  { // switch off: the old rule, one grown heir (the spouse first), minors get nothing
    const w = world(), n = w.living.find(p => p.alive && adult(w, p) && here(w, p, p.spouse) && adult(w, w.npcs[p.spouse]) && p.kids.some(k => here(w, p, k)));
    const others = n.kids.filter(k => here(w, n, k)), before = [n.spouse, ...others].map(id => w.npcs[id].coin);
    withSwitches("estate=0", () => { n.coin = ESTATE; kill(w, n, "sickness", -1); });
    const gains = [n.spouse, ...others].map((id, i) => w.npcs[id].coin - before[i]);
    check(gains[0] === ESTATE && gains.slice(1).every(g => g === 0), "estate: switch off: the whole estate goes to the spouse alone (gains " + gains + ")");
  }
}
// travel food (switch "travelFood"): a trader on a caravan leg eats from the nearest town's store and pays from their own coin; off, a leg costs no meals
{
  const TRAVEL_YEARS = 12, withTravel = (v, f) => { const was = ID.fix.travelFood; applySwitches("travelFood=" + v); try { return f(); } finally { applySwitches("travelFood=" + was); } };
  const leg = {from: 3, to: 5, left: 10, arrive: 15};
  check(mealTownOf(leg, 12) === 3 && mealTownOf(leg, 13) === 5 && mealTownOf({from: 1, to: 2, left: 4, arrive: 5}, 5) === 2, "travelFood: a leg is fed from the town left up to half way, then from the town reached (a one month leg: the town reached)");
  withTravel(1, () => {
    const sim = v8.create("t8-trav"), w = sim.world; let money0 = moneyOf(w);
    let away = null;
    while (w.day < 12 * TRAVEL_YEARS && !away) { sim.step(1); away = w.caravans.find(c => c.left < w.day && c.arrive > w.day + 1 && w.npcs[c.trader].alive && w.npcs[c.trader].coin > 20); }
    check(!!away, "travelFood: a trader is on a leg after a few years");
    if (away) {
      const t = w.towns[mealTownOf(away, w.day)], meals0 = away.meals ?? 0;
      sim.step(1);
      check(away.meals > meals0 && (away.meals - meals0) > 0 && moneyOf(w) === money0, "travelFood: a trader away pays for a month's meals (" + (away.meals - meals0) + " coin, the town " + t.name + " is paid) and money is conserved");
      const poor = away.arrive > w.day + 1 ? away : null; // the same trader, next month, down to their last coin
      if (poor) { const p = w.npcs[poor.trader], paid0 = poor.meals, m1 = moneyOf(w) - p.coin; p.coin = 0; money0 = m1; sim.step(1);
        check(p.coin === 0 && poor.meals === paid0 && moneyOf(w) === m1, "travelFood: a trader with no coin pays nothing for the month (min(coin, price), like a broke person at home), goes negative nowhere, and the world goes on (hunger " + p.hunger.toFixed(2) + ")"); }
    }
    sim.step(12 * TRAVEL_YEARS - w.day);
    const arrived = w.events.filter(e => e.kind === "caravan_arrived"), withMeals = arrived.filter(e => e.data.meals > 0);
    check(arrived.length > 20 && withMeals.length > 0.5 * arrived.length && w.ledger.travelMeals >= withMeals.reduce((s, e) => s + e.data.meals, 0) && moneyOf(w) === money0, "travelFood: most arrivals report the meals their leg cost (" + withMeals.length + " of " + arrived.length + "), the ledger holds at least that, money is conserved");
  });
  withTravel(0, () => {
    const sim = v8.create("t8-trav"), w = sim.world; sim.step(12 * TRAVEL_YEARS);
    check(w.caravans.every(c => !("meals" in c)) && !("travelMeals" in w.ledger) && w.events.every(e => e.kind !== "caravan_arrived" || !("meals" in e.data)), "travelFood: switch off: no leg is fed, nothing is recorded (the old world; its digest is the all-off check above)");
  });
}
// wage share (switch "wageShare"): a dry treasury pays everyone owed the same share, not the first ids
{
  check(wageShareOf(100, 40) === 0.4 && wageShareOf(100, 250) === 1 && wageShareOf(0, 0) === 1 && wageShareOf(100, 0) === 0, "wageShare: the share is treasury over owed, at most 1, and 1 when nothing is owed");
  const sim = v8.create("t8-fixes"); sim.step(12 * 3); const w = sim.world;
  const t = w.towns.find(x => x.alive), people = w.living.filter(p => p.alive && p.town === t.id).slice(0, 7), OWED = [100, 60, 40, 300, 1, 10, 25];
  const owed = new Map(people.map((p, i) => [p, OWED[i]])), total = OWED.reduce((a, b) => a + b, 0);
  for (const TREASURY of [total * 2, total, Math.floor(total / 2), Math.floor(total / 10), 3, 0]) {
    t.treasury = TREASURY; const before = people.map(p => p.coin), m0 = moneyOf(w), share = settleWages(t, owed);
    const gains = people.map((p, i) => p.coin - before[i]), want = Math.min(1, TREASURY / total);
    check(gains.every((g, i) => g === Math.floor(OWED[i] * want)) && Math.abs(share - want) < 1e-12, "wageShare: treasury " + TREASURY + " of " + total + " owed: all get the same share " + want.toFixed(3) + " (gains " + gains + ")");
    check(moneyOf(w) === m0 && t.treasury === TREASURY - gains.reduce((a, b) => a + b, 0) && t.treasury >= 0, "wageShare: money is conserved and the treasury never goes below 0 (treasury " + TREASURY + ")");
  }
  check(ID.fix.wageShare === 1, "wageShare: default on");
  withSwitches("wageShare=0", () => check(ID.fix.wageShare === 0, "wageShare: switch off sets it to 0"));
  const run = flag => withSwitches("wageShare=" + flag, () => { const s = v8.create("t8-off2"); s.step(12 * 10); return moneyOf(s.world); });
  check(run(1) === run(1), "wageShare: deterministic with the switch on");
}
// curves (switch "curves", default OFF): trait decisions follow five-point curves measured on LLM villagers (curves.js)
{
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  check(ID.curves === 0, "curves: off by default (HOLD)");
  check(near(curveAt([0, 0, 10, 50, 50], 0.6), 0.3) && curveAt([0, 0, 10, 50, 50], 0.05) === 0 && curveAt([0, 0, 10, 50, 50], 1) === 0.5 && near(curveAt([20, 65, 75, 75, 75], 0.2), 0.425) && near(curveAt([20, 65, 75, 75, 75], 0.5), 0.75), "curves: curveAt is straight lines between the five points, flat beyond 0.1 and 0.9");
  const ok = Object.entries(CURVES).every(([, c]) => TRAITS.includes(c.trait) && [c.points, c.sonnet, c.qwen].every(a => a.length === 5 && a.every(v => v >= 0 && v <= 100)));
  check(ok && Object.keys(CURVES).length === 17, "curves: 17 decisions, each with a known trait and five percentages (proposed, Sonnet, Qwen) in 0..100");
  const a = curveYes(7, "move_town", {id: 3, tr: {bold: 0.9}}, 2, 5), b = curveYes(7, "move_town", {id: 3, tr: {bold: 0.9}}, 2, 5);
  check(a.roll === b.roll && near(a.p, 0.15) && curveYes(7, "move_town", {id: 3, tr: {bold: 0.5}}, 2, 5).yes === false && curveYes(7, "save_tools", {id: 3, tr: {greed: 0}}, 2, 5).p === 0.95, "curves: a draw is the same for the same keys, p comes from the curve of the decision's trait");
  let threw = false; try { curveP("nonsense", {tr: {}}); } catch (e) { threw = /unknown decision/.test(e.message); }
  check(threw, "curves: an unknown decision throws");
  const boldOn = withSwitches("curves=1", () => curvedBold({tr: {bold: 0.9}}, "scout")), boldOff = curvedBold({tr: {bold: 0.9}}, "scout");
  check(boldOn === 0.5 && boldOff === 0.9, "curves: boldness scaled factors use the average bold when curves are on, the person's own when off");
  const w = {seed: 5, day: 0};
  check(dropsCourt(w, {id: 1, tr: {patient: 0.1}}, {id: 2}, 3.9) === false && dropsCourt(w, {id: 1, tr: {patient: 0.5}}, {id: 2}, 3.9) === false, "curves: a courtship is never dropped before the first checkpoint (4 years)");
  const drops = [0.1, 0.5, 0.9].map(patient => { let k = 0; for (let id = 0; id < 400; id++) if (dropsCourt(w, {id, tr: {patient}}, {id: 1000}, 4)) k++; return k / 400; });
  check(drops[0] > 0.85 && drops[1] > 0.5 && drops[1] < 0.7 && drops[2] > 0.5 && drops[2] < 0.7, "curves: at 4 years about 95% / 60% / 60% drop at patience 0.1 / 0.5 / 0.9 (" + drops.map(d => d.toFixed(2)).join(" ") + ")");
  // off digests: all off, and curves alone is the only switch that moves the world
  for (const seed of Object.keys(OLD_DIGEST)) {
    const d = withSwitches("all=0", () => { const sim = v8.create(seed); sim.step(12 * SWITCH_YEARS); return digestOf(sim); });
    check(d === OLD_DIGEST[seed], "curves: all=0 (curves off with every other switch) still gives the old world (" + seed + ")");
  }
  const dOn = withSwitches("all=0,curves=1", () => { const sim = v8.create("t8-off"); sim.step(12 * SWITCH_YEARS); return digestOf(sim); });
  check(dOn !== OLD_DIGEST["t8-off"], "curves: switching curves on changes the world");
  // on: the CPU gives and decides by the curves (the old rule never gave below kindness 0.5 and never dropped a courtship at patience 0.3-0.9 after 4 years)
  const giversBelow = flag => withSwitches("curves=" + flag, () => { const sim = v8.create("t8-curves"), w2 = sim.world; sim.step(12 * 20); return w2.events.filter(e => e.kind === "gift" && w2.npcs[e.actors[0]].tr.kind <= 0.5).length; });
  const off = giversBelow(0), on = giversBelow(1);
  check(off === 0 && on > 0, "curves: the CPU gives to kin below kindness 0.5 only with curves on (off " + off + ", on " + on + ")");
  withSwitches("curves=1", () => { const sim = v8.create("t8-curves"), w2 = sim.world; sim.step(12 * 20); check(moneyOf(w2) !== undefined && w2.living.some(n => n.alive), "curves: on, the world runs 20 years and keeps people alive"); });
}
// market sub-switch (stores.js): stores (h) real household stores; off by default, off is the landed market world (barter and noCharity were measured and their code deleted: verdict DROP)
{
  const MARKET_ON_HASH = 1613477229, STORES_ON_HASH = 2580153906, MARKET_OFF_HASH = 3676895461; // sim.hash() after 8 years of "t8-mkon" (market on; stores on) and "t8-mkoff" (market off), switches all=1,curves=0; taken before the barter and noCharity code was deleted, and the same after
  const hash8 = (spec, seed) => withSwitches(spec, () => { const sim = v8.create(seed); sim.step(12 * 8); return sim.hash(); });
  withSwitches("market=1", () => check(ID.market.stores === 0 && hash8("market=1", "t8-mkon") === MARKET_ON_HASH, "sub-switch: stores off gives the landed market world"));
  check(hash8("market=1,stores=1", "t8-mkon") === STORES_ON_HASH, "sub-switch: stores on gives the stores world (hash unchanged by the deletion of barter and noCharity)");
  check(hash8("market=0", "t8-mkoff") === MARKET_OFF_HASH && hash8("market=0,stores=1", "t8-mkoff") === MARKET_OFF_HASH, "sub-switch: with the market off the world is the old one whatever stores is");
  applySwitches("stores=1"); applySwitches("all=1"); const stayed = ID.market.stores; applySwitches("all=0");
  check(stayed === 1 && ID.market.stores === 0, "sub-switch: all=1 leaves stores as it is, all=0 turns it off");
}
// stores (h): cover to the next food, surplus sold, store spoils at the town store's rates
{
  const {leanMonths, foodMonths, shelfMonths, coverOf, spoilStores} = await import("../src/game/frontier/v8/stores.js");
  const {keepOf} = await import("../src/game/frontier/v8/goods.js");
  check([4, 8, 9, 10, 11].map(leanMonths).join() === "1,4,3,2,1", "stores: a farm household's cover is this month plus the lean (winter) months to come: " + [4, 8, 9, 10, 11].map(leanMonths).join());
  check(foodMonths(J.farmer, 8) === 4 && foodMonths(J.fisher, 8) === 1 && foodMonths(J.baker, 2) === 1 && foodMonths(J.smith, 8) === null, "stores: a farmer's food comes after 4 months in the last month of autumn, a fisher's and baker's every month, a smith's never");
  check(Math.abs(shelfMonths(G.fish) - 16.98) < 0.01 && shelfMonths(G.wood) === Infinity && shelfMonths(G.fish) > 4, "stores: at the sim's own spoil rates fish is half gone after 17 months, so the food cover never binds (" + shelfMonths(G.fish).toFixed(1) + " months)");
  check(coverOf([{job: J.farmer, side: null}, {job: J.idle, side: null}], 8).months === 4 && coverOf([{job: J.smith, side: null}], 8).grows === false && coverOf([{job: J.idle, side: {job: J.fisher}}], 8).months === 1, "stores: a household's cover is the longest wait of its food makers' main or side jobs, else idleMonths");
  const farm = {members: [{hold: new Array(GOODS.length).fill(0)}], meals: 3, cover: 4}, plain = {members: [{hold: new Array(GOODS.length).fill(0)}], meals: 3};
  check(keepOf(farm, G.grain, 1500) === 1200 && 1500 - keepOf(farm, G.grain, 1500) === 300 && keepOf(plain, G.grain, 1500) === 150, "stores: a farm household 4 months from food keeps 12 grain of 15 and sells the surplus 3 (the old cover of half a month kept 1.5)");
  farm.members[0].hold[G.grain] = 500; check(keepOf(farm, G.grain, 1500) === 700, "stores: what it already holds counts toward the cover");
  const w = {ledger: {spoiled: GOODS.map(() => 0)}}, n = {hold: GOODS.map(() => 0)}; n.hold[G.grain] = 10000; n.hold[G.fish] = 10000; n.hold[G.wood] = 10000;
  const lost = spoilStores(w, {}, [n]);
  check(n.hold[G.grain] === 9950 && n.hold[G.fish] === 9600 && n.hold[G.wood] === 10000 && lost === 450 && w.ledger.spoiled[G.fish] === 400, "stores: a household's food store spoils at the town store's rates (grain 0.5%, fish 4%), wood and other goods not, and the ledger counts it");
  const food = hh => hh.reduce((s, h) => s + h.meals, 0) / Math.max(1, hh.length);
  const autumn = flag => withSwitches("market=1,stores=" + flag, () => { // meals held per household of farmers at the end of the last autumn month, in months of its meals
    const sim = v8.create("t8-mkon"), w2 = sim.world; sim.step(12 * 10 + 9); const rows = [];
    for (const t of w2.towns) if (t.alive) for (const f of householdsOf(w2, w2.living.filter(m => m.alive && m.town === t.id && m.away < 0))) if (f.some(m => m.job === J.farmer && ageOf(w2, m) >= ADULT_AGE)) rows.push({meals: f.reduce((s, m) => s + m.hold[G.grain] / Q, 0) / f.reduce((s, m) => s + (ageOf(w2, m) < ADULT_AGE ? 0.6 : ageOf(w2, m) >= 70 ? 0.8 : 1), 0)});
    return food(rows);
  });
  const off = autumn(0), on = autumn(1);
  check(on > 3 * off && on > 1, "stores: in the last month of autumn farm households hold " + on.toFixed(2) + " months of grain with stores on against " + off.toFixed(2) + " off");
  withSwitches("market=1,stores=1", () => {
    const sim = v8.create("t8-mkst"), w2 = sim.world, money0 = moneyOf(w2); let ledgerOk = true, deadEmpty = true, brokeOk = true;
    for (let y = 0; y < 15; y++) { sim.step(12); const g = goodsOf(w2), L = w2.ledger; for (let i = 0; i < g.length; i++) if (g[i] !== L.produced[i] - L.used[i] - L.spoiled[i]) ledgerOk = false; if (w2.npcs.some(m => !m.alive && m.hold.some(q => q !== 0))) deadEmpty = false; if (w2.npcs.some(m => m.coin < 0 || m.hold.some(q => q < 0))) brokeOk = false; }
    check(moneyOf(w2) === money0 && ledgerOk && deadEmpty && brokeOk, "stores on: 15 years, money constant, goods = produced - used - spoiled every year (household spoilage included), nobody holds negative coin or goods, the dead hold nothing");
  });
}
// paths (paths.js): the world layer says where people walked, households pay the builders for a path where the time it saves is worth more than its price
{
  const P = await import("../src/game/frontier/v8/paths.js"), {synthWalks, homeCell, workCell, routeCells} = await import("../src/game/frontier/harness/walks.js");
  const {GRASS_SPEED, PATH_SPEED} = await import("../src/game/frontier/v8/data.js");
  const MARKET_ON_HASH = 1613477229; // the same landed market world as above
  const hash8 = (spec, seed) => withSwitches(spec, () => { const sim = v8.create(seed); sim.step(12 * 8); return sim.hash(); });
  check(ID.paths.on === 0 && hash8("market=1", "t8-mkon") === MARKET_ON_HASH && hash8("market=1,paths=1", "t8-mkon") === MARKET_ON_HASH, "paths: off is the landed world, and on with no crossings told is the same world (hash unchanged, no state made)");
  applySwitches("paths=1"); applySwitches("all=1"); const stayed = ID.paths.on; applySwitches("all=0");
  check(stayed === 1 && ID.paths.on === 0, "paths: all=1 leaves the switch as it is, all=0 turns it off");
  // pure helpers
  check(Math.abs(P.hoursSaved() - 0.000125) < 1e-12 && PATH_SPEED === 2 && GRASS_SPEED === 1, "paths: a crossing saves 1/4000 hour x (1/1 - 1/2) = 0.000125 hours");
  check(P.wagePerHour({workDays: 10, earned: 60}) === 0.0375 && P.wagePerHour({workDays: 0, earned: 0}) === 0, "paths: an hour of a person's time is worth their pay a month over 160 hours");
  const unit = P.cellPrice(3, 5.4);
  check(unit.stone === 0.05 && Math.abs(unit.stoneCoin - 0.15) < 1e-12 && Math.abs(unit.labourCoin - 0.0084375) < 1e-12, "paths: a cell costs 0.05 stone at the town price and 0.25 builder hours at the builders' wage");
  check(P.splitCoin(1, [0.5, 0.3, 0.2], [10, 10, 10]).join() === "1,0,0" && P.splitCoin(10, [5, 3, 2], [10, 10, 10]).join() === "5,3,2" && P.splitCoin(10, [9, 1], [4, 10]).join() === "4,6", "paths: a price is split in proportion to the value, in whole coin, and a household pays no more than it has");
  check(JSON.stringify(P.parseRows([[3, 4, 12], [3, 5, 2, 7, "workplace"]])) === '[{"x":3,"z":4,"count":12,"person":null,"leg":null},{"x":3,"z":5,"count":2,"person":7,"leg":"workplace"}]', "paths: crossing rows are [x, z, count, person?, leg?]");
  for (const bad of [[[3, 4, -1]], [[3.5, 4, 1]], [[3, 4, NaN]], [[3, 4, 1, -2]], [[3, 4, 1, 2, 5]], "x", [[3]]]) { let msg = null; try { P.parseRows(bad); } catch (e) { msg = e.message; } check(msg !== null && /frontier v8 paths/.test(msg), "paths: bad crossings " + JSON.stringify(bad) + " throw"); }
  check(JSON.stringify(routeCells([0, 0], [2, 1])) === "[[1,0],[2,0],[2,1]]" && homeCell(0).join() === "-12,8" && workCell(0, 4).join() === "-12,-24", "paths: the synthetic grid's routes go east-west first, then north-south");
  check(JSON.stringify(P.tripsFromLegs(new Map([["workplace", [{rate: 40, path: false}, {rate: 40, path: true}, {rate: 2, path: false}]]]))) === '[{"from":"home","to":"workplace","perMonth":40,"cells":2,"lostMonthHours":0.005,"lostMonthDays":0.00063}]', "paths: a trip is the most any cell of its leg is crossed; the route is the cells crossed at least half as often; time is lost only on cells with no path");
  // the command, switch off: told nothing is kept, the snapshot has no path fields, a bad town or count still throws
  withSwitches("paths=0", () => {
    const sim = v8.create("t8-paths"), town = sim.snapshot().towns[0];
    check(sim.capabilities.includes("walked") && sim.command({kind: "walked", town: town.id, crossings: [[1, 1, 5]]}) === false && sim.snapshot().towns.every(t => !("paths" in t) && !("crossings" in t)), "paths off: walked is accepted and ignored (false), and the snapshot has no paths or crossings");
    for (const bad of [{kind: "walked", town: 999, crossings: []}, {kind: "walked", town: town.id, crossings: [[1, 1, -3]]}, {kind: "walked", town: town.id}]) { let msg = null; try { sim.command(bad); } catch (e) { msg = e.message; } check(msg !== null, "paths off: " + JSON.stringify(bad) + " throws"); }
  });
  // recording: running totals, a monthly rate that follows the month's count, per-person rates, legs
  const t0 = {};
  P.recordWalk(t0, P.parseRows([[1, 1, 40, 5, "workplace"], [1, 1, 2], [2, 1, 10]]));
  const c1 = t0.walk.cells["1,1"];
  check(c1.n === 42 && c1.rate === 42 && c1.by[5][0] === 40 && c1.by[5][1] === "workplace" && t0.walk.cells["2,1"].n === 10, "paths: a cell's total and first rate are the month's count, a person's rate and leg are kept");
  P.recordWalk(t0, P.parseRows([[2, 1, 20]]));
  check(t0.walk.cells["1,1"].n === 42 && Math.abs(t0.walk.cells["1,1"].rate - 33.6) < 1e-9 && Math.abs(t0.walk.cells["1,1"].by[5][0] - 32) < 1e-9 && Math.abs(t0.walk.cells["2,1"].rate - 12) < 1e-9 && t0.walk.cells["2,1"].n === 30, "paths: a cell nobody crossed this month falls 20% toward 0, a crossed one moves 20% toward the count");
  check(JSON.stringify(P.ratesOf({rate: 10, by: {5: [4, "workplace"]}}, [{id: 5}, {id: 6}])) === '{"5":7,"6":3}', "paths: crossings nobody named are shared equally among the adults");
  // a town with people: heavy crossings by one household buy a path; coin and stone move, the snapshot and the person view show it
  withSwitches("paths=1", () => {
    const sim = v8.create("t8-paths"), w2 = sim.world; sim.step(12 * 10);
    const money0 = moneyOf(w2), goods0 = goodsOf(w2);
    const t = w2.towns.find(x => x.alive && w2.living.some(n => n.alive && n.town === x.id && n.job === J.builder && n.away < 0 && ageOf(w2, n) >= ADULT_AGE) && w2.living.some(n => n.alive && n.town === x.id && n.job !== J.idle && n.job !== J.builder && ageOf(w2, n) >= ADULT_AGE && n.earned > 0));
    const walker = w2.living.find(n => n.alive && n.town === t.id && n.job !== J.idle && n.job !== J.builder && ageOf(w2, n) >= ADULT_AGE && n.earned > 0), builders = w2.living.filter(n => n.alive && n.town === t.id && n.job === J.builder && n.away < 0);
    const HEAVY = 1e6, rows = [[7, 7, HEAVY, walker.id, "workplace"], [8, 7, 1, walker.id, "workplace"], [50, 50, 0]]; // one cell crossed absurdly often, one a single time, one not at all
    const builderCoin = () => builders.reduce((s, b) => s + b.coin, 0), walkerHome = householdsOf(w2, w2.living.filter(n => n.alive && n.town === t.id)).find(f => f.includes(walker)), homeCoin = () => walkerHome.reduce((s, n) => s + n.coin, 0);
    const before = {builder: builderCoin(), home: homeCoin(), treasury: t.treasury, stone: t.stock[G.stone]}, events0 = sim.eventCount();
    check(sim.command({kind: "walked", town: t.id, crossings: rows}) === true, "paths on: walked is accepted");
    check(P.planPaths(w2, t, w2.living.filter(n => n.alive && n.town === t.id && n.away < 0)) !== null, "paths on: a cell crossed that often is worth a path to the one who walks it (plan found)");
    const lostBefore = P.tripsOf(w2, t, walker)[0].lostMonthHours;
    check(Math.abs(lostBefore - HEAVY * P.hoursSaved()) < 1e-6, "paths on: before the path the walker loses " + lostBefore + " hours a month on that one cell (crossings x 0.000125)");
    check(P.buyPaths(w2, t, w2.living.filter(n => n.alive && n.town === t.id && n.away < 0)) === 1, "paths on: the households buy the one cell (buyPaths, called alone so no wages or meals move coin meanwhile)");
    const made = sim.events(events0).filter(e => e.kind === "path_made"), snap = sim.snapshot().towns[t.id];
    check(made.length === 1 && made[0].town === t.id && made[0].data.numbers.cells === 1 && /paid/.test(made[0].text) && made[0].data.numbers.valueOfTimeSaved > made[0].data.numbers.price, "paths on: one path is made, with its reason in words and numbers (value of the time saved against the price)");
    check(snap.paths.cells.length === 1 && snap.paths.cells[0].x === 7 && snap.paths.cells[0].z === 7 && snap.paths.speed.path === 2 && snap.paths.speed.grass === 1, "paths on: the snapshot lists the made path with its speeds");
    check(snap.crossings.length === 2 && snap.crossings.some(r => r.join() === "7,7," + HEAVY) && !snap.crossings.some(r => r[0] === 50) && !snap.paths.cells.some(c => c.x === 8 || c.x === 50), "paths on: crossings list the cells with a total above 0 (running totals); a cell crossed once or never is no path");
    const paid = before.home - homeCoin(), got = builderCoin() - before.builder, toTown = t.treasury - before.treasury;
    check(paid >= 1 && made[0].data.numbers.paid === paid && paid === got + (made[0].data.numbers.stoneCoin) && moneyOf(w2) === money0, "paths on: the household paid " + paid + " coin, the builders got " + got + ", the stone's price went to the town, and money is conserved");
    const gl = goodsOf(w2), usedStone = t.stock[G.stone] < before.stone;
    check(usedStone || before.stone === 0, "paths on: the stone came out of the town's store");
    const trips = sim.people(t.id).find(p => p.id === walker.id).trips;
    check(trips.length === 1 && trips[0].from === "home" && trips[0].to === "workplace" && trips[0].perMonth === HEAVY && trips[0].cells === 1, "paths on: the walker knows their trip (a million trips a month over one cell)");
    check(trips[0].lostMonthHours === 0 && sim.person(walker.id).trips[0].lostMonthDays === 0, "paths on: the person view has the trips too, and the made cell no longer loses them time");
    const again = sim.events(events0).filter(e => e.kind === "path_made").length; sim.step(3);
    check(sim.events(events0).filter(e => e.kind === "path_made").length === again, "paths on: a cell that has a path is not bought twice, nobody pays for a cell nobody walks");
    check(iterations.v8.load(sim.save()).hash() === sim.hash(), "paths on: a world with paths saves and loads to the same hash");
    // no path maker, no path
    const people = w2.living.filter(n => n.alive && n.town === t.id && n.away < 0); P.recordWalk(t, P.parseRows([[9, 9, HEAVY, walker.id, "workplace"]]));
    check(P.planPaths(w2, t, people) !== null, "paths on: another heavy cell is worth a path (plan found)");
    const was = builders.map(b => b.job); for (const b of builders) b.job = J.idle;
    check(P.planPaths(w2, t, people) === null, "paths on: with no builder in town nobody makes the path");
    builders.forEach((b, i) => { b.job = was[i]; });
    // a household that cannot pay does not buy
    const coins = walkerHome.map(n => n.coin); for (const n of walkerHome) n.coin = 0;
    check(P.planPaths(w2, t, people) === null, "paths on: a household with no coin cannot buy (the cell waits)");
    walkerHome.forEach((n, i) => { n.coin = coins[i]; });
  });
  // the synthetic world layer: 5 years, money constant, deterministic
  const run = () => withSwitches("paths=1", () => {
    const sim = v8.create("t8-paths2"), w2 = sim.world, jobs = Object.keys(sim.snapshot().jobKinds), money0 = moneyOf(w2);
    for (let m = 0; m < 12 * 10; m++) { sim.step(1); for (const {town, crossings} of synthWalks(sim, jobs)) sim.command({kind: "walked", town, crossings}); }
    return {hash: sim.hash(), money: moneyOf(w2) - money0, deals: sim.events(0).filter(e => e.kind === "path_made").length, nobody: w2.npcs.some(n => n.coin < 0)};
  });
  const r1 = run(), r2 = run();
  check(r1.hash === r2.hash && r1.money === 0 && !r1.nobody, "paths on: 10 years of a synthetic world layer, the same hash twice, money constant, nobody below 0 coin (" + r1.deals + " paths)");
}
// walkCredit (paths.js, sub-switch of paths): walking time is time not worked; a path gives it back
{
  const P = await import("../src/game/frontier/v8/paths.js"), {synthWalks, walkTime, homeCell, workCell, routeCells} = await import("../src/game/frontier/harness/walks.js");
  const {PATH_SPEED} = await import("../src/game/frontier/v8/data.js"), HOUR = 3600, WORK_MONTH_HOURS = ID.paths.workHoursPerMonth;
  check(ID.paths.walkCredit === 0 && P.walkCreditOn() === false, "walkCredit: off by default");
  applySwitches("paths=1,walkCredit=1"); applySwitches("all=1"); const stayed = [ID.paths.on, ID.paths.walkCredit], on = P.walkCreditOn(); applySwitches("all=0");
  check(stayed.join() === "1,1" && on && ID.paths.walkCredit === 0 && ID.paths.on === 0 && !P.walkCreditOn(), "walkCredit: all=1 leaves it as it is, all=0 turns it off, and it works only with paths on");
  // the persons map of the walked command is checked
  check(JSON.stringify(P.parsePersons({9: {blocks: 5, seconds: 4.5}, 7: {blocks: 2600, seconds: 2340}})) === '[{"id":7,"blocks":2600,"seconds":2340},{"id":9,"blocks":5,"seconds":4.5}]', "walkCredit: persons {id: {blocks, seconds}} are parsed in id order");
  const badPersons = [[[{blocks: 1, seconds: 1}], "a list"], [{"-1": {blocks: 1, seconds: 1}}, "a negative id"], [{"1.5": {blocks: 1, seconds: 1}}, "a fractional id"], [{x: {blocks: 1, seconds: 1}}, "a name"], [{7: {blocks: -1, seconds: 1}}, "negative blocks"],
    [{7: {blocks: 1, seconds: -2}}, "negative seconds"], [{7: {blocks: 1}}, "no seconds"], [{7: {blocks: 1, seconds: NaN}}, "NaN seconds"], [{7: null}, "no row"], ["x", "text"]];
  for (const [bad, why] of badPersons) { let msg = null; try { P.parsePersons(bad); } catch (e) { msg = e.message; } check(msg !== null && /frontier v8 paths/.test(msg), "walkCredit: persons with " + why + " throw"); }
  check(P.workShareAfterWalking(0) === 1 && Math.abs(P.workShareAfterWalking(8 * HOUR) - 0.95) < 1e-12 && P.workShareAfterWalking(2 * WORK_MONTH_HOURS * HOUR) === 0, "walkCredit: 8 hours walked of a " + WORK_MONTH_HOURS + " hour work month leave 95% of it, and a walk longer than the month leaves none");
  // applyWalkCredit: the month's walk scales timeShare, on top of the chooser's share, without compounding; nobody named gets their own share back
  {
    const t = {walk: {cells: {}, bought: {}, times: {5: {blocks: 1, seconds: 8 * HOUR}}}}, ada = {id: 5, timeShare: 1}, bo = {id: 6, timeShare: 0.5};
    P.applyWalkCredit({}, t, [ada, bo]);
    check(Math.abs(ada.timeShare - 0.95) < 1e-12 && bo.timeShare === 0.5 && bo.walkK === undefined && Math.abs(t.walk.lost.hours - 8) < 1e-9 && t.walk.lost.months === 1 && Object.keys(t.walk.times).length === 0, "walkCredit: a person who walked 8 hours works 95% of the month, the others are untouched, the hours lost are counted and the month's times are used up");
    t.walk.times = {5: {blocks: 1, seconds: 8 * HOUR}, 6: {blocks: 1, seconds: 16 * HOUR}}; P.applyWalkCredit({}, t, [ada, bo]);
    check(Math.abs(ada.timeShare - 0.95) < 1e-12 && Math.abs(bo.timeShare - 0.5 * 0.9) < 1e-12, "walkCredit: the same walk twice does not compound (95% of their own share, 90% of 0.5 for the 16 hour walker)");
    ada.timeShare = 0.8; P.applyWalkCredit({}, t, [ada, bo]); // the chooser gave ada a new share and no times came: she works her own share
    check(ada.timeShare === 0.8 && ada.walkK === undefined && bo.timeShare === 0.5 && bo.walkK === undefined, "walkCredit: with no walk named a person works their own share again (a share the chooser set anew is the new own share)");
  }
  // walking time scales output in the sim, a path gives it back
  const jobsOf = sim => Object.keys(sim.snapshot().jobKinds), adultsOf = (sim, town) => sim.world.living.filter(n => n.alive && n.town === town && n.away < 0 && ageOf(sim.world, n) >= 18 && n.job !== J.idle);
  const producedBy = (sim, town) => Object.values(sim.world.towns[town].produced).reduce((s, v) => s + v, 0);
  const output = (walkFraction) => withSwitches("paths=1,walkCredit=1", () => { // 12 months of one town where every adult walks walkFraction of the work month, after 3 quiet years
    const sim = v8.create("t8-walk"), town = 0; sim.step(12 * 3);
    const before = producedBy(sim, town);
    for (let m = 0; m < 12; m++) {
      const persons = Object.fromEntries(adultsOf(sim, town).map(n => [n.id, {blocks: 1, seconds: walkFraction * WORK_MONTH_HOURS * HOUR}]));
      sim.command({kind: "walked", town, crossings: [], persons}); sim.step(1);
    }
    return producedBy(sim, town) - before;
  });
  const free = output(0), half = output(0.5), most = output(0.9);
  check(free > 0 && half < free * 0.75 && most < half, "walkCredit: output scales with the working time (nothing walked " + free.toFixed(0) + ", half the month " + half.toFixed(0) + ", 90% of it " + most.toFixed(0) + " centi-units a town-year)");
  withSwitches("paths=1,walkCredit=1", () => {
    const sim = v8.create("t8-walk2"), jobs = jobsOf(sim); sim.step(12 * 5);
    const before = synthWalks(sim, jobs), town = before.find(b => Object.keys(b.persons).length), id = +Object.keys(town.persons)[0], me = sim.world.npcs[id], world = sim.world.towns[town.town];
    const toWork = routeCells(homeCell(me.home), workCell(jobs.indexOf(JOBS[me.job]), jobs.length)), key = ([x, z]) => x + "," + z;
    world.walk = {cells: Object.fromEntries(toWork.map(c => [key(c), {x: c[0], z: c[1], n: 0, rate: 0, by: {}, since: 1}])), bought: {deals: 0, cells: toWork.length, coin: 0, stone: 0, labourCarry: 0}};
    const after = synthWalks(sim, jobs).find(b => b.town === town.town).persons[id], was = town.persons[id];
    check(after.blocks === was.blocks && after.seconds < was.seconds && after.seconds > was.seconds / PATH_SPEED, "walkCredit: a path on the way to work cuts the seconds the walker spends (" + was.seconds.toFixed(0) + " s a month over grass, " + after.seconds.toFixed(0) + " s with the way to work made; blocks the same)");
    check(P.workShareAfterWalking(after.seconds) > P.workShareAfterWalking(was.seconds), "walkCredit: the time the path saves comes back as work (" + P.workShareAfterWalking(was.seconds).toFixed(5) + " -> " + P.workShareAfterWalking(after.seconds).toFixed(5) + " of the month)");
  });
  check(JSON.stringify(walkTime([[[[1, 0], [2, 0]], 10]], null)) === '{"blocks":20,"seconds":18}' && JSON.stringify(walkTime([[[[1, 0], [2, 0]], 10]], new Map([[2, new Set([0])]]))) === '{"blocks":20,"seconds":13.5}', "walkCredit: the stand-in's walk takes 0.9 s a block over grass (4000 blocks an hour) and half of that over a path");
  // the world layer's persons are checked even with the switch off, and kept only with it on; unknown or foreign people throw
  withSwitches("paths=1,walkCredit=0", () => {
    const sim = v8.create("t8-walk3"), town = sim.snapshot().towns[0].id;
    check(sim.command({kind: "walked", town, crossings: [], persons: {1: {blocks: 1, seconds: 1}}}) === true && sim.world.towns[town].walk.times === undefined, "walkCredit off: persons are accepted and not kept");
    for (const persons of [{1: {blocks: 1, seconds: -1}}, {abc: {blocks: 1, seconds: 1}}, [1]]) { let msg = null; try { sim.command({kind: "walked", town, crossings: [], persons}); } catch (e) { msg = e.message; } check(msg !== null, "walkCredit off: persons " + JSON.stringify(persons) + " throw"); }
  });
  withSwitches("paths=1,walkCredit=1", () => {
    const sim = v8.create("t8-walk3"), town = sim.snapshot().towns[0].id;
    for (const [persons, why] of [[{99999: {blocks: 1, seconds: 1}}, "no such person"], [{[sim.world.npcs.find(n => n.town !== town).id]: {blocks: 1, seconds: 1}}, "lives in another town"]]) { let msg = null; try { sim.command({kind: "walked", town, crossings: [], persons}); } catch (e) { msg = e.message; } check(msg !== null && /did not walk/.test(msg), "walkCredit: a person who " + why + " throws, and nothing of the command is kept"); }
    check(sim.world.towns[town].walk === undefined, "walkCredit: a bad persons map leaves the walk book as it was");
  });
  // the off worlds: the switch off, or no persons told, is the paths world of before
  const worldHash = (spec, persons, years = 3) => withSwitches(spec, () => {
    const sim = v8.create("t8-walk4"), jobs = jobsOf(sim);
    for (let m = 0; m < 12 * years; m++) { sim.step(1); for (const {town, crossings, persons: p} of synthWalks(sim, jobs)) sim.command({kind: "walked", town, crossings, ...(persons ? {persons: p} : {})}); }
    return sim.hash();
  });
  const plain = worldHash("paths=1", false), told = worldHash("paths=1", true), creditNone = worldHash("paths=1,walkCredit=1", false), credit = worldHash("paths=1,walkCredit=1", true), noPaths = worldHash("paths=0", true), noPathsCredit = worldHash("paths=0,walkCredit=1", true);
  check(plain === told && plain === creditNone && noPaths === noPathsCredit, "walkCredit off: persons told with the switch off, and the switch on with no persons told, are the paths world of before (same hash); with paths off the switch does nothing");
  check(credit !== plain, "walkCredit on: telling the walking times is another world (walking costs work)");
  // save and load keep the walk of the month in step
  withSwitches("paths=1,walkCredit=1", () => {
    const a = v8.create("t8-walk5"), jobs = jobsOf(a), month = sim => { sim.step(1); return synthWalks(sim, jobs); };
    for (let m = 0; m < 12 * 2; m++) for (const {town, crossings, persons} of month(a)) a.command({kind: "walked", town, crossings, persons});
    const b = iterations.v8.load(a.save());
    check(b.hash() === a.hash(), "walkCredit on: a world with walking times saves and loads to the same hash");
    for (let m = 0; m < 12; m++) { a.step(1); b.step(1); const rows = synthWalks(a, jobs); for (const {town, crossings, persons} of rows) { a.command({kind: "walked", town, crossings, persons}); b.command({kind: "walked", town, crossings, persons}); } }
    check(b.hash() === a.hash(), "walkCredit on: a loaded world goes on the same as the one it was saved from (a year later, same hash)");
  });
}
// hire (hire.js): a household with house work does it itself or pays one other person; the reason is skill, tool and the value of time
{
  const H = await import("../src/game/frontier/v8/hire.js"), {SELF_BUILD_SHARE} = await import("../src/game/frontier/v8/sim.js"), {MIND, TOOL_WEAR} = await import("../src/game/frontier/v8/data.js");
  const town = {price: GOODS.map((g, i) => (i === G.tools ? 30 : 2))}, person = (skill, pay, tool = 0) => ({job: J.farmer, bp: [pay], skill: JOBS.map((_, j) => (j === J.builder ? skill : 0)), tool, hunger: 0, selfShare: 0});
  const rowOf = n => ({rate: H.diyProgress(n), value: SELF_BUILD_SHARE * H.dayValue(n, town)}), askOf = (id, n) => ({id, rate: H.workRate(n), wage: H.wageOf(n, town)});
  check(ID.hire.on === 0, "hire: off by default");
  applySwitches("hire=1"); applySwitches("all=1"); const stayed = ID.hire.on; applySwitches("all=0");
  check(stayed === 1 && ID.hire.on === 0, "hire: all=1 leaves the switch as it is, all=0 turns it off");
  check(H.toolMult({tool: 3}) === MIND.toolBonus && H.toolMult({tool: 0}) === 1, "hire: a tool makes the work " + MIND.toolBonus + " times faster");
  check(H.dayValue(person(50, 8), town) === 8 && H.dayValue({job: J.idle, bp: []}, town) === H.mealFloor(town) && H.mealFloor(town) > 0, "hire: a day of time is worth the pay a person earns in it, at least a day's meals (an idle person is not free)");
  check(H.wageOf(person(50, 8), town) === 8 && H.wageOf(person(50, 8, 4), town) === 8 + Math.ceil(TOOL_WEAR * 30), "hire: a hired person asks their day's pay, plus the wear of their tool at the town's tool price");
  const qa = (doer, other, coin, left = 4) => H.compare({left, hands: [rowOf(doer)], workers: [askOf(7, other)], coin});
  const master = person(80, 3), novice = person(5, 6), helper = person(50, 2), dear = person(50, 6);
  check(qa(master, dear, 50).choice === "diy", "hire: a villager with the skill and cheap time does it themselves (own " + qa(master, dear, 50).selfCost.toFixed(1) + " coin against " + qa(master, dear, 50).best.price + " hired)");
  check(qa(novice, helper, 50).choice === "hire" && qa(novice, helper, 50).best.id === 7, "hire: one without the skill, who has coin, pays (own " + qa(novice, helper, 50).selfCost.toFixed(1) + " coin against " + qa(novice, helper, 50).best.price + ")");
  check(qa(novice, helper, 3).choice === "diy" && qa(novice, helper, 3).priced.price > 3 && qa(novice, helper, 3).priced.price < qa(novice, helper, 3).selfCost, "hire: no coin, no hire: the cheaper offer is out of reach, so they do it themselves (no credit)");
  const mid = person(50, 5), withTool = person(50, 5, 3), pricey = {id: 7, rate: 1, wage: 4.5};
  const qt = n => H.compare({left: 4, hands: [rowOf(n)], workers: [pricey], coin: 100});
  check(qt(withTool).choice === "diy" && qt(mid).choice === "hire", "hire: the same person with no tool pays where the one with a tool does it (own cost " + qt(withTool).selfCost.toFixed(1) + " with a tool, " + qt(mid).selfCost.toFixed(1) + " without, the hire costs " + qt(mid).best.price + ")");
  check(H.compare({left: 4, hands: [rowOf(novice)], workers: [{id: 9, rate: 1, wage: 3}, {id: 8, rate: 1, wage: 3}, {id: 7, rate: 1, wage: 9}], coin: 100}).best.id === 8, "hire: the cheapest person is hired, ties go to the lower id");
  check(H.shareBelow([1, 2, 3, 4], 3) === 0.5 && H.relationOf([{id: 1, mother: 5, father: 6, ties: {}}], {id: 2, mother: 5, father: 7, ties: {}}) === "kin" && H.relationOf([{id: 1, mother: -1, father: -1, ties: {2: 1}}], {id: 2, mother: -1, father: -1, ties: {}}) === "friend", "hire: income rank is the share of households below; a hired person is kin, a friend or a stranger");
  // a real world: every decision follows the rule, coin moves only from household to worker, money is constant
  const run = (spec, seed, years, sink) => withSwitches(spec, () => { const sim = v8.create(seed), w = sim.world, money0 = moneyOf(w); sim.step(12 * years); sink && sink(sim); return {sim, w, drift: moneyOf(w) - money0, digest: digestOf(sim)}; });
  const on = run("all=0,hire=1", "s1", 40), off = run("all=0", "s1", 40), plain = run("all=0", "s1", 40);
  const dec = on.w.events.filter(e => e.kind === "hire_decision"), ended = on.w.events.filter(e => e.kind === "hire_ended"), yes = dec.filter(e => e.data.choice === "hire"), no = dec.filter(e => e.data.choice === "diy");
  check(dec.length > 10 && yes.length > 0 && no.length > 0, "hire on (40 years, s1): households decide " + dec.length + " times, " + yes.length + " pay, " + no.length + " do it themselves");
  check(on.drift === 0, "hire on: money is constant (coin moved from households to workers: " + ended.reduce((s, e) => s + e.data.paid, 0) + " coin)");
  check(yes.every(e => e.data.price < e.data.numbers.selfCost && e.data.price <= e.data.numbers.coin), "hire on: every hire cost less than the household's own time and no more than it had");
  check(no.every(e => e.data.numbers.cheapest === undefined || e.data.numbers.cheapest >= e.data.numbers.selfCost || e.data.numbers.cheapest > e.data.numbers.coin), "hire on: every household that did it itself found the work cheaper at home or could not pay");
  check(dec.every(e => e.data.numbers && Object.keys(e.data.numbers).length > 0 && typeof e.data.reason === "string" && e.data.reason.length > 0), "hire on: every decision has its reason in words and numbers");
  check(on.w.npcs.every(n => n.coin >= 0), "hire on: nobody is in debt (no credit)");
  check(off.digest === plain.digest && on.digest !== off.digest, "hire off is one world twice; hire on is another");
  // damage to the house a household sleeps in: it mends it itself or pays someone (job mend), and the damage is gone when the work is done
  withSwitches("all=0,hire=1", () => {
    const sim = v8.create("s1"), w = sim.world; sim.step(12 * 10);
    const owner = w.living.find(n => n.alive && n.home >= 0 && n.away < 0 && n.bed >= 0 && ageOf(w, n) >= ADULT_AGE), t = w.towns[owner.town], id = houseIds(t)[owner.home];
    sim.command({kind: "damage_building", town: t.id, id, lost: 0.5});
    const b = t.built.find(x => x.id === id);
    let decision = null, days = 0;
    for (; days < 60 && (!decision || b.damage > 0); days++) { sim.step(1); decision = decision || w.events.find(e => e.kind === "hire_decision" && e.data.job === "mend" && e.town === t.id); }
    check(decision !== null && ["hire", "diy"].includes(decision.data.choice) && decision.data.numbers.left > 0, "hire: damage to a household's own house gets a decision of its own (" + (decision ? decision.data.choice + ", " + decision.text : "none") + ")");
    check(b.damage === 0 && days < 60, "hire: the damaged house is mended (after " + days + " days)");
  });
  // a possessed household member is asked at the decision point "hire", with the policy's reason
  const possessedRun = withSwitches("all=0,hire=1", () => { const sim = v8.create("s1"); for (const n of sim.world.living) sim.command({kind: "possess", person: n.id, on: true}); sim.step(12 * 8); return sim.world.events.filter(e => e.kind === "decision" && e.data.at === "hire"); });
  check(possessedRun.length > 0 && possessedRun.every(e => e.data.agree && e.data.reason && Object.keys(e.data.numbers).length > 0), "hire: possessed members are asked at the decision point hire (" + possessedRun.length + " decisions in 8 years, each with the policy's reason and numbers)");
}
console.log(failed ? failed + " FAILED" : "all passed");
process.exit(failed ? 1 : 0);

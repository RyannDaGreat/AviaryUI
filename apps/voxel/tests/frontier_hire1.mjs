// Switch hire1 (hire2 seat, theory38's T38-3; NOT APPROVED BY THE OWNER; far only): slice 1, builders. A builder post exists only where a NAMED household offers for it; the hirer's value is the cost of its own labour on the house.
// Run: node apps/voxel/tests/frontier_hire1.mjs   (the world cases fail on a tree without hire1: the planner pays the hand through payService and nobody's home changes)
import {ID, J, DAYS_PER_YEAR, applySwitches} from "../src/game/frontier/v9/data.js";
import {createDemoSim, demoSettingsOf, setBodySettings, switchSpecOf} from "../src/game/frontier/world/demosim.js";
import {addProject, householdsOf, peopleOf} from "../src/game/frontier/v9/sim.js";
const H1 = await import("../src/game/frontier/v9/hire1.js").catch(e => { console.log("note: hire1.js does not load here (" + e.code + "): the pure checks below report it"); return {}; }); // a tree without the switch has no hire1.js: the checks fail by name instead of the whole file stopping at the import

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

// Pure helpers (the same numbers as their @example lines).
check(H1.wageFor && H1.wageFor(4, 10) === 7 && H1.wageFor(4, 5.5) === 5, "pure: wage is the midpoint in whole coin, never above the value");
check(H1.handTakes && H1.handTakes(7, 4) && !H1.handTakes(3, 4) && H1.hirerOffers(10, 7) && !H1.hirerOffers(6, 7), "pure: the hand takes iff wage >= ask, the hirer offers iff value >= wage");
check(H1.labourCost && H1.labourCost([{value: 4, rate: 0.5}, {value: 2, rate: 0.5}]) === 6 && H1.labourCost([]) === null, "pure: own-labour cost = time given up / labour put on");
check(H1.pickHirer && H1.pickHirer([{head: 3, bedless: 1, coin: 50}, {head: 5, bedless: 2, coin: 10}, {head: 9, bedless: 3, coin: 0}]) === 5 && H1.pickHirer([{head: 3, bedless: 0, coin: 50}]) === -1, "pure: the hirer is the household with most members without a bed that holds coin");
check(ID.v9.hire1 === 0, "hire1 is off by default");

const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
const WARM_DAYS = 3 * DAYS_PER_YEAR, HIRER_COIN = 5000, HAND_ASK_BELIEF = 0, HIRER_DAY_BELIEF = 30, HOUSE_LABOUR = 300, CASE_DAYS = 120; // labour: more than the town's households can put on in a day (they all sleep outside and give half a day each), so the hired hand works on it for days

/**
 * Command. A town of a warmed-up world in which no house stands (t.houses 0, so every household sleeps outside) and one ready house project of HOUSE_LABOUR labour; the largest household is the hirer (HIRER_COIN coin, a farmer's day worth `hirerBelief` to each adult);
 * one outside adult is the only builder (a day worth `handBelief` to him, no coin). Returns the scene.
 */
function scene(on, hirerBelief, handBelief) {
  applySwitches(switchSpecOf("v9", settings));
  ID.v9.hire1 = on; // set directly: the same lines run on code before the switch (where it does nothing)
  const sim = createDemoSim("v9", "frontier-3", undefined, settings), w = sim.world;
  for (let d = 0; d < WARM_DAYS; d++) sim.step(1);
  const t = w.towns.filter(x => x.alive).sort((a, b) => peopleOf(w, b.id).length - peopleOf(w, a.id).length)[0];
  const fams = householdsOf(w, peopleOf(w, t.id)).sort((a, b) => b.length - a.length || a[0].id - b[0].id), hirer = fams[0];
  const adults = f => f.filter(n => n.alive && (w.day - n.born) / DAYS_PER_YEAR >= 18);
  const hand = fams.slice(1).flatMap(adults).find(n => n.away < 0);
  for (const n of peopleOf(w, t.id)) if (n.job === J.builder && n !== hand) n.job = J.idle;
  t.houses = 0;
  const p = addProject(t, {kind: "house"}, {cost: {}, labor: HOUSE_LABOUR, plots: 0}); p.ready = true;
  for (const n of adults(hirer)) { n.job = J.farmer; n.bp[J.farmer] = hirerBelief; n.coin = 0; }
  adults(hirer)[0].coin = HIRER_COIN;
  hand.job = J.builder; hand.bp[J.builder] = handBelief; hand.coin = 0;
  return {sim, w, t, p, hirer, hand, coin0: hand.coin};
}
const paidRows = (w, hand) => w.events.filter(e => e.kind === "paid" && e.data.what === "hire1_builder" && e.data.payee === hand.id);

// 1 + 2. A household with coin and no house hires a builder who has no coin; the house becomes its home.
const A = scene(1, HIRER_DAY_BELIEF, HAND_ASK_BELIEF);
for (let d = 0; d < CASE_DAYS && A.t.projects.includes(A.p); d++) A.sim.step(1);
const head = A.hirer[0], rows = paidRows(A.w, A.hand);
check(A.w.h1 && A.w.h1.hires.builder > 0, "world: a builder day was hired (" + (A.w.h1 ? A.w.h1.hires.builder : "no counters") + ")");
check(rows.length > 0 && rows.every(e => A.hirer.some(m => m.id === e.data.payer)), "world: every hire1 payment to the coinless hand names a payer of the hirer household (" + rows.length + " payments)");
const received = rows.reduce((s, e) => s + e.data.coin, 0); // the hand may spend his pay on his household's meals the same day (h5 worlds are hungrier than the world this test was written in: he ended with 0), so what counts is the coin the hirer's household gave him
check(received > 0, "world: the coinless hand was given coin by the hirer (" + received + " coin received, " + A.hand.coin + " held at the end)");
check(!A.t.projects.includes(A.p), "world: the hired builder finished the house");
check(head.home === A.t.houses - 1 && head.homeTown === A.t.id && A.w.h1 && A.w.h1.homes === 1, "world: the finished house is the hirer household's home (home " + head.home + " of " + A.t.houses + ")");
A.sim.step(1);
check(head.alive && head.home >= 0 && head.bed >= 0, "world: the day after, the head of the household sleeps in a house (home " + head.home + ", bed " + head.bed + ")");

// 3. No hire when the value of the day is below the hand's wage: his day is worth far more than the hirer's own labour is.
const B = scene(1, 0, 1000);
for (let d = 0; d < 5; d++) B.sim.step(1);
check(B.w.h1 && B.w.h1.hires.builder === 0 && paidRows(B.w, B.hand).length === 0, "world: no hire when the hirer's value is below the hand's day value (hires " + (B.w.h1 ? B.w.h1.hires.builder : "no counters") + ")");
check(B.t.projects.includes(B.p) && B.p.done < B.p.labor, "world: and the house is not built by the hand");

// 4. The planner lines are never reached with the switch on; spare hands do not go to food by the plan.
applySwitches(switchSpecOf("v9", settings));
ID.v9.hire1 = 1;
const C = createDemoSim("v9", "frontier-1", undefined, settings), cw = C.world;
for (let d = 0; d < 6 * DAYS_PER_YEAR; d++) C.step(1);
const pl = cw.h1 ? cw.h1.planner : null;
check(pl && pl.builder === 0 && pl.food === 0, "world: the planner lines for builders and for spare hands to food were never reached with the switch on (" + JSON.stringify(pl) + ")");
check(cw.h1 && cw.h1.own.food > 0, "world: hands with no post grew food for their own household (" + (cw.h1 ? cw.h1.own.food : "no counters") + " days, " + (cw.h1 ? cw.h1.idle : "") + " idle)");
ID.v9.hire1 = 0;

// Slice 2: guards. Pure helpers.
check(H1.sharesFor && H1.sharesFor(6, [3, 3, 3]) === 3 && H1.sharesFor(6, [5, 1, 1]) === 0 && H1.sharesFor(4, [9, 1]) === 1, "pure: sharesFor pays one guard from three households none of which would alone, and from none when the poor cannot cover their shares");
check(H1.splitWage && H1.splitWage(7, 3).join() === "3,2,2" && H1.groupsOf(4, (a, b) => Math.abs(a - b) === 1).length === 1 && H1.groupsOf(3, () => false).length === 3, "pure: wage split in whole coin, tie groups are connected");
check(H1.guardValue && Math.abs(H1.guardValue(100) - 2.1) < 1e-9, "pure: a guard-day is worth accumulator x (1 - decay) x (1 - escortCut)");
const stub = {day: 5}, guardOf = (day, heads) => ({job: J.guard, away: -1, h1for: {day, heads}});
check(H1.escortPaid && H1.escortPaid(stub, {head: 7}, [guardOf(5, [7, 9])]) !== null && H1.escortPaid(stub, {head: 8}, [guardOf(5, [7, 9])]) === null && H1.escortPaid(stub, {head: 7}, [guardOf(2, [7])]) === null, "pure: the escort is the guard the trader's household paid (yesterday or today); another household's trader gets none");

const GUARD_LOSS = 1000, PAYER_COIN = 500, PAYERS = 3, GUARD_MAX_AGE = 45, GUARD_BELIEF = 3; // belief: a day a little above the meal floor, so the person's own choice (mind.js decide) keeps him a guard
/**
 * Command. A warmed-up world (hire1 on) in which the PAYERS richest-first adults' households (the first PAYERS households other than the guard's, friends of each other) each hold PAYER_COIN coin and a raid-loss accumulator `loss` (a guard-day is worth them 21 at 1000);
 * every other household has none; one adult with no coin is the only guard (a day worth the meal floor to him). Returns the scene.
 */
function guardScene(loss) {
  applySwitches(switchSpecOf("v9", settings));
  ID.v9.hire1 = 1;
  const sim = createDemoSim("v9", "frontier-3", undefined, settings), w = sim.world;
  for (let d = 0; d < WARM_DAYS; d++) sim.step(1);
  const t = w.towns.filter(x => x.alive).sort((a, b) => peopleOf(w, b.id).length - peopleOf(w, a.id).length)[0], people = peopleOf(w, t.id);
  for (const n of people) { n.h1loss = 0; if (n.job === J.guard) n.job = J.idle; }
  const prime = n => n.away < 0 && (w.day - n.born) / DAYS_PER_YEAR >= 18 && (w.day - n.born) / DAYS_PER_YEAR < GUARD_MAX_AGE; // a retired person leaves his job at the day's start
  const fams = householdsOf(w, people), guard = fams.find(f => f.some(prime)).find(prime), payers = fams.filter(f => !f.includes(guard)).slice(0, PAYERS);
  guard.job = J.guard; guard.bp[J.guard] = GUARD_BELIEF; guard.coin = 0;
  for (const f of payers) { for (const n of f) { n.coin = 0; n.ties = {...n.ties}; } f[0].coin = PAYER_COIN; f[0].h1loss = loss; }
  for (const a of payers) for (const b of payers) if (a !== b) a[0].ties[b[0].id] = 1;
  return {sim, w, t, guard, payers};
}
const guardRows = (w, g) => w.events.filter(e => e.kind === "paid" && e.data.what === "hire1_guard" && e.data.payee === g.id);

// 5. Three tied households, none of which could pay a guard alone, pay one together; the escort goes to their traders only.
const G = guardScene(GUARD_LOSS);
G.sim.step(1);
const gr = guardRows(G.w, G.guard), heads = new Set(G.payers.map(f => f[0].id));
check(G.w.h1 && G.w.h1.hires.guard === 1 && G.w.h1.groups.shared === 1, "world: one guard-day was hired and paid by a group of tied households (" + (G.w.h1 ? JSON.stringify(G.w.h1.groups) : "no counters") + ")");
check(gr.length === PAYERS && gr.every(e => heads.has(e.data.payer)) && G.guard.coin > 0, "world: each of the " + PAYERS + " payers paid his own share (" + gr.map(e => e.data.coin).join("+") + " coin) and the guard holds " + G.guard.coin);
check(G.guard.h1for && G.guard.h1for.heads.length === PAYERS && G.guard.h1for.heads.every(h => heads.has(h)), "world: the guard serves exactly the households that paid him today");

// 6. No raid loss, no guard post: nobody pays, the guard is not hired.
const N = guardScene(0);
N.sim.step(1);
check(N.w.h1 && N.w.h1.hires.guard === 0 && guardRows(N.w, N.guard).length === 0 && N.w.h1.unfilled.guard > 0, "world: households with no raid loss pay no guard (hires " + (N.w.h1 ? N.w.h1.hires.guard : "no counters") + ")");
ID.v9.hire1 = 0;

if (failed) { console.log(failed, "FAILED"); process.exit(1); }
console.log("all ok");

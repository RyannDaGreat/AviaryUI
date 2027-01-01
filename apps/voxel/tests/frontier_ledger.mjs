// Frontier v9 event ledger (ledger.js, theory1 spec step 1). Tests the four checks of the spec on a few seeds (the 96 seeds x 100 years run is agents/.scratchpad/kernel1/sweep_ledger.mjs):
// S1a every event conserves (the grammar rejects what does not), S1b each day's snapshot change equals the day's events (and the audit CATCHES a change that bypasses the ledger: negative controls),
// S1c the trajectory digest is the same with the switch off and on, S1d no town is ever a holder, owner, payer or payee. Run: node tests/frontier_ledger.mjs  (env LEDGER_SEEDS, LEDGER_YEARS, FRONTIER_V9_SWITCHES)
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q, GOOD, GOODS} from "../src/game/frontier/v9/data.js";
import {GOOD_ROWS} from "../src/game/frontier/v9/goods_table.js";
import {BUILD} from "../src/game/frontier/v9/data.js";
import {addProject, finish} from "../src/game/frontier/v9/sim.js";
import {damageBuilding} from "../src/game/frontier/v9/damage.js";
import {handLaid, laidOf, itemsHeld, auditAllBuildings} from "../src/game/frontier/v9/buildings.js";
import {openPool, poolDeposit, poolPayOut, handCustody, closePool} from "../src/game/frontier/v9/pools.js";
import {itemOf, POOL as led2POOL, BLD, apply, startLedger, endOfDay, ledgerOf, snapshotOf, diffBooks, COIN, PERSON, goodQty, P, L, G0, AT, OUT, SRC, SNK, EPS} from "../src/game/frontier/v9/ledger.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const SEEDS = +(process.env.LEDGER_SEEDS ?? 3), YEARS = +(process.env.LEDGER_YEARS ?? 12);
const v9 = iterations.v9;

/** Command. A fresh world with a strict ledger that keeps its events (the switch is set only while it is created). */
function fresh(seed) { ID.v9.ledger.on = 0; const sim = v9.create(seed), w = sim.world; startLedger(w, {strict: false, keepEvents: true}); return {sim, w, led: ledgerOf(w)}; }

// ---- item names come from goods_table (no second map in the ledger)
{
  check(G.plank !== undefined && itemOf(G.plank) === GOOD.plank.item, "itemOf reads the goods table row");
  check(GOODS.every((id, g) => itemOf(g) === GOOD_ROWS[g].item), "itemOf agrees with every goods_table row (stone is " + itemOf(G.stone) + ", not a second map's name)");
  let threw = false; try { itemOf(999); } catch (e) { threw = e.message.includes("999"); }
  check(threw, "itemOf throws for an unknown good");
}

// ---- buildings counted in items (buildings.js): laying, completing, damage, repair, salvage, a replaced mend
{
  const {w, led} = fresh("l-build"), t = w.towns[0], cost = BUILD.house.cost, sum = items => Object.values(items).reduce((s, v) => s + v, 0);
  const lay = (p, share = 1) => { for (const g in p.need) { const before = p.need[g]; p.need[g] -= p.cost0[g] * share; handLaid(w, t, p, g, before); } };
  const held = b => Object.fromEntries(GOODS.map((g, i) => [g, led.bld.cust.get(goodQty(i))?.get(BLD(t, b).c) ?? 0]).filter(([, v]) => v > 0));
  const p = addProject(t, {kind: "house"}, BUILD.house);
  lay(p, 0.5);
  check(sum(laidOf(p)) === sum(p.cost0) / 2 && endOfDay(w).length === 0, "a building under construction holds the items laid so far (half the house), the audit is clean");
  lay(p, 0.5); p.ready = true; finish(w, t, p);
  const house = t.built.at(-1);
  check(house.kind === "house" && Object.keys(cost).every(g => Math.abs(held(house)[g] - cost[g] * Q) < 1e-6) && endOfDay(w).length === 0, "a finished house holds every item laid into it (" + JSON.stringify(itemsHeld(w, t)[BLD(t, house).c]) + "), the audit is clean");
  const full = sum(held(house));
  damageBuilding(w, t, house.id, 0.5);
  check(Math.abs(sum(held(house)) - full * 0.75) < 1e-6 && endOfDay(w).length === 0 && led.byKind.get("decay").sum > 0, "damage 0.5 destroys REPAIR_SHARE x 0.5 of the items (sink decayed) and the rest stays as rubble");
  const mend = t.projects.find(x => x.mend === house.id);
  lay(mend); mend.ready = true; finish(w, t, mend);
  check(house.damage === 0 && sum(held(house)) >= full - 1e-6 && endOfDay(w).length === 0, "the mend lays the missing items: the building holds its full strength again (" + sum(held(house)) / Q + " units, was " + full / Q + ")");
  { // a like-for-like mend (the store has planks and stone): the sim rounds the materials up to whole units, the building keeps only what it lacked and the rest is booked leftover
    for (const g of [G.plank, G.stone]) { t.stock[g] += 100 * Q; apply(w, "made", goodQty(g), 100 * Q, SRC("work", "test"), G0(t)); } // the store gets the materials, booked
    const pn = addProject(t, {kind: "house"}, BUILD.house); lay(pn); pn.ready = true; finish(w, t, pn);
    const h2 = t.built.at(-1), before = sum(held(h2)), leftover0 = led.byKind.get("mend_surplus")?.sum ?? 0;
    damageBuilding(w, t, h2.id, 0.3);
    const m2 = t.projects.find(x => x.mend === h2.id);
    check(Object.keys(m2.cost0).every(g => g in cost), "the second mend is like for like (" + JSON.stringify(m2.cost0) + ")");
    lay(m2); m2.ready = true; finish(w, t, m2);
    check(Math.abs(sum(held(h2)) - before) < 1e-6 && (led.byKind.get("mend_surplus")?.sum ?? 0) > leftover0 && endOfDay(w).length === 0, "a like-for-like mend conserves: the building holds exactly what it held before (" + sum(held(h2)) / Q + " units), the rounding is booked leftover");
  }
  damageBuilding(w, t, house.id, 0.25); const replaced = t.projects.find(x => x.mend === house.id);
  lay(replaced, 0.5); damageBuilding(w, t, house.id, 0.25);
  check(led.byKind.get("dropped_project").sum > 0 && endOfDay(w).length === 0, "a mend replaced by a bigger damage loses what was laid in it (sink lost), booked");
  damageBuilding(w, t, house.id, 1);
  check(house.ruined && endOfDay(w).length === 0, "a ruin leaves the remains (half the items) in the building");
  const rebuild = t.projects.find(x => x.kind === "repair" && !x.mend && x.what === "house");
  lay(rebuild); rebuild.ready = true; finish(w, t, rebuild);
  check(!house.ruined && endOfDay(w).length === 0 && auditAllBuildings(w).length === 0, "the repair project lays the other half and the ruin stands again; the audit over EVERY building and project is clean");
  const a = addProject(t, {kind: "house"}, BUILD.house); lay(a, 0.25); a.need[Object.keys(a.need)[0]] -= 100;
  check(endOfDay(w).some(d => d.key.includes("bp")), "bypass caught: a project's need fell with no event");
  const b2 = t.built.find(x => x.kind === "workplace" && !x.ruined) ?? t.built.find(x => x.kind === "house" && x !== house && !x.ruined);
  b2.damage = 0.4;
  check(endOfDay(w).some(d => d.key.includes("|b" + t.id + ":" + b2.id)), "bypass caught: a building's damage changed with no event");
  const {w: w2, led: led2} = fresh("l-build2"), t2 = w2.towns[0];
  check(auditAllBuildings(w2).length === 0 && t2.built.length > 0, "the opening world's buildings and projects are the opening balance: nothing to find on day 0 (" + t2.built.length + " buildings)");
}

// ---- pooled coin: a named holder with a custodian and claimants (pools.js); coin nobody holds is counted every day
{
  const throwsWith = (fn, text) => { try { fn(); } catch (e) { return e.message.includes(text); } return false; };
  const {w, led} = fresh("l-pool"), [ann, bo, cy] = w.living;
  ann.coin = bo.coin = 50; startLedger(w, {strict: true, keepEvents: true});
  const pool = openPool(w, {name: "escrow of order 1", custodian: cy.id}), L2 = ledgerOf(w);
  const coinOf = (book, key) => book.get(COIN).get(key) ?? 0;
  poolDeposit(w, pool, ann, 12, "escrow"); poolDeposit(w, pool, bo, 8, "escrow");
  check(ann.coin === 38 && pool.coin === 20 && pool.claims[ann.id] === 12, "a deposit moves coin from the person into the pool and records their claim");
  check(coinOf(L2.cust, "p" + ann.id) === 38 && coinOf(L2.cust, "pool:" + pool.id) === 20 && coinOf(L2.claim, "p" + ann.id) === 50, "custody moved to the pool; the depositor's claim is unchanged (custody and claim are separate)");
  check(endOfDay(w).length === 0 && L2.unheld.days === 0, "the day-end audit finds no mismatch and no unheld coin with a pool held by a living custodian");
  poolPayOut(w, pool, ann, bo, 5, "escrow_paid"); poolPayOut(w, pool, bo, bo, 8, "escrow_refund");
  check(bo.coin === 50 - 8 + 5 + 8 && pool.coin === 7 && endOfDay(w).length === 0, "a pay-out to someone else and a refund to the claimant move custody and claim; the audit is clean");
  check(throwsWith(() => poolPayOut(w, pool, ann, bo, 8, "x"), "within the claimant's share"), "paying out more than the claimant's share throws");
  check(throwsWith(() => poolDeposit(w, pool, ann, 2.5, "x"), "whole number"), "a deposit must be whole coin");
  check(throwsWith(() => poolDeposit(w, pool, ann, ann.coin + 1, "x"), "whole number"), "a deposit above what the person has throws");
  check(throwsWith(() => openPool(w, {name: "", custodian: cy.id}), "needs a name"), "a pool needs a name");
  check(throwsWith(() => openPool(w, {name: "x", custodian: 1e9}), "living person"), "a pool needs a living custodian");
  check(throwsWith(() => closePool(w, pool), "empty pool"), "a pool that holds coin cannot be closed");
  check(throwsWith(() => led2POOL({id: 9, name: "", custodian: 1}, 1), "needs a name"), "the pool holder constructor needs a name");
  pool.coin += 1;
  check(throwsWith(() => endOfDay(w), "add up to"), "a pool whose claims do not add up to its coin throws at the audit");
  pool.claims[ann.id] += 1;
  const found = endOfDay(w); pool.coin -= 1; pool.claims[ann.id] -= 1;
  check(found.some(d => d.key.includes("pool:")) && found.some(d => d.which === "claim"), "bypass caught: coin and claim changed inside a pool without an event");
  endOfDay(w);
  cy.alive = false;
  endOfDay(w);
  check(L2.unheld.days === 1 && L2.unheld.coin === 7, "a pool whose custodian is dead is coin nobody holds: counted (day and coin)");
  cy.alive = true; handCustody(w, pool, bo.id); endOfDay(w);
  check(L2.unheld.days === 1, "after custody passes to a living person it is not counted again");
  poolPayOut(w, pool, ann, ann, 7, "escrow_refund"); closePool(w, pool);
  check(w.pools.length === 0 && endOfDay(w).length === 0, "an emptied pool closes");
  w.towns[0].treasury = 4; endOfDay(w);
  check(L2.unheld.days === 2 && L2.unheld.examples.at(-1).name === "treasury0", "coin in a town treasury is unheld coin: counted");
}

// ---- S1a: the grammar. Every rejected event is counted as a violation; a good event is booked.
{
  const {w, led} = fresh("l-grammar"), a = w.living[0], b = w.living[1], t = w.towns[0];
  const bad = (label, fn) => { const v = led.violations.count; fn(); check(led.violations.count > v, "rejected: " + label); }; // (an overdraft is reported twice: custody and claim)
  bad("a negative amount", () => apply(w, "x", COIN, -1, P(a), P(b)));
  bad("NaN", () => apply(w, "x", COIN, NaN, P(a), P(b)));
  bad("coin lying on the ground", () => apply(w, "x", COIN, 1, P(a), G0(t)));
  bad("coin held by a listing", () => apply(w, "x", COIN, 1, P(a), L(t, b.id)));
  bad("a person held by a person", () => apply(w, "x", PERSON, 1, P(a), P(b)));
  bad("goods held by a place", () => apply(w, "x", goodQty(G.grain), 1, P(a), AT(0)));
  bad("a sink that gives", () => apply(w, "x", COIN, 1, SNK("eaten"), P(b)));
  bad("a source that takes", () => apply(w, "x", COIN, 1, P(a), SRC("work", "farmer")));
  bad("more than the holder has", () => apply(w, "x", COIN, a.coin + 1, P(a), P(b)));
  let threw = false; try { SNK("fell_from_the_sky"); } catch (e) { threw = true; }
  check(threw, "an unregistered sink name throws");
  threw = false; try { SRC("town_treasury"); } catch (e) { threw = true; }
  check(threw, "an unregistered source name throws");
  const before = led.cust.get(COIN).get(P(a).c);
  apply(w, "paid", COIN, 1, P(a), P(b));
  check(led.cust.get(COIN).get(P(a).c) === before - 1 && led.claim.get(COIN).get(P(b).o) >= 1, "a good payment moves custody and claim by the amount");
  apply(w, "theft", goodQty(G.grain), 0, P(a), P(b));
  check(P(a).c === P(a).o && L(t, 5).c !== L(t, 5).o && G0(t).o === "-", "custody and claim are separate fields (a stall listing is held at the stall, owned by its seller; the ground is owned by nobody)");
}

// ---- S1b: negative controls. A change made behind the ledger's back must be reported, with its holder.
{
  const control = (label, mutate, expectKey) => {
    const {sim, w, led} = fresh("l-control");
    mutate(w);
    sim.step(1);
    const keys = [...led.mismatches.byKey.keys()];
    check(led.mismatches.count > 0 && keys.some(k => k.includes(expectKey)), "bypass caught: " + label + " (" + keys.slice(0, 2).join("; ") + ")");
  };
  control("a person's coin changed", w => { w.living[0].coin += 1; }, "coin");
  control("a person's store changed", w => { w.living[0].hold[G.grain] += 7; }, "g:grain");
  control("the stall's stock changed", w => { w.towns[0].stock[G.wood] += 5; }, "g:wood");
  control("a person's town changed", w => { w.living[0].town = (w.living[0].town + 1) % w.towns.length; }, "person");
  control("the frontier's account changed", w => { w.outside += 3; }, "coin");
  control("a town holds coin (treasury)", w => { w.towns[0].treasury = 4; }, "coin");
}

// ---- S1b + S1c + S1d on real runs: ledger on (strict: the first violation throws) against ledger off
const SWITCH_SETS = [process.env.FRONTIER_V9_SWITCHES ?? "", "adopt=1,feed=1,own=1,shop=1,order=1,diy=1,meals=1", "adopt=1,feed=1,own=1,shop=1,order=1,diy=1,meals=1,garden=1,help=1,hire=1,need=1,keepValue=1,bake=1", "adopt=1,feed=1,own=1,shop=1,order=1,diy=1,meals=1,cargoOnce=1,exactLoss=1,travellerEats=1", "adopt=1,feed=1,own=1,shop=1,order=1,diy=1,meals=1,items=1"]; // items last: applyItems rewrites the goods, jobs and house cost for good, so every later set would run on the items base
const savedOn = ID.v9.ledger.on;
for (const spec of SWITCH_SETS) {
  const parts = spec.split(",").filter(Boolean);
  const names = []; for (const p of parts) names.push(p.split("=")[0]);
  ID.v9.feed.on = ID.v9.ownFirst = ID.v9.adoptMonthly = ID.v9.diy = ID.v9.garden = ID.v9.help = ID.v9.needBid.on = ID.v9.shop = ID.v9.order = ID.v9.meals.on = ID.hire.on = ID.v9.keepValue = ID.v9.bake = ID.v9.cargoOnce.on = ID.v9.exactLoss.on = ID.v9.travellerEats.on = 0;
  const {applySwitches} = await import("../src/game/frontier/v9/data.js");
  applySwitches(spec);
  let mism = 0, viol = 0, events = 0, differ = 0;
  for (let s = 0; s < SEEDS; s++) {
    const seed = "t-led" + s;
    ID.v9.ledger.on = 0; const off = v9.create(seed); off.step(YEARS * 12);
    ID.v9.ledger.on = 1; const on = v9.create(seed), w = on.world;
    startLedger(w, {strict: true, keepEvents: true}); // strict: a violation throws with the event that broke it
    on.step(YEARS * 12);
    const led = ledgerOf(w);
    mism += led.mismatches.count; viol += led.violations.count; events += led.count;
    if (off.hash() !== on.hash()) differ++;
    check(led.events.every(e => !/^(t|e|w)\d/.test(e.from.split("/")[0]) && !/^(t|e|w)\d/.test(e.to.split("/")[0]) && !/^(t|e|w)\d/.test(e.from.split("/")[1]) && !/^(t|e|w)\d/.test(e.to.split("/")[1])), "no event of " + seed + " has a town, treasury, escrow or works as payer, payee, holder or owner (" + led.events.length + " events)");
    if (ID.v9.cargoOnce.on && ID.v9.exactLoss.on) check(led.events.every(e => e.kind !== "lapse" && !e.from.startsWith("src:unaccounted")), "with cargoOnce and exactLoss on, " + seed + " has no copied cargo and no ownership lost by rounding (no lapse event, no unaccounted source)");
    check(led.unheld.days === 0, "no coin sat in a town-level or unnamed holder, or in a pool nobody held, on any day of " + seed + " (" + led.unheld.days + " days, " + led.days + " audited)");
    check(auditAllBuildings(w).length === 0, "every building and project of " + seed + " holds exactly the items the world implies at the end (" + (led.byKind.get("completed")?.n ?? 0) + " completions, " + (led.byKind.get("decay")?.n ?? 0) + " decays, " + (led.byKind.get("laid_by_hand")?.n ?? 0) + " hand-laid, " + (led.byKind.get("founding")?.n ?? 0) + " founding events)");
    check(w.towns.every(t => t.treasury === 0 && t.bounties.every(b => !b.escrow) && t.projects.every(p => !p.coin)), "no town holds coin at the end of " + seed);
  }
  const label = "[" + (spec || "v9 defaults") + "] " + SEEDS + " seeds x " + YEARS + " years: ";
  check(viol === 0, label + "S1a every event conserves and names its sources and sinks (" + events + " events, " + viol + " violations)");
  check(mism === 0, label + "S1b each day's snapshot change equals the day's events (" + mism + " bypassing changes)");
  check(differ === 0, label + "S1c the trajectory digest is the same with the switch off and on (" + differ + " seeds differ)");
}
ID.v9.ledger.on = savedOn;
console.log(failed ? failed + " FAILED" : "all ledger checks passed");
process.exit(failed ? 1 : 0);

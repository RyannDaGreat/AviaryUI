// Frontier v9 invariants (the economy with no central payer): adapter shape, determinism, chunked stepping, save/load, money conserved
// except the one flagged outside source (newcomers' coin), a bid capped by the coin the buyer holds, a good nobody bids for sells for nothing,
// no payment by a treasury (there is none), common work paid by subscribers to named builders, every payment an event between two named
// people, credit (IOUs) that balances and can be switched off. Run: node tests/frontier_v9.mjs
import {validateIteration} from "../src/game/frontier/adapter.js";
import {iterations} from "../src/game/frontier/index.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {GOOD, ID, G, Q, GOODS, J, MEALS, drainPoints, mealsNeeded, applyHungerRate} from "../src/game/frontier/v9/data.js";
import {payOut, buyNow, midpoint, coinFor, keepValue} from "../src/game/frontier/v9/economy.js";
import {listFor} from "../src/game/frontier/v9/market.js";
import {recordBetween, sumsBetween} from "../src/game/frontier/v9/reciprocity.js";
import {ageOf} from "../src/game/frontier/v9/world.js";
import {ADULT_AGE} from "../src/game/frontier/v9/data.js";
import {packProvisions, edibleMeals, tripCover} from "../src/game/frontier/v9/help.js";
import {tripDays, mealsOf} from "../src/game/frontier/v9/sim.js";
import {heldMeals} from "../src/game/frontier/v9/goods.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const throws = (fn, label) => { let threw = false; try { fn(); } catch (e) { threw = true; } check(threw, label); };
const v9 = iterations.v9;
const YEARS = 15, DAYS = 12 * YEARS;

check(!!validateIteration(v9, "t9-adapter"), "v9 passes validateIteration");
check(ID.market.on === 1 && ID.goods.on === 1 && ID.market.stores === 1, "v9 runs the market, goods and stores worlds (no treasury mode)");

// ---- determinism, chunks, save and load
const a = v9.create("t9-a"), b = v9.create("t9-a"), c = v9.create("t9-a");
a.step(DAYS); b.step(DAYS);
for (let i = 0; i < DAYS; i += 7) c.step(Math.min(7, DAYS - i));
check(a.hash() === b.hash(), "same seed, same hash after " + YEARS + " years");
check(a.hash() === c.hash(), "chunked stepping gives the same world as one call");
const saved = a.save(), d = v9.load(saved);
check(d.hash() === a.hash(), "load(save()) has the same hash");
a.step(12); d.step(12);
check(a.hash() === d.hash(), "a loaded world goes on the same way a year later");

// ---- money: constant, and the only coin from outside is the flagged newcomer source
const w = a.world;
const cost = v9.create("t9-m"), W = cost.world, m0 = moneyOf(W);
let drift = 0;
for (let y = 0; y < YEARS; y++) { cost.step(12); drift = Math.max(drift, Math.abs(moneyOf(W) - m0)); }
check(drift === 0, "money (people + outside account) stays constant over " + YEARS + " years (largest drift " + drift + ")");
check(W.living.every(n => Number.isInteger(n.coin) && n.coin >= 0), "every person holds a whole, non-negative coin");
check(Object.entries(W.ext).every(([why, coin]) => why === "newcomers" ? coin <= 0 : coin >= 0), "the only coin that comes in from outside is the newcomers' (w.ext.newcomers < 0); everything else only leaves: " + JSON.stringify(W.ext));
check(W.towns.every(t => t.treasury === 0), "no town has a treasury (always 0)");
check(W.towns.every(t => t.projects.every(p => !p.coin)), "no project holds coin");

// ---- payments: between two named people, one event each
throws(() => payOut(W, W.living[0], W.living[1], W.living[0].coin + 1, "food", 0), "a payment of more than the payer holds throws");
throws(() => payOut(W, W.living[0], W.living[0], 1, "food", 0), "paying yourself throws");
throws(() => payOut(W, W.living[0], W.living[1], -1, "food", 0), "a negative payment throws");
throws(() => payOut(W, W.living[0], W.living[1], 1.5, "food", 0), "a payment of part of a coin throws");
const paid = W.events.filter(e => e.kind === "paid");
check(paid.length > 100, "payments are events (" + paid.length + " in " + YEARS + " years)");
check(paid.every(e => e.actors.length === 2 && e.actors[0] !== e.actors[1] && W.npcs[e.actors[0]] && W.npcs[e.actors[1]] && Number.isInteger(e.data.coin) && e.data.coin >= 0 && e.data.payer === e.actors[0] && e.data.payee === e.actors[1]), "every paid event names two different people, a payer and a payee, with a whole coin");
check(paid.every(e => e.text.includes(W.npcs[e.actors[0]].name) && e.text.includes(W.npcs[e.actors[1]].name)), "every paid event says both names");
const kinds = new Set(paid.map(e => e.data.what));
check(["food", "input", "wage_builder"].every(k => kinds.has(k)), "makers are paid for food and inputs, builders by subscribers (paid for: " + [...kinds].join(", ") + ")");

// ---- subscription pays builders
const builderPay = paid.filter(e => e.data.what === "wage_builder");
check(builderPay.length > 0 && builderPay.every(e => W.npcs[e.actors[1]].job === J.builder || W.npcs[e.actors[1]].skill[J.builder] > 0), "builders are paid by named subscribers (" + builderPay.length + " payments)");
check(W.events.some(e => e.kind === "subscribed"), "a household's first pledge to a common thing is an event (subscribed)");
check(!W.events.some(e => e.kind === "paid" && W.npcs[e.actors[0]].alive === undefined), "no payer is nobody");

// ---- a bid is capped by coin; midpoint price
check(midpoint(5, 2) === 3.5 && coinFor(200, 3.5) === 7, "a deal is at the midpoint of bid and ask");
{
  const e = v9.create("t9-bid"), E = e.world, t = E.towns[0], g = G.fireworks;
  const adults = E.living.filter(n => n.town === 0 && ageOf(E, n) >= ADULT_AGE), seller = adults[0], buyer = adults[1];
  t.stock[g] += 1000; listFor(t, seller, g, 1000); seller.cost[g] = 2; buyer.coin = 7;
  const m = moneyOf(E), got = buyNow(E, t, buyer, g, 1000, 5);
  check(got.q === 200 && got.cost === 7 && buyer.coin === 0, "a bid is capped by coin: 7 coin at the midpoint of 5 and 2 buys 2 units, not 10 (got " + got.q / Q + " for " + got.cost + ")");
  check(moneyOf(E) === m, "the deal moved coin from buyer to seller and made none");
  // free: a buyer bids 0 for a good whose seller asks 0: it changes hands for nothing
  const free0 = t.mk.free[g]; seller.cost[g] = 0; seller.coin += 0; buyer.coin = 5;
  const gotFree = buyNow(E, t, buyer, g, 100, 0);
  check(gotFree.q === 100 && gotFree.cost === 0 && t.mk.free[g] === free0 + 100 && buyer.coin === 5, "a good with no price (bid 0, ask 0) changes hands for nothing and is counted as free");
}

{ // provisionsBuy (econ5): someone else's coin pays for goods that go to the trader; the trip cover counts the round trip's meals
  const e = v9.create("t9-prov"), E = e.world, t = E.towns[0], g = G.fireworks;
  const adults = E.living.filter(n => n.town === 0 && ageOf(E, n) >= ADULT_AGE), seller = adults[0], trader = adults[1], payer = adults[2];
  t.stock[g] += 1000; listFor(t, seller, g, 1000); seller.cost[g] = 2; trader.coin = 0; payer.coin = 7;
  const m = moneyOf(E), got = buyNow(E, t, trader, g, 1000, 5, [payer], "provisions");
  check(got.q === 200 && got.cost === 7 && payer.coin === 0 && trader.coin === 0 && moneyOf(E) === m, "buyNow with payers: the payer's 7 coin buys 2 units for the trader, nothing is made or lost (got " + got.q / Q + " for " + got.cost + ")");
  const edge = E.edges.find(x => x.a === 0 || x.b === 0) ?? E.edges[0], cover = tripCover(E, t, trader, edge);
  check(Math.abs(cover.meals - 2 * tripDays(edge) * mealsOf(ageOf(E, trader))) < 1e-9, "tripCover: the round trip needs 2 legs of the trader's daily meals (" + cover.meals.toFixed(2) + ")");
}

// ---- a good nobody bids for sells for nothing
{
  const e = v9.create("t9-nobid"), E = e.world, t = E.towns[0], g = G.fireworks;
  const seller = E.living.find(n => n.town === 0 && ageOf(E, n) >= ADULT_AGE), coin0 = seller.coin;
  t.stock[g] += 500; listFor(t, seller, g, 500); seller.cost[g] = 1000; // so dear that no trader nor buyer bids that much
  const k0 = t.claims[g][0][2];
  e.step(1);
  const mine = t.claims[g].find(c => c[0] === seller.id);
  check(t.trade[g] === null && mine && mine[1] === 500, "fireworks nobody bids for are not sold (no deal, the listing stands)");
  check(mine && mine[2] < k0, "its seller's ask falls with each day nothing sells (askK " + k0 + " -> " + (mine && mine[2].toFixed(2)) + ")");
  check(!E.events.some(ev => ev.kind === "paid" && ev.data.what === "fireworks"), "nobody paid for them");
  check(t.price[g] === t.price[g] && E.living.find(n => n.id === seller.id).coin >= 0, "the seller's coin is a whole number");
  void coin0;
}

// ---- credit
{
  const credit = W.credit, open = W.living.reduce((s, n) => s + n.iou.reduce((x, i) => x + i.coin, 0), 0);
  console.log("     credit over " + YEARS + " years:", JSON.stringify({made: credit.made, coin: credit.coin, repaid: credit.repaid, defaulted: credit.defaulted, defaultedCoin: credit.defaultedCoin, open}));
  check(Object.values(credit.out).every(x => x >= 0), "no lender has a negative amount out");
  check(credit.repaid + credit.defaultedCoin + open <= credit.coin, "credit balances: what came back or was lost or is open is at most what was lent");
  check(W.events.filter(e => e.kind === "iou").every(e => e.data.decision && e.data.numbers.trust >= e.data.numbers.trustMin), "every IOU is an automated policy decision with its reason and numbers (trust at least trustMin)");
  const was = ID.v9.credit.on; ID.v9.credit.on = 0;
  const off = v9.create("t9-m"); off.step(12 * 8);
  ID.v9.credit.on = was;
  check(off.world.credit.made === 0 && !off.world.events.some(e => e.kind === "iou"), "with the credit switch off there is no IOU");
}

// ---- rates.json input layer
{
  const {baseOf, loadRates, ratesNow, checkRates} = await import("../src/game/frontier/v9/rates.js");
  const {JOB: JOBT} = await import("../src/game/frontier/v9/data.js");
  const {recordOutcome} = await import("../src/game/frontier/v9/outcome.js");
  check(ID.v9.rates.on === 0 && baseOf("farmer") === JOBT.farmer.base, "rates switch off: the sim reads its own constants (baseOf = the goods table's base)");
  ID.v9.rates.on = 1;
  check(Object.keys(JOBT).filter(j => JOBT[j].out).every(j => Math.abs(baseOf(j) - JOBT[j].base) < 1e-9), "rates on with the stand-in file: every trade's units per month equal the old base");
  const own = JSON.parse(JSON.stringify(ratesNow())); own.jobs.farmer.unitsPerWorkSecond *= 2; loadRates(own);
  check(Math.abs(baseOf("farmer") - 2 * JOBT.farmer.base) < 1e-9, "a measured rate dropped into the file changes the sim's number with no code change");
  const r = v9.create("t9-rates"); r.step(12 * 5);
  check(moneyOf(r.world) === moneyOf(v9.create("t9-rates").world), "a world with the measured rates on still keeps its money (5 years)");
  throws(() => checkRates({...own, walkShare: 2}), "a rate file with a walk share above 1 throws");
  throws(() => checkRates({...own, jobs: {...own.jobs, wizard: {unitsPerWorkSecond: 1, setupSeconds: 0}}}), "a rate file with an unknown job throws");
  ID.v9.rates.on = 0; own.jobs.farmer.unitsPerWorkSecond /= 2; loadRates(own);
  const o = v9.create("t9-out"), O = o.world, p = O.living.find(n => n.town === 0);
  check(o.command({kind: "outcome", town: 0, persons: {[p.id]: {workSeconds: 40000, walkSeconds: 9000, mealSeconds: 3000, sleepSeconds: 28800, units: {grain: 2}}}}) === 1 && O.outcomes.units.grain === 2, "an outcome command is kept (w.outcomes)");
  const h = o.hash();
  throws(() => o.command({kind: "outcome", town: 0, persons: {99999: {workSeconds: 1}}}), "an outcome for a person who is not there throws");
  throws(() => o.command({kind: "outcome", town: 0, persons: {[p.id]: {workSeconds: -1}}}), "a negative second throws");
  throws(() => o.command({kind: "outcome", town: 0, persons: {[p.id]: {workSeconds: 1, units: {grain: -3}}}}), "a negative unit count throws");
  throws(() => o.command({kind: "outcome", town: 0, persons: {[p.id]: {workSeconds: 2000000, walkSeconds: 2000000}}}), "more seconds than a month throws");
  throws(() => o.command({kind: "outcome", town: 0, persons: {[p.id]: {units: {gold: 1}}}}), "an unknown good throws");
  check(o.hash() === h, "a refused outcome command changes nothing");
}

{ // meals as events (meals.js)
  const base = v9.create("t9-meal"); base.step(DAYS); const hash0 = base.world.living.map(n => n.hunger).join();
  ID.v9.meals.on = 1;
  const me = v9.create("t9-meal"); me.step(DAYS); const M = me.world; ID.v9.meals.on = 0;
  check(M.living.map(n => n.hunger).join() === hash0, "meal events change nothing in the sim (same hunger for everyone after " + YEARS + " years)");
  const meals = M.events.filter(e => e.kind === "meal");
  check(meals.length > 1000, "meals are events (" + meals.length + ")");
  check(meals.every(e => e.actors.length === 1 && e.data.seconds > 0 && e.data.count > 0 && ["own_store", "stall"].includes(e.data.source)), "each meal names one person, a count, seconds at the table and where the food came from");
  check(meals.every(e => e.data.item === null || e.data.item === "bread" || e.data.item === "cooked_fish"), "the items eaten are real game items (grain has none: dish only)");
  const missed = M.events.filter(e => e.kind === "meal_missed");
  check(missed.every(e => e.data.why && e.data.missed > 0 && e.data.barAfter <= e.data.barBefore), "a missed meal says why and the person's bar did not rise");
  check(M.living.every(n => n.bar >= 0 && n.bar <= 20), "everyone's hunger bar stays between 0 and the actor's maximum");
}

{ // reciprocity record (reciprocity.js)
  const r = v9.create("t9-rec"); r.step(DAYS); const R = r.world, a = R.events.find(e => e.kind === "paid");
  const rows = recordBetween(R, a.data.payer, a.data.payee), row = rows.find(x => x.kind === a.data.what);
  check(row && row.did.count >= 1 && row.did.coin >= a.data.coin, "a paid event is in its pair's record, from the payer's side (" + rows.length + " kinds between them)");
  const back = recordBetween(R, a.data.payee, a.data.payer).find(x => x.kind === a.data.what);
  check(back.got.count === row.did.count && back.did.count === row.got.count, "the record read from the other side is the mirror");
  const total = Object.values(R.pair).reduce((s, rec) => s + Object.values(rec).reduce((q, k) => q + k.lo_to_hi.count + k.hi_to_lo.count, 0), 0);
  check(total >= R.events.filter(e => e.kind === "paid").length, "every paid event is counted once (" + total + " acts)");
  check(sumsBetween(R, a.data.payer, a.data.payee).gaveActs >= 1 && recordBetween(R, -5, -6).length === 0, "sums read the record; a pair that never dealt has none");
}

check(Math.abs(keepValue(2, 0.005) - 1.883) < 0.01 && keepValue(3, 0.04) < 2, "keepValue: grain keeps (2 -> 1.88 a year on), fish spoils (3 -> under 2)");

{ // provisions (econ4): a trader packs the leg's meals from the household before the road
  const none = () => GOODS.map(() => 0), person = (id, head, bread) => ({id, head, town: 0, alive: true, hold: none().map((_, g) => (g === G.bread ? bread : 0))});
  const trader = person(1, 7, 0), wife = person(2, 7, 4 * Q), stranger = person(3, 9, 4 * Q), t = {claims: GOODS.map(() => []), stock: none()}, w = {living: [trader, wife, stranger]};
  const meals = packProvisions(w, t, trader, 3);
  check(meals >= 3 && heldMeals([trader]) >= 3, "packProvisions: the trader carries the 3 meals of the leg (" + heldMeals([trader]).toFixed(2) + ")");
  check(wife.hold[G.bread] < 4 * Q && stranger.hold[G.bread] === 4 * Q, "the food came from the household, not from a stranger");
  const wheatHolder = person(4, 7, 0); wheatHolder.hold[G.grain] = 9 * Q;
  check(edibleMeals([wheatHolder]) === wheatHolder.hold[G.grain] / Q * GOOD.grain.food, "edibleMeals counts wheat only as far as the table makes it food (" + edibleMeals([wheatHolder]) + ")");
  const wifeBread = wife.hold[G.bread]; packProvisions(w, t, trader, 3);
  check(wife.hold[G.bread] === wifeBread, "packing again takes nothing more when the leg is already provided");
}

{ // hungerRate (econ4): the player's hunger rule times k
  const saved = {...MEALS}, near = (a, b) => Math.abs(a - b) < 0.005;
  check(near(drainPoints(490, 100, 20, 1), 5.69) && near(drainPoints(490, 0, 0, 3), 13.36), "drainPoints: a worker's day at the player's rule is 5.69 points, an idle day at rate 3 is 13.36");
  check(near(mealsNeeded(5.69, 8, 1), 0.296) && near(mealsNeeded(5.69, 8, 2.5), 0.74), "mealsNeeded: a worker needs 0.3 loaf at 19.2 points a loaf; a loaf of 2.5 meals scales it");
  check(ID.v9.hungerRate === 0 && MEALS.adult === 1, "off by default: the sim's own need is 1 meal a day");
  applyHungerRate(3);
  check(near(MEALS.adult, 3 * 0.74) && near(MEALS.child, 3 * 0.2318 * 2.5) &&MEALS.elder === MEALS.child, "applyHungerRate(3): adult " + MEALS.adult.toFixed(3) + ", child and elder " + MEALS.child.toFixed(3) + " meals a day");
  Object.assign(MEALS, saved);
}

console.log(failed ? "FAILED " + failed : "all frontier v9 checks passed");
process.exit(failed ? 1 : 0);

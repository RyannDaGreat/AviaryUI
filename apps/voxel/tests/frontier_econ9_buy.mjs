// econ9: the far buy path (switches kidsBuy and giftWheat; not approved by the owner). kidsBuy: foodPayersOf / foodHolderOf (economy.js) let the coin of a working minor, and a household with no adult, buy food;
// then a far world where a household of one minor with coin and no adult makes a food order only with the switch on. giftWheat: moveFood (help.js) moves wheat, counted at the bread it bakes, when the kiln makes wheat no food. Run: node apps/voxel/tests/frontier_econ9_buy.mjs
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, GOOD, Q, mealsPerUnit} from "../src/game/frontier/v9/data.js";
import {foodPayersOf, foodHolderOf, reserveOf, spendable} from "../src/game/frontier/v9/economy.js";
import {moveFood} from "../src/game/frontier/v9/help.js";
import {heldMeals} from "../src/game/frontier/v9/goods.js";
import {stepOf, takeInMinors} from "../src/game/frontier/v9/orphans.js";
import {ADULT_AGE} from "../src/game/frontier/v9/data.js";
import {ageOf} from "../src/game/frontier/v9/world.js";
import {poolsOf} from "../src/game/frontier/v9/sim.js";
import {billsAudit} from "../src/game/frontier/v9/economy.js";
import {tryCredit} from "../src/game/frontier/v9/credit.js";
import {DAYS_PER_YEAR} from "../src/game/frontier/v9/data.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const adult = {id: 1, coin: 0}, kid = {id: 2, coin: 89}, other = {id: 3, coin: 4};
const withKids = {adults: [adult], members: [adult, kid, {id: 4, coin: 0}]}, orphans = {adults: [], members: [other, kid]};

ID.v9.kidsBuy = 0;
check(foodPayersOf(withKids).length === 1 && foodHolderOf(orphans) === null, "off: only adults pay, and a household with no adult has no holder");
ID.v9.kidsBuy = 1;
check(foodPayersOf(withKids).map(m => m.id).join() === "1,2" && foodPayersOf(withKids).reduce((s, m) => s + m.coin, 0) === 89, "on: the adult and the member who holds coin pay (89 coin); the member with none does not");
check(foodHolderOf(orphans) === kid, "on: a household with no adult is held by its richest member");
check(foodHolderOf(withKids) === adult, "on: a household with an adult is still held by the adult");

const sim = iterations.v9.create("t-buy"), w = sim.world, t = w.towns[0], people = w.living.filter(p => p.town === t.id && p.alive), giver = people[0], taker = people[1];
const WHEAT_UNITS = 6, MEALS_ASKED = 1;
ID.v9.kiln = 1; GOOD.grain.food = 0; // the kiln: wheat is no food, three wheat bake a loaf of one meal
for (const p of [giver, taker]) p.hold.fill(0); giver.hold[G.grain] = WHEAT_UNITS * Q; const WHEAT_FOR_MEAL = Math.ceil(MEALS_ASKED / mealsPerUnit(G.grain) * Q); // wheat (centi) that bakes the meal
check(moveFood(w, t, giver, taker, MEALS_ASKED) === 0 && taker.hold[G.grain] === 0, "off: a giver who holds only wheat gives nothing, whatever his meals count");
const given = moveFood(w, t, giver, taker, MEALS_ASKED, true);
check(Math.abs(given - MEALS_ASKED) < 1e-9 && taker.hold[G.grain] === WHEAT_FOR_MEAL && giver.hold[G.grain] === WHEAT_UNITS * Q - taker.hold[G.grain], "on: one meal asked moves the wheat of one baked meal (" + taker.hold[G.grain] / Q + ") and the giver keeps the rest");
ID.v9.homeBake = 1;
check(Math.abs(heldMeals([taker]) - MEALS_ASKED) < 1e-9, "the recipient counts the wheat as the meal it will bake");


// orphanHome (orphans.js): stepOf is pure; then a minor with no parent or guardian at home is taken in by a sister (kin), or by his parent's friend, and the book says who.
const person = id => ({4: {mother: -1, father: -1}, 5: {mother: -1, father: -1}})[id], FRIEND_TIE = 0.3, THE_TIE = 0.6, FAKE_PARENT = 987654;
check(stepOf({id: 9, mother: 4, father: -1, spouse: -1, ties: {}}, {id: 2, mother: 4, father: 5, spouse: -1}, person, FRIEND_TIE).step === "kin", "stepOf: a sister (same mother) is kin");
check(stepOf({id: 9, mother: -1, father: -1, spouse: -1, ties: {5: THE_TIE}}, {id: 2, mother: 4, father: 5, spouse: -1}, person, FRIEND_TIE).step === "friend", "stepOf: a friend of a parent, by tie");
check(stepOf({id: 9, mother: -1, father: -1, spouse: -1, ties: {}}, {id: 2, mother: 4, father: 5, spouse: -1}, person, FRIEND_TIE) === null, "stepOf: a stranger is no step");
/** Command. A fresh world where the youngest minor of town 0 has no parent or guardian at home and adult `a` is made his sister (kin) or his parent's friend; calls takeInMinors and returns {m, a, w}. */
function taken(as) {
  ID.v9.orphanHome = 1;
  const w2 = iterations.v9.create("t-orphan").world, list = w2.living.filter(p => p.town === 0 && p.alive && p.away < 0), m = list.find(p => ageOf(w2, p) < ADULT_AGE), a = list.find(p => ageOf(w2, p) >= ADULT_AGE && p.id !== m.mother && p.id !== m.father);
  m.mother = m.father = m.guardian = -1; m.spouse = -1;
  for (const p of list) { p.ties = {}; if (p.guardian === m.id) p.guardian = -1; }
  if (as === "kin") { m.mother = FAKE_PARENT; a.mother = FAKE_PARENT; } else { m.mother = FAKE_PARENT; a.ties[FAKE_PARENT] = THE_TIE; }
  for (const p of list) if (p.spouse === m.id) p.spouse = -1;
  const n = takeInMinors(w2, w2.towns[0], list.filter(p => p.alive));
  return {m, a, w: w2, n};
}
const sister = taken("kin"), friend = taken("friend");
check(sister.m.guardian === sister.a.id && sister.w.orphanBook.taken[sister.m.id] === "kin" && sister.w.orphanBook.kin === 1, "world: a minor with no parent at home is taken in by his sister (guardian set, book says kin)");
check(friend.m.guardian === friend.a.id && friend.w.orphanBook.taken[friend.m.id] === "friend" && friend.w.events.some(e => e.kind === "taken_in"), "world: ... or by his parent's friend (book says friend, event taken_in)");
// needFirst (economy.js reserveOf, spendable): a household with no food holds back a month of meals from hearth wood, and wood too from every other order.
const w3 = iterations.v9.create("t-need").world, list3 = w3.living.filter(p => p.town === 0 && p.alive && p.away < 0), pool3 = poolsOf(w3, list3).all.find(p => p.adults.length);
for (const p of pool3.members) p.hold.fill(0);
const r0 = reserveOf(pool3, 0), r1 = reserveOf(pool3, 1), r2 = reserveOf(pool3, 2);
check(r0 === 0 && r1 > 0 && r2 >= r1, "reserveOf: food keeps nothing back (" + r0 + "), hearth wood a month of meals (" + r1 + "), all else that and the wood (" + r2 + ")");
check(spendable({payers: [{coin: 9}]}) === 9 && spendable({payers: [{coin: 9}], needPool: {members: [{coin: 9}, {coin: 1}]}, reserve: 6}) === 4 && spendable({payers: [{coin: 3}], needPool: {members: [{coin: 3}]}, reserve: 6}) === 0, "spendable: all the payers hold; with needFirst the household's coin above the reserve; 0 when the reserve takes it all");
// partCoin (economy.js billDeal, billsAudit, checkBills): goods moved = coin paid + part-coin bills carried. Off, a funded order drops the part-coin: some goods move unpaid; on, the daily audit holds (it throws otherwise).
const BILLS_YEARS = 8, LEAK_TOLERANCE = 1e-6;
/** Command. A fresh far world run BILLS_YEARS years with partCoin set to `on` (the daily audit runs when on); returns the bills audit. */
function billsRun(on) { ID.v9.partCoin = on; const s = iterations.v9.create("t-bills"); for (let d = 0; d < BILLS_YEARS * DAYS_PER_YEAR; d++) s.step(1); return billsAudit(s.world); }
const billsOff = billsRun(0), billsOn = billsRun(1);
check(billsOff.leak > LEAK_TOLERANCE, "partCoin off: goods worth " + billsOff.leak.toFixed(1) + " coin moved with no payment and no carried bill (" + billsOff.deals + " deals)");
check(Math.abs(billsOn.leak) < LEAK_TOLERANCE, "partCoin on: the audit holds over " + billsOn.deals + " deals (leak " + billsOn.leak.toExponential(1) + "; the daily check throws otherwise)");
// tabCredit (credit.js tryCredit by tabrule.js askTab): a stranger gets a surplus sale on the tab, not when his household already owes a lot, a friend gets it anyway; the iou event carries p, f, s, owed, v, risk; off, the old trust rule refuses a stranger.
const GRAIN_QTY = 5 * Q, PRICE = 2, BIG_DEBT = 100;
/** Command. A fresh world where B (listing GRAIN_QTY grain at PRICE, no keep value) meets buyer A with tie `tie` and `owed` coin of IOUs to B; returns {moved, w, B, A}. */
function tabTry(tie, owed) {
  const w5 = iterations.v9.create("t-tabcredit").world, t5 = w5.towns[0], adults = w5.living.filter(p => p.town === 0 && p.alive && ageOf(w5, p) >= ADULT_AGE), B = adults[0], A = adults[1];
  B.coin = 1000; B.ties = {}; B.cr = {}; B.lr[G.grain] = 0; A.ties = {}; A.iou = owed ? [{to: B.id, coin: owed, day: 0, by: 99, what: "grain"}] : []; A.head = A.id; B.head = B.id; A.mother = A.father = A.spouse = B.mother = B.father = B.spouse = -1; A.kids = []; B.kids = []; B.ties[A.id] = tie;
  if (owed) w5.credit.out[B.id] = owed;
  const s = {c: [B.id, GRAIN_QTY, 1], who: B, ask: PRICE}; t5.claims[G.grain] = [s.c]; t5.stock[G.grain] += GRAIN_QTY;
  const moved = tryCredit(w5, t5, {payers: [A], holder: A, g: G.grain, kind: "food"}, s, PRICE, GRAIN_QTY);
  return {moved, w: w5, B, A};
}
ID.v9.tabCredit = 0; ID.v9.credit.on = 1;
check(tabTry(0, 0).moved === 0, "tabCredit off: the old trust rule refuses a stranger (trust 0 under trustMin)");
ID.v9.tabCredit = 1;
const stranger = tabTry(0, 0), indebted = tabTry(0, BIG_DEBT), pal = tabTry(0.8, BIG_DEBT), ev = stranger.w.events.find(e => e.kind === "iou");
check(stranger.moved === GRAIN_QTY, "tabCredit on: a stranger gets the surplus sale on the tab (p .5, owed 0)");
check(ev && ev.data.numbers.p === 0.5 && ev.data.numbers.f === 0 && ev.data.numbers.owed === 0 && ev.data.numbers.v === 10 * 100 && ev.data.numbers.s === 10 * 100 && ev.data.numbers.risk === 500, "the iou event carries p, f, s, owed, v and risk: " + JSON.stringify(ev && ev.data.numbers));
check(indebted.moved === 0, "a stranger whose household already owes " + BIG_DEBT + " coin is refused (risk above the gain)");
check(pal.moved === GRAIN_QTY, "a friend (tie .8) gets it although the household owes " + BIG_DEBT + " coin");
console.log(failed ? "FAILED " + failed : "all ok");
process.exit(failed ? 1 : 0);

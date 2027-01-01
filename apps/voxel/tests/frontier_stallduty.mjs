// Who stands at a market stall (frontier/world/stallduty.js): only a person with goods of their own to sell, in market hours; nobody else. Pure helpers, the duty's answers, and the duty
// fed by the REAL v9 sim's people() view (forSale).
// Run: node tests/frontier_stallduty.mjs
import assert from "node:assert/strict";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {marketOpenAt, hasGoodsToSell, stallDuty, wantsGood, paysToStand, standerFor, MARKET_SHARE} from "../src/game/frontier/world/stallduty.js";
import {STALL_DOING} from "../src/game/frontier/world/stallsale.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const DAY = 720, MORNING = 0.22 * DAY, NOON = 0.5 * DAY, STONE_UNITS = 10;

test("market hours follow the schedule's market leg", () => {
  assert.deepEqual([marketOpenAt(MORNING, DAY), marketOpenAt(NOON, DAY), marketOpenAt(0.2 * DAY, DAY), marketOpenAt(0.28 * DAY, DAY)], [true, false, true, false]);
});

test("goods to sell: the listing, or what is left in the open stall's pack; no field is an error", () => {
  assert.equal(hasGoodsToSell({id: 1, forSale: {good: "bread", units: 3}}, null), true);
  assert.equal(hasGoodsToSell({id: 1, forSale: null}, null), false);
  assert.equal(hasGoodsToSell({id: 1, forSale: {good: "bread", units: 0}}, 5), true);
  assert.equal(hasGoodsToSell({id: 1, forSale: {good: "bread", units: 3}}, 0), false);
  assert.throws(() => hasGoodsToSell({id: 9}, null), /no forSale for person 9/);
});

/** A runtime stand-in: a desk with no open stalls and the day's length. */
/** A buyer of another household in town 0: wants food and stone (the hook of the duty: someone wants what the seller lists). */
const BUYER = {person: {id: 99, wants: {meals: 3}, wantsGoods: [{good: "stone", units: 2}]}, town: {id: 0}, places: {homeLot: "other"}};
const rtOf = (open = new Map(), count = () => 0, buyers = [BUYER]) => ({g: {ages: {daySeconds: DAY}}, avatars: {entries: new Map(buyers.map(b => [b.person.id, b]))}, stalls: {open, actorOf: () => ({inv: {count}}), onStall: () => count()}}); // R2: the desk counts the stall's crate (a rec's crate); the fake answers the units the test wants on the stall
const stall = {spot: [3.5, 4.5], target: [3.5, 5.5]};

test("the duty: a seller with goods goes to the stall place in hours; with nothing, or out of hours, nobody", () => {
  const duty = stallDuty(rtOf()), seller = {person: {id: 1, forSale: {good: "bread", units: 4}}, town: {id: 0}, places: {stall, homeLot: "mine"}}, empty = {person: {id: 2, forSale: null}, town: {id: 0}, places: {stall, homeLot: "mine"}};
  assert.deepEqual(duty.wants(seller, {now: MORNING}), {doing: STALL_DOING, spot: stall.spot, target: stall.target, hidden: false});
  assert.equal(duty.wants(empty, {now: MORNING}), null, "a person with nothing to sell does not stand at a stall");
  assert.deepEqual(duty.wants(seller, {now: NOON}), {doing: STALL_DOING, spot: stall.spot, target: stall.target, hidden: false}, "no market hours: a seller stands at noon too, and in a body made mid-day");
  assert.equal(stallDuty(rtOf(new Map(), () => 0, [])).wants(seller, {now: MORNING}), null, "nobody in town wants bread: standing does not pay");
  assert.equal(duty.wants({person: seller.person, places: {}}, {now: MORNING}), null, "no stall place for them in the square");
});

test("W1 with the switch keeper1 on, stall duty counts a want for ANY good the seller lists, not only meals (market19; 4eeac3d5a made it blind to every good but bread: a fish or grain seller never stood); off, only meals count as before", () => {
  const keeper1 = ID.v9.keeper1;
  ID.v9.keeper1 = 0;
  assert.equal(wantsGood({wants: {meals: 3, bids: {fish: 1}}}, "fish"), false, "switch off: a fish seller has no demand (the meals-only test)");
  assert.equal(wantsGood({wants: {meals: 3, bids: {bread: 2}}}, "bread"), true, "switch off: bread has");
  ID.v9.keeper1 = 1;
  const sellerOf = good => ({person: {id: 1, forSale: {good, units: 4}}, town: {id: 0}, places: {stall, homeLot: "mine"}}), standsFor = (good, buyer) => !!stallDuty(rtOf(new Map(), () => 0, [{person: {id: 99, ...buyer}, town: {id: 0}, places: {homeLot: "other"}}])).wants(sellerOf(good), {now: MORNING});
  assert.equal(standsFor("fish", {wants: {meals: 3, bids: {fish: 1}}}), true, "a household short of meals will eat fish: the fish seller stands (old code: isMeal(fish) false)");
  assert.equal(standsFor("grain", {wantsGoods: [{good: "grain", units: 30, bid: 1, kind: "input"}]}), true, "a baker's grain order: the grain seller stands");
  assert.equal(standsFor("plank", {wantsGoods: [{good: "plank", units: 1, bid: 3}]}), true, "plank");
  assert.equal(standsFor("paper", {wantsGoods: [{good: "paper", units: 1, bid: 3}]}), true, "paper");
  assert.equal(standsFor("grain", {wants: {meals: 3, bids: {bread: 2, grain: 0}}}), false, "a hungry household with no order for raw grain does not make a grain stall pay");
  assert.equal(standsFor("plank", {wantsGoods: [{good: "stone", units: 1, bid: 3}]}), false, "a want for another good does not");
  const woodAndPlank = {person: {id: 1, forSale: {good: "wood", units: 4}, lists: [{good: "wood", units: 4}, {good: "plank", units: 2}]}, town: {id: 0}, places: {stall, homeLot: "mine"}}, buyerOf = good => ({person: {id: 99, wantsGoods: [{good, units: 1, bid: 3}]}, town: {id: 0}, places: {homeLot: "other"}});
  assert.ok(stallDuty(rtOf(new Map(), () => 0, [buyerOf("plank")])).wants(woodAndPlank, {now: MORNING}), "he lists wood (the headline) and plank; only plank is wanted: he stands (old code looked at the headline alone)");
  assert.equal(stallDuty(rtOf(new Map(), () => 0, [buyerOf("stone")])).wants(woodAndPlank, {now: MORNING}), null, "nothing he lists is wanted: he does not");
  ID.v9.keeper1 = 0;
  assert.equal(stallDuty(rtOf(new Map(), () => 0, [buyerOf("plank")])).wants(woodAndPlank, {now: MORNING}), null, "switch off: the headline (wood) alone is looked at");
  ID.v9.keeper1 = keeper1;
});

test("the duty stops: the hours end, or the open stall's pack is empty", () => {
  const open = new Map([[1, {entry: {}, good: "bread"}]]), emptyPack = stallDuty(rtOf(open, () => 0)), fullPack = stallDuty(rtOf(open, () => 3)), e = {person: {id: 1, forSale: {good: "bread", units: 3}}, places: {stall}};
  assert.equal(fullPack.stops(e, {now: MORNING}), null);
  assert.equal(fullPack.stops(e, {now: NOON}), null, "no market hours to end it: the day's own stops do");
  assert.equal(emptyPack.stops(e, {now: MORNING}), "sold out");
});

test("fed by the real v9 sim: the person with a listing is wanted at the stall, a person with none is not", () => {
  ID.v9.ledger.on = 0; ID.v9.stallSync = 1;
  const sim = iterations.v9.create("m2-stallduty"), w = sim.world, t = w.towns[0], duty = stallDuty(rtOf());
  const [seller, other] = w.living.filter(p => p.town === t.id && p.alive && p.job >= 0);
  for (const p of [seller, other]) t.claims[G.stone] = t.claims[G.stone].filter(c => c[0] !== p.id);
  t.claims[G.stone].push([seller.id, STONE_UNITS * Q, 1]); t.stock[G.stone] += STONE_UNITS * Q;
  const view = id => ({person: sim.people(t.id).find(p => p.id === id), town: {id: t.id}, places: {stall, homeLot: "mine"}});
  assert.ok(duty.wants(view(seller.id), {now: MORNING}), "the seller with a listing stands at the stall");
  assert.equal(duty.wants(view(other.id), {now: MORNING}), null, "a person who lists nothing does not");
});

// ---- market9 job 4: pays-to-stand (not approved by the owner). A person stands at a stall only when the goods are worth more than their time over the market leg (dayValue); a cheaper-hour adult of the household stands instead.
test("P0 paysToStand and standerFor", () => {
  assert.ok(Math.abs(MARKET_SHARE - 0.08) < 1e-9);
  assert.deepEqual([paysToStand(10, 50), paysToStand(2, 50), paysToStand(2, undefined)], [true, false, true]);
  assert.equal(standerFor(1, 10, [{id: 1, age: 30, dayValue: 50}, {id: 2, age: 20, dayValue: 20}]), 2);
  assert.equal(standerFor(1, 10, [{id: 1, age: 30, dayValue: 50}, {id: 2, age: 12, dayValue: 5}]), 1, "a child does not stand");
  assert.equal(standerFor(1, 1, [{id: 1, age: 30, dayValue: 50}]), null);
  assert.equal(standerFor(1, 1, [{id: 1, age: 30}]), 1);
  assert.equal(standerFor(1, 10, [{id: 1, age: 30, dayValue: 20}, {id: 2, age: 40, dayValue: 20}]), 1, "a tie goes to the lister");
});

test("P1 the duty with dayValue: the lister with a dear hour does not stand; the household member with a cheap hour stands at the lister's listing (the desk is told whose)", () => {
  const lot = {}, mk = (id, age, dayValue, forSale) => ({person: {id, age, dayValue, forSale}, town: {id: 0}, mob: {}, places: {stall, homeLot: lot}});
  const lister = mk(1, 40, 100, {good: "stone", units: 10}), helper = mk(2, 20, 10, null), standsFor = new Map();
  const rt = {...rtOf(), avatars: {entries: new Map([[1, lister], [2, helper], [99, BUYER]])}, state: {snap: {towns: [{id: 0, price: {stone: 2}}]}}}; rt.stalls.standsFor = standsFor;
  const duty = stallDuty(rt); // the goods are worth 20 coin; the lister's leg costs 8 coin, the helper's 0.8: the helper stands (the lister's own hour is not the cheapest)
  assert.equal(duty.wants(lister, {now: MORNING}), null, "the lister does not stand: the helper's hour is cheaper");
  assert.ok(duty.wants(helper, {now: MORNING}), "the helper stands");
  assert.equal(standsFor.get(2), 1, "the desk is told they stand at person 1's listing");
  assert.equal(duty.stops(helper, {now: MORNING}), null, "while the listing has goods the helper stays");
  helper.person.dayValue = 1000; lister.person.dayValue = 1000;
  assert.equal(duty.wants(helper, {now: MORNING}), null, "nobody's hour is worth the goods: no one stands");
  assert.equal(standsFor.has(2), false);
  lister.person.dayValue = undefined; helper.person.dayValue = undefined;
  assert.ok(duty.wants(lister, {now: MORNING}), "no dayValue (scarcePay off): the lister stands as before");
});

// The stall keeper's pay test from what he has seen (stallwatch.js; main's ruling 12-30, not approved by the owner). Stone price 2; dayValue 24: the leg (MARKET_SHARE of the day = 0.08) costs him 1.92 coin; the prior (one sale an hour at the price) is worth 2 x 24 x 0.08 = 3.84 over the leg.
const STONE_PRICE = 2, FARMER_DAYVALUE = 24, HOUR = DAY / 24, STAND_UNITS = 7543;
const keeperRig = (coinOf = () => 0) => {
  const meal = {has: false}, lot = {}, farmer = {person: {id: 1, age: 40, dayValue: FARMER_DAYVALUE, forSale: {good: "stone", units: STAND_UNITS}}, town: {id: 0}, mob: {}, places: {stall, homeLot: lot}}, open = new Map();
  const rt = {...rtOf(open, () => STAND_UNITS), avatars: {entries: new Map([[1, farmer], [99, BUYER]]), emergent: {hasPackMeal: () => meal.has}}, state: {snap: {towns: [{id: 0, price: {stone: STONE_PRICE}}]}}}; rt.stalls.standsFor = new Map();
  const taken = {coin: 0};
  return {farmer, open, taken, meal, duty: stallDuty(rt), sell: coin => { taken.coin += coin; open.set(1, {entry: farmer, good: "stone", from: {units: 0, coin: taken.coin}}); }};
};
/** Plays `hours` game hours of standing in `step`-hour looks from MORNING; `visit(h)` runs before each look. Returns the hour of the first stop and its reason, or null. */
const stand = (rig, hours, visit = () => {}, step = 0.25) => {
  assert.ok(rig.duty.wants(rig.farmer, {now: MORNING}), "he goes to the stall");
  for (let h = step; h <= hours + 1e-9; h += step) { visit(h); const why = rig.duty.stops(rig.farmer, {now: MORNING + h * HOUR}, {interrupt: null, dim: false}); if (why) return {at: h, why}; }
  return null;
};

test("P2 the keeper leaves at dark: nobody opens in the dim, and the stand stops when the light at the stall is gone", () => {
  const rig = keeperRig();
  rig.farmer.bd = {dim: true};
  assert.equal(rig.duty.wants(rig.farmer, {now: MORNING}), null, "no stand in the dark: he and the buyers must see");
  rig.farmer.bd = {dim: false};
  assert.ok(rig.duty.wants(rig.farmer, {now: MORNING}), "daylight: he stands");
  assert.equal(rig.duty.stops(rig.farmer, {now: MORNING}, {interrupt: null, dim: false}), null);
  assert.equal(rig.duty.stops(rig.farmer, {now: MORNING + HOUR}, {interrupt: null, dim: true}), "dark", "the light at the stall is gone: he packs up");
});

test("P3 a keeper with 7543 goods and no buyers leaves for his field by himself: the rate he sees falls (no hours-without-a-sale number)", () => {
  const stopped = stand(keeperRig(), 8);
  console.log("  no buyers: stopped", JSON.stringify(stopped));
  assert.ok(stopped && stopped.why === "standing no longer pays", "he stopped");
  assert.ok(stopped.at <= 3, "within a few hours of nobody coming: " + stopped.at);
});

test("P4 a keeper with steady buyers stays: one sale an hour keeps the stall worth his hour", () => {
  const rig = keeperRig();
  const stopped = stand(rig, 8, h => { if (Number.isInteger(h)) rig.sell(STONE_PRICE); });
  console.log("  steady buyers: stopped", JSON.stringify(stopped));
  assert.equal(stopped, null, "he stands all eight hours while a sale comes every hour");
});


test("P5 a hungry keeper leaves his stall to eat (market12: Lukas Gale, a sawyer, stood at bar 0 with a food errand waiting): the duty stops \"hungry\" when his bar is at the sprint level and his pack holds no meal; stall goods are not his meal; with a meal he stays; hungry, he does not start a stand; fed again, he comes back", () => {
  const rig = keeperRig();
  assert.ok(rig.duty.wants(rig.farmer, {now: MORNING}), "fed: he goes to the stall");
  rig.farmer.bar = {hunger: 12, saturation: 0};
  assert.equal(rig.duty.stops(rig.farmer, {now: MORNING}, {interrupt: null, dim: false}), null, "bar 12: he stands");
  rig.farmer.bar = {hunger: 0, saturation: 0};
  assert.equal(rig.duty.stops(rig.farmer, {now: MORNING}, {interrupt: null, dim: false}), "hungry", "bar 0, no meal of his own (the stall's goods are not one): he leaves to eat");
  assert.equal(rig.duty.wants(rig.farmer, {now: MORNING}), null, "hungry and unfed: he does not start a stand either (no flapping)");
  rig.meal.has = true;
  assert.equal(rig.duty.stops(rig.farmer, {now: MORNING}, {interrupt: null, dim: false}), null, "a meal in his pack: he eats it where he stands and stays");
  rig.meal.has = false; rig.farmer.bar = {hunger: 15, saturation: 0};
  assert.ok(rig.duty.wants(rig.farmer, {now: MORNING}), "fed again: standing pays, he comes back");
});

console.log(`${passed} passed`);

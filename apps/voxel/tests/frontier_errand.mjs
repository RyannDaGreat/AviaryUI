// Non-food shopping by person, good and units (market9 job 3; not approved by the owner). E0 the pure rules (linesFor, takeFor, pickStall, takeable). E1 an errand: a person is sent for 3 of a non-food good (plank), they walk to the stall of the keeper who lists it, pay
// the keeper's ask in real coin, carry it home and stow it; the errand reads "done"; money constant, ledger clean. E2 nobody lists the good: the errand waits and the words say so. E3 a seller who died in the last step is not opened for (the entry stays until the next select pass).
// The keeper lists plank in a planted claim (nobody of this seed lists it: said here).
// Run: node tests/frontier_errand.mjs
import assert from "node:assert/strict";
import {ITEM} from "../src/game/items.js";
import "../src/game/summon/register.js";
import {Inventory} from "../src/game/inventory.js";
import {Actor} from "../src/game/actor/actor.js";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {startLedger, endOfDay, ledgerOf} from "../src/game/frontier/v9/ledger.js";
import {StallDesk, STALL_DOING} from "../src/game/frontier/world/stallsale.js";
import {PackDesk} from "../src/game/frontier/world/packdesk.js";
import {ShopDesk, linesFor, takeFor, pickStall, takeable} from "../src/game/frontier/world/stallbuy.js";

const GOOD = "plank", PLANKS = 10, BUYER_COPPER = 300, ERRAND_UNITS = 3, KEEPER_COPPER = 100;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

/** A real v9 world: town 0 has a keeper who lists PLANKS of GOOD and a buyer with coin; real Actors with watched packs; a stall desk and a shop desk. */
function scene(seed, {listed = true, tabs = 0, good = GOOD, askK = 1} = {}) {
  ID.v9.ledger.on = 0; ID.v9.stallSync = 1; ID.v9.packs = 1; ID.v9.estateChest = 1; ID.v9.tabs = tabs;
  const sim = iterations.v9.create(seed), w = sim.world, t = w.towns[0];
  const k = w.living.find(p => p.town === t.id && p.alive && p.job >= 0), b = w.living.find(p => p.id !== k.id && p.town === t.id && p.alive && p.job >= 0);
  t.claims[G[good]] = t.claims[G[good]].filter(c => c[0] !== k.id);
  if (listed) { t.claims[G[good]].push([k.id, PLANKS * Q, askK]); t.stock[G[good]] += PLANKS * Q; }
  k.coin = KEEPER_COPPER; b.coin = BUYER_COPPER; k.spouse = b.spouse = -1; k.kids = b.kids = []; k.mother = k.father = b.mother = b.father = -1; k.iou = b.iou = [];
  startLedger(w, {strict: true, keepEvents: true});
  const realm = {world: {getBlock: () => 0}, bodies: () => [], hooks: {handed() {}}, drops: {spawn() {}}};
  const view = id => sim.people(t.id).find(p => p.id === id);
  const keeperEntry = {person: {...view(k.id), job: "smith"}, town: {id: t.id}, mob: {doing: STALL_DOING, body: {x: 0.5, y: 1, z: 0.5, w: 0.6, h: 1.25}}, places: {stall: {spot: [0.5, 0.5], target: [0.5, -0.5]}}};
  const buyerEntry = {person: view(b.id), town: {id: t.id}, mob: {doing: "is walking", body: {x: 0.5, y: 1, z: -1.5, w: 0.6, h: 1.25}}, day: {i: 0, tasks: [{kind: "work", duty: "shop"}]}, places: {}};
  const actors = new Map(), rt = {stallsOn: true, packsOn: true, sim, avatars: {entries: new Map([[k.id, keeperEntry], [b.id, buyerEntry]])}, g: {world: {getBlock: (x, y, z) => (y < 1 ? 1 : 0)} /* flat ground under the keeper's feet (y 1): the stall's cells are read from it (stallline.js; the same fixture as frontier_stallbuy) */, drop() {}, inventory: new Inventory(), player: {eye: [9, 2, 9], body: {x: 9, y: 1, z: 9}}}, state: {snap: {day: w.day, towns: w.towns.map(x => ({name: x.name}))}, people: {[t.id]: [keeperEntry.person, buyerEntry.person]}}};
  rt.actors = {actorOfPerson: e => { if (!actors.has(e.person.id)) { const a = new Actor({realm, body: e.mob.body, inventory: new Inventory()}); a.name = e.person.name; rt.packs.watch(a, e.person.id); actors.set(e.person.id, a); } return actors.get(e.person.id); }};
  rt.state.capabilities = sim.capabilities; // the sim lists the tab commands when the switch is on
  rt.packs = new PackDesk(rt); rt.stalls = new StallDesk(rt); rt.shop = new ShopDesk(rt); rt.bakers = {noteSale() {}}; // the baker desk hears each sale (bakerwork.js); not under test here
  return {sim, w, t, k, b, rt, keeperEntry, buyerEntry, buyerPack: () => rt.actors.actorOfPerson(buyerEntry).inv, keeperPack: () => rt.actors.actorOfPerson(keeperEntry).inv};
}
const clean = w => { assert.equal(endOfDay(w).length, 0, "the ledger audit is clean"); assert.equal(ledgerOf(w).violations.count, 0); };

await test("E0 the pure rules", () => {
  assert.deepEqual(linesFor({wantsGoods: [{good: "stone", units: 2, bid: 0.3, kind: "upkeep"}]}, "stone"), [{units: 2, bid: 0.3}]);
  assert.deepEqual(linesFor({wants: {meals: 5, bids: {bread: 2.6}}}, "bread"), [{units: 2, bid: 2.6}]);
  assert.deepEqual(linesFor({}, "stone", {good: "stone", units: 3}), [{units: 3, bid: Infinity}]);
  assert.deepEqual(linesFor({wantsGoods: []}, "stone"), []);
  assert.deepEqual(takeFor([{units: 2, bid: 3}], 1.2, 10), {qty: 2});
  assert.match(takeFor([{units: 1, bid: 0.3}], 0.3, 30, false, "stone").why, /would not give a copper for stone/);
  assert.deepEqual(takeFor([{units: 4, bid: 0.3}], 0.3, 30), {qty: 4});
  assert.match(takeFor([{units: 3, bid: 1}], 2, 10, false, "plank").why, /too dear/);
  assert.deepEqual(takeFor([], 1, 10), {why: "they want none"});
  assert.equal(pickStall([{id: 1, good: "stone", ask: 0.3, stock: 9}], {wantsGoods: [{good: "stone", units: 1, bid: 0.3}]}), null);
  assert.equal(pickStall([{id: 1, good: "stone", ask: 0.3, stock: 9}], {}, {good: "stone", units: 3}).id, 1);
  assert.equal(pickStall([{id: 1, good: "bread", ask: 5, stock: 3}, {id: 2, good: "plank", ask: 2, stock: 4}], {wants: {meals: 2.5, bids: {bread: 9}}, wantsGoods: [{good: "plank", units: 1, bid: 3}]}).good, "bread");
  assert.equal(takeable({wantsGoods: []}, {good: "plank"}), false);
});

await test("E1 an errand for a non-food good: walk to the stall, pay in real coin, carry home, stow; money constant", async () => {
  const {w, b, k, rt, buyerEntry, keeperEntry, buyerPack} = scene("m9-e1"), money0 = moneyOf(w);
  console.log(`  the keeper lists ${PLANKS} ${GOOD} (planted by this test)`);
  rt.shop.errand(b.id, GOOD, ERRAND_UNITS);
  assert.throws(() => rt.shop.errand(b.id, GOOD, 1), /already on an errand/);
  assert.equal(rt.shop.errandOf(b.id).state, "waiting");
  const duty = rt.shop.shopDuty();
  keeperEntry.mob.doing = "is walking"; // out and about: bought from at the door (a keeper AT his stall is bought from at the stall's customer spot, never at the door: market20)
  assert.match(duty.wants(buyerEntry)?.doing ?? "", /is buying plank from/, "no stall open yet: the door of the keeper"); rt.shop.target.clear();
  keeperEntry.mob.doing = STALL_DOING;
  await Promise.all(rt.stalls.update());
  assert.equal(duty.wants(buyerEntry).doing, "is buying plank at the stall");
  await Promise.all(rt.shop.update());
  const got = buyerPack().count("oak_planks");
  assert.ok(got >= ERRAND_UNITS, "the buyer's pack holds the planks: " + got);
  assert.equal(rt.shop.errandOf(b.id).state, "carrying");
  assert.ok(w.npcs[b.id].coin < BUYER_COPPER, "the buyer paid coin: " + w.npcs[b.id].coin);
  assert.equal(moneyOf(w), money0); clean(w);
  await Promise.all(rt.stalls.closeAll());
  assert.equal(w.npcs[k.id].coin, KEEPER_COPPER + BUYER_COPPER - w.npcs[b.id].coin, "the keeper has the coin"); assert.equal(moneyOf(w), money0); clean(w);
  void keeperEntry;
});

await test("E2 nobody lists the good: the errand waits and the words say so", async () => {
  const {b, rt, buyerEntry, w} = scene("m9-e2", {listed: false}), before = JSON.stringify(w.npcs.map(p => [p.coin, p.hold]));
  rt.shop.errand(b.id, GOOD, ERRAND_UNITS);
  assert.equal(rt.shop.shopDuty().wants(buyerEntry), null);
  assert.match(rt.shop.said.at(-1), new RegExp(`wants ${GOOD} and no one sells any`));
  assert.equal(rt.shop.errandOf(b.id).state, "waiting");
  assert.equal(JSON.stringify(w.npcs.map(p => [p.coin, p.hold])), before, "nothing moved");
});

await test("E3 a seller who died in the last step is not opened for and not walked to", async () => {
  const {k, b, rt, buyerEntry, keeperEntry} = scene("m9-e3");
  rt.shop.errand(b.id, GOOD, ERRAND_UNITS);
  rt.state.people[keeperEntry.town.id] = [buyerEntry.person]; // the sim's people list after the step no longer has the keeper; their entry and body stay until the next select pass
  assert.equal(rt.stalls.alive(keeperEntry), false);
  await Promise.all(rt.stalls.update());
  assert.equal(rt.stalls.open.has(k.id), false, "no stall is opened for the dead");
  assert.equal(rt.shop.doorSeller(buyerEntry), null, "the dead are not door sellers");
  assert.equal(rt.stalls.doorSale(k.id), null, "no door sale of the dead");
});

await test("E4 a food the household has no order for (bid 0: grain it does not bake) is not wanted, so a hungry shopper does not buy it", () => {
  const person = {wants: {meals: 5, bids: {grain: 0, bread: 2.6}}};
  assert.deepEqual(linesFor(person, "grain"), []);
  assert.equal(pickStall([{id: 1, good: "grain", ask: 0.1, stock: 9}], person), null, "the cheap grain stall is not chosen");
  assert.equal(pickStall([{id: 1, good: "grain", ask: 0.1, stock: 9}, {id: 2, good: "bread", ask: 2, stock: 9}], person).id, 2, "the bread stall is");
  assert.equal(takeable(person, {good: "grain"}), false, "nor the door of a grain seller");
});

await test("E5 a person who holds a stall's goods and coin in their pack does not shop (that coin is the stall's, not theirs to spend)", async () => {
  const {rt, buyerEntry, b, w} = scene("m9-e5"), before = JSON.stringify(w.npcs.map(p => [p.coin, p.hold]));
  rt.shop.errand(b.id, GOOD, ERRAND_UNITS);
  rt.stalls.open.set(b.id, {entry: buyerEntry, town: 0, good: "oak_planks", ask: 1, from: {units: 0, coin: 0}}); // a stall open in their hands (planted by this test)
  rt.shop.target.set(b.id, {door: 999, good: GOOD});
  await Promise.all(rt.shop.update());
  assert.equal(rt.shop.over.has(b.id), false, "the trip did not end and did not start");
  assert.equal((w.purses ?? []).length, 0, "no purse was opened");
  assert.equal(JSON.stringify(w.npcs.map(p => [p.coin, p.hold])), before, "nothing moved");
});

await test("E6 a villager buys on a tab from a villager keeper (tab_ask lends): the price is exact, whole coppers are paid, the rest is on the tab; coin constant", async () => {
  const STONE = "stone", ASK_K = 0.1, UNITS = 2;
  const {w, b, k, rt, buyerEntry, buyerPack} = scene("m9-e6", {tabs: 1, good: STONE, askK: ASK_K}), money0 = moneyOf(w);
  const {hasTabAsk} = await import("../src/game/frontier/world/tabdesk.js"), {owes} = await import("../src/game/frontier/v9/tabs.js");
  assert.ok(hasTabAsk(rt.state.capabilities), "the sim lists the tab commands and tab_ask");
  console.log(`  the keeper lists ${PLANKS} ${STONE} (planted by this test)`);
  rt.shop.errand(b.id, STONE, UNITS);
  await Promise.all(rt.stalls.update());
  rt.shop.shopDuty().wants(buyerEntry);
  const rec = [...rt.stalls.open.values()][0], coin0 = w.npcs[b.id].coin;
  await Promise.all(rt.shop.update());
  const got = buyerPack().count("cobble"), price = Math.round(UNITS * rec.ask * 100), paid = coin0 - w.npcs[b.id].coin;
  console.log(`  ask ${rec.ask} a stone: bought ${got} for ${price} centi-copper; paid ${paid} copper now; tab ${owes(w, b.id, k.id)}; said ${JSON.stringify(rt.shop.said)}`);
  assert.equal(got, UNITS, "the buyer's pack holds the stone (no lot of more: a tab sells single units)");
  assert.equal(owes(w, b.id, k.id), price - 100 * paid, "the rest of the price is on the buyer's tab");
  assert.ok(owes(w, b.id, k.id) < 100, "the tab is under a copper: the whole coppers were paid");
  assert.equal(moneyOf(w), money0, "money constant"); clean(w);
});

await test("E7 a hungry person (an unfed bread errand) on a trip for a non-food good ends the trip at once and says why (need15: Coldfield's baker kept walking to a fireworks door)", () => {
  const {b, rt, buyerEntry, keeperEntry} = scene("m9-e7"), duty = rt.shop.shopDuty();
  buyerEntry.person.wantsGoods = [{good: GOOD, units: 1, bid: 99}]; // a want for the plank (no errand): the trip goes to the door of the keeper who lists it
  keeperEntry.mob.doing = "is walking";
  assert.match(duty.wants(buyerEntry)?.doing ?? "", /is buying plank from/);
  assert.equal(rt.shop.target.get(b.id).good, GOOD);
  assert.equal(duty.stops(buyerEntry), null, "a plank trip goes on while he is fed");
  rt.shop.errand(b.id, "bread", 2); rt.shop.errandOf(b.id).unfed = true; // day/unfed.js made this errand: he is hungry
  assert.match(duty.stops(buyerEntry) ?? "", /hungry: left the plank trip for bread/, "the plank trip ends now");
  assert.match(rt.shop.said.at(-1), /is hungry and left the trip to buy plank for bread/);
  assert.equal(rt.shop.tried.has(b.id), false, "the trip is not spent: the bread errand goes on today");
  duty.wants(buyerEntry); // nobody lists bread here: no new trip, and the old trip's ending is gone
  assert.equal(rt.shop.over.has(b.id), false, "the stale ending is cleared by the next look");
  assert.equal(rt.shop.target.has(b.id), false, "the old target is gone");
});

await test("E8 a trip that ended earlier today does not hold a NEW errand back until the next sim day (need15: a plank trip too dear at 1.03, bread errand at 1.49, bought only at 2.04)", () => {
  const {b, rt, buyerEntry, keeperEntry} = scene("m9-e8"), duty = rt.shop.shopDuty();
  buyerEntry.person.wantsGoods = [{good: GOOD, units: 1, bid: 99}];
  keeperEntry.mob.doing = "is walking";
  assert.match(duty.wants(buyerEntry)?.doing ?? "", /is buying plank from/);
  rt.shop.finish(b.id, "could not buy"); // the trip ends today (as shop() does): the retry gate holds him till tomorrow
  assert.equal(duty.wants(buyerEntry), null, "his own wants wait for tomorrow");
  rt.shop.errand(b.id, GOOD, 1);
  assert.match(duty.wants(buyerEntry)?.doing ?? "", /is buying plank from/, "the new errand goes now");
});

console.log(`${passed} passed`);

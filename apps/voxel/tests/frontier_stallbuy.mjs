// Villagers buy at a stall by body (frontier/world/stallbuy.js) against the REAL v9 sim and real Actor bodies with real packs, ledger strict: B1 the sim says who wants food and the duty sends them to a stall whose keeper stands there; B2 a sale:
// coin from the buyer's pack to the keeper's pack and goods the other way, the same exchange as the player's, the sim books ONE deal (no sale to the player, money constant, audit clean), the keeper's stall then closes with the coin earned and
// nothing sold to the player; B3 the shopping put down at home (pack_down to "store") is taken by the ledger; B4 no keeper at the stall: nothing moves, the shopper leaves, tomorrow they may come; B5 no coin: nothing moves, the words say so;
// B6 a sim without the shop commands has no shopper duty. Not covered here: the walk (day/emergent.js) and the put into the real house crate block (the stow job): both need the live world.
// Run: node tests/frontier_stallbuy.mjs
import assert from "node:assert/strict";
import {ITEM} from "../src/game/items.js";
import "../src/game/summon/register.js";
import {Inventory} from "../src/game/inventory.js";
import {Actor} from "../src/game/actor/actor.js";
import {takeStacks, withPlace} from "../src/game/actor/carry.js";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {startLedger, endOfDay, ledgerOf} from "../src/game/frontier/v9/ledger.js";
import {StallDesk, STALL_DOING} from "../src/game/frontier/world/stallsale.js";
import {PackDesk} from "../src/game/frontier/world/packdesk.js";
import {tillCoins, valueOf} from "../src/game/frontier/world/stallsale.js";
import {ShopDesk, hasShopping, cheapestMeal, customerSpot, unitsFor, sameHousehold, stowPlan, isMeal, shortWords, pickStall} from "../src/game/frontier/world/stallbuy.js";

const BREAD = 10, BUYER_COPPER = 300, WANT_MEALS = 5;
import {newStack} from "../src/game/inventory.js";
import {refusedPlace} from "../src/game/frontier/world/day/run.js";
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

/** A real v9 world: town 0 has a keeper (listing of bread, baker) and a buyer whose household wants food; real Actors with watched packs; a stall desk and a shop desk. */
function scene(seed, {coin = BUYER_COPPER} = {}) {
  ID.v9.ledger.on = 0; ID.v9.stallSync = 1; ID.v9.packs = 1; ID.v9.estateChest = 1;
  const sim = iterations.v9.create(seed), w = sim.world, t = w.towns[0];
  const k = w.living.find(p => p.town === t.id && p.alive && p.job >= 0);
  for (const p of w.living.filter(p => p.town === t.id)) for (const g of [G.grain, G.fish, G.bread]) { t.stock[g] -= p.hold[g]; p.hold[g] = 0; } // an empty larder: the households want food
  const views = sim.people(t.id), viewOfB = id => views.find(v => v.id === id), wanting = new Set(views.filter(v => v.wants).map(v => v.id)), b = w.living.find(p => p.id !== k.id && p.town === t.id && p.alive && wanting.has(p.id)); // a holder of a household that wants food
  t.claims[G.bread] = t.claims[G.bread].filter(c => c[0] !== k.id);
  t.claims[G.bread].push([k.id, BREAD * Q, 1]); t.stock[G.bread] += BREAD * Q;
  k.coin = 100; b.coin = coin; k.spouse = b.spouse = -1; k.kids = b.kids = []; k.mother = k.father = b.mother = b.father = -1; k.iou = b.iou = [];
  if (coin === 0) for (const p of w.living.filter(p => p.town === t.id && p.id !== k.id)) p.coin = 0; // nobody of the town has coin: a member sent to buy carries the HOLDER's coin (shop_open household), so the buyer's household must be penniless too
  startLedger(w, {strict: true, keepEvents: true});
  const realm = {world: {getBlock: () => 0}, bodies: () => [], hooks: {handed() {}}, drops: {spawn() {}}};
  const view = id => sim.people(t.id).find(p => p.id === id);
  const keeperEntry = {person: {...view(k.id), job: "baker"}, town: {id: t.id}, mob: {doing: STALL_DOING, body: {x: 0.5, y: 1, z: 0.5, w: 0.6, h: 1.25}}, places: {stall: {spot: [0.5, 0.5], target: [0.5, -0.5]}}};
  const buyerEntry = {person: viewOfB(b.id), /* the view of the last step: before the coin was set */ town: {id: t.id}, mob: {doing: "is walking", body: {x: 0.5, y: 1, z: -1.5, w: 0.6, h: 1.25}}, day: {i: 0, tasks: [{kind: "work", duty: "shop"}]}, places: {}};
  const actors = new Map(), rt = {stallsOn: true, packsOn: true, sim, avatars: {entries: new Map([[k.id, keeperEntry], [b.id, buyerEntry]])}, g: {world: {getBlock: (x, y, z) => (y < 1 ? 1 : 0)} /* flat ground under the keeper's feet (y 1): the stall's cells are read from it (stallline.js) */, drop() {}, inventory: new Inventory(), player: {eye: [9, 2, 9], body: {x: 9, y: 1, z: 9}}}, state: {snap: {day: w.day, towns: w.towns.map(x => ({name: x.name}))}, people: {[t.id]: [keeperEntry.person, buyerEntry.person]}}};
  rt.actors = {byPerson: actors, actorOfPerson: e => { if (!actors.has(e.person.id)) { const a = new Actor({realm, body: e.mob.body, inventory: new Inventory()}); a.name = e.person.name; rt.packs.watch(a, e.person.id); actors.set(e.person.id, a); } return actors.get(e.person.id); }};
  rt.packs = new PackDesk(rt); rt.stalls = new StallDesk(rt); rt.shop = new ShopDesk(rt); rt.bakers = {noteSale() {}}; // the baker desk hears each sale (bakerwork.js); not under test here
  return {sim, w, t, k, b, rt, keeperEntry, buyerEntry, buyerPack: () => rt.actors.actorOfPerson(buyerEntry).inv, keeperPack: () => rt.actors.actorOfPerson(keeperEntry).inv};
}
const clean = w => { assert.equal(endOfDay(w).length, 0, "the ledger audit is clean"); assert.equal(ledgerOf(w).violations.count, 0); };
const coinOfAll = w => w.npcs.reduce((s, p) => s + p.coin, 0) + (w.pools ?? []).reduce((s, p) => s + p.coin, 0);

await test("pure helpers", () => {
  assert.equal(hasShopping(["shop_open", "shop_close", "stall_deal"]), true);
  assert.deepEqual(tillCoins(300), {silver_coin: 2, copper_coin: 100}); assert.deepEqual(tillCoins(15), {copper_coin: 15}); assert.equal(valueOf(tillCoins(10250)), 10250, "changing coin keeps the value");
  assert.equal(hasShopping(["stall_open"]), false);
  assert.equal(cheapestMeal([{id: 1, good: "stone", ask: 1, stock: 9}]), null);
  assert.equal(cheapestMeal([{id: 1, good: "bread", ask: 5, stock: 3}, {id: 2, good: "grain", ask: 0.1, stock: 0}]).id, 1, "an empty stall is not chosen");
  assert.deepEqual(customerSpot({spot: [10.5, 20.5], target: [10.5, 19.5]}), [10.5, 18.5]);
  assert.equal(unitsFor(5, "bread", 10), 2); assert.equal(unitsFor(5, "bread", 1), 1);
  assert.equal(pickStall([{id: 1, good: "bread", ask: 5, stock: 3}, {id: 2, good: "stone", ask: 0.3, stock: 9}], {}, {good: "bread", units: 2, unfed: true}).id, 1, "M2 an errand for bread: the bread stall"); assert.equal(pickStall([{id: 2, good: "stone", ask: 0.3, stock: 9}], {wantsGoods: [{good: "stone", units: 1, bid: 9}]}, {good: "bread", units: 2}), null, "M2 an errand for bread and no bread stall: no stall (not the stone stall the person also wants)");
  assert.deepEqual(["bread", "fish", "grain", "stone", undefined].map(isMeal), [true, false, false, false, false], "M1 (owner: villagers eat only what a player can eat) bread is a meal; raw fish and wheat grain are not");
  assert.equal(shortWords("Gus", "bread", 2, 0), "Gus ate 2 of the 2 bread on the way home"); assert.ok(!/ate/.test(shortWords("Gus", "wood", 2, 0)), "M2 (acts20: 'Gus Yarrow ate 2 of the 2 wood on the way home') only a meal is said to be eaten");
  assert.equal(cheapestMeal([{id: 1, good: "fish", ask: 1, stock: 9}, {id: 2, good: "grain", ask: 0.1, stock: 9}]), null, "a stall of only raw fish and grain is no place to buy a meal"); assert.equal(cheapestMeal([{id: 1, good: "fish", ask: 1, stock: 9}, {id: 2, good: "bread", ask: 5, stock: 3}]).id, 2);
  assert.deepEqual(stowPlan(143, 0), {put: 0, kept: 143}, "C1 (mind13, Glenrock: 'could not put 143 grain in the house crate: no room') a full crate takes nothing and the 143 stay in the pack");
  assert.deepEqual(stowPlan(143, 100), {put: 100, kept: 43}); assert.deepEqual(stowPlan(5, 64), {put: 5, kept: 0});
});

await test("B1 the sim says the buyer wants food; the duty sends them to the keeper's stall; not before the keeper stands there", async () => {
  const {rt, buyerEntry, keeperEntry, b} = scene("m3-b1");
  assert.ok(buyerEntry.person.wants?.meals > 0, "people() says the household of the buyer wants food: " + JSON.stringify(buyerEntry.person.wants));
  const duty = rt.shop.shopDuty();
  keeperEntry.mob.doing = "is walking"; // out and about: bought from at the door (a keeper AT his stall is bought from at the stall's customer spot, never at the door: market20)
  assert.match(duty.wants(buyerEntry)?.doing ?? "", /is buying bread from/, "no stall is open yet: the shopper would go to the seller where they stand (door sale)"); rt.shop.target.clear();
  keeperEntry.mob.doing = STALL_DOING;
  await Promise.all(rt.stalls.update());
  const place = duty.wants(buyerEntry);
  assert.equal(typeof place, "function", "the place of a trip to a stall is asked with the body every frame (stallPlace)"); assert.equal(place.doing, "is buying bread at the stall");
  assert.deepEqual(place(), {doing: "is buying bread at the stall", spot: [0.5, -1.5], target: [0.5, -0.5], hidden: false}); // no claim before first sight: the customer spot in front of the counter
  const dropped = {now: 100, outcome: {dropped: [{kind: "shop:go", why: "no place to stand at the spot", at: 90, spot: [0.5, -1.5]}]}};
  assert.equal(refusedPlace(dropped, "shop:go", place.spot ?? null, 30), true, "R1 (emergent.js offerDuties asks place.spot for the retry guard) a walk to the stall that was just dropped is not offered again at once");
  keeperEntry.mob.doing = "is walking";
  assert.match(duty.wants(buyerEntry)?.doing ?? "", /is buying bread from/, "the keeper left their post: the stall is closed, the shopper goes to the keeper where they are");
});

await test("B2f (kernel16) a buyer whose pack is full buys nothing and says so: the coin of the purse goes back to the sim whole, nothing is thrown (it was a throw that killed a 14-day run)", async () => {
  const {w, b, rt, buyerEntry, buyerPack} = scene("m3-b2f"), money0 = moneyOf(w), all0 = coinOfAll(w), coin0 = w.npcs[b.id].coin;
  await Promise.all(rt.stalls.update());
  rt.shop.shopDuty().wants(buyerEntry);
  const inv = buyerPack(); inv.slots.forEach((s, i) => { inv.slots[i] = newStack(ITEM.stone, 64); }); // every slot holds a full stack of stone: no room for any coin
  await Promise.all(rt.shop.update());
  assert.equal(rt.shop.over.get(b.id), "pack full");
  assert.equal(w.npcs[b.id].coin, coin0, "the whole purse is back in the sim");
  assert.ok(rt.shop.said.some(s => /does not fit the pack/.test(s)), "the card says why");
  assert.equal(moneyOf(w), money0); assert.equal(coinOfAll(w), all0); clean(w);
});

await test("B2 a sale by body: real coin and goods between two packs, the sim books one deal, no player sale", async () => {
  const {sim, w, t, k, b, rt, buyerEntry, buyerPack, keeperPack} = scene("m3-b2"), money0 = moneyOf(w), all0 = coinOfAll(w);
  await Promise.all(rt.stalls.update());
  rt.shop.shopDuty().wants(buyerEntry);
  buyerPack().add(ITEM.copper_coin, 0); // nothing in the pack: the sim's purse gives the coin items
  await Promise.all(rt.shop.update());
  const bread = buyerPack().count("bread"), meals = buyerEntry.person.wants.meals;
  assert.ok(bread >= 1 && bread === Math.min(BREAD, Math.ceil(meals / 2.5)), "bought " + bread + " bread for " + meals.toFixed(1) + " meals wanted");
  assert.equal(rt.stalls.onStall(rt.stalls.open.get(k.id)), BREAD - bread, "the stall's crate gave the bread");
  assert.equal(keeperPack().count("bread"), 0, "the keeper's pack holds no stall goods (R2)");
  assert.equal(rt.shop.over.get(b.id), "bought");
  assert.equal(buyerPack().count("copper_coin") + buyerPack().count("silver_coin") + buyerPack().count("gold_coin"), 0, "the purse is closed: the coin items went back to the sim");
  assert.ok(w.npcs[b.id].coin < BUYER_COPPER && w.npcs[b.id].coin > 0, "the buyer's coin in the sim fell by the price: " + w.npcs[b.id].coin);
  assert.equal(w.packs[b.id][G.bread], bread * Q, "the sim's pack of the buyer holds what the body holds");
  assert.equal(rt.packs.told(buyerPack(), "bread"), bread);
  assert.equal(moneyOf(w), money0); assert.equal(coinOfAll(w), all0); clean(w);
  const paid = BUYER_COPPER - w.npcs[b.id].coin;
  await Promise.all(rt.stalls.closeAll());
  assert.equal(w.outside, 0, "no player sale: the stall closed with the deal as the keeper's own"); assert.equal(w.npcs[k.id].coin, 100 + paid, "the keeper has the coin");
  assert.equal(t.claims[G.bread].find(c => c[0] === k.id)[1], (BREAD - bread) * Q, "the rest is back on the stall");
  assert.equal(moneyOf(w), money0); clean(w);
  rt.stalls.paused.clear(); // the shopping goes home: the put into the house crate, named "store"
  withPlace([buyerPack()], "store", () => takeStacks(buyerPack(), "bread", bread));
  await rt.packs.settle();
  assert.equal(w.packs?.[b.id]?.[G.bread] ?? 0, 0, "B3 the sim's pack is empty after the put-down"); assert.equal(w.npcs[b.id].hold[G.bread], bread * Q, "the bread is in the buyer's store");
  clean(w);
});

await test("B4 nobody at the stall: nothing moves, the shopper leaves", async () => {
  const {w, b, rt, buyerEntry, buyerPack, keeperEntry} = scene("m3-b4");
  await Promise.all(rt.stalls.update());
  rt.shop.shopDuty().wants(buyerEntry);
  const before = JSON.stringify(w.npcs.map(p => [p.coin, p.hold])) + JSON.stringify(w.stalls); // the stall is open
  keeperEntry.mob.doing = "is walking"; // the keeper went off
  await Promise.all(rt.shop.update());
  assert.match(rt.shop.over.get(b.id), /closed/); assert.equal(buyerPack().count("bread"), 0);
  assert.equal(rt.shop.tried.get(b.id), undefined, "T34-8 p6: the trip is not spent, he re-plans at once (another seller, or a door) and says why");
  assert.match(rt.shop.said.at(-1), /left: closed: nobody is at the stall/);
  assert.equal(JSON.stringify(w.npcs.map(p => [p.coin, p.hold])) + JSON.stringify(w.stalls), before, "nothing moved"); assert.equal((w.purses ?? []).length, 0, "no purse was opened");
});

await test("B5 no coin: nothing moves and the words say so", async () => {
  const {w, b, rt, buyerEntry, buyerPack} = scene("m3-b5", {coin: 0});
  await Promise.all(rt.stalls.update());
  rt.shop.shopDuty().wants(buyerEntry);
  await Promise.all(rt.shop.update());
  assert.equal(buyerPack().count("bread"), 0); assert.equal((w.purses ?? []).length, 0, "the purse was closed again");
  assert.match(rt.shop.said[0], /did not buy: .*coin/); assert.equal(rt.shop.over.get(b.id), "could not buy"); clean(w);
  console.log("     said:", rt.shop.said[0]);
});

await test("B6 a sim without the shop commands has no shoppers", () => {
  assert.equal(hasShopping(["damage_building", "stall_open", "stall_close", "pack_up"]), false);
});

// ---- market5 job 3: a sale happens where the seller is (no stall needed)
await test("D1 a shopper buys at the seller's work spot while the seller works: the seller loses no work, the sim books one deal, the stall closes with it", async () => {
  const {w, t, k, b, rt, buyerEntry, keeperEntry, buyerPack, keeperPack} = scene("m5-d1"), money0 = moneyOf(w);
  keeperEntry.mob.doing = "works"; // at the workplace, not at the stall post
  const place = rt.shop.shopDuty().wants(buyerEntry)(); // a door seller's place is a function: asked again every frame (followSeller)
  assert.match(place.doing, /is buying bread from/); assert.deepEqual(place.target, [0.5, 0.5], "faces the seller's body"); assert.equal(rt.stalls.open.size, 0, "nothing is open in the sim yet");
  await Promise.all(rt.shop.update());
  const bread = buyerPack().count("bread"), meals = buyerEntry.person.wants.meals;
  assert.ok(bread >= 1 && bread === Math.min(BREAD, Math.ceil(meals / 2.5)), "bought " + bread + " bread");
  assert.equal(keeperEntry.mob.doing, "works", "the seller was not taken off their work");
  assert.equal(rt.stalls.open.size, 0, "the door stall closed with the deal"); assert.equal((w.stalls ?? []).length, 0); assert.equal(keeperPack().count("bread"), 0, "what was not sold went back to the sim");
  assert.equal(t.claims[G.bread].find(c => c[0] === k.id)[1], (BREAD - bread) * Q, "the rest is listed again");
  assert.ok(w.npcs[k.id].coin > 100, "the seller has the coin"); assert.equal(w.outside, 0, "no player sale"); assert.equal(moneyOf(w), money0);
  assert.equal(rt.shop.over.get(b.id), "bought"); assert.equal(rt.shop.carrying.get(b.id)[0].units, bread, "the shopping is carried home to the house crate");
  clean(w);
});

await test("D2 the seller is asleep: the shopper finds nobody, nothing moves; D3 a seller of the shopper's own household is not a seller to them", async () => {
  const {w, b, rt, buyerEntry, keeperEntry} = scene("m5-d2"), before = JSON.stringify(w.npcs.map(p => [p.coin, p.hold]));
  keeperEntry.mob.doing = "is asleep";
  assert.equal(rt.shop.shopDuty().wants(buyerEntry), null, "nobody about: nowhere to go");
  keeperEntry.mob.doing = "works"; rt.shop.shopDuty().wants(buyerEntry); keeperEntry.mob.doing = "is asleep";
  await Promise.all(rt.shop.update());
  assert.match(rt.shop.over.get(b.id), /not about/); assert.equal(JSON.stringify(w.npcs.map(p => [p.coin, p.hold])), before, "nothing moved");
  const home = {}; buyerEntry.places = {homeLot: home}; keeperEntry.places = {...keeperEntry.places, homeLot: home}; keeperEntry.mob.doing = "works"; rt.shop.over.clear(); rt.shop.tried.clear();
  assert.equal(rt.shop.shopDuty().wants(buyerEntry), null, "the same household: no sale to oneself");
  clean(w);
});

await test("B7 the keeper's body is gone (walked out of the body radius) with the stall open: the stall closes, nothing throws, goods and coin go back to the lister", async () => {
  const {w, k, rt, keeperEntry} = scene("m9-b7"), money0 = moneyOf(w);
  await Promise.all(rt.stalls.update());
  assert.equal(rt.stalls.open.size, 1, "the stall is open");
  assert.ok(rt.stalls.view(k.id), "the buy window can read it");
  keeperEntry.mob = null; // the seller left the body radius: no body now, as the page's 40 errors did
  await Promise.all(rt.stalls.update());
  assert.equal(rt.stalls.open.size, 0, "the record closed");
  assert.equal((w.stalls ?? []).length, 0, "the sim's stall closed too");
  assert.deepEqual(rt.shop.stallsIn(keeperEntry.town.id), [], "the shoppers' look finds no stall and does not throw");
  assert.equal(moneyOf(w), money0, "money constant"); clean(w);
});

await test("B8 the body is gone before the stall opens (v9page: 'has no body and never had an actor' after the sim took the goods and coin): nothing opens, nothing is taken; gone DURING the sim's answer: no throw, the next look closes the stall", async () => {
  const {w, t, k, rt, keeperEntry} = scene("m10-b8"), money0 = moneyOf(w), claimOf = () => t.claims[G.bread].filter(c => c[0] === k.id).reduce((s, c) => s + c[1], 0), coin0 = k.coin;
  const body = keeperEntry.mob; keeperEntry.mob = null; // no body and no actor made yet
  assert.equal(await rt.stalls.openStall(keeperEntry, "bread"), false, "nothing opens");
  assert.equal((w.stalls ?? []).length, 0, "the sim holds no stall"); assert.equal(k.coin, coin0, "the keeper's coin did not leave"); assert.ok(claimOf() > 0, "the listing is still the keeper's"); assert.match(rt.stalls.stale.at(-1), /has no body now/);
  keeperEntry.mob = body; const command = rt.sim.command.bind(rt.sim);
  rt.sim.command = async cmd => { const answer = await command(cmd); if (cmd.kind === "stall_open") keeperEntry.mob = null; return answer; }; // the body goes while the sim answers
  assert.equal(await rt.stalls.openStall(keeperEntry, "bread"), true, "the stall opens on the actor taken before the await");
  assert.equal(rt.stalls.open.size, 1);
  await Promise.all(rt.stalls.update());
  assert.equal(rt.stalls.open.size, 0, "the next look closes it"); assert.equal((w.stalls ?? []).length, 0, "the sim's stall closed too");
  assert.equal(moneyOf(w), money0, "money constant"); clean(w);
});


await test("B9 (mind13, Glenrock day 4: a tab_sale between two of one household threw 'one household is one purse') a stall of the shopper's own household is no stall to them: stallsIn leaves it out, the duty finds no seller; a stall of another household is still listed", async () => {
  assert.equal(sameHousehold({id: 5, home: {head: 3}}, {id: 3, home: {head: null}}), true); assert.equal(sameHousehold({id: 5, home: {head: 3}}, {id: 8, home: {head: 8}}), false);
  const {w, k, b, rt, buyerEntry, keeperEntry} = scene("m13-b9");
  await Promise.all(rt.stalls.update());
  assert.equal(rt.stalls.open.size, 1, "the stall is open");
  assert.equal(rt.shop.stallsIn(keeperEntry.town.id, buyerEntry).length, 1, "another household: the stall is listed to the buyer");
  buyerEntry.person = {...buyerEntry.person, home: {...buyerEntry.person.home, head: k.id}}; // the buyer is now a member of the keeper's household
  assert.equal(rt.shop.stallsIn(keeperEntry.town.id).length, 1, "with no shopper named, every open stall");
  assert.deepEqual(rt.shop.stallsIn(keeperEntry.town.id, buyerEntry), [], "own household: not listed");
  assert.equal(rt.shop.shopDuty().wants(buyerEntry), null, "no stall and no door of another household: nowhere to go");
  assert.equal(b.id === k.id, false); clean(w);
});

await test("B10 a seller lists grain first and wood behind it (the sim's `lists`): a person sent for 2 wood finds him as the seller of wood, not only of the headline good (market12 W1: a woodcutter's wood hid behind his grain)", async () => {
  const {rt, b, buyerEntry, keeperEntry} = scene("m13-b10");
  keeperEntry.mob.doing = "works"; keeperEntry.person = {...keeperEntry.person, forSale: {good: "grain", units: 5}, lists: [{good: "grain", units: 5}, {good: "wood", units: 9}]};
  rt.shop.errand(b.id, "wood", 2);
  const found = rt.shop.doorSeller(buyerEntry);
  assert.equal(found?.good, "wood", "the errand's good is found behind the headline"); assert.equal(found.units, 9); assert.equal(found.entry, keeperEntry);
  rt.shop.cancelErrand(b.id); keeperEntry.person = {...keeperEntry.person, lists: [{good: "grain", units: 5}]};
  rt.shop.errand(b.id, "wood", 2); assert.notEqual(rt.shop.doorSeller(buyerEntry)?.good, "wood", "no wood listed: no seller of wood (the hungry buyer may still take his grain)");
});

await test("B11 the sim says \"no such stall is open\" for a stall the desk thought open (page error, stall_close of person 845: not reproduced): the error is rethrown with the desk's record (lister, stander, good, what the stall opened with), nothing swallowed", async () => {
  const {w, k, rt} = scene("m13-b11");
  await Promise.all(rt.stalls.update()); assert.equal(rt.stalls.open.size, 1, "the desk has it open");
  w.stalls.length = 0; // the sim lost the stall (a stander died in a day step, say)
  await assert.rejects(() => rt.stalls.closeStall(rt.avatars.entries.get(k.id)), error => /no such stall is open/.test(error.message) && new RegExp(`"lister":${k.id}`).test(error.message) && /"good":"bread"/.test(error.message) && error.cause instanceof Error);
});

console.log(`${passed} passed`);

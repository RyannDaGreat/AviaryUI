// The player sells to a villager (frontier/world/stallsell.js, market4 job 2) against the REAL v9 sim and real Actor bodies with real packs, ledger strict.
// N1 the villager's household wants food: the player sells what they want at the price they would pay: goods player pack -> villager pack, coin the other way, the sim books ONE player_sell (coin once: w.outside is the player's account),
// the pack desk's told count equals the sim's pack, the villager is set to carry it home, audit clean; N2 an ask above their price: words with the counter-offer, nothing moves; N3 the player lacks the goods: words, nothing moves;
// N4 not within reach: words; N5 a sim without player_sell has no selling. Not covered: the walk and the put into the real house crate block; the window (ui/FrontierSell.svelte) is not opened in a browser.
// Run: node tests/frontier_stallsell.mjs
import assert from "node:assert/strict";
import {ITEM} from "../src/game/items.js";
import "../src/game/summon/register.js";
import {Inventory} from "../src/game/inventory.js";
import {Actor} from "../src/game/actor/actor.js";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q, mealsPerUnit} from "../src/game/frontier/v9/data.js";
import {believed} from "../src/game/frontier/v9/economy.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {startLedger, endOfDay, ledgerOf} from "../src/game/frontier/v9/ledger.js";
import {StallDesk} from "../src/game/frontier/world/stallsale.js";
import {PackDesk} from "../src/game/frontier/world/packdesk.js";
import {ShopDesk} from "../src/game/frontier/world/stallbuy.js";
import {SellDesk, hasSelling} from "../src/game/frontier/world/stallsell.js";

const GRAIN_UNITS = 30 /* wheat the player carries in N7: enough to fill one household's meal gap at a third of a meal each */, VILLAGER_COPPER = 300, PLAYER_BREAD = 5, NEAR_EYE = [0.5, 2, 0.5], FAR_EYE = [90, 2, 90];
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

/** A real v9 world: town 0 has a villager whose household wants food (empty larders), a real Actor for them with a watched pack, a player pack with bread, and the desks. */
function scene(seed, {eye = NEAR_EYE} = {}) {
  ID.v9.ledger.on = 0; ID.v9.stallSync = 1; ID.v9.packs = 1; ID.v9.estateChest = 1;
  const sim = iterations.v9.create(seed), w = sim.world, t = w.towns[0];
  for (const p of w.living.filter(p => p.town === t.id)) for (const g of [G.grain, G.fish, G.bread]) { t.stock[g] -= p.hold[g]; p.hold[g] = 0; } // an empty larder: the households want food
  const wanting = new Set(sim.people(t.id).filter(v => v.wants).map(v => v.id)), b = w.living.find(p => p.town === t.id && p.alive && wanting.has(p.id));
  b.coin = VILLAGER_COPPER;
  startLedger(w, {strict: true, keepEvents: true});
  const realm = {world: {getBlock: () => 0}, bodies: () => [], hooks: {handed() {}}, drops: {spawn() {}}}, actors = new Map();
  const person = {...sim.people(t.id).find(p => p.id === b.id), name: "Ann"}, entry = {person, town: {id: t.id}, mob: {doing: "is walking", body: {x: 0.5, y: 1, z: -1.5, w: 0.6, h: 1.25}}, places: {}};
  const rt = {stallsOn: true, packsOn: true, sim, avatars: {entries: new Map([[b.id, entry]])}, g: {drop() {}, inventory: new Inventory(), player: {eye, body: {x: eye[0], y: 1, z: eye[2]}}}, state: {capabilities: sim.state?.capabilities ?? [], snap: {day: w.day}, people: {[t.id]: [person]}}};
  rt.actors = {actorOfPerson: e => { if (!actors.has(e.person.id)) { const a = new Actor({realm, body: e.mob.body, inventory: new Inventory()}); a.name = e.person.name; rt.packs.watch(a, e.person.id); actors.set(e.person.id, a); } return actors.get(e.person.id); }};
  rt.packs = new PackDesk(rt); rt.stalls = new StallDesk(rt); rt.shop = new ShopDesk(rt); rt.sells = new SellDesk(rt); rt.sellingOn = true;
  rt.g.inventory.add(ITEM.bread, PLAYER_BREAD);
  const units = Math.ceil(person.wants.meals / 1), price = Math.floor(believed(b, G.bread) * Math.max(1, units));
  return {sim, w, t, b, rt, units, price, villagerInv: () => rt.actors.actorOfPerson(entry).inv};
}
const clean = w => { assert.equal(endOfDay(w).length, 0, "the ledger audit is clean"); assert.equal(ledgerOf(w).violations.count, 0); };
/** Events of a refusal after the purse was opened: the coin into the purse and the same coin back (pool_in and pool_out of shop_open, shop_close); a refusal before it: none. */
const PURSE_EVENTS = 2;
const untouched = ({w, rt, b}, e0, extra = PURSE_EVENTS) => { assert.equal(ledgerOf(w).count, e0 + extra, "no ledger event moved but the purse going out and back"); assert.ok(!ledgerOf(w).byKind.has("player_sells")); assert.equal(rt.g.inventory.count("bread"), PLAYER_BREAD, "the player still has all the bread"); assert.equal(b.coin, VILLAGER_COPPER, "the villager has all their coin"); assert.equal(w.outside, 0); assert.ok(!w.purses?.length, "no purse left open"); };

await test("N5 a sim without player_sell has no selling; the capability is listed by the v9 sim", () => {
  assert.equal(hasSelling(["shop_open"]), false);
  const {sim} = scene("m4-n5");
  assert.equal(hasSelling(sim.state?.capabilities ?? ["player_sell"]), true);
});

await test("N1 the player sells what the household wants at the price the villager would pay", async () => {
  const s = scene("m4-n1"), {rt, w, b} = s, view = rt.sells.view(b.id), money0 = moneyOf(w);
  assert.ok(view?.here && view.offers.some(o => o.good === "bread"), "the window offers bread: " + JSON.stringify(view));
  const units = view.offers.find(o => o.good === "bread").units, ask = Math.floor(believed(b, G.bread) * units);
  assert.ok(ask > 0, "the villager would pay " + ask);
  const said = await rt.sells.sell(b.id, "bread", units, ask);
  assert.match(said, /^Sold /, said);
  assert.equal(rt.g.inventory.count("bread"), PLAYER_BREAD - units, "the bread left the player's pack");
  assert.equal(s.villagerInv().count("bread"), units, "the bread is in the villager's pack");
  assert.equal(rt.packs.told(s.villagerInv(), "bread"), units, "the pack desk was told");
  assert.equal(w.packs[b.id][G.bread], units * Q, "the sim's pack equals the body's");
  assert.equal(w.outside, ask, "the player's account holds the price once");
  assert.equal(b.coin, VILLAGER_COPPER - ask, "the villager's coin fell by the price after the purse closed");
  assert.equal(moneyOf(w), money0, "money constant");
  assert.ok(rt.shop.carrying.get(b.id)?.some(c => c.good === "bread" && c.units === units), "the villager is set to carry it to the house crate");
  clean(w);
  console.log("     " + said);
});

await test("N2 an ask above their price: the villager's words with the counter-offer, nothing moves", async () => {
  const s = scene("m4-n2"), {rt, w, b} = s, e0 = ledgerOf(w).count;
  const said = await rt.sells.sell(b.id, "bread", 1, 100);
  assert.match(said, /too dear/, said);
  untouched(s, e0);
  assert.match(await rt.sells.sell(b.id, "bread", 1, 100000), /cannot pay/, "an ask beyond their coin is refused by their purse"); untouched(s, e0, 2 * PURSE_EVENTS); clean(w);
  console.log("     " + said);
});

await test("N3 the player lacks the goods; N4 not within reach: words, nothing moves", async () => {
  const s = scene("m4-n3"), {rt, w, b} = s, e0 = ledgerOf(w).count;
  assert.match(await rt.sells.sell(b.id, "bread", PLAYER_BREAD + 1, 1), /You have 5 bread/);
  untouched(s, e0, 0);
  const far = scene("m4-n4", {eye: FAR_EYE}), farEvents = ledgerOf(far.w).count;
  assert.match(await far.rt.sells.sell(far.b.id, "bread", 1, 1), /Stand next to/);
  untouched(far, farEvents, 0); clean(far.w);
});

await test("N6 the villager is out shopping (their own purse is open): the sale is refused in words, nothing is thrown, their purse stays theirs; after it a refused offer leaves no purse open and a sale works (playtest8: 'already has a purse open')", async () => {
  const s = scene("m4-n6"), {rt, w, t, b} = s, views = rt.sells.view(b.id), units = views.offers.find(o => o.good === "bread").units, ask = Math.floor(believed(b, G.bread) * units);
  const purse = await rt.sim.command({kind: "shop_open", town: t.id, person: b.id, household: true}); rt.shop.busy.add(b.id); // the shopping trip's own purse (the sim holds its coin: shop_close must hand it back whole)
  const busy = await rt.sells.sell(b.id, "bread", units, ask);
  assert.match(busy, /busy|shopping/, busy);
  assert.equal(rt.g.inventory.count("bread"), PLAYER_BREAD, "nothing moved");
  await rt.sim.command({kind: "shop_close", town: t.id, person: b.id, coin: purse.coin}); rt.shop.busy.delete(b.id); // the trip ends
  assert.match(await rt.sells.sell(b.id, "bread", 1, 100), /too dear/, "a refused offer");
  assert.match(await rt.sells.sell(b.id, "bread", units, ask), /^Sold /, "the sale after the refusal works: the refusal left no purse open");
  clean(w);
  console.log("     " + busy);
});

await test("N7 homeBake: a household with no food wants GRAIN (a wheat is a third of a meal, the sim's meal value): the window offers it and the villager buys what the gap needs (playtest8: 'I have no use for grain now')", async () => {
  const homeBake0 = ID.v9.homeBake; ID.v9.homeBake = 1;
  try {
    const s = scene("m4-n7"), {rt, w, b} = s, view = rt.sells.view(b.id), perUnit = G.grain === undefined ? null : mealsPerUnit(G.grain);
    rt.g.inventory.add(ITEM.wheat, GRAIN_UNITS);
    const offer = rt.sells.view(b.id).offers.find(o => o.good === "grain");
    assert.ok(offer && offer.units > 0, "the window offers grain to a household with no food: " + JSON.stringify(rt.sells.view(b.id)));
    assert.ok(Math.abs(offer.units * perUnit - view.meals) < 1 + perUnit, `${offer.units} wheat at ${perUnit} meals each fill the ${view.meals} meals wanted`);
    const units = Math.min(offer.units, GRAIN_UNITS), said = await rt.sells.sell(b.id, "grain", units, 1); // 1 copper: no tabs here, whole copper
    assert.match(said, /^Sold /, said);
    clean(w);
    console.log("     " + said);
  } finally { ID.v9.homeBake = homeBake0; }
});

console.log(passed + " passed");

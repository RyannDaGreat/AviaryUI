// The hunger ruling (main's, not approved by the owner) on a v9 town played NEAR (match/neartown.js), tick 0.1 s: a hungry person eats from the pack, else from the home crate, else goes to BUY food.
// H1 hungry, with coin, an empty pack, an empty crate, and a seller with bread listed: the body walks to the seller, buys (stall_open, stall_deal), eats from the pack (pack_down "eaten"), and the bar rises.
// H2 hungry (bar at the sprint level) with food in the household's stock (the town stock the day's meals eat from; real crate items are not what a meal eats yet): the body does not go to buy, the hunger stop sends it home and it eats there.
// H3 hungry, with coin and no seller anywhere: the words "wants food and no one sells any" are said once, and the person does not flap into and out of the shop duty.
// Setup is by hand and said so: the shopper's wants (the sim's household gap), coin and bar are set on the entry and the sim person; the seller's bread is a real claim in the sim town (the sim's ledger is off in near towns).
// Run: node tests/frontier_hungerbuy.mjs   (a few minutes: makes a year-100 sim)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {G, Q} from "../src/game/frontier/v9/data.js";
import {forSaleOf} from "../src/game/frontier/v9/stallsync.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";
import {MEAL_KEYS} from "../src/game/frontier/world/day/packmeal.js";
import {housePlaces} from "../src/game/frontier/world/places.js";
import {ITEM} from "../src/game/items.js";

const SEED = "frontier-6", TOWN = 2, TICK_S = 0.1, MORNING = 0.05 /* day share: people are out at their trades */, MORNING_END = 0.15 /* later and a trip of TRIP_MAX_S runs into the next sim day, whose people view replaces the setup */, SEARCH_STEP_S = 5, SEARCH_MAX_S = 900;
const HUNGRY_BAR = {hunger: 6, saturation: 0}, COIN = 100, BREAD_UNITS = 4, WANTED_MEALS = 3, TRIP_MAX_S = 400 /* under the rest of the day after MORNING: the sim day does not turn */, NO_SELLER_S = 400;
const TRACE_EVERY_S = 20, HOME_FOOD = 30, STARVING_BAR = {hunger: 2, saturation: 0};
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

const head = await makeNearTown({seed: SEED, townId: TOWN}), {rt, sim} = head, w = sim.world, DS = rt.g.ages.daySeconds;
console.log(`near town ${head.town.id} ${head.town.name}: ${head.entries.length} people, day = ${DS} s`);

rt.avatars.emergent.duties.delete("stall"); await Promise.all(rt.stalls.closeAll()); // no stalls in this town: the only sellers are the ones the test makes (a shopper prefers a stall to a door seller)
/** Command. Plays `seconds` of game time at tick 0.1. @param {number} seconds */
const play = seconds => runNearDays(head, seconds / DS, {tick: TICK_S});
/** Query. The actor (real pack) of an entry. @param {object} e */
const actorOf = e => rt.stalls.actorOf(e);
/** Query. Meals in the real pack of an entry (units of food items). @param {object} e @returns {number} */
const packMeals = e => MEAL_KEYS.reduce((n, key) => n + actorOf(e).inv.count(key), 0);
/** Query. The crate cell of a person's house (the tool post's block, as stallbuy.js stow). @param {object} e */
const crateCell = e => { const t = housePlaces(e.places.homeLot).tool; return {x: Math.floor(t.x), y: Math.floor(t.y), z: Math.floor(t.z)}; };
/** Query. Units of an item in the crate block. @param {object} e @param {string} key */
const crateHolds = (e, key) => { const c = crateCell(e); return (rt.g.containers.get(`${c.x},${c.y},${c.z}`) ?? []).reduce((n, s) => n + (s?.id === ITEM[key] ? s.n : 0), 0); };
/** Query. Whether an entry is out at its trade: a body, awake, at a work task of its own (no duty). @param {object} e */
const atWork = e => e.mob?.body && e.day && !/asleep/.test(e.mob.doing ?? "") && currentOf(e.day)?.kind === "work" && !currentOf(e.day).duty;
/** Command. Plays until at least `count` people not in `taken` are out at their trade with a home, no meal in the pack and no stall; returns them. @param {number} count @param {Set<number>} taken @returns {Promise<object[]>} */
async function peopleAtWork(count, taken) {
  for (let s = 0; s < SEARCH_MAX_S; s += SEARCH_STEP_S) {
    if (rt.clock % 1 >= MORNING && rt.clock % 1 <= MORNING_END) {
      const found = [...rt.avatars.entries.values()].filter(e => !taken.has(e.person.id) && atWork(e) && e.places?.homeLot && !packMeals(e) && !rt.stalls.open.has(e.person.id));
      if (found.length >= count) return found.slice(0, count);
    }
    await play(SEARCH_STEP_S);
  }
  throw new Error(`fewer than ${count} people out at their trade within ${SEARCH_MAX_S} s`);
}
/** Command. Makes a person a hungry shopper by hand: the sim's household gap (wants), coin in the sim, a hungry bar. @param {object} e */
function makeHungry(e) { for (const other of rt.avatars.entries.values()) { other.person.wants = null; other.person.forSale = null; } /* nobody else shops or sells (the day's own wants come back at the next sim day) */ rt.shop.tried.delete(e.person.id); /* a trip today already made would bar this one (RETRY_DAYS) */ e.person.wants = {meals: WANTED_MEALS}; w.npcs[e.person.id].coin = COIN; e.bar = {...HUNGRY_BAR}; }
/** Command. Makes a person a seller: BREAD_UNITS of bread listed as a real claim in the sim town, and the view's forSale. @param {object} e */
function makeSeller(e) {
  const t = w.towns[e.town.id], g = G.bread;
  t.claims.forEach((claims, other) => { for (const c of claims) if (c[0] === e.person.id) t.stock[other] -= c[1]; t.claims[other] = claims.filter(c => c[0] !== e.person.id); }); // their other listings go: the person sells bread only
  t.claims[g].push([e.person.id, BREAD_UNITS * Q, 1]); t.stock[g] += BREAD_UNITS * Q;
  for (const other of rt.avatars.entries.values()) other.person.forSale = null; // this seller is the only one
  e.person.forSale = forSaleOf(w, w.npcs[e.person.id]);
}
/** Query. Sim command rows of a kind for a person since index `from`. @param {string} kind @param {number} person @param {number} from */
const commands = (kind, person, from) => head.commandLog.slice(from).filter(r => r.cmd.kind === kind && [r.cmd.person, r.cmd.buyer, r.cmd.keeper].includes(person));

await test("H1 hungry, coin, empty pack, empty crate, a seller with bread: walks, buys, eats, hunger falls", async () => {
  const [shopper, seller] = await peopleAtWork(2, new Set());
  assert.notEqual(shopper.places.homeLot, seller.places.homeLot, "different households");
  makeHungry(shopper); makeSeller(seller);
  console.log(`  seller ${seller.person.name}: forSale ${JSON.stringify(seller.person.forSale)}, open stall ${rt.stalls.open.has(seller.person.id)}, stalls open ${rt.stalls.open.size}; shopper pack bread ${packMeals(shopper)}`);
  console.log(`  wants() now: ${JSON.stringify(rt.avatars.emergent.duties.get("shop").wants(shopper))}, failed ${rt.shop.failed.has(shopper.person.id)}, carrying ${rt.shop.carrying.has(shopper.person.id)}, tried ${rt.shop.tried.get(shopper.person.id)} on sim day ${rt.shop.day()}; door seller ${rt.shop.doorSeller(shopper)?.entry.person.name}; task until ${currentOf(shopper.day).until}, covers ${rt.avatars.emergent.covers(shopper)}, rule ${rt.avatars.emergent.rule}`);
  assert.equal(crateHolds(shopper, "bread"), 0, "the crate is empty");
  const id = shopper.person.id, cmd0 = head.commandLog.length, hunger0 = shopper.bar.hunger, start = {...shopper.mob.body};
  let duty = false, lowest = hunger0;
  for (let s = 0; s < TRIP_MAX_S && !commands("pack_down", id, cmd0).some(r => r.cmd.to === "eaten"); s++) { await play(1); if (s % TRACE_EVERY_S === 0) console.log(`    ${(rt.clock % 1).toFixed(3)} day share, task ${currentOf(shopper.day)?.id} duty ${currentOf(shopper.day)?.duty ?? "-"}, doing "${shopper.mob.doing}", bar ${shopper.bar.hunger.toFixed(1)}, stop ${shopper.day.outcome.stopped.map(x => x.why)}, wants ${!!shopper.person.wants}`); duty ||=currentOf(shopper.day)?.duty === "shop"; lowest = Math.min(lowest, shopper.bar.hunger); }
  const deals = head.commandLog.slice(cmd0).filter(r => r.cmd.kind === "stall_deal" && r.cmd.buyer === id), eaten = commands("pack_down", id, cmd0).filter(r => r.cmd.to === "eaten");
  const b = shopper.mob.body, name = p => rt.avatars.entries.get(p)?.person.name;
  for (const r of head.commandLog.slice(cmd0)) if ([r.cmd.person, r.cmd.buyer, r.cmd.keeper].includes(id) || r.cmd.person === seller.person.id) console.log(`    ${(r.clock * 24).toFixed(2)}h ${r.cmd.kind} ${r.cmd.good ?? ""} ${r.cmd.units ?? r.cmd.qty ?? ""} person ${name(r.cmd.person) ?? ""} buyer ${name(r.cmd.buyer) ?? ""} keeper ${name(r.cmd.keeper) ?? ""} to ${r.cmd.to ?? ""}${r.error ? " ERROR " + r.error : ""}`);
  console.log(`  ${shopper.person.name} (hunger ${hunger0}) bought from ${seller.person.name}: ${deals.length} deals (${deals.map(r => r.cmd.units + " " + r.cmd.good).join(", ")}), ate ${eaten.length}, bar now ${shopper.bar.hunger.toFixed(2)} (lowest ${lowest.toFixed(2)}), moved ${Math.hypot(b.x - start.x, b.z - start.z).toFixed(1)} blocks; said ${JSON.stringify(rt.shop.said)}`);
  assert.ok(duty, "the shop duty was the person's task");
  assert.ok(deals.length >= 1, "bought bread from the seller (stall_deal)");
  assert.ok(eaten.length >= 1, "ate from the pack (pack_down to eaten)");
  assert.ok(shopper.bar.hunger > lowest, "hunger fell: the bar rose after the meal");
  assert.equal(rt.shop.failed.size + rt.stalls.failed.size, 0, "no desk failed");
  const t = w.towns[seller.town.id]; t.stock[G.bread] -= t.claims[G.bread].filter(c => c[0] === seller.person.id).reduce((n, c) => n + c[1], 0); t.claims[G.bread] = t.claims[G.bread].filter(c => c[0] !== seller.person.id); // the made-up listing goes: no other day's shopper buys it
});

await test("H2 hungry, bread in the home crate: does not go to buy; the crate's bread is eaten", async () => {
  const [shopper, seller] = await peopleAtWork(2, new Set([...rt.shop.tried.keys()]));
  makeHungry(shopper); makeSeller(seller);
  const stock = shopper.town.stock;
  for (const kind of ["bread", "grain", "fish"]) stock[kind] = (stock[kind] ?? 0) + HOME_FOOD; shopper.bar = {...STARVING_BAR}; // the household's food is the sim's town stock (emergent.js decideMeal eats from it); hungry: the bar is at the level where the player cannot sprint
  console.log(`  hungryWithFoodAtHome ${rt.shop.hungryWithFoodAtHome(shopper)}, bar ${JSON.stringify(shopper.bar)}, stock ${JSON.stringify(stock)}`);
  const eaten0 = shopper.day.outcome.eaten.length, eaten = () => shopper.day.outcome.eaten.length - eaten0;
  let shopped = false;
  for (let s = 0; s < TRIP_MAX_S && !eaten(); s++) { await play(1); shopped ||= !eaten() && currentOf(shopper.day)?.duty === "shop"; } // before the meal only: once fed the household's gap may send them shopping
  console.log(`  ${shopper.person.name}: shop duty taken ${shopped}, meals eaten today ${eaten()}, items ${JSON.stringify(shopper.day.outcome.items)}, bar ${shopper.bar.hunger.toFixed(2)}, doing "${shopper.mob.doing}", stops ${JSON.stringify(shopper.day.outcome.stopped)}`);
  assert.ok(!shopped, "no shop trip while home has a meal");
  assert.ok(eaten() > 0 && shopper.bar.hunger > STARVING_BAR.hunger, "the person ate at home and the bar rose");
});

await test("H3 hungry, coin, no seller anywhere: says it once, no flapping", async () => {
  const [shopper] = await peopleAtWork(1, new Set([...rt.shop.tried.keys()]));
  for (const kind of ["bread", "grain", "fish"]) shopper.town.stock[kind] = 0; // nothing to eat at home (H2 filled the stock)
  makeHungry(shopper);
  const name = shopper.person.name, words = `${name} wants food and no one sells any`, said0 = rt.shop.said.filter(x => x === words).length /* said on earlier days, before this test hungered them */, count = () => rt.shop.said.filter(x => x === words).length - said0;
  let flips = 0, was = false, firstAt = null;
  for (let s = 0; s < NO_SELLER_S; s++) {
    await play(1);
    if (s % TRACE_EVERY_S === 0) console.log(`    ${(rt.clock % 1).toFixed(3)} day share, task ${currentOf(shopper.day)?.id} until ${currentOf(shopper.day)?.until}, doing "${shopper.mob.doing}", bar ${shopper.bar.hunger.toFixed(1)}, wants ${JSON.stringify(shopper.person.wants)}, tried ${rt.shop.tried.get(shopper.person.id)}, hungryAtHome ${rt.shop.hungryWithFoodAtHome(shopper)}`);
    const now = currentOf(shopper.day)?.duty === "shop"; if (now !== was) flips++; was = now;
    if (count() && firstAt === null) firstAt = s;
    if (firstAt !== null) assert.equal(count(), 1, `said once, still once at ${s} s`);
  }
  console.log(`  ${name}: said ${count()} time(s) in ${NO_SELLER_S} s (first at ${firstAt} s), shop duty flips ${flips}; all words ${JSON.stringify(rt.shop.said.slice(-3))}; task ${currentOf(shopper.day)?.id}, bar ${shopper.bar.hunger.toFixed(1)}`);
  assert.equal(count(), 1, "said once, not again");
  assert.equal(flips, 0, "never took the shop duty with no seller");
});

console.log(`${passed} passed`);

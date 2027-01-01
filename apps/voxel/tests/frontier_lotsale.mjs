// Lots (market8 job 1; main's ruling, not approved by the owner): a good priced under a copper a unit is sold in lots, the fewest whole units whose price reaches 1 copper (v9/lots.js).
// L0 the pure rules. L1 the player buys at a stall that lists stone: one unit is refused in words, a lot sells (real packs, real coin, money constant). L2 the player offers the lot to a villager who wants stone:
// the answer is reported as it is (the theory bar LOT1 predicts a refusal: every stone want is 1 unit under a copper). Nobody of the town lists stone: the test lists it explicitly (a claim planted in the sim's town book).
// Run: node tests/frontier_lotsale.mjs   (about a minute)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {lotUnits, lotWorth, lotTaken, askWords} from "../src/game/frontier/v9/lots.js";
import {standSignLines} from "../src/game/frontier/world/diagnose.js";
import {blockedBetween} from "../src/game/actor/reach.js";
import {PERSON_CENTRE} from "../src/game/actor/actor.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {Q, G} from "../src/game/frontier/v9/data.js";
import {refCost} from "../src/game/frontier/v9/economy.js";
import {ITEM} from "../src/game/items.js";
import {keeperReached} from "../src/game/actor/stall.js";
import {valueOf, purseOf} from "../src/game/frontier/world/stallsale.js";

const SEED = "frontier-6", TOWN = 2, GOOD = "stone", STONE_ITEM = "cobble", LISTED_UNITS = 30, ASK_COIN = 0.1 /* the stall's ask per unit: a sub-copper ask, so a lot is 10 units */, PLAYER_COPPER = 500, BESIDE = 0.5, SEARCH_SECONDS = 1200, STEP_SECONDS = 1;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

await test("L0 the pure lot rules", () => {
  assert.deepEqual([lotUnits(0.3), lotUnits(0.1), lotUnits(2.5), lotUnits(0), lotUnits(1)], [4, 10, 1, 1, 1]);
  assert.equal(lotWorth([{units: 1, bid: 0.3}], 4), 0.3);
  assert.ok(Math.abs(lotWorth([{units: 2, bid: 0.6}, {units: 3, bid: 0.2}], 4) - 1.6) < 1e-9);
  assert.deepEqual([lotTaken([{units: 1, bid: 0.3}], 4), lotTaken([{units: 4, bid: 0.3}], 4)], [false, true]);
  assert.deepEqual([askWords(0.093), askWords(1.2704), askWords(2), askWords(0.3)], ["11 for a copper", "1.27 copper each", "2 copper each", "4 for a copper"]);
  assert.deepEqual(standSignLines("grain", [{name: "Gus Gale", price: askWords(0.093)}]), ["GUS GALE:", "GRAIN, 11 FOR A COPPER"]);
  assert.deepEqual(standSignLines("grain", []), [], "nobody stands: the sign says nothing (no town store)");
});

await test("L0b a buyer 3 blocks off behind a one-block counter reaches the keeper (the counter hid their middle, not their head)", () => {
  const keeper = {body: {x: 0.5, y: 10, z: 0.5, h: 1.8}, getBlock: (x, y, z) => (y === 10 && z === 1 ? 1 : 0)}, eye = [0.5, 11.6, 3.7];
  assert.ok(blockedBetween(keeper.getBlock, eye, [0.5, 10 + PERSON_CENTRE, 0.5]), "the counter hides the keeper's middle");
  assert.ok(keeperReached(keeper, eye), "the keeper is reached over the counter");
  assert.ok(!keeperReached({...keeper, getBlock: (x, y, z) => (z === 1 ? 1 : 0)}, eye), "a wall (not a one-block counter) still blocks");
});

const head = await makeNearTown({seed: SEED, townId: TOWN}), {rt} = head, desk = rt.stalls, w = head.sim.world, people = () => rt.state.people[TOWN];
const reach = e => { const b = desk.actorOf(e).body; head.player.stand(b.x + BESIDE, b.y, b.z); return keeperReached(desk.actorOf(e), rt.g.player.eye); };
let seller;
for (let s = 0; s < SEARCH_SECONDS && !(seller = [...rt.avatars.entries.values()].find(e => !e.person.forSale && !desk.open.has(e.person.id) && desk.constructor.awake(e) && reach(e))); s += STEP_SECONDS) await runNearDays(head, STEP_SECONDS / rt.g.ages.daySeconds, {tick: STEP_SECONDS});
assert.ok(seller, "someone awake and reachable who lists nothing turned up");
const id = seller.person.id, t = w.towns[TOWN], actor = desk.actorOf(seller);
// The stall's ask is askPrice(the seller's reference cost, the claim's factor), to the cent (a cost under half a cent asks nothing): a fixed factor gave a cent-rounded ask of 0 once the seller's belief was small. So the test fixes the ASK and derives the factor from the seller's reference cost.
// Plant at least one lot (the stall refuses a lot bigger than its stock, rightly).
const refPerUnit = refCost(w.npcs[id], G[GOOD]);
assert.ok(refPerUnit > 0, "the seller has a reference cost for stone to scale the ask from: " + refPerUnit);
const askK = ASK_COIN / refPerUnit, listed = Math.max(LISTED_UNITS, lotUnits(ASK_COIN));
t.claims[G[GOOD]].push([id, listed * Q, askK]); t.stock[G[GOOD]] += listed * Q;
seller.person.forSale = {good: GOOD, units: listed}; // the person view the desks read (refreshed from the sim at each new day)
console.log(`${seller.person.name} lists ${listed} ${GOOD} (planted by this test: nobody lists stone in this town)`);
const money0 = moneyOf(w), outside0 = w.outside;
let lot, kept = 0;

await test("L1 the player buys: one unit is refused in words, a lot sells at the ask, money is constant", async () => {
  head.player.inv.addQuietly(ITEM.copper_coin, PLAYER_COPPER);
  await desk.openDoor(id);
  const k = desk.keeperOf(id), rec = desk.open.get(id);
  assert.ok(k && rec?.door, "the listing is open where the keeper stands and the player reaches it");
  lot = lotUnits(rec.ask);
  console.log(`  ask ${rec.ask.toFixed(3)} a unit, lot ${lot}`);
  assert.equal(desk.view(id).lot, lot, "the buy window's view carries the lot (FrontierStall shows it)");
  assert.ok(lot > 1,`the ask is under a copper, so a lot is more than 1 (ask ${rec.ask})`);
  const one = desk.quote(k, 1);
  assert.ok(/lots of/.test(one.why ?? ""), "one unit: refused in words: " + one.why);
  const plan = desk.quote(k, lot);
  assert.ok(!plan.why && plan.price === 1, "a lot costs 1 copper: " + JSON.stringify(plan));
  const coin0 = valueOf(purseOf(head.player.inv)), words = await desk.buyKeeperLater(id, lot);
  console.log("  " + words);
  assert.equal(head.player.inv.count(STONE_ITEM), lot, "the player's real pack holds the lot");
  assert.equal(coin0 - valueOf(purseOf(head.player.inv)), 1, "the player paid 1 copper in coin items");
  await desk.closeDoor(id);
  assert.equal(moneyOf(w), money0, "money constant");
  kept = head.player.inv.count(STONE_ITEM);
});

await test("L2 the player offers the lot to a villager who wants stone (outcome reported)", async () => {
  const findBuyer = () => people().filter(p => rt.avatars.entries.get(p.id)?.mob?.body && p.id !== id).find(p => p.wantsGoods.some(x => x.good === GOOD) && reach(rt.avatars.entries.get(p.id)));
  let buyer;
  for (let s = 0; s < SEARCH_SECONDS && !(buyer = findBuyer()); s += STEP_SECONDS) await runNearDays(head, STEP_SECONDS / rt.g.ages.daySeconds, {tick: STEP_SECONDS});
  assert.ok(buyer, "someone with a body wants stone within reach");
  const lines = buyer.wantsGoods.filter(x => x.good === GOOD);
  console.log(`  ${buyer.name} wants stone: ${JSON.stringify(lines.map(x => [x.units, x.bid, x.kind]))}`);
  const words = await rt.sells.sell(buyer.id, GOOD, lot, 1);
  console.log("  " + words);
  if (/^Sold/.test(words)) {
    assert.equal(head.player.inv.count(STONE_ITEM), kept - lot, "the lot left the player's pack");
    assert.equal(moneyOf(w), money0, "money constant");
    console.log("  ROUND TRIP DONE: outside " + outside0 + " -> " + w.outside);
  } else {
    assert.ok(/would not give a copper for stone/.test(words), "refused in the lot rule's words: " + words);
    assert.equal(head.player.inv.count(STONE_ITEM), kept, "nothing moved");
    console.log("  ROUND TRIP NOT REACHED: the villager refuses the lot (the stone they want is worth under a copper)");
  }
});

console.log(`${passed} passed`);

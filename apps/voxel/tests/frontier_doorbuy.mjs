// The player's Buy from a DOOR seller on the live v9 near town (match/neartown.js): a person away from any stall who has goods listed and is awake is offered Buy in the person menu (stalls.offer);
// the buy window lists their goods where they stand (openDoor), the sale is the same exchange as at a stall (real packs, real coin items, w.packs), and the window closing books it (closeDoor).
// D1 offer: asleep = nothing offered; awake with goods listed = the good. D2 the sale: the seller's real pack gives a unit, the player's pays the quoted price, the door stall is closed after.
// Run: node tests/frontier_doorbuy.mjs   (about a minute)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {ITEM} from "../src/game/items.js";
import {GOOD_ITEM} from "../src/game/frontier/world/goods.js";
import {StallDesk, valueOf, purseOf} from "../src/game/frontier/world/stallsale.js";
import {keeperReached} from "../src/game/actor/stall.js";
import {stallCost} from "../src/game/frontier/world/contracts.js";
import {stallOf} from "../src/game/frontier/v9/stallsync.js";

const SEED = "frontier-6", TOWN = 2, PLAYER_COPPER = 500, SEARCH_SECONDS = 1200, STEP_SECONDS = 1;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

assert.deepEqual([stallCost(4, 0), stallCost(5, 0.1), stallCost(5, 1.2), stallCost(0, 0)], [1, 1, 6, 0], "stallCost: never under 1 copper for 1 or more units");
const head = await makeNearTown({seed: SEED, townId: TOWN}), {rt} = head, desk = rt.stalls;
const BESIDE = 0.5; // blocks: the player stands this far from the seller
/** Command (moves the player beside each candidate). A person who is out, awake, has goods listed, is not at a stall and the player can reach standing beside them (not walled in a house): the door seller the test buys from, or undefined. @returns {object|undefined} */
const findSeller = () => [...rt.avatars.entries.values()].find(e => {
  if (!desk.doorSale(e.person.id) || StallDesk.selling(e) || desk.open.has(e.person.id)) return false;
  const b = desk.actorOf(e).body; head.player.stand(b.x + BESIDE, b.y, b.z);
  return keeperReached(desk.actorOf(e), rt.g.player.eye);
});
let seller;
for (let s = 0; s < SEARCH_SECONDS && !(seller = findSeller()); s += STEP_SECONDS) await runNearDays(head, STEP_SECONDS / rt.g.ages.daySeconds, {tick: STEP_SECONDS});
assert.ok(seller, `a door seller turned up within ${SEARCH_SECONDS} s`);
const id = seller.person.id, sale = desk.doorSale(id), actor = desk.actorOf(seller), item = GOOD_ITEM[sale.good];
console.log(`door seller ${seller.person.name}: ${sale.units} ${sale.good} listed, doing "${seller.mob.doing}"`);

await test("D1 the person menu offers Buy to an awake person with goods listed, and not to a sleeper", () => {
  assert.deepEqual(desk.offer(id), {good: sale.good});
  const doing = seller.mob.doing; seller.mob.doing = "asleep in bed";
  assert.equal(desk.offer(id), null, "asleep: nothing offered");
  seller.mob.doing = doing;
  assert.deepEqual(desk.offer(id), {good: sale.good});
});

await test("D2 the sale at the door: same exchange as at a stall, then the door stall closes", async () => {
  head.player.inv.addQuietly(ITEM.copper_coin, PLAYER_COPPER);
  await desk.openDoor(id);
  const rec = desk.open.get(id);
  assert.ok(rec?.door, "the listing is open on a stall where they stand");
  const view = desk.view(id), k = desk.keeperOf(id);
  assert.ok(view.door && view.here && k, `${JSON.stringify({door: view.door, here: view.here, k: !!k, doing: seller.mob.doing, body: actor.body, eye: rt.g.player.eye})} the window sees a door sale the player reaches`);
  const plan = desk.quote(k, 1), units0 = actor.inv.count(item), mine0 = head.player.inv.count(item), coin0 = valueOf(purseOf(head.player.inv));
  assert.ok(!plan.why, "quote: " + plan.why);
  assert.ok(plan.price >= 1, `a sale is for at least the smallest coin (ask ${rec.ask}, price ${plan.price})`);
  const words = await desk.buyKeeperLater(id, 1);
  console.log("  " + words);
  assert.ok(/^Bought 1/.test(words), words);
  assert.equal(head.player.inv.count(item), mine0 + 1, "the player's real pack holds the unit");
  assert.equal(actor.inv.count(item), units0, "the sale came from the stall's crate (R2): the seller's own pack neither gained nor lost any, and none of the laid goods stayed in it");
  assert.equal(coin0 - valueOf(purseOf(head.player.inv)), plan.price, "the player paid the quoted price in coin items");
  await desk.closeDoor(id);
  assert.ok(!desk.open.has(id) && !stallOf(head.sim.world, id), "the door stall is closed in the desk and in the sim");
  assert.deepEqual(head.dropped, [], "nothing dropped");
  assert.equal(desk.failed.size, 0, "no desk failed");
});

console.log(`${passed} passed`);

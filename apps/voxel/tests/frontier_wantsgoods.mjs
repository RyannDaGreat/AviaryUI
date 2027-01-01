// Non-food wants of households on the live v9 near town (match/neartown.js): the sim's own buy orders (hearth wood, makers' inputs, upkeep, tools, project materials) are in the person view (people().wantsGoods),
// the sell window offers the goods the player carries that are wanted (stallsell.js view), and the sim answers a stone offer with the villager's price (before: "I have no use for stone now.").
// W1 the view carries more than food: wants of stone, wood, plank, tools and paper appear. W2 the stone offer is refused for its PRICE (the want is 1 unit worth under a copper), nothing moves.
// Not done: the buy-3-sell-3 round trip with stone: nobody lists stone (only grain and ore), and every stone want is 1 unit worth 0.05 to 0.61 copper, under the smallest coin.
// Run: node tests/frontier_wantsgoods.mjs   (about a minute)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {keeperReached} from "../src/game/actor/stall.js";
import {ITEM} from "../src/game/items.js";
import {packHeld} from "../src/game/frontier/v9/packs.js";
import {Q, G} from "../src/game/frontier/v9/data.js";

const SEED = "frontier-6", TOWN = 2, WANTED_GOOD = "stone", STONE_ITEM = "cobble", STONE_BELIEF = 0.3 /* copper a villager believes a stone fetches (planted): a lot is 4 */, COIN_FOR_ALL = 1 /* copper: the smallest coin; stone is worth under a copper a unit, so several units go for one coin */, BESIDE = 0.5, SEARCH_SECONDS = 1200, STEP_SECONDS = 1;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const head = await makeNearTown({seed: SEED, townId: TOWN}), {rt} = head, people = () => rt.state.people[TOWN];
for (const n of head.sim.world.living) if (n.alive && n.town === TOWN) n.pb[G[WANTED_GOOD]] = STONE_BELIEF; // planted: the sim's stone has fallen to a price nobody bids half a cent for (every stone want bids 0.00): then the villager's answer is "I would not give a copper for stone" (the lot of a free good is 1), not the lot words this test is about

await test("W1 the person view carries the non-food wants", () => {
  const goods = new Set(people().flatMap(p => (p.wantsGoods ?? []).map(w => w.good)));
  console.log("  wanted goods:", [...goods].join(", "), "| stone wants:", JSON.stringify(people().flatMap(p => p.wantsGoods.filter(w => w.good === WANTED_GOOD).map(w => [p.name, w.units, w.bid, w.kind]))));
  assert.ok(goods.has(WANTED_GOOD), `someone wants ${WANTED_GOOD}`);
  assert.ok(people().every(p => Array.isArray(p.wantsGoods)), "every person has wantsGoods (an array)");
  assert.ok(people().filter(p => p.wants).every(p => p.wantsGoods !== undefined && typeof p.wants.meals === "number"), "wants {meals} is unchanged");
});

await test("W2 the player offers stone to a villager who wants it: refused for the price", async () => {
  const findBuyer = () => people().filter(p => rt.avatars.entries.get(p.id)?.mob?.body).find(p => { // wants stone, and the player standing beside them reaches them (not walled in a house)
    if (!p.wantsGoods.some(w => w.good === WANTED_GOOD)) return false;
    const actor = rt.stalls.actorOf(rt.avatars.entries.get(p.id)), b = actor.body;
    head.player.stand(b.x + BESIDE, b.y, b.z);
    return keeperReached(actor, rt.g.player.eye);
  });
  let buyer;
  for (let s = 0; s < SEARCH_SECONDS && !(buyer = findBuyer()); s += STEP_SECONDS) await runNearDays(head, STEP_SECONDS / rt.g.ages.daySeconds, {tick: STEP_SECONDS});
  assert.ok(buyer, `someone with a body wants ${WANTED_GOOD} within ${SEARCH_SECONDS} s`);
  const UNITS = 1; // every stone want of the town is 1 unit (see below)
  const e = rt.avatars.entries.get(buyer.id), actor = rt.stalls.actorOf(e), b = actor.body, w = head.sim.world;
  head.player.stand(b.x + BESIDE, b.y, b.z);
  head.player.inv.addQuietly(ITEM[STONE_ITEM], UNITS);
  const view = rt.sells.view(buyer.id);
  assert.ok(view.offers.some(o => o.good === WANTED_GOOD && o.have === UNITS), "the sell window offers the stone");
  const words = await rt.sells.sell(buyer.id, WANTED_GOOD, UNITS, COIN_FOR_ALL);
  console.log("  " + words);
  // Every stone want of the town is 1 unit at 0.05 to 0.61 copper: the buyer's worth floors to 0 coin, and a sale is for at least 1 copper (stallCost), so no stone sale clears. The refusal is about the PRICE, not "no use".
  assert.ok(/I would not give a copper for 1 stone: it takes \d+ for a copper/.test(words), "the refusal is about the lot (one unit under a copper): " + words);
  assert.equal(head.player.inv.count(STONE_ITEM), UNITS, "nothing moved");
  assert.equal(actor.inv.count(STONE_ITEM), 0);
  assert.equal(packHeld(w, buyer.id, G[WANTED_GOOD]), 0, "the sim's pack of the villager holds no stone");
});

console.log(`${passed} passed`);

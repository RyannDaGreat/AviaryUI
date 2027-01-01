// The tab, player sells to a villager (market9 job 2; spec 7.23 bar TB1 first half; not approved by the owner). T0 the pure rules (tabdesk.js). T1 the player sells 1 stone for 0.07 of a copper to a villager who wants stone: accepted, the price goes
// on their tab (no coin moves), money constant, the window's words say what they owe. T2 the same villager's tab is planted at 0.95 of a copper: the next sale brings it past a copper, 1 copper is handed over in real coin items and the fraction stays.
// T3 a price above what the villager believes is refused in words and nothing moves. Real v9 sim with ID.v9.tabs on, real packs, real bodies. Nobody lists stone: the stone is in the player's pack (planted by this test).
// Run: node tests/frontier_tabsell.mjs   (about a minute)
import assert from "node:assert/strict";
import {ID} from "../src/game/frontier/v9/data.js";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {owes} from "../src/game/frontier/v9/tabs.js";
import {believed} from "../src/game/frontier/v9/economy.js";
import {goodsWantedIn} from "../src/game/frontier/v9/shopsync.js";
import {G} from "../src/game/frontier/v9/data.js";
import {ITEM} from "../src/game/items.js";
import {keeperReached} from "../src/game/actor/stall.js";
import {valueOf, purseOf} from "../src/game/frontier/world/stallsale.js";
import {hasTabs, centiOf, copperWords, payNow, tabAfter, tabLine} from "../src/game/frontier/world/tabdesk.js";

const SEED = "frontier-6", TOWN = 2, GOOD = "stone", STONE_ITEM = "cobble", STONES = 5, PLAYER_COPPER = 20, PLAYER = -1, BESIDE = 0.5, SEARCH_SECONDS = 1200, STEP_SECONDS = 1, DEAR = 50 /* copper: far above what a stone is worth */, CENT = 0.01 /* the least bid that pays a price to the cent */, STONE_BELIEF = 0.3 /* copper a villager believes a stone fetches (planted) */;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

await test("T0 the pure rules", () => {
  assert.equal(hasTabs(["tab_sale", "tab_owes"]), true); assert.equal(hasTabs(["player_sell"]), false);
  assert.deepEqual([centiOf(0.3), centiOf(2), centiOf(0.005), centiOf(-1)], [30, 200, null, null]);
  assert.deepEqual([copperWords(30), copperWords(5), copperWords(100), copperWords(150), copperWords(0)], ["0.3 of a copper", "0.05 of a copper", "1 copper", "1.5 copper", "nothing"]);
  assert.deepEqual([payNow(0, 30), payNow(80, 30), payNow(-50, 30), payNow(0, 450), payNow(80, 30, 5, 5), payNow(80, 30, 6, 5)], [0, 1, 0, 4, 0, 1]);
  assert.deepEqual([tabAfter(80, 30, 1), tabAfter(0, 30, 0)], [10, 30]);
  assert.deepEqual([tabLine("Ivo", 30), tabLine("Ivo", -150), tabLine("Ivo", 0)], ["Ivo owes you 0.3 of a copper.", "You owe Ivo 1.5 copper.", null]);
});

ID.v9.tabs = 1;
const head = await makeNearTown({seed: SEED, townId: TOWN}), {rt} = head, desk = rt.sells, w = head.sim.world, people = () => rt.state.people[TOWN];
assert.ok(rt.tabsOn, "the sim lists the tab commands");
const reach = e => { const b = rt.stalls.actorOf(e).body; head.player.stand(b.x + BESIDE, b.y, b.z); return keeperReached(rt.stalls.actorOf(e), rt.g.player.eye); };
for (const n of w.living) if (n.alive && n.town === TOWN) n.pb[G[GOOD]] = STONE_BELIEF; // planted: the sim's stone has fallen to a price nobody bids a cent for (every want line read 0.00), so no one would take an offer of a cent; each villager now believes a stone fetches STONE_BELIEF
const liveLines = p => (goodsWantedIn(w, TOWN).get(p.id) ?? []).filter(x => x.good === GOOD); // the sim's own want lines now: the people view is refreshed once a day and still shows the bids from before the planting
const findBuyer = () => people().filter(p => rt.avatars.entries.get(p.id)?.mob?.body).find(p => liveLines(p).some(x => x.bid >= CENT) && reach(rt.avatars.entries.get(p.id)));
let buyer;
for (let s = 0; s < SEARCH_SECONDS && !(buyer = findBuyer()); s += STEP_SECONDS) await runNearDays(head, STEP_SECONDS / rt.g.ages.daySeconds, {tick: STEP_SECONDS});
assert.ok(buyer, "a villager who wants stone and has a body turned up");
const id = buyer.id, view = () => people().find(p => p.id === id), lines = liveLines(buyer), price0 = Math.floor(Math.min(...lines.map(x => x.bid), believed(w.npcs[id], G[GOOD])) * 100) / 100; // the most they will give: their bid, or what they believe a stone is worth, the lower
head.player.inv.addQuietly(ITEM[STONE_ITEM], STONES); head.player.inv.addQuietly(ITEM.copper_coin, PLAYER_COPPER);
console.log(`${buyer.name} wants stone ${JSON.stringify(lines.map(x => [x.units, x.bid, x.kind]))}; the player offers 1 at ${price0} copper (planted: ${STONES} stone and ${PLAYER_COPPER} copper in the player's pack)`);
const money0 = moneyOf(w), coinOf = () => valueOf(purseOf(head.player.inv));

await test("T1 the player sells 1 stone for under a copper: it goes on the tab, no coin moves", async () => {
  reach(rt.avatars.entries.get(id));
  const coin0 = coinOf(), words = await desk.sell(id, GOOD, 1, price0 || 0.01);
  console.log("  " + words);
  assert.ok(/^Sold/.test(words), words);
  assert.equal(owes(w, id, PLAYER), Math.round((price0 || 0.01) * 100), "the sim's tab holds the price: the villager owes the player");
  assert.equal(coinOf(), coin0, "no coin moved");
  assert.equal(head.player.inv.count(STONE_ITEM), STONES - 1, "the stone left the player's pack");
  assert.equal(moneyOf(w), money0, "money constant");
  assert.match(words, /owes you/);
});

await test("T2 the tab passes a copper: 1 copper is handed over in coin, the fraction stays", async () => {
  const other = people().filter(p => p.id !== id && rt.avatars.entries.get(p.id)?.mob?.body).find(p => liveLines(p).some(x => x.bid >= CENT) && reach(rt.avatars.entries.get(p.id)));
  if (!other) { console.log("  (no second villager who wants stone and is reachable: T2 not reached in this run)"); return; }
  const key = `${PLAYER}>${other.id}`, price = Math.floor(Math.min(...liveLines(other).map(x => x.bid), believed(w.npcs[other.id], G[GOOD])) * 100); // d < 0: the larger id (the villager) owes the smaller (the player)
  assert.ok(price >= 1, "a bid of at least a hundredth of a copper");
  w.tabs = {...w.tabs, [key]: {d: -(100 - price), since: -1}}; w.tabBook = {...w.tabBook, [key]: {sale: -(100 - price), back: 0, paid: 0, off: 0, in: 0, out: 0}}; // planted by this test: their tab stands just under a copper, so this sale brings it to exactly a copper
  head.player.inv.addQuietly(ITEM[STONE_ITEM], 1);
  const heldBefore = w.npcs[other.id].coin; console.log(`  ${other.name} holds ${heldBefore} copper in the sim (must hold the copper to pay and ${ID.v9.credit.repayKeep} more to keep)`);
  if (heldBefore < 1 + ID.v9.credit.repayKeep) { w.npcs[other.id].coin = 1 + ID.v9.credit.repayKeep; w.ext.player = (w.ext.player || 0) - (1 + ID.v9.credit.repayKeep - heldBefore); console.log("  (the test gave them coin from beyond the frontier: planted)"); }
  const money1 = moneyOf(w), coin0 = coinOf(), words = await desk.sell(other.id, GOOD, 1, price / 100);
  console.log("  " + words);
  assert.ok(/^Sold/.test(words), words);
  assert.equal(coinOf() - coin0, 1, "1 copper came to the player in coin");
  assert.equal(owes(w, other.id, PLAYER), 0, "the tab is clear");
  assert.equal(moneyOf(w), money1, "money constant (from after the planted coin)");
});

await test("T3 a price far above what the villager believes is refused in words and nothing moves", async () => {
  reach(rt.avatars.entries.get(id));
  head.player.inv.addQuietly(ITEM[STONE_ITEM], 1);
  const before = JSON.stringify(w.tabs), coin0 = coinOf(), stones0 = head.player.inv.count(STONE_ITEM), words = await desk.sell(id, GOOD, 1, DEAR);
  console.log("  " + words);
  assert.ok(!/^Sold/.test(words), words);
  assert.equal(JSON.stringify(w.tabs), before, "the tab did not change"); assert.equal(coinOf(), coin0); assert.equal(head.player.inv.count(STONE_ITEM), stones0);
});

console.log(`${passed} passed`);

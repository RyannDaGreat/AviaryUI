// The player buys on a tab (market11 job 2; not approved by the owner). Real v9 sim with tabs on, real packs, real bodies; a villager with something listed is found, the player stands beside them (door sale).
// B0 the pure split (tabdesk.js playerSplit). B1 (the player's 1 copper is PLANTED by this test) the player buys units whose price has a fraction: the seller's tab rule answers (the same sim tab_ask he uses for a villager); if he lends: the goods and the whole coppers move, the rest is kept on the stall
// and goes to the sim in ONE entry when the stall closes (stall_close with tab): the sim's tab (debtor the player) equals it, money constant. If he refuses: nothing moves and his words come back.
// Run: node tests/frontier_tabbuy.mjs   (about a minute)
import assert from "node:assert/strict";
import {ID} from "../src/game/frontier/v9/data.js";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {owes, headOf} from "../src/game/frontier/v9/tabs.js";
import {ITEM} from "../src/game/items.js";
import {GOOD_ITEM} from "../src/game/frontier/world/goods.js";
import {keeperReached} from "../src/game/actor/stall.js";
import {valueOf, purseOf} from "../src/game/frontier/world/stallsale.js";
import {playerSplit, copperWords, PLAYER, priceWords, debtWords, tabNote, boughtWords} from "../src/game/frontier/world/tabdesk.js";

const SEED = "frontier-6", TOWN = 2, PLAYER_COPPER = 1, BESIDE = 0.5, SEARCH_SECONDS = 1200, STEP_SECONDS = 1, MIN_STOCK = 2 /* B1 leaves one unit on the stall for B2-B4 (a seller with 1 unit sold out at B1 and B2 read "has no grain at the stall") */;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

await test("B0 the pure split", () => {
  assert.deepEqual([playerSplit(250, 5), playerSplit(250, 1), playerSplit(30, 5), playerSplit(30, 0)], [{paid: 2, owed: 50}, {paid: 1, owed: 150}, {paid: 0, owed: 30}, {paid: 0, owed: 30}]);
});

ID.v9.tabs = 1;
const head = await makeNearTown({seed: SEED, townId: TOWN}), {rt} = head, desk = rt.stalls, w = head.sim.world, people = () => rt.state.people[TOWN];
assert.ok(desk.lends, "the sim lists tab_ask");
const reach = e => { const b = desk.actorOf(e).body; head.player.stand(b.x + BESIDE, b.y, b.z); return keeperReached(desk.actorOf(e), rt.g.player.eye); };
const sellers = () => people().filter(p => p.forSale?.units >= MIN_STOCK && rt.avatars.entries.get(p.id)?.mob?.body && desk.doorSale(p.id));
const fractional = async p => { if (!reach(rt.avatars.entries.get(p.id))) return false; await desk.openDoor(p.id); const k = desk.keeperOf(p.id), ok = !!k && k.rec.ask > 0 && !Number.isInteger(k.rec.ask * 100 / 100) ; if (!ok) await desk.closeDoor(p.id); return ok; }; // a seller whose ask has a fraction of a copper (a price a tab is for)
let seller;
for (let s = 0; s < SEARCH_SECONDS && !seller; s += STEP_SECONDS) {
  for (const p of sellers()) if (!seller && await fractional(p)) seller = p;
  if (!seller) await runNearDays(head, STEP_SECONDS / rt.g.ages.daySeconds, {tick: STEP_SECONDS});
}
assert.ok(seller, "a villager with something listed turned up");
const id = seller.id, good = seller.forSale.good; // (the door stall of this seller is open now)
head.player.inv.addQuietly(ITEM.copper_coin, PLAYER_COPPER);
console.log(`${seller.name} lists ${seller.forSale.units} ${good}; the player holds ${PLAYER_COPPER} copper (planted)`);

await test("B1 the player buys on a tab: the seller's rule answers; goods and coppers move; one entry at close; money constant", async () => {
  reach(rt.avatars.entries.get(id));
  await desk.openDoor(id);
  const k = desk.keeperOf(id);
  assert.ok(k, "the player reaches the seller");
  const ask = k.rec.ask, qty = [1, 2, 3, 4, 5, 6, 7, 8].find(n => (n * ask * 100) % 100 !== 0 && n < desk.onStall(k.rec)) ?? 1, total = Math.round(qty * ask * 100);
  const money0 = moneyOf(w), coin0 = valueOf(purseOf(head.player.inv)), items0 = head.player.inv.count(GOOD_ITEM[good]), plan = await desk.tabQuote(k, qty);
  console.log(`  ask ${ask} a unit, ${qty} units = ${total} centi; the player holds ${coin0} copper; plan ${JSON.stringify(plan.why ?? {pay: plan.pay, tab: plan.tab})}`);
  const words = await desk.buyKeeperOnTab(id, qty);
  console.log("  " + words);
  if (plan.why) {
    assert.equal(head.player.inv.count(GOOD_ITEM[good]), items0, "refused: nothing moved");
    assert.equal(valueOf(purseOf(head.player.inv)), coin0);
    return;
  }
  assert.ok(/^Bought/.test(words), words);
  assert.equal(head.player.inv.count(GOOD_ITEM[good]) - items0, qty, "the goods came to the player");
  assert.equal(coin0 - valueOf(purseOf(head.player.inv)), plan.price, "the whole coppers of the plan were handed over");
  if (plan.tab) {
    assert.equal(k.rec.tab, plan.tab.centi, "the stall keeps what is owed");
    assert.match(words, new RegExp(`you owe ${seller.name} ${copperWords(plan.tab.centi)}`));
    assert.equal(await desk.owedTo(id), plan.tab.centi, "the window's 'you owe' is the pending part");
  }
  await desk.closeDoor(id);
  assert.equal(Math.max(0, owes(w, PLAYER, id)), plan.tab?.centi ?? 0, "the sim holds ONE entry: the player owes the lister exactly the part left owing");
  assert.equal(moneyOf(w), money0, "money constant");
  assert.equal(await desk.owedTo(id), plan.tab?.centi ?? 0, "what is owed is now the sim's");
});

const plant = d => { const key = `${PLAYER}>${headOf(w, id)}`; w.tabs = {...w.tabs, [key]: {d, since: -1}}; w.tabBook = {...w.tabBook, [key]: {sale: d, back: 0, paid: 0, off: 0, in: 0, out: 0}}; }; // planted by the tests below: what the player owes the seller (the smaller id, the player, owes the larger)
const empty = () => { const held = head.player.inv.count("copper_coin"); if (held) head.player.inv.remove("copper_coin", held); };
const standAt = async () => { reach(rt.avatars.entries.get(id)); await desk.openDoor(id); const k = desk.keeperOf(id); assert.ok(k, "the player reaches the seller"); return k; };

await test("B2 (a debt of 3 copper to the seller is PLANTED, the player holds no coin) the seller will not keep another tab: his words name the debt, nothing moves", async () => {
  plant(300); empty();
  const k = await standAt(), items0 = head.player.inv.count(GOOD_ITEM[good]), plan = await desk.tabQuote(k, 1), words = await desk.buyKeeperOnTab(id, 1);
  console.log("  " + (plan.why ?? JSON.stringify(plan)));
  assert.match(plan.why, new RegExp(`${seller.name} will not keep a tab for you: you still owe them 3 copper\\. Pay that first\\.`));
  assert.equal(words, plan.why);
  assert.equal(head.player.inv.count(GOOD_ITEM[good]), items0, "nothing moved");
  await desk.closeDoor(id);
  assert.equal(owes(w, PLAYER, id), 300, "the debt is as it was");
});

await test("B3 (5 copper are PLANTED in the player's pack) the player pays the debt back: whole coppers move to the seller, the tab falls when the stall closes, money constant", async () => {
  head.player.inv.addQuietly(ITEM.copper_coin, 5);
  const k = await standAt(), money0 = moneyOf(w), outside0 = w.ext.player ?? 0;
  assert.equal(await desk.repayable(id), 3, "3 whole coppers of the 3 owed");
  const words = await desk.payTab(id, 3);
  console.log("  " + words);
  assert.match(words, /you owe .* nothing now/);
  assert.equal(valueOf(purseOf(head.player.inv)), 2, "3 coppers left the player's pack");
  assert.equal(await desk.owedTo(id), 0, "the window's debt is 0 at once");
  await desk.closeDoor(id);
  assert.equal(owes(w, PLAYER, id), 0, "the sim's tab fell by the coppers");
  assert.equal(moneyOf(w), money0, "money constant (the 3 coppers came from beyond the frontier: the player's)");
  assert.equal((w.ext.player ?? 0) - outside0, -3, "the sim booked the 3 coppers as the player's coin that came in");
});

await test("B3b a debt under a copper cannot be paid in coin: it stays, and the window says so (repayable 0)", async () => {
  plant(60); await standAt();
  assert.equal(await desk.repayable(id), 0);
  assert.match(await desk.payTab(id, 1) ?? "", /only whole coppers can be handed over \(0\)/);
  plant(0); await desk.closeDoor(id);
});

const ENTRY = 100 /* centi: one copper's entry */, TOLERANCE_MAX = 100000 /* centi: the search's upper end */;
const tolerance = async () => { // the largest debt (centi) at which the seller still keeps a tab of one more copper for the player: planted debts, asked of the sim (binary search)
  let lo = 0, hi = TOLERANCE_MAX;
  while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); plant(mid); (await rt.sim.command({kind: "tab_ask", town: TOWN, debtor: PLAYER, creditor: id, centi: ENTRY, floorCenti: 0})).ok ? (lo = mid) : (hi = mid - 1); }
  plant(0);
  return lo;
};
for (const house of [0, 1]) {
  await test(`B4 tabHouse ${house}: (a debt of 4 copper is PLANTED and written off as the seller's default) ${house ? "the seller remembers: the debt he tolerates falls" : "the sim keeps no record of the player: the debt he tolerates is unchanged"}`, async () => {
    ID.v9.tabHouse = house;
    plant(0);
    const before = await tolerance();
    plant(400);
    await rt.sim.command({kind: "tab_default", town: TOWN, debtor: PLAYER, creditor: id});
    const after = await tolerance();
    console.log(`  the debt he tolerates before: ${before} centi, after the default: ${after} centi`);
    if (house) assert.ok(after < before, "a player who did not pay gets a lower tolerance"); else assert.equal(after, before);
  });
}

await test("B5 (playtest8) the words: a price in coins a person can pay, a debt with no coin to pay it, what THIS purchase put on the tab and what is owed in all", () => {
  assert.equal(priceWords(0.13), "0.13 of a copper each");
  assert.equal(debtWords("Wim Reed", 2037, 0), "You owe Wim Reed 20.37 copper already, and you carry no coin to pay it with.");
  assert.equal(debtWords("Wim Reed", 2037, 30), "You owe Wim Reed 20.37 copper already.");
  assert.match(debtWords("Wim Reed", 4, 9), /under a copper/);
  assert.equal(debtWords("Wim Reed", 0, 30), "");
  assert.match(tabNote("Wim Reed", {total: 13, centi: 13}, "no coin", ""), /less than the smallest coin \(a copper\), so it goes on your tab/);
  assert.equal(boughtWords("Wim Reed", 150, "grain", "you hand over no coin", 1947, 2037), "Bought 150 grain from Wim Reed: you hand over no coin. This purchase put 19.47 copper on your tab; you owe Wim Reed 20.37 copper in all (it is written down when they close the stall).");
});

await test("B6 (playtest8: owed 20.37 copper, no Pay button, no word) a debt of 20.37 copper is PLANTED: with no coin the window says so; with coin there is a copper to pay", async () => {
  plant(2037); empty();
  await standAt();
  assert.equal(await desk.debtWords(id), `You owe ${seller.name} 20.37 copper already, and you carry no coin to pay it with.`);
  assert.equal(await desk.repayable(id), 0);
  head.player.inv.addQuietly(ITEM.copper_coin, 30);
  assert.equal(await desk.debtWords(id), `You owe ${seller.name} 20.37 copper already.`);
  assert.equal(await desk.repayable(id), 20, "the 20 whole coppers of the debt: the Pay button shows");
  assert.deepEqual((await desk.debts()).map(r => [r.id, r.centi]), [[id, 2037]], "the pack window lists the debt");
  empty(); plant(0); await desk.closeDoor(id);
});

await test("B7 (the ask of 0.5 copper a unit is PLANTED on the stall; playtest8: a stranger ran up 20 copper with no refusal; tabHouse on) with no coin, buy after buy on one stall: the seller refuses once what is pending passes what one purchase is worth; the refusal names the debt", async () => {
  ID.v9.tabHouse = 1; empty();
  const PLANTED_ASK = 0.5 /* copper a unit */, MIN_STOCK = 3 /* units: three equal buys of the stall */, MAX_BUYS = 12 /* the test gives up: no refusal after this many buys is the failure */, SHARE = 3 /* each buy is a third of the stock: three equal buys are the whole stall on credit */;
  let big = null;
  for (const p of sellers()) {
    if (big || !reach(rt.avatars.entries.get(p.id))) continue;
    await desk.openDoor(p.id);
    const k = desk.keeperOf(p.id); console.log(`  candidate ${p.name}: ${k ? desk.onStall(k.rec) : "no stall"} on offer, ask ${k?.rec.ask}`);
    if (k && desk.onStall(k.rec) >= MIN_STOCK) big = {id: p.id, name: p.name, k}; else await desk.closeDoor(p.id);
  }
  assert.ok(big, "a seller with " + MIN_STOCK + " or more units on offer turned up");
  big.k.rec.ask = PLANTED_ASK; // planted: most sellers of this town ask nothing for what they list, which no tab can be about
  const qty = Math.floor(desk.onStall(big.k.rec) / SHARE);
  let refusal = null, bought = 0;
  for (; bought < MAX_BUYS && !refusal; bought++) {
    const words = await desk.buyKeeperOnTab(big.id, qty);
    console.log(`  buy ${bought + 1} of ${qty}: ${words}`);
    if (!/^Bought/.test(words)) refusal = words;
  }
  assert.ok(refusal, `the seller refused within ${MAX_BUYS} buys of ${qty}`);
  assert.ok(bought <= 3, `refused by buy ${bought}: a stranger's tab is about two purchases, not a heap`);
  assert.match(refusal, new RegExp(`${big.name} will not keep a tab for you`));
  await desk.closeDoor(big.id);
  assert.ok(owes(w, PLAYER, big.id) > 0, "the sim holds what the player owes");
});

console.log(`${passed} passed`);

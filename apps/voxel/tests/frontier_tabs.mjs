// Tabs (frontier/v9/tabs.js, kernel9, spec 7.23 TB bars; switch ID.v9.tabs; invented, not approved by the owner) against the REAL v9 sim with a strict ledger.
// TB1 entry / cancel / settle / default: the tab is centi-copper between two people, coin moves only by a real "repay" payment, money constant, the audit clean; TB2 death: the tab passes to the first heir both ways, or is written off with no heir;
// TB3 tab_sale: a stall_deal and its entry in ONE command (coin 0 is allowed), part of the coin can pay the old tab; a refused deal adds nothing; TB4 the player (id -1) is a side: viaPlayerCoin only lowers the tab; TB5 bad calls throw and change nothing.
// Run: node tests/frontier_tabs.mjs
import assert from "node:assert/strict";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {kill} from "../src/game/frontier/v9/sim.js";
import {owes, tabKey, auditTabs} from "../src/game/frontier/v9/tabs.js";
import {startLedger, endOfDay, ledgerOf} from "../src/game/frontier/v9/ledger.js";

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

/** A real v9 world (tabs, packs, stallSync on, ledger strict) and three people of town 0 with no kin links. Their coin is set before the books start. */
function scene(seed, coins = [10, 10, 10]) {
  Object.assign(ID.v9, {tabs: 1, packs: 1, stallSync: 1, estateChest: 1}); ID.v9.ledger.on = 0;
  const sim = iterations.v9.create(seed), w = sim.world, t = w.towns[0], people = w.living.filter(p => p.town === t.id && p.alive && p.job >= 0).slice(0, 3);
  people.forEach((n, i) => { n.spouse = -1; n.kids = []; n.mother = n.father = -1; n.coin = coins[i]; });
  startLedger(w, {strict: true, keepEvents: true});
  return {sim, w, t, people, cmd: c => sim.command({town: t.id, ...c})};
}
const clean = w => { assert.equal(endOfDay(w).length, 0); assert.equal(ledgerOf(w).violations.count, 0); assert.equal(auditTabs(w).length, 0); };

await test("TB1: entry, cancel, settle (a real payment), default: centi-copper between two people, money constant, audit clean", () => {
  const m = scene("t-tab1"), [a, b] = m.people, money0 = moneyOf(m.w), coinA = a.coin, coinB = b.coin;
  const r = m.cmd({kind: "tab_add", debtor: a.id, creditor: b.id, centi: 250, ref: "stall_deal"});
  assert.deepEqual(r, {balance: 250, since: m.w.day}); assert.equal(owes(m.w, a.id, b.id), 250); assert.equal(owes(m.w, b.id, a.id), -250);
  assert.equal(a.coin, coinA, "a tab moves no coin");
  assert.deepEqual(m.cmd({kind: "tab_settle", debtor: a.id, creditor: b.id, keep: 9}), {paid: 0, balance: 250}, "the debtor must hold coin + keep: nothing moves");
  assert.deepEqual(m.cmd({kind: "tab_settle", debtor: a.id, creditor: b.id}), {paid: 2, balance: 50}, "250 centi: 2 whole copper paid, the fraction stays");
  assert.equal(a.coin, coinA - 2); assert.equal(b.coin, coinB + 2); assert.equal(m.w.tabs[tabKey(a.id, b.id)].since, -1, "below a whole copper: the due clock is off");
  assert.deepEqual(m.cmd({kind: "tab_cancel", debtor: a.id, creditor: b.id, centi: 40, ref: "pack_give"}), {balance: 10});
  assert.deepEqual(m.cmd({kind: "tab_default", debtor: a.id, creditor: b.id}), {lost: 10, balance: 0});
  assert.equal(a.coin, coinA - 2, "a write-off moves no coin"); assert.equal(moneyOf(m.w), money0, "money constant");
  assert.equal(m.cmd({kind: "tab_cancel", debtor: a.id, creditor: b.id, centi: 30, ref: "pack_give"}).balance, -30, "goods back beyond the tab flip it: now b owes a");
  assert.equal(owes(m.w, b.id, a.id), 30); clean(m.w);
  const kinds = new Set(m.w.events.map(e => e.kind)); for (const k of ["tab_entry", "tab_paid", "tab_cancelled", "tab_default"]) assert.ok(kinds.has(k), "event row " + k);
  assert.equal(ledgerOf(m.w).byKind.get("repay").n, 1, "the only coin move is the one real payment");
});

await test("TB2: death: the tab passes to the first heir both ways; with no heir, or when the heir is the other party, it is written off", () => {
  const m = scene("t-tab2"), [a, b, c] = m.people;
  b.kids = [c.id]; c.mother = b.id; // c is the heir of b
  m.cmd({kind: "tab_add", debtor: a.id, creditor: b.id, centi: 300, ref: "stall_deal"}); // a owes b
  m.cmd({kind: "tab_add", debtor: b.id, creditor: a.id, centi: 120, ref: "stall_deal"}); // and b owes a: net 180 owed to b
  kill(m.w, b, "test");
  assert.equal(owes(m.w, a.id, b.id), 0, "the dead's pair is empty"); assert.equal(owes(m.w, a.id, c.id), 180, "the net tab passed to the heir: a owes c"); clean(m.w);
  assert.ok(m.w.events.some(e => e.kind === "tab_passed"));
  kill(m.w, c, "test"); // c has no heir now: what a owed c is a write-off (c's loss), no coin
  assert.equal(owes(m.w, a.id, c.id), 0); clean(m.w); assert.ok(m.w.events.some(e => e.kind === "tab_default" && e.data?.death));
  const m2 = scene("t-tab2b"), [x, y] = m2.people; x.kids = [y.id]; y.mother = x.id;
  m2.cmd({kind: "tab_add", debtor: y.id, creditor: x.id, centi: 500, ref: "stall_deal"}); kill(m2.w, x, "test"); // the heir is the debtor: the debt is gone
  assert.equal(owes(m2.w, y.id, x.id), 0); clean(m2.w);
});

await test("TB3: tab_sale: the stall_deal and the entry in ONE command; settle pays the old tab with part of the coin; a failing check moves nothing", () => {
  const m = scene("t-tab3", [10, 10, 10]), [keeper, buyer] = m.people, stone = G.stone, UNITS = 10;
  m.t.claims[stone] = m.t.claims[stone].filter(c => c[0] !== keeper.id); m.t.claims[stone].push([keeper.id, UNITS * Q, 1]); m.t.stock[stone] += UNITS * Q; keeper.hold[stone] += UNITS * Q;
  startLedger(m.w, {strict: true, keepEvents: true});
  m.cmd({kind: "stall_open", person: keeper.id, good: "stone"}); m.cmd({kind: "shop_open", person: buyer.id});
  const deal = {kind: "stall_deal", town: m.t.id, keeper: keeper.id, buyer: buyer.id, good: "stone", units: 2, coin: 0};
  const r = m.cmd({kind: "tab_sale", deal, centi: 250});
  assert.deepEqual(r, {deal: {units: 2, coin: 0}, balance: 250}); assert.equal(m.w.packs[buyer.id][stone], 2 * Q, "the goods moved");
  assert.ok(ledgerOf(m.w).byKind.get("stall_deal").n >= 1, "the real goods move (the entry's ref) is in the ledger");
  assert.throws(() => m.cmd({kind: "tab_sale", deal: {...deal, units: 1, coin: 1}, centi: 50, settle: 5}), /settle is whole copper/, "settle above the deal's coin is refused BEFORE the goods move");
  assert.equal(m.w.packs[buyer.id][stone], 2 * Q, "nothing moved");
  const r2 = m.cmd({kind: "tab_sale", deal: {...deal, units: 1, coin: 3}, centi: 50, settle: 3});
  assert.equal(r2.balance, 0, "250 + 50 owed, 3 copper of the deal's coin paid 300: 0 left"); assert.equal(owes(m.w, buyer.id, keeper.id), 0);
  // market12: the settle is decided inside the command from what is owed NOW. The caller read the tab (tab_owes), then the keeper bought from the buyer on a tab (the buyer is owed 273 centi), then the caller's tab_sale arrives with settle 2:
  m.cmd({kind: "tab_add", town: m.t.id, debtor: keeper.id, creditor: buyer.id, centi: 273, ref: "stall_deal"});
  const stale = m.cmd({kind: "tab_sale", deal: {...deal, units: 1, coin: 2}, centi: 273, settle: 2});
  assert.equal(owes(m.w, buyer.id, keeper.id), 0, "-273 + 273 owed after the entry: nothing to settle, the sale did not throw; the 2 copper stay with the keeper as the sale's coin"); assert.equal(stale.balance, 0);
  clean(m.w);
});

await test("TB4: the player (id -1) is a side: viaPlayerCoin only lowers the tab, no coin of a villager moves", () => {
  const m = scene("t-tab4"), [a] = m.people, coin0 = a.coin, money0 = moneyOf(m.w);
  m.cmd({kind: "tab_add", debtor: -1, creditor: a.id, centi: 450, ref: "player_buys"}); // the player took goods on a's tab
  assert.equal(owes(m.w, -1, a.id), 450); assert.equal(m.w.tabs[tabKey(-1, a.id)].d, 450, "stored under -1>id, d > 0 = the smaller id (-1) owes");
  assert.deepEqual(m.cmd({kind: "tab_settle", debtor: -1, creditor: a.id, viaPlayerCoin: 4}), {paid: 4, balance: 50});
  assert.equal(a.coin, coin0); assert.equal(moneyOf(m.w), money0);
  m.cmd({kind: "tab_add", debtor: a.id, creditor: -1, centi: 100, ref: "player_sells"}); // a owes the player: nets against the old 50: a owes 50
  assert.equal(owes(m.w, a.id, -1), 50); clean(m.w);
  assert.throws(() => m.cmd({kind: "tab_settle", debtor: a.id, creditor: -1, coin: 1}), /viaPlayerCoin is sent when/, "a tab with the player is settled by the near side's coin");
  assert.throws(() => m.cmd({kind: "tab_add", debtor: -1, creditor: -1, centi: 5, ref: "player_buys"}), /nobody owes themselves/);
});

await test("TB5: bad calls throw and change nothing", () => {
  const m = scene("t-tab5"), [a, b] = m.people, add = over => m.cmd({kind: "tab_add", debtor: a.id, creditor: b.id, centi: 10, ref: "stall_deal", ...over});
  assert.throws(() => add({ref: undefined}), /ref is the ledger event kind/); assert.throws(() => add({ref: "gift"}), /ref is the ledger event kind/);
  assert.throws(() => add({centi: 0}), /whole number/); assert.throws(() => add({centi: 1.5}), /whole number/);
  assert.throws(() => add({creditor: a.id}), /owes themselves/); assert.throws(() => add({creditor: 99999}), /not alive/);
  assert.throws(() => m.cmd({kind: "tab_default", debtor: a.id, creditor: b.id}), /at most what is owed/);
  assert.throws(() => m.cmd({kind: "tab_settle", debtor: a.id, creditor: b.id, coin: 3}), /at most the whole copper/);
  assert.equal(m.w.tabs, undefined, "a world with no tab entry has no tabs field (its hash is unchanged)");
  ID.v9.tabs = 0; assert.throws(() => add({}), /switch tabs is off|unknown/); ID.v9.tabs = 1;
});
await test("TB6: a tab between people of two towns is settled and written off (market9's report: it threw 'not alive in the town')", () => {
  const m = scene("t-tab6"), [a, b] = m.people, other = m.w.towns.find(t => t.alive && t.id !== a.town);
  m.cmd({kind: "tab_add", debtor: a.id, creditor: b.id, centi: 250, ref: "stall_deal"});
  b.town = other.id; // b moved to another town (the test moves the record only: the ledger audit of listings is not asked): the tab is still theirs
  const coin0 = b.coin;
  assert.deepEqual(m.cmd({kind: "tab_settle", debtor: a.id, creditor: b.id}), {paid: 2, balance: 50});
  assert.equal(b.coin, coin0 + 2);
  assert.deepEqual(m.cmd({kind: "tab_default", debtor: a.id, creditor: b.id}), {lost: 50, balance: 0}); assert.equal(auditTabs(m.w).length, 0); assert.equal(ledgerOf(m.w).violations.count, 0);
  assert.throws(() => m.cmd({kind: "tab_add", debtor: a.id, creditor: b.id, centi: 10, ref: "stall_deal"}), /not alive in the town/, "a new tab (a sale) still needs both in the town");
});

// ---- kernel10: household tabs (switch ID.v9.tabHouse; main's ruling, NOT approved by the owner)
import {rekeyTabs} from "../src/game/frontier/v9/tabs.js";
const married = (a, b) => { a.spouse = b.id; b.spouse = a.id; };
const withHouse = fn => () => { ID.v9.tabHouse = 1; try { return fn(); } finally { ID.v9.tabHouse = 0; } };

await test("TH1: a tab is between households: a member's debt is the household's, the household's coin pays it, one household owes nobody in it", withHouse(() => {
  const m = scene("t-th1", [0, 10, 10]), [a, b, c] = m.people; married(a, b);
  const head = Math.min(a.id, b.id), money0 = moneyOf(m.w);
  assert.deepEqual([m.cmd({kind: "tab_head", person: a.id}).head, m.cmd({kind: "tab_head", person: b.id}).head, m.cmd({kind: "tab_head", person: c.id}).head], [head, head, c.id], "the head is the lower id of a couple");
  m.cmd({kind: "tab_add", debtor: a.id, creditor: c.id, centi: 250, ref: "stall_deal"});
  assert.equal(owes(m.w, b.id, c.id), 250, "the spouse owes the same tab"); assert.equal(owes(m.w, c.id, a.id), -250); assert.ok(m.w.tabs[tabKey(head, c.id)], "keyed by the head");
  const hh = () => m.w.living.filter(p => p.alive && m.cmd({kind: "tab_head", person: p.id}).head === head), hhCoin = () => hh().reduce((s, p) => s + p.coin, 0), before = hhCoin();
  assert.deepEqual(m.cmd({kind: "tab_settle", debtor: a.id, creditor: c.id, keep: before}), {paid: 0, balance: 250}, "the household holds `before`: 2 + keep is too much");
  assert.deepEqual(m.cmd({kind: "tab_settle", debtor: a.id, creditor: c.id}), {paid: 2, balance: 50}, "a holds 0, her husband 10: he pays");
  assert.equal(hhCoin(), before - 2, "the household paid 2"); assert.equal(a.coin, 0, "a held none: another member paid"); assert.equal(c.coin, 12); assert.equal(moneyOf(m.w), money0, "money constant"); clean(m.w);
  assert.throws(() => m.cmd({kind: "tab_add", debtor: a.id, creditor: b.id, centi: 5, ref: "stall_deal"}), /one household is one purse/);
}));

await test("TH2: at day end a marriage re-keys the tab to the new head; a tab between two who marry is closed (one purse)", withHouse(() => {
  const m = scene("t-th2"), [a, b, c] = m.people;
  m.cmd({kind: "tab_add", debtor: a.id, creditor: c.id, centi: 300, ref: "stall_deal"}); m.cmd({kind: "tab_add", debtor: b.id, creditor: a.id, centi: 120, ref: "stall_deal"});
  const dayHeads = m.cmd({kind: "tab_head", person: a.id}).head; assert.equal(dayHeads, a.id);
  married(a, b); assert.equal(m.cmd({kind: "tab_head", person: b.id}).head, b.id, "heads are fixed for the day: the marriage changes no key until day end");
  rekeyTabs(m.w);
  const head = Math.min(a.id, b.id);
  assert.equal(m.cmd({kind: "tab_head", person: a.id}).head, head); assert.equal(owes(m.w, a.id, c.id), 300, "the debt to c is the household's now"); assert.equal(owes(m.w, a.id, b.id) + 0, 0);
  assert.ok(m.w.events.some(e => e.kind === "tab_merged"), "the tab between a and b closed: one purse owes nothing to itself"); clean(m.w);
}));

await test("TH3: death: the household's tab stays while a member lives (the new head takes it at day end); the last member's death passes it on", withHouse(() => {
  const m = scene("t-th3"), [a, b, c] = m.people; married(a, b);
  const head = Math.min(a.id, b.id), [first, second] = a.id === head ? [a, b] : [b, a];
  m.cmd({kind: "tab_add", debtor: first.id, creditor: c.id, centi: 250, ref: "stall_deal"});
  kill(m.w, first, "test");
  assert.equal(owes(m.w, second.id, c.id), 250, "today the tab is still the household's under the old key"); rekeyTabs(m.w);
  assert.equal(owes(m.w, second.id, c.id), 250); assert.ok(m.w.tabs[tabKey(second.id, c.id)], "the survivor is the head now"); clean(m.w);
  kill(m.w, second, "test"); // the last member: no heir (the test people have no kin): a write-off
  assert.equal(owes(m.w, c.id, second.id), 0); assert.ok(m.w.events.some(e => e.kind === "tab_default" && e.data?.death)); clean(m.w);
}));

await test("TH4: the player's tab is a villager's record of him: cr[-1] and ties[-1] (tab_ask reads them); the sim runs on with a tie to -1", withHouse(() => {
  const m = scene("t-th4"), [a] = m.people;
  m.cmd({kind: "tab_add", debtor: -1, creditor: a.id, centi: 450, ref: "player_buys"});
  m.cmd({kind: "tab_settle", debtor: -1, creditor: a.id, viaPlayerCoin: 2}); assert.equal(a.cr[-1].kept, 1); assert.ok(a.ties[-1] > 0);
  m.cmd({kind: "tab_default", debtor: -1, creditor: a.id}); assert.equal(a.cr[-1].broken, 1);
  m.sim.step(3); // three days with a tie to the player: the home-contact and friend scans skip -1
  assert.equal(ledgerOf(m.w).violations.count, 0);
}));

await test("TH5: stall_close with a tab: the stall closes and ONE entry is booked (player debtor, lister creditor, ref player_buys), checked before anything closes", withHouse(() => {
  const m = scene("t-th5", [10, 10, 10]), [keeper] = m.people, stone = G.stone, UNITS = 10, fromCoin = 5;
  m.t.claims[stone] = m.t.claims[stone].filter(c => c[0] !== keeper.id); m.t.claims[stone].push([keeper.id, UNITS * Q, 1]); m.t.stock[stone] += UNITS * Q; keeper.hold[stone] += UNITS * Q;
  startLedger(m.w, {strict: true, keepEvents: true});
  const open = m.cmd({kind: "stall_open", person: keeper.id, good: "stone"}), close = {kind: "stall_close", person: keeper.id, good: "stone", units: open.units - 3, coin: open.coin + 2, from: {units: open.units, coin: open.coin}};
  assert.throws(() => m.cmd({...close, tab: {centi: 0}}), /whole number/); assert.throws(() => m.cmd({...close, tab: {centi: 250, price: 7}}), /whole price/); assert.throws(() => m.cmd({...close, tab: {centi: 250, settle: 3}}), /settle is whole copper/);
  assert.ok(m.w.stalls.length, "nothing closed: the checks come first");
  const r = m.cmd({...close, tab: {centi: 250, price: 450}});
  assert.deepEqual([r.sold, r.earned, r.balance], [3, 2, 250]); assert.equal(owes(m.w, -1, keeper.id), 250); assert.equal(m.w.stalls.length, 0, "the stall closed"); clean(m.w);
}));

await test("TB7 (main 12-31, Dunfell: Clara Brannock refused twice by Agnes Stone over 958 centi-copper): tab_ask with need: a hungry grown child of the keeper is fed on the tab whatever she owes; the same child buying something that is no meal, and a hungry stranger, are refused as before", () => {
  const m = scene("t-tab7"), [a, b, c] = m.people; a.mother = b.id; // a: the keeper b's child; c: a stranger to b
  b.ties[a.id] = 0; b.ties[c.id] = 0;
  for (const debtor of [a, c]) m.cmd({kind: "tab_add", debtor: debtor.id, creditor: b.id, centi: 958, ref: "stall_deal"});
  const ask = (debtor, extra) => m.cmd({kind: "tab_ask", debtor: debtor.id, creditor: b.id, centi: 100, floorCenti: 0, ...extra});
  assert.equal(ask(a, {}).ok, false, "no need: the old debt refuses even his child"); assert.match(ask(a, {}).words, /You still owe me 958 centi-copper/);
  assert.equal(ask(a, {need: true}).ok, true, "hungry kin: fed on the tab"); assert.equal(ask(c, {need: true}).ok, false, "a hungry stranger with the same debt: refused"); assert.match(ask(c, {need: true}).words, /You still owe me/);
  assert.throws(() => ask(a, {need: "yes"}), /need is true or false/);
});

console.log(passed + " ok");
process.exit(0);

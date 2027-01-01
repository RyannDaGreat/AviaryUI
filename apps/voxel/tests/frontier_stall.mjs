// A sale at a market stall is an act between two people who are both there (frontier/world/stallsale.js). Real packs, real coin items, a stand-in sim for the two stall commands.
// Run: node tests/frontier_stall.mjs
import assert from "node:assert/strict";
import {ITEM} from "../src/game/items.js";
import "../src/game/summon/register.js"; // the Frontier coins are registered there
import {Inventory} from "../src/game/inventory.js";
import {Actor} from "../src/game/actor/actor.js";
import {coinsFor, breakdown, valueOf, purseOf, settle, coinWords, nobodyWords, exchange, sellerLine, StallDesk, STALL_DOING, hasStalls} from "../src/game/frontier/world/stallsale.js";
import {Player} from "../src/game/frontier/world/player.js";

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

await test("coins: exact sums, change, words", () => {
  assert.deepEqual(coinsFor(250, {silver_coin: 3, copper_coin: 100}), {silver_coin: 2, copper_coin: 50});
  assert.equal(coinsFor(50, {silver_coin: 3}), null);
  assert.deepEqual(breakdown(10250), {gold_coin: 1, silver_coin: 2, copper_coin: 50});
  assert.equal(valueOf({silver_coin: 2, copper_coin: 5}), 205);
  assert.equal(coinWords({silver_coin: 1, copper_coin: 5}), "1 silver and 5 copper coin");
  assert.deepEqual(settle(7, {copper_coin: 10}, {}), {pay: {copper_coin: 7}, change: {}});
  assert.deepEqual(settle(7, {silver_coin: 1}, {copper_coin: 100}, "Nell"), {pay: {silver_coin: 1}, change: {copper_coin: 93}});
  assert.equal(settle(7, {silver_coin: 1}, {}, "Nell").why, "Nell has no change for your coins: pay with smaller coin");
  assert.equal(settle(500, {copper_coin: 3}, {}, "Nell").why, "You have 3 copper coin; it costs 5 silver coin");
});

await test("the words when nobody is at the stall (no hours: there are no market hours)", () => {
  assert.equal(nobodyWords({name: "Nell Gale", job: "baker"}, "bread", "Oakford"), "Nobody is at the stall. Nell Gale sells bread when they stand at a stall.");
  assert.equal(nobodyWords(undefined, "wine", "Oakford"), "Nobody is at the stall. Nobody in Oakford sells wine at a stall.");
});

await test("the town panel line says who sells what", () => {
  assert.equal(sellerLine({name: "Nell Gale", job: "baker"}, "bread"), "Nell Gale sells bread at the stall");
  assert.equal(sellerLine(undefined, "wine"), null);
});

await test("exchange is all or nothing", () => {
  const a = new Inventory(), b = new Inventory();
  a.add(ITEM.copper_coin, 5); b.add(ITEM.bread, 2);
  assert.match(exchange(a, b, [{key: "copper_coin", n: 9}], [{key: "bread", n: 1}], "You", "Nell"), /^You have 5 of the 9 copper coin$/);
  assert.equal(a.count("copper_coin"), 5);
  assert.equal(exchange(a, b, [{key: "copper_coin", n: 5}], [{key: "bread", n: 1}], "You", "Nell"), "");
  assert.deepEqual([a.count("bread"), b.count("copper_coin")], [1, 5]);
});

/** One baker at a stall, a player beside her, and a stand-in sim that answers the two stall commands. */
function scene({dies = false, stockUnits = 6, stockCoin = 99, playerCoins = [["silver_coin", 1]], eye = [1.5, 2, 0.5]} = {}) {
  const realm = {world: {getBlock: () => 0}, bodies: () => [], hooks: {handed: e => events.push(e)}, drops: {spawn() {}}};
  const events = [], commands = [], dropped = [];
  const entry = {person: {id: 7, name: "Nell Gale", job: "baker"}, town: {id: 0}, mob: {doing: STALL_DOING, body: {x: 0.5, y: 1, z: 0.5, w: 0.6, h: 1.25}}};
  const actors = new Map(), inventory = new Inventory(), mine = new Inventory();
  for (const [key, n] of playerCoins) mine.add(ITEM[key], n);
  const sim = {command: async c => { commands.push(c); return c.kind === "stall_open" ? {units: stockUnits, coin: stockCoin, ask: 7} : dies ? {closedByDeath: true} : {}; }};
  const rt = {
    stallsOn: true, sim, avatars: {entries: new Map([[7, entry]])}, g: {drop: (key, n) => dropped.push([key, n]), inventory: mine, player: {eye, body: {x: 1.5, y: 1, z: 0.5}}},
    actors: {actorOfPerson: e => { if (!actors.has(e.person.id)) actors.set(e.person.id, new Actor({realm, body: e.mob.body, inventory})); return actors.get(e.person.id); }},
    state: {snap: {towns: [{id: 0, name: "Oakford"}]}, people: [[entry.person]]},
  };
  return {rt, desk: new StallDesk(rt), entry, mine, keeper: inventory, commands, events, dropped};
}
const settleDesk = desk => Promise.all(desk.update());
const onCrate = s => s.desk.open.get(7)?.crate.count("bread") ?? 0; // R2: the stall's goods lie in the stall's crate, not in the keeper's pack
const totals = s => ({bread: s.mine.count("bread") + s.keeper.count("bread") + onCrate(s), coin: valueOf(purseOf(s.mine)) + valueOf(purseOf(s.keeper))});

await test("buying: nobody at the stall, nothing moves; then the keeper opens, and a sale moves real goods and real coin with change", async () => {
  const s = scene();
  assert.match(s.desk.buy(0, "bread", 1), /^Nobody is at the stall\. Nell Gale sells bread when they stand at a stall\.$/, "the stall is not open yet: no sale");
  assert.deepEqual([s.mine.count("silver_coin"), s.keeper.count("bread")], [1, 0]);
  await settleDesk(s.desk);
  assert.equal(s.commands[0].kind, "stall_open");
  assert.deepEqual([onCrate(s), s.keeper.count("copper_coin")], [6, 99], "the stall's crate holds the goods the sim gave, the keeper's pack the coin");
  assert.equal(s.keeper.count("bread"), 0, "the goods are not in the keeper's pack");
  assert.deepEqual(s.desk.quote(s.desk.keeperOf(7), 2), {price: 14, pay: {silver_coin: 1}, change: {copper_coin: 86}}, "the quote shows the coins handed over and the change");
  assert.deepEqual([s.desk.view(7).stock, s.desk.view(7).here, s.desk.view(7).ask], [6, true, 7]);
  const before = totals(s);
  const said = s.desk.buy(0, "bread", 2);
  assert.equal(said, "Bought 2 bread from Nell Gale for 14 copper coin, 86 copper coin back in change.");
  assert.deepEqual([s.mine.count("bread"), s.mine.count("silver_coin"), s.mine.count("copper_coin")], [2, 0, 86]);
  assert.deepEqual([onCrate(s), s.keeper.count("silver_coin"), s.keeper.count("copper_coin")], [4, 1, 13]);
  assert.equal(s.keeper.count("bread"), 0, "the loaves laid on the counter for the deal went to the buyer, none stayed in the pack");
  assert.deepEqual(totals(s), before, "goods and coin are conserved by the sale");
  assert.equal(s.events.length, 1);
  assert.equal(s.desk.buy(0, "bread", 5), "Nell Gale has only 4 bread at the stall.");
  const far = scene({eye: [30.5, 2, 0.5]}); await settleDesk(far.desk);
  assert.match(far.desk.buy(0, "bread", 1), /^Nobody is at the stall/, "out of reach: no sale");
  assert.equal(far.mine.count("silver_coin"), 1);
  s.entry.mob.doing = "is at home"; await settleDesk(s.desk);
  const close = s.commands.at(-1);
  assert.deepEqual([close.kind, close.units, close.coin, close.from], ["stall_close", 4, 113, {units: 6, coin: 99}]);
  assert.deepEqual([s.keeper.count("bread"), valueOf(purseOf(s.keeper))], [0, 0], "closing gave the goods and the coin back to the sim");
  assert.match(s.desk.buy(0, "bread", 1), /^Nobody is at the stall/, "the keeper went home: no sale");
});

await test("R2 a keeper's own loaves are not stall goods: 6 on the stall and 1 of his own in the pack, the stall sells 6, never 7, and stall_close counts the crate (the page's 'the stall holds less than that' and 'from units -1' came from a pack that held more than the stall did)", async () => {
  const s = scene(); s.keeper.add(ITEM.bread, 1); // his own loaf, in the pack before the stall opens
  await settleDesk(s.desk);
  assert.equal(s.desk.view(7).stock, 6, "the stall shows the crate, not the pack");
  assert.equal(s.desk.buy(0, "bread", 6).startsWith("Bought 6 bread"), true);
  assert.equal(s.desk.buy(0, "bread", 1), "Nell Gale has no bread at the stall.", "the loaf in his pack is not for sale");
  assert.equal(s.keeper.count("bread"), 1, "his own loaf is still in his pack");
  s.entry.mob.doing = "is at home"; await settleDesk(s.desk);
  const close = s.commands.at(-1);
  assert.deepEqual([close.kind, close.units, close.from.units], ["stall_close", 0, 6], "the close counts the crate: 0 left of the 6 that went out");
  assert.equal(s.keeper.count("bread"), 1, "his own loaf stayed with him");
});

await test("the keeper has no change: said in words, nothing moves", async () => {
  const s = scene({stockCoin: 0}); await settleDesk(s.desk);
  assert.equal(s.desk.buy(0, "bread", 1), "Nell Gale has no change for your coins: pay with smaller coin");
  assert.deepEqual([s.mine.count("silver_coin"), s.mine.count("bread"), onCrate(s)], [1, 0, 6], "nothing left the crate");
  assert.equal(s.keeper.count("bread"), 0, "the refused deal put the laid loaves back in the crate, none stayed in the pack");
  const poor = scene({playerCoins: [["copper_coin", 3]]}); await settleDesk(poor.desk);
  assert.equal(poor.desk.buy(0, "bread", 1), "You have 3 copper coin; it costs 7 copper coin");
});

await test("a keeper with nothing for sale sells nothing", async () => {
  const s = scene({stockUnits: 0}); await settleDesk(s.desk);
  assert.equal(s.desk.buy(0, "bread", 1), "Nell Gale has no bread at the stall.");
});

await test("the keeper died while the stall was open: the pack's goods and coin are dropped at their feet", async () => {
  const s = scene({dies: true}); await settleDesk(s.desk);
  s.entry.mob.doing = "is at home"; await settleDesk(s.desk);
  assert.deepEqual(s.dropped, [["bread", 6], ["copper_coin", 99]]);
});

await test("a sim WITHOUT stall commands (v3 to v8): the desk opens nothing and sends nothing; the player keeps brass coin and the old store (player_trade)", async () => {
  const s = scene(); s.rt.stallsOn = false;
  await settleDesk(s.desk);
  assert.deepEqual([s.commands.length, s.desk.open.size, s.desk.view(7)], [0, 0, null], "no command, no open stall, no Buy entry");
  const mine = new Inventory(), calls = [];
  mine.add(ITEM.gnome_coin, 30);
  const old = {stallsOn: false, g: {inventory: mine, sound() {}, drop() {}, player: {eye: [0, 0, 0]}}, stalls: s.desk, state: {snap: {towns: [{id: 0, price: {bread: 2}}]}},
    sim: {command: async c => { calls.push(c); return {units: 3, coin: 6}; }}};
  const p = new Player(old);
  assert.deepEqual([p.coins, p.coinItem, p.stalls], [30, "gnome_coin", false]);
  assert.match(await p.buy(0, "bread", 3), /^Bought 3 bread for 6 coin/);
  assert.deepEqual([calls[0].kind, calls[0].mode, mine.count("gnome_coin"), mine.count("bread")], ["player_trade", "buy", 24, 3], "the sim's old buy ran, paid in brass, no stall desk");
  p.changeBrass();
  assert.equal(mine.count("gnome_coin"), 24, "brass is not changed on a sim without stalls");
});

await test("a sim WITH stall commands: brass is changed to copper once, Buy goes to the stall desk and nothing is asked of player_trade", async () => {
  const mine = new Inventory(), calls = [];
  mine.add(ITEM.gnome_coin, 30);
  const rt = {stallsOn: true, g: {inventory: mine, sound() {}, drop() {}, player: {eye: [0, 0, 0]}}, stalls: {buyLater: async () => "from the keeper"}, sim: {command: async c => { calls.push(c); return {}; }}};
  const p = new Player(rt);
  p.changeBrass();
  assert.deepEqual([mine.count("gnome_coin"), mine.count("copper_coin"), p.coins, p.coinItem], [0, 30, 30, "copper_coin"]);
  assert.equal(await p.buy(0, "bread", 1), "from the keeper");
  assert.match(await p.sell(0, "bread", 1), /^Nobody here is buying yet/);
  assert.equal(calls.length, 0, "the old store is not asked");
});

await test("a sim has stalls only when it lists stall_open and stall_close", () => {
  assert.deepEqual([undefined, ["damage_building", "walked"], ["stall_open"], ["stall_open", "stall_close"]].map(hasStalls), [false, false, false, true]);
});

console.log(`${passed} passed`);

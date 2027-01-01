// The stall desk (frontier/world/stallsale.js) against the REAL v9 sim commands stall_open and stall_close (kernel3, v9/stallsync.js), in one process, with the ledger audit strict:
// a sale (goods and coin conserved across the sim and the two packs, money constant), no sale (nobody at the stall: nothing moves; open and close change nothing), a keeper who dies
// with the stall open (the sim closes at its own record, the pack's items are dropped), and a change of side (the keeper's body goes far: the stall closes, the world is whole).
// Run: node tests/frontier_stall_sim.mjs
import assert from "node:assert/strict";
import {ITEM} from "../src/game/items.js";
import "../src/game/summon/register.js"; // the Frontier coins are registered there
import {Inventory} from "../src/game/inventory.js";
import {Actor} from "../src/game/actor/actor.js";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {kill} from "../src/game/frontier/v9/sim.js";
import {startLedger, endOfDay, ledgerOf, goodQty} from "../src/game/frontier/v9/ledger.js";
import {StallDesk, STALL_DOING, valueOf, purseOf} from "../src/game/frontier/world/stallsale.js";
import {PackDesk} from "../src/game/frontier/world/packdesk.js";
import {withPlace} from "../src/game/actor/carry.js";

const STONE_UNITS = 10, KEEPER_COIN = 7, BOUGHT = 3, PLAYER_COPPER = 200;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

/** A real v9 world whose first town has a keeper with a listing of stone and some coin, the ledger strict, and a desk over it with one keeper body at the stall and the player beside it. */
function scene(seed) {
  ID.v9.ledger.on = 0; ID.v9.stallSync = 1; ID.v9.estateChest = 1;
  const sim = iterations.v9.create(seed), w = sim.world, t = w.towns[0];
  const n = w.living.find(p => p.town === t.id && p.alive && p.job >= 0);
  t.claims[G.stone] = t.claims[G.stone].filter(c => c[0] !== n.id);
  t.claims[G.stone].push([n.id, STONE_UNITS * Q, 1]); t.stock[G.stone] += STONE_UNITS * Q; n.coin = KEEPER_COIN;
  n.spouse = -1; n.kids = []; n.mother = n.father = -1; n.home = 0; n.iou = [];
  startLedger(w, {strict: true, keepEvents: true});
  const realm = {world: {getBlock: () => 0}, bodies: () => [], hooks: {handed() {}}, drops: {spawn() {}}};
  const entry = {person: {id: n.id, name: "Quin Stone", job: "quarrier"}, town: {id: t.id}, mob: {doing: STALL_DOING, body: {x: 0.5, y: 1, z: 0.5, w: 0.6, h: 1.25}}};
  const actors = new Map(), mine = new Inventory(), dropped = [];
  mine.add(ITEM.copper_coin, PLAYER_COPPER);
  const rt = {
    stallsOn: true, sim, avatars: {entries: new Map([[n.id, entry]])}, g: {drop: (key, k) => dropped.push([key, k]), inventory: mine, player: {eye: [1.5, 2, 0.5], body: {x: 1.5, y: 1, z: 0.5}}},
    actors: {actorOfPerson: e => { if (!actors.has(e.person.id)) actors.set(e.person.id, new Actor({realm, body: e.mob.body, inventory: new Inventory()})); return actors.get(e.person.id); }},
    state: {snap: {towns: w.towns.map(x => ({id: x.id, name: x.name}))}, people: {[t.id]: [entry.person]}},
  };
  const desk = new StallDesk(rt);
  return {sim, w, t, n, rt, desk, entry, mine, dropped, keeper: () => rt.actors.actorOfPerson(entry).inv, onCrate: () => desk.open.get(n.id)?.crate.count("cobble") ?? 0 /* R2: the stall's stone lies in the open stall's crate; 0 when no stall is open */};
}
const settleDesk = desk => Promise.all(desk.update());
const bodyOf = w => JSON.stringify([w.towns, w.npcs.map(p => [p.coin, p.hold])]);
const clean = w => { assert.equal(endOfDay(w).length, 0, "the ledger audit is clean"); assert.equal(ledgerOf(w).violations.count, 0); };

await test("a sale: goods and coin move between the real packs, the sim books it, money is constant", async () => {
  const {w, t, n, desk, mine, keeper, onCrate} = scene("m1-sale"), money0 = moneyOf(w), stock0 = t.stock[G.stone], coin0 = valueOf(purseOf(mine)) + n.coin;
  await settleDesk(desk);
  assert.equal(onCrate(), STONE_UNITS, "the stall's crate holds the stall's stone");
  assert.equal(keeper().count("cobble"), 0, "none of it is in the keeper's pack");
  assert.equal(valueOf(purseOf(keeper())), KEEPER_COIN, "and their coin");
  const said = desk.buy(t.id, "stone", BOUGHT);
  assert.match(said, /^Bought 3 stone from Quin Stone for /, said);
  assert.equal(mine.count("cobble"), BOUGHT);
  assert.equal(valueOf(purseOf(mine)) + valueOf(purseOf(keeper())), coin0, "coin is conserved between the two packs");
  const earned = PLAYER_COPPER - valueOf(purseOf(mine)), keeperCoin = valueOf(purseOf(keeper()));
  rtLeave(desk); await settleDesk(desk);
  assert.equal(keeper().count("cobble") + valueOf(purseOf(keeper())), 0, "closing emptied the pack back into the sim");
  assert.equal(t.stock[G.stone], stock0 - BOUGHT * Q, "the town's stone fell by what was sold");
  assert.equal(n.coin, keeperCoin, "the keeper's sim purse is what their pack held");
  assert.equal(w.outside, -earned, "the player's coin entered the world from outside, by what the keeper earned");
  assert.equal(moneyOf(w), money0, "money (moneyOf) is constant");
  clean(w);
});

await test("no sale: nobody at the stall moves nothing; open and close with no sale change nothing", async () => {
  const {w, t, desk, mine, keeper, entry, onCrate} = scene("m1-none"), body0 = bodyOf(w), money0 = moneyOf(w);
  assert.match(desk.buy(t.id, "stone", 1), /^Nobody is at the stall\. Quin Stone sells stone when they stand at a stall/);
  assert.equal(mine.count("copper_coin"), PLAYER_COPPER);
  await settleDesk(desk); assert.ok(onCrate() > 0);
  rtLeave(desk); await settleDesk(desk);
  assert.equal(bodyOf(w), body0); assert.equal(moneyOf(w), money0); assert.equal(w.outside, 0);
  assert.match(desk.buy(t.id, "stone", 1), /^Nobody is at the stall/, "the keeper went home");
  clean(w);
});

await test("the keeper dies with the stall open: the sim closes at its own record, the pack's items are dropped at their feet", async () => {
  const {w, t, n, desk, keeper, dropped} = scene("m1-death"), money0 = moneyOf(w);
  await settleDesk(desk);
  kill(w, n, "old age");
  rtLeave(desk); await settleDesk(desk);
  assert.deepEqual(dropped, [["cobble", STONE_UNITS], ["copper_coin", KEEPER_COIN]]);
  assert.equal(keeper().count("cobble"), 0);
  assert.equal(moneyOf(w), money0);
  clean(w);
});

await test("a sale, then the keeper dies of old age in the next sim step with the stall open: the desk closes every stall before the step, the sale is booked once, nothing is lost", async () => {
  const {w, t, n, desk, mine, keeper} = scene("m2-saledeath"), money0 = moneyOf(w), stock0 = t.stock[G.stone];
  await settleDesk(desk);
  assert.match(desk.buy(t.id, "stone", BOUGHT), /^Bought 3 stone from Quin Stone for /);
  const earned = PLAYER_COPPER - valueOf(purseOf(mine)), keeperCoin = valueOf(purseOf(keeper()));
  await Promise.all(desk.closeAll()); // runtime.js stepSim does this before it asks the worker for days
  assert.equal(desk.open.size, 0, "no stall is open when the sim steps");
  assert.equal(n.coin, keeperCoin, "the sale is booked on the keeper's purse before the death");
  kill(w, n, "old age"); // the step's death: the stall is not open, so nothing is thrown and nothing is lost
  assert.equal(t.stock[G.stone] <= stock0 - BOUGHT * Q, true, "the sold stone left the town's stock once");
  assert.equal(w.outside, -earned, "the player's coin entered the world once");
  assert.equal(moneyOf(w), money0, "money is constant");
  clean(w);
});

await test("race (a): stall_open not answered yet when a step starts and the keeper dies in it: no sale was possible, nothing is lost, the world is whole", async () => {
  const {w, t, n, desk, keeper, dropped, entry} = scene("m2-raceA"), money0 = moneyOf(w);
  const opening = desk.update(); // the open command is posted, its answer not yet here
  assert.deepEqual(desk.closeAll(), [], "an opening stall is left to open");
  assert.match(desk.buy(t.id, "stone", 1), /^Nobody is at the stall/, "nobody can buy from a stall that has not answered");
  kill(w, n, "old age"); // the step's death, after the open command
  await Promise.all(opening);
  entry.mob.doing = "is at home"; await settleDesk(desk); // the body is gone with the keeper: the desk closes what it holds
  assert.equal(desk.open.size, 0);
  assert.deepEqual(dropped, [["cobble", STONE_UNITS], ["copper_coin", KEEPER_COIN]], "the pack's items are dropped where it stood, once");
  assert.equal(moneyOf(w), money0); assert.equal(keeper().count("cobble"), 0);
  clean(w);
});

const later = ms => new Promise(resolve => setTimeout(resolve, ms)), SETTLE_MS = 60; // longer than the desk's one-frame wait, so a waiting click has looked again

await test("race (b1): a click on Buy while a step is running waits for the step and then sells; nothing opens or closes behind the step", async () => {
  const {w, t, desk, mine, keeper, rt} = scene("m2-raceB1"), money0 = moneyOf(w);
  await settleDesk(desk);
  rt.sim.busy = true; // the worker is stepping days
  const before = [mine.count("cobble"), valueOf(purseOf(mine)), keeper().count("cobble")], click = desk.buyLater(t.id, "stone", BOUGHT);
  rtLeave(desk); assert.deepEqual(desk.update(), [], "nothing closes while the step runs");
  await later(SETTLE_MS);
  assert.deepEqual([mine.count("cobble"), valueOf(purseOf(mine)), keeper().count("cobble")], before, "the click is held: no goods or coin moved yet");
  rt.sim.busy = false; // the step ends
  for (const e of rt.avatars.entries.values()) e.mob.doing = STALL_DOING; // the keeper is still at their post
  assert.match(await click, /^Bought 3 stone from Quin Stone/, "the sale is made when the step is over");
  await settleDesk(desk); rtLeave(desk); await settleDesk(desk);
  assert.equal(moneyOf(w), money0); clean(w);
});

await test("race (b2): the stall was closed for the step: the click waits for it to open again, then sells", async () => {
  const {w, t, desk, mine, rt} = scene("m2-raceB2"), money0 = moneyOf(w);
  await settleDesk(desk);
  await Promise.all(desk.closeAll()); // runtime.js stepSim
  assert.equal(desk.open.size, 0);
  const click = desk.buyLater(t.id, "stone", BOUGHT);
  await later(SETTLE_MS); assert.equal(mine.count("cobble"), 0, "held while the stall is shut");
  await settleDesk(desk); // the next frame: the keeper is still selling, the stall opens again
  assert.match(await click, /^Bought 3 stone from Quin Stone/);
  rtLeave(desk); await settleDesk(desk);
  assert.equal(moneyOf(w), money0); clean(w);
});

await test("race (b3): the keeper died in the step: the click says so in the world's terms, nothing is lost", async () => {
  const {w, t, n, desk, mine, rt, entry} = scene("m2-raceB3"), money0 = moneyOf(w);
  await settleDesk(desk);
  await Promise.all(desk.closeAll());
  const click = desk.buyLater(t.id, "stone", BOUGHT);
  kill(w, n, "old age"); rt.avatars.entries.delete(n.id); rt.state.people[t.id] = []; // the new state: they are gone from the sim's people
  await settleDesk(desk);
  assert.equal(await click, "Quin Stone has died: the stall is closed.");
  assert.equal(mine.count("cobble"), 0); assert.equal(moneyOf(w), money0); clean(w);
});

await test("race (c): the settle step before a near death: the stall closes with the sale booked once, then the keeper dies where they stand", async () => {
  const {w, t, n, desk, mine, keeper} = scene("m2-raceC"), money0 = moneyOf(w);
  await settleDesk(desk);
  assert.match(desk.buy(t.id, "stone", BOUGHT), /^Bought /);
  const earned = PLAYER_COPPER - valueOf(purseOf(mine));
  await Promise.all(desk.closeOf(n.id)); // what a death on the near side calls first (nothing near kills a villager yet)
  assert.equal(n.coin, KEEPER_COIN + earned, "the sale is on the keeper's purse");
  kill(w, n, "sword");
  assert.equal(w.outside, -earned, "the sale was booked exactly once"); assert.equal(moneyOf(w), money0);
  assert.deepEqual(desk.closeOf(n.id), [], "nothing is left to close"); assert.equal(keeper().count("cobble"), 0);
  clean(w);
});

await test("control: a sale, then the death with the stall still open, then the close: the sim refuses to book it (the reason the desk closes before every step)", async () => {
  const {w, t, n, desk} = scene("m2-control");
  await settleDesk(desk);
  assert.match(desk.buy(t.id, "stone", BOUGHT), /^Bought /);
  kill(w, n, "old age"); rtLeave(desk);
  await assert.rejects(Promise.all(desk.update()), /cannot be booked/);
});

await test("a keeper with no listing simply does not open (the sim would throw): nothing is asked, nothing is reported, the world is untouched", async () => {
  const {w, n, desk, entry, mine} = scene("m2-nolisting"), body0 = bodyOf(w);
  entry.person.forSale = null; // what the sim's people() says of a person who lists nothing
  assert.deepEqual(desk.update(), [], "no open started");
  assert.equal(desk.open.size, 0); assert.equal(desk.failed.size, 0, "not marked failed: nothing was refused");
  assert.equal(bodyOf(w), body0); assert.equal(mine.count("copper_coin"), PLAYER_COPPER);
});

await test("change of side: the keeper's body is gone (the town went far): the stall closes and the world is whole, then it opens again when they are back", async () => {
  const {w, t, n, rt, desk, entry} = scene("m1-side"), body0 = bodyOf(w);
  await settleDesk(desk);
  rt.avatars.entries.delete(n.id); await settleDesk(desk);
  assert.equal(bodyOf(w), body0); clean(w);
  rt.avatars.entries.set(n.id, entry); await settleDesk(desk);
  assert.equal(desk.open.get(n.id).crate.count("cobble"), STONE_UNITS, "back near: the stall's crate is filled from the sim once more (R2)");
});

/** HOLDER CLASSES for the near/far log: custody names of the ledger by prefix (v9/ledger.js hold(): p<id> a person's store, l<town>:<id> a listing, x<town>:<id> a stall crate, pool:<id> a pool or estate chest, g<town> the ground, c caravan, k camp loot, out the world outside, snk:<sink> a sink). */
const CLASSES = [["stores", /^p\d/], ["listings", /^l\d/], ["crates", /^x\d/], ["pools", /^pool:/], ["chests", /^chest:/], ["ground", /^g\d/], ["caravans", /^c\d/], ["camps", /^k\d/], ["OUTSIDE", /^out$/], ["traveller", /^snk:outside/]]; // the sink "outside": goods the player bought and carried out (the sell side is the source "outside")

/** Query. One row of the near/far log: the quantity (coin or a good) by holder class in the sim's custody book, plus the near side's two packs, and the total of everything. Pure reading. */
function row(w, qty, packs) {
  const by = Object.fromEntries(CLASSES.map(([name]) => [name, 0])), other = {};
  for (const [name, v] of ledgerOf(w).cust.get(qty) ?? []) { const cls = CLASSES.find(([, re]) => re.test(name)); if (cls) by[cls[0]] += v; else other[name] = (other[name] ?? 0) + v; }
  const otherSum = Object.values(other).reduce((s, v) => s + v, 0);
  return {qty, ...by, other: otherSum, "pack:keeper": packs.keeper, "pack:player": packs.player, total: Object.values(by).reduce((s, v) => s + v, 0) + otherSum};
}

/** Command (prints). The near/far step log: a row for coin and a row for stone, in sim units (stone in Q-ths: whole units times Q), and the claims on stone per holder. @returns {{coin: number, stone: number}} the totals */
/** (pending: the sale made in the packs that the sim has not been told of yet) */
function logStep(label, s, pending = {stone: 0, coin: 0}) {
  const stoneItem = s => s.count("cobble") * Q, coinItem = s => valueOf(purseOf(s));
  const packs = {coin: {keeper: coinItem(s.keeper()), player: coinItem(s.mine)}, stone: {keeper: stoneItem(s.keeper()) + s.onCrate() * Q, player: stoneItem(s.mine)}};
  const coin = row(s.w, "coin", packs.coin), stone = row(s.w, goodQty(G.stone), packs.stone);
  console.log(`  [${label}] ${JSON.stringify(coin)}`); console.log(`  [${label}] ${JSON.stringify(stone)}`);
  assert.deepEqual([coin["pack:keeper"], stone["pack:keeper"], stone["pack:player"], coin["pack:player"]], [coin.pools + pending.coin, stone.crates - pending.stone, stone.traveller + pending.stone, PLAYER_COPPER + coin.OUTSIDE - pending.coin], `${label}: the packs mirror the sim's crate, pool, traveller and OUTSIDE books`);
  console.log(`  [${label}] claims on stone: ${JSON.stringify(Object.fromEntries([...(ledgerOf(s.w).claim.get(goodQty(G.stone)) ?? [])].filter(([, v]) => v)))}`);
  return {coin: coin.total, stone: stone.total};
}

await test("near/far switch: open, buy, close, far, near, far, near, close: per-good and coin totals (with OUTSIDE and both packs) are equal at every step", async () => {
  const s = scene("m2-nearfar"), {desk, entry, rt} = s, totals = [];
  const step = (label, pending) => totals.push([label, logStep(label, s, pending)]);
  step("start");
  await settleDesk(desk); step("open");
  assert.match(desk.buy(s.t.id, "stone", BOUGHT), /^Bought /); step("bought, the sale not yet booked (in flight: the sim books it when the stall closes)", {stone: BOUGHT * Q, coin: PLAYER_COPPER - valueOf(purseOf(s.mine))});
  rtLeave(desk); await settleDesk(desk); step("closed (keeper left)");
  rt.avatars.entries.delete(s.n.id); await settleDesk(desk); step("far (body gone)");
  entry.mob.doing = STALL_DOING; rt.avatars.entries.set(s.n.id, entry); await settleDesk(desk); step("near, open again");
  rt.avatars.entries.delete(s.n.id); await settleDesk(desk); step("far with the stall open (closes)");
  rt.avatars.entries.set(s.n.id, entry); await settleDesk(desk); step("near, open again");
  rtLeave(desk); await settleDesk(desk); step("closed");
  const bad = totals.filter(([, t]) => Math.abs(t.coin - totals[0][1].coin) > 1e-6 || Math.abs(t.stone - totals[0][1].stone) > 1e-6).map(([l]) => l);
  assert.deepEqual(bad, [], "totals differ at: " + bad.join(", "));
  clean(s.w);
});
await test("a keeper who also carries 2 stone as pack of p: the close takes only the stall's stone, the carried stone stays in pack and sim", async () => {
  ID.v9.packs = 1;
  const {w, t, n, desk, keeper, entry, rt, onCrate} = scene("m1-carry"), pd = new PackDesk(rt), CARRIED = 2;
  rt.packs = pd; rt.packsOn = true; pd.watch(rt.actors.actorOfPerson(entry), n.id);
  withPlace([keeper()], "work", () => keeper().add(ITEM.cobble, CARRIED)); await pd.settle();
  assert.equal(w.packs[n.id][G.stone], CARRIED * Q, "the sim holds the carried stone as pack of p");
  await settleDesk(desk);
  assert.equal(onCrate(), STONE_UNITS, "the stall's stone is in the crate");
  assert.equal(keeper().count("cobble"), CARRIED, "the carried stone stays in the pack, apart from the stall's");
  assert.match(desk.buy(t.id, "stone", BOUGHT), /^Bought 3 stone/);
  rtLeave(desk); await settleDesk(desk); await pd.settle();
  assert.equal(keeper().count("cobble"), CARRIED, "closing took only the stall's stone: the carried stone is still in the body");
  assert.equal(w.packs[n.id][G.stone], CARRIED * Q, "and in the sim's pack");
  clean(w); ID.v9.packs = 0;
});


/** Command. The keeper leaves the stall (their day moves on). */
function rtLeave(desk) { for (const e of desk.rt.avatars.entries.values()) e.mob.doing = "is at home"; }

console.log(`${passed} passed`);

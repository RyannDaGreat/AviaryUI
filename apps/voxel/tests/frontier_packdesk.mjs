// The pack desk (frontier/world/packdesk.js, kernel4, job C) with a REAL body (actor/actor.js, inventory.js tap) against the REAL v9 sim commands pack_up, pack_down, pack_give (v9/packs.js), ledger strict.
// D1 fell a tree (3 logs), pick the logs up, put them in the house crate: the sim's pack equals the body's logs at every step, totals per good and coin equal except the named source "work", audit clean,
// D2 the same, then the person dies carrying the logs: the logs are the estate's, once, D3 a hand-over between two bodies, D4 an unknown crate / a kit item / a stall's own goods, D5 the capabilities guard.
// Run: node tests/frontier_packdesk.mjs
import assert from "node:assert/strict";
import {World} from "../src/game/world.js";
import {ID as BLOCK} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {Inventory, newStack, inventoryOver} from "../src/game/inventory.js";
import {DropList} from "../src/game/droplist.js";
import {Sim} from "../src/game/sim.js";
import {CONTAINER_SLOTS} from "../src/game/blockwork.js";
import {Actor} from "../src/game/actor/actor.js";
import {withPlace} from "../src/game/actor/carry.js";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q, DAYS_PER_YEAR, mealsPerUnit} from "../src/game/frontier/v9/data.js";
import {kill} from "../src/game/frontier/v9/sim.js";
import {startLedger, snapshotOf, endOfDay, ledgerOf, COIN} from "../src/game/frontier/v9/ledger.js";
import {stockAt} from "../src/game/frontier/world/crateladder.js";
import {PackDesk, hasPacks, STALL_PLACE, splitInputs} from "../src/game/frontier/world/packdesk.js";

Math.random = () => 0.5; // the dice of the drops (their sideways speed is 0): the logs land at the trunk, inside the pick-up radius; the v9 sim has its own rng (rng.js)
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const LAND_SECONDS = 6, WOOD = G.wood, TREE_LOGS = 3, CRATE = {x: 2, y: 0, z: 0}, TRUNK = [[1, 0, 2], [1, 1, 2], [1, 2, 2]], DT = 0.1, MAX_SECONDS = 120;

/** A flat world with a crate at CRATE and a trunk of TREE_LOGS oak logs (the cells in TRUNK). */
class YardWorld {
  constructor() { Object.assign(this, {minY: -64, seed: "penguin", terrain: {age: {id: "frontier"}}, testBoxes: World.prototype.testBoxes, cut: new Set()}); }
  getBlock(x, y, z) {
    if (x === CRATE.x && y === CRATE.y && z === CRATE.z) return BLOCK.crate;
    if (TRUNK.some(c => c[0] === x && c[1] === y && c[2] === z) && !this.cut.has(`${x},${y},${z}`)) return BLOCK.oak_log;
    return y < -1 ? BLOCK.stone : y === -1 ? BLOCK.grass : 0;
  }
  setBlock(x, y, z, id) { const old = this.getBlock(x, y, z); if (id === 0) this.cut.add(`${x},${y},${z}`); return old; }
  getLight() { return {sky: 15, block: 0}; }
}

/** Totals per quantity over every holder of the sim (the ledger's snapshot), without the people. */
const totalsOf = w => { const out = {}; for (const [qty, m] of snapshotOf(w).cust) if (qty !== "person") out[qty] = [...m.values()].reduce((s, v) => s + v, 0); return out; };
const woodOf = w => totalsOf(w)["g:wood"] / Q;

/** A real v9 world (packs on, estate chests on, ledger strict), a person with a body in a yard with a tree and a crate, the pack desk over them. */
function scene(seed, {people = 1} = {}) {
  ID.v9.ledger.on = 0; ID.v9.packs = 1; ID.v9.estateChest = 1;
  const sim = iterations.v9.create(seed), w = sim.world, t = w.towns[0], persons = w.living.filter(p => p.town === t.id && p.alive && p.job >= 0).slice(0, people);
  for (const n of persons) { n.spouse = -1; n.kids = []; n.mother = n.father = -1; n.home = 0; n.iou = []; }
  startLedger(w, {strict: true, keepEvents: true});
  const world = new YardWorld(), drops = new DropList(), containers = new Map(), slots = Array(CONTAINER_SLOTS).fill(null);
  containers.set(`${CRATE.x},${CRATE.y},${CRATE.z}`, slots);
  const lone = new Sim(world, {onBreak() {}, sound() {}, quench() {}}), realm = {world, sim: lone, drops, containers, bodies: () => bodiesOf, rng: () => 0.5};
  const bodiesOf = [];
  // rt.g: a kit draw (takeFromShares) reads the crates the person owns, as in the page
  const rt = {sim, packsOn: true, g: {crateSlots: (x, y, z) => containers.get(`${x},${y},${z}`)}}, desk = new PackDesk(rt);
  const actors = persons.map((n, i) => {
    const body = {x: 1.5 + 0.3 * i, y: 0, z: 1.5, w: 0.6, h: 1.25}; // beside the trunk and within reach of the crate
    bodiesOf.push(body);
    const actor = new Actor({realm, body, inventory: new Inventory(), name: "Wren" + i});
    if (i === 0) desk.registerHouseCrate(CRATE, n.id); // the first person's crate (a second head registering it makes it shared: D6d)
    desk.watch(actor, n.id);
    return actor;
  });
  const step = seconds => { for (let t0 = 0; t0 < seconds; t0 += DT) { drops.age(DT); lone.update(DT); } };
  return {sim, w, t, persons, actors, desk, drops, world, crate: inventoryOver(slots), step};
}
const fell = m => { for (const [x, y, z] of TRUNK) m.actors[0].runNow(m.actors[0].breakJob({x, y, z})); for (const d of m.drops.list) { d.body.y = 0.5; d.body.x = 1.5; d.body.z = 2.5; } m.step(LAND_SECONDS); }; // the real break verb; the drops (the game's Drops does the falling, not this test) are put down at the foot of the trunk and age until they can be picked up
const same = (a, b) => Object.keys({...a, ...b}).every(k => Math.abs((a[k] ?? 0) - (b[k] ?? 0)) < 1e-6);

await test("D1: fell a tree, pick up 3 logs, put them in the house crate: sim pack = body pack at each step, totals equal but the named source", async () => {
  const m = scene("t-desk1"), [n] = m.persons, [actor] = m.actors, home0 = n.hold[WOOD], t0 = totalsOf(m.w);
  const pack = () => (m.w.packs?.[n.id]?.[WOOD] ?? 0) / Q;
  fell(m);
  assert.equal(pack(), 0, "felling alone: the logs are drops in the world, not in any pack");
  const got = actor.collect(); await m.desk.settle();
  assert.equal(got.reduce((s, x) => s + x.n, 0), TREE_LOGS, "the body picked up the logs the tree dropped");
  assert.equal(pack(), actor.inv.count("oak_log"), "pick up: the sim's pack equals the body's logs"); assert.equal(pack(), TREE_LOGS);
  assert.equal(woodOf(m.w), t0["g:wood"] / Q + TREE_LOGS, "the logs entered by the named source (work, near), nowhere else");
  actor.body.x += 0.4; // carry them home: a few steps along the yard
  assert.equal(pack(), actor.inv.count("oak_log"), "walking changes nothing");
  actor.put(CRATE, "oak_log", TREE_LOGS); await m.desk.settle();
  assert.equal(pack(), 0); assert.equal(actor.inv.count("oak_log"), 0, "put down: the pack and the body are empty");
  assert.equal(n.hold[WOOD], home0 + TREE_LOGS * Q, "the sim's store (the house crate) holds the logs");
  assert.equal(m.crate.count("oak_log"), TREE_LOGS, "and so does the crate in the world");
  assert.equal(endOfDay(m.w).length, 0, "the audit is clean"); assert.equal(ledgerOf(m.w).violations.count, 0);
  const kinds = [...ledgerOf(m.w).byKind.keys()].filter(k => /pack/.test(k)); assert.deepEqual(kinds.sort(), ["pack_down", "pack_up"]);
  assert.ok(same({...totalsOf(m.w), "g:wood": 0}, {...t0, "g:wood": 0}), "every other total (all goods, coin) is unchanged");
});

await test("D2: the person dies carrying the logs: they are the estate's, once", async () => {
  const m = scene("t-desk2"), [n] = m.persons, [actor] = m.actors;
  fell(m); actor.collect(); await m.desk.settle();
  const before = totalsOf(m.w), store = n.hold[WOOD];
  console.log("  row before the death: wood in all holders " + woodOf(m.w) + ", in the pack " + m.w.packs[n.id][WOOD] / Q + ", on the ground of the town " + (m.t.stock[WOOD] - m.t.claims[WOOD].reduce((s, c) => s + c[1], 0)) / Q + ", claimed by the estate 0, coin " + totalsOf(m.w)[COIN]);
  kill(m.w, n, "old age");
  assert.ok(same(before, totalsOf(m.w)), "totals per good and coin equal across the death");
  const chest = m.w.pools.find(p => p.chest?.of === n.id), claimed = Object.values(chest.gclaims[WOOD]).reduce((s, q) => s + q, 0);
  assert.equal(claimed, store + TREE_LOGS * Q, "the estate chest claims the store and the " + TREE_LOGS + " carried logs");
  const rows = (label, packUnits, estateClaim) => console.log("  row " + label + ": wood in all holders " + woodOf(m.w) + ", in the pack " + packUnits + ", on the ground of the town " + (m.t.stock[WOOD] - m.t.claims[WOOD].reduce((s, c) => s + c[1], 0)) / Q + ", claimed by the estate " + estateClaim / Q + ", coin " + totalsOf(m.w)[COIN]);
  rows("after the death (pack -> estate)", m.w.packs?.[n.id]?.[WOOD] ?? 0, claimed);
  assert.equal(endOfDay(m.w).length, 0); assert.equal(ledgerOf(m.w).violations.count, 0);
  const dropped = m.w.events.find(e => e.kind === "pack_dropped");
  assert.deepEqual(dropped.data.at, [actor.body.x, actor.body.y, actor.body.z], "the pack_dropped row names where the body was (x, y, z) so the near side lays the drops there"); assert.equal(dropped.data.goods.wood, TREE_LOGS); assert.equal(m.w.packAt, undefined, "the position is not kept after the death");
  assert.throws(() => m.sim.command({kind: "pack_down", person: n.id, good: "wood", qty: 1, to: "store"}), /not alive/, "a command that reaches the sim after the death is refused, loudly (nothing is lost: the near side turned the body's items into drops)");
});

await test("D3: a hand-over between two watched bodies is one pack_give", async () => {
  const m = scene("t-desk3", {people: 2}), [a, b] = m.actors, [na, nb] = m.persons;
  fell(m); a.collect(); await m.desk.settle();
  await a.runNow(a.giveJob(b, "oak_log", 2)); await m.desk.settle();
  assert.equal((m.w.packs[na.id][WOOD]) / Q, a.inv.count("oak_log")); assert.equal(m.w.packs[nb.id][WOOD] / Q, b.inv.count("oak_log"));
  assert.equal(a.inv.count("oak_log"), TREE_LOGS - 2); assert.equal(b.inv.count("oak_log"), 2);
  assert.equal(endOfDay(m.w).length, 0); assert.equal(ledgerOf(m.w).violations.count, 0); assert.equal(ledgerOf(m.w).byKind.get("pack_give").n, 1);
});

await test("D4: no place, no change: another household's crate, a kit item and an unannotated act throw; a stall's own goods are not reported", async () => {
  const m = scene("t-desk4"), [n] = m.persons, [actor] = m.actors;
  fell(m); actor.collect(); await m.desk.settle();
  const other = scene("t-desk4b"); other.desk.houseCrates.clear();
  assert.equal(other.actors[0].crateOf(CRATE, "put"), undefined, "an unregistered crate has no place");
  actor.inv.slots[8] = newStack(ITEM.oak_log, 1); // a kit log the sim was never told about, on top of the 3 told ones
  assert.throws(() => actor.inv.add(ITEM.oak_log, 1), /needs a place the sim knows/, "a gain with no place throws");
  assert.throws(() => actor.inv.remove("oak_log", 1), /needs a place the sim knows/, "a loss with no place throws");
  const loose = new Inventory(), kit = new Actor({realm: {}, body: {x: 0, y: 0, z: 0}, inventory: loose}); m.desk.watch(kit, n.id + 1000);
  loose.slots[0] = newStack(ITEM.oak_log, 1);
  assert.throws(() => withPlace([loose], "used", () => loose.remove("oak_log", 1)), /holds less of it than the sim was told/, "a kit item that leaves throws: the sim has no record of it");
  const told = m.desk.told(actor.inv, "wood"); withPlace([actor.inv], STALL_PLACE, () => actor.inv.add(ITEM.oak_log, 4));
  assert.equal(m.desk.told(actor.inv, "wood"), told, "the stall's own goods are not reported");
  assert.equal(m.desk.pending.length, 0); // nothing sent by any of the above
});

await test("D6: another household's crate: its holder is the owner's store; taking from it without a promise is the event pack_theft (and a log row), putting into it is a gift to the owner", async () => {
  const m = scene("t-desk6", {people: 2}), [a, b] = m.actors, [na, nb] = m.persons;
  m.desk.houseCrates.clear(); m.desk.registerHouseCrate(CRATE, na.id, na.id);
  fell(m); a.collect(); a.put(CRATE, "oak_log", TREE_LOGS); await m.desk.settle();
  const home = na.hold[WOOD];
  b.take(CRATE, "oak_log", 2); await m.desk.settle();
  assert.equal(na.hold[WOOD], home - 2 * Q, "the owner's store gave 2 logs"); assert.equal(m.w.packs[nb.id][WOOD], 2 * Q); assert.equal(b.inv.count("oak_log"), 2);
  assert.equal(ledgerOf(m.w).byKind.get("pack_theft").n, 1, "a taking with no promise is the event pack_theft");
  const row = m.w.events.find(e => e.kind === "pack_theft"); assert.deepEqual(row.actors, [nb.id, na.id]); assert.match(row.text, /without asking/);
  b.put(CRATE, "oak_log", 1); await m.desk.settle();
  assert.equal(na.hold[WOOD], home - Q, "putting one back is a gift to the owner's store"); assert.equal(b.inv.count("oak_log"), m.w.packs[nb.id][WOOD] / Q);
  assert.equal(endOfDay(m.w).length, 0); assert.equal(ledgerOf(m.w).violations.count, 0);
});

await test("D6b: a SHARED crate (a farm lot's crate, many households): what a person puts in stays in their own store, what they take comes from their own share first, then from others' shares (theft), and the sim store never disagrees with the crate", async () => {
  const m = scene("t-desk6b", {people: 2}), [a, b] = m.actors, [na, nb] = m.persons;
  m.desk.houseCrates.clear(); m.desk.registerSharedCrate(CRATE);
  fell(m); a.collect(); a.put(CRATE, "oak_log", TREE_LOGS); await m.desk.settle();
  const homeA = na.hold[WOOD], homeB = nb.hold[WOOD];
  b.take(CRATE, "oak_log", 2); await m.desk.settle();
  assert.equal(na.hold[WOOD], homeA - 2 * Q, "the share of a gave 2 logs"); assert.equal(m.w.packs[nb.id][WOOD], 2 * Q);
  assert.equal(ledgerOf(m.w).byKind.get("pack_theft").n, 1, "a taking from another household's share is a theft");
  b.put(CRATE, "oak_log", 1); await m.desk.settle();
  assert.equal(nb.hold[WOOD], homeB + Q, "what b puts in goes to b's own store, not as a gift to anyone");
  a.take(CRATE, "oak_log", 2); await m.desk.settle(); // a's own share holds 1 log, b's share 1: one from the own store, one theft from b
  assert.equal(na.hold[WOOD], homeA - 3 * Q, "a's store: -2 (taken by b), -1 (a's own share taken back into the pack)"); assert.equal(nb.hold[WOOD], homeB, "b's store gave the log back (theft)");
  assert.equal(m.w.packs[na.id][WOOD], 2 * Q); assert.equal(ledgerOf(m.w).byKind.get("pack_theft").n, 2);
  assert.throws(() => m.desk.reportShared(m.desk.watched.get(a.inv), "wood", 5, `${CRATE.x},${CRATE.y},${CRATE.z}`, why => { throw new Error(why); }, () => {}), /fewer than the body took/, "a taking beyond what any store is booked for throws");
  assert.equal(endOfDay(m.w).length, 0); assert.equal(ledgerOf(m.w).violations.count, 0);
});

await test("D6d: one house, TWO household heads, one crate (kernel21's deaths cause: persons 293 and 297): the crate turns shared when the second head registers, the first head's logs are his share, each takes only his own share, a take of the other's is refused in words, never a booked theft; books equal", async () => {
  const m = scene("t-desk6d", {people: 2}), [a, b] = m.actors, [na, nb] = m.persons, key = `${CRATE.x},${CRATE.y},${CRATE.z}`;
  m.desk.houseCrates.clear(); m.desk.sharedCrates.clear(); m.desk.houseShared?.clear();
  m.desk.registerHouseCrate(CRATE, na.id, na.id); // the first head: the crate is his store
  fell(m); a.collect(); a.put(CRATE, "oak_log", TREE_LOGS); await m.desk.settle();
  m.desk.registerHouseCrate(CRATE, nb.id, nb.id); // the second head of the same house (his seed errand, a purchase): the crate is no longer one man's store
  assert.equal(m.desk.shareOf(CRATE, na.id, "wood"), TREE_LOGS, "the first head's share is what the crate held: it was all his store");
  assert.equal(m.desk.shareOf(CRATE, nb.id, "wood"), 0);
  const homeA = na.hold[WOOD], homeB = nb.hold[WOOD];
  assert.equal(m.desk.takeAllowance(CRATE, nb.id, "oak_log"), 0, "none of the logs in the crate is his to take"); assert.equal(m.desk.takeAllowance(CRATE, na.id, "oak_log"), TREE_LOGS, "all of them are the first head's");
  assert.equal(m.desk.takeAllowance(CRATE, nb.id, "#log"), 0, "by tag too");
  assert.equal(b.countAt(CRATE, "oak_log"), 0, "the planner's read (every ladder: crateladder stockAt, pickchain, torchchain, mendrun, homebake) sees none of the other household's logs"); assert.equal(stockAt(b, CRATE, "oak_log"), 0); assert.equal(stockAt(a, CRATE, "oak_log"), TREE_LOGS, "the owner's household sees all of its own");
  const refused = b.take(CRATE, "oak_log", 2);
  assert.equal(refused.ok, false, "his take of the other head's logs is refused (the errand fails, nothing is thrown from the books)"); assert.match(refused.why, /not his/, "in words");
  await m.desk.settle();
  assert.equal(ledgerOf(m.w).byKind.get("pack_theft")?.n ?? 0, 0, "and no theft is booked");
  assert.equal(na.hold[WOOD], homeA, "the first head's store is untouched"); assert.equal(m.crate.count("oak_log"), TREE_LOGS, "the crate in the world is untouched too");
  a.take(CRATE, "oak_log", 2); await m.desk.settle();
  assert.equal(m.desk.shareOf(CRATE, na.id, "wood"), TREE_LOGS - 2, "the first head draws from his own share"); assert.equal(m.w.packs[na.id][WOOD], 2 * Q);
  assert.equal(nb.hold[WOOD], homeB); assert.equal(m.crate.count("oak_log"), TREE_LOGS - 2);
  assert.equal(m.desk.houseShared.has(key), true);
  assert.equal(endOfDay(m.w).length, 0); assert.equal(ledgerOf(m.w).violations.count, 0);
});

await test("D6c: a household meal eaten straight from the shared crate is ONE eating: the real crate loses the grain, the farmer's sim store loses it by 'eaten', the eater (another person) gets the meals, only the own share can be eaten", async () => {
  const m = scene("t-desk6c", {people: 2}), [a] = m.actors, [na, nb] = m.persons;
  m.desk.houseCrates.clear(); m.desk.registerSharedCrate(CRATE);
  withPlace([a.inv], "work", () => a.inv.add(ITEM.wheat, 4)); a.put(CRATE, "wheat", 4); await m.desk.settle();
  const home = na.hold[G.grain], totals0 = totalsOf(m.w), take = n => m.crate.remove("wheat", n);
  assert.equal(m.desk.eatFromShare(a.inv, CRATE, nb.id, 3, take), 3, "3 units eaten");
  await m.desk.settle();
  assert.equal(m.crate.count("wheat"), 1, "the real crate lost 3"); assert.equal(na.hold[G.grain], home - 3 * Q, "the farmer's store lost 3 (the same grain)");
  assert.ok(Math.abs(m.w.nearAte[nb.id] - 3 * mealsPerUnit(G.grain)) < 1e-9, "the eater, not the farmer, is credited the meals"); assert.equal(m.w.nearAte[na.id], undefined);
  assert.equal(m.desk.eatFromShare(a.inv, CRATE, nb.id, 5, take), 1, "only the own share (1 left) can be eaten, even when more is wanted");
  await m.desk.settle(); assert.equal(m.crate.count("wheat"), 0);
  assert.equal(totalsOf(m.w)["g:grain"] / Q, totals0["g:grain"] / Q - 4, "4 units of grain left the sim by the sink eaten, once");
  assert.equal(endOfDay(m.w).length, 0); assert.equal(ledgerOf(m.w).violations.count, 0);
});

await test("D7: the kit comes from the person's store: a tool in the store becomes a hoe in the pack, no tool in the store means no hoe, seed and torch are not given, totals equal", async () => {
  const m = scene("t-desk7"), [n] = m.persons, [actor] = m.actors, t0 = totalsOf(m.w);
  n.hold[G.tools] = 0; m.w.npcs[n.id].hold[G.tools] = 0; startLedger(m.w, {strict: true, keepEvents: true});
  await m.desk.issueKit(actor, [["copper_hoe"], ["wheat_seeds", 39], ["torch", 16]]);
  assert.equal(actor.inv.count("copper_hoe"), 0, "an empty store gives no hoe"); assert.equal(actor.inv.count("wheat_seeds") + actor.inv.count("torch"), 0, "a seed and a torch are not sim goods: not given");
  n.hold[G.tools] = 2 * Q; startLedger(m.w, {strict: true, keepEvents: true});
  const t1 = totalsOf(m.w);
  await m.desk.issueKit(actor, [["copper_hoe"]]);
  assert.equal(actor.inv.count("copper_hoe"), 1, "a tool in the store gives one hoe"); assert.equal(n.hold[G.tools], Q, "the store lost one tool"); assert.equal(m.w.packs[n.id][G.tools], Q, "the sim's pack holds it");
  assert.equal(m.desk.told(actor.inv, "tools"), 1); assert.ok(same(t1, totalsOf(m.w)), "totals per good equal: a move, not a source");
  const grain0 = n.hold[G.grain]; await m.desk.issueKit(actor, [["wheat", Math.floor(grain0 / Q) + 5]]); // seed is grain: as many units as the store has, up to what was asked
  assert.equal(actor.inv.count("wheat"), Math.floor(grain0 / Q), "grain (the seed) comes from the store, no more than it holds"); assert.equal(m.desk.told(actor.inv, "grain"), Math.floor(grain0 / Q));
  actor.inv.remove("copper_hoe", 1); await m.desk.settle(); // a worn-out hoe: "used", a sink named by the desk
  assert.equal(m.w.packs?.[n.id]?.[G.tools] ?? 0, 0); assert.equal(endOfDay(m.w).length, 0, "audit clean"); void t0;
});

await test("D5: the capabilities guard: a sim without pack commands is not told anything", async () => {
  assert.equal(hasPacks(["stall_open", "stall_close"]), false);
  ID.v9.packs = 1; assert.equal(hasPacks(iterations.v9.create("t-desk5").capabilities), true);
  ID.v9.packs = 0; assert.equal(hasPacks(iterations.v9.create("t-desk5").capabilities), false);
  const desk = new PackDesk({sim: null, packsOn: false}), actor = new Actor({realm: {}, body: {x: 0, y: 0, z: 0}, inventory: new Inventory()});
  desk.watch(actor, 1); assert.equal(actor.inv.tap, null, "no tap on a sim without packs");
  actor.inv.add(ITEM.oak_log, 1); actor.inv.remove("oak_log", 1);
});
await test("D10: coal's recipe takes a log of any kind (tag #log): the sim's wood is that input (Glenrock day 4: 'craft of coal by person 922: the inputs taken wood:1 differ from the game recipe {}'); a live kiln craft is untested", () => {
  assert.deepEqual(splitInputs([["#log", 1]]), {goods: {wood: 1}, near: {}});
  assert.deepEqual(splitInputs([["stick", 1], ["coal", 1]]).goods, {}, "sticks and coal are near items, not goods");
});
await test("D10b (kernel26): a stick from planks of another kind (the recipe takes the tag #plank, a pine plank is no sim good): made, nothing thrown; with one oak plank among them only the oak one leaves the sim's books (rig frontier-7 town 9: 'craft of stick by person 936: the inputs taken {loose:2} differ from the game recipe {plank:2}')", async () => {
  const m = scene("t-desk10b"), [a] = m.actors, [n] = m.persons, stick = {out: "stick", n: 4, in: [["#plank", 2]]}, plank0 = n.hold[G.plank];
  withPlace([a.inv], "work", () => a.inv.add(ITEM.pine_planks, 2)); // another kind of plank: no sim good, never told
  withPlace([a.inv], {make: stick}, () => { a.inv.remove("pine_planks", 2); a.inv.add(ITEM.stick, 4); }); await m.desk.settle();
  assert.equal(a.inv.count("stick"), 4); assert.equal(n.hold[G.plank], plank0, "no booked plank was used");
  withPlace([a.inv], "work", () => { a.inv.add(ITEM.oak_planks, 1); a.inv.add(ITEM.pine_planks, 1); }); await m.desk.settle();
  withPlace([a.inv], {make: stick}, () => { a.inv.remove("oak_planks", 1); a.inv.remove("pine_planks", 1); a.inv.add(ITEM.stick, 4); }); await m.desk.settle();
  assert.equal(a.inv.count("stick"), 8); assert.equal(n.hold[G.plank], plank0, "the oak plank was told and left the pack into the stick, the pine plank was loose");
  assert.deepEqual(endOfDay(m.w).filter(row => !row.key.startsWith("person|")), []); assert.equal(ledgerOf(m.w).violations.count, 0);
});
await test("D11: the registered owner of a house crate leaves (a bandit on the road: alive, in no town): after the crates pass, a housemate's put books into his own store and balances (Ashglade 443 at 7.007: 'owner is another living person in the same town')", async () => {
  const m = scene("t-desk11", {people: 2}), [owner, mate] = m.persons, [, b] = m.actors, t0 = totalsOf(m.w);
  assert.equal(m.desk.houseCrates.get(`${CRATE.x},${CRATE.y},${CRATE.z}`).owner, owner.id, "the first registration stays: the crate is the owner's");
  m.w.npcs[owner.id].town = -1; // alive, in no town
  const done = await m.desk.passCrates(m.t.id);
  assert.deepEqual(done.passed.map(p => p.from), [owner.id], "the crate of the leaver passed");
  const home = mate.hold[WOOD]; withPlace([b.inv], "work", () => b.inv.add(ITEM.oak_log, 2)); b.put(CRATE, "oak_log", 2); await m.desk.settle();
  assert.equal(mate.hold[WOOD], home + 2 * Q, "the housemate's put is a share of his own store");
  assert.equal(m.crate.count("oak_log"), 2); assert.equal(totalsOf(m.w)["g:wood"] / Q, t0["g:wood"] / Q + 2, "the 2 logs came from the named source work, once");
  assert.deepEqual(endOfDay(m.w).filter(row => !row.key.startsWith("person|")), [], "audit clean for goods and coin (the head count of towns is skipped: this test moved the owner out by hand, the sim's own move books it)"); assert.equal(ledgerOf(m.w).violations.count, 0);
});
await test("D12: a household meal eaten from the shared crate by a farmer whose pack nobody watches (he has no body: fieldwork packOf) is booked from HIS share like a watched one (Glenrock 723: each such eating took an item out of the crate and no share, 4 drifted by day 9)", async () => {
  const m = scene("t-desk12", {people: 2}), [a] = m.actors, [na, nb] = m.persons;
  m.desk.houseCrates.clear(); m.desk.registerSharedCrate(CRATE);
  withPlace([a.inv], "work", () => a.inv.add(ITEM.wheat, 4)); a.put(CRATE, "wheat", 4); await m.desk.settle();
  const home = na.hold[G.grain], take = n => m.crate.remove("wheat", n), bodyless = new Inventory(), share = () => m.desk.sharedCrates.get(`${CRATE.x},${CRATE.y},${CRATE.z}`).get(na.id).get("grain");
  assert.throws(() => m.desk.eatFromShare(bodyless, CRATE, nb.id, 3, take), /nobody watches/, "an unwatched pack with no person named is refused loudly, never an eating with no share booked");
  assert.equal(m.desk.eatFromShare(bodyless, CRATE, nb.id, 3, take, na.id), 3, "3 units eaten from na's share");
  await m.desk.settle();
  assert.equal(m.crate.count("wheat"), 1, "the real crate lost 3"); assert.equal(share(), 1, "na's share lost the same 3"); assert.equal(na.hold[G.grain], home - 3 * Q, "na's store lost 3 by eaten");
  assert.ok(Math.abs(m.w.nearAte[nb.id] - 3 * mealsPerUnit(G.grain)) < 1e-9, "the eater is credited the meals");
  assert.equal(endOfDay(m.w).length, 0, "audit clean"); assert.equal(ledgerOf(m.w).violations.count, 0);
});
await test("D13: the owner of a house crate dies with ONE bread in it and TWO heirs: the sim split his store 50/50 in centi-units (0.5 each), so an heir who then takes the bread from the crate is booked from a store that holds half a unit (market17, Glenrock: 'the person's own store holds less than that')", async () => {
  const m = scene("t-desk13", {people: 3}), [owner, h1, h2] = m.persons, [, a1] = m.actors;
  Object.assign(owner, {spouse: h1.id, kids: [h2.id], born: m.w.day - 50 * DAYS_PER_YEAR}); // an adult (a child's heirs are his parents) h1.spouse = owner.id; h2.kids = []; h2.mother = h2.father = -1;
  owner.hold[G.bread] = Q; h1.hold[G.bread] = 0; h2.hold[G.bread] = 0; m.crate.add(ITEM.bread, 1); startLedger(m.w, {strict: true, keepEvents: true});
  kill(m.w, owner, "old age");
  assert.deepEqual([h1.hold[G.bread], h2.hold[G.bread]], [Q / 2, Q / 2], "the sim split the one bread in two halves");
  const done = await m.desk.passCrates(m.t.id); assert.deepEqual(done.passed.map(p => p.to), [[h1.id, h2.id]], "the crate passed to both heirs");
  a1.take(CRATE, "bread", 1); await m.desk.settle();
  assert.equal(m.crate.count("bread"), 0, "the heir took the one bread"); assert.deepEqual([h1.hold[G.bread], h2.hold[G.bread]], [0, 0], "the other heir's half was handed to him first (estate_settle), then the whole bread left his store");
  assert.equal(ledgerOf(m.w).byKind.get("estate_settle").n, 1, "one booked hand-over, nothing made or lost"); assert.deepEqual(endOfDay(m.w).filter(row => !row.key.startsWith("person|")), []);
});
/** Command (kernel18). A scene whose first person is a grown owner with `bread` units of bread in his house crate and in his store, the ledger restarted, and the estate chain switched on. Returns the scene and the owner. Sets ID.v9.estateChain = 1: the caller puts it back to 0. */
function chainScene(seed, bread) {
  const m = scene(seed, {people: 3}), [owner] = m.persons;
  ID.v9.estateChain = 1; ID.v9.estateChest = 0; // the chain, not the estate chest (scene turns the chest on)
  Object.assign(owner, {spouse: -1, kids: [], mother: -1, father: -1, born: m.w.day - 50 * DAYS_PER_YEAR, iou: []});
  owner.hold.fill(0); owner.hold[G.bread] = bread * Q; m.crate.add(ITEM.bread, bread); startLedger(m.w, {strict: true, keepEvents: true});
  return {...m, owner};
}
const SKIP_HEADCOUNT = row => !row.key.startsWith("person|"); // the audit rows of the head count of towns: this test moves people between towns by hand
await test("D14 (kernel18, estateChain on): the owner dies with no heir in town, his spouse lives in ANOTHER town: the sim's chain gave the bread to her, so the crate passes to her (no ground drop, no ownerless bread) and her share's items leave the crate (sent: units in her store only)", async () => {
  const BREAD = 4, m = chainScene("t-desk14", BREAD), far = m.w.living.find(p => p.alive && p.town >= 0 && p.town !== m.t.id), groundBefore = m.t.stock[G.bread];
  m.owner.spouse = far.id; const farBread = far.hold[G.bread];
  kill(m.w, m.owner, "old age");
  assert.equal(far.hold[G.bread], farBread + BREAD * Q, "the sim's chain gave the bread to the spouse in another town (estate_kin)");
  const done = await m.desk.passCrates(m.t.id);
  assert.deepEqual(done.dropped, [], "no ground drop"); assert.deepEqual(done.lost, [], "nothing lost: she exists");
  assert.deepEqual(done.passed.map(p => p.to), [[far.id]], "the crate passed to the spouse of the chain");
  assert.equal(m.t.stock[G.bread], groundBefore, "the town ground holds no bread nobody owns");
  assert.deepEqual(done.sent.map(s => [s.person, s.good, s.units]), [[far.id, "bread", BREAD]], "her share's items left the crate, named sent");
  assert.equal(m.crate.count("bread"), 0, "the crate is empty: the bread is hers, in her store, in another town");
  assert.deepEqual(endOfDay(m.w).filter(SKIP_HEADCOUNT), []); assert.equal(ledgerOf(m.w).violations.count, 0);
  ID.v9.estateChain = 0;
});
await test("D15 (kernel18, estateChain on): a creditor in town and the spouse in another town share the owner's 6 bread as the sim's chain split it (creditor first, kin the rest): the crate's shares are the sim's gains, the creditor's items stay, the spouse's leave", async () => {
  const BREAD = 6, OWED = 12, m = chainScene("t-desk15", BREAD), [, creditor] = m.persons, far = m.w.living.find(p => p.alive && p.town >= 0 && p.town !== m.t.id);
  m.owner.spouse = far.id; m.owner.iou = [{to: creditor.id, coin: OWED}]; const before = [creditor.hold[G.bread], far.hold[G.bread]];
  kill(m.w, m.owner, "old age");
  const gain = [creditor.hold[G.bread] - before[0], far.hold[G.bread] - before[1]];
  assert.ok(gain[0] > 0 && gain[1] > 0 && Math.abs(gain[0] + gain[1] - BREAD * Q) < 1e-6, "the chain placed the bread on both: " + gain + " price " + m.t.price[G.bread] + " creditor " + creditor.id + " alive " + creditor.alive + " iou " + JSON.stringify(m.owner.iou));
  const done = await m.desk.passCrates(m.t.id), key = `${CRATE.x},${CRATE.y},${CRATE.z}`, mine = m.desk.sharedCrates.get(key).get(creditor.id)?.get("bread") ?? 0;
  assert.deepEqual(done.dropped, []); assert.equal(done.passed[0].to.length, 2, "both are recipients");
  assert.ok(Math.abs(mine - gain[0] / Q) < 1 && mine >= 1, "the creditor's share (" + mine + ") is what the sim gave him (" + gain[0] / Q + ") to within one unit");
  assert.equal(m.crate.count("bread"), mine, "the spouse's items left the crate, the creditor's stay"); assert.equal(done.sent.reduce((s, x) => s + x.units, 0), BREAD - mine);
  assert.deepEqual(endOfDay(m.w).filter(SKIP_HEADCOUNT), []); assert.equal(ledgerOf(m.w).violations.count, 0);
  ID.v9.estateChain = 0;
});
await test("D16 (kernel18, estateChain on): the owner dies and the chain finds NOBODY (no kin, no creditor, no friend, no adult left in the town): the sim books his bread LOST (estate_lost) and the crate's items are lost with it, never dropped on the ground as goods nobody owns", async () => {
  const BREAD = 3, m = chainScene("t-desk16", BREAD), groundBefore = m.t.stock[G.bread];
  for (const p of m.w.living) if (p.alive && p.town === m.t.id && p !== m.owner) p.town = -1; // everybody else has left the town
  kill(m.w, m.owner, "old age");
  assert.ok(ledgerOf(m.w).byKind.get("lost").n >= 1, "the sim booked the loss (event lost, sink lost; estatechain.js estateLost)"); assert.equal(m.t.stock[G.bread], groundBefore, "not on the town ground");
  const done = await m.desk.passCrates(m.t.id);
  assert.deepEqual(done.dropped, [], "no ground drop"); assert.deepEqual(done.lost.map(l => [l.from, l.goods]), [[m.owner.id, {bread: BREAD}]], "the lost crate is named");
  assert.equal(m.crate.count("bread"), 0, "the items are gone from the crate");
  assert.deepEqual(endOfDay(m.w).filter(SKIP_HEADCOUNT), []); assert.equal(ledgerOf(m.w).violations.count, 0);
  ID.v9.estateChain = 0;
});
void COIN; void MAX_SECONDS;
console.log(passed + " passed");

// Near items (frontier/v9/nearitems.js, kernel7, bar MR1) with a REAL body (actor/actor.js craftJob, inventory.js tap) through the pack desk against the REAL v9 sim (ledger strict).
// M1 torches by hand: one pack_make event, inputs exactly the game recipe, the product in the register with its origin, M2 a bow and arrows at a bench: the plank leaves the pack at the sink made_into (one ledger move), totals per good move by exactly the recipe,
// M3 the items survive a far day (a structured copy of the register and the pack, then a day with nobody reporting) and the audit is clean, M4 death: the lots leave the register by the pack_dropped row with their origins,
// M5 bad calls throw (a craft lacking an input, an unknown holder) and the audit flags a lot with no origin, M6 a body in a switch-on world lacks the near kit items (the list per trade is printed).
// Run: node tests/frontier_nearitems.mjs
import assert from "node:assert/strict";
import {World} from "../src/game/world.js";
import {ID as BLOCK} from "../src/game/blocks.js";
import {ITEM, recipes} from "../src/game/items.js";
import "../src/game/summon/register.js"; // registers the coin items and their forge recipes (frontier/coins.js), needed by M12
import {Inventory, inventoryOver} from "../src/game/inventory.js";
import {DropList} from "../src/game/droplist.js";
import {Sim} from "../src/game/sim.js";
import {CONTAINER_SLOTS} from "../src/game/blockwork.js";
import {Actor} from "../src/game/actor/actor.js";
import {withPlace} from "../src/game/actor/carry.js";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q, FOODS, mealsPerUnit} from "../src/game/frontier/v9/data.js";
import {poolsOf} from "../src/game/frontier/v9/sim.js";
import {foodNeed, holderOf} from "../src/game/frontier/v9/economy.js";
import {newBar, burn} from "../src/game/frontier/world/day/hunger.js";
import {eatFromPack} from "../src/game/frontier/world/day/packmeal.js";
import {kill} from "../src/game/frontier/v9/sim.js";
import {startLedger, snapshotOf, endOfDay, ledgerOf, P} from "../src/game/frontier/v9/ledger.js";
import {auditNear, nearHeld} from "../src/game/frontier/v9/nearitems.js";
import {PackDesk, NEAR_KEYS} from "../src/game/frontier/world/packdesk.js";

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const WATER = {x: 1, y: -1, z: 3}, BENCH = {x: 3, y: 0, z: 1}, DT = 0.1, CRAFT_SECONDS = 5, DAY_STEPS = 1;

/** A flat world with a workbench at BENCH. */
class YardWorld {
  constructor() { Object.assign(this, {minY: -64, seed: "penguin", terrain: {age: {id: "frontier"}}, testBoxes: World.prototype.testBoxes, cells: new Map()}); }
  getBlock(x, y, z) { if (this.cells.has(`${x},${y},${z}`)) return this.cells.get(`${x},${y},${z}`); return x === WATER.x && y === WATER.y && z === WATER.z ? BLOCK.water_8 : x === BENCH.x && y === BENCH.y && z === BENCH.z ? BLOCK.workbench : y < -1 ? BLOCK.stone : y === -1 ? BLOCK.grass : 0; }
  setBlock(x, y, z, id) { const old = this.getBlock(x, y, z); this.cells.set(`${x},${y},${z}`, id); return old; }
  getLight() { return {sky: 15, block: 0}; }
}
const totalsOf = w => { const out = {}; for (const [qty, m] of snapshotOf(w).cust) if (qty !== "person") out[qty] = [...m.values()].reduce((s, v) => s + v, 0); return out; };
const recipeOf = out => recipes.find(r => r.out === out);

/** A real v9 world (packs on, ledger strict), a person with a body in a yard with a bench, the pack desk over them. */
function scene(seed, planks = 0, stones = 0, prepare = () => {}) {
  ID.v9.ledger.on = 0; ID.v9.packs = 1; ID.v9.estateChest = 1;
  const sim = iterations.v9.create(seed), w = sim.world, t = w.towns[0], [n] = w.living.filter(p => p.town === t.id && p.alive && p.job >= 0);
  n.spouse = -1; n.kids = []; n.mother = n.father = -1; n.home = 0; n.iou = [];
  n.hold[G.plank] += planks * Q; n.hold[G.stone] += stones * Q; // before the ledger starts: the books begin with them
  prepare(w, t, n); // before the books start
  startLedger(w, {strict: true, keepEvents: true});
  const world = new YardWorld(), drops = new DropList(), lone = new Sim(world, {onBreak() {}, sound() {}, quench() {}}), bodies = [];
  const realm = {world, sim: lone, drops, containers: new Map(), bodies: () => bodies, rng: () => 0.5};
  const desk = new PackDesk({sim, packsOn: true}), body = {x: 1.5, y: 0, z: 1.5, w: 0.6, h: 1.25};
  bodies.push(body);
  const actor = new Actor({realm, body, inventory: new Inventory(), name: "Wren"});
  desk.watch(actor, n.id);
  const step = seconds => { for (let t0 = 0; t0 < seconds; t0 += DT) { drops.age(DT); lone.update(DT); } };
  return {sim, w, t, n, actor, desk, step, world};
}
/** Command. The body picks up `count` of an item the world dropped (place "work": the real inventory tap). */
const pickUp = (m, key, count) => withPlace([m.actor.inv], "work", () => m.actor.inv.add(ITEM[key], count));
/** Command. The body runs the real craft verb for `out` and the desk's commands are waited for. */
async function craft(m, out) { m.actor.runNow(m.actor.craftJob(out)); await m.desk.settle(); }
const events = (w, kind) => ledgerOf(w).events.filter(e => e.kind === kind);

await test("M1: torches by hand: one event, inputs exactly the recipe, origin kept, audit clean", async () => {
  const m = scene("t-near1"), r = recipeOf("torch"), t0 = totalsOf(m.w);
  pickUp(m, "stick", 3); pickUp(m, "coal", 2); await m.desk.settle();
  assert.equal(nearHeld(m.w, m.n.id, "stick"), 3); assert.equal(nearHeld(m.w, m.n.id, "coal"), 2);
  await craft(m, "torch");
  assert.equal(m.actor.inv.count("torch"), r.n, "the body holds the recipe's torches");
  assert.equal(nearHeld(m.w, m.n.id, "torch"), r.n, "the register holds the same");
  assert.equal(nearHeld(m.w, m.n.id, "stick"), 2); assert.equal(nearHeld(m.w, m.n.id, "coal"), 1);
  const rows = m.w.events.filter(e => e.kind === "near_make");
  assert.equal(rows.length, 1, "one event per craft");
  assert.deepEqual(rows[0].data.from, r.in, "the inputs are exactly the game recipe");
  const lot = m.w.nearItems[m.n.id].find(l => l.item === "torch");
  assert.deepEqual({how: lot.origin.how, by: lot.origin.by, from: lot.origin.from}, {how: "made", by: m.n.id, from: r.in}, "the origin names who made it and from what");
  assert.deepEqual(totalsOf(m.w), t0, "no total per good or coin moved (no sim good was an input)");
  assert.equal(endOfDay(m.w).length, 0, "the audit is clean"); assert.equal(auditNear(m.w).length, 0);
});

await test("M2: a bow and arrows at a bench: the plank leaves at the sink made_into, totals move by exactly the recipe", async () => {
  const m = scene("t-near2", 2), bow = recipeOf("hunting_bow"), arrow = recipeOf("rnd_arrow");
  pickUp(m, "stick", 5); pickUp(m, "fiber", 4); pickUp(m, "iron_ingot", 1);
  withPlace([m.actor.inv], "store", () => m.actor.inv.add(ITEM.oak_planks, 1)); await m.desk.settle(); // the plank from the person's own store
  const t0 = totalsOf(m.w);
  await craft(m, "hunting_bow");
  const t1 = totalsOf(m.w);
  assert.equal(t1["g:plank"] ?? t1.plank, (t0["g:plank"] ?? t0.plank) - Q, "the totals of planks fell by exactly the recipe's one plank");
  assert.equal(events(m.w, "pack_make").length, 1, "one ledger move for the plank");
  assert.equal(nearHeld(m.w, m.n.id, "hunting_bow"), 1);
  assert.equal(nearHeld(m.w, m.n.id, "stick"), 2); assert.equal(nearHeld(m.w, m.n.id, "fiber"), 1);
  await craft(m, "rnd_arrow");
  assert.equal(nearHeld(m.w, m.n.id, "rnd_arrow"), arrow.n, "the arrows of one craft");
  assert.equal(nearHeld(m.w, m.n.id, "iron_ingot"), 0); assert.equal(nearHeld(m.w, m.n.id, "stick"), 0);
  assert.deepEqual(m.w.events.filter(e => e.kind === "near_make").map(e => e.data.from), [bow.in, arrow.in], "each craft names exactly the game recipe");
  { const d = endOfDay(m.w); assert.equal(d.length, 0, "the audit is clean " + JSON.stringify(d)); } assert.equal(auditNear(m.w).length, 0);
});

await test("M2b: bread from wheat at a kiln: the grain leaves at the sink made_into, the bread arrives made from work, the books balance", async () => {
  const bread = recipeOf("bread"), WHEAT = bread.in.find(([k]) => k === "wheat")[1], KILN = {x: 3, y: 0, z: 2};
  const m = scene("t-near2b", 0, 0, (w, t, n) => { n.hold[G.grain] += WHEAT * Q; });
  m.world.setBlock(KILN.x, KILN.y, KILN.z, BLOCK.kiln);
  withPlace([m.actor.inv], "store", () => m.actor.inv.add(ITEM.wheat, WHEAT)); await m.desk.settle(); // the grain from the person's own store
  const t0 = totalsOf(m.w);
  await craft(m, "bread");
  const t1 = totalsOf(m.w);
  assert.equal(t1.bread ?? t1["g:bread"] ?? 0, (t0.bread ?? t0["g:bread"] ?? 0) + bread.n * Q, "the totals of bread rose by the loaf the recipe makes");
  assert.equal(t1.grain ?? t1["g:grain"], (t0.grain ?? t0["g:grain"]) - WHEAT * Q, "the totals of grain fell by the recipe's wheat");
  { const d = endOfDay(m.w); assert.equal(d.length, 0, "the audit is clean " + JSON.stringify(d)); }
  assert.equal(ledgerOf(m.w).mismatches.count, 0); assert.equal(auditNear(m.w).length, 0);
});

await test("M3: the items survive a far day and the audit is clean", async () => {
  const m = scene("t-near3");
  pickUp(m, "stick", 1); pickUp(m, "coal", 1); await m.desk.settle(); await craft(m, "torch");
  const saved = structuredClone({packs: m.w.packs ?? null, nearItems: m.w.nearItems, nearBook: m.w.nearBook});
  m.sim.step(DAY_STEPS);
  assert.deepEqual(structuredClone({packs: m.w.packs ?? null, nearItems: m.w.nearItems, nearBook: m.w.nearBook}), saved, "a day of the far sim with nobody reporting leaves the register as it was");
  assert.equal(ledgerOf(m.w).mismatches.count, 0); assert.equal(auditNear(m.w).length, 0);
  assert.equal(nearHeld(m.w, m.n.id, "torch"), recipeOf("torch").n);
});

await test("M4: death: the lots leave the register by the pack_dropped row, origins kept", async () => {
  const m = scene("t-near4");
  pickUp(m, "stick", 1); pickUp(m, "coal", 1); await m.desk.settle(); await craft(m, "torch");
  kill(m.w, m.n, "old age");
  assert.equal(nearHeld(m.w, m.n.id, "torch"), 0); assert.equal(m.w.nearItems, undefined, "the register is empty");
  const row = m.w.events.find(e => e.kind === "pack_dropped");
  assert.equal(row.data.items.length, 1); assert.equal(row.data.items[0].origin.how, "made");
  assert.equal(endOfDay(m.w).length, 0); assert.equal(auditNear(m.w).length, 0);
});

await test("M5: bad calls throw, the audit flags a lot with no origin", async () => {
  const m = scene("t-near5"), n = m.n;
  assert.throws(() => m.sim.command({kind: "pack_make", person: n.id, out: "torch", qty: 4, inputs: [["stick", 1], ["coal", 1]], goods: [], near: [["stick", 1], ["coal", 1]]}), /register holds less/, "a craft from items the register lacks");
  assert.throws(() => m.sim.command({kind: "near_down", person: n.id, item: "torch", qty: 1, to: "used"}), /register holds less/);
  assert.throws(() => m.sim.command({kind: "near_up", person: n.id, item: "coal", qty: 0}), /whole number/);
  assert.throws(() => m.sim.command({kind: "pack_make", person: n.id, out: "torch", qty: 4, inputs: [], goods: [], near: []}), /not empty/);
  m.sim.command({kind: "near_up", person: n.id, item: "coal", qty: 1});
  delete m.w.nearItems[n.id][0].origin; // tamper: a lot with no origin
  assert.ok(auditNear(m.w).some(d => /no origin/.test(d.key)), "the audit finds it");
  m.w.nearItems[n.id][0].origin = {how: "work", by: n.id, day: 0}; m.w.nearBook.coal.in += 1; // tamper: the book differs from the register
  assert.ok(auditNear(m.w).some(d => /coal held/.test(d.key)), "the audit finds a count changed without a command");
});

await test("M6: the near items are not given at start with the switch on", async () => {
  const m = scene("t-near6");
  await m.desk.issueKit(m.actor, [["hunting_bow"], ["rnd_arrow", 12], ["torch", 16], ["copper_pickaxe", 1]]);
  assert.equal(m.actor.inv.count("hunting_bow"), 0); assert.equal(m.actor.inv.count("rnd_arrow"), 0); assert.equal(m.actor.inv.count("torch"), 0);
  assert.ok(NEAR_KEYS.includes("torch"));
});

const nearTotals = w => Object.fromEntries(Object.entries(w.nearBook ?? {}).map(([k, b]) => [k, b.in - b.out]));
const CELL = {x: 2, y: 0, z: 2}, CELL_KEY = "2,0,2";

await test("P1: place then break a block: pack -1, placed +1, and back; the position is kept; totals equal throughout", async () => {
  const m = scene("t-place1", 0, 2), key = "g:stone";
  withPlace([m.actor.inv], "store", () => m.actor.inv.add(ITEM.cobble, 1)); await m.desk.settle();
  const t0 = totalsOf(m.w), packOf = () => (m.w.packs?.[m.n.id]?.[G.stone] ?? 0) / Q;
  assert.equal(packOf(), 1);
  m.actor.placeBlock(CELL, "cobble"); await m.desk.settle();
  assert.equal(packOf(), 0, "the unit left the pack"); assert.equal(m.actor.inv.count("cobble"), 0);
  assert.equal(m.w.placed[CELL_KEY].good, "stone", "the block is a record at its cell");
  assert.equal(events(m.w, "block_place").length, 1); assert.deepEqual(totalsOf(m.w), t0, "totals per good equal (the placed holder has it)");
  assert.equal(m.world.getBlock(2, 0, 2), BLOCK.cobble, "the block stands in the world");
  m.actor.runNow(m.actor.breakJob(CELL)); await m.desk.settle();
  assert.equal(packOf(), 1, "broken: the unit is in the pack again"); assert.equal(m.actor.inv.count("cobble"), 1); assert.equal(m.w.placed, undefined);
  assert.equal(events(m.w, "block_break").length, 1); assert.deepEqual(totalsOf(m.w), t0);
  assert.equal(endOfDay(m.w).length, 0); assert.equal(totalsOf(m.w)[key], t0[key]);
});

await test("P2: fishing: the fish comes from the named source water", async () => {
  const m = scene("t-fish1"), t0 = totalsOf(m.w);
  m.actor.inv.addQuietly(ITEM.fishing_rod, 1); // the rod is a tool kit item the sim is not told about
  m.actor.fish(WATER, "fishing_rod"); await m.desk.settle();
  const fish = m.actor.inv.count("raw_fish");
  assert.equal(fish, 1, "the rng gives a raw fish");
  assert.equal((m.w.packs[m.n.id][G.fish] ?? 0) / Q, 1, "the sim's pack holds it");
  const row = ledgerOf(m.w).events.find(e => e.kind === "pack_up");
  assert.ok(row, "one pack_up event"); assert.equal(totalsOf(m.w)["g:fish"] - (t0["g:fish"] ?? 0), Q);
  assert.equal(endOfDay(m.w).length, 0);
});

await test("P3: craft a crate at hand from planks, place it, break it: origin kept, plank total falls by the recipe, audit clean", async () => {
  const m = scene("t-place3", 6), r = recipeOf("crate");
  withPlace([m.actor.inv], "store", () => m.actor.inv.add(ITEM.oak_planks, 6)); await m.desk.settle();
  const t0 = totalsOf(m.w);
  await craft(m, "crate");
  assert.equal(totalsOf(m.w)["g:plank"], t0["g:plank"] - 6 * Q, "planks fell by exactly the recipe");
  assert.equal(nearHeld(m.w, m.n.id, "crate"), 1);
  m.actor.placeBlock(CELL, "crate"); await m.desk.settle();
  assert.equal(m.w.placed[CELL_KEY].item, "crate"); assert.equal(m.w.placed[CELL_KEY].origin.how, "made"); assert.equal(nearHeld(m.w, m.n.id, "crate"), 0);
  assert.equal(auditNear(m.w).length, 0); assert.equal(endOfDay(m.w).length, 0);
  m.actor.runNow(m.actor.breakJob(CELL)); await m.desk.settle();
  const lot = m.w.nearItems[m.n.id].find(l => l.item === "crate");
  assert.equal(lot.origin.how, "broken"); assert.deepEqual(lot.origin.via.from, r.in, "the origin of the crate survives its placing and breaking");
  assert.equal(auditNear(m.w).length, 0);
});

await test("P4 (theory7): every input's total moves by exactly recipe x n, across far -> near -> far -> near -> far", async () => {
  const m = scene("t-total1", 1);
  pickUp(m, "stick", 4); pickUp(m, "coal", 1); pickUp(m, "fiber", 3);
  withPlace([m.actor.inv], "store", () => m.actor.inv.add(ITEM.oak_planks, 1)); await m.desk.settle();
  m.sim.step(DAY_STEPS); // far
  const bow = recipeOf("hunting_bow"), torch = recipeOf("torch"), a = nearTotals(m.w), plank0 = totalsOf(m.w)["g:plank"];
  await craft(m, "torch"); await craft(m, "hunting_bow"); // near
  const b = nearTotals(m.w), plank1 = totalsOf(m.w)["g:plank"];
  assert.equal(b.stick - a.stick, -(torch.in[0][1] + bow.in.find(i => i[0] === "stick")[1])); assert.equal(b.coal - a.coal, -1); assert.equal(b.fiber - a.fiber, -3);
  assert.equal(b.torch - (a.torch ?? 0), torch.n); assert.equal(b.hunting_bow - (a.hunting_bow ?? 0), 1); assert.equal(plank1 - plank0, -Q, "the plank total fell by the recipe's one plank");
  m.sim.step(DAY_STEPS); // far
  assert.deepEqual(nearTotals(m.w), b, "a far day moves no near total"); assert.equal(totalsOf(m.w)["g:plank"], plank1);
  m.sim.command({kind: "near_down", person: m.n.id, item: "torch", qty: 1, to: "used"}); // near
  m.sim.step(DAY_STEPS); // far
  assert.equal(nearHeld(m.w, m.n.id, "torch"), torch.n - 1); assert.equal(nearHeld(m.w, m.n.id, "hunting_bow"), 1);
  assert.equal(ledgerOf(m.w).mismatches.count, 0); assert.equal(auditNear(m.w).length, 0);
});
await test("H1 (market4's packhold household with a REAL near eater): the buyer's body eats from its pack, a step buys nothing more, audit clean, the meal is credited once", async () => {
  const FOOD = "bread", STALL_UNITS = 500, KEEPER_COIN = 7, BUYER_COIN = 5000, HUNGER_SECONDS = 4000, EAT_DT = 0.1;
  ID.v9.stallSync = 1; ID.market.on = 1; ID.market.stores = 1; // stores: pool.cover is set (without it foodNeed is NaN and no household bids for food)
  const h = {};
  const m = scene("t-hold1", 0, 0, (w, t) => { // as frontier_packhold.mjs scene: an empty larder, a keeper with a bread stall, a household with a food gap
    for (const n of w.living) if (n.town === t.id) for (const g of FOODS) n.hold[g] = 0;
    const pool = poolsOf(w, w.living.filter(n => n.alive && n.town === t.id)).all.find(p => holderOf(p) && foodNeed(p) > 0 && p.adults.length);
    h.buyer = holderOf(pool); h.pool = pool; h.keeper = w.living.find(n => n.alive && n.town === t.id && n.job >= 0 && !pool.members.includes(n));
    const seller = w.living.find(n => n.alive && n.town === t.id && n.job >= 0 && n !== h.keeper && !pool.members.includes(n));
    t.claims[G[FOOD]] = t.claims[G[FOOD]].filter(c => c[0] !== h.keeper.id && c[0] !== seller.id); t.claims[G[FOOD]].push([seller.id, STALL_UNITS * Q, 1], [h.keeper.id, STALL_UNITS * Q, 1]); t.stock[G[FOOD]] += 2 * STALL_UNITS * Q;
    h.keeper.coin = KEEPER_COIN; h.buyer.coin = BUYER_COIN;
    h.units = Math.ceil(foodNeed(pool) / mealsPerUnit(G[FOOD]));
  });
  const {sim, w, t} = m, {buyer, keeper, units} = h;
  sim.command({kind: "stall_open", town: t.id, person: keeper.id, good: FOOD}); sim.command({kind: "shop_open", town: t.id, person: buyer.id});
  sim.command({kind: "stall_deal", town: t.id, keeper: keeper.id, buyer: buyer.id, good: FOOD, units, coin: units});
  sim.command({kind: "shop_close", town: t.id, person: buyer.id, coin: w.pools.find(p => p.claims[buyer.id] !== undefined).claims[buyer.id]});
  const packOf = () => (w.packs?.[buyer.id]?.[G[FOOD]] ?? 0) / Q, deals = () => ledgerOf(w).events.filter(e => e.kind === "sale" && h.pool.members.some(x => e.to === P(x).c + "/" + P(x).o)).length; // sales delivered into the household's stores (as frontier_packhold.mjs dealsOf)
  assert.equal(packOf(), units, "the bread rides in the sim's pack");
  const eater = new Actor({realm: m.actor.realm, body: m.actor.body, inventory: new Inventory(), name: "Eater"});
  m.desk.watch(eater, buyer.id); eater.inv.addQuietly(ITEM.bread, units); m.desk.stallGain(eater.inv, FOOD, units); // the body's pack is what the stall sale gave (desk.stallGain: told)
  let bar = burn(newBar(), HUNGER_SECONDS, true);
  for (let i = 0; i < 20 && packOf() === units; i++) bar = eatFromPack(eater, bar, EAT_DT); // the body's own eat act (packmeal.js)
  for (let s = 0; s < 8; s += EAT_DT) { eater.update(EAT_DT); bar = eatFromPack(eater, bar, EAT_DT); if (packOf() < units) break; }
  await m.desk.settle();
  assert.equal(packOf(), units - 1, "the body ate one unit: the sim's pack fell by one"); assert.equal(eater.inv.count(FOOD), units - 1);
  const credit = w.nearAte?.[buyer.id] ?? 0; assert.ok(credit > 0, "the person's meals are credited once (w.nearAte " + credit + ")");
  const before = deals(); sim.step(1);
  assert.equal(deals(), before, "a step with the body's pack: the household buys nothing more");
  assert.equal(endOfDay(w).length, 0); assert.equal(ledgerOf(w).violations.count, 0);
  console.log("  the household's hunger after the step:", Math.max(...h.pool.members.map(x => x.hunger)).toFixed(2), "(pack", packOf(), "units left)");
});
await test("M12: a coin struck at the forge (acts13's craft of copper_coin from a copper ingot) is ONE near_mint: the coin is in the purse, the coin items are not in the pack, the ingot is gone from the register, audit clean", async () => {
  const m = scene("t-near12"), coin0 = m.n.coin, strike = {out: "copper_coin", n: 10, in: [["copper_ingot", 1]]};
  pickUp(m, "copper_ingot", 1); await m.desk.settle();
  assert.equal(nearHeld(m.w, m.n.id, "copper_ingot"), 1);
  withPlace([m.actor.inv], {make: strike}, () => { m.actor.inv.remove("copper_ingot", 1); m.actor.inv.add(ITEM.copper_coin, 10); }); // what actor.craftJob does at the forge: the inputs go, the product comes, inside one place
  await m.desk.settle();
  assert.equal(m.n.coin, coin0 + 10, "10 copper in the purse"); assert.equal(m.actor.inv.count("copper_coin"), 0, "the coin items are not in the pack");
  assert.equal(nearHeld(m.w, m.n.id, "copper_ingot"), 0); assert.equal(events(m.w, "near_mint").length, 1);
  assert.equal(ledgerOf(m.w).mismatches.count, 0); assert.equal(endOfDay(m.w).length, 0); assert.equal(auditNear(m.w).length, 0);
});

await test("M13 (placedOwner, kernel11): rubble is the good stone: picked up it is a stone in the pack, set it is a placed stone with an owner; a dirt block set is NAMED (block_unbooked), not skipped; the books stay equal", async () => {
  ID.v9.placedOwner = 1;
  try {
    const m = scene("t-near13"), RUBBLE_CELL = {x: 3, y: 0, z: 3}, DIRT_CELL = {x: 4, y: 0, z: 3};
    assert.ok(m.desk.owned(), "the sim lists block_owner"); assert.equal(m.desk.goodOf(ITEM.rubble), "stone");
    pickUp(m, "rubble", 1); await m.desk.settle();
    assert.equal((m.w.packs?.[m.n.id]?.[G.stone] ?? 0) / Q, 1, "the rubble is a stone in the sim pack");
    m.actor.placeBlock(RUBBLE_CELL, "rubble"); await m.desk.settle();
    assert.equal(m.w.placed["3,0,3"].good, "stone"); assert.equal(m.w.placed["3,0,3"].owner, m.n.id);
    withPlace([m.actor.inv], "work", () => m.actor.inv.add(ITEM.dirt, 1)); m.actor.placeBlock(DIRT_CELL, "dirt"); await m.desk.settle();
    assert.ok(m.w.events.some(e => e.kind === "block_unbooked" && /dirt/.test(e.text)), "the unbooked dirt is named in the log"); assert.equal(m.w.placed["4,0,3"], undefined);
    assert.equal(ledgerOf(m.w).mismatches.count, 0); assert.equal(endOfDay(m.w).length, 0);
  } finally { ID.v9.placedOwner = 0; }
});

console.log(passed + " ok");

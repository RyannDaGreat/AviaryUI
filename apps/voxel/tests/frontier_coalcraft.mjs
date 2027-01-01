// Coal made at a kiln from a log that is no sim good (packdesk.js reportMake). Found on the page (acts21 rig, town 9, f1696b3a5, miner 1114): "frontier packs: craft of coal by person 1114: the inputs taken {goods:{},near:{}} differ from the game recipe {goods:{wood:1}}".
// The recipe takes any log (#log) but only the oak log is the sim's wood: a pine log was never booked, so the craft told nothing and the desk threw. Now a log of another kind fills the "#log" input and the coal is made from the world's own wood.
// C1 coal from a pine log: no throw, the register holds the coal, the books and the audit are clean, the sim's wood did not change. C2 coal from an oak log: the wood leaves at made_into as before. C3 a body with no log at all does not craft (the game refuses it).
// Fails on the old code at C1. Run: node tests/frontier_coalcraft.mjs   (seconds)
import assert from "node:assert/strict";
import {World} from "../src/game/world.js";
import {ID as BLOCK} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import "../src/game/summon/register.js";
import {Inventory} from "../src/game/inventory.js";
import {DropList} from "../src/game/droplist.js";
import {Sim} from "../src/game/sim.js";
import {Actor} from "../src/game/actor/actor.js";
import {withPlace} from "../src/game/actor/carry.js";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {startLedger, endOfDay, ledgerOf} from "../src/game/frontier/v9/ledger.js";
import {auditNear, nearHeld} from "../src/game/frontier/v9/nearitems.js";
import {PackDesk} from "../src/game/frontier/world/packdesk.js";

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const KILN = {x: 3, y: 0, z: 1};

/** A flat world with a kiln at KILN. */
class YardWorld {
  constructor() { Object.assign(this, {minY: -64, seed: "penguin", terrain: {age: {id: "frontier"}}, testBoxes: World.prototype.testBoxes, cells: new Map()}); }
  getBlock(x, y, z) { if (this.cells.has(`${x},${y},${z}`)) return this.cells.get(`${x},${y},${z}`); return x === KILN.x && y === KILN.y && z === KILN.z ? BLOCK.kiln : y < -1 ? BLOCK.stone : y === -1 ? BLOCK.grass : 0; }
  setBlock(x, y, z, id) { const old = this.getBlock(x, y, z); this.cells.set(`${x},${y},${z}`, id); return old; }
  getLight() { return {sky: 15, block: 0}; }
}

/** A real v9 world (packs on, ledger strict), a person with a body beside a kiln, the pack desk over them; `wood` units of wood in his sim store. */
function scene(seed, wood) {
  ID.v9.ledger.on = 0; ID.v9.packs = 1; ID.v9.estateChest = 1;
  const sim = iterations.v9.create(seed), w = sim.world, t = w.towns[0], [n] = w.living.filter(p => p.town === t.id && p.alive && p.job >= 0);
  n.spouse = -1; n.kids = []; n.mother = n.father = -1; n.home = 0; n.iou = [];
  n.hold[G.wood] += wood * Q;
  startLedger(w, {strict: true, keepEvents: true});
  const world = new YardWorld(), drops = new DropList(), lone = new Sim(world, {onBreak() {}, sound() {}, quench() {}}), bodies = [];
  const realm = {world, sim: lone, drops, containers: new Map(), bodies: () => bodies, rng: () => 0.5};
  const desk = new PackDesk({sim, packsOn: true}), body = {x: 3.5, y: 0, z: 2.5, w: 0.6, h: 1.25};
  bodies.push(body);
  const actor = new Actor({realm, body, inventory: new Inventory(), name: "Wren"});
  desk.watch(actor, n.id);
  return {sim, w, n, actor, desk};
}
const craft = async (m, out) => { m.actor.runNow(m.actor.craftJob(out)); await m.desk.settle(); };
const clean = w => { assert.equal(endOfDay(w).length, 0); assert.equal(ledgerOf(w).mismatches.count, 0); assert.deepEqual(auditNear(w), []); };

await test("C1: coal from a pine log: made, nothing thrown, the sim's wood unchanged, books clean", async () => {
  const m = scene("t-coal1", 0), wood = m.n.hold[G.wood];
  withPlace([m.actor.inv], "work", () => m.actor.inv.add(ITEM.pine_log, 1)); await m.desk.settle(); // a log the body felled: no sim good, nothing told
  await craft(m, "coal");
  assert.equal(nearHeld(m.w, m.n.id, "coal"), 1, "the register holds the coal");
  assert.equal(m.n.hold[G.wood], wood); clean(m.w);
});
await test("C2: coal from an oak log: the wood leaves at made_into as before", async () => {
  const m = scene("t-coal2", 1);
  withPlace([m.actor.inv], "store", () => m.actor.inv.add(ITEM.oak_log, 1)); await m.desk.settle();
  const before = m.n.hold[G.wood];
  await craft(m, "coal");
  assert.equal(nearHeld(m.w, m.n.id, "coal"), 1); assert.equal(m.n.hold[G.wood], before, "the store gave the wood to the pack before the craft; the craft takes it from the pack (made_into) and the store does not move"); assert.equal(m.w.packs?.[m.n.id]?.[G.wood] ?? 0, 0, "the pack's wood is made into coal"); clean(m.w);
});
await test("C3: no log in the pack: the game refuses the craft", async () => {
  const m = scene("t-coal3", 0);
  assert.throws(() => m.actor.craftJob("coal"), /./);
  assert.equal(nearHeld(m.w, m.n.id, "coal"), 0);
});
console.log(`frontier_coalcraft: ${passed} ok`);

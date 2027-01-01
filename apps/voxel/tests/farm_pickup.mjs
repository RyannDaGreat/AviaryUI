// A farmer's sweep takes only the drops of his own field (droplist.js tags, actor.js dropTag / ownOnly, fieldwork.js ownPickup): where two fields touch, the player's pickup radius would take the neighbour's crop.
// Real Actor, DropList and Sim on a stand-in world; no browser. Run: node tests/farm_pickup.mjs
import assert from "node:assert/strict";
import {blocks, ID} from "../src/game/blocks.js";
import "../src/game/summon/register.js";
import {ITEM} from "../src/game/items.js";
import {Sim} from "../src/game/sim.js";
import {Inventory, newStack} from "../src/game/inventory.js";
import {DropList} from "../src/game/droplist.js";
import {Actor} from "../src/game/actor/actor.js";
import {tallyPickups} from "../src/game/frontier/world/fieldwork.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
/** Seconds that make a fresh drop old enough to pick up. */
const SETTLED = 1;
/** Ripe wheat crops at the two cells either side of the line between two fields (x = 3 is farmer A's, x = 4 is farmer B's), 1 block apart: both lie inside one pickup radius. */
const A_CELL = {x: 3, y: 1, z: 0}, B_CELL = {x: 4, y: 1, z: 0};

/** A world on a Map with two ripe crops, a shared realm, and two actors standing at the line between the fields. */
function twoFields() {
  const cells = new Map(), world = {cells, minY: -64, getBlock: (x, y, z) => cells.get(`${x},${y},${z}`) ?? (y <= 0 ? ID.dirt : 0), setBlock: (x, y, z, id) => { cells.set(`${x},${y},${z}`, id); }, getLight: () => ({sky: 15, block: 0})};
  for (let x = 0; x < 8; x++) { cells.set(`${x},0,0`, ID.tilled); cells.set(`${x},1,0`, ID.crop_wheat); }
  const sim = new Sim(world, {onBreak() {}, sound() {}, quench() {}}), drops = new DropList();
  const bodyA = {x: 3.5, y: 1, z: 1.2, w: 0.6, h: 1.25}, bodyB = {x: 4.5, y: 1, z: 1.2, w: 0.6, h: 1.25};
  const realm = {world, sim, drops, containers: new Map(), bodies: () => [bodyA, bodyB], rng: () => 0.5};
  const make = (body, tag) => { const a = new Actor({realm, body, inventory: new Inventory()}); a.inv.slots[0] = newStack(ITEM.copper_hoe, 1); a.dropTag = tag; a.ownOnly = true; return a; };
  return {world, drops, a: make(bodyA, "field:A"), b: make(bodyB, "field:B")};
}
/** Command. Runs a cut of a cell by an actor and lets the drops settle. */
function cut(rig, actor, cell) {
  const job = actor.breakJob(cell);
  actor.job = {...job, left: job.seconds};
  job.finish();
  actor.job = null;
  rig.drops.age(SETTLED);
}

test("drops of different tags do not merge; a tagged pickup lists only its tag", () => {
  const d = new DropList(), wheat = () => newStack(ITEM.wheat, 1);
  d.spawn(wheat(), [3.5, 1, 0.5], [0, 0, 0], "field:A");
  d.spawn(wheat(), [4.0, 1, 0.5], [0, 0, 0], "field:B");
  d.spawn(wheat(), [3.6, 1, 0.5], [0, 0, 0], "field:A");
  assert.equal(d.list.length, 2, "two A drops merged, the B drop stands apart");
  d.age(SETTLED);
  assert.equal(d.pickableAt([3.8, 0.2, 0.5], "field:A").length, 1);
  assert.equal(d.pickableAt([3.8, 0.2, 0.5], "field:A")[0].stack.n, 2);
  assert.equal(d.pickableAt([3.8, 0.2, 0.5], "field:B").length, 1);
  assert.equal(d.pickableAt([3.8, 0.2, 0.5]).length, 2, "no tag: everything in reach, as the player");
});

test("a farmer's pickup leaves the neighbour's cut wheat lying (own only)", () => {
  const rig = twoFields();
  cut(rig, rig.b, B_CELL);
  cut(rig, rig.a, A_CELL);
  assert.ok(rig.drops.list.some(d => d.tag === "field:B" && d.stack.id === ITEM.wheat), "B's wheat lies there");
  assert.ok(rig.a.collect().length > 0, "A took his own cut");
  assert.ok(rig.a.pickLog.length > 0 && rig.a.pickLog.every(p => p.from === "field:A"), `A took only A's drops: ${JSON.stringify(rig.a.pickLog)}`);
  assert.ok(rig.drops.list.some(d => d.tag === "field:B" && d.stack.id === ITEM.wheat), "B's wheat is still lying after A's sweep");
  rig.b.collect();
  assert.ok(rig.b.pickLog.length > 0 && rig.b.pickLog.every(p => p.from === "field:B"), "B takes his own");
  assert.equal(rig.drops.list.length, 0, "all picked up");
});

test("with ownOnly off the leak shows in the log: A takes B's wheat", () => {
  const rig = twoFields();
  rig.a.ownOnly = false;
  cut(rig, rig.b, B_CELL);
  cut(rig, rig.a, A_CELL);
  rig.a.collect();
  const foreign = rig.a.pickLog.filter(p => p.from === "field:B" && p.key === "wheat").reduce((n, p) => n + p.n, 0);
  assert.ok(foreign > 0, `A took ${foreign} of B's wheat: ${JSON.stringify(rig.a.pickLog)}`);
});

test("a pickup with nobody's tag (the player, other crews) takes everything as before", () => {
  const rig = twoFields();
  rig.a.dropTag = null; rig.a.ownOnly = false;
  cut(rig, rig.b, B_CELL);
  assert.ok(rig.a.collect().length > 0);
  assert.equal(rig.a.pickLog.length, 0, "no log without a tag");
});

test("tallyPickups adds a log to a tally without mutating it", () => {
  const before = {"field:1,1": {wheat: 3}};
  const out = tallyPickups([{from: "field:1,1", key: "wheat", n: 2}, {from: "field:9,9", key: "wheat", n: 1}], before);
  assert.deepEqual(out, {"field:1,1": {wheat: 5}, "field:9,9": {wheat: 1}});
  assert.deepEqual(before, {"field:1,1": {wheat: 3}});
});
console.log(`farm_pickup: ${passed} tests passed`);

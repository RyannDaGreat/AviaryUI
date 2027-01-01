// A maker's errand (actor/making.js): the fletcher's arrows and the bowyer's bows through the player's own recipes (items.js), from a crate, at a workbench, back to a crate. Nothing is made
// from nothing: a crate that lacks an input stops the errand in words. No browser; a flat world with a crate and a workbench. Run: node tests/actor_make.mjs
import assert from "node:assert/strict";
import {World} from "../src/game/world.js";
import {ID} from "../src/game/blocks.js";
import {ITEM, items, recipes} from "../src/game/items.js";
import {Inventory, newStack, inventoryOver} from "../src/game/inventory.js";
import {DropList} from "../src/game/droplist.js";
import {CONTAINER_SLOTS} from "../src/game/blockwork.js";
import {Actor} from "../src/game/actor/actor.js";
import {Errand} from "../src/game/actor/errands.js";
import {planFetch, makeSteps} from "../src/game/actor/making.js";
import {standSpotFor} from "../src/game/frontier/world/actorwork.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
/** Seconds of one tick, and the longest a test errand may run. */
const DT = 0.1, MAX_SECONDS = 600;
/** Blocks per second of the stand-in walker (the body layer's own speed is not in this test). */
const WALKER_SPEED = 1.7;
const CRATE = {x: 2, y: 0, z: 0}, BENCH = {x: 10, y: 0, z: 3};

class ShopWorld {
  constructor() { Object.assign(this, {minY: -64, seed: "penguin", terrain: {age: {id: "frontier"}}, testBoxes: World.prototype.testBoxes}); }
  getBlock(x, y, z) {
    if (x === CRATE.x && y === CRATE.y && z === CRATE.z) return ID.crate;
    if (x === BENCH.x && y === BENCH.y && z === BENCH.z) return ID.workbench;
    return y < -1 ? ID.stone : y === -1 ? ID.grass : 0;
  }
  getLight() { return {sky: 15, block: 0}; }
}

const straightWalker = body => ({step(actor, to, dt) {
  const dx = to.x - body.x, dz = to.z - body.z, d = Math.hypot(dx, dz);
  if (d < 0.3) return {arrived: true, blocked: false};
  const k = Math.min(1, WALKER_SPEED * dt / d); body.x += dx * k; body.z += dz * k;
  return {arrived: false, blocked: false};
}, release() {}});

/** A shop: an actor with an empty pack, a crate holding `stock` ([item key, count]) and a workbench. */
function shop(stock) {
  const world = new ShopWorld(), drops = new DropList(), containers = new Map(), inv = new Inventory(), body = {x: 0.5, y: 0, z: 0.5, w: 0.6, h: 1.25};
  const slots = Array(CONTAINER_SLOTS).fill(null); stock.forEach(([key, n], i) => { slots[i] = newStack(ITEM[key], n); });
  containers.set(`${CRATE.x},${CRATE.y},${CRATE.z}`, slots);
  const realm = {world, drops, containers, bodies: () => [body], rng: () => 0.5};
  const actor = new Actor({realm, body, inventory: inv, name: "Fenn"});
  const near = cell => [{label: "walk to within reach", walk: a => standSpotFor(world, cell, a.feet)}];
  const crate = inventoryOver(slots);
  const everywhere = key => inv.count(key) + crate.count(key) + drops.list.filter(d => d.stack.id === ITEM[key]).reduce((s, d) => s + d.stack.n, 0);
  const run = steps => {
    const errand = new Errand(actor, steps, straightWalker(body));
    let t = 0;
    for (; t < MAX_SECONDS && !errand.over; t += DT) errand.update(DT);
    return {errand, seconds: t};
  };
  return {actor, inv, crate, near, everywhere, run};
}

test("planFetch: what the crate must give, what a hand recipe makes on the way, what is short", () => {
  const hands = recipes.filter(r => r.station === "hand");
  const bow = recipes.find(r => r.out === "hunting_bow");
  const plan = planFetch(bow, 1, () => 0, s => ({stick: 0, fiber: 3, "#plank": 4})[s] ?? 0, hands);
  assert.deepEqual(plan.short, []);
  assert.deepEqual(plan.prepare, [["stick", 1]], "3 sticks: one craft of the stick recipe (4 sticks from 2 planks)");
  const noFiber = planFetch(bow, 2, () => 0, s => ({stick: 6, fiber: 3, "#plank": 4})[s] ?? 0, hands);
  assert.deepEqual(noFiber.short, [["fiber", 3]], "two bows need 6 fiber; the crate has 3");
});

test("the fletcher: the player's arrow recipe, from the crate, at the bench, into the crate; the items are conserved and the time is the craft verb's", () => {
  const arrow = recipes.find(r => r.out === "rnd_arrow");
  assert.deepEqual(arrow.in.map(([s]) => s).sort(), ["fiber", "iron_ingot", "stick"], "the real recipe has no feather");
  const batches = 2, s = shop([["stick", 4], ["iron_ingot", 2], ["fiber", 2]]);
  const {errand, seconds} = s.run(makeSteps({out: "rnd_arrow", batches, crate: CRATE, bench: BENCH, recipes, near: s.near}));
  assert.equal(errand.failed, null, JSON.stringify(errand.failed));
  assert.equal(s.crate.count("rnd_arrow"), arrow.n * batches, "two batches of 8");
  for (const key of ["stick", "iron_ingot", "fiber"]) assert.equal(s.everywhere(key), 0, `${key} was used up, none left lying about`);
  assert.equal(errand.log.filter(l => l.verb === "craft").length, batches);
  assert.ok(seconds > batches * 4, "the crafts take time: " + seconds);
});

test("the bowyer: the player's bow recipe; the sticks are made from planks by hand on the way (the player's recipe); the leftover stays in the pack", () => {
  const s = shop([["oak_planks", 4], ["fiber", 3]]);
  const {errand} = s.run(makeSteps({out: "hunting_bow", batches: 1, crate: CRATE, bench: BENCH, recipes, near: s.near}));
  assert.equal(errand.failed, null, JSON.stringify(errand.failed));
  assert.equal(s.crate.count("hunting_bow"), 1);
  assert.equal(s.everywhere("oak_planks"), 1, "2 planks made 4 sticks, 1 plank went in the bow: 1 is left");
  assert.equal(s.inv.count("stick"), 1, "4 sticks made, 3 used: the spare is in the maker's pack");
  assert.equal(s.everywhere("fiber"), 0);
});

test("nothing from nothing: a crate without fiber stops the errand and says what is lacking and where it could come from", () => {
  const s = shop([["oak_planks", 4]]);
  const {errand} = s.run(makeSteps({out: "hunting_bow", batches: 1, crate: CRATE, bench: BENCH, recipes, near: s.near, sources: {fiber: "cut from tall grass or reeds; no villager does it yet"}}));
  assert.ok(errand.failed && /lacks 3 fiber \(cut from tall grass/.test(errand.failed.why), JSON.stringify(errand.failed));
  assert.equal(s.crate.count("hunting_bow"), 0);
  assert.equal(s.everywhere("oak_planks"), 4, "nothing was taken or made");
});

console.log(`${passed} tests passed`);

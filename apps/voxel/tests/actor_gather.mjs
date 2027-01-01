// The gatherer's errand (actor/gather.js): walk to wild plant blocks of the wanted kinds, break each with the player's verb, pick up what it dropped, carry the goods to a crate. General over what
// is gathered (fiber from tall grass and reeds here; berries or flowers are the same errand with other block keys). No browser; a flat world with plants, a crate. Run: node tests/actor_gather.mjs
import assert from "node:assert/strict";
import {World} from "../src/game/world.js";
import {ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {Inventory, newStack, inventoryOver} from "../src/game/inventory.js";
import {DropList} from "../src/game/droplist.js";
import {Sim} from "../src/game/sim.js";
import {CONTAINER_SLOTS} from "../src/game/blockwork.js";
import {Actor} from "../src/game/actor/actor.js";
import {Errand} from "../src/game/actor/errands.js";
import {forageSteps, cellKey} from "../src/game/actor/gather.js";
import {standSpotFor} from "../src/game/frontier/world/actorwork.js";
import {forageIds, findForage} from "../src/game/frontier/world/forage.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const DT = 0.1, MAX_SECONDS = 900;
/** Blocks per second of the stand-in walker (the body layer's own speed is not in this test). */
const WALKER_SPEED = 1.7;
const CRATE = {x: 2, y: 0, z: 0}, SEARCH_RADIUS = 16;

/** A flat world with a crate and plants (block id by cell key). */
class MeadowWorld {
  constructor(plants) { Object.assign(this, {minY: -64, seed: "penguin", terrain: {age: {id: "frontier"}}, testBoxes: World.prototype.testBoxes, plants, broken: new Set()}); }
  getBlock(x, y, z) {
    if (x === CRATE.x && y === CRATE.y && z === CRATE.z) return ID.crate;
    const plant = this.plants.get(`${x},${y},${z}`);
    if (plant !== undefined && !this.broken.has(`${x},${y},${z}`)) return plant;
    return y < -1 ? ID.stone : y === -1 ? ID.grass : 0;
  }
  setBlock(x, y, z, id) { const old = this.getBlock(x, y, z); if (id === 0) this.broken.add(`${x},${y},${z}`); return old; }
  getLight() { return {sky: 15, block: 0}; }
}

const straightWalker = body => ({step(actor, to, dt) {
  const dx = to.x - body.x, dz = to.z - body.z, d = Math.hypot(dx, dz);
  if (d < 0.3) return {arrived: true, blocked: false};
  const k = Math.min(1, WALKER_SPEED * dt / d); body.x += dx * k; body.z += dz * k;
  return {arrived: false, blocked: false};
}, release() {}});

/** A meadow of `count` plants of `id` in a ring pattern 4 to 12 blocks from the origin, a gatherer, a crate. `roll` is the dice the drops use. */
function meadow({count, id = ID.reed, roll = () => 0.5}) {
  const plants = new Map(); for (let i = 0; i < count; i++) { const a = i * 2.4, r = 4 + (i * 7) % 9; plants.set(`${Math.round(Math.cos(a) * r) + 10},0,${Math.round(Math.sin(a) * r)}`, id); }
  const world = new MeadowWorld(plants), drops = new DropList(), containers = new Map(), inv = new Inventory(), body = {x: 0.5, y: 0, z: 0.5, w: 0.6, h: 1.25};
  const spawned = {};
  const spawn = drops.spawn.bind(drops); drops.spawn = (stack, ...rest) => { spawned[stack.id] = (spawned[stack.id] ?? 0) + stack.n; return spawn(stack, ...rest); };
  const slots = Array(CONTAINER_SLOTS).fill(null); containers.set(`${CRATE.x},${CRATE.y},${CRATE.z}`, slots);
  const sim = new Sim(world, {onBreak() {}, sound() {}, quench() {}}), realm = {world, sim, drops, containers, bodies: () => [body], rng: roll};
  const actor = new Actor({realm, body, inventory: inv, name: "Wren"});
  const ids = forageIds(["tallgrass", "reed"]);
  const tools = {find: (a, tried) => findForage((x, y, z) => world.getBlock(x, y, z), a.body, ids, SEARCH_RADIUS, tried), near: cell => [{label: "walk to within reach", walk: a => standSpotFor(world, cell, a.feet)}], onto: cell => [{label: "walk onto", walk: () => ({x: cell.x + 0.5, y: cell.y, z: cell.z + 0.5})}]};
  const run = steps => {
    const errand = new Errand(actor, steps, straightWalker(body));
    let t = 0;
    const old = Math.random; Math.random = roll; // the dice of the drops
    try { for (; t < MAX_SECONDS && !errand.over; t += DT) { drops.age(DT); sim.update(DT); errand.update(DT); } } finally { Math.random = old; }
    return {errand, seconds: t};
  };
  return {world, drops, inv, crate: inventoryOver(slots), spawned, tools, run, actor, plants};
}

test("findForage: the nearest wanted block not tried yet; none when none stands", () => {
  const ids = new Set([7]), get = (x, y, z) => (y === 0 && ((x === 3 && z === 0) || (x === 9 && z === 0)) ? 7 : 0), from = {x: 0.5, y: 0, z: 0.5};
  assert.deepEqual(findForage(get, from, ids, 12, new Set()), {x: 3, y: 0, z: 0});
  assert.deepEqual(findForage(get, from, ids, 12, new Set([cellKey({x: 3, y: 0, z: 0})])), {x: 9, y: 0, z: 0});
  assert.equal(findForage(get, from, ids, 5, new Set([cellKey({x: 3, y: 0, z: 0})])), null, "the other is beyond the radius");
  assert.throws(() => forageIds(["no_such_plant"]), /no block no_such_plant/);
});

test("the gatherer: cuts reeds with the player's break verb, picks up the fiber they drop, carries it to the crate; every fiber that dropped is in the crate", () => {
  const TARGET = 6, m = meadow({count: 10}), start = m.inv.count("fiber");
  const {errand, seconds} = m.run(forageSteps({goods: "fiber", target: TARGET, crate: CRATE, ...m.tools, what: "tall grass or reed"}));
  assert.equal(errand.failed, null, JSON.stringify(errand.failed));
  const made = m.spawned[ITEM.fiber] ?? 0;
  assert.ok(made >= TARGET, "enough fiber dropped: " + made);
  assert.equal(m.crate.count("fiber") + m.inv.count("fiber") + m.drops.list.filter(d => d.stack.id === ITEM.fiber).reduce((s, d) => s + d.stack.n, 0), made, "fiber conserved: crate + pack + ground = all that dropped");
  assert.ok(m.crate.count("fiber") >= TARGET);
  assert.ok(seconds > 10, "walking and cutting take time: " + seconds);
});

test("a plant that gives nothing (tall grass drops fiber 35 times in 100) is cut and counted; with every plant cut and no fiber the errand says so", () => {
  const NEVER = () => 0.99, m = meadow({count: 6, id: ID.tallgrass, roll: NEVER});
  const {errand} = m.run(forageSteps({goods: "fiber", target: 3, crate: CRATE, ...m.tools, what: "tall grass"}));
  assert.ok(errand.failed && /cut 6 tall grass and got no fiber/.test(errand.failed.why), JSON.stringify(errand.failed));
  assert.equal(m.crate.count("fiber"), 0);
});

test("no plant within sight: the errand stops in words", () => {
  const m = meadow({count: 0}), {errand} = m.run(forageSteps({goods: "fiber", target: 3, crate: CRATE, ...m.tools, what: "tall grass or reed"}));
  assert.ok(errand.failed && /found no tall grass or reed to cut/.test(errand.failed.why), JSON.stringify(errand.failed));
});

console.log(`${passed} tests passed`);

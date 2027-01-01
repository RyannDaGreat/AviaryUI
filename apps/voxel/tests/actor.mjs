// The actor layer (game/actor): a villager does what a player does, with the player's own functions. Each verb is run twice on two copies of a small world,
// once through the player's path (interact.js, gaps/handtools, gaps/larder, inventory.js on a stand-in game) and once through the Actor; the blocks, the pack, the
// drops and the simulation's queue must be equal. Then the refusals, the clock, and one crop from seed to chest. No browser. Run: node tests/actor.mjs
import assert from "node:assert/strict";
import {blocks, ID} from "../src/game/blocks.js";
import {items, ITEM, recipes} from "../src/game/items.js";
import "../src/game/summon/register.js"; // the last items (the Frontier coins) are registered there
import {Sim} from "../src/game/sim.js";
import {Inventory, inventoryOver} from "../src/game/inventory.js";
import {DropList, throwOf, PICKUP_DELAY} from "../src/game/droplist.js";
import {Interact} from "../src/game/interact.js";
import {HandTools} from "../src/game/gaps/handtools/runtime.js";
import {Larder} from "../src/game/gaps/larder/runtime.js";
import {dropsOfBlock, spillSlots, stationsNear, CONTAINER_SLOTS} from "../src/game/blockwork.js";
import {newStack} from "../src/game/inventory.js";
import {FLIGHT_SECONDS, waitSeconds} from "../src/game/gaps/fishing/rules.js";
import {Actor, ActorRefusal, REEL_REACTION, CRAFT_SECONDS, ORE_SENSE, oreOdds} from "../src/game/actor/actor.js";
import {eyeOf, blockedBetween, nearestPoint} from "../src/game/actor/reach.js";
import {moveItems, takeStacks} from "../src/game/actor/carry.js";
import {stallOffers, NOBODY} from "../src/game/actor/stall.js";
import {buyerProblem, sellerProblem} from "../src/game/exchange.js";
import {COINS, copperValue} from "../src/game/frontier/coins.js";
import {personName} from "../src/game/actor/actor.js";
import {skillSeconds, actSeconds, setSkillLaw, skillLaw, skillOfUnits} from "../src/game/actor/skilltime.js";
import fs from "node:fs";
import {castFrame, CastShows} from "../src/game/actor/castshow.js";
import {Felling} from "../src/game/nature/fellrun.js";
import {Errand, cropSteps, walkPatience, fellSteps, dropCellNear, fellWhy, madeSince} from "../src/game/actor/errands.js";
import {MultiBlocks} from "../src/game/multiblock/manager.js";
import {KINDS} from "../src/game/multiblock/define.js";
import {doorsOfGame} from "../src/game/actor/doors.js";
import {bareSoilNear, standSpotFor, bodyWalker} from "../src/game/frontier/world/actorwork.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

/** Seconds of one frame of the player's mining loop. */
const DT = 0.05;
/** A stand-in for every part of the game the player's code touches and the test does not care about: any property is a function that does nothing. */
const noop = new Proxy(() => undefined, {get: () => noop, apply: () => undefined});
const withRoll = (value, fn) => { const old = Math.random; Math.random = () => value; try { return fn(); } finally { Math.random = old; } };
/** Rolls that take the drop branches of a block: everything drops (low), the middle, almost nothing (high). */
const ROLLS = [0.02, 0.5, 0.99];

/** A world on a Map: dirt at y <= 0, air above, until set. The real Sim runs on it. */
function fakeWorld() {
  const cells = new Map();
  const w = {
    cells, minY: -64,
    getBlock: (x, y, z) => cells.get(`${x},${y},${z}`) ?? (y <= 0 ? ID.dirt : 0),
    setBlock: (x, y, z, id) => { const old = w.getBlock(x, y, z); cells.set(`${x},${y},${z}`, id); return old; },
    getLight: () => ({sky: 15, block: 0}),
  };
  return w;
}

/** One copy of the small world: world, sim, drops, a pack, a body and an Actor on them, and the stand-in game the player's code runs on. */
function rig({cells = [], pack = [], feet = [0.5, 1, 0.5], yaw = 0, skills = {}} = {}) {
  const world = fakeWorld(), sim = new Sim(world, {onBreak() {}, sound() {}, quench() {}}), drops = new DropList(), containers = new Map(), inv = new Inventory();
  for (const [x, y, z, id] of cells) world.cells.set(`${x},${y},${z}`, id);
  pack.forEach(([key, n = 1], i) => { inv.slots[i] = newStack(ITEM[key], n); });
  const body = {x: feet[0], y: feet[1], z: feet[2], w: 0.6, h: 1.25};
  const realm = {world, sim, drops, containers, bodies: () => [body], rng: () => Math.random()};
  const actor = new Actor({realm, body, inventory: inv, yaw, skills});
  const said = [];
  const g = new Proxy({
    world, sim, drops, containers, inventory: inv, said, zips: [], mobs: {list: []},
    player: {mode: "survival", yaw, body, sneaking: false, exhaust() {}},
    mb: {trueId: (x, y, z) => world.getBlock(x, y, z)},
    say: t => said.push(t),
    drop(key, n, x, y, z) { drops.spawn(newStack(ITEM[key], n), [x, y, z]); },
    // the game's own dropBlock and spillCrate (game.js) are these lines over the shared functions; game.js cannot load in node
    dropBlock(x, y, z, id, harvest = true) { for (const d of dropsOfBlock(blocks[id], harvest, Math.random)) this.drop(d.key, d.n, x + 0.5, y + d.dy, z + 0.5); },
    spillCrate(x, y, z) { const key = `${x},${y},${z}`; spillSlots(drops, containers.get(key) ?? Array(CONTAINER_SLOTS).fill(null), x, y, z); containers.set(key, Array(CONTAINER_SLOTS).fill(null)); },
  }, {get: (t, k) => k in t ? t[k] : noop});
  g.interact = new Interact(g); // the hoe wears through it (handtools/runtime.js)
  return {world, sim, drops, containers, inv, body, actor, g, said, interact: g.interact, handTools: new HandTools(g), larder: new Larder(g)};
}

/** Everything a verb can change, as plain data to compare: cells, pack, drops, chests, and the simulation's queue. */
function snapshot(r) {
  const sorted = m => [...m.entries()].sort(([a], [b]) => a < b ? -1 : 1);
  return JSON.stringify({
    cells: sorted(r.world.cells), pack: r.inv.slots, selected: r.inv.selected, drops: r.drops.list.map(d => [d.stack, d.body.x, d.body.y, d.body.z]),
    containers: sorted(r.containers), queue: sorted(r.sim.scheduled),
  });
}

const hitAt = (r, x, y, z, [nx, ny, nz] = [0, 1, 0]) => ({x, y, z, id: r.world.getBlock(x, y, z), nx, ny, nz, t: 1});
const heldOf = r => items[r.inv.held.id];

/** The player mines the cell until it breaks; returns the seconds (frames of DT). */
function playerBreaks(r, cell) {
  const before = r.world.getBlock(cell.x, cell.y, cell.z);
  r.interact.target = hitAt(r, cell.x, cell.y, cell.z);
  let frames = 0;
  while (r.world.getBlock(cell.x, cell.y, cell.z) === before && frames < 100000) { r.interact.attackOrMine(DT, r.interact.held); frames++; }
  assert.ok(frames < 100000, "the player broke it");
  return frames * DT;
}

test("breaking a block: the actor's world, pack, drops and queue equal the player's, and it takes the player's time", () => {
  const cases = [
    ["dirt by hand", [[2, 1, 0, ID.dirt]], []],
    ["stone with a copper pickaxe", [[2, 1, 0, ID.stone]], [["copper_pickaxe"]]],
    ["iron ore with a wooden pickaxe (too weak: no drop)", [[2, 1, 0, ID.iron_ore]], [["wood_pickaxe"]]],
    ["iron ore with a copper pickaxe", [[2, 1, 0, ID.iron_ore]], [["copper_pickaxe"]]],
    ["a log with a hatchet", [[2, 1, 0, ID.oak_log]], [["copper_hatchet"]]],
    ["oak leaves by hand", [[2, 1, 0, ID.oak_leaves]], []],
    ["a ripe wheat crop", [[2, 0, 0, ID.tilled], [2, 1, 0, ID.crop_wheat]], []],
    ["a waterlogged slab leaves water", [[2, 1, 0, ID["oak_planks_slab~wet"]]], []],
  ];
  for (const roll of ROLLS) for (const [label, cells, pack] of cases) {
    const a = rig({cells, pack}), b = rig({cells, pack}), cell = {x: 2, y: 1, z: 0};
    const seconds = withRoll(roll, () => playerBreaks(a, cell));
    const done = withRoll(roll, () => b.actor.runNow(b.actor.breakJob(cell)));
    assert.equal(snapshot(b), snapshot(a), `${label} (roll ${roll})`);
    assert.ok(Math.abs(done.seconds - seconds) <= DT + 1e-9, `${label}: actor ${done.seconds} s, player ${seconds} s`);
  }
});

test("breaking a chest throws its contents out as drops, as the player's does", () => {
  const key = "2,1,0", fill = r => r.containers.set(key, [{id: ITEM.stone, n: 5}, ...Array(CONTAINER_SLOTS - 1).fill(null)]);
  const a = rig({cells: [[2, 1, 0, ID.crate]]}), b = rig({cells: [[2, 1, 0, ID.crate]]});
  fill(a); fill(b);
  withRoll(0.5, () => playerBreaks(a, {x: 2, y: 1, z: 0}));
  withRoll(0.5, () => b.actor.runNow(b.actor.breakJob({x: 2, y: 1, z: 0})));
  assert.equal(snapshot(b), snapshot(a));
  assert.ok(b.drops.list.some(d => d.stack.id === ITEM.stone && d.stack.n === 5), "the five stones lie there");
});

test("a broken tool wears, and breaks, as the player's does", () => {
  const a = rig({cells: [[2, 1, 0, ID.stone]], pack: [["wood_pickaxe"]]}), b = rig({cells: [[2, 1, 0, ID.stone]], pack: [["wood_pickaxe"]]});
  a.inv.slots[0].dur = 1; b.inv.slots[0].dur = 1;
  withRoll(0.5, () => playerBreaks(a, {x: 2, y: 1, z: 0}));
  withRoll(0.5, () => b.actor.runNow(b.actor.breakJob({x: 2, y: 1, z: 0})));
  assert.equal(b.inv.slots[0], null, "it broke");
  assert.equal(snapshot(b), snapshot(a));
});

/** The player places the held block against the face `hit`. */
function playerPlaces(r, hit) { r.interact.target = hit; r.interact.place(heldOf(r)); }

test("placing a block: the same cell, block, pack and queue as the player's, for floors, walls, torches, ladders and water", () => {
  const WALL = [[3, 3, 0, ID.stone]];
  const cases = [
    ["stone on the ground", [], "stone", {x: 2, y: 1, z: 0}, hitAt, [2, 0, 0, [0, 1, 0]], 0],
    ["a torch on the ground", [], "torch", {x: 2, y: 1, z: 0}, hitAt, [2, 0, 0, [0, 1, 0]], 0],
    ["a torch on a wall (nothing under it)", WALL, "torch", {x: 2, y: 3, z: 0}, hitAt, [3, 3, 0, [-1, 0, 0]], 0],
    ["a ladder on a wall", WALL, "ladder", {x: 2, y: 3, z: 0}, hitAt, [3, 3, 0, [-1, 0, 0]], 0],
    ["a plank slab, looking another way", [], "oak_planks_slab", {x: 2, y: 1, z: 0}, hitAt, [2, 0, 0, [0, 1, 0]], Math.PI / 2],
    ["a chest", [], "crate", {x: 2, y: 1, z: 0}, hitAt, [2, 0, 0, [0, 1, 0]], 0],
    ["a plank into grass", [[2, 1, 0, ID.tallgrass]], "oak_planks", {x: 2, y: 1, z: 0}, hitAt, [2, 1, 0, [0, 1, 0]], 0],
  ];
  for (const [label, cells, key, cell, , [hx, hy, hz, normal], yaw] of cases) {
    const pack = [[key, 3]], a = rig({cells, pack, yaw}), b = rig({cells, pack, yaw});
    playerPlaces(a, hitAt(a, hx, hy, hz, normal));
    const done = b.actor.runNow(b.actor.placeJob(cell));
    assert.equal(snapshot(b), snapshot(a), label);
    assert.equal(b.inv.slots[0].n, 2, `${label}: one left the pack`);
    assert.ok(done.seconds > 0);
  }
});

test("a block with nothing to stand on is taken back, with the player's words", () => {
  const a = rig({cells: [], pack: [["torch", 2]]}), b = rig({cells: [], pack: [["torch", 2]]});
  playerPlaces(a, hitAt(a, 2, 0, 0, [0, -1, 0])); // a torch under the floor: no face
  assert.ok(a.said.length > 0 && b.world.getBlock(2, 1, 0) === 0);
  assert.throws(() => b.actor.placeJob({x: 2, y: 3, z: 0}), ActorRefusal, "floating in air: nothing to place against");
});

test("tilling, planting and watering equal the player's hoe, seed and watering can", () => {
  const field = [[2, 0, 0, ID.tilled]];
  const scenes = [
    ["a hoe on dirt", [], [["copper_hoe"]], {x: 2, y: 0, z: 0}, a => a.handTools.use(hitAt(a, 2, 0, 0), heldOf(a))],
    ["seeds on tilled soil", field, [["wheat_seeds", 4]], {x: 2, y: 0, z: 0}, a => a.larder.use(hitAt(a, 2, 0, 0), heldOf(a))],
    ["a carrot on wet soil", [[2, 0, 0, ID.tilled_wet]], [["carrot", 2]], {x: 2, y: 0, z: 0}, a => a.larder.use(hitAt(a, 2, 0, 0), heldOf(a))],
    ["the can on a growing crop", [...field, [2, 1, 0, ID.crop_wheat_sprout], [3, 0, 0, ID.tilled]], [["watering_can"]], {x: 2, y: 1, z: 0}, a => a.larder.use(hitAt(a, 2, 1, 0), heldOf(a))],
  ];
  for (const roll of ROLLS) for (const [label, cells, pack, cell, player] of scenes) {
    const a = rig({cells, pack}), b = rig({cells, pack});
    withRoll(roll, () => player(a));
    withRoll(roll, () => b.actor.runNow(b.actor.useJob(cell)));
    assert.equal(snapshot(b), snapshot(a), `${label} (roll ${roll})`);
  }
});

test("planting an acorn equals the player's: the sapling above the soil, one acorn gone; stone refuses", () => {
  const cells = [[2, 0, 0, ID.grass]], pack = [["acorn", 3]], a = rig({cells, pack}), b = rig({cells, pack});
  a.interact.target = hitAt(a, 2, 0, 0, [0, 1, 0]);
  withRoll(0.5, () => a.interact.plantSeedling(heldOf(a)));
  withRoll(0.5, () => b.actor.runNow(b.actor.plantJob({x: 2, y: 0, z: 0}, "acorn")));
  assert.equal(snapshot(b), snapshot(a));
  assert.equal(b.world.getBlock(2, 1, 0), ID.sapling_oak);
  assert.equal(b.inv.count("acorn"), 2);
  const c = rig({cells: [[2, 0, 0, ID.stone]], pack});
  assert.throws(() => c.actor.runNow(c.actor.plantJob({x: 2, y: 0, z: 0}, "acorn")), ActorRefusal);
});

test("a hoe cannot till stone, a seed needs crop soil, and a covered patch cannot be seen: the actor refuses where the player's click does nothing", () => {
  const r = rig({cells: [[2, 1, 0, ID.stone], [3, 1, 1, ID.stone]], pack: [["copper_hoe"], ["wheat_seeds", 2]]});
  assert.throws(() => r.actor.runNow(r.actor.useJob({x: 2, y: 1, z: 0}, "copper_hoe")), /cannot be tilled/);
  assert.throws(() => r.actor.runNow(r.actor.useJob({x: 1, y: 0, z: 0}, "wheat_seeds")), /needs crop soil/);
  assert.throws(() => r.actor.runNow(r.actor.useJob({x: 3, y: 0, z: 1}, "copper_hoe")), /cannot be tilled|cannot see/, "a roof over the dirt");
  assert.equal(r.inv.slots[0].dur, items[ITEM.copper_hoe].dur, "a hoe that tilled nothing does not wear");
});

test("every verb refuses loudly: out of reach, out of sight, nothing there, no ingredients, no station, busy", () => {
  const r = rig({cells: [[9, 1, 0, ID.stone], [2, 1, 0, ID.stone], [2, 2, 0, ID.stone], [3, 1, 0, ID.stone]], pack: [["copper_pickaxe"]]});
  assert.throws(() => r.actor.breakJob({x: 9, y: 1, z: 0}), /cannot reach/);
  assert.throws(() => r.actor.breakJob({x: 3, y: 1, z: 0}), /cannot see/, "the stone at 2 is in the way");
  assert.throws(() => r.actor.breakJob({x: 1, y: 1, z: 1}), /nothing to break/);
  r.world.cells.set("1,1,1", ID.bedrock);
  assert.throws(() => r.actor.breakJob({x: 1, y: 1, z: 1}), /cannot be broken/);
  assert.throws(() => r.actor.craftJob("workbench"), /needs 4 #plank/);
  assert.throws(() => r.actor.hold("gold_sword"), /has no/);
  assert.throws(() => r.actor.eatJob(), /not food/);
  r.actor.begin(r.actor.breakJob({x: 2, y: 1, z: 0}));
  assert.throws(() => r.actor.begin(r.actor.breakJob({x: 2, y: 1, z: 0})), /busy/);
  assert.equal(r.actor.update(0.01), null, "not done yet");
  assert.equal(r.world.getBlock(2, 1, 0), ID.stone, "and the block is still there while it works");
  assert.equal(r.actor.update(100).verb, "break");
  assert.equal(r.world.getBlock(2, 1, 0), 0);
});

test("a block taken while the actor was working is a refusal, not a ghost", () => {
  const r = rig({cells: [[2, 1, 0, ID.stone]], pack: [["copper_pickaxe"]]});
  r.actor.begin(r.actor.breakJob({x: 2, y: 1, z: 0}));
  r.world.cells.set("2,1,0", 0);
  assert.throws(() => r.actor.update(100), /nothing to break/);
});

test("a job begun outside an errand that finishes under it is a fault that says whose job it was (not a TypeError on a missing step)", () => {
  const r = rig({cells: [[2, 1, 0, ID.stone]], pack: [["copper_pickaxe"]]});
  const errand = new Errand(r.actor, [{label: "walk away", job: a => a.breakJob({x: 2, y: 1, z: 0})}]);
  errand.entry = {person: {name: "Wren Tanner", job: "miner"}};
  r.actor.begin(r.actor.breakJob({x: 2, y: 1, z: 0})); // begun from outside: the errand is still at step 0
  assert.throws(() => errand.update(100), new Error('errand "walk away" at step 0 (Wren Tanner, miner): the actor finished a job (verb break) that this errand did not begin'));
});

test("picking up: only drops within the player's radius and old enough, the rest of a full pack stays on the ground", () => {
  const r = rig();
  r.inv.slots.fill(null);
  r.inv.slots.forEach((_, i) => { r.inv.slots[i] = {id: ITEM.stone, n: i === 3 ? 62 : 64}; }); // room for two more stone and nothing else
  r.drops.spawn(newStack(ITEM.stone, 5), [0.5, 1.4, 0.5]);
  r.drops.spawn(newStack(ITEM.coal, 2), [9, 1.4, 9]);
  assert.throws(() => r.actor.collect(), /nothing to pick up/, "just dropped: not yet");
  r.drops.age(1);
  assert.deepEqual(r.actor.collect(), [{id: ITEM.stone, n: 2}]);
  assert.equal(r.drops.list.find(d => d.stack.id === ITEM.stone).stack.n, 3, "what did not fit stays on the ground");
  assert.equal(r.drops.list.length, 2, "and the coal, too far away, is still there");
  assert.throws(() => r.actor.collect(), /nothing to pick up/, "a full pack takes no more");
});

test("crafting: ingredients and station as the player's, a recipe at a bench needs the bench in reach", () => {
  const logs = rig({pack: [["oak_log", 2]]}), twin = rig({pack: [["oak_log", 2]]});
  const done = logs.actor.runNow(logs.actor.craftJob("oak_planks"));
  const recipe = recipes.find(x => x.out === "oak_planks");
  twin.inv.craft(recipe);
  assert.deepEqual(logs.inv.slots, twin.inv.slots, "the very same pack as Inventory.craft");
  assert.equal(done.seconds, CRAFT_SECONDS);
  const skilled = rig({pack: [["oak_log", 2]], skills: {craft: 100}});
  assert.equal(skilled.actor.runNow(skilled.actor.craftJob("oak_planks")).seconds, CRAFT_SECONDS, "the skill-time law is off: skill changes nothing (tested below)");
  const noBench = rig({pack: [["stick", 7]]});
  assert.throws(() => noBench.actor.craftJob("ladder"), /needs a bench station/);
  assert.throws(() => noBench.actor.craftJob("oak_planks"), /needs 1 oak_log, has 0/);
  assert.throws(() => noBench.actor.craftJob("copper_ore"), /there is no recipe/);
});

test("crafting into a full pack: a told pack (inv.tap) refuses a craft whose product would not fit (kernel16: the pack desk lost the product and added up the inputs of 22 crafts); an untold pack drops it at the feet as the player's does", () => {
  const full = () => { const r = rig({pack: [["oak_log", 2]]}); r.inv.slots.forEach((s, i) => { if (i > 0) r.inv.slots[i] = newStack(ITEM.stone, 64); }); return r; };
  const told = full(); told.inv.tap = () => {};
  assert.throws(() => told.actor.craftJob("oak_planks"), /no room in the pack/);
  assert.equal(told.inv.count("oak_log"), 2, "nothing was taken");
  const plain = full(), done = plain.actor.runNow(plain.actor.craftJob("oak_planks"));
  assert.deepEqual(done.result, {out: "oak_planks", n: 4}, "an untold pack crafts as before");
  const frees = rig({pack: [["oak_log", 1]]}); frees.inv.tap = () => {};
  assert.deepEqual(frees.actor.runNow(frees.actor.craftJob("oak_planks")).result, {out: "oak_planks", n: 4}, "the log's own slot takes the product");
});

test("a hoe is made at a bench from a head and two sticks, as the recipe says", () => {
  const recipe = recipes.find(x => x.out === "wood_hoe");
  const [[headSpec, headN]] = recipe.in;
  const needs = recipe.station;
  const bare = rig({pack: [["oak_planks", 6], ["stick", 4]]}), withStation = rig({cells: [[1, 1, 1, ID.workbench], [4, 1, 4, ID.kiln]], pack: [["oak_planks", 6], ["stick", 4]]});
  if (needs !== "hand") assert.throws(() => bare.actor.craftJob("wood_hoe"), /station/);
  const made = withStation.actor.runNow(withStation.actor.craftJob("wood_hoe"));
  assert.deepEqual(made.result, {out: "wood_hoe", n: 1});
  assert.equal(withStation.inv.count(headSpec), 6 - headN);
  assert.equal(withStation.inv.count("wood_hoe"), 1);
  assert.equal(withStation.inv.slots.find(s => s && s.id === ITEM.wood_hoe).dur, items[ITEM.wood_hoe].dur, "a new tool is whole");
});

test("smelting: a kiln turns an ore lump and coal into an ingot; no kiln, no ingot", () => {
  const pack = [["copper_lump", 2], ["coal", 2]];
  assert.throws(() => rig({pack}).actor.smeltJob("copper_ingot"), /needs a kiln/);
  const r = rig({cells: [[2, 1, 0, ID.kiln]], pack});
  r.actor.runNow(r.actor.smeltJob("copper_ingot"));
  assert.equal(r.inv.count("copper_ingot"), 1);
  assert.equal(r.inv.count("copper_lump"), 1);
  assert.throws(() => r.actor.smeltJob("stone"), /no kiln or forge makes/);
  assert.deepEqual([...stationsNear(r.world.getBlock, r.actor.feet)], ["kiln"]);
});

test("a chest: take and put move real stacks (with their wear) between the pack and its 27 slots", () => {
  const r = rig({cells: [[2, 1, 0, ID.crate]], pack: [["copper_pickaxe"], ["stone", 30]]});
  r.actor.runNow(r.actor.putJob({x: 2, y: 1, z: 0}, "stone", 20));
  assert.equal(r.inv.count("stone"), 10);
  const chest = inventoryOver(r.containers.get("2,1,0"));
  assert.equal(chest.count("stone"), 20);
  r.actor.runNow(r.actor.putJob({x: 2, y: 1, z: 0}, "copper_pickaxe", 1));
  r.inv.slots[0] = null;
  r.actor.runNow(r.actor.takeJob({x: 2, y: 1, z: 0}, "copper_pickaxe", 1));
  assert.equal(r.inv.slots.find(s => s && s.id === ITEM.copper_pickaxe).dur, items[ITEM.copper_pickaxe].dur);
  assert.throws(() => r.actor.takeJob({x: 2, y: 1, z: 0}, "iron_ingot", 1), /no iron_ingot to take/);
  assert.throws(() => r.actor.takeJob({x: 0, y: 0, z: 0}, "stone", 1), /not a container/);
});

test("a stack of moveItems stops at a full receiver and keeps what is left", () => {
  const from = inventoryOver([{id: ITEM.stone, n: 64}, {id: ITEM.stone, n: 64}]), to = inventoryOver([{id: ITEM.stone, n: 60}]);
  assert.equal(moveItems(from, to, "stone", 100), 4, "only the top-up fits");
  assert.equal(from.slots[0].n, 60);
});

test("eating: a food item fills the bar by its points, is used up, and a full bar refuses", () => {
  const r = rig({pack: [["berries", 2]]});
  r.actor.hunger = 10;
  const {result} = r.actor.runNow(r.actor.eatJob());
  assert.equal(result.fed, items[ITEM.berries].hunger);
  assert.equal(r.actor.hunger, 10 + items[ITEM.berries].hunger);
  assert.equal(r.inv.held.n, 1);
  r.actor.hunger = 20;
  assert.throws(() => r.actor.eatJob(), /not hungry/);
});

test("reach rules: the eye, the nearest point, and a line of sight blocked by a solid or unloaded cell", () => {
  assert.deepEqual(eyeOf({x: 1, y: 40, z: 2}), [1, 41, 2]);
  assert.deepEqual(nearestPoint({x: 0, y: 0, z: 0}, [3, 0.5, 0.5]), [1, 0.5, 0.5]);
  const solid = (x, y, z) => x === 1 && y === 0 ? ID.stone : 0;
  assert.equal(blockedBetween(solid, [0.5, 0.5, 0.5], [2.5, 0.5, 0.5]), true);
  assert.equal(blockedBetween(solid, [0.5, 0.5, 0.5], [2.5, 0.5, 0.5], [{x: 1, y: 0, z: 0}]), false);
  assert.equal(blockedBetween(() => -1, [0.5, 0.5, 0.5], [3.5, 0.5, 0.5]), true, "unloaded counts as solid");
});

test("the ore sense is slight and never makes a probability over 1", () => {
  assert.ok(Math.abs(oreOdds(0.1) - 0.1 * (1 + ORE_SENSE)) < 1e-12);
  assert.equal(oreOdds(0.95), 1);
});

test("a crop from seed to chest the player's way: hoe, seed, water, growth by the game's rule, harvest, pick up, put in the chest", () => {
  // a ditch of water beside the field wets it (fields/rules.js: water within 4 blocks on the soil's layer)
  const r = rig({cells: [[1, 1, 3, ID.crate], [1, 0, 3, ID.stone], [6, 0, 0, ID.water_8]], pack: [["copper_hoe"], ["wheat_seeds", 3]], feet: [1.5, 1, 1.5]});
  const soil = {x: 2, y: 0, z: 1}, up = {x: 2, y: 1, z: 1};
  r.actor.runNow(r.actor.useJob(soil, "copper_hoe"));
  assert.equal(r.world.getBlock(2, 0, 1), ID.tilled);
  r.actor.runNow(r.actor.useJob(soil, "wheat_seeds"));
  assert.equal(r.world.getBlock(2, 1, 1), ID.crop_wheat_sprout);
  assert.equal(r.inv.count("wheat_seeds"), 2);
  assert.equal(r.sim.soilKeyUnder(2, 1, 1), "tilled_wet", "the ditch reaches it: the game's rule halves the growth time");
  for (let t = 0; t < 120 && r.world.getBlock(2, 1, 1) !== ID.crop_wheat; t += 0.05) r.sim.update(0.05);
  assert.equal(r.world.getBlock(2, 1, 1), ID.crop_wheat, "ripe within two wet stages (60 s of game time)");
  withRoll(0.5, () => r.actor.runNow(r.actor.breakJob(up)));
  assert.equal(r.world.getBlock(2, 1, 1), 0);
  assert.ok(r.drops.list.length > 0, "the wheat lies in the field: it is a real drop");
  assert.equal(r.inv.count("wheat"), 0, "not in the pack until picked up");
  r.body.x = 2.5; r.body.z = 1.5; r.drops.age(1);
  r.actor.collect();
  const wheat = r.inv.count("wheat");
  assert.ok(wheat >= 1, `picked up ${wheat} wheat`);
  r.actor.runNow(r.actor.putJob({x: 1, y: 1, z: 3}, "wheat", wheat));
  assert.equal(inventoryOver(r.containers.get("1,1,3")).count("wheat"), wheat);
  assert.equal(r.inv.count("wheat"), 0);
});

test("one block of a wall, the player's way: the actor places it from its pack, then breaks it and gets the item back to pick up", () => {
  const r = rig({cells: [[3, 1, 0, ID.stone]], pack: [["stone", 5], ["copper_pickaxe"]]});
  r.actor.runNow(r.actor.placeJob({x: 3, y: 2, z: 0}, "stone"));
  assert.equal(r.world.getBlock(3, 2, 0), ID.stone);
  assert.equal(r.inv.count("stone"), 4);
  withRoll(0.5, () => r.actor.runNow(r.actor.breakJob({x: 3, y: 2, z: 0})));
  assert.equal(r.world.getBlock(3, 2, 0), 0);
  r.drops.age(1); r.body.x = 3.5;
  r.actor.collect();
  assert.equal(r.inv.count("stone"), 4);
});

test("the one-call verbs (dig1's contract): breakBlock([x,y,z]) and placeBlock([x,y,z], item) say {ok, item, why} and what they consumed and produced", () => {
  const r = rig({cells: [[2, 1, 0, ID.iron_ore]], pack: [["copper_pickaxe"], ["stone", 3]]});
  assert.equal(r.actor.has("stone"), true);
  assert.equal(r.actor.count("stone"), 3);
  const seconds = r.actor.digSeconds(2, 1, 0);
  assert.equal(seconds, r.actor.digSeconds([2, 1, 0]));
  const dug = withRoll(0.5, () => r.actor.breakBlock([2, 1, 0]));
  assert.equal(dug.ok, true);
  assert.equal(dug.seconds, seconds);
  assert.equal(dug.item, "iron_lump", "what dropped");
  assert.deepEqual(dug.blocksBroken, [{x: 2, y: 1, z: 0, id: ID.iron_ore}]);
  assert.deepEqual(dug.produced, {}, "nothing is in the pack until it is picked up");
  r.drops.age(1);
  r.body.x = 2.5; // stand by it, as a miner does
  assert.deepEqual(r.actor.pickUp().produced, {iron_lump: 1});
  r.body.x = 0.5; // and steps back: a block cannot go where somebody stands
  const put = r.actor.placeBlock([2, 1, 0], "stone");
  assert.equal(put.ok, true);
  assert.deepEqual(put.consumed, {stone: 1});
  assert.deepEqual(put.blocksPlaced, [{x: 2, y: 1, z: 0, id: ID.stone}]);
  const no = r.actor.placeBlock([2, 3, 0], "stone");
  assert.equal(no.ok, false);
  assert.match(no.why, /nothing to place/);
  assert.equal(r.actor.breakBlock([5, 1, 5]).ok, false, "nothing there");
  assert.throws(() => r.actor.digSeconds(5, 1, 5), /nothing breakable/);
  const made = rig({pack: [["oak_log", 1]]}).actor.craft("oak_planks");
  assert.deepEqual([made.consumed, made.produced], [{oak_log: 1}, {oak_planks: 4}]);
});

test("an errand: the crop cell of a farmer as steps on the game's clock; a refused step stops it and says which and why", () => {
  const r = rig({cells: [[1, 1, 3, ID.crate], [1, 0, 3, ID.stone], [6, 0, 0, ID.water_8]], pack: [["copper_hoe"], ["wheat_seeds", 2]], feet: [1.5, 1, 1.5]});
  const {sow, reap} = cropSteps({x: 2, y: 0, z: 1}, {x: 1, y: 1, z: 3});
  assert.deepEqual(sow.map(s => s.label), ["hoe the soil", "sow the seed"]);
  const first = new Errand(r.actor, sow);
  const clock = errand => { for (let t = 0; t < 60 && !errand.over; t += 0.05) { errand.update(0.05); r.sim.update(0.05); r.drops.age(0.05); } };
  clock(first);
  assert.equal(first.done, true, JSON.stringify(first.failed));
  assert.deepEqual(first.log.map(l => l.label), ["hoe the soil", "sow the seed"]);
  assert.equal(r.world.getBlock(2, 1, 1), ID.crop_wheat_sprout);
  for (let t = 0; t < 120 && r.world.getBlock(2, 1, 1) !== ID.crop_wheat; t += 0.05) r.sim.update(0.05);
  assert.equal(r.world.getBlock(2, 1, 1), ID.crop_wheat, "ripe by the game's own growth");
  r.body.x = 2.5; // beside the crop: its drop lies a step from it
  const second = new Errand(r.actor, reap);
  withRoll(0.5, () => clock(second));
  assert.equal(second.done, true, JSON.stringify(second.failed));
  assert.ok(inventoryOver(r.containers.get("1,1,3")).count("wheat") >= 1, "the harvest is in the chest");
  const stuck = new Errand(r.actor, cropSteps({x: 8, y: 0, z: 8}, {x: 1, y: 1, z: 3}).sow);
  clock(stuck);
  assert.equal(stuck.over && !stuck.done, true);
  assert.equal(stuck.failed.label, "hoe the soil");
  assert.match(stuck.failed.why, /cannot reach/);
});

test("builder and smith errands: a wall course placed block by block from the pack, then a tool crafted at the bench", () => {
  const r = rig({cells: [[3, 1, 0, ID.stone], [1, 1, 1, ID.workbench]], pack: [["stone", 3], ["oak_planks", 2], ["stick", 2]], feet: [1.5, 1, 1.5]});
  const wall = new Errand(r.actor, [[3, 2, 0], [3, 3, 0]].map(([x, y, z]) => ({label: `lay ${x},${y},${z}`, job: a => a.placeJob({x, y, z}, "stone")})));
  for (let t = 0; t < 10 && !wall.over; t += 0.05) wall.update(0.05);
  assert.equal(wall.done, true, JSON.stringify(wall.failed));
  assert.deepEqual([r.world.getBlock(3, 2, 0), r.world.getBlock(3, 3, 0), r.inv.count("stone")], [ID.stone, ID.stone, 1], "the wall rose from the pack");
  const smith = new Errand(r.actor, [{label: "craft a wooden hoe", job: a => a.craftJob("wood_hoe")}]);
  for (let t = 0; t < 10 && !smith.over; t += 0.05) smith.update(0.05);
  assert.equal(smith.done, true, JSON.stringify(smith.failed));
  assert.equal(r.inv.count("wood_hoe"), 1);
  assert.equal(r.inv.count("oak_planks"), 0);
});

test("a villager finds bare soil to work: nearest first, not under its feet, not under a roof, not stone", () => {
  const r = rig({cells: [[1, 0, 0, ID.stone], [2, 1, 0, ID.stone], [-1, 1, 0, ID.stone]]});
  const near = bareSoilNear(r.world.getBlock, [0.5, 1, 0.5], 2);
  assert.ok(near.length > 5);
  assert.ok(!near.some(c => c.x === 0 && c.z === 0), "not the ground under its feet");
  assert.ok(!near.some(c => c.x === 1 && c.z === 0), "not stone");
  assert.ok(!near.some(c => c.x === 2 && c.z === 0), "not under a block");
  assert.ok(near.every(c => c.y === 0));
  assert.deepEqual(bareSoilNear(() => 0, [0.5, 41, 0.5]), []);
});

test("a pail: pouring water and lava, waterlogging a slab, and scooping a source equal the player's pail; an empty or full pail refuses the wrong way", () => {
  const slabKey = blocks.find(b => b.wetId && b.key.endsWith("slab")).key;
  const pours = [
    ["water on the ground", [], "water_pail", {x: 2, y: 1, z: 0}, [2, 0, 0, [0, 1, 0]]],
    ["lava on the ground", [], "lava_pail", {x: 2, y: 1, z: 0}, [2, 0, 0, [0, 1, 0]]],
    ["water against a wall", [[3, 1, 0, ID.stone]], "water_pail", {x: 2, y: 1, z: 0}, [3, 1, 0, [-1, 0, 0]]],
  ];
  for (const [label, cells, key, cell, [hx, hy, hz, normal]] of pours) {
    const pack = [[key, 1]], a = rig({cells, pack}), b = rig({cells, pack});
    a.interact.target = hitAt(a, hx, hy, hz, normal); a.interact.usePail(heldOf(a));
    const done = b.actor.report(() => b.actor.runNow(b.actor.pourJob(cell)));
    assert.equal(snapshot(b), snapshot(a), label);
    assert.ok(done.ok && b.inv.slots[0].id === ITEM.pail && done.blocksPlaced.length === 1, `${label}: the pail is empty and the cell is recorded`);
  }
  { // water on a slab waterlogs it (the aimed cell itself)
    const cells = [[2, 1, 0, ID[slabKey]]], pack = [["water_pail", 1]], a = rig({cells, pack}), b = rig({cells, pack});
    a.interact.target = hitAt(a, 2, 1, 0); a.interact.usePail(heldOf(a));
    b.actor.hold("water_pail"); b.actor.runNow(b.actor.pourJob({x: 2, y: 1, z: 0}));
    assert.equal(snapshot(b), snapshot(a), "a slab waterlogged");
    assert.equal(b.world.getBlock(2, 1, 0), blocks[ID[slabKey]].wetId);
  }
  { // scooping a source
    const cells = [[2, 1, 0, ID.water_8]], pack = [["pail", 1]], a = rig({cells, pack}), b = rig({cells, pack});
    a.world.raycast = () => hitAt(a, 2, 1, 0); a.interact.usePail(heldOf(a));
    b.actor.runNow(b.actor.scoopJob({x: 2, y: 1, z: 0}));
    assert.equal(snapshot(b), snapshot(a), "a source scooped");
    assert.equal(b.inv.slots[0].id, ITEM.water_pail);
    assert.equal(b.world.getBlock(2, 1, 0), 0);
  }
  const e = rig({cells: [[2, 1, 0, ID.water_8]], pack: [["pail", 1]]});
  assert.equal(e.actor.scoop([2, 1, 0]).ok, true);
  assert.match(e.actor.scoop([2, 1, 0]).why, /has no/, "the empty pail is gone: a full one is in hand");
  assert.equal(e.actor.pour([2, 1, 0]).ok, true, "the water goes back");
  assert.equal(e.world.getBlock(2, 1, 0), ID.water_8);
  assert.match(e.actor.pour([2, 1, 0]).why, /not a full pail/, "the pail is empty again");
  assert.match(rig({pack: [["pail", 1]]}).actor.scoop([2, 1, 0]).why, /no full block of water or lava/);
});

test("walk steps: standSpotFor finds a standable spot within reach that sees the cell; an errand walks the body there through the entry, and a blocked walk fails loudly", () => {
  const WALL = [[5, 1, 1, ID.stone], [5, 2, 1, ID.stone], [5, 3, 1, ID.stone]];
  const r = rig({cells: [...WALL, [8, 1, 8, ID.crate], [8, 0, 8, ID.stone]], feet: [0.5, 1, 0.5]});
  const world = r.world, cell = {x: 8, y: 0, z: 3};
  const spot = standSpotFor(world, cell, [0.5, 1, 0.5]);
  assert.ok(spot && Math.hypot(spot.x - 8.5, spot.z - 3.5) <= 4.5, "within reach of the cell");
  assert.ok(!blockedBetween(world.getBlock, eyeOf(spot), nearestPoint(cell, eyeOf(spot)), [cell]), "and it sees it");
  const method = {cells: world.cells, minY: -64, getBlock(x, y, z) { return this.cells.get(`${x},${y},${z}`) ?? (y <= 0 ? ID.dirt : 0); }}; // the game's World reads `this`: a reader taken off it breaks
  assert.deepEqual(standSpotFor(method, cell, [0.5, 1, 0.5]), spot, "a world whose getBlock needs its `this`");
  assert.equal(standSpotFor({getBlock: () => 0}, {x: 0, y: 0, z: 0}, [0, 0, 0]), null, "no ground: no spot");
  // the body layer's part (bodies.js goIntent/goResult), played by the test: each frame it moves the body toward entry.goTo and answers in entry.goResult
  const entry = {}, SPEED = 4, DT_WALK = 0.05, WITHIN = 0.6, RISE = 1.1, FAR = 20;
  const drive = () => {
    if (!entry.goTo) return;
    const b = r.body, go = entry.goTo, dx = go.x - b.x, dz = go.z - b.z, d = Math.hypot(dx, dz) || 1, blocked = go.x > FAR; // a place past FAR has no way through
    if (!blocked) { const s = Math.min(d, SPEED * DT_WALK); b.x += dx / d * s; b.z += dz / d * s; }
    const gap = Math.hypot(go.x - b.x, go.z - b.z);
    entry.goResult = {arrived: gap <= WITHIN && Math.abs(b.y - go.y) <= RISE, blocked, reason: blocked ? "no way through the blocks to the place" : null, gap};
  };
  const steps = cropSteps({x: 8, y: 0, z: 3}, {x: 8, y: 1, z: 8}, {near: cell => [{label: "walk near", walk: a => standSpotFor(world, cell, a.feet)}], onto: c => [{label: "walk onto", walk: () => ({x: c.x + 0.5, y: c.y, z: c.z + 0.5})}]});
  r.inv.slots[0] = newStack(ITEM.copper_hoe, 1); r.inv.slots[1] = newStack(ITEM.wheat_seeds, 1);
  const errand = new Errand(r.actor, steps.sow, bodyWalker(entry));
  for (let t = 0; t < 60 && !errand.over; t += DT_WALK) { errand.update(DT_WALK); drive(); r.sim.update(DT_WALK); }
  assert.equal(errand.done, true, JSON.stringify(errand.failed));
  assert.deepEqual(errand.log.map(l => l.verb), ["walk", "use", "use"]);
  assert.equal(world.getBlock(8, 1, 3), ID.crop_wheat_sprout, "it walked there from 8 blocks away and sowed");
  assert.equal(entry.goTo, null, "the body is given back when it has arrived");
  const blocked = new Errand(r.actor, [{label: "walk away", walk: () => ({x: 30.5, y: 1, z: 30.5})}], bodyWalker(entry));
  for (let i = 0; i < 3; i++) { blocked.update(DT_WALK); drive(); }
  assert.match(blocked.failed.why, /cannot walk to 30.5,1,30.5: no way through the blocks/);
  const noWalker = new Errand(r.actor, [{label: "walk", walk: () => ({x: 1, y: 1, z: 1})}]); noWalker.update(0.05);
  assert.match(noWalker.failed.why, /no way to walk/);
  const noSpot = new Errand(r.actor, [{label: "walk", walk: () => null}], bodyWalker({})); noSpot.update(0.05);
  assert.match(noSpot.failed.why, /no place to stand/);
  assert.equal(walkPatience(10), 40, "a walk is given the straight way times 3 and 10 s");
  const never = new Errand(r.actor, [{label: "walk", walk: () => ({x: 1.5, y: 1, z: 1.5})}], {step: () => ({arrived: false, blocked: false})});
  for (let t = 0; t < 60 && !never.over; t += DT_WALK) never.update(DT_WALK);
  assert.match(never.failed.why, /did not arrive/, "a walk that never arrives is a failure, not a hang");
});

test("doors and gates: placing a door item and opening and closing it go through the multiblock manager, equal to the player's clicks", () => {
  const kind = KINDS.get("door_oak"), cases = [["a door", kind.item, [2, 1, 0]], ["a gate", KINDS.get("gate_oak_double")?.item ?? kind.item, [2, 1, 0]]];
  const withManager = r => { // the manager without its renderer: every rule of placing and moving is the real one
    const mb = Object.create(MultiBlocks.prototype);
    Object.assign(mb, {g: r.g, anims: new Map(), cellAnim: new Map(), pending: new Map(), releases: [], specials: new Map(), removing: new Set(), quiet: false, moving: ID.mb_moving, start() {}}); // start() is the swing's picture (it writes the renderer's chunk arrays): the blocks are already in their new state
    r.g.mb = mb; r.actor.realm.doors = doorsOfGame(r.g);
    Object.assign(r.g.player, {eye: [2.5, 3, 0.5], dir: [0, -1, 0]});
    return mb;
  };
  for (const [label, itemKey, [x, y, z]] of cases) {
    const a = rig({pack: [[itemKey, 2]]}), b = rig({pack: [[itemKey, 2]]}), ma = withManager(a), mbb = withManager(b);
    a.interact.target = {...hitAt(a, x, y - 1, z), t: 1}; a.interact.place(heldOf(a));
    const placed = b.actor.placeBlock([x, y, z], itemKey);
    assert.equal(placed.ok, true, `${label}: ${placed.why}`);
    assert.equal(snapshot(b), snapshot(a), `${label}: placed equal to the player's`);
    assert.ok(placed.blocksPlaced.length >= 2 && b.inv.slots[0].n === 1, `${label}: its cells are recorded and one item is spent`);
    assert.equal(a.world.getBlock(x, y, z), b.world.getBlock(x, y, z));
    // open: the player's use against the actor's door verb
    a.interact.target = hitAt(a, x, y, z); assert.equal(ma.use(a.interact.target), true);
    assert.equal(b.actor.door([x, y, z], "open").ok, true);
    assert.equal(snapshot(b), snapshot(a), `${label}: opened equal to the player's`);
    assert.match(b.actor.door([x, y, z], "open").why, /already open/);
    assert.equal(b.actor.door([x, y, z], "close").ok, true, `${label}: closed again`);
    assert.match(rig().actor.door([2, 0, 0]).why, /is not a door or gate/);
  }
});

test("fishing: the player's rules (cast range, bait, wait, catch table, rod wear): the actor waits for the bite, reels in and the catch is a real item", () => {
  const WATER = [[3, 0, 0, ID.water_8]], seconds = (unbaited, baited) => FLIGHT_SECONDS + waitSeconds(0, baited) + REEL_REACTION;
  const r = rig({cells: WATER, pack: [["fishing_rod"], ["bait", 2]]});
  const done = withRoll(0, () => r.actor.fish([3, 0, 0]));
  assert.equal(done.ok, true, done.why);
  assert.equal(done.seconds, seconds(0, true), "bait shortens the wait");
  assert.deepEqual([r.inv.count("bait"), r.inv.count("raw_fish")], [1, 1], "one bait used, the first row of the catch table: a fish");
  assert.equal(r.inv.slots[0].dur, items[ITEM.fishing_rod].dur - 1, "the rod wears one use");
  assert.deepEqual(done.produced, {raw_fish: 1});
  const noBait = rig({cells: WATER, pack: [["fishing_rod"]]});
  assert.equal(withRoll(0.5, () => noBait.actor.fish([3, 0, 0])).seconds, FLIGHT_SECONDS + waitSeconds(0.5, false) + REEL_REACTION);
  assert.equal(withRoll(0.999, () => rig({cells: WATER, pack: [["fishing_rod"]]}).actor.fish([3, 0, 0])).ok, true, "even the rarest find is a real item");
  assert.match(rig({cells: WATER, pack: [["stick"]]}).actor.fish([3, 0, 0]).why, /not a fishing rod/);
  assert.match(rig({pack: [["fishing_rod"]]}).actor.fish([3, 0, 0]).why, /no water/);
  assert.match(rig({cells: [[40, 0, 0, ID.water_8]], pack: [["fishing_rod"]]}).actor.fish([40, 0, 0]).why, /cast range/);
  assert.match(rig({cells: [...WATER, [2, 1, 0, ID.stone], [2, 0, 0, ID.stone], [2, 2, 0, ID.stone], [1, 1, 0, ID.stone], [1, 2, 0, ID.stone]], pack: [["fishing_rod"]]}).actor.fish([3, 0, 0]).why, /cannot see/);
});

test("a ground pile: items dropped straight down heap into one stack (the player's throw), and are taken by walking onto the pile; a pack with none refuses", () => {
  const r = rig({pack: [["wheat", 5], ["oak_planks", 2]]});
  const first = r.actor.drop("wheat", 3);
  assert.deepEqual([first.ok, first.consumed], [true, {wheat: 3}]);
  const {pos, vel} = throwOf(eyeOf(r.body), [0, -1, 0]);
  assert.deepEqual([r.drops.list.length, r.drops.list[0].stack.n], [1, 3]);
  assert.deepEqual([r.drops.list[0].body.x, r.drops.list[0].body.vy], [pos[0], vel[1]], "thrown the way the player throws, straight down");
  r.actor.drop("wheat", 9); // only 2 are left: it drops what it has
  assert.deepEqual([r.drops.list.length, r.drops.list[0].stack.n, r.inv.count("wheat"), r.inv.count("oak_planks")], [1, 5, 0, 2], "heaped into one stack; the planks stay");
  assert.match(r.actor.drop("wheat", 1).why, /has no wheat/);
  assert.match(r.actor.pickUp().why, /nothing to pick up/, "a fresh heap is not taken straight back");
  r.drops.age(PICKUP_DELAY + 0.1);
  assert.deepEqual(r.actor.pickUp().produced, {wheat: 5});
  assert.equal(r.drops.list.length, 0);
});

test("placing an exact block: stairs in four facings and both halves, slabs top and bottom, logs on three axes, each the player's click on the aim the actor chose", () => {
  const SIDE = [[3, 1, 0, ID.stone], [2, 1, 1, ID.stone]], CELL = {x: 2, y: 1, z: 0};
  const kinds = [["stair", blocks.find(b => b.shape === "stair").item, 8], ["slab", "oak_planks_slab", 2], ["log", "oak_log", 3]];
  for (const [label, itemKey, count] of kinds) {
    const ids = blocks.filter(b => b.item === itemKey || (label === "log" && b.key.startsWith("oak_log"))).map(b => b.id).filter(id => id !== undefined);
    const wantedIds = [...new Set(ids)].filter(id => blocks[id].key !== undefined);
    let made = 0;
    for (const id of wantedIds) {
      const b = rig({cells: SIDE, pack: [[itemKey, 2]]}), done = b.actor.report(() => b.actor.runNow(b.actor.placeJob(CELL, itemKey, {id})));
      if (!done.ok) continue; // a block this item cannot make from a face in reach (another item's variant)
      made++;
      assert.equal(b.world.getBlock(CELL.x, CELL.y, CELL.z), id, `${label}: exactly ${blocks[id].key}`);
      const a = rig({cells: SIDE, pack: [[itemKey, 2]]}), aim = done.aim;
      a.g.player.yaw = done.yaw; a.interact.target = {...aim, id: a.world.getBlock(aim.x, aim.y, aim.z), t: 1}; a.interact.place(heldOf(a));
      assert.equal(a.world.getBlock(CELL.x, CELL.y, CELL.z), id, `${label} ${blocks[id].key}: the player's click on the same aim makes the same block`);
    }
    assert.ok(made >= count, `${label}: ${made} of ${count} variants reachable`);
  }
  const b = rig({cells: SIDE, pack: [["stone", 2]]});
  assert.match(b.actor.placeBlock([2, 1, 0], "stone", {id: ID.dirt}).why, /no aim from here places/, "a block this item can never make is refused with the reason");
});

test("felling: an axe cut at the foot of a tree severs it (the player's rule), it tips and lands as real drops, and a woodcutter errand gathers every log into a chest", () => {
  const TREE = [], H = 5, R = 1;
  for (let y = 1; y <= H; y++) TREE.push([0, y, 0, ID.oak_log]);
  for (let dx = -R; dx <= R; dx++) for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) if (dx * dx + dy * dy + dz * dz <= R * R + 1 && !(dx === 0 && dz === 0 && dy <= 0)) TREE.push([dx, H + dy, dz, ID.oak_leaves]);
  const r = rig({cells: [...TREE, [-1, 1, 2, ID.crate]], pack: [["iron_hatchet"], ["oak_planks", 1]], feet: [-2.5, 1, 0.5]});
  r.drops.spawn(newStack(ITEM.oak_log, 1), [30.5, 1, 30.5], [0, 0, 0]); // a log that lay there before: not the work's, so it stays
  const fell = new Felling(r.g); fell.meshesOf = () => []; fell.group = {add() {}, remove() {}}; // the picture of the tipping tree is the renderer's
  r.actor.realm.felling = fell;
  const logsStanding = () => [...r.world.cells.values()].filter(id => id === ID.oak_log).length;
  assert.equal(logsStanding(), H);
  const bare = rig({cells: TREE, pack: [["oak_planks", 1]], feet: [-2.5, 1, 0.5]}); // no axe in hand: only a block that breaks
  assert.equal(bare.actor.breakBlock([0, 1, 0]).felled, undefined, "bare hands do not fell");
  assert.equal(bare.world.getBlock(0, 2, 0), ID.oak_log, "the tree still stands");
  const walker = {step: (a, spot) => { Object.assign(a.body, {x: spot.x, y: spot.y, z: spot.z}); return {arrived: true, blocked: false}; }}; // the body layer's walk, as a jump: the walk is tested in actor_walk.mjs
  const onto = c => [{label: "walk onto the drop", walk: () => ({x: c.x + 0.5, y: c.y, z: c.z + 0.5})}], near = c => [{label: "walk to the chest", walk: () => ({x: c.x + 0.5, y: c.y, z: c.z - 0.5})}];
  const errand = new Errand(r.actor, fellSteps([{x: 0, y: 1, z: 0}], {x: -1, y: 1, z: 2}, {axe: "iron_hatchet", onto, near}), walker);
  let tick = 0;
  withRoll(0.5, () => { for (let t = 0; t < 120 && !errand.over; t += 0.05) { errand.update(0.05); r.sim.update(0.05); r.drops.age(0.05); fell.update(0.05); tick++; if (tick === 2) assert.ok(r.actor.lastFelled === null || r.actor.lastFelled.seconds > 0); } });
  assert.equal(errand.done, true, JSON.stringify(errand.failed));
  assert.equal(logsStanding(), 0, "the tree is out of the world");
  assert.ok(r.actor.lastFelled.logs === H - 1 && r.actor.lastFelled.leaves > 0 && r.actor.lastFelled.seconds > 0, JSON.stringify(r.actor.lastFelled));
  assert.equal(inventoryOver(r.containers.get("-1,1,2")).count("oak_log"), H, "every log of the tree (the cut one too) is in the chest");
  assert.equal(r.drops.list.filter(d => d.stack.id === ITEM.oak_log).length, 1, "only the log that lay there before is left; every drop of the work is gathered");
  const record = rig({cells: TREE, pack: [["iron_hatchet"]], feet: [-2.5, 1, 0.5]});
  record.actor.realm.felling = Object.assign(new Felling(record.g), {meshesOf: () => [], group: {add() {}, remove() {}}});
  const cut = record.actor.breakBlock([0, 1, 0]);
  assert.deepEqual([cut.ok, cut.felled.logs, cut.blocksBroken.length], [true, H - 1, 1], "the record says a tree was severed");
  const lying = {body: {x: 2.4, y: 5.1, z: 3.9}}, far = {body: {x: 90.2, y: 5.1, z: -60.5}};
  const all = () => true;
  assert.deepEqual(dropCellNear({list: [lying]}, {x: 0, y: 5, z: 0}, all), {x: 2, y: 5, z: 3});
  assert.deepEqual(dropCellNear({list: [lying, far]}, {x: 0, y: 5, z: 0}, d => d === far), {x: 90, y: 5, z: -61}, "no radius: a drop that flew far still counts");
  assert.equal(dropCellNear({list: [lying]}, {x: 0, y: 5, z: 0}, () => false), null, "what lay there before is not the work's");
  assert.equal(dropCellNear({list: []}, {x: 0, y: 0, z: 0}, all), null);
  assert.equal(fellWhy({why: "built"}), "the tree touches a built block");
  // a tree that touches a built block does not come down: the errand stops there with the game's reason, and says nothing later
  const built = rig({cells: [...TREE, [1, 2, 0, ID.stone_brick], [-1, 1, 2, ID.crate]], pack: [["iron_hatchet"]], feet: [-2.5, 1, 0.5]});
  built.actor.realm.felling = Object.assign(new Felling(built.g), {meshesOf: () => [], group: {add() {}, remove() {}}});
  const stopped = new Errand(built.actor, fellSteps([{x: 0, y: 1, z: 0}], {x: -1, y: 1, z: 2}, {axe: "iron_hatchet", onto, near}), walker);
  withRoll(0.5, () => { for (let t = 0; t < 60 && !stopped.over; t += 0.05) { stopped.update(0.05); built.sim.update(0.05); built.drops.age(0.05); } });
  assert.deepEqual([stopped.done, stopped.failed.label, stopped.failed.why], [false, "see that the tree came down", "the tree did not come down: the tree touches a built block"], JSON.stringify(stopped.failed));
  // a drop of the work that merged into an old drop of the same item is still found (it grew), and the log count is by items
  const old = {stack: {n: 1}, body: {x: 1.5, y: 1, z: 1.5}}, grown = {stack: {n: 2}, body: {x: 1.5, y: 1, z: 1.5}};
  const isNew = madeSince(new Map([[old, 1]]));
  assert.equal(isNew(old), false); old.stack.n = 2; assert.equal(isNew(old), true, "the merged drop grew");
  assert.equal(isNew(grown), true);
  const noSystem = rig({cells: TREE, pack: [["iron_hatchet"]], feet: [-2.5, 1, 0.5]});
  assert.deepEqual(noSystem.actor.breakBlock([0, 1, 0]).felled, {why: "no felling system in this realm"}, "no felling system: said, not hidden");
});

test("hand-over: items change hands within reach; the pack that cannot hold them, a wall, or distance refuse; the event carries both names and no owner", () => {
  const r = rig({pack: [["stone", 1], ["copper_coin", 30]], feet: [0.5, 1, 0.5]});
  r.actor.name = "Mara";
  const events = []; r.actor.realm.hooks = {handed: e => events.push(e)};
  const body2 = {x: 2.5, y: 1, z: 0.5, w: 0.6, h: 1.25}, inv2 = new Inventory();
  const bram = new Actor({realm: r.actor.realm, body: body2, inventory: inv2, name: "Bram"});
  const out = r.actor.give(bram, "copper_coin", 12);
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.deepEqual([r.inv.count("copper_coin"), inv2.count("copper_coin")], [18, 12], "the pack and the other's pack");
  assert.equal(r.inv.count("copper_coin") + inv2.count("copper_coin"), 30, "item count conserved: nothing appeared, nothing vanished");
  assert.equal(r.actor.held.key, "copper_coin", "the goods were in the hand");
  assert.deepEqual([events.length, events[0].fromName, events[0].toName, events[0].gave[0]], [1, "Mara", "Bram", {spec: "copper_coin", n: 12}]);
  assert.equal("owner" in events[0] || "owner" in events[0].gave[0], false, "custody only: nothing says who owns it");
  body2.x = 9.5; // out of reach
  const far = r.actor.give(bram, "copper_coin", 1);
  assert.equal(far.ok, false); assert.match(far.why, /Bram is out of reach/);
  body2.x = 2.5; r.world.cells.set("1,2,0", ID.stone); r.world.cells.set("1,1,0", ID.stone); r.world.cells.set("1,2,1", ID.stone); r.world.cells.set("1,1,1", ID.stone); // a wall between
  const walled = r.actor.give(bram, "copper_coin", 1);
  assert.equal(walled.ok, false); assert.match(walled.why, /a block is in the way/);
  for (const k of ["1,2,0", "1,1,0", "1,2,1", "1,1,1"]) r.world.cells.delete(k);
  inv2.slots.forEach((_, i) => { inv2.slots[i] = newStack(ITEM.stone, 64); }); // a full pack
  const full = r.actor.give(bram, "copper_coin", 1);
  assert.equal(full.ok, false); assert.match(full.why, /Bram has no room/);
  assert.equal(r.actor.give(bram, "wheat", 1).ok, false, "nothing to give");
  assert.equal(r.actor.give(r.actor, "copper_coin", 1).ok, false, "not to itself");
});

test("trade between two people: all or nothing, both sides' goods leave first, durability travels, the reasons are in words", () => {
  const seller = rig({pack: [["wheat", 6], ["copper_pickaxe", 1]], feet: [0.5, 1, 0.5]});
  seller.actor.name = "Mara";
  const events = []; seller.actor.realm.hooks = {handed: e => events.push(e)};
  const buyerInv = new Inventory(); buyerInv.add(ITEM.copper_coin, 30);
  const buyer = new Actor({realm: seller.actor.realm, body: {x: 1.5, y: 1, z: 0.5, w: 0.6, h: 1.25}, inventory: buyerInv, name: "Bram"});
  const worn = seller.inv.slots.find(sl => sl && sl.id === ITEM.copper_pickaxe); worn.dur = 7;
  const offer = {give: ["copper_coin", 12], get: ["wheat", 4]};
  const done = seller.actor.trade(buyer, offer);
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.deepEqual([seller.inv.count("wheat"), seller.inv.count("copper_coin"), buyerInv.count("wheat"), buyerInv.count("copper_coin")], [2, 12, 4, 18]);
  assert.deepEqual([events[0].fromName, events[0].toName, events[0].gave[0].spec, events[0].got[0].spec], ["Mara", "Bram", "wheat", "copper_coin"]);
  const tool = seller.actor.trade(buyer, {give: ["copper_coin", 3], get: ["copper_pickaxe", 1]});
  assert.equal(tool.ok, true, JSON.stringify(tool));
  assert.equal(buyerInv.slots.find(sl => sl && sl.id === ITEM.copper_pickaxe).dur, 7, "the wear of the tool went with it");
  const poor = seller.actor.trade(buyer, {give: ["copper_coin", 500], get: ["wheat", 1]});
  assert.equal(poor.ok, false); assert.equal(poor.why, "Bram has 15 of the 500 Copper Coin to pay");
  const sold = seller.actor.trade(buyer, {give: ["copper_coin", 1], get: ["wheat", 5]});
  assert.equal(sold.ok, false); assert.equal(sold.why, "Mara has 2 of the 5 Wheat to sell");
  buyerInv.slots.forEach((sl, i) => { if (!sl || sl.id !== ITEM.copper_coin) buyerInv.slots[i] = newStack(ITEM.stone, 64); });
  const packsBefore = JSON.stringify([seller.inv.slots, buyerInv.slots]);
  const noRoom = seller.actor.trade(buyer, {give: ["copper_coin", 1], get: ["wheat", 2]}); // the coins' slot is freed only by paying all of them: 1 coin leaves 14, the wheat has no slot
  assert.equal(noRoom.ok, false); assert.equal(noRoom.why, "Bram has no room for 2 Wheat");
  assert.equal(JSON.stringify([seller.inv.slots, buyerInv.slots]), packsBefore, "a refused trade moves nothing");
  assert.equal(seller.inv.count("wheat"), 2);
  assert.equal(buyerInv.count("copper_coin"), 15);
  assert.equal(buyerProblem(buyerInv, {give: ["copper_coin", 15], get: ["wheat", 2]}), "", "paying all the coins frees the slot the wheat needs");
  assert.equal(sellerProblem(seller.inv, {give: ["copper_coin", 1], get: ["wheat", 2]}), "");
  assert.equal(personName({}), "someone");
});

test("a stall with a keeper: the player's trade goes through the keeper's real pack; nobody within reach, no trade", () => {
  const r = rig({pack: [["wheat", 6]], feet: [0.5, 1, 0.5]});
  r.actor.name = "Mara";
  const events = []; r.actor.realm.hooks = {handed: e => events.push(e)};
  const player = {inventory: new Inventory(), player: {body: {x: 2.5, y: 1, z: 0.5}, eye: [2.5, 2, 0.5]}};
  player.inventory.add(ITEM.copper_coin, 20);
  let keeper = r.actor;
  const [offer] = stallOffers(() => keeper, [{give: ["copper_coin", 12], get: ["wheat", 4]}], player);
  assert.equal(offer.blocked(), "", "the keeper is within reach and has the goods");
  // the player's own trade (game.js trade): pay, get, then the offer's done()
  player.inventory.remove("copper_coin", 12); player.inventory.add(ITEM.wheat, 4); offer.done();
  assert.deepEqual([r.inv.count("wheat"), r.inv.count("copper_coin")], [2, 12], "the keeper's pack gave the goods and took the payment");
  assert.deepEqual([events[0].fromName, events[0].toName], ["Mara", "the player"]);
  assert.match(offer.blocked(), /Mara has 2 of the 4 Wheat to sell/, "sold out: the keeper's real stock is the limit");
  player.player.eye = [30.5, 2, 0.5];
  assert.equal(offer.blocked(), NOBODY, "the keeper is out of reach");
  player.player.eye = [2.5, 2, 0.5]; keeper = null;
  assert.equal(offer.blocked(), NOBODY, "nobody behind the stall");
});

test("the Frontier coins are items: copper, silver, gold (100 copper = 1 silver, 100 silver = 1 gold), apart from the gnomes' brass coin", () => {
  for (const [key] of COINS) assert.ok(items[ITEM[key]], `${key} is registered`);
  assert.notEqual(ITEM.copper_coin, ITEM.gnome_coin);
  assert.equal(copperValue({copper_coin: 5, silver_coin: 2}), 205);
  assert.equal(copperValue({gold_coin: 1}), 10000);
  assert.deepEqual(takeStacks(Object.assign(new Inventory(), {}), "copper_coin", 1), [], "taking from an empty pack gives nothing");
});

test("a fishing actor shows what the player shows: the line flies, plops, bobs, bites, and a fish splashes up", () => {
  const cast = {tip: [0, 2, 0], x: 8.5, z: 0.5, surface: 1.9, flight: FLIGHT_SECONDS, wait: 6};
  assert.equal(castFrame(cast, 0).phase, "flight");
  assert.equal(castFrame(cast, FLIGHT_SECONDS + 1).phase, "wait");
  assert.equal(castFrame(cast, FLIGHT_SECONDS + 6.01).phase, "bite");
  assert.ok(castFrame(cast, FLIGHT_SECONDS / 2).at[1] > castFrame(cast, 0.001).at[1] - 0.1, "the arc rises over the water");
  const log = [], g = {
    renderer: {scene: {}}, world: {getLight: () => ({sky: 15, block: 0})}, sound: (name) => log.push(name), particles: {burst: () => log.push("droplets")},
    fx: {water: {splash: () => log.push("splash")}, ripples: {ring: () => log.push("ring")}},
  };
  const shown = [], view = {show: (tip, at) => shown.push(at), dispose: () => log.push("view gone")};
  const shows = new CastShows(g, () => view), who = {job: {verb: "fish"}};
  shows.start(who, cast);
  for (let t = 0; t < FLIGHT_SECONDS + 6.5; t += 0.05) shows.update(0.05);
  shows.end(who, true);
  assert.deepEqual(log, ["rod_cast", "bobber_land", "splash", "ring", "bobber_bite", "splash", "ring", "fish_catch", "splash", "droplets", "view gone"]);
  assert.ok(shown.length > 100, "the bobber was drawn every frame");
  shows.start(who, cast); who.job = null; shows.update(0.05);
  assert.equal(shows.casts.size, 0, "a line whose job is gone comes in");
  // the actor tells the realm: a cast at the job's start and a reel at its end, with the cast's own numbers
  const r = rig({cells: [[3, 0, 0, ID.water_8]], pack: [["fishing_rod"]], feet: [0.5, 1, 0.5]}), seen = [];
  r.actor.realm.fx = e => seen.push(e);
  const out = r.actor.fish([3, 0, 0], "fishing_rod");
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.deepEqual(seen.map(e => e.name), ["cast", "reel"]);
  assert.deepEqual([seen[0].cast.flight, seen[1].caught, seen[0].who === r.actor], [FLIGHT_SECONDS, true, true]);
  assert.equal(seen[0].cast.x, 3.5);
});

test("a torch in a cell with a ladder on one side and a stone on the other goes on the stone's face (a face that would leave it hanging is passed over, as a player clicks another face)", () => {
  const ladder = ID[Object.keys(ID).find(k => k.startsWith("ladder_"))];
  const r = rig({cells: [[1, 3, 0, ladder], [-1, 3, 0, ID.stone]], pack: [["torch", 2]], feet: [0.5, 1, 3.5]});
  const out = r.actor.placeBlock([0, 3, 0], "torch");
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.equal(blocks[r.world.getBlock(0, 3, 0)].attached, "wall"); assert.equal(r.sim.supported(0, 3, 0, blocks[r.world.getBlock(0, 3, 0)]), true, "it stands against the stone");
  assert.equal(r.inv.count("torch"), 1, "one torch used");
  const hang = rig({cells: [[1, 3, 0, ladder]], pack: [["torch", 2]], feet: [0.5, 1, 3.5]}), bad = hang.actor.placeBlock([0, 3, 0], "torch");
  assert.equal(bad.ok, false); assert.match(bad.why, /needs something to stand against/); assert.equal(hang.inv.count("torch"), 2, "a refusal keeps the torch");
});

test("the skill-time law: ONE function, off by default (the player's time), a novice and a master under it, every verb's Job seconds goes through it", () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
  // the pure law: a novice, a mid and a master
  near(skillSeconds(4, 0, 3, 1.2), 12); near(skillSeconds(4, 50, 3, 1), 8); near(skillSeconds(4, 100, 3, 1.2), 4.8); assert.equal(skillSeconds(0, 0, 3, 1), 0);
  const on = {enabled: true, novice: 3, master: 1.2};
  assert.equal(actSeconds(4, 0, {...on, enabled: false}), 4, "off: the base"); near(actSeconds(4, 0, on), 12); near(actSeconds(4, 100, on), 4.8);
  assert.equal(skillLaw.enabled, false, "the game's law is off until the owner says"); assert.deepEqual([skillLaw.novice, skillLaw.master], [1, 1]);
  assert.equal(actSeconds(4, 0), 4);
  near(skillOfUnits(0, 20, 0.4), 0); near(skillOfUnits(20, 20, 1), 50); near(skillOfUnits(380, 20, 1), 95);
  // every verb: the seconds with the law off equal the player's, and under the law a novice takes M x, a master m x (same record, same effects)
  const verbs = {
    break: r => r.actor.breakJob({x: 1, y: 0, z: 0}), place: r => r.actor.placeJob({x: 1, y: 1, z: 0}, "stone"), craft: r => r.actor.craftJob("oak_planks"),
    drop: r => r.actor.dropJob("stone", 1), eat: r => r.actor.eatJob(),
  };
  const setup = skill => rig({cells: [[1, 0, 0, ID.stone]], pack: [["stone", 3], ["oak_log", 2], ["bread", 1]], skills: Object.fromEntries(Object.keys(verbs).map(k => [k, skill]))});
  const jobFor = (verb, skill) => { const r = setup(skill); if (verb === "eat") r.actor.hold("bread"); if (verb === "break" || verb === "place") r.actor.hold("stone"); r.actor.hunger = 0; return verbs[verb](r); };
  const base = Object.fromEntries(Object.keys(verbs).map(k => [k, jobFor(k, 0).seconds]));
  const was = {...skillLaw};
  try {
    setSkillLaw(on);
    for (const k of Object.keys(verbs)) { near(jobFor(k, 0).seconds, base[k] * 3); near(jobFor(k, 100).seconds, base[k] * 1.2); }
  } finally { setSkillLaw(was); }
  for (const k of Object.keys(verbs)) near(jobFor(k, 100).seconds, base[k]);
  // a structural guard: no Job literal of actor.js names seconds without the law (a new verb must go through timeOf)
  const source = fs.readFileSync(new URL("../src/game/actor/actor.js", import.meta.url), "utf8");
  const unlawful = [...source.matchAll(/return \{verb[^\n]*?seconds: (?!this\.timeOf)[^,]*/g)].map(m => m[0]);
  assert.deepEqual(unlawful, [], "every Job's seconds goes through this.timeOf");
});

test("a job holds its item by KEY: the pack is reordered while the act is in the air and the act lands on its item; when the item is gone the act is a named refusal, no throw of another kind (break, hoe, seed, acorn, pour, scoop, rod)", () => {
  /** What a stall's hand-over does to a pack while an act runs: every stack moves one slot on, so the slot the act chose holds something else (nothing). */
  const reorder = inv => inv.slots.unshift(inv.slots.pop());
  const stack = (r, key) => r.inv.slots.find(s => s && s.id === ITEM[key]);
  const wore = key => r => assert.equal(stack(r, key).dur, items[ITEM[key]].dur - 1, `${key} wore one use`);
  const cell = {x: 2, y: 1, z: 0};
  const scenes = [
    ["break", [[2, 1, 0, ID.stone]], [["copper_pickaxe"]], a => a.breakJob(cell), r => { assert.equal(r.world.getBlock(2, 1, 0), 0); wore("copper_pickaxe")(r); }],
    ["hoe", [], [["copper_hoe"]], a => a.useJob({x: 2, y: 0, z: 0}), r => { assert.equal(r.world.getBlock(2, 0, 0), ID.tilled); wore("copper_hoe")(r); }],
    ["seed", [[2, 0, 0, ID.tilled]], [["wheat_seeds", 4]], a => a.useJob({x: 2, y: 0, z: 0}, "wheat_seeds"), r => { assert.equal(r.inv.count("wheat_seeds"), 3); assert.ok(r.world.getBlock(2, 1, 0) > 0); }],
    ["acorn", [[2, 0, 0, ID.grass]], [["acorn", 3]], a => a.plantJob({x: 2, y: 0, z: 0}, "acorn"), r => { assert.equal(r.world.getBlock(2, 1, 0), ID.sapling_oak); assert.equal(r.inv.count("acorn"), 2); }],
    ["pour", [], [["water_pail"]], a => a.pourJob(cell), r => { assert.ok(blocks[r.world.getBlock(2, 1, 0)].liquid); assert.equal(r.inv.count("pail"), 1); }],
    ["scoop", [[2, 1, 0, ID.water_8]], [["pail"]], a => a.scoopJob(cell), r => { assert.equal(r.world.getBlock(2, 1, 0), 0); assert.equal(r.inv.count("water_pail"), 1); }],
    ["rod", [[3, 0, 0, ID.water_8]], [["fishing_rod"]], a => a.fishJob({x: 3, y: 0, z: 0}, "fishing_rod"), wore("fishing_rod")],
  ];
  for (const [label, cells, pack, job, proof] of scenes) {
    const moved = rig({cells, pack}), made = job(moved.actor);
    reorder(moved.inv);
    withRoll(0.5, () => moved.actor.runNow(made));
    proof(moved);
    const gone = rig({cells, pack}), lost = job(gone.actor);
    gone.inv.slots.fill(null);
    assert.throws(() => withRoll(0.5, () => gone.actor.runNow(lost)), e => e instanceof ActorRefusal, `${label}: the item is gone: a named refusal`);
  }
});

console.log(`${passed} tests passed`);

// The larder (game/gaps/larder): farm and food items, crop and cake blocks, the rules, the growth in the real simulation, and the runtime against a stand-in game.
// No browser. Run: node tests/larder.mjs
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {items, ITEM, recipes} from "../src/game/items.js";
import {blocks, ID} from "../src/game/blocks.js";
import {itemDesc} from "../src/game/describe.js";
import {MAX_DESC_WORDS} from "../src/game/descriptions.js";
import {iconPixels} from "../src/game/icons.js";
import {Player, PLAYER} from "../src/game/player.js";
import {Pixmap, makeRng, hashString} from "../src/game/textures/core.js";
import {Sim} from "../src/game/sim.js";
import {registerLarderSfx} from "../src/game/gaps/larder/sounds.js";
import {larderTileRecipes, LARDER_CUTOUT} from "../src/game/gaps/larder/tiles.js";
import {stageKeys, GRASS_SEED_CHANCE, WHEAT_SEED_CHANCE} from "../src/game/gaps/larder/blockdefs.js";
import {HUNGER} from "../src/game/gaps/larder/items.js";
import {
  CROP_STAGE_SECONDS, WET_SPEED, SOIL_DRY_SECONDS, CAKE_SLICES, SLICE_HUNGER, GILDED,
  ripenDelay, canPlantOn, roomForSeed, isGrowing, wateredPatch, cakeKey, afterBite, cakeBox, healed,
} from "../src/game/gaps/larder/rules.js";
import {Larder} from "../src/game/gaps/larder/runtime.js";
import {Gaps} from "../src/game/gaps/index.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const def = key => items[ITEM[key]];
const NEW_ITEMS = ["wheat_seeds", "carrot", "potato", "baked_potato", "cookie", "cake", "fertilizer", "watering_can", "gilded_apple"];
/** Items with no recipe: found, dropped or planted. */
const FOUND = new Set(["wheat_seeds", "carrot", "potato"]);

test("every new item has a short description, an icon (a placed block draws from its tiles) and a recipe or a find spot", () => {
  for (const key of NEW_ITEMS) {
    const d = def(key);
    assert.ok(d, `${key} registered`);
    const text = itemDesc(d.id);
    assert.ok(text && text.split(/\s+/).length <= MAX_DESC_WORDS, `${key}: ${text}`);
    let opaque = 0;
    const px = iconPixels(d, 16);
    for (let i = 3; i < px.length; i += 4) if (px[i] > 100) opaque++;
    assert.ok(opaque > 40, `${key}: ${opaque} icon pixels`);
    if (!FOUND.has(key)) assert.ok(recipes.some(r => r.out === key), `${key} has a recipe`);
  }
});

test("the foods feed the hunger bar and use the existing eating system (kind food with hunger points)", () => {
  for (const [key, hunger] of Object.entries(HUNGER)) { assert.equal(def(key).kind, "food"); assert.equal(def(key).hunger, hunger); }
  assert.equal(def("gilded_apple").kind, "food");
  assert.equal(def("gilded_apple").heal, GILDED.heal);
  assert.ok(def("baked_potato").hunger > def("potato").hunger, "baking helps");
  assert.deepEqual(recipes.find(r => r.out === "baked_potato").in, [["potato", 1]]);
});

test("seeds and roots name the sprout they plant, and that block exists", () => {
  assert.equal(def("wheat_seeds").crop, "crop_wheat_sprout");
  assert.equal(def("carrot").crop, "crop_carrot_sprout");
  assert.equal(def("potato").crop, "crop_potato_sprout");
  for (const key of ["wheat_seeds", "carrot", "potato"]) assert.ok(ID[def(key).crop] > 0, key);
});

test("carrot and potato come in three stages that ripen one into the next, and the ripe plant drops the food", () => {
  for (const crop of ["carrot", "potato"]) {
    const [sprout, young, ripe] = stageKeys(crop).map(k => blocks[ID[k]]);
    assert.equal(sprout.ripens, young.key);
    assert.equal(young.ripens, ripe.key);
    assert.equal(ripe.ripens, undefined, "ripe is the last stage");
    assert.deepEqual(sprout.ripenIn, CROP_STAGE_SECONDS);
    assert.equal(ripe.drop, crop);
    assert.ok(ripe.dropMax > ripe.dropMin);
    assert.ok(sprout.boxes[0][4] < young.boxes[0][4] && young.boxes[0][4] < ripe.boxes[0][4], "taller each stage");
    for (const b of [sprout, young, ripe]) { assert.equal(b.noItem, true); assert.equal(b.attached, "floor"); assert.equal(b.replaceable, true); }
  }
});

test("the wheat that already existed grows too, and wheat, young wheat and the grasses give seeds back", () => {
  assert.equal(blocks[ID.crop_wheat_sprout].ripens, "crop_wheat_young");
  assert.equal(blocks[ID.crop_wheat_young].ripens, "crop_wheat");
  assert.deepEqual(blocks[ID.crop_wheat].bonusDrop, ["wheat_seeds", WHEAT_SEED_CHANCE]);
  assert.deepEqual(blocks[ID.crop_wheat_young].bonusDrop, ["wheat_seeds", 1]);
  for (const k of ["tallgrass", "grass_short", "grass_tall"]) assert.deepEqual(blocks[ID[k]].bonusDrop, ["wheat_seeds", GRASS_SEED_CHANCE]);
  assert.ok(ITEM[blocks[ID.crop_wheat].bonusDrop[0]] > 0, "the seed item exists");
});

test("wet soil is crop soil that dries back, and the new blocks make no block item (ids of later items never move)", () => {
  const wet = blocks[ID.tilled_wet];
  assert.equal(wet.ripens, "tilled");
  assert.deepEqual(wet.ripenIn, SOIL_DRY_SECONDS);
  assert.equal(wet.drop, "dirt");
  for (const b of blocks.filter(b => b.key === "tilled_wet" || b.key.startsWith("cake") || /^crop_(carrot|potato)/.test(b.key))) assert.equal(b.noItem, true, b.key);
});

test("the cake is one block per slice left: the whole cake is the item, a slice never drops anything, and it shrinks from the west", () => {
  assert.equal(def("cake").kind, "block");
  assert.equal(def("cake").block, ID.cake);
  for (let left = 1; left <= CAKE_SLICES; left++) {
    const b = blocks[ID[cakeKey(left)]];
    assert.equal(b.slices, left);
    assert.equal(b.item, "cake");
    assert.equal(b.shape, "box");
    assert.deepEqual(b.boxes[0].slice(0, 6), cakeBox(left).slice(0, 6));
    assert.equal(b.dropChance, left === CAKE_SLICES ? undefined : 0, `cake ${left}`);
  }
  assert.equal(blocks[ID.cake].slices, CAKE_SLICES);
  assert.ok(ID.cake_1 > 0 && ID.cake_6 > 0 && ID.cake_7 === undefined);
});

test("rules: ripening time, wet soil, planting, growing blocks, the watered patch, cake steps, healing", () => {
  assert.equal(ripenDelay({ripenIn: [30, 30]}, "tilled", 0), 30);
  assert.equal(ripenDelay({ripenIn: [30, 30]}, "tilled", 1), 60);
  assert.equal(ripenDelay({ripenIn: [30, 30]}, "tilled_wet", 1), 60 * WET_SPEED);
  assert.equal(ripenDelay({ripenIn: [30, 30]}, null, 0.5), 45);
  assert.ok(canPlantOn("tilled", true) && canPlantOn("tilled_wet", true));
  assert.ok(!canPlantOn("dirt", true) && !canPlantOn("grass", true) && !canPlantOn("tilled", false));
  assert.ok(isGrowing({key: "crop_carrot_sprout", ripens: "x"}) && isGrowing({key: "sprout_a"}) && isGrowing({key: "oak_sapling", grows: "oak"}));
  assert.ok(!isGrowing({key: "crop_wheat"}) && !isGrowing(blocks[ID.stone]));
  assert.ok(roomForSeed(null) && roomForSeed(blocks[ID.tallgrass]));
  assert.ok(!roomForSeed(blocks[ID.crop_carrot_sprout]) && !roomForSeed(blocks[ID.crop_wheat]) && !roomForSeed(blocks[ID.sprout_a]) && !roomForSeed(blocks[ID.stone]) && !roomForSeed(blocks[ID.water_8]));
  assert.deepEqual(wateredPatch(0), [[0, 0]]);
  assert.equal(wateredPatch(1).length, 9);
  assert.equal(cakeKey(7), "cake");
  assert.equal(cakeKey(3), "cake_3");
  assert.equal(afterBite(7), "cake_6");
  assert.equal(afterBite(1), null);
  assert.deepEqual(cakeBox(7).slice(0, 6), [1, 0, 1, 15, 8, 15]);
  assert.deepEqual(cakeBox(5).slice(0, 6), [5, 0, 1, 15, 8, 15]);
  assert.equal(cakeBox(5)[6][1], "cake_cut");
  assert.equal(cakeBox(7)[6][1], "cake_side");
  assert.equal(healed(12, 8, 20), 20);
  assert.equal(healed(5, 8, 20), 13);
});

test("tiles: every tile name the blocks use is painted, the plants are cutouts and paint only alpha 0 or 255", () => {
  const recipesByName = larderTileRecipes();
  for (const b of blocks) if (b.key.startsWith("cake") || b.key === "tilled_wet" || /^crop_(carrot|potato)/.test(b.key)) for (const n of b.tileNames) if (n && n !== "dirt") assert.ok(recipesByName[n], `${b.key}: tile ${n}`); // dirt is the old soil tile
  for (const [name, paint] of Object.entries(recipesByName)) {
    const t = new Pixmap(new Uint8ClampedArray(1024), true);
    paint(t, [128, 128, 128], makeRng(hashString(name)), name);
    const alphas = new Set(Array.from({length: 256}, (_, i) => t.d[i * 4 + 3]));
    if (LARDER_CUTOUT.has(name)) { assert.ok([...alphas].every(a => a === 0 || a === 255), `${name} alpha ${[...alphas]}`); assert.ok(alphas.has(255) && alphas.has(0), name); }
    else assert.deepEqual([...alphas], [255], `${name} is opaque`);
  }
});

test("the sounds register", () => {
  const names = [];
  registerLarderSfx((n, run) => { names.push(n); assert.equal(typeof run, "function"); }, {tone() {}, noise() {}});
  for (const n of ["seed_sow", "can_pour", "fertilize", "gilded_chime"]) assert.ok(names.includes(n), n);
});

/** A small world on a Map, enough for the real Sim: solid ground at y 0, everything else air until set. */
function fakeWorld(unloaded = new Set()) {
  const cells = new Map();
  const w = {
    cells, unloaded,
    getBlock(x, y, z) { return unloaded.has(`${x},${z}`) ? -1 : cells.get(`${x},${y},${z}`) ?? (y <= 0 ? ID.dirt : 0); },
    setBlock(x, y, z, id) { const old = w.getBlock(x, y, z); if (old === -1) return -1; cells.set(`${x},${y},${z}`, id); return old; },
    getLight() { return {sky: 15, block: 0}; }, // open sky: crops grow only in the light (fields/rules.js)
  };
  return w;
}
const newSim = world => new Sim(world, {onBreak() {}, sound() {}, quench() {}});
/** Steps a sim `seconds` of game time in frame-sized steps. */
function run(sim, seconds, dt = 0.05) { for (let t = 0; t < seconds; t += dt) sim.update(dt); }
/** Seconds until a crop planted at (0, 1, 0) is ripe, in steps of 0.5 s (capped). */
function secondsToRipe(world, sim, cap = 400) { for (let t = 0; t < cap; t += 0.5) { if (world.getBlock(0, 1, 0) === ID.crop_carrot) return t; run(sim, 0.5); } return Infinity; }

test("simulation: a carrot sprout grows to young and then ripe by itself, in the time the rules give", () => {
  const w = fakeWorld(), sim = newSim(w), lo = CROP_STAGE_SECONDS[0] * 2, hi = (CROP_STAGE_SECONDS[0] + CROP_STAGE_SECONDS[1]) * 2 + 1;
  w.setBlock(0, 0, 0, ID.tilled);
  sim.set(0, 1, 0, ID.crop_carrot_sprout);
  run(sim, CROP_STAGE_SECONDS[0] - 1);
  assert.equal(w.getBlock(0, 1, 0), ID.crop_carrot_sprout, "not before the least time");
  const t = secondsToRipe(w, sim);
  assert.ok(t + CROP_STAGE_SECONDS[0] - 1 >= lo - 1 && t + CROP_STAGE_SECONDS[0] <= hi, `ripened after ${t + CROP_STAGE_SECONDS[0] - 1} s`);
  run(sim, 200);
  assert.equal(w.getBlock(0, 1, 0), ID.crop_carrot, "ripe stays ripe");
});

test("simulation: the same crop on wet soil ripens in about half the time, and the soil dries back to dry soil", () => {
  const slow = [], fast = [];
  for (let trial = 0; trial < 6; trial++) {
    for (const [wet, into] of [[false, slow], [true, fast]]) {
      const w = fakeWorld(), sim = newSim(w);
      w.setBlock(0, 0, 0, wet ? ID.tilled_wet : ID.tilled);
      sim.set(0, 1, 0, ID.crop_carrot_sprout);
      into.push(secondsToRipe(w, sim));
    }
  }
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  assert.ok(mean(fast) < mean(slow) * 0.7, `wet ${mean(fast)} s, dry ${mean(slow)} s`);
  const w = fakeWorld(), sim = newSim(w);
  sim.set(0, 0, 0, ID.tilled_wet);
  run(sim, SOIL_DRY_SECONDS[0] + SOIL_DRY_SECONDS[1] + 1);
  assert.equal(w.getBlock(0, 0, 0), ID.tilled, "dried");
});

test("simulation: scheduling a growth job sooner moves it up; later ones are ignored; other jobs keep the first time", () => {
  const w = fakeWorld(), sim = newSim(w);
  w.setBlock(0, 0, 0, ID.tilled);
  sim.set(0, 1, 0, ID.crop_carrot_sprout); // queued 30 to 60 s out
  sim.schedule(0, 1, 0, 2, "grow");
  run(sim, 3);
  assert.equal(w.getBlock(0, 1, 0), ID.crop_carrot_young, "hurried");
  const before = [...sim.scheduled.values()];
  sim.schedule(0, 1, 0, 500, "grow");
  assert.deepEqual([...sim.scheduled.values()], before, "a later time changes nothing");
  sim.schedule(5, 5, 5, 1, "update"); sim.schedule(5, 5, 5, 0.1, "update");
  assert.equal(sim.scheduled.get("update:5,5,5"), sim.tick + 20, "other kinds still keep the first time");
});

test("simulation: a crop in an unloaded chunk waits and keeps growing once the chunk is back", () => {
  const w = fakeWorld(), sim = newSim(w);
  w.setBlock(0, 0, 0, ID.tilled);
  sim.set(0, 1, 0, ID.crop_carrot_sprout);
  w.unloaded.add("0,0");
  run(sim, 120);
  w.unloaded.clear();
  assert.equal(w.getBlock(0, 1, 0), ID.crop_carrot_sprout, "nothing happened while it was away");
  run(sim, 30);
  assert.equal(w.getBlock(0, 1, 0) === ID.crop_carrot_young || w.getBlock(0, 1, 0) === ID.crop_carrot, true, "grew once back");
});

/** A stand-in game for the runtime: a real Sim over a Map world, a pack, a player, and recorded sounds, messages and particles. */
function fakeGame({mode = "survival", hunger = 10, health = PLAYER.maxHealth, hit = null} = {}) {
  const world = fakeWorld(), log = {sounds: [], said: [], bursts: 0, eaten: 0, swings: 0};
  const sim = newSim(world);
  const g = {
    log, world, sim,
    player: {mode, hunger, saturation: 0, health, sneaking: false, eye: [0, 5, 0], dir: [0, -1, 0], feed: Player.prototype.feed}, // eating goes through the real Player.feed
    inventory: {selected: 0, slots: [null], get held() { return this.slots[0]; }, takeOne() { const s = this.slots[0]; s.n--; if (s.n <= 0) this.slots[0] = null; }},
    hand: {swingNow() { log.swings++; }, eatNow() { log.eaten++; }},
    particles: {burst() { log.bursts++; }},
    sound: n => log.sounds.push(n),
    say: t => log.said.push(t),
  };
  world.raycast = () => hit;
  return g;
}
/** Puts an item stack in the hand (with its full durability) and returns its definition. */
function give(g, key, n = 1) { const d = def(key); g.inventory.slots[0] = d.dur ? {id: d.id, n, dur: d.dur} : {id: d.id, n}; return d; }
const target = (g, x, y, z) => ({x, y, z, id: g.world.getBlock(x, y, z), ny: 1});

test("seeds and a carrot plant on tilled soil only, take one from the pack, and a carrot on other ground is left to be eaten", () => {
  const g = fakeGame(), larder = new Larder(g);
  g.world.setBlock(0, 0, 0, ID.tilled);
  const seeds = give(g, "wheat_seeds", 2);
  assert.equal(larder.use(target(g, 0, 0, 0), seeds), true);
  assert.equal(g.world.getBlock(0, 1, 0), ID.crop_wheat_sprout);
  assert.equal(g.inventory.held.n, 1);
  assert.ok(g.log.sounds.includes("seed_sow"));
  assert.equal(larder.use(target(g, 0, 0, 0), seeds), false, "the cell is taken");
  assert.equal(larder.use(target(g, 3, 0, 3), seeds), false, "dirt is not crop soil");
  const carrot = give(g, "carrot");
  assert.equal(larder.use(target(g, 3, 0, 3), carrot), false, "not handled: interact.js eats it");
  g.world.setBlock(2, 0, 0, ID.tilled_wet);
  assert.equal(larder.use(target(g, 2, 0, 0), carrot), true);
  assert.equal(g.world.getBlock(2, 1, 0), ID.crop_carrot_sprout, "wet soil takes it too");
  assert.equal(g.inventory.held, null);
  const creative = fakeGame({mode: "creative"}), lc = new Larder(creative);
  creative.world.setBlock(0, 0, 0, ID.tilled);
  lc.use(target(creative, 0, 0, 0), give(creative, "potato", 1));
  assert.equal(creative.inventory.held.n, 1, "creative keeps the stack");
});

test("fertilizer brings a crop on a stage at once (aimed at the plant or the soil under it), and leaves a ripe crop and other blocks alone", () => {
  const g = fakeGame(), larder = new Larder(g);
  g.world.setBlock(0, 0, 0, ID.tilled);
  g.sim.set(0, 1, 0, ID.crop_potato_sprout);
  const f = give(g, "fertilizer", 3);
  assert.equal(larder.use(target(g, 0, 1, 0), f), true);
  assert.equal(g.world.getBlock(0, 1, 0), ID.crop_potato_young);
  assert.equal(larder.use(target(g, 0, 0, 0), f), true, "aimed at the soil");
  assert.equal(g.world.getBlock(0, 1, 0), ID.crop_potato);
  assert.equal(g.inventory.held.n, 1);
  assert.equal(larder.use(target(g, 0, 1, 0), f), false, "ripe: not handled");
  assert.equal(larder.use(target(g, 5, 0, 5), f), false, "dirt: not handled");
  assert.equal(g.inventory.held.n, 1, "nothing spent on those");
  assert.ok(g.log.sounds.filter(s => s === "fertilize").length === 2 && g.log.bursts === 2);
});

test("fertilizer grows a seedling to a young sprout", () => {
  const g = fakeGame(), larder = new Larder(g);
  g.world.setBlock(0, 1, 0, ID.sprout_a);
  assert.equal(larder.use(target(g, 0, 1, 0), give(g, "fertilizer")), true);
  assert.equal(g.world.getBlock(0, 1, 0), ID.sprout_b);
});

test("the Watering Can wets a 3 x 3 patch, hurries the crops on it, never runs dry and has no durability", () => {
  const g = fakeGame(), larder = new Larder(g);
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) g.world.setBlock(x, 0, z, ID.tilled);
  g.world.setBlock(2, 0, 0, ID.tilled);
  g.sim.set(0, 1, 0, ID.crop_carrot_sprout);
  const can = give(g, "watering_can");
  assert.equal(can.dur, undefined, "no wear, no water level");
  assert.equal(g.inventory.held.dur, undefined);
  assert.equal(larder.use(target(g, 0, 1, 0), can), true, "aimed at the crop");
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) assert.equal(g.world.getBlock(x, 0, z), ID.tilled_wet);
  assert.equal(g.world.getBlock(2, 0, 0), ID.tilled, "outside the patch");
  assert.ok(g.log.sounds.includes("can_pour") && g.log.bursts === 1);
  run(g.sim, 35); // hurried: the sprout is a young plant well inside a dry stage's 30 to 60 s
  assert.notEqual(g.world.getBlock(0, 1, 0), ID.crop_carrot_sprout);
  larder.use(target(g, 0, 0, 0), can);
  assert.equal(g.log.said.at(-1), "The soil is already wet");
  assert.equal(larder.use(target(g, 2, 0, 0), can), true, "again and again");
  assert.equal(g.world.getBlock(2, 0, 0), ID.tilled_wet);
  assert.equal(larder.use(target(g, 5, 0, 5), can), false, "dirt: not handled");
  assert.equal(larder.use(null, can), false);
});

test("cake: each right click eats a slice (two hunger), the block shrinks, the last bite removes it, a full bar refuses, sneaking with a block places instead", () => {
  const g = fakeGame({hunger: 0}), larder = new Larder(g);
  g.sim.set(0, 1, 0, ID.cake);
  for (let left = CAKE_SLICES; left >= 1; left--) {
    assert.equal(larder.use(target(g, 0, 1, 0), null), true);
    assert.equal(g.world.getBlock(0, 1, 0), left > 1 ? ID[cakeKey(left - 1)] : 0, `after bite ${CAKE_SLICES - left + 1}`);
  }
  assert.equal(g.player.hunger, CAKE_SLICES * SLICE_HUNGER);
  assert.equal(g.log.eaten, CAKE_SLICES);
  assert.ok(g.log.sounds.every(s => s === "eat_bread"));
  const full = fakeGame({hunger: 20}), lf = new Larder(full);
  full.sim.set(0, 1, 0, ID.cake);
  assert.equal(lf.use(target(full, 0, 1, 0), null), true);
  assert.equal(full.world.getBlock(0, 1, 0), ID.cake, "a full bar leaves the cake");
  assert.equal(full.log.said.at(-1), "Not hungry");
  full.player.hunger = 0; full.player.sneaking = true;
  assert.equal(lf.use(target(full, 0, 1, 0), def("stone")), false, "sneaking with a block: placing goes on");
  assert.equal(lf.use(target(full, 0, 1, 0), null), true, "sneaking with an empty hand still eats");
});

test("the Gilded Apple heals and feeds, works on a full bar when hurt, refuses when both are full, and is used up", () => {
  const g = fakeGame({hunger: 20, health: 5}), larder = new Larder(g), apple = give(g, "gilded_apple", 2);
  assert.equal(larder.use(null, apple), true);
  assert.equal(g.player.health, 5 + GILDED.heal);
  assert.equal(g.inventory.held.n, 1);
  assert.ok(g.log.sounds.includes("gilded_chime"));
  g.player.health = PLAYER.maxHealth;
  assert.equal(larder.use(null, apple), true);
  assert.equal(g.inventory.held.n, 1, "both full: kept");
  assert.equal(g.log.said.at(-1), "Not hungry");
  g.player.hunger = 4;
  larder.use(null, apple);
  assert.equal(g.player.hunger, 4 + GILDED.hunger);
  assert.equal(g.inventory.held, null);
});

test("other items and empty-handed clicks on other blocks are not handled", () => {
  const g = fakeGame(), larder = new Larder(g);
  assert.equal(larder.use(null, null), false);
  assert.equal(larder.use(target(g, 0, 0, 0), null), false);
  assert.equal(larder.use(target(g, 0, 0, 0), give(g, "pebble")), false);
  assert.equal(larder.use(null, give(g, "fertilizer")), false);
});

test("the Gaps seam passes the larder's clicks through", () => {
  const g = fakeGame({hunger: 0});
  g.world.setBlock(0, 0, 0, ID.tilled);
  g.timeOfDay = 0.25; g.input = {down: new Set(), isDown() { return false; }}; g.interact = {get held() { return null; }};
  const gaps = new Gaps(g);
  assert.equal(gaps.use(target(g, 0, 0, 0), give(g, "carrot")), true);
  assert.equal(g.world.getBlock(0, 1, 0), ID.crop_carrot_sprout);
});

test("the larder registers its items at the very end of items.js, never inside registerGapItems, so saved item ids never move", () => {
  const read = rel => readFileSync(new URL(rel, import.meta.url), "utf8");
  assert.ok(!read("../src/game/gaps/index.js").includes("registerLarderItems"), "gaps/index.js must not register the larder items");
  const itemsJs = read("../src/game/items.js"), call = "registerLarderItems({item, R, TIERS, HEAD, STATION});";
  assert.ok(itemsJs.includes(call), "items.js registers the larder items");
  assert.ok(itemsJs.indexOf(call) > itemsJs.indexOf("registerGapItems({"), "the larder registers after registerGapItems, which sits before the Moon and underground items");
  assert.ok(itemsJs.indexOf(call) > itemsJs.indexOf("registerUndergroundItems(item"), "the larder registers after the underground items");
});

console.log(`${passed} larder tests passed`);

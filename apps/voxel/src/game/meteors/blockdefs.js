/**
 * Blocks, items and recipes of the meteor storms (storm.js, runtime.js): the Asteroid Chunk left in a crater, Asteroid Ore from it, Asteroid Ingots, the four-piece
 * Asteroid armour and the Asteroid Laser (its design is arsenal/designs.js METEOR_WEAPONS, its item is registered here with arsenal/items.js `registerWeapons`).
 * blocks.js calls `registerMeteorBlocks(def)` and items.js `defineMeteorItems(item, blocks, R)` once, at their very end, so no older id moves (tests/registry_ids.mjs).
 * Every key starts with `mt_`.
 */
import {registerWeapons} from "../arsenal/items.js";
import {METEOR_WEAPONS} from "../arsenal/designs.js";

/** Hardness (seconds of a bare hand, scaled by the tool) of a chunk: harder than iron ore, so it takes a real pickaxe (tier 2). */
const CHUNK_HARDNESS = 3.4;
/** Ore dropped by one chunk (least, most). */
const ORE_DROP = {min: 1, max: 3};
/** Light (0..15) of a chunk: a faint red glow of heat, so a crater field shows up at night. */
const CHUNK_LIGHT = 4;
/** Ore smelted into one ingot in a kiln. */
const ORE_PER_INGOT = 2;
/** What the Asteroid Laser takes: ingots and glow dust (and one lens). */
const LASER_INGOTS = 4, LASER_DUST = 3;
/** The armour set: names, points per slot (head, chest, legs, feet), wear per piece, colours (plate, accent), and ingots per recipe. A step above crystal. */
const ARMOR = {names: ["Asteroid Helm", "Asteroid Plate", "Asteroid Leggings", "Asteroid Boots"], keys: ["mt_helm", "mt_plate", "mt_greaves", "mt_boots"], slots: ["head", "chest", "legs", "feet"],
  points: [4, 8, 7, 4], wear: 640, c1: "#6a5f82", c2: "#ff9a4a", cost: [5, 8, 7, 4], icons: ["helmet", "vest", "legs", "boots"], boots: {fall: 0.5, hotfoot: true}};

/**
 * Command. Registers the meteor block (late and without an automatic item: the item is made in `defineMeteorItems`).
 *
 * @param {Function} def - the registry's def(key, name, tiles, options)
 */
export function registerMeteorBlocks(def) {
  def("mt_asteroid", "Asteroid Chunk", "mt_asteroid", {late: true, noItem: true, mtItem: true, hardness: CHUNK_HARDNESS, tier: 2, sound: "stone", color: "#5a5068", light: CHUNK_LIGHT, shiny: true,
    drop: "mt_ore", dropMin: ORE_DROP.min, dropMax: ORE_DROP.max, cat: "ores", desc: "Space rock from a meteor storm. Mine it for Asteroid Ore."});
}

/** Light (0..15) of a hot meteorite: a strong orange glow, so a fresh crater lights the night; it fades to CHUNK_LIGHT when the rock cools. */
const HOT_LIGHT = 11;
/** Seconds a fresh meteorite stays hot: 5 minutes. A storm lasts 180 s and a day is 720 s, so the rocks stay hot while the player walks over and mines the field, and are cool again long before the next night. */
export const HOT_COOL_S = 300;
/** The tile a hot meteorite wears: Slagrock's red-hot cracks (an existing tile: the block tile array is at its WebGL2 limit of layers). */
const HOT_TILE = "slagrock";

/**
 * Command. Registers the Hot Meteorite block. Called at the very END of blocks.js (after every other registration) so no older block id moves (tests/registry_ids.mjs).
 * It has no item of its own: item ids after the spawn eggs (summon/register.js) would have to be registered from there, and nobody carries a burning rock; mining it gives Asteroid Ore.
 * A meteor now leaves hot rock (runtime.js `land`); it burns whoever touches it (heat.js) and cools into an Asteroid Chunk after HOT_COOL_S, or at once beside a water source (sim.js).
 *
 * @param {Function} def - the registry's def(key, name, tiles, options)
 */
export function registerHotMeteorBlock(def) {
  def("mt_hot", "Hot Meteorite", HOT_TILE, {late: true, noItem: true, hardness: CHUNK_HARDNESS, tier: 2, sound: "stone", color: "#d4561e", light: HOT_LIGHT, hot: true,
    cools: {to: "mt_asteroid", in: HOT_COOL_S}, drop: "mt_ore", dropMin: ORE_DROP.min, dropMax: ORE_DROP.max, cat: "ores",
    desc: "Glowing hot rock from a meteor. Too hot to touch! It cools in a few minutes, or at once beside water. Asteroid Boots let you stand on it."});
}

/**
 * Command. Registers the items of the meteor storms and their recipes.
 *
 * @param {Function} item - the registry's item(key, name, kind, options)
 * @param {object[]} blocks - the block registry
 * @param {Function} R - the registry's recipe function R(out, n, ingredients, station)
 */
export function defineMeteorItems(item, blocks, R) {
  for (const b of blocks) if (b.mtItem) item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  item("mt_ore", "Asteroid Ore", "material", {icon: {kind: "iron_lump", c1: "#6a5f82"}, desc: "Dark metal with an orange vein. Smelt two in a furnace."});
  item("mt_ingot", "Asteroid Ingot", "material", {icon: {kind: "iron_ingot", c1: "#8a7ca8"}, desc: "A violet-grey bar. It hums a little when you hold it."});
  R("mt_ingot", 1, [["mt_ore", ORE_PER_INGOT]], "kiln");
  ARMOR.keys.forEach((key, i) => {
    item(key, ARMOR.names[i], "armor", {slot: ARMOR.slots[i], defense: ARMOR.points[i], dur: ARMOR.wear, stack: 1, icon: {kind: ARMOR.icons[i], c1: ARMOR.c1, c2: ARMOR.c2}, ...(i === 3 ? ARMOR.boots : {}),
      desc: i === 3 ? "Asteroid metal boots. Halve falls and stand on hot meteorite." : "Armour of asteroid metal. Better than crystal."});
    R(key, 1, [["mt_ingot", ARMOR.cost[i]]], "forge");
  });
  registerWeapons(item, METEOR_WEAPONS);
  R("asteroid_laser", 1, [["mt_ingot", LASER_INGOTS], ["lens", 1], ["glow_dust", LASER_DUST]], "forge");
}

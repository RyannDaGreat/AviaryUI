/**
 * Items and recipes of the sundries. `registerSundryItems(item, R, blocks, ITEM)` runs once at the very end of items.js, so saved item ids
 * never move: it makes one block item per root block (`sundry: true`, see blockdefs.js) and adds the recipes, most of them at the new stations.
 */
import {COPPER_STAGES, GLAZE_COLOURS} from "./catalog.js";

/** Dye colours a cauldron bath can give eight fluff at once (white is the undyed fluff; gray comes from black dye). */
const BATH_COLOURS = ["red", "orange", "yellow", "green", "teal", "blue", "purple", "pink"];
/** Fluff dyed in one bath, and carpets one fluff weaves into at a loom (by hand: two fluff make three carpets). */
const BATH_FLUFF = 8, LOOM_CARPETS = 4;
/** Copper blocks one salt soak in a cauldron ages a step at once. */
const BRINE_BATCH = 4;
/** Shards of the crystal caves; the whetstone grinds one into glow dust. */
const SHARD_COLOURS = ["rose", "amber", "jade", "teal", "azure", "violet"];
/** Tinker upgrades: tier key -> [next tier key, the metal it costs, how many]. */
const UPGRADE = {copper: ["iron", "iron_ingot", 2], iron: ["slag", "slag_steel", 2], slag: ["frostgem", "frostgem", 2]};
/** Worn pieces the tinker table upgrades (by tier key prefix). */
const WORN = ["cap", "vest", "boots", "legs"];

/**
 * Command. Registers the sundry block items and every recipe.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 * @param {Array<object>} blocks - the block registry
 * @param {Record<string, number>} ITEM - item key to id (read to skip upgrades whose items do not exist)
 */
export function registerSundryItems(item, R, blocks, ITEM) {
  for (const b of blocks) if (b.sundry) item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  const has = k => ITEM[k] !== undefined;

  // the stations themselves
  R("cauldron", 1, [["iron_ingot", 7]], "bench");
  R("whetwheel", 1, [["stone", 2], ["#plank", 2], ["stick", 2]], "bench");
  R("stone_saw", 1, [["iron_ingot", 1], ["stone", 3]], "bench");
  R("loom", 1, [["#plank", 2], ["fiber", 4], ["stick", 2]], "bench");
  R("tinker_table", 1, [["#plank", 4], ["iron_ingot", 2]], "bench");
  R("fletch_bench", 1, [["#plank", 4], ["feather", 2]], "bench");
  R("map_table", 1, [["#plank", 4], ["fiber", 2], ["dye_black", 1]], "bench");
  R("compost_bin", 1, [["#plank", 6]], "bench");
  R("anvil", 1, [["iron_ingot", 9]], "bench");
  R("bell", 1, [["copper_ingot", 5], ["#plank", 3]], "bench");

  // cauldron: syrup, stew, bulk dye baths
  R("syrup_block", 1, [["berries", 4], ["jelly", 1]], "cauldron");
  R("glow_stew", 3, [["glowcap", 2], ["berries", 1]], "cauldron");
  for (const c of BATH_COLOURS) R(`fluff_${c}`, BATH_FLUFF, [["fluff_white", BATH_FLUFF], [`dye_${c}`, 1]], "cauldron");
  R("fluff_gray", BATH_FLUFF, [["fluff_white", BATH_FLUFF], ["dye_black", 1]], "cauldron");

  // whetstone wheel: grinding
  R("gravel", 1, [["rubble", 1]], "grind");
  R("sand", 1, [["gravel", 1]], "grind");
  R("pebble", 9, [["stone", 1]], "grind");
  for (const c of SHARD_COLOURS) R("glow_dust", 2, [[`shard_${c}`, 1]], "grind");

  // stone saw: one block makes two slabs or one stair, a brick or a polished block, two drip spikes
  const stoneFamilies = blocks.filter(b => b.shape === "stair" && b.facing === 0 && b.sound === "stone" && b.key.endsWith("_stair_n")).map(b => b.key.replace(/_stair_n$/, ""));
  const byKey = new Map(blocks.map(b => [b.key, b]));
  for (const f of new Set(stoneFamilies)) {
    if (!has(f) || byKey.get(f).solid === false) continue; // the Vine Temple's slabs and stairs share a key prefix with dg_vine, a climbable plant that drops fiber, not stone
    if (has(`${f}_slab`)) R(`${f}_slab`, 2, [[f, 1]], "saw");
    if (has(`${f}_stair`)) R(`${f}_stair`, 1, [[f, 1]], "saw");
  }
  R("stone_brick", 1, [["stone", 1]], "saw");
  R("polished", 1, [["stone", 1]], "saw");
  R("drip_spike", 2, [["drip_rock", 1]], "saw");

  // loom: rope, carpets and banners for less
  R("rope", 3, [["fiber", 3]], "loom");
  for (const b of blocks) if (b.key.startsWith("carpet_") && has(b.key) && has(`fluff_${b.key.slice(7)}`)) R(b.key, LOOM_CARPETS, [[`fluff_${b.key.slice(7)}`, 1]], "loom");
  R("banner", 1, [["tuft", 3], ["stick", 1]], "loom");

  // tinker table: a tool, weapon or worn piece moves up one metal
  for (const [from, [to, metal, n]] of Object.entries(UPGRADE)) {
    for (const kind of ["pickaxe", "hatchet", "spade", "sword", "mallet", ...WORN]) {
      if (has(`${from}_${kind}`) && has(`${to}_${kind}`)) R(`${to}_${kind}`, 1, [[`${from}_${kind}`, 1], [metal, n * (WORN.includes(kind) ? 2 : 1)]], "tinker");
    }
  }

  // fletching bench: big batches of bolts with feathers
  R("bolt", 16, [["stick", 2], ["copper_ingot", 1], ["feather", 1]], "fletch");
  if (has("heavy_bolt")) R("heavy_bolt", 12, [["iron_ingot", 1], ["stick", 2], ["feather", 1]], "fletch"); // the arsenal's ammunition (arsenal/items.js), when that module is in the build

  // map table: draw a map, or copy one
  R("wayfarer_map", 1, [["fiber", 4], ["dye_black", 1]], "maps");
  R("wayfarer_map", 2, [["wayfarer_map", 1], ["fiber", 4]], "maps");

  // compost bin: plants back to soil
  R("dirt", 1, [["fiber", 4]], "compost");
  R("dirt", 1, [["berries", 4]], "compost");
  R("peat", 1, [["dirt", 2], ["fern", 2]], "compost");

  // caves, copper, wonders, glaze, bounce
  R("drip_rock", 4, [["stone", 3], ["clay", 1]], "bench");
  R("hush_moss", 4, [["peat", 2], ["spore", 2]], "bench");
  R("glimmer_lichen", 4, [["glow_dust", 1], ["fern", 1]]);
  R("chimestone", 1, [["shard_violet", 4]], "bench");
  R("tinted_glass", 2, [["glass", 2], ["shard_violet", 1]], "kiln");
  R("path", 4, [["dirt", 4], ["gravel", 1]]);
  R("copper_fresh", 1, [["copper_ingot", 4]], "bench");
  COPPER_STAGES.slice(1).forEach(([stage], i) => R(`copper_${stage}`, BRINE_BATCH, [[`copper_${COPPER_STAGES[i][0]}`, BRINE_BATCH], ["salt", 1]], "cauldron")); // a salt soak ages copper one step
  for (const [stage] of COPPER_STAGES) R(`copper_${stage}_oiled`, 1, [[`copper_${stage}`, 1], ["grub_oil", 1]]);
  R("skybeam", 1, [["lens", 1], ["sunstone", 2], ["glass", 3], ["copper_ingot", 4]], "forge");
  R("tide_heart", 1, [["frostgem", 2], ["eel_skin", 2], ["copper_ingot", 2]], "forge");
  R("light_rod", 4, [["glow_dust", 2], ["glass", 1]], "bench");
  for (const [c] of GLAZE_COLOURS) R(`glazed_${c}`, 1, [[`plaster_${c}`, 1]], "kiln");
  R("jelly_block", 1, [["jelly", 9]]);
  R("jelly", 9, [["jelly_block", 1]]);
}

/**
 * Command. Registers the block items of the sundries added after the first ones (blockdefs.js `registerLateSundryBlocks`). summon/register.js
 * calls this after every other item registration, so no recorded item id moves.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Array<object>} blocks - the block registry
 */
export function registerLateSundryItems(item, blocks) {
  const b = blocks.find(block => block.key === "path_sand");
  item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
}

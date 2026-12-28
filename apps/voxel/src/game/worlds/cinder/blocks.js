/**
 * Blocks, items and recipes of the Cinderlands. blocks.js calls `registerCinderBlocks(def)` once at its very end and items.js `defineCinderItems(item, blocks, R)` once at its
 * end, so no older id moves (tests/registry_ids.mjs). Every block here is `late` and `noItem` for the block-item loops of items.js; the items are made in
 * `defineCinderItems`, flagged by `cnItem`. Every block key starts with `cn_` (the generator's contract).
 *
 * PALETTE: coal black and rust red for the rock, ember orange and flame yellow for what glows (caps, crystal, lamps), bone white for the bone fields, ash grey for the ground.
 * Reused from the home world: basalt, magmarock, slagrock, bone_block, cinder_glass, ashsoil and the lava blocks.
 *
 * The two things that are unique to the world and found nowhere else: the Ember Crystal (a glowing crystal that drops Ember Shards) and Cinder Ore (drops Cinder Chunks,
 * which smelt to Cinder Ingots, which forge a Cinder Pickaxe and Sword). The Cinder Frame is the one block you take the other way: it is forged at home from home materials.
 */

/** Light levels (0..15): a glowing cap, the turf under glowing trees, a crystal, a lamp, the lit gate, a spore bud, a gill. */
const LIGHT = {cap: 13, turf: 5, crystal: 12, lamp: 14, gate: 11, bud: 6, gill: 8};
/** Hardness (seconds of a bare hand, scaled by the tool): soft ground, rock, crystal, frame and brick. */
const HARD = {soft: 0.6, rock: 2.2, crystal: 1.6, ore: 3.2, brick: 2.6, frame: 3.2, wood: 1.0, cap: 0.5};
/** A reliquary is a box this big (sixteenths) inside its cell, and holds this many stacks. */
const RELIQUARY_BOX = [[1, 0, 1, 15, 12, 15]], RELIQUARY_SLOTS = 27;
/** Hunger a glowcap gives back (20 = a full bar). */
const GLOWCAP_HUNGER = 5;
/** What forging a Cinder Pickaxe costs in ingots, and the pick's and sword's numbers (a step above Slag: tier 4, speed 9; sword damage 9.5). */
const PICK = {ingots: 3, speed: 9, tier: 4, dur: 800}, SWORD = {ingots: 2, damage: 9.5, dur: 800};
/** Frames one forging makes, and what it takes (a mid-game cost: coal and iron from the mines, basalt from the deep). */
const FRAME_BATCH = 4, FRAME_COST = [["basalt", 4], ["coal", 2], ["iron_ingot", 1]];

/**
 * Command. Registers every block of the Cinderlands.
 *
 * @param {Function} def - the registry's def(key, name, tiles, options)
 */
export function registerCinderBlocks(def) {
  const own = {late: true, noItem: true, cnItem: true};
  const ground = {...own, tool: "spade", cat: "nature", hardness: HARD.soft, sound: "gravel"};
  def("cn_cinderstone", "Cinderstone", "cn_cinderstone", {...own, hardness: HARD.rock, sound: "stone", color: "#4a2e2a", cat: "stone", desc: "Dark red rock that holds heat. Building block."});
  def("cn_ash_turf", "Ash Turf", {top: "cn_ash_top", bottom: "cn_cinderstone", side: "cn_ash_side"}, {...ground, color: "#6a625c", desc: "Grey ash crust with live embers in it. Building block."});
  def("cn_glow_turf", "Glowing Turf", {top: "cn_glow_top", bottom: "cn_cinderstone", side: "cn_ash_side"}, {...ground, color: "#c8641e", light: LIGHT.turf, desc: "Ash with glowing fungus through it. Gives off light."});
  def("cn_bone_dust", "Bone Dust", "cn_bone_dust", {...ground, color: "#e6dcc4", desc: "Pale dust ground out of old bone."});
  def("cn_ember_stem", "Emberwood Stem", {top: "cn_stem_top", bottom: "cn_stem_top", side: "cn_stem_side"}, {...own, hardness: HARD.wood, tool: "axe", sound: "wood", color: "#6a3a2a", cat: "wood", desc: "The stem of a glowing fungus tree. It burns slowly and well."});
  def("cn_ember_cap", "Ember Cap", "cn_ember_cap", {...own, hardness: HARD.cap, tool: "axe", sound: "wood", color: "#ff8a2a", light: LIGHT.cap, cat: "wood", desc: "The cap of an Emberwood tree. It glows orange from the inside."});
  def("cn_gill", "Glow Gill", "cn_gill", {...own, shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0.1, tool: "any", sound: "grass", color: "#ffb04a", light: LIGHT.gill,
    replaceable: true, lightBlock: 0, cat: "plants", desc: "Thin gills that hang under an ember cap."});
  def("cn_spore_bud", "Spore Bud", "cn_spore_bud", {...own, shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0.1, tool: "any", sound: "grass", color: "#ffc860", light: LIGHT.bud,
    attached: "floor", boxes: [[4, 0, 4, 12, 10, 12]], replaceable: true, lightBlock: 0, drop: "cn_glowcap", cat: "plants", desc: "A glowing bud. Pick it for a Glowcap to eat."});

  def("cn_ember_crystal", "Ember Crystal", "cn_ember_crystal", {...own, opaque: false, alpha: "blend", lightBlock: 0, hardness: HARD.crystal, tier: 1, sound: "crystal", color: "#ff6a3a", light: LIGHT.crystal, shiny: true,
    drop: "cn_ember_shard", cat: "ores", desc: "Orange crystal from the gorges. Break it for Ember Shards."});
  def("cn_cinder_ore", "Cinder Ore", "cn_cinder_ore", {...own, hardness: HARD.ore, tier: 2, sound: "stone", color: "#a8421e", drop: "cn_cinder_chunk", cat: "ores", desc: "Cinderstone shot through with red metal. Smelt the chunks in a furnace."});

  def("cn_keep_brick", "Keep Brick", "cn_keep_brick", {...own, hardness: HARD.brick, sound: "stone", color: "#7a2a22", cat: "build", desc: "Dark red brick of the Cinder Keep, still warm."});
  def("cn_keep_floor", "Scorched Flagstone", "cn_keep_floor", {...own, hardness: HARD.brick, sound: "stone", color: "#3a2a28", cat: "build", desc: "Black flagstones with a scorch mark where something stood."});
  def("cn_ember_lamp", "Ember Lamp", "cn_ember_lamp", {...own, light: LIGHT.lamp, hardness: HARD.wood, sound: "metal", color: "#ffb04a", cat: "light", desc: "A cage of black iron round a lump of glowing ember crystal."});
  def("cn_reliquary", "Reliquary", {top: "cn_reliquary_top", bottom: "cn_keep_brick", side: "cn_reliquary_side"}, {...own, shape: "box", boxes: RELIQUARY_BOX, opaque: false, lightBlock: 0, hardness: HARD.brick, sound: "stone",
    container: RELIQUARY_SLOTS, loot: "cinder_keep", color: "#7a2a22", cat: "function", desc: "A stone box with a brass lid. Holds loot."});

  def("cn_frame", "Cinder Frame", "cn_frame", {...own, hardness: HARD.frame, sound: "stone", color: "#5a2a22", cat: "function", desc: "Fourteen make a Cinder Gate. Light it with Flint and Steel."});
  def("cn_gate", "Gate Light", "cn_gate", {late: true, noItem: true, shape: "cube", solid: false, opaque: false, alpha: "blend", lightBlock: 0, hardness: -1, drop: null, sound: "glass", color: "#ff8a2a", light: LIGHT.gate,
    replaceable: false, cat: "function", desc: "The lit opening of a Cinder Gate. Walk in and hold still."});
}

/**
 * Command. Registers the items of the Cinderlands: one per block flagged `cnItem`, the shards, chunks and ingots, the Glowcap, the Cinder Pickaxe and Sword; and the recipes.
 *
 * @param {Function} item - the registry's item(key, name, kind, options)
 * @param {object[]} blocks - the block registry
 * @param {Function} R - the registry's recipe function R(out, n, ingredients, station)
 */
export function defineCinderItems(item, blocks, R) {
  for (const b of blocks) if (b.cnItem) item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  item("cn_ember_shard", "Ember Shard", "material", {icon: {kind: "sunstone", c1: "#ff7a3a"}, desc: "A sliver of ember crystal. It stays warm in a pocket."});
  item("cn_cinder_chunk", "Cinder Chunk", "material", {icon: {kind: "iron_lump", c1: "#a8421e"}, desc: "A lump of red ore. Smelt two in a furnace."});
  item("cn_cinder_ingot", "Cinder Ingot", "material", {icon: {kind: "iron_ingot", c1: "#d8643a"}, desc: "A dull red bar that keeps a faint glow in the dark."});
  item("cn_glowcap", "Glowcap", "food", {hunger: GLOWCAP_HUNGER, icon: {kind: "food", c1: "#ffb04a"}, desc: "Edible glowing bud from the Emberwood. Restores hunger."});
  item("cn_pickaxe", "Cinder Pickaxe", "tool", {tool: "pick", speed: PICK.speed, tier: PICK.tier, dur: PICK.dur, stack: 1, icon: {kind: "pickaxe", c1: "#d8643a", c2: "#5a2a22"}, desc: "Cuts faster than slag steel. The head stays warm."});
  item("cn_sword", "Cinder Sword", "weapon", {damage: SWORD.damage, dur: SWORD.dur, stack: 1, reach: 3.4, cooldown: 0.45, icon: {kind: "sword", c1: "#d8643a", c2: "#5a2a22"}, desc: "A red blade with a dull glow along its edge."});

  R("cn_frame", FRAME_BATCH, FRAME_COST, "forge");
  R("cn_cinder_ingot", 1, [["cn_cinder_chunk", 2]], "kiln");
  R("cn_pickaxe", 1, [["cn_cinder_ingot", PICK.ingots], ["stick", 2]], "forge");
  R("cn_sword", 1, [["cn_cinder_ingot", SWORD.ingots], ["stick", 1]], "forge");
  R("cn_keep_brick", 4, [["cn_cinderstone", 4]], "bench");
  R("cn_ember_lamp", 2, [["cn_ember_shard", 1], ["iron_ingot", 1], ["stick", 1]], "bench");
  R("cn_ember_cap", 2, [["cn_ember_shard", 1], ["cn_glowcap", 1]], "bench");
}

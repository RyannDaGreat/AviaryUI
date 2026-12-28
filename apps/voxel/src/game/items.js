/**
 * Item registry and recipes for Penguin Voxel. Block items come from blocks.js (every block whose `item` is its own key);
 * everything else (materials, tools, weapons, guns, gadgets, food, ammo, armour) is defined here.
 *
 * Every definition may carry `desc`: one plain line shown in tooltips. Set it on every new item or block (see descriptions.js);
 * items without one show only their name.
 *
 * An item stack in an inventory is {id, n, dur} (dur = durability left, only for tools). Item ids are small integers.
 */
import {registerWorkItems} from "./work/items.js";
import {registerRadiationItems} from "./space/radblocks.js";
import {registerShopItems} from "./shops/items.js";
import {registerSiteItems} from "./space/moonsiteblocks.js";
import {registerTreasureItems} from "./finds/treasureitems.js";
import {registerBuddyItems} from "./buddies/items.js";
import {blocks, ID} from "./blocks.js";
import {applyStandardNames} from "./itemnames.js";
import {defineFindItems} from "./finds/items.js";
import {registerMoveGearItems} from "./gaps/movegear/items.js";
import {registerMoonItems} from "./space/moonblocks.js";
import {registerLightItems, registerLightRecipes} from "./light/blockdefs.js";
import {registerFurnitureRecipes} from "./furniture/recipes.js";
import {registerDoorRecipes} from "./doors/recipes.js";
import {registerNatureItems, registerNatureRecipes} from "./nature/items.js";
import {registerBiomes2Items} from "./biomes2/items.js";
import {defineAgeItems} from "./ages/blocks.js";
import {defineSpaceItems, registerFarWorldItems} from "./space/blocks.js";
import {registerShapeRecipes} from "./shapes/items.js";
import {registerRailRecipes} from "./rails/items.js";
import {registerMilitaryItems} from "./military/items.js";
import {registerTestlabItems} from "./testlab/items.js";
import {registerProduceItems} from "./produce/items.js";
import {registerSignalRecipes} from "./signals/blockdefs.js";
import {defineLowTideItems} from "./worlds/lowtide/blocks.js";
import {registerSundryItems} from "./sundries/items.js";
import {registerFlagItems} from "./flags/blocks.js";
import {registerArmor} from "./armor/catalog.js";
import {registerArsenalItems, registerLateArsenalItems} from "./arsenal/items.js";
import {registerDungeonItems, registerDelveItems, registerLateKindItems} from "./dungeons/items.js";
import {registerGapItems} from "./gaps/index.js";
import {registerLarderItems} from "./gaps/larder/items.js";
import {registerKeepsItems} from "./gaps/keeps/items.js";
import {registerGiantItems} from "./giants/items.js";
import {registerCabinetItems} from "./arcade/items.js";
import {registerVampireItems} from "./vampire/items.js";
import {registerGliderRackItem} from "./landmarks/gliderrack.js";
import {defineCinderItems} from "./worlds/cinder/blocks.js";
import {defineAmateriaItems} from "./worlds/amateria/blocks.js";
import {registerWeaponItems, registerMoreWeaponItems} from "./weapons/items.js";
import {defineMeteorItems} from "./meteors/blockdefs.js";
import {registerBatch3Items} from "./weapons/batch3.js";
import {registerBatch4Items} from "./weapons/batch4.js";
import {registerBatch5Items} from "./weapons/batch5.js";
import {registerBatch6Items} from "./weapons/batch6.js";
import {registerBatch7Items} from "./weapons/batch7.js";
import {registerBatch8Items} from "./weapons/batch8.js";
import {registerBenchItems} from "./weapons/bench.js";
import {registerFossilItems} from "./dinosaurs/fossils.js";
import {registerBowItems} from "./weapons/bows.js";
import {registerMeleeItems} from "./weapons/melee.js";
import {registerGrappleItems} from "./weapons/grapple.js";
import {registerPouchItems} from "./weapons/pouch.js";
import {registerShieldItems} from "./weapons/shield.js";
import {registerSkinItems, registerMoreSkinItems} from "./weapons/skins.js";
import {registerAttachItems} from "./weapons/attach2.js";
import {registerArmoryItems} from "./weapons/armory.js";
import {registerGardenItems} from "./garden/items.js";
import {registerFishingItems} from "./gaps/fishing/items.js";
import {registerThrowableItems} from "./throwables/items.js";
import {registerUndergroundItems, registerBiomeItems} from "./deep/biomes/items.js";
import {registerColdGear} from "./deep/biomes/cold.js";
import {registerBoatItems} from "./boats/items.js";
import {registerBalloonItems, registerSubmarineItem} from "./assembly/items.js";
import {registerSledItems, registerTobogganItem} from "./sleds/items.js";
import {registerLeisureItems} from "./leisure/items.js";
import {registerAlleyItems} from "./leisure/alleyitems.js";
import {registerChimneyItems} from "./chimneys/blockdefs.js";
import {registerReproRecipes} from "./reproduce/recipes.js";
import {registerFarmItems} from "./farm/items.js";
import {registerElevatorItems} from "./elevator/blockdefs.js";
import {registerGateItems} from "./gates/blockdefs.js";
import {registerPlagueItems} from "./plague/items.js";
import {registerBlightItems} from "./plague/blockdefs.js";
import {registerPlagueGear} from "./plague/gear.js";
import {registerTomeItems} from "./tomes/items.js";
import {EARLY_TOMES} from "./tomes/catalog.js";
import {FOCI} from "./magic/items.js";

/** @type {Array<object>} item definitions by id; id 0 is unused */
export const items = [null];
/** @type {Record<string, number>} item key to id */
export const ITEM = {};

/**
 * Command. Registers an item.
 * @param {string} key
 * @param {string} name - display name
 * @param {string} kind - block | material | tool | weapon | gun | gadget | food | ammo | armor
 * @param {object} o - extra fields. icon: {kind, c1, c2, c3} hints for the icon painter.
 * @returns {object} the definition
 */
export function item(key, name, kind, o = {}) {
  if (ITEM[key] !== undefined) throw new Error(`duplicate item key ${key}`);
  const d = {stack: 64, ...o, id: items.length, key, name, kind};
  items.push(d);
  ITEM[key] = d.id;
  return d;
}

/* ---------- block items ---------- */
for (const b of blocks) if (b.id !== 0 && !b.noItem && !b.late && ITEM[b.item] === undefined) item(b.item, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});

/* ---------- materials ---------- */
const MATERIALS = [
  ["stick", "Stick", "#a0723e"], ["coal", "Coal", "#2d2d30"], ["pebble", "Pebble", "#8a8a90"],
  ["copper_lump", "Copper Lump", "#c47a4a"], ["copper_ingot", "Copper Ingot", "#e29a62"], ["iron_lump", "Iron Lump", "#b59a86"], ["iron_ingot", "Iron Ingot", "#d4d8dc"],
  ["slag_chunk", "Slag Chunk", "#7a3b2a"], ["slag_steel", "Slag Steel", "#d84a2a"], ["sunstone", "Sunstone", "#f2a83a"], ["frostgem", "Frostgem", "#7fe0f5"],
  ["fiber", "Fiber", "#9ab864"], ["tuft", "Fluff Tuft", "#f2f2ee"], ["feather", "Feather", "#ece8dc"], ["spore", "Spore Pod", "#8a5ac8"], ["glow_dust", "Glow Dust", "#9ff5e0"],
  ["jelly", "Jelly", "#7ad8a0"], ["hide", "Hide", "#a8794c"], ["bone", "Bone", "#e3dccb"], ["chop", "Raw Chop", "#d86a5a"], ["seedling", "Seedling", "#79b84a"],
  ["gnome_coin", "Brass Coin", "#e0b040"], ["lens", "Glass Lens", "#bfe9ff"],
];
for (const [key, name, c1] of MATERIALS) item(key, name, "material", {icon: {kind: key, c1}});
for (const [k, c] of [["red", "#c8463a"], ["orange", "#e0803a"], ["yellow", "#e8c93e"], ["green", "#58a346"], ["teal", "#3aa6a0"], ["blue", "#4a74d0"], ["purple", "#8a5ac8"], ["pink", "#e88ab8"], ["black", "#2a2a2e"]])
  item(`dye_${k}`, `${k[0].toUpperCase()}${k.slice(1)} Dye`, "material", {icon: {kind: "dye", c1: c}});

/* ---------- food (hunger points restored, 20 = full bar) ---------- */
for (const [key, name, hunger, c1, extra] of [
  ["berries", "Berries", 3, "#c8283a"], ["grilled_chop", "Grilled Chop", 9, "#a8582c"], ["roasted_cap", "Roasted Cap", 5, "#c8742c"], ["glow_stew", "Glow Stew", 6, "#4fd6c0", {glow: 60}],
  ["jelly_pop", "Jelly Pop", 4, "#7ad8a0"], ["trail_loaf", "Trail Loaf", 7, "#c89a5a"],
]) item(key, name, "food", {hunger, icon: {kind: "food", c1}, ...(extra ?? {})});

/* ---------- tools ---------- */
/** Tool materials: speed multiplier on break time, harvest tier, durability, icon colours. */
export const TIERS = [
  {key: "wood", name: "Wooden", speed: 2, tier: 0, dur: 60, dmg: 4, c1: "#b08850", c2: "#8a6a3e"},
  {key: "rubble", name: "Rubble", speed: 3.5, tier: 1, dur: 130, dmg: 5, c1: "#8a8a90", c2: "#6a6a70"},
  {key: "copper", name: "Copper", speed: 5, tier: 2, dur: 200, dmg: 6, c1: "#e29a62", c2: "#b86a3a"},
  {key: "iron", name: "Iron", speed: 6.5, tier: 3, dur: 400, dmg: 7, c1: "#d4d8dc", c2: "#9aa0a8"},
  {key: "slag", name: "Slag", speed: 8, tier: 4, dur: 700, dmg: 9, c1: "#ff6a2a", c2: "#8a2a1a"},
  {key: "frostgem", name: "Frostgem", speed: 12, tier: 5, dur: 250, dmg: 10, c1: "#7fe0f5", c2: "#3a9ab8"},
];
for (const t of TIERS) {
  for (const [tool, name, effective] of [["pickaxe", "Pickaxe", "pick"], ["hatchet", "Hatchet", "axe"], ["spade", "Spade", "spade"]])
    item(`${t.key}_${tool}`, `${t.name} ${name}`, "tool", {tool: effective, speed: t.speed, tier: t.tier, dur: t.dur, stack: 1, icon: {kind: tool, c1: t.c1, c2: t.c2}});
  item(`${t.key}_sword`, `${t.name} Sword`, "weapon", {damage: t.dmg, dur: t.dur, stack: 1, reach: 3.4, cooldown: 0.45, icon: {kind: "sword", c1: t.c1, c2: t.c2}});
}
for (const t of TIERS.slice(3))
  item(`${t.key}_mallet`, `${t.name} Mallet`, "tool", {tool: "pick", speed: t.speed * 0.55, tier: t.tier, dur: t.dur, stack: 1, area: 1, icon: {kind: "mallet", c1: t.c1, c2: t.c2}});

/* ---------- guns: ammo item, damage per pellet, pellets, spread (rad), cooldown (s), muzzle speed (blocks/s), gravity (blocks/s^2),
   recoil: pitch kick in degrees and backward push (blocks/s) ---------- */
export const GUNS = {
  pebble_pistol: {name: "Pebble Pistol", ammo: "pebble", damage: 4, pellets: 1, spread: 0.012, cooldown: 0.28, speed: 70, gravity: 5, pitchKick: 1.8, push: 0, auto: false, c1: "#8a6a3e", c2: "#c4c8cc", sound: "gun_pebble"},
  spore_popper: {name: "Spore Popper", ammo: "spore", damage: 2.4, pellets: 7, spread: 0.1, cooldown: 0.9, speed: 48, gravity: 9, pitchKick: 6, push: 5, auto: false, c1: "#5a3a7a", c2: "#8a5ac8", sound: "gun_popper"},
  bolt_slinger: {name: "Bolt Slinger", ammo: "bolt", damage: 9, pellets: 1, spread: 0.004, cooldown: 0.7, speed: 90, gravity: 3, pitchKick: 3, push: 1, pierce: 2, auto: false, c1: "#8a6a3e", c2: "#d4d8dc", sound: "gun_bolt"},
  cinder_cannon: {name: "Cinder Cannon", ammo: "powder_shell", damage: 12, pellets: 1, spread: 0.01, cooldown: 1.6, speed: 32, gravity: 14, pitchKick: 9, push: 11, blast: 3, auto: false, c1: "#4a4a52", c2: "#ff6a2a", sound: "gun_cannon"},
  frost_spitter: {name: "Frost Spitter", ammo: "frost_cell", damage: 1.6, pellets: 1, spread: 0.03, cooldown: 0.11, speed: 42, gravity: 2, pitchKick: 0.6, push: 0, auto: true, freeze: true, c1: "#3a9ab8", c2: "#bfe9ff", sound: "gun_frost"},
  zap_coil: {name: "Zap Coil", ammo: "spark_cell", damage: 5, pellets: 1, spread: 0, cooldown: 0.5, speed: 0, range: 26, gravity: 0, pitchKick: 1, push: 0, chain: 3, auto: false, c1: "#b86a3a", c2: "#ffe27a", sound: "zap_cast"},
};
for (const [key, g] of Object.entries(GUNS)) item(key, g.name, "gun", {gun: key, dur: 300, stack: 1, icon: {kind: "gun", c1: g.c1, c2: g.c2, style: key}});
for (const [key, name, c1] of [["bolt", "Bolt", "#d4d8dc"], ["powder_shell", "Powder Shell", "#ff6a2a"], ["frost_cell", "Frost Cell", "#7fe0f5"], ["spark_cell", "Spark Cell", "#ffe27a"]])
  item(key, name, "ammo", {icon: {kind: key, c1}});

/* ---------- gadgets ---------- */
item("reel_hook", "Reel Hook", "gadget", {stack: 1, dur: 200, icon: {kind: "reel_hook", c1: "#c4c8cc", c2: "#b8975a"}});
item("leaf_glider", "Leaf Glider", "armor", {slot: "chest", defense: 0, stack: 1, icon: {kind: "leaf_glider", c1: "#5fae45", c2: "#a0723e"}});
item("zip_handle", "Zip Handle", "gadget", {stack: 1, icon: {kind: "zip_handle", c1: "#c4c8cc", c2: "#b8975a"}});
item("bridge_roll", "Bridge Roll", "gadget", {stack: 8, icon: {kind: "bridge_roll", c1: "#a07a45", c2: "#b8975a"}});
item("glimmer_wand", "Glimmer Wand", "gadget", {stack: 1, dur: 40, focus: FOCI.glimmer_wand, icon: {kind: "glimmer_wand", c1: "#9fe8ff", c2: "#f2a83a"}});
item("portal_gun", "Portal Gun", "gadget", {stack: 1, hold: "portalgun", icon: {kind: "portal_gun", c1: "#ff4a26", c2: "#2f8cff"}}); // was the Rift Lens: same id, so old saves hold a Portal Gun (portalgun/)
item("hand_lantern", "Hand Lantern", "gadget", {stack: 1, icon: {kind: "hand_lantern", c1: "#f0b84a", c2: "#4a4a52"}});
item("pointer", "Pointer", "gadget", {stack: 1, icon: {kind: "pointer", c1: "#d85a5a", c2: "#c4c8cc"}});
item("fuse_lighter", "Fuse Lighter", "gadget", {stack: 1, dur: 60, icon: {kind: "fuse_lighter", c1: "#c4c8cc", c2: "#ff9a4a"}});
item("glow_stick", "Glow Stick", "gadget", {stack: 16, icon: {kind: "glow_stick", c1: "#9ff5e0", c2: "#3fd0b8"}});
item("pail", "Pail", "gadget", {stack: 1, icon: {kind: "pail", c1: "#c4c8cc"}});
item("water_pail", "Water Pail", "gadget", {stack: 1, fluid: "water", icon: {kind: "pail", c1: "#c4c8cc", c2: "#3f76e4"}});
item("lava_pail", "Lava Pail", "gadget", {stack: 1, fluid: "lava", icon: {kind: "pail", c1: "#c4c8cc", c2: "#ff6a1a"}});
item("gnome_hat", "Gnome Hat", "armor", {slot: "head", defense: 1, glow: 0, icon: {kind: "hat", c1: "#d85a5a", c2: "#f2f2ee"}});
item("lamp_cap", "Lamp Cap", "armor", {slot: "head", defense: 2, glow: 11, icon: {kind: "helmet", c1: "#e29a62", c2: "#fff1b0"}});

/* ---------- armour: head, chest, feet in four materials (their points, wear and names are set by armor/catalog.js, which adds the legs) ---------- */
const ARMOR = [["hide", "Hide", "#a8794c", 1], ["copper", "Copper", "#e29a62", 2], ["iron", "Iron", "#d4d8dc", 3], ["slag", "Slag", "#ff6a2a", 5]];
for (const [k, name, c1, d] of ARMOR) {
  item(`${k}_cap`, `${name} Cap`, "armor", {slot: "head", defense: d, icon: {kind: "helmet", c1}});
  item(`${k}_vest`, `${name} Vest`, "armor", {slot: "chest", defense: d * 2, icon: {kind: "vest", c1}});
  item(`${k}_boots`, `${name} Boots`, "armor", {slot: "feet", defense: d, icon: {kind: "boots", c1}});
}

/** Pure function. Whether an item key matches a recipe tag. @example matchesTag("oak_planks", "plank") // true */
export function matchesTag(key, tag) {
  if (tag === "plank") return key.endsWith("_planks");
  if (tag === "log") return key.endsWith("_log");
  if (tag === "fluff") return key.startsWith("fluff_");
  if (tag === "flower") return key.startsWith("flower_");
  if (tag === "stone") return key === "stone" || key === "rubble" || key === "deepstone" || key === "basalt" || key === "slate";
  return false;
}

/* ---------- recipes: {out, n, in: [[key or #tag, count]], station: hand | bench | kiln | forge} ---------- */
export const recipes = [];
export const R = (out, n, ins, station = "hand") => {
  if (ITEM[out] === undefined) throw new Error(`recipe output ${out} is not an item`);
  for (const [k] of ins) if (!k.startsWith("#") && ITEM[k] === undefined) throw new Error(`recipe ${out}: ingredient ${k} is not an item`);
  recipes.push({out, n, in: ins, station});
};

// wood
for (const k of ["oak", "pine", "cloud", "bog"]) R(`${k}_planks`, 4, [[`${k}_log`, 1]]);
R("stick", 4, [["#plank", 2]]);
R("workbench", 1, [["#plank", 4]]);
R("crate", 1, [["#plank", 6]]);
R("barrel", 1, [["#plank", 4], ["iron_ingot", 1]], "bench");
R("bookshelf", 1, [["#plank", 6], ["fiber", 3]], "bench");
R("fence", 3, [["#plank", 2], ["stick", 2]], "bench");
R("ladder", 3, [["stick", 7]], "bench");
R("torch", 4, [["stick", 1], ["coal", 1]]);
R("frost_torch", 4, [["stick", 1], ["frostgem", 1]], "bench");
R("rope", 3, [["fiber", 6]]);
R("rope_rail", 4, [["rope", 2], ["stick", 2]], "bench");
R("bridge_plank", 6, [["#plank", 3]], "bench");
R("bridge_roll", 1, [["bridge_plank", 12], ["rope", 4]], "bench");
R("cot", 1, [["#plank", 3], ["#fluff", 3]], "bench");
R("zip_post", 2, [["#log", 1], ["iron_ingot", 1]], "bench");
R("zip_handle", 1, [["iron_ingot", 2], ["rope", 2]], "bench");
R("spring_pad", 1, [["slate", 2], ["iron_ingot", 1], ["tuft", 4]], "bench");
R("lantern", 1, [["iron_ingot", 1], ["torch", 1], ["glass", 1]], "bench");
R("music_box", 1, [["#plank", 6], ["copper_ingot", 2]], "bench");
R("campfire", 1, [["#log", 2], ["coal", 1], ["stick", 3]]);
R("kiln", 1, [["rubble", 8]], "bench");
R("forge", 1, [["iron_ingot", 5], ["stone", 6], ["slag_chunk", 2]], "kiln");
R("lumen", 2, [["glow_dust", 4], ["glass", 1]], "bench");
R("moonlamp", 2, [["frostgem", 1], ["glass", 1], ["glow_dust", 1]], "bench");
R("emberlamp", 2, [["sunstone", 1], ["glass", 1], ["coal", 1]], "bench");
R("glow_stick", 3, [["glow_dust", 2], ["stick", 1], ["jelly", 1]]);
R("pail", 1, [["iron_ingot", 3]], "bench");
R("hand_lantern", 1, [["lantern", 1], ["rope", 1], ["copper_ingot", 1]], "bench");
R("pointer", 1, [["iron_ingot", 2], ["sunstone", 1], ["lens", 1]], "bench");
R("fuse_lighter", 1, [["iron_ingot", 1], ["coal", 1], ["stick", 1]], "bench");
R("leaf_glider", 1, [["#plank", 4], ["hide", 4], ["fiber", 4]], "bench");
R("reel_hook", 1, [["iron_ingot", 3], ["rope", 6], ["copper_ingot", 2]], "forge");
R("portal_gun", 1, [["lens", 2], ["sunstone", 2], ["frostgem", 2], ["iron_ingot", 2]], "forge");
R("glimmer_wand", 1, [["sunstone", 2], ["frostgem", 1], ["stick", 2], ["glow_dust", 4]], "forge");
R("blast_keg", 1, [["coal", 3], ["slag_chunk", 2], ["#plank", 4]], "bench");
R("lamp_cap", 1, [["copper_ingot", 4], ["lantern", 1]], "bench");
R("gnome_hat", 1, [["#fluff", 3], ["tuft", 2]], "bench");
R("lens", 2, [["glass", 1], ["sand", 1]], "kiln");

// stone and brick work
R("stone", 1, [["rubble", 2]]);  // mining stone gives rubble; pressing two rubble makes the stone that the forge, polished stone and bricks need
R("polished", 4, [["stone", 4]], "bench");
R("stone_brick", 4, [["stone", 4]], "bench");
R("rubble_brick", 4, [["rubble", 4]], "bench");
R("mossy_brick", 2, [["stone_brick", 1], ["fern", 1]]);
R("basalt_brick", 4, [["basalt", 4]], "bench");
R("deep_brick", 4, [["deepstone", 4]], "bench");
R("chalk_brick", 4, [["chalk", 4]], "bench");
R("slate_tile", 4, [["slate", 4]], "bench");
R("salt_brick", 4, [["salt", 4]], "bench");
R("snow_brick", 4, [["snow", 4]], "bench");
R("red_brick", 4, [["clay", 4]], "kiln");
R("thatch", 4, [["fiber", 6]], "bench");
R("shingle_red", 4, [["red_brick", 2], ["dye_red", 1]], "bench");
R("shingle_blue", 4, [["slate_tile", 2], ["dye_blue", 1]], "bench");
R("shingle_green", 4, [["slate_tile", 2], ["dye_green", 1]], "bench");
R("pillar", 2, [["stone_brick", 2]], "bench");
R("stone_wall", 4, [["stone_brick", 3]], "bench");
R("cage_bars", 8, [["iron_ingot", 3]], "bench");
R("glass", 2, [["sand", 2]], "kiln");
for (const [k, c] of [["red", "red"], ["blue", "blue"], ["green", "green"], ["amber", "yellow"]]) R(`glass_${k}`, 2, [["glass", 2], [`dye_${c}`, 1]], "bench");
R("packedsnow", 2, [["snow", 4]]);
R("gravel", 2, [["pebble", 4]]);

// slabs and stairs from every family
const FAMILY_KEYS = blocks.filter(b => b.shape === "stair" && b.facing === 0 && !b.late).map(b => b.key.replace(/_stair_n$/, ""));
for (const f of FAMILY_KEYS) {
  R(`${f}_slab`, 6, [[f, 3]], "bench");
  R(`${f}_stair`, 4, [[f, 6]], "bench");
  R(f, 1, [[`${f}_slab`, 2]]);
}

// colours: dyes from flowers, coloured fluff and plaster
for (const [flower, dye] of [["flower_sunpoppy", "yellow"], ["flower_bluebell", "blue"], ["flower_pinkwhorl", "pink"], ["flower_emberlily", "orange"], ["toadcap", "red"], ["fern", "green"], ["glowcap", "teal"]]) R(`dye_${dye}`, 2, [[flower, 1]]);
R("dye_purple", 2, [["dye_blue", 1], ["dye_pink", 1]]);
R("dye_black", 2, [["coal", 1]]);
R("fluff_white", 1, [["tuft", 4]]);
R("fluff_white", 2, [["flower_frostbloom", 1], ["tuft", 4]]);
for (const [k] of [["gray"], ["black"], ["red"], ["orange"], ["yellow"], ["green"], ["teal"], ["blue"], ["purple"], ["pink"]]) {
  if (k === "gray") R("fluff_gray", 2, [["fluff_white", 2], ["dye_black", 1]]);
  else R(`fluff_${k}`, 2, [["fluff_white", 2], [`dye_${k}`, 1]]);
  R(`plaster_${k}`, 4, [["chalk", 4], [`dye_${k === "gray" ? "black" : k}`, 1]], "bench");
}
R("plaster_white", 4, [["chalk", 4]], "bench");

// smelting at a kiln
R("copper_ingot", 1, [["copper_lump", 1], ["coal", 1]], "kiln");
R("iron_ingot", 1, [["iron_lump", 1], ["coal", 1]], "kiln");
R("slag_steel", 1, [["slag_chunk", 3], ["iron_ingot", 1], ["coal", 1]], "forge");
R("grilled_chop", 1, [["chop", 1]], "kiln");
R("roasted_cap", 1, [["toadcap", 1]], "kiln");
R("glow_stew", 2, [["glowcap", 2], ["berries", 1]], "kiln");
R("jelly_pop", 2, [["jelly", 1], ["berries", 1]]);
R("trail_loaf", 2, [["fiber", 4], ["berries", 2]], "kiln");
R("coal", 1, [["#log", 1]], "kiln");
R("pebble", 4, [["rubble", 1]]);
R("bolt", 8, [["stick", 2], ["copper_ingot", 1]], "bench");
R("powder_shell", 4, [["coal", 2], ["slag_chunk", 1], ["copper_ingot", 1]], "bench");
R("frost_cell", 6, [["frostgem", 1]], "bench");
R("spark_cell", 6, [["sunstone", 1], ["copper_ingot", 1]], "bench");

// tools, weapons, armour by material: [head material item or tag, count]
const HEAD = {wood: "#plank", rubble: "rubble", copper: "copper_ingot", iron: "iron_ingot", slag: "slag_steel", frostgem: "frostgem"};
const STATION = {wood: "bench", rubble: "bench", copper: "bench", iron: "bench", slag: "forge", frostgem: "forge"};
for (const t of TIERS) {
  const h = HEAD[t.key], s = STATION[t.key];
  R(`${t.key}_pickaxe`, 1, [[h, 3], ["stick", 2]], s);
  R(`${t.key}_hatchet`, 1, [[h, 3], ["stick", 2]], s);
  R(`${t.key}_spade`, 1, [[h, 1], ["stick", 2]], s);
  R(`${t.key}_sword`, 1, [[h, 2], ["stick", 1]], s);
}
for (const t of TIERS.slice(3)) R(`${t.key}_mallet`, 1, [[HEAD[t.key], 5], ["stick", 3]], STATION[t.key]);
R("pebble_pistol", 1, [["copper_ingot", 4], ["#plank", 2]], "bench");
R("spore_popper", 1, [["iron_ingot", 4], ["#plank", 2], ["spore", 4]], "bench");
R("bolt_slinger", 1, [["iron_ingot", 3], ["rope", 3], ["#plank", 3]], "bench");
R("cinder_cannon", 1, [["slag_steel", 4], ["iron_ingot", 4], ["blast_keg", 1]], "forge");
R("frost_spitter", 1, [["frostgem", 4], ["iron_ingot", 3], ["lens", 1]], "forge");
R("zap_coil", 1, [["copper_ingot", 6], ["sunstone", 3], ["lens", 1]], "forge");
for (const [k, mat] of [["hide", "hide"], ["copper", "copper_ingot"], ["iron", "iron_ingot"], ["slag", "slag_steel"]]) {
  const s = k === "slag" ? "forge" : "bench";
  R(`${k}_cap`, 1, [[mat, 5]], s);
  R(`${k}_vest`, 1, [[mat, 8]], s);
  R(`${k}_boots`, 1, [[mat, 4]], s);
}

/** Query. Item id of a key, throwing on unknown keys. @example itemId("stone") // a number */
export function itemId(key) {
  if (ITEM[key] === undefined) throw new Error(`unknown item ${key}`);
  return ITEM[key];
}

/** Pure function. Item definition's display name for a stack, or "" for an empty slot. */
export const stackName = s => s ? items[s.id].name : "";

/* ---------- world finds: map, scraps, lens fragments, trinkets (appended last so saved item ids never move) ---------- */
defineFindItems(item);
R("portal_gun", 1, [["lens_fragment", 3], ["frostgem", 1]], "forge"); // a second way to a Portal Gun: three found lens fragments
R("firework_rocket", 3, [["coal", 1], ["stick", 1], ["fiber", 1]], "bench"); // a rocket to launch (finds/festive/fireworks.js)

/* ---------- light engine: the Lumen Ledger and the recipes of the light parts (see light/blockdefs.js) ---------- */
registerLightItems(item);
registerLightRecipes(R);

/* ---------- nature: nuts, fruit, berries and what the new woods, flowers and snow craft into (see nature/items.js) ---------- */
registerNatureItems(item, blocks, ITEM);
registerNatureRecipes(R);

/* ---------- biomes and enemies: spores, shards, creature drops, keys, relics (see biomes2/items.js) ---------- */
registerBiomes2Items(item, R);

/* ---------- the Ages: linking books (see ages/blocks.js) ---------- */
defineAgeItems(item);

/* ---------- furniture: bench recipes of every piece (the items are block items; see furniture/catalog.js) ---------- */
registerFurnitureRecipes(R);

/* ---------- doors: recipes of every door, gate, trapdoor and automatic door (see doors/recipes.js; the old plank door recipe is door_oak there) ---------- */
registerDoorRecipes(R);

/* ---------- block shapes: recipes of the slabs, stairs, vertical slabs, walls, fences, panes, carpets of shapes/ (their items come from the late block-item loop) ---------- */
registerShapeRecipes(R);

/* ---------- rails: recipes of the rail pieces (rails/items.js; the items are the base rail blocks) ---------- */
registerRailRecipes(R);

/* ---------- military: guns, ammo, keys, fuel can, bandages, ballistic armour and their recipes (see military/items.js), appended last so saved item ids never move ---------- */
registerMilitaryItems(item, R);

/* ---------- test facility: the Gate Emitter (see testlab/items.js), appended last so saved item ids never move ---------- */
registerTestlabItems(item);

/* ---------- produce: melon slice and pumpkin pie (see produce/items.js), appended last so saved item ids never move ---------- */
registerProduceItems(item, R);

/* ---------- signals: recipes of the signal parts, scaffolding, concrete powder, signs, banners, frames, pots (see signals/blockdefs.js; their items come from the late block-item loop) ---------- */
registerSignalRecipes(R);

/* ---------- the belt: block items of space/blocks.js (moon dust, finds, the ship parts and keel) and the linking books to the cube worlds, appended last so saved item ids never move ---------- */
defineSpaceItems(item, blocks, R);

/* ---------- armour: points and wear of every worn piece, the leg pieces, the crystal tier and the special pieces with their recipes (see armor/catalog.js), appended last so saved item ids never move ---------- */
registerArmor(items, ITEM, item, R);

/* ---------- the arsenal: rivet bow, seeker tube, skip mortar, glint beam, volt lance, heave gauntlet, burst grenade, their ammunition and recipes (see arsenal/items.js), appended last so saved item ids never move ---------- */
registerArsenalItems(item, R);

/* ---------- sundries: block items of sundries/blockdefs.js and their recipes, most at the new stations (see sundries/items.js), appended last so saved item ids never move ---------- */
registerSundryItems(item, R, blocks, ITEM);

/* ---------- Low Tide: block items of worlds/lowtide/blocks.js, the orange, the linking book and their recipes, appended last so saved item ids never move ---------- */
defineLowTideItems(item, blocks, R);

/* ---------- dungeons: the relics, the Temple Key, the Sand Bag and their recipes (see dungeons/items.js), appended last so saved item ids never move ---------- */
registerDungeonItems(item, R);

/* ---------- flags: the flagpole and one flag per design, flags at the loom (see flags/blocks.js), appended last so saved item ids never move ---------- */
registerFlagItems(item, R, blocks);

/* ---------- throwables: the snowball and its recipes to and from snow (see throwables/items.js), appended last so saved item ids never move ---------- */
registerThrowableItems(item, R);

/* ---------- Buddyballs: the four tiers of empty ball, the full ball, the Buddy Box, their recipes and the gym badges (see buddies/items.js), appended last so saved item ids never move ---------- */
registerBuddyItems(item, R, blocks);

/* ---------- the item gaps: hand tools and the rest (see gaps/index.js), appended last so saved item ids never move ---------- */
registerGapItems({item, R, TIERS, HEAD, STATION});

/* ---------- standard display names (pail to Bucket, spade to Shovel ...): last, so every key exists; keys and saves do not change (see itemnames.js) ---------- */
registerMoonItems(item, blocks); /* the Moon: lunar ice and moon cheese (space/moonblocks.js), after every older item so saved item ids never move */ applyStandardNames({items, blocks, ITEM, ID, TIERS});

/* ---------- underground biomes: the loot of the Ash Dunes and later biomes (see deep/biomes/items.js), appended last so saved item ids never move ---------- */
registerUndergroundItems(item, R, blocks);

/* ---------- fishing: String, Fishing Rod, Bait, raw and cooked Fish and Salmon (see gaps/fishing/), appended last so saved item ids never move ---------- */
registerFishingItems({item, R, TIERS, HEAD, STATION});

/* ---------- boats: the Rowboat (see boats/items.js), appended last so saved item ids never move. */
registerBoatItems(item, R);

/* ---------- farm: the Saddle, Shears, Lead, Name Tag, Milk Bucket, wheat, wool, eggs (see farm/items.js), appended last so saved item ids never move ---------- */
registerFarmItems(item, R);

/* ---------- larder: seeds, carrot, potato, cookie, cake, fertilizer, watering can, gilded apple (see gaps/larder/items.js), appended last so saved item ids never move ---------- */
registerLarderItems({item, R, TIERS, HEAD, STATION});

/* ---------- storage and decor: block items, Music Discs, Backpack (see gaps/keeps/items.js), appended last so saved item ids never move ---------- */
registerKeepsItems({item, R, TIERS, HEAD, STATION});

/* ---------- movement gear: boots, claws, umbrella, jump bottle (see gaps/movegear/items.js), appended last so saved item ids never move ---------- */
registerMoveGearItems({item, R, TIERS, HEAD, STATION});

/* ---------- chimneys: the Smokestack and the Boiler Vent (see chimneys/blockdefs.js), appended last so saved item ids never move ---------- */
registerChimneyItems(item, R, blocks);

/* ---------- reproducible world: recipes for the blocks the world is built from (see reproduce/recipes.js) ---------- */
registerReproRecipes(R);

/* ---------- underground biomes of the cave layers: the items of each biome, one call per biome at the very end (see deep/biomes/items.js), appended last so saved item ids never move ---------- */
registerBiomeItems(item, R, blocks, "still_cenote");
registerBiomeItems(item, R, blocks, "root_mat");

/* ---------- elevators: rail, car plate, console, door (see elevator/blockdefs.js), appended last so saved item ids never move ---------- */
registerElevatorItems(item, R, blocks);
registerBiomeItems(item, R, blocks, "vein_terraces");
registerBiomeItems(item, R, blocks, "salt_bed");

/* ---------- village work: the Beehive item and recipe (see work/items.js), appended last so saved item ids never move ---------- */
registerWorkItems(item, R, blocks);

registerBiomeItems(item, R, blocks, "moon_meadow");
registerBiomeItems(item, R, blocks, "hanging_caps");
registerBiomeItems(item, R, blocks, "ember_orchard");
registerBiomeItems(item, R, blocks, "column_hall");

/* ---------- the Moon's radiation: the Radiation Shield item and the Shield Visor (see space/radblocks.js), appended last so saved item ids never move ---------- */
registerRadiationItems(item, R, blocks);

/* ---------- the beanstalk: Magic Bean, Golden Egg, the stalk blocks and their recipes (see giants/items.js), appended last so saved item ids never move ---------- */
registerGiantItems(item, R, blocks);

/* ---------- shops: sweets, meals, potions, paper, ink, books, pet food, candles (see shops/items.js), appended last so saved item ids never move ---------- */
registerShopItems({item, R});

/* ---------- the Moon's hardware sites: the items of gold foil, panels and solar plates (see space/moonsiteblocks.js), appended last so saved item ids never move ---------- */
registerSiteItems(item, blocks);

/* ---------- the Glowworm Cave's thread item (see deep/biomes/glowworm_cave.js), appended last so saved item ids never move ---------- */
registerBiomeItems(item, R, blocks, "glowworm_cave");

/* ---------- the garden: railings, hedges, topiary, lattice, edging, flower beds, birdbath, lamp posts (see garden/items.js), appended last so saved item ids never move ---------- */
registerGardenItems(item, R, blocks);

/* ---------- the Treasure Map (see finds/treasureitems.js), appended last so saved item ids never move ---------- */
registerTreasureItems(item, R);

/* ---------- the Hot-Air Balloon item (see assembly/items.js), appended last so saved item ids never move ---------- */
registerBalloonItems(item, R);

/* ---------- sleds: the Sled (see sleds/items.js), appended last so saved item ids never move ---------- */
registerSledItems(item, R);

/* ---------- the hang glider (see glide.js, landmarks/summit.js), appended last so saved item ids never move ---------- */
item("hang_glider", "Hang Glider", "gadget", {stack: 1, icon: {kind: "hang_glider", c1: "#e8504a", c2: "#a0723e"}});
R("hang_glider", 1, [["#plank", 2], ["stick", 8], ["#fluff", 8], ["rope", 4]], "bench");

/* ---------- ring gates: the Gate Ring and the Gate Dialer (see gates/blockdefs.js), appended last so saved item ids never move ---------- */
registerGateItems(item, R, blocks);
/* ---------- the bowling alley's Pin Deck, Bowling Lane and Ball Rack (see leisure/items.js), appended last so saved item ids never move ---------- */
registerLeisureItems(item, R, blocks);


/* ---------- the arcade cabinets (see arcade/blockdefs.js, arcade/items.js), appended last so saved item ids never move ---------- */
registerCabinetItems(item, R, blocks);
/* ---------- the vampire castle: the Coffin and the Vampire Fang (see vampire/items.js), appended last so saved item ids never move ---------- */
registerVampireItems(item, blocks);

/* ---------- the craftable Glider Rack (see landmarks/gliderrack.js), appended last so saved item ids never move ---------- */
registerGliderRackItem(item, R, blocks);

/* ---------- the Toboggan (see sleds/items.js), appended last so saved item ids never move ---------- */
registerTobogganItem(item, R);

/* ---------- the Submarine (see assembly/items.js, assembly/submarine.js), appended last so saved item ids never move ---------- */
registerSubmarineItem(item, R);
/* ---------- the Cinderlands: block items, shards, chunks, ingots, the Glowcap, the Cinder Pickaxe and Sword, and the recipes (see worlds/cinder/blocks.js), appended last so no older item id moves ---------- */
defineCinderItems(item, blocks, R);

/* ---------- the sticky and bouncy grenades (see arsenal/designs.js LATE_WEAPONS), appended last so saved item ids never move ---------- */
registerLateArsenalItems(item, R);
/* ---------- the front-line arsenal: more guns, ammo, attachments and four military armour sets (see weapons/items.js), appended last so saved item ids never move ---------- */
registerWeaponItems(item, R);
/* ---------- the front-line arsenal, second batch: carbine, sawed-off, trench gun, squad automatic, suppressed sniper (see weapons/items.js), appended last so saved item ids never move ---------- */
registerMoreWeaponItems(item, R);
/* ---------- the meteor storms: Asteroid Chunk item, ore, ingot, armour, and the Asteroid Laser (see meteors/blockdefs.js), appended last so no older item id moves ---------- */
defineMeteorItems(item, blocks, R);
/* ---------- the front-line arsenal, third batch: minigun, field mortar, blades, more ammo and armour sets (see weapons/batch3.js), appended last so saved item ids never move ---------- */
registerBatch3Items(item, R);

/* ---------- the nooks (deep/biomes/nooks.js): the Fossil Stone item, appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "caves290");
/* ---------- the front-line arsenal, fourth batch: frag, smoke and flash grenades and the claymore mine (see weapons/batch4.js), appended last so saved item ids never move ---------- */
registerBatch4Items(item, R);
registerBatch5Items(item, R);
registerBatch6Items(item, R);
/* ---------- the plague's Antidote (see plague/items.js), appended last so no older item id moves ---------- */
registerPlagueItems(item, R);
/* ---------- the blight's three block items (see plague/blockdefs.js), appended last so no older item id moves ---------- */
registerBlightItems(item, blocks);
/* ---------- the nook lairs: the Hoard Chest item, appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "caves290b");
/* ---------- the named guns of weapons/legend.js, appended last so no older item id moves ---------- */
registerBatch7Items(item);
/* ---------- the tank shell variants of weapons/mounts.js, appended last so no older item id moves ---------- */
registerBatch8Items(item, R);
/* ---------- the Gunsmith Bench, the gun upgrades and the Repair Kit (weapons/bench.js), appended last so no older item id moves ---------- */
registerBenchItems(item, R, blocks);
/* ---------- the bows, crossbows and arrows of weapons/bows.js, appended last so no older item id moves ---------- */
registerBowItems(item, R);
/* ---------- the spear, war hammer and saber of weapons/melee.js, appended last so no older item id moves ---------- */
registerMeleeItems(item, R);
/* ---------- the Grapple Hook of weapons/grapple.js, appended last so no older item id moves ---------- */
registerGrappleItems(item, R);
/* ---------- the Ammo Pouch of weapons/pouch.js, appended last so no older item id moves ---------- */
registerPouchItems(item, R);
/* ---------- the shields of weapons/shield.js, appended last so no older item id moves ---------- */
registerShieldItems(item, R);
/* ---------- the Delve Key of the dungeons (see dungeons/items.js), appended last so no older item id moves ---------- */
registerDelveItems(item, R);
/* ---------- fossils and the Mounted Skeleton (dinosaurs/fossils.js), appended last so no older item id moves ---------- */
registerFossilItems(item, R, blocks);
/* ---------- the camo skin kits of weapons/skins.js, appended last so no older item id moves ---------- */
registerSkinItems(item, R);
/* ---------- the items of the mine, bastion and sewer dungeons: block items and relics (see dungeons/items.js), appended last so no older item id moves ---------- */
registerLateKindItems(item, blocks, ITEM);
/* ---------- the optics, grips, barrels and magazines of weapons/attach2.js, appended last so no older item id moves ---------- */
registerAttachItems(item, R);
/* ---------- the linking books of the cube worlds added after the first five (see space/blocks.js), appended last so no older item id moves ---------- */
registerFarWorldItems(item);
/* ---------- the hazmat set, plague samples, the Plague Serum and the Quarantine Barricade (see plague/gear.js), appended last so no older item id moves ---------- */
registerPlagueGear(item, R, blocks);
/* ---------- the Supply Credit of the Front's Armory (weapons/armory.js), appended last so no older item id moves ---------- */
registerArmoryItems(item);
/* ---------- the Light Shaft of the nooks (deep/biomes/blocks.js caves290c), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "caves290c");
/* ---------- the chests of the hostile camps (deep/biomes/blocks.js caves290d), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "caves290d");
/* ---------- the six camo skin kits added later (weapons/skins.js), appended last so no older item id moves ---------- */
registerMoreSkinItems(item, R);
/* ---------- the takeable books: recipe books, handbooks and lore books (tomes/items.js), appended last so no older item id moves ---------- */
registerTomeItems(item, EARLY_TOMES);
/* ---------- the Ossuary blocks (deep/biomes/blocks.js ossuary294), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "ossuary294");
/* ---------- the dig site of the Fossil Gallery (deep/biomes/blocks.js fossil294): block items, the Dig Brush, the Ammonite and the Giant Tooth; appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "fossil294");
/* ---------- the Silk Warren blocks (deep/biomes/silk_blocks.js), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "silk294");
/* ---------- the ice cave (deep/biomes/rime_hollows.js): the block items, Woolly Hide and the Fur Parka, appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "rime_hollows");
/* ---------- the Glowworm Cave: Flowstone and the Snare Line, appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "glowworm294");
/* ---------- the Dripstone Grove show cave (deep/biomes/dripstone_hall.js): the block item of Travertine, appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "drip294");
/* ---------- the Glowcap Forest blocks (deep/biomes/glowcap_blocks.js), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "glowcap294");
registerColdGear(items, ITEM); // the warm share of the hide vest and the hot-country coats (deep/biomes/cold.js)
/* ---------- the Crystal Geode Hall blocks (deep/biomes/geode_blocks.js), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "geode294");
/* ---------- the Flooded Cathedral blocks (deep/biomes/cathedral_blocks.js), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "cathedral294");
/* ---------- the Root Caverns blocks and the Root Fruit (deep/biomes/root_blocks.js), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "root294");
/* ---------- the lava blocks (deep/biomes/lava_blocks.js): Ember Vent and Lava Crust, appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "lava294");
/* ---------- Amateria: the linking book (worlds/amateria/blocks.js), appended last so no older item id moves ---------- */
defineAmateriaItems(item);
/* ---------- the Vein Terraces blocks, Gold Nugget and Silver Lump (deep/biomes/vein_blocks.js), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "vein294");
/* ---------- the Column Hall blocks and the Sun Disc (deep/biomes/hall_blocks.js), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "column294");
/* ---------- the Salt Bed blocks (deep/biomes/salt_blocks.js), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "salt294");
/* ---------- the rainbow bands of Falls Reach (deep/biomes/falls_blocks.js), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "falls294");
/* ---------- the Glass Hollows blocks (deep/biomes/glass_blocks.js), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "glass294");
/* ---------- the Spore Maze blocks (deep/biomes/spore_blocks.js), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "spore294");
/* ---------- the Geode Field blocks (deep/biomes/field_blocks.js), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "field294");
/* ---------- the Ember Orchard (deep/biomes/orchard_blocks.js): Charred Log, Ember Fruit and what it makes, appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "orchard294");
/* ---------- the Crystal Garden blocks (deep/biomes/garden_blocks.js), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "garden294");

/* ---------- the Hanging Caps block (deep/biomes/caps_blocks.js), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "caps294");
/* ---------- the Sinter Terraces blocks (deep/biomes/sinter_blocks.js), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "sinter294");
/* ---------- the Ash Plains blocks (deep/biomes/ash_blocks.js), appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "ash294");
/* ---------- the Rib Halls (deep/biomes/rib_blocks.js): Sinew, Heart Tissue, the Warden Rib and the Rib Cuirass, appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "ribs294");
/* ---------- the Moon Meadow blocks, Moonpetal and Moon Tea (deep/biomes/moon_blocks.js), appended last so saved item ids never move ---------- */
registerBiomeItems(item, R, blocks, "moon294");
/* ---------- the Clay Beds blocks and what a kiln makes of them (deep/biomes/clay_blocks.js), appended last so saved item ids never move ---------- */
registerBiomeItems(item, R, blocks, "clay294");
/* ---------- the Ember Spires (deep/biomes/spire_blocks.js): the Spire Vent, appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "spires294");
/* ---------- the Magma Chamber (deep/biomes/nooks.js): Obsidian and the Obsidian Mantle, appended last so no older item id moves ---------- */
registerBiomeItems(item, R, blocks, "magma_chamber");
/* ---------- the full-size bowling alley: Pinsetter, Ball Return, rack and the six bowling balls (leisure/alleyitems.js), appended last so saved item ids never move ---------- */
registerAlleyItems(item, R, blocks);

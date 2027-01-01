/**
 * Block registry for Penguin Voxel. Every block id, its look (tiles), shape, physics, light, hardness, sound and drops.
 * Imported by the main thread and by the world workers, so ids are the same everywhere.
 *
 * Id 0 is air. Ids are Uint16 in chunk data. Orientation and state live in separate ids (stairs facing, torch side,
 * liquid level), so a chunk is a plain Uint16Array.
 *
 * Face order everywhere: 0 +x, 1 -x, 2 +y, 3 -y, 4 +z, 5 -z.  Facing order: 0 n(-z), 1 e(+x), 2 s(+z), 3 w(-x).
 *
 * TILES (the tile registry, `registerTile`): every block face names a tile, and every new name takes the next free layer of the tile texture. The layers
 * are cut into tile arrays of 2048 (textures/tilearrays.js), so there is no layer limit to watch: layer g is in array floor(g / 2048), and a new
 * array appears by itself with the first tile that needs it (the GPU's limit is 2048 per array, not in total).
 * To add tiles: (1) name them in the block's `def` (or call `registerTile(name, color)`); (2) give each name a recipe (textures/recipes.js and its
 * painters; textures.js throws "no recipe" at start-up for a name without one); (3) append the block at the END of its registry so no id moves
 * (tests/registry_ids.mjs); (4) if the tile paints byte for byte like another, add it to textures/aliases.js instead (it then costs no layer;
 * tests/tile_alias.mjs lists the copies). Run tests/capacity.mjs: it checks each array against 2048 layers and the arrays against the 4 that fit
 * the GPU's texture units (8192 layers in all); the mesher also keeps the tile in 14 bits, so base tiles stop at 16384.
 */
import {layerName} from "./textures/aliases.js";
import {registerBuddyBlocks} from "./buddies/blocks.js";
import {registerMoonBlocks} from "./space/moonblocks.js";
import {registerLightBlocks} from "./light/blockdefs.js";
import {registerNatureBlocks} from "./nature/blockdefs.js";
import {registerDepthsBlocks} from "./biomes2/depthsdefs.js";
import {registerCrystalBlocks, hueOfKey} from "./biomes2/xtalmodels.js";
import {registerBiomes2Blocks} from "./biomes2/blockdefs.js";
import {registerAgeBlocks, registerAgePlaceBlocks} from "./ages/blocks.js";
import {registerFurnitureBlocks, furnKey} from "./furniture/blockdefs.js";
import {registerSkyBlocks} from "./skyisland/blockdefs.js";
import {registerDoorBlocks} from "./doors/register.js";
import {registerLandmarkBlocks} from "./landmarks/blockdefs.js";
import {registerShapeBlocks, waterlog, waterlogAll} from "./shapes/define.js";
import {registerFixtures, registerStoryChestShapes} from "./shapes/fixtures.js";
import {shapePlacedId} from "./shapes/place.js";
import {registerRailBlocks, registerLateRailBlocks} from "./rails/blockdefs.js";
import {registerFormationBlocks, ICE_SHINE} from "./formations/blockdefs.js";
import {registerMusicBlocks} from "./music/blockdefs.js";
import {registerMilitaryBlocks, registerVehicleBlocks} from "./military/blockdefs.js";
import {lanternBoxes, bulbBoxes, registerLanternBlocks} from "./finds/lanterns.js";
import {registerTestlabBlocks, registerEntranceBlocks, registerCoopBlocks} from "./testlab/blockdefs.js";
import {registerProduceBlocks} from "./produce/blockdefs.js";
import {campfireBoxes} from "./realism/campfire.js";
import {registerSignalBlocks} from "./signals/blockdefs.js";
import {registerDeepBlocks} from "./deep/blockdefs.js";
import {registerUndergroundBlocks} from "./deep/biomes/blocks.js";
import {registerVastBlocks} from "./vast/blocks.js";
import {registerLiminalBlocks} from "./liminal/blocks.js";
import {registerLevelBlocks} from "./liminal/levels/blocks.js";
import {registerLowTideBlocks} from "./worlds/lowtide/blocks.js";
import {registerUndermere2Blocks} from "./vast/undermere/blocks.js";
import {registerSpaceBlocks, registerFarWorldBlocks} from "./space/blocks.js";
import {registerSundryBlocks, registerLateSundryBlocks} from "./sundries/blockdefs.js";
import {registerKilnBlocks} from "./kilns/blockdefs.js";
import {registerFlagBlocks} from "./flags/blocks.js";
import {registerWorkBlocks} from "./work/blocks.js";
import {registerRadiationBlocks} from "./space/radblocks.js";
import {registerSiteBlocks} from "./space/moonsiteblocks.js";
import {registerKeepBlocks, BARREL_FIELDS} from "./gaps/keeps/blocks.js";
import {registerElevatorBlocks, registerElevatorExtras, registerGateBlocks as registerCageGateBlocks} from "./elevator/blockdefs.js";
import {registerForgePlateBlocks} from "./buddies/gyms/plateblocks.js";
import {registerDungeonBlocks, registerDelveBlocks, registerLateKindBlocks} from "./dungeons/blockdefs.js";
import {registerVampireBlocks} from "./vampire/blockdefs.js";
import {registerCinderBlocks} from "./worlds/cinder/blocks.js";
import {registerAmateriaBlocks, upgradeAmateriaBlocks} from "./worlds/amateria/blocks.js";
import {registerMeteorBlocks, registerHotMeteorBlock} from "./meteors/blockdefs.js";
import {registerBlightBlocks} from "./plague/blockdefs.js";
import {registerPlagueBlocks} from "./plague/gear.js";
import {registerBenchBlock} from "./weapons/bench.js";
import {registerFossilBlocks} from "./dinosaurs/fossils.js";
import {registerChimneyBlocks} from "./chimneys/blockdefs.js";
import {registerRodBlocks} from "./lightrods/blockdefs.js";
import {registerStormBlocks} from "./lightrods/stormdefs.js";
import {registerSurveyBlocks} from "./liminal/survey/blocks.js";
import {upgradeBookBlocks} from "./ages/bookstand.js";
import {registerGiantBlocks} from "./giants/blocks.js";
import {registerGardenBlocks} from "./garden/blocks.js";
import {registerGliderRack} from "./landmarks/gliderrack.js";
import {registerGateBlocks} from "./gates/blockdefs.js";
import {registerBowlingBlocks} from "./leisure/bowlblocks.js";
import {registerPoolBlocks} from "./leisure/poolblocks.js";
import {registerAlleyBlocks} from "./leisure/alleyblocks.js";
import {registerBigPoolBlocks} from "./leisure/bigpoolblocks.js";
import {registerTubeBlocks} from "./space/tubeblocks.js";
import {registerLootChests} from "./loot/chests.js";
import {registerTownBoardBlocks} from "./shops/boardblock.js";
import {registerCabinetBlocks} from "./arcade/blockdefs.js";
import {registerCasinoBlocks} from "./casino/blocks.js"; // the Lucky Mile game blocks (casino/blocks.js)
import {registerLarderBlocks} from "./gaps/larder/blockdefs.js";
import {GRAVEL_FLINT_CHANCE} from "./gaps/handtools/items.js";
import {WORM_CHANCE} from "./gaps/fishing/items.js";
import {BALLS_PER_BLOCK} from "./throwables/snowball.js";
import {emissionRgb, hexRgb} from "./rgblight.js";
import {registerFurnitureMultiBlocks} from "./furniture/multi.js";
import {registerTardisBlocks, registerTardisLargeBlock} from "./tardis/blocks.js";

export const FACE_NAMES = ["+x", "-x", "+y", "-y", "+z", "-z"];
export const FACING_NAMES = ["n", "e", "s", "w"];
/** Facing index to its (dx, dz) step. */
export const FACING_STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** @type {Array<object>} block definitions, indexed by id */
export const blocks = [];
/** @type {Record<string, number>} block key to id */
export const ID = {};
/** Tile names in registration order; the index is the tile layer (layer g is in tile array floor(g / 2048), textures/tilearrays.js). */
export const TILES = [];
/** Representative colour of each tile name (the painter's anchor colour, also used for particles). */
export const TILE_COLOR = {};
const tileIndex = new Map();

/**
 * Command. Registers a tile name and returns its texture-array layer. An alias name (textures/aliases.js: a tile painted byte for byte like
 * another) gets the layer of the tile it copies and adds no layer; it keeps its own TILE_COLOR entry.
 */
const registerTile = (name, color) => {
  const target = layerName(name);
  if (!tileIndex.has(target)) { tileIndex.set(target, TILES.length); TILES.push(target); }
  if (!(name in TILE_COLOR)) TILE_COLOR[name] = color;
  return tileIndex.get(target);
};

/** Query (reads the tile registry). Texture-array layer of a tile name, aliases included. @throws {Error} for a name no block registered */
export function tileLayer(name) {
  const layer = tileIndex.get(layerName(name));
  if (layer === undefined) throw new Error(`tileLayer: no tile named "${name}"`);
  return layer;
}

/**
 * Pure function. Six face tile names from a short tile spec.
 *
 * @param {string|object} spec - "stone", or {top, bottom, side, "+x": ...} (side fills +x -x +z -z; all fills the rest)
 * @returns {string[]} six tile names in face order
 *
 * @example faceTileNames({top: "grass_top", bottom: "dirt", side: "grass_side"}) // ["grass_side","grass_side","grass_top","dirt","grass_side","grass_side"]
 * @example faceTileNames("stone") // ["stone","stone","stone","stone","stone","stone"]
 */
export function faceTileNames(spec) {
  if (typeof spec === "string") return Array(6).fill(spec);
  const all = spec.all ?? spec.side ?? spec.top;
  const side = spec.side ?? all;
  return FACE_NAMES.map((f, i) => spec[f] ?? (i === 2 ? spec.top : i === 3 ? spec.bottom : side) ?? all);
}

const DEFAULTS = {
  shape: "cube", solid: true, opaque: true, alpha: null, liquid: null, light: 0, lightBlock: null, hardness: 1, tool: "pick", tier: 0,
  sound: "stone", cat: "nature", color: "#808080", drop: undefined, climb: false, damage: 0, slow: 1, bounce: 0, noItem: false,
  place: "normal", station: null, replaceable: false, attached: null, facing: null, boxes: null, collide: null,
};

/**
 * Command. Registers one block (appends to the registry).
 *
 * @param {string} key - unique key, also the default item key
 * @param {string} name - display name
 * @param {string|object} tiles - tile spec for faceTileNames
 * @param {object} o - overrides of DEFAULTS (see top of file)
 * @returns {number} block id
 */
function def(key, name, tiles, o = {}) {
  if (ID[key] !== undefined) throw new Error(`duplicate block key ${key}`);
  const d = {...DEFAULTS, ...o, id: blocks.length, key, name};
  d.item = o.item ?? key;
  d.tileNames = tiles ? faceTileNames(tiles) : Array(6).fill(null);
  d.faceTiles = d.tileNames.map(n => n === null ? 0 : registerTile(n, d.color));
  if (d.lightBlock === null) d.lightBlock = d.opaque ? 15 : 0;
  blocks.push(d);
  ID[key] = d.id;
  return d.id;
}

/* ---------- air ---------- */
def("air", "Air", null, {solid: false, opaque: false, noItem: true, replaceable: true, hardness: 0, color: "#000000"});

/* ---------- ground and stone ---------- */
def("stone", "Stone", "stone", {hardness: 1.5, drop: "rubble", sound: "stone", color: "#8a8d93", cat: "stone"});
def("rubble", "Rubble", "rubble", {hardness: 2, sound: "stone", color: "#7b7e84", cat: "stone"});
def("gravel", "Gravel", "gravel", {hardness: 0.6, tool: "spade", sound: "gravel", color: "#8d8a87", cat: "nature", fall: true, drop: "pebble", bonusDrop: ["flint", GRAVEL_FLINT_CHANCE]}); // digging gravel sometimes turns up a flint (gaps/handtools/)
def("deepstone", "Deepstone", "deepstone", {hardness: 2.4, sound: "stone", color: "#4a4e63", cat: "stone", tier: 1, drop: "deepstone"});
def("basalt", "Basalt", "basalt", {hardness: 2.2, sound: "stone", color: "#34363d", cat: "stone"});
def("chalk", "Chalk", "chalk", {hardness: 0.9, sound: "stone", color: "#e8e4d6", cat: "stone"});
def("slate", "Slate", "slate", {hardness: 1.8, sound: "stone", color: "#5d7084", cat: "stone"});
def("rustrock", "Rust Rock", "rustrock", {hardness: 1.6, sound: "stone", color: "#a4573a", cat: "stone"});
def("mesa_orange", "Orange Band Rock", "mesa_orange", {hardness: 1.2, sound: "stone", color: "#c97c3e", cat: "stone"});
def("mesa_cream", "Cream Band Rock", "mesa_cream", {hardness: 1.2, sound: "stone", color: "#dcc79b", cat: "stone"});
def("mesa_brown", "Brown Band Rock", "mesa_brown", {hardness: 1.2, sound: "stone", color: "#7a4e36", cat: "stone"});
def("slagrock", "Slagrock", "slagrock", {hardness: 2.6, sound: "stone", color: "#5a2f26", cat: "stone", light: 4, drop: "slag_chunk", tier: 1});
def("mossstone", "Mossy Stone", "mossstone", {hardness: 1.5, sound: "stone", color: "#6b8a62", cat: "stone", drop: "rubble"});
def("bedrock", "Core Rock", "bedrock", {hardness: -1, sound: "stone", color: "#222226", cat: "stone", noItem: false});

def("dirt", "Dirt", "dirt", {hardness: 0.5, tool: "spade", sound: "dirt", color: "#7a5636", bonusDrop: ["bait", WORM_CHANCE]}); // digging dirt or grass sometimes turns up a worm (gaps/fishing/)
def("grass", "Grass Block", {top: "grass_top", bottom: "dirt", side: "grass_side"}, {hardness: 0.6, tool: "spade", sound: "grass", color: "#5fae45", drop: "dirt", bonusDrop: ["bait", WORM_CHANCE]}); // digging dirt or grass sometimes turns up a worm (gaps/fishing/)
def("snowdirt", "Snowy Dirt", {top: "snow", bottom: "dirt", side: "snowdirt_side"}, {hardness: 0.6, tool: "spade", sound: "snow", color: "#e8f0f5", drop: "dirt"});
def("mud", "Mud", "mud", {hardness: 0.6, tool: "spade", sound: "mud", color: "#4f4033", slow: 0.6});
def("clay", "Clay", "clay", {hardness: 0.7, tool: "spade", sound: "mud", color: "#9aa3b3"});
def("sand", "Sand", "sand", {hardness: 0.5, tool: "spade", sound: "sand", color: "#e2d196", fall: true});
def("redsand", "Red Sand", "redsand", {hardness: 0.5, tool: "spade", sound: "sand", color: "#c8673d", fall: true});
def("salt", "Salt Crust", "salt", {hardness: 0.8, sound: "stone", color: "#f1f1ec"});
def("snow", "Snow Block", "snow", {hardness: 0.4, tool: "spade", sound: "snow", color: "#f2f8fb", drop: "snowball", dropMin: BALLS_PER_BLOCK}); // digging snow gives snowballs (throwables/)
def("packedsnow", "Packed Snow", "packedsnow", {hardness: 0.7, tool: "spade", sound: "snow", color: "#dbe8f0"});
def("ice", "Ice", "ice", {hardness: 0.5, sound: "glass", color: "#9fd0ee", opaque: false, alpha: "blend", shiny: ICE_SHINE, drop: null, lightBlock: 1, slip: true});
def("peat", "Peat", "peat", {hardness: 0.6, tool: "spade", sound: "dirt", color: "#3d2e22"});
def("sporeturf", "Spore Turf", {top: "sporeturf_top", bottom: "dirt", side: "sporeturf_side"}, {hardness: 0.6, tool: "spade", sound: "grass", color: "#5b4a78", drop: "dirt"});
def("glowturf", "Glow Turf", {top: "glowturf_top", bottom: "dirt", side: "glowturf_side"}, {hardness: 0.6, tool: "spade", sound: "grass", color: "#4fd6c0", light: 7, drop: "dirt"});
def("bone_block", "Bone Block", {top: "bone_top", side: "bone_side"}, {hardness: 1.2, sound: "bone", color: "#e3dccb", cat: "build"});

/* ---------- ores ---------- */
def("coal_ore", "Coal Seam", "coal_ore", {hardness: 2.4, drop: "coal", sound: "stone", color: "#2d2d30", cat: "ores"});
def("copper_ore", "Copper Ore", "copper_ore", {hardness: 2.6, drop: "copper_lump", sound: "stone", color: "#c47a4a", cat: "ores", tier: 1});
def("iron_ore", "Iron Ore", "iron_ore", {hardness: 3, drop: "iron_lump", sound: "stone", color: "#b59a86", cat: "ores", tier: 2});
def("sunstone_ore", "Sunstone Ore", "sunstone_ore", {hardness: 3.4, drop: "sunstone", sound: "crystal", color: "#f2a83a", cat: "ores", tier: 3, light: 6});
def("frostgem_ore", "Frostgem Ore", "frostgem_ore", {hardness: 3.6, drop: "frostgem", sound: "crystal", color: "#7fd8ef", cat: "ores", tier: 3, light: 3});
def("hive", "Mite Hive", "hive", {hardness: 2, drop: "slag_chunk", sound: "bone", color: "#7a3b2a", cat: "ores", light: 5});

/* ---------- crystals (full glowing blocks and cave-floor spikes) ---------- */
for (const [k, n, c, l] of [["amber", "Amber", "#ffb43a", 13], ["teal", "Teal", "#3fe0c8", 12], ["rose", "Rose", "#ff6fae", 12]]) {
  def(`crystal_${k}`, `${n} Crystal`, `crystal_${k}`, {hardness: 1.6, sound: "crystal", color: c, light: l, opaque: false, alpha: "blend", shiny: ICE_SHINE, lightBlock: 1, cat: "light", tier: 1});
  def(`spike_${k}`, `${n} Crystal Spike`, `spike_${k}`, {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0.6, sound: "crystal", color: c, light: l - 3, cat: "light", attached: "floor", boxes: [[3, 0, 3, 13, 12, 13]], tier: 0});
}

/* ---------- liquids: level 8 is a source, 7..1 flow outward and thin; see fluids.js ---------- */
for (const kind of ["water", "lava"]) {
  for (let level = 8; level >= 1; level--) {
    def(`${kind}_${level}`, kind === "water" ? "Water" : "Lava", kind === "water" ? "water" : "lava", {
      shape: "liquid", solid: false, opaque: false, alpha: kind === "water" ? "blend" : null, liquid: kind, level, hardness: -1, replaceable: true,
      light: kind === "lava" ? 15 : 0, lightBlock: kind === "water" ? 2 : 1, sound: "liquid", color: kind === "water" ? "#3f76e4" : "#ff6a1a",
      cat: "liquid", noItem: true, item: `${kind}_8`, damage: kind === "lava" ? 4 : 0, slow: kind === "water" ? 0.5 : 0.3,
    });
  }
}
/** Pure function. The block id of a liquid at a level (8 source .. 1 thinnest), or air for level 0. @example liquidId("water", 8) === ID.water_8 */
export const liquidId = (kind, level) => level <= 0 ? 0 : ID[`${kind}_${Math.min(8, level)}`];

/* ---------- plants ---------- */
const plant = (key, name, color, o = {}) => def(key, name, key, {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", color, cat: "plants", replaceable: true, attached: "floor", boxes: [[3, 0, 3, 13, 14, 13]], ...o});
plant("tallgrass", "Tall Grass", "#6bb752", {drop: "fiber", dropChance: 0.35, boxes: [[2, 0, 2, 14, 12, 14]]});
plant("fern", "Fern", "#3f8a4a", {drop: "fern"});  // drops itself (green dye and mossy brick need the item; fiber has other sources)
plant("reed", "Reed", "#8fa85a", {boxes: [[4, 0, 4, 12, 16, 12]], drop: "fiber"});
plant("dry_brush", "Dry Brush", "#a08a55", {drop: "stick", dropChance: 0.5});
plant("flower_sunpoppy", "Sunpoppy", "#f5c518", {drop: "flower_sunpoppy"});
plant("flower_bluebell", "Bluebell", "#4a7bd8", {drop: "flower_bluebell"});
plant("flower_pinkwhorl", "Pinkwhorl", "#e86aa6", {drop: "flower_pinkwhorl"});
plant("flower_frostbloom", "Frostbloom", "#bfe9ff", {drop: "flower_frostbloom"});
plant("flower_emberlily", "Ember Lily", "#ff7a2e", {drop: "flower_emberlily"});
plant("toadcap", "Toadcap", "#d24a3c", {drop: "toadcap", boxes: [[4, 0, 4, 12, 9, 12]], food: true});
plant("glowcap", "Glowcap", "#4fd6c0", {drop: "glowcap", light: 9, boxes: [[4, 0, 4, 12, 9, 12]]});
plant("berry_bush", "Berry Bush", "#3f7a3a", {drop: "berries", dropMin: 1, dropMax: 3, boxes: [[1, 0, 1, 15, 13, 15]], solid: true, collide: [[2, 0, 2, 14, 12, 14]], slow: 0.6});
plant("bogbulb", "Bog Bulb", "#8fe0a5", {light: 8, boxes: [[1, 0, 1, 15, 2, 15]], drop: "bogbulb", cat: "light"});
plant("sprout_a", "Seedling", "#79b84a", {drop: "seedling", boxes: [[3, 0, 3, 13, 8, 13]], hardness: 0});
def("spikepost", "Spikepost", {top: "spikepost_top", side: "spikepost_side"}, {shape: "box", boxes: [[1, 0, 1, 15, 16, 15]], opaque: false, hardness: 0.4, tool: "any", sound: "grass", color: "#4a8a4a", damage: 1, cat: "plants", attached: "floor"});
def("dangler", "Dangler Vine", "dangler", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", color: "#7dd68a", light: 8, cat: "light", attached: "ceiling", climb: true, boxes: [[3, 0, 3, 13, 16, 13]], replaceable: true, drop: "dangler"});
def("hangvine", "Hang Vine", "hangvine", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", color: "#3f7a3a", cat: "plants", attached: "ceiling", climb: true, boxes: [[3, 0, 3, 13, 16, 13]], replaceable: true, drop: "hangvine"});
def("web", "Silk Web", "web", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0.3, tool: "any", sound: "cloth", color: "#e8e8e8", cat: "build", slow: 0.25, boxes: [[0, 0, 0, 16, 16, 16]], drop: "fiber"});

/* ---------- trees ---------- */
const TREES = [
  ["oak", "Oak", "#8a6a3e", "#4f9a3a"], ["pine", "Pine", "#5a4328", "#2f6b46"], ["cloud", "Cloudbark", "#d9d4c8", "#8cc060"], ["bog", "Bogwood", "#4a4a3a", "#5a7a3a"],
];
for (const [k, n, wood, leaf] of TREES) {
  def(`${k}_log`, `${n} Log`, {top: `${k}_log_top`, bottom: `${k}_log_top`, side: `${k}_log_side`}, {hardness: 1.4, tool: "axe", sound: "wood", color: wood, cat: "wood"});
  def(`${k}_leaves`, `${n} Leaves`, `${k}_leaves`, {opaque: false, alpha: "cutout", hardness: 0.2, tool: "any", sound: "leaves", color: leaf, cat: "wood", lightBlock: 1, drop: null, leaf: k});
}
def("ember_leaves", "Ember Leaves", "ember_leaves", {opaque: false, alpha: "cutout", hardness: 0.2, tool: "any", sound: "leaves", color: "#d8742a", cat: "wood", lightBlock: 1, drop: null, leaf: "oak"});
def("blossom_leaves", "Blossom Leaves", "blossom_leaves", {opaque: false, alpha: "cutout", hardness: 0.2, tool: "any", sound: "leaves", color: "#f0a6c8", cat: "wood", lightBlock: 1, drop: null, leaf: "cloud"});
def("cap_red", "Toadcap Block", "cap_red", {hardness: 0.5, tool: "axe", sound: "wood", color: "#c8463a", cat: "wood"});
def("cap_glow", "Glowcap Block", "cap_glow", {hardness: 0.5, tool: "axe", sound: "wood", color: "#3fd0b8", cat: "wood", light: 11});
def("cap_stem", "Cap Stem", {top: "cap_stem_top", bottom: "cap_stem_top", side: "cap_stem_side"}, {hardness: 0.6, tool: "axe", sound: "wood", color: "#e6dcc4", cat: "wood"});

/* ---------- build families: full block + slab (bottom/top) + stairs (4 facings) ---------- */
export const FAMILIES = [];
/**
 * Command. Registers a block with its slab and stair variants.
 * @param {string} key - base key; variants are key_slab, key_slab_top, key_stair_n/e/s/w
 * @param {string} name - display name
 * @param {string|object} tiles
 * @param {object} o - overrides (hardness, tool, sound, color, cat, light ...)
 */
function family(key, name, tiles, o = {}) {
  const base = {cat: "build", ...o};
  def(key, name, tiles, base);
  const slabBase = {...base, shape: "slab", opaque: false, lightBlock: 0, place: "slab"};
  def(`${key}_slab`, `${name} Slab`, tiles, {...slabBase, boxes: [[0, 0, 0, 16, 8, 16]], variant: "bottom"});
  def(`${key}_slab_top`, `${name} Slab`, tiles, {...slabBase, boxes: [[0, 8, 0, 16, 16, 16]], item: `${key}_slab`, variant: "top"});
  for (const f of [0, 1, 2, 3]) {
    // the tall back is on the facing side: n = high at -z
    const hi = [[0, 8, 0, 16, 16, 8], [8, 8, 0, 16, 16, 16], [0, 8, 8, 16, 16, 16], [0, 8, 0, 8, 16, 16]][f];
    def(`${key}_stair_${FACING_NAMES[f]}`, `${name} Stairs`, tiles, {...slabBase, shape: "stair", place: "stair", facing: f, boxes: [[0, 0, 0, 16, 8, 16], hi], item: `${key}_stair`});
  }
  FAMILIES.push(key);
}
for (const [k, n, wood] of TREES.map(([k, n, w]) => [k, n, w])) family(`${k}_planks`, `${n} Planks`, `${k}_planks`, {hardness: 1.2, tool: "axe", sound: "wood", color: wood, cat: "wood"});
family("polished", "Polished Stone", "polished", {hardness: 1.8, color: "#9a9da5"});
family("rubble_brick", "Rubble Bricks", "rubble_brick", {hardness: 1.8, color: "#7e7a76"});
family("stone_brick", "Stone Bricks", "stone_brick", {hardness: 1.8, color: "#8f9299"});
family("mossy_brick", "Mossy Bricks", "mossy_brick", {hardness: 1.8, color: "#6f8f66"});
family("basalt_brick", "Basalt Bricks", "basalt_brick", {hardness: 2.2, color: "#3a3c44"});
family("deep_brick", "Deepstone Bricks", "deep_brick", {hardness: 2.4, color: "#50546c", tier: 1});
family("chalk_brick", "Chalk Bricks", "chalk_brick", {hardness: 1.0, color: "#ece8da"});
family("slate_tile", "Slate Tiles", "slate_tile", {hardness: 1.8, color: "#64788e"});
family("red_brick", "Red Bricks", "red_brick", {hardness: 1.8, color: "#a4503a"});
family("salt_brick", "Salt Bricks", "salt_brick", {hardness: 1.0, color: "#ece8e0"});
family("snow_brick", "Snow Bricks", "snow_brick", {hardness: 0.8, tool: "spade", sound: "snow", color: "#e4eef4"});
family("thatch", "Thatch", "thatch", {hardness: 0.5, tool: "axe", sound: "grass", color: "#c9a85a"});
family("shingle_red", "Red Shingles", "shingle_red", {hardness: 1.2, color: "#b5432f"});
family("shingle_blue", "Blue Shingles", "shingle_blue", {hardness: 1.2, color: "#3f64b0"});
family("shingle_green", "Green Shingles", "shingle_green", {hardness: 1.2, color: "#3f8a58"});

def("pillar", "Carved Pillar", {top: "pillar_top", bottom: "pillar_top", side: "pillar_side"}, {hardness: 2, color: "#a5a8ae", cat: "build"});
def("bookshelf", "Bookshelf", {top: "oak_planks", bottom: "oak_planks", side: "bookshelf"}, {hardness: 1, tool: "axe", sound: "wood", color: "#8a6a3e", cat: "build", container: 27, loot: "shelf", openSound: "page_flip"}); // holds books: what, by place (shelves/place.js, game.js lootTable)
def("barrel", "Barrel", {top: "barrel_top", bottom: "barrel_top", side: "barrel_side"}, {hardness: 1, tool: "axe", sound: "wood", color: "#8a5e34", ...BARREL_FIELDS}); // storage like the Storage Crate (gaps/keeps/blocks.js)

/* ---------- colours: fluff (soft) and plaster (hard) ---------- */
export const COLORS = [
  ["white", "White", "#f2f2ee"], ["gray", "Gray", "#7b7d82"], ["black", "Black", "#2a2a2e"], ["red", "Red", "#c8463a"], ["orange", "Orange", "#e0803a"],
  ["yellow", "Yellow", "#e8c93e"], ["green", "Green", "#58a346"], ["teal", "Teal", "#3aa6a0"], ["blue", "Blue", "#4a74d0"], ["purple", "Purple", "#8a5ac8"], ["pink", "Pink", "#e88ab8"],
];
for (const [k, n, c] of COLORS) def(`fluff_${k}`, `${n} Fluff`, `fluff_${k}`, {hardness: 0.4, tool: "any", sound: "cloth", color: c, cat: "color"});
for (const [k, n, c] of COLORS) def(`plaster_${k}`, `${n} Plaster`, `plaster_${k}`, {hardness: 1, color: c, cat: "color"});

/* ---------- glass and lights ---------- */
def("glass", "Glass", "glass", {opaque: false, alpha: "blend", hardness: 0.3, tool: "any", sound: "glass", color: "#cfe8f0", cat: "build", drop: null, lightBlock: 0, shiny: true});
for (const [k, n, c] of [["red", "Red", "#d85a5a"], ["blue", "Blue", "#5a7ad8"], ["green", "Green", "#5ad88a"], ["amber", "Amber", "#e8b24a"]])
  def(`glass_${k}`, `${n} Glass`, `glass_${k}`, {opaque: false, alpha: "blend", hardness: 0.3, tool: "any", sound: "glass", color: c, cat: "build", drop: null, lightBlock: 0, shiny: true});
def("lumen", "Lumen Block", "lumen", {hardness: 0.6, sound: "glass", color: "#fff1b0", light: 15, cat: "light"});
def("moonlamp", "Moon Lamp", "moonlamp", {hardness: 0.6, sound: "glass", color: "#cfe0ff", light: 13, cat: "light"});
def("emberlamp", "Ember Lamp", "emberlamp", {hardness: 0.6, sound: "glass", color: "#ff9a4a", light: 13, cat: "light"});
def("lantern", "Lantern", "lumen", {shape: "box", boxes: lanternBoxes(registerTile, "iron", false), opaque: false, hardness: 0.4, tool: "any", sound: "metal", color: "#f0b84a", light: 14, cat: "light", attached: "floor"});
/** Height (16ths) of a standing torch: the tile paints the flame in its top four rows, so the box must reach row 3 (y 12) for the flame to show. */
const TORCH_H = 12;
def("campfire", "Campfire", {top: "fire_top", side: "fire_side"}, {shape: "box", boxes: campfireBoxes().map(b => [...b.slice(0, 6), b[6].map(n => registerTile(n, "#e8742a"))]), opaque: false, hardness: 0.5, tool: "any", sound: "wood", color: "#e8742a", light: 14, cat: "light", damage: 1, attached: "floor"});
def("torch", "Torch", {all: "torch_side", top: "torch_top", bottom: "torch_side"}, {shape: "box", solid: false, opaque: false, boxes: [[7, 0, 7, 9, TORCH_H, 9]], hardness: 0, tool: "any", sound: "wood", color: "#ffb74a", light: 14, cat: "light", attached: "floor", place: "torch"});
for (const f of [0, 1, 2, 3]) {
  // facing = direction the torch leans toward (away from the wall it is fixed on)
  def(`torch_${FACING_NAMES[f]}`, "Torch", {all: "torch_side", top: "torch_top", bottom: "torch_side"}, {shape: "torch_wall", solid: false, opaque: false, hardness: 0, tool: "any", sound: "wood", color: "#ffb74a", light: 14, cat: "light", attached: "wall", facing: f, item: "torch", boxes: [[6, 2, 6, 10, 12, 10]]});
}
def("frost_torch", "Frost Torch", {all: "torch_blue_side", top: "torch_blue_top", bottom: "torch_blue_side"}, {shape: "box", solid: false, opaque: false, boxes: [[7, 0, 7, 9, TORCH_H, 9]], hardness: 0, tool: "any", sound: "wood", color: "#6ab0ff", light: 13, cat: "light", attached: "floor", place: "torch", noItem: false});

/* ---------- rope, ladders, doors, fences ---------- */
/** Collision height of fences, rails and walls (16ths). A jump rises 1.54 blocks (24.6 sixteenths), so this must stay above that or a jump hops the fence. */
const FENCE_HEIGHT = 26;
def("rope", "Rope", "rope", {shape: "rope", solid: false, opaque: false, alpha: "cutout", hardness: 0.1, tool: "any", sound: "cloth", color: "#b8975a", climb: true, cat: "build", boxes: [[6, 0, 6, 10, 16, 10]], attached: "ceiling_or_rope"});
def("rope_rail", "Rope Rail", "rope", {shape: "fence", opaque: false, hardness: 0.3, tool: "any", sound: "cloth", color: "#b8975a", cat: "build", collide: [[6, 0, 6, 10, FENCE_HEIGHT, 10]], connects: "rail", noItem: false});
def("fence", "Plank Fence", "oak_planks", {shape: "fence", opaque: false, hardness: 1, tool: "axe", sound: "wood", color: "#8a6a3e", cat: "build", collide: [[5, 0, 5, 11, FENCE_HEIGHT, 11]], connects: "fence"});
def("stone_wall", "Stone Wall", "stone_brick", {shape: "fence", opaque: false, hardness: 1.8, sound: "stone", color: "#8f9299", cat: "build", collide: [[4, 0, 4, 12, FENCE_HEIGHT, 12]], connects: "fence", wide: true});
def("cage_bars", "Cage Bars", "cage_bars", {shape: "fence", opaque: false, alpha: "cutout", hardness: 2, sound: "metal", color: "#9aa0aa", cat: "build", collide: [[6, 0, 6, 10, 16, 10]], connects: "fence", thin: true});
for (const f of [0, 1, 2, 3]) {
  // ladder facing = side of the support block the ladder sits against is opposite; facing = direction it points (away from the wall)
  def(`ladder_${FACING_NAMES[f]}`, "Ladder", "ladder", {shape: "ladder", solid: false, opaque: false, alpha: "cutout", hardness: 0.4, tool: "axe", sound: "wood", color: "#8a6a3e", climb: true, cat: "build", attached: "wall", facing: f, item: "ladder", place: "ladder", boxes: [[0, 0, 0, 16, 16, 3]]});
}
for (const f of [0, 1, 2, 3]) {
  def(`door_${FACING_NAMES[f]}`, "Plank Door", "door", {shape: "door", opaque: false, alpha: "cutout", hardness: 1, tool: "axe", sound: "wood", color: "#8a6a3e", cat: "build", facing: f, item: "door", place: "door", open: false});
  def(`door_open_${FACING_NAMES[f]}`, "Plank Door", "door", {shape: "door", solid: false, opaque: false, alpha: "cutout", hardness: 1, tool: "axe", sound: "wood", color: "#8a6a3e", cat: "build", facing: f, item: "door", place: "door", open: true});
}

/* ---------- functional blocks ---------- */
def("workbench", "Workbench", {top: "workbench_top", bottom: "oak_planks", side: "workbench_side"}, {hardness: 1.2, tool: "axe", sound: "wood", color: "#a0723e", cat: "function", station: "bench"});
def("kiln", "Kiln", {top: "kiln_top", bottom: "stone", side: "kiln_side"}, {hardness: 2, sound: "stone", color: "#7c6a62", cat: "function", station: "kiln", light: 8});
def("forge", "Forge", {top: "forge_top", bottom: "stone", side: "forge_side"}, {hardness: 3, sound: "metal", color: "#4a4a52", cat: "function", station: "forge", tier: 1});
def("crate", "Storage Crate", {top: "crate_top", bottom: "crate_top", side: "crate_side"}, {hardness: 1.2, tool: "axe", sound: "wood", color: "#a07a45", cat: "function", container: 27});
def("cot", "Cot", {top: "cot_top", bottom: "oak_planks", side: "cot_side"}, {shape: "box", boxes: [[0, 0, 0, 16, 9, 16]], opaque: false, hardness: 0.4, tool: "axe", sound: "cloth", color: "#d85a5a", cat: "function", station: "cot"});
def("spring_pad", "Spring Pad", {top: "spring_top", side: "spring_side"}, {shape: "box", boxes: [[0, 0, 0, 16, 5, 16]], opaque: false, hardness: 0.6, sound: "metal", color: "#e8c93e", cat: "function", bounce: 1.25});
def("zip_post", "Zip Post", {top: "zip_top", bottom: "zip_top", side: "zip_side"}, {shape: "box", boxes: [[5, 0, 5, 11, 16, 11]], opaque: false, hardness: 1, tool: "axe", sound: "wood", color: "#c8a05a", cat: "function"});
def("blast_keg", "Blast Keg", {top: "keg_top", bottom: "keg_top", side: "keg_side"}, {hardness: 0.2, tool: "any", sound: "wood", color: "#c8463a", cat: "function", explosive: 4});
def("bridge_plank", "Bridge Plank", "bridge_plank", {shape: "plate", boxes: [[0, 12, 0, 16, 16, 16]], opaque: false, hardness: 0.6, tool: "axe", sound: "wood", color: "#a07a45", cat: "build"});
def("glimmer_plank", "Glimmer Plank", "glimmer_plank", {shape: "plate", boxes: [[0, 12, 0, 16, 16, 16]], opaque: false, alpha: "blend", hardness: 0.2, tool: "any", sound: "crystal", color: "#9fe8ff", light: 10, cat: "function", drop: null, decays: 25});
def("flare", "Flare", "lumen", {shape: "box", boxes: [[5, 0, 5, 11, 6, 11]], solid: false, opaque: false, hardness: 0, tool: "any", sound: "glass", color: "#9ff5e0", light: 12, cat: "light", noItem: true, drop: null, decays: 90, attached: "floor"});
def("stalac_a", "Stalactite", "stalactite", {shape: "taper_down", boxes: [[2, 0, 2, 14, 16, 14]], collide: [[3, 0, 3, 13, 16, 13]], opaque: false, hardness: 1, sound: "stone", color: "#b8b2a2", cat: "stone", item: "stalactite", attached: "ceiling", taper: [14, 11]});
def("stalac_b", "Stalactite", "stalactite", {shape: "taper_down", boxes: [[3, 0, 3, 13, 16, 13]], collide: [[4, 0, 4, 12, 16, 12]], opaque: false, hardness: 1, sound: "stone", color: "#b8b2a2", cat: "stone", item: "stalactite", attached: "ceiling", taper: [11, 7]});
def("stalac_c", "Stalactite", "stalactite", {shape: "taper_down", boxes: [[5, 0, 5, 11, 16, 11]], collide: [[6, 0, 6, 10, 16, 10]], opaque: false, hardness: 1, sound: "stone", color: "#b8b2a2", cat: "stone", item: "stalactite", attached: "ceiling", taper: [7, 2]});
def("stalag_a", "Stalagmite", "stalactite", {shape: "taper_up", boxes: [[2, 0, 2, 14, 16, 14]], collide: [[3, 0, 3, 13, 16, 13]], opaque: false, hardness: 1, sound: "stone", color: "#b8b2a2", cat: "stone", item: "stalagmite", attached: "floor", taper: [14, 11]});
def("stalag_b", "Stalagmite", "stalactite", {shape: "taper_up", boxes: [[3, 0, 3, 13, 16, 13]], collide: [[4, 0, 4, 12, 16, 12]], opaque: false, hardness: 1, sound: "stone", color: "#b8b2a2", cat: "stone", item: "stalagmite", attached: "floor", taper: [11, 7]});
def("stalag_c", "Stalagmite", "stalactite", {shape: "taper_up", boxes: [[5, 0, 5, 11, 16, 11]], collide: [[6, 0, 6, 10, 16, 10]], opaque: false, hardness: 1, sound: "stone", color: "#b8b2a2", cat: "stone", item: "stalagmite", attached: "floor", taper: [7, 2]});
def("sprout_b", "Young Sprout", "sprout_b", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", color: "#79b84a", cat: "plants", attached: "floor", boxes: [[3, 0, 3, 13, 12, 13]], drop: "seedling", replaceable: true, noItem: true});

/* ---------- Lantern Atlas additions (appended at the end so ids of older blocks and saved edits never move) ----------
   Every tile name below already has a painter in textures.js (paintTiles throws for a tile without one); the texture agent may give
   these blocks their own tiles later (see agents/.scratchpad/voxel2/changes.md). */
/** Speed (blocks per second) at which an escalator step carries a body along its slope. */
export const ESCALATOR_SPEED = 2.6;
def("shrine_dark", "Dark Lantern", {top: "pillar_top", bottom: "pillar_top", side: "slate_tile"}, {hardness: 3, sound: "stone", color: "#5d7084", cat: "light", drop: "shrine_dark", shrine: "dark"});
def("shrine_lit", "Lit Lantern", {top: "pillar_top", bottom: "pillar_top", side: "lumen"}, {hardness: 3, sound: "glass", color: "#fff1b0", cat: "light", light: 15, drop: "shrine_dark", shrine: "lit"});
def("hay_bale", "Hay Bale", {top: "hay_side", bottom: "hay_side", side: "hay_side", "+x": "hay_end", "-x": "hay_end"}, {hardness: 0.5, tool: "axe", sound: "grass", color: "#c9a85a", cat: "build", place: "axis"});
def("crop_wheat", "Wheat", "wheat_ripe", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", color: "#d8b84a", cat: "plants", replaceable: true, attached: "floor", boxes: [[2, 0, 2, 14, 14, 14]], drop: "wheat", dropMin: 1, dropMax: 2});
def("crop_cabbage", "Cabbage Patch", "cabbage_head", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", color: "#7fc060", cat: "plants", replaceable: true, attached: "floor", boxes: [[3, 0, 3, 13, 8, 13]], drop: "berries"});
def("crop_sunflower", "Sunflower", "sunflower_tall", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", color: "#f5c518", cat: "plants", replaceable: true, attached: "floor", boxes: [[3, 0, 3, 13, 16, 13]], drop: "flower_sunpoppy"});
def("tilled", "Tilled Soil", {top: "tilled_top", bottom: "dirt", side: "dirt"}, {hardness: 0.5, tool: "spade", sound: "dirt", color: "#4a3a2a", drop: "dirt"});
def("glass_tower", "Tower Glass", "glass_blue", {opaque: false, alpha: "blend", hardness: 0.4, tool: "any", sound: "glass", color: "#7ab8d8", cat: "build", drop: null, lightBlock: 0, shiny: true});
def("window_lit", "Lit Window", "glass_amber", {opaque: false, alpha: "blend", hardness: 0.4, tool: "any", sound: "glass", color: "#ffd27a", cat: "light", drop: null, lightBlock: 0, light: 9, shiny: true});
for (const [dir, name, sign] of [["up", "Escalator Up", 1], ["down", "Escalator Down", -1]]) {
  for (const f of [0, 1, 2, 3]) {
    const hi = [[0, 8, 0, 16, 16, 8], [8, 8, 0, 16, 16, 16], [0, 8, 8, 16, 16, 16], [0, 8, 0, 8, 16, 16]][f];
    const [dx, dz] = FACING_STEP[f];
    def(`esc${dir}_stair_${FACING_NAMES[f]}`, name, {top: "slate_tile", bottom: "basalt_brick", side: "basalt_brick"}, {shape: "box", opaque: false, lightBlock: 0, place: "stair", facing: f, boxes: [[0, 0, 0, 16, 8, 16], hi],
      hardness: 1.5, sound: "metal", color: "#4a4e5a", cat: "function", item: `esc${dir}_stair`, carry: [dx * sign * ESCALATOR_SPEED, dz * sign * ESCALATOR_SPEED]});
  }
}

/* ---------- world finds: vault chests, urns, rumour boards, treasure blocks, trap floors (tiles reused; see changes2.md "world finds") ---------- */
def("vault_chest", "Vault Chest", {top: "crate_top", bottom: "crate_top", side: "crate_side"}, {hardness: 1.5, tool: "axe", sound: "wood", color: "#8a5a2a", cat: "function", container: 27, loot: "vault"});
def("old_urn", "Old Urn", {top: "barrel_top", bottom: "barrel_top", side: "barrel_side"}, {hardness: 0.6, tool: "any", sound: "stone", color: "#a8793c", cat: "function", container: 27, loot: "urn"});
def("rumour_board", "Rumour Board", {top: "oak_planks", bottom: "oak_planks", side: "bookshelf"}, {hardness: 1, tool: "axe", sound: "wood", color: "#8a6a3e", cat: "function", board: true});
def("moon_glass", "Moon Glass", "glass_blue", {opaque: false, alpha: "blend", hardness: 0.6, tool: "any", sound: "glass", color: "#bfe4ff", cat: "light", light: 8, lightBlock: 0, shiny: true});
def("star_marble", "Star Marble", "polished", {hardness: 1.4, sound: "stone", color: "#e8e8f2", cat: "build"});
def("salt_lamp", "Salt Lamp", "salt", {hardness: 0.8, sound: "stone", color: "#ffc88a", cat: "light", light: 12});
def("crumble_tile", "Worn Tile", "stone_brick", {hardness: 1.5, sound: "stone", color: "#8a8d93", cat: "build", crumble: 0.45, drop: "stone_brick"});
/* fairy light bulbs (finds/lanterns.js): a stepped teardrop hanging from the top of the cell, not solid, with block light; the lantern models and the brass, chained and paper lanterns are there too */
/* lightColor: a bulb casts its own colour, not the softened map colour (rgblight.js); the strings of lights in towns do the same (finds/bulblights.js) */
for (const [k, n, tile, c] of [["warm", "Warm", "lumen", "#ffd78a"], ["red", "Red", "plaster_red", "#ff6a5a"], ["green", "Green", "plaster_green", "#6aff8a"], ["blue", "Blue", "plaster_blue", "#7aa0ff"]])
  def(`fairy_${k}`, `${n} Fairy Light`, tile, {shape: "box", solid: false, opaque: false, boxes: bulbBoxes(registerTile, k), hardness: 0.1, tool: "any", sound: "glass", color: c, lightColor: c, light: 8, cat: "light"});
registerLanternBlocks({def, registerTile});

/* ---------- light engine parts: beam lantern, mirror, splitter, filters, shutter, lamp, rotor, piston, lift (see light/parts.js) ---------- */
registerLightBlocks(def);

/* ---------- nature: woods, leaves, fruit, ground cover, flowers, water plants, coral, snow layers, saplings (see nature/blockdefs.js) ---------- */
registerNatureBlocks(def, blocks, ID);

/* ---------- biomes and enemies: glowing fen, crystal caves, geodes, the keep, underground layers (see biomes2/blockdefs.js) ---------- */
registerBiomes2Blocks(def, blocks, ID, registerTile);

/* ---------- the Ages: linking books, steam machines, sap wheels, the dial (see ages/blocks.js) ---------- */
registerAgeBlocks(def);

/* ---------- furniture: chairs, sofas, beds, tables, storage, lamps, rugs, plants, kitchen, bath, store fittings (see furniture/blockdefs.js) ---------- */
registerFurnitureBlocks({def, registerTile, faceTileNames});

/* ---------- assemblies: tether anchor, chain link stand-in, airship helm (see skyisland/blockdefs.js) ---------- */
registerSkyBlocks(def);

/* ---------- doors: swinging, sliding, rolling and automatic multi-cell doors, gates, trapdoors (see doors/ and multiblock/) ---------- */
registerDoorBlocks({def, registerTile, faceTileNames});

/* ---------- landmarks: the family house's letter, keepsake and loose shelf (see landmarks/blockdefs.js) ---------- */
registerLandmarkBlocks(def);

/* ---------- Frost Torch on walls (appended here so no older block id moves) ---------- */
for (const f of [0, 1, 2, 3]) {
  def(`frost_torch_${FACING_NAMES[f]}`, "Frost Torch", {all: "torch_blue_side", top: "torch_blue_top", bottom: "torch_blue_side"}, {shape: "torch_wall", solid: false, opaque: false, hardness: 0, tool: "any", sound: "wood", color: "#6ab0ff", light: 13, cat: "light", attached: "wall", facing: f, item: "frost_torch", boxes: [[6, 2, 6, 10, 12, 10]]});
}

/* ---------- underground biomes: the old mine and the lattice station (see biomes2/depthsdefs.js), appended last so no older block id moves ---------- */
registerDepthsBlocks(def);

/* ---------- block shapes: upside-down stairs, vertical slabs, walls, fences, panes, carpets, axis logs, waterlogged twins (see shapes/define.js) ---------- */
registerShapeBlocks({def, registerTile, faceTileNames}, blocks, ID, FAMILIES);

/* ---------- rails: straight, curves, slopes, switches, boosters, brakes, stations, detectors (see rails/blockdefs.js), appended after the shapes ---------- */
registerRailBlocks(def, blocks, ID);

/* ---------- music boxes: a blank one and one recorded box per music theme (see music/blockdefs.js), appended last so no older block id moves ---------- */
registerMusicBlocks(def);

/* ---------- military: sandbags, ammo and armoury crates, lockers, razor wire (see military/blockdefs.js), appended after the music boxes ---------- */
registerMilitaryBlocks(def);
registerVehicleBlocks(def);

/* ---------- crystal formations: faceted prisms of the six crystal colours, spires, leans, hanging points, wall shards (see biomes2/xtalmodels.js), appended last so no older block id moves ---------- */
registerCrystalBlocks(def);

/* ---------- formations: stalactites, stalagmites, icicles and ice spikes in a ladder of tapered pieces (see formations/blockdefs.js), appended after the crystals so no older block id moves ---------- */
registerFormationBlocks(def);

/* ---------- test facility: panels, glass, buttons, gates, pads, fields, bridge plates, cubes (see testlab/blockdefs.js), appended last so no older block id moves ---------- */
registerTestlabBlocks(def);

/* ---------- produce: watermelon, pumpkin, wheat growth stages, hay bale turns (see produce/blockdefs.js), appended last so no older block id moves ---------- */
registerProduceBlocks({def, registerTile, faceTileNames});

/* ---------- signals: levers, plates, sensors, relays, pistons, doors servos, note blocks, hoppers, scaffolding, concrete, signs, banners, frames, pots (see signals/blockdefs.js), appended last so no older block id moves ---------- */
registerSignalBlocks(def, ID);

/* ---------- deep layers: cinder glass and ash of the underworld islands (see deep/blockdefs.js), appended last so no older block id moves ---------- */
registerDeepBlocks(def);

/* ---------- big structures of the tall world: Undermere, the silo city, the starship (see vast/blocks.js), appended last so no older block id moves ---------- */
registerVastBlocks(def);

/* ---------- the belt: moon dust, finds of the cube worlds, world pillars, the spaceship, linking books to the cube worlds (see space/blocks.js), appended last so no older block id moves ---------- */
registerSpaceBlocks(def, blocks, ID);

/* ---------- test facility entrances: corn of the cornfield door, the weed mat over the rainforest drop (see testlab/blockdefs.js), appended last so no older block id moves ---------- */
registerEntranceBlocks(def);

/* ---------- test facility co-op wing: signs of chambers 16 to 24, players signs (see testlab/blockdefs.js), appended last so no older block id moves ---------- */
registerCoopBlocks(def);

/* ---------- the seven later Ages: orchard lanterns, cairn lamps, kiln grates, bell shutters, mirrors, brine valves (see ages/blocks.js), appended last so no older block id moves ---------- */
registerAgePlaceBlocks(def);

/* ---------- sundries: workstations, bell, path, cave growths, aging copper, Skybeam, Tide Heart, Light Rod, trophies, glazed tiles, jelly and syrup (see sundries/blockdefs.js), appended last so no older block id moves ---------- */
registerSundryBlocks({def, registerTile}, ID);

/* ---------- dungeons: temple walls, trap plates, dart walls, blade pivots, boulder gates, plinths, levers, relic cases, chests (see dungeons/blockdefs.js), appended last so no older block id moves ---------- */
registerDungeonBlocks({def, registerTile}, ID);

/* ---------- Undermere 2: the Wickfolk script, letters, supper, vote tokens, the water gate, the Heart, the Skyglass (see vast/undermere/blocks.js), appended last so no older block id moves ---------- */
registerUndermere2Blocks(def);

/* ---------- Low Tide: sea floor, wrecks, coral, kelp, Highdry, the ferry's things (see worlds/lowtide/blocks.js), appended last so no older block id moves ---------- */
registerLowTideBlocks(def);

/* ---------- liminal places: the Yellow Rooms, the seams into them, the dead mall under the field stair (see liminal/blocks.js), appended last so no older block id moves ---------- */
registerLiminalBlocks(def, blocks, ID);

/* ---------- flags: flagpole pieces and a flag top per design (see flags/blocks.js), appended last so no older block id moves ---------- */
registerFlagBlocks({def, registerTile});

/* ---------- waterlogged crystal shards: the teal shards on the bed of cave lakes and flooded caves stand in water, so they come as a block with a water source in it (biomes2/worldgen.js, deep/decorate.js), appended last so no older block id moves ---------- */
waterlog(def, blocks[ID.xtal_teal_bud]);

/* ---------- Buddyballs: the Buddy Box (see buddies/blocks.js), appended last so no older block id moves ---------- */
registerBuddyBlocks(def); registerMoonBlocks(def); // the Moon's lunar ice and its one cheese (space/moonblocks.js), appended last so no older block id moves

/* ---------- underground biomes: the exclusive blocks of each biome, one call per biome (see deep/biomes/blocks.js), appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "ash_dunes");
registerUndergroundBlocks(def, "lava_delta");

/* ---------- the larder: carrot and potato plants, wet soil, cake slices (see gaps/larder/blockdefs.js), appended last so no older block id moves ---------- */
registerLarderBlocks({def, registerTile, blocks, ID});

/* ---------- keeps: trash can, jukebox and its discs, armor stand, mailbox, scarecrow, statue, sundial, piggy bank (see gaps/keeps/blocks.js), appended last so no older block id moves ---------- */
registerKeepBlocks({def, registerTile}, ID);

/* ---------- chimneys: the Smokestack and the Boiler Vent (see chimneys/blockdefs.js), appended last so no older block id moves ---------- */
registerChimneyBlocks(def);

/* ---------- Forge Gym plates: the standing, glowing and half-sunk looks of the plates that cross the lava (see buddies/gyms/plateblocks.js), appended last so no older block id moves ---------- */
registerForgePlateBlocks(def);

/* ---------- linking books: every block that links becomes a pedestal (boxes, tiles, soft light); the book itself is a rig on top of it (see ages/bookstand.js). No id moves. ---------- */
upgradeBookBlocks(blocks, registerTile);

/* ---------- underground biomes of the cave layers: one call per biome, each after every older registration so no saved block id moves (deep/biomes/blocks.js) ---------- */
registerUndergroundBlocks(def, "still_cenote");
registerUndergroundBlocks(def, "root_mat");
registerUndergroundBlocks(def, "vein_terraces");
registerUndergroundBlocks(def, "salt_bed");

/* ---------- elevators: rail, car plate, console, doors (see elevator/blockdefs.js), appended last so no older block id moves ---------- */
registerElevatorBlocks(def, registerTile, faceTileNames);

/* ---------- waterlogged twins of everything thin or shaped that is registered above: torches, lamps, ladders, signs, ropes, formation stone, carpets, stairs and slabs of the old families
   (see shapes/define.js `waterloggable`). THIS MUST STAY THE LAST REGISTRATION: its ids follow every id above it, so a group added above it moves them (tests/registry_ids.mjs fails).
   Add new groups BELOW this line; they get no twin unless they call `waterlog` (or `waterlogAll`'s rule is not wanted for them). ---------- */
waterlogAll(def, blocks);

/* ---------- later underground biomes: below the water twins so no saved block id moves (tests/registry_ids.mjs); one call per biome (deep/biomes/blocks.js) ---------- */
registerUndergroundBlocks(def, "moon_meadow");

/* ---------- village work: the Beehive (see work/blocks.js), appended last so no older block id moves ---------- */
registerWorkBlocks(def, registerTile, ID);

/* ---------- the Backrooms levels beyond the Yellow Rooms: the portal and each level's own blocks (liminal/levels/), below the water twins so no saved block id moves ---------- */
registerLevelBlocks(def, blocks, ID);

/* ---------- the Moon's radiation: the Radiation Shield (see space/radblocks.js), appended last so no older block id moves ---------- */
registerRadiationBlocks(def);

registerUndergroundBlocks(def, "ember_orchard");
registerUndergroundBlocks(def, "column_hall");

/* ---------- the beanstalk and the cloud realm: sprout, shoot, stem, vine, leaf, cloud block, harp (see giants/blocks.js), appended last so no older block id moves ---------- */
registerGiantBlocks(def, registerTile);

/* ---------- the Moon's hardware sites: gold foil, lander and radiator panels, solar plates, the sample hatch (see space/moonsiteblocks.js), appended last so no older block id moves ---------- */
registerSiteBlocks(def);

/* ---------- the Backrooms levels added after the Moon's blocks (rows marked tail in liminal/levels/assets.js), appended last so no older block id moves ---------- */
registerLevelBlocks(def, blocks, ID, true);

/* ---------- the Moon's lava tube cache (see space/tubeblocks.js), appended after every other registration so no older block id moves ---------- */
registerTubeBlocks(def);

/* ---------- the Glowworm Cave's thread (see deep/biomes/glowworm_cave.js), appended after every other registration so no older block id moves ---------- */
registerUndergroundBlocks(def, "glowworm_cave");

/* ---------- the garden: iron railings, hedges and topiary, lattice, edging, flower beds, the birdbath, lamp posts (see garden/blocks.js), appended last so no older block id moves ---------- */
registerGardenBlocks(def, registerTile, blocks, ID);

/* ---------- the Town Board of every settlement (see shops/boardblock.js), appended after every other registration so no older block id moves ---------- */
registerTownBoardBlocks(def, registerTile);

/* ---------- the Glider Rack of the summit launch ramp (see landmarks/gliderrack.js), appended after every other registration so no older block id moves ---------- */
registerGliderRack(def);

/* ---------- ring gates: the Gate Ring and the Gate Dialer (see gates/blockdefs.js), appended after every other registration so no older block id moves ---------- */
registerGateBlocks(def, registerTile);
/* ---------- the bowling alley: Pin Deck, Bowling Lane, Ball Rack (see leisure/bowlblocks.js), appended after every other registration so no older block id moves ---------- */
registerBowlingBlocks(def, registerTile, ID);
/* ---------- the pool table: Pool Table Right and Left halves (see leisure/poolblocks.js), appended after the bowling blocks so no older block id moves ---------- */
registerPoolBlocks(def, registerTile, ID);

/* ---------- the arcade cabinets: one per Penguin Suite game that a right click opens (see arcade/blockdefs.js), appended after every other registration so no older block id moves ---------- */
registerCabinetBlocks({def, registerTile}, ID);
/* ---------- the vampire castle: the Coffin (see vampire/blockdefs.js), appended last so no older block id moves ---------- */
registerVampireBlocks(def);

/* ---------- the Cinderlands: the rock, ash and bone of its ground, Emberwood, crystal, ore, the Keep and the Cinder Gate (see worlds/cinder/blocks.js), appended last so no older block id moves ---------- */
registerCinderBlocks(def);

/* ---------- the meteor storms: the Asteroid Chunk (see meteors/blockdefs.js), appended last so no older block id moves ---------- */
registerMeteorBlocks(def);

/* ---------- the nooks (deep/biomes/nooks.js): Fossil Stone, appended after every other registration so no older block id moves ---------- */
registerUndergroundBlocks(def, "caves290");

/* ---------- the blight: Blighted Soil, Blight Heart, Cleansed Stone (see plague/blockdefs.js), appended last so no older block id moves ---------- */
registerBlightBlocks(def);
/* ---------- the nook lairs (deep/biomes/nooks.js): the Hoard Chest, appended after every other registration so no older block id moves ---------- */
registerUndergroundBlocks(def, "caves290b");
/* ---------- the Gunsmith Bench (see weapons/bench.js), appended last so no older block id moves ---------- */
registerBenchBlock(def);
/* ---------- the dungeon boss rooms: the Vault Seal (see dungeons/blockdefs.js), appended last so no older block id moves ---------- */
registerDelveBlocks(def);
/* ---------- the Fossil Seam and the Mounted Skeleton (see dinosaurs/fossils.js), appended last so no older block id moves ---------- */
registerFossilBlocks(def);
/* ---------- the blocks of the mine, bastion and sewer dungeons (see dungeons/blockdefs.js), appended last so no older block id moves ---------- */
registerLateKindBlocks({def, registerTile}, ID);
/* ---------- the linking books of the cube worlds added after the first five (see space/blocks.js), appended last so no older block id moves ---------- */
registerFarWorldBlocks(def);
upgradeBookBlocks(blocks, registerTile); // the new books stand on the book stand too (the first call, above, ran before they existed; running it again changes nothing for the others)
/* ---------- the Quarantine Barricade (see plague/gear.js), appended last so no older block id moves ---------- */
registerPlagueBlocks(def);
/* ---------- the light shafts of the nooks (deep/biomes/nooks2.js): the Light Shaft, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "caves290c");
/* ---------- the hostile camps of the nooks (deep/biomes/camps2.js): Bandit Strongbox, Smuggler Cache, Cult Altar, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "caves290d");
/* ---------- the Ossuary's catacomb (deep/biomes/ossuary.js): Skull Wall, Bone Throne, Soul Brazier, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "ossuary294");
/* ---------- the dig site of the Fossil Gallery (deep/biomes/fossil_site.js): buried fossils, amber, dig tools, the field crate; appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "fossil294");
/* ---------- the Magma Chamber (deep/biomes/nooks.js): Obsidian, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "magma_chamber");
/* ---------- the Silk Warren (deep/biomes/silk_blocks.js): silk sheets, cable, cocoons, egg sac, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "silk294");
/* ---------- the ice cave (deep/biomes/rime_hollows.js): Glacier Ice, Frozen Waterfall, Frozen Fur, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "rime_hollows");
/* ---------- the Crystal Geode Hall (deep/biomes/geode_blocks.js): Great Crystals, Heart Crystal, prism beams, Resonant Seal, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "geode294");
/* ---------- the Glowworm Cave (deep/biomes/glowworm_cave.js): Flowstone and the Snare Line, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "glowworm294");
/* ---------- the Flooded Cathedral (deep/biomes/cathedral_blocks.js): stained glass, organ pipes and keys, the crypt gate; appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "cathedral294");
/* ---------- the Root Caverns (deep/biomes/root_blocks.js): Great Root, Heartwood, Sap Vein, Sap, Root Fruit, Rotten Root, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "root294");
/* ---------- the lava areas (deep/biomes/lava_blocks.js): Ember Vent and Lava Crust, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "lava294");
/* ---------- Amateria: the track, the machines, the tower's switchboard and its linking book (see worlds/amateria/blocks.js), appended last so no older block id moves ---------- */
registerAmateriaBlocks(def);
upgradeBookBlocks(blocks, registerTile); // its book stands on the book stand too
/* ---------- the Vein Terraces (deep/biomes/vein_blocks.js): Gold Ore, Silver Ore, Gold Block, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "vein294");
/* ---------- the Dripstone Grove show cave (deep/biomes/dripstone_hall.js): Travertine and Cave Pearl (the Flowstone is the Glowworm Cave's), appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "drip294");
/* ---------- the Column Hall (deep/biomes/hall_blocks.js): temple stone, columns, guardian statues, fire bowls, glyph plinths, the sarcophagus; appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "column294");
/* ---------- the Glowcap Forest (deep/biomes/glowcap_blocks.js): shelf steps, spring cap, spore cloud, glow silt, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "glowcap294");
/* ---------- the Salt Bed (deep/biomes/salt_blocks.js): Grey Salt, Carved Salt, Halite Crystal, the Salt Crystal Lamp; appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "salt294");
/* ---------- the rainbow bands of Falls Reach (deep/biomes/falls_blocks.js), appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "falls294");
/* ---------- the Glass Hollows and Glass Spires (deep/biomes/glass_blocks.js): Fused Sand, Desert Glass, Fulgurite, Storm Glass, eight Prism Glasses, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "glass294");
/* ---------- the Spore Maze (deep/biomes/spore_blocks.js): Spore Hedge, Spore Haze, Spore Cache, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "spore294");
/* ---------- the Geode Field (deep/biomes/field_blocks.js): the three Geodes and the three Open Geodes, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "field294");
/* ---------- the Ember Orchard (deep/biomes/orchard_blocks.js): Charred Log, Ember Bud, Ember Fruit, Ember Flame; appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "orchard294");
/* ---------- the Crystal Garden (deep/biomes/garden_blocks.js): Garden Loam and Garden Path, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "garden294");
/* ---------- the Sinter Terraces (deep/biomes/sinter_blocks.js): five mineral mats and the Geyser Vent, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "sinter294");

/* ---------- the Hanging Caps (deep/biomes/caps_blocks.js): Glow Strand, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "caps294");
/* ---------- the Ash Plains (deep/biomes/ash_blocks.js): Petrified Log and Rusted Plate, appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "ash294");
/* ---------- the Rib Halls (deep/biomes/rib_blocks.js): Sinew and Heart Tissue; appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "ribs294");
/* ---------- the Moon Meadow (deep/biomes/moon_blocks.js): Meadow Turf, Moonflower, Moonbud, Moonstone, Moonbeam, Picnic Hamper, Moon Lamp; appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "moon294");
/* ---------- the Clay Beds (deep/biomes/clay_blocks.js): four soft clays, four fired blocks, the Big Pot; appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "clay294");
/* ---------- the Ember Spires (deep/biomes/spire_blocks.js): the Spire Vent; appended last so no older block id moves ---------- */
registerUndergroundBlocks(def, "spires294");
/* ---------- the full-size bowling alley: Pinsetter, Ball Return, Bowling Ball Rack (see leisure/alleyblocks.js), appended last so no older block id moves ---------- */
registerAlleyBlocks(def, registerTile, ID);
/* ---------- the full-size pool table: Pool Table and Pool Table Cell (see leisure/bigpoolblocks.js), appended last so no older block id moves ---------- */
registerBigPoolBlocks(def, registerTile, ID);
/* ---------- the mines: rope haul slopes, cage rails, gate rails (rails/blockdefs.js) and the closed cage gates (elevator/blockdefs.js); appended last so no older block id moves ---------- */
registerLateRailBlocks(def);
registerCageGateBlocks(def);
/* ---------- the Hot Meteorite (meteors/blockdefs.js): the fresh rock of a meteor, appended after every other registration so no older block id moves ---------- */
registerHotMeteorBlock(def);

/* ---------- long and tall furniture: beds, sofas, tables, desks, bathtub, tall wardrobes, bookcases and fridges, each placed once and filling its footprint (see furniture/multi.js), appended last so no older block id moves ---------- */
registerFurnitureMultiBlocks({def, registerTile, faceTileNames});

/* ---------- elevator extras (elevator/blockdefs.js): sliding doors in four styles, cab walls, a mirror, lit ceiling cells, the car button panel, the call button, the hall lantern; appended after every other registration so no older block id moves ---------- */
registerElevatorExtras({def, registerTile, faceTileNames, blocks, ID});

/* ---------- fixtures (shapes/fixtures.js): pipes, lamps, wheels, levers, dials and flat lights that were textured cubes become shapes; changes definitions only, adds no id and no tile layer ---------- */
registerFixtures({tileLayer, faceTileNames}, blocks, ID);

/* ---------- Amateria, second pass (worlds/amateria/blocks.js): real shapes for the machine blocks, the sloped rails and the new interactive blocks; appended last so no older block id moves ---------- */
upgradeAmateriaBlocks(def, blocks, ID);

/* ---------- the story chests (see loot/chests.js): Brass, Reliquary, Salt and Bone Chests, appended last so no older block id moves ---------- */
registerLootChests(def);
registerStoryChestShapes({tileLayer, faceTileNames}, blocks, ID);

/* ---------- the Tardis (tardis/blocks.js): the police box (a multiblock) and the console room pieces; appended last so no older block id moves ---------- */
registerTardisBlocks({def, tileLayer, faceTileNames, registerTile});

/* ---------- lightning rods: the Lightning Rod and the Rod Pole (see lightrods/blockdefs.js), appended last so no older block id moves ---------- */
registerRodBlocks({def, registerTile});

/* ---------- storm places: the Storm Orb, Lab Coil, Lab Table and Patched Table (see lightrods/stormdefs.js), appended last so no older block id moves ---------- */
registerStormBlocks({def, registerTile});

/* ---------- the Backrooms survey: the White Door (see liminal/survey/blocks.js), appended last so no older block id moves ---------- */
registerSurveyBlocks(def);

/* ---------- the casino game blocks of the Lucky Mile (see casino/blocks.js): slot machine, felt tables, wheel, claw machine, cashier cage, prize counter, sports board; appended last so no older block id moves ---------- */
registerCasinoBlocks({def, registerTile}, ID);
/* ---------- the large Tardis (tardis/box.js): last (after every block above), so no recorded block id moves ---------- */
registerTardisLargeBlock({def, tileLayer, faceTileNames});

/* ---------- trodden sand (see sundries/blockdefs.js): last (after every block above), so no recorded block id moves ---------- */
registerLateSundryBlocks({def});

/* ---------- the lit kiln, the baker's oven and the lit oven (see kilns/blockdefs.js): last (after every block above), so no recorded block id moves ---------- */
registerKilnBlocks(def);

/* ---------- derived typed arrays (fast lookups for workers) ---------- */
export const BLOCK_COUNT = blocks.length;
export const FACE_TILE = new Uint16Array(BLOCK_COUNT * 6);
export const OPAQUE = new Uint8Array(BLOCK_COUNT);
export const SOLID = new Uint8Array(BLOCK_COUNT);
export const LIGHT_EMIT = new Uint8Array(BLOCK_COUNT);
export const LIGHT_BLOCK = new Uint8Array(BLOCK_COUNT);
/** Red, green and blue light levels a block gives, packed r << 8 | g << 4 | b (rgblight.js: its `lightColor`, else its softened map colour). */
export const LIGHT_RGB = new Uint16Array(BLOCK_COUNT);
/** 0 cube, 1 liquid, 2 custom model (non-greedy) */
export const MESH_KIND = new Uint8Array(BLOCK_COUNT);
/** 0 none, 1 cutout, 2 blend */
export const ALPHA = new Uint8Array(BLOCK_COUNT);
/* crystals cast their own colour as it is, not softened (rgblight.js): a violet cluster lights the cave rock violet */
for (const d of blocks) if (hueOfKey(d.key) && d.light > 0) d.lightColor ??= d.color;
for (const d of blocks) {
  FACE_TILE.set(d.faceTiles, d.id * 6);
  OPAQUE[d.id] = d.opaque && d.id !== 0 ? 1 : 0;
  SOLID[d.id] = d.solid ? 1 : 0;
  LIGHT_EMIT[d.id] = d.light;
  LIGHT_RGB[d.id] = d.light > 0 ? emissionRgb(d.light, hexRgb(d.lightColor ?? d.color), !d.lightColor) : 0;
  LIGHT_BLOCK[d.id] = d.id === 0 ? 0 : d.lightBlock;
  ALPHA[d.id] = d.alpha === "blend" ? 2 : d.alpha === "cutout" ? 1 : 0;
  MESH_KIND[d.id] = d.id === 0 ? 3 : d.shape === "cube" ? 0 : d.shape === "liquid" ? 1 : 2;
}

/** Query. Block definition by id. */
export const blockDef = id => blocks[id];

/**
 * Pure function. Collision boxes of a block (16ths of a block), or null if you walk through it. Fences and walls
 * collide taller than they look (1.5 blocks) so you cannot jump over them.
 *
 * @param {number} id
 * @returns {number[][]|null} boxes [x0,y0,z0,x1,y1,z1]
 *
 * @example collisionBoxes(ID.stone) // [[0,0,0,16,16,16]]
 * @example collisionBoxes(ID.air) // null
 */
export function collisionBoxes(id) {
  const d = blocks[id];
  if (d.collide) return d.collide;
  if (!d.solid) return null;
  if (d.shape === "cube" || d.shape === "liquid") return FULL_BOX;
  return d.boxes ?? FULL_BOX;
}
const FULL_BOX = [[0, 0, 0, 16, 16, 16]];
// doors: closed doors are a 3/16 panel on the facing side; open ones fold to the side
for (const d of blocks) if (d.shape === "door" && !d.open) d.collide = doorBoxes(d.facing, false);
function doorBoxes(facing, open) {
  const slab = [[0, 0, 0, 16, 16, 3], [13, 0, 0, 16, 16, 16], [0, 0, 13, 16, 16, 16], [0, 0, 0, 3, 16, 16]][facing];
  const side = [[0, 0, 0, 3, 16, 16], [0, 0, 0, 16, 16, 3], [13, 0, 0, 16, 16, 16], [0, 0, 13, 16, 16, 16]][facing];
  return [open ? side : slab];
}
for (const d of blocks) if (d.shape === "door") { d.boxes = doorBoxes(d.facing, d.open); if (d.open) d.collide = null; }

/** Pure function. Facing index (0 n, 1 e, 2 s, 3 w) of a yaw angle in radians (yaw 0 looks toward -z). @example facingOfYaw(0) // 0 */
export const facingOfYaw = yaw => ((Math.round(-yaw / (Math.PI / 2)) % 4) + 4) % 4;

/**
 * Pure function. Which block id to place for an item key, given where the block is aimed.
 *
 * @param {object} def - root block definition (the one the item names)
 * @param {{ny:number, nx:number, nz:number, fy:number}} hit - face normal of the targeted block and the fractional hit height (0..1)
 * @param {number} facing - player facing (see facingOfYaw)
 * @returns {number|null} block id, or null when it cannot be placed on that face
 *
 * @example placedId(blocks[ID.oak_planks_slab], {nx:0,ny:1,nz:0,fy:0}, 0) === ID.oak_planks_slab
 */
export function placedId(def, hit, facing) {
  const k = def.key;
  if (def.placeVia) return def.placeVia(hit, facing); // signs, banners, item frames (signals/blockdefs.js): which variant a click places
  const shaped = shapePlacedId(def, hit, facing); // slabs, stairs, vertical slabs, axis logs, hanging lanterns (shapes/place.js)
  if (shaped !== undefined) return shaped;
  switch (def.place) {
    case "torch":
      if (hit.ny === 1) return ID[k];
      if (hit.ny === -1) return null;
      return ID[`${k}_${FACING_NAMES[FACING_STEP.findIndex(([dx, dz]) => dx === hit.nx && dz === hit.nz)]}`];
    case "ladder": {
      if (hit.ny !== 0) return null;
      return ID[`ladder_${FACING_NAMES[FACING_STEP.findIndex(([dx, dz]) => dx === hit.nx && dz === hit.nz)]}`];
    }
    case "door": return ID[`door_${FACING_NAMES[facing]}`];
    case "furn": return ID[furnKey(def.furn, (facing + 2) % 4)]; // furniture: the front faces the player
    case "furnwall": { // wall pieces: the front faces out of the wall that was clicked
      if (hit.ny !== 0) return null;
      return ID[furnKey(def.furn, FACING_STEP.findIndex(([dx, dz]) => dx === hit.nx && dz === hit.nz))];
    }
    default: return def.id;
  }
}

/** Pure function. Whether a block id is a liquid of the given kind (or any kind). */
export const isLiquid = (id, kind) => blocks[id].liquid !== null && (!kind || blocks[id].liquid === kind);

/** Pure function. Tile name of a block's top face (for particles and drop cubes). */
export const topTileName = id => blocks[id].tileNames[2] ?? blocks[id].tileNames[0];

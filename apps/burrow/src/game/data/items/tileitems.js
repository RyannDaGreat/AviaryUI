/**
 * Items generated from the tile and wall tables of tiles.js: one placeable item per tile (item key == tile key) and per wall.
 * Names come from the tile table. This file holds the descriptions, tiers, sell values and recipes of those items.
 * Tiles with no recipe here are natural: mined, chopped or found in the world (the content test checks that list).
 */
import {TILES, WALLS} from "../tiles.js";
import {make, MATERIAL_VALUE} from "./kit.js";

const W = "tag:wood";

/** Tier of the tile items that are not tier 0 (ore tiers follow the pick power ladder; Awakening veins appear after a boss). */
export const TILE_TIER = {
  hardsand: 1, sandstone: 1, basalt: 1, amberstone: 1, cinder: 1, glowmoss: 1, glowcap_mud: 1, deepstone: 1, frozen_stone: 1, hivecomb: 3, ember_rock: 5,
  copper_ore: 1, ferrite_ore: 1, silvane_ore: 1, aurel_ore: 1, gloomite_ore: 2, cometite_ore: 3, hivesteel_ore: 4, rimesteel_ore: 5, cogmetal_ore: 6, emberite_ore: 7, nullstone_ore: 8,
  sapphire_gem: 1, emerald_gem: 1, ruby_gem: 1, diamond_gem: 1,
  ashwood: 6, skywood: 1,
  sandstone_brick: 1, basalt_brick: 1, hive_brick: 3, ember_brick: 5,
  copper_block: 1, ferrite_block: 1, silvane_block: 1, aurel_block: 1, gloom_plate: 2, rimesteel_plate: 5, cog_plate: 6, ember_plate: 7, null_plate: 8,
  vault_blue: 1, vault_green: 1, vault_rose: 1, diamond_block: 1, ruby_block: 1, obsidian_glass: 1,
  spikes: 1, dart_trap: 1, flame_trap: 1,
  frost_torch: 1, mire_torch: 1, ember_torch: 3, crystal_torch: 1,
  lantern: 1, chandelier: 1, glow_lantern: 1, sunstone_fountain: 1, anvil: 1, sawmill: 1, arcane_desk: 1, cogwright: 6, ember_forge: 7,
  vault_blue_wall: 1, vault_green_wall: 1, vault_rose_wall: 1, ember_brick_wall: 5, hive_wall: 3, basalt_wall: 1, sky_wall: 1,
  deep_wall: 1, trophy: 1, trophy_b: 1, floor_lamp: 1, pressure_plate: 1, sandstone_wall: 1, glowcap_wall: 1,
};

/** Sell value overrides (coins) where the tier default is wrong. */
const VALUE = {
  amethyst_gem: 20, topaz_gem: 30, sapphire_gem: 50, emerald_gem: 60, ruby_gem: 80, diamond_gem: 150, coal: 3, dirt: 1, stone: 1, torch: 1,
  amethyst_block: 100, diamond_block: 750, ruby_block: 400, sunstone_fountain: 600, cobweb: 2,
};

const DESC = {
  dirt: "Soft, brown, everywhere", stone: "Dependable grey", sand: "Falls when nothing holds it", hardsand: "Sand packed hard by time", sandstone: "Layered desert rock",
  snow: "Cold and squeaky", ice: "Slippery blue block", slush: "Wet snow that slumps", mud: "Sticky bog soil", clay: "Smooth, orange-red, good for bricks", ash: "Grey dust from the deep",
  ember_rock: "Warm rock from the Cinderdeep", basalt: "Dark rock cooled from lava", amberstone: "Sunsap hardened to amber", cinder: "Crumbly, from lava meeting sunsap",
  cloud: "Walk on it, or build on it", raincloud: "Grey and heavy with rain", hivecomb: "Honeycomb from the Amberhive", moss_stone: "Stone with a green coat",
  glowmoss: "Moss that glows in the dark", glowcap_mud: "Soil from the mushroom hollow", deepstone: "Dense stone from far below", frozen_stone: "Rock locked in ice",
  copper_ore: "Orange flecks in grey rock", ferrite_ore: "Dull grey ore", silvane_ore: "Pale ore that glints", aurel_ore: "Gold flecks in the stone",
  gloomite_ore: "Violet ore that dims your torch", cometite_ore: "Fell from the sky", hivesteel_ore: "Amber ore from honeycomb", rimesteel_ore: "Blue ore from the deep frost",
  cogmetal_ore: "Brass-coloured and heavy", emberite_ore: "Glows like a coal", nullstone_ore: "Pale ore that hums",
  amethyst_gem: "A purple crystal", topaz_gem: "A golden crystal", sapphire_gem: "A deep blue crystal", emerald_gem: "A green crystal", ruby_gem: "A red crystal", diamond_gem: "Clear and hard",
  coal: "Burns, and ignites powder",
  hazel_wood: "Warm brown timber", rimefir_wood: "Pale wood from the frozen pines", mirewood: "Dark wood from the bog", spindlewood: "Green, light wood from cacti",
  ashwood: "Charcoal-grey wood from the deep", skywood: "Pale gold wood from the sky",
  stone_brick: "Neat grey bricks", clay_brick: "Red bricks, a warm look", sandstone_brick: "Sand-coloured bricks", snow_brick: "Packed snow, cut in blocks", ice_brick: "Bricks of blue ice",
  bog_brick: "Mossy green bricks", hive_brick: "Honey-coloured bricks", basalt_brick: "Black bricks", ember_brick: "Red-hot looking bricks, warm to the touch",
  glass: "You can see through it", copper_block: "A block of copper", ferrite_block: "A block of ferrite", silvane_block: "A block of silvane", aurel_block: "A block of gold",
  gloom_plate: "Violet metal plating", rimesteel_plate: "Frost-blue plating", cog_plate: "Brass plating with rivets", ember_plate: "Dull red plating", null_plate: "Plating that eats the light",
  vault_blue: "Brick from the blue vault", vault_green: "Brick from the green vault", vault_rose: "Brick from the rose vault",
  amethyst_block: "A purple crystal block", diamond_block: "A block of diamond", ruby_block: "A red crystal block", lamp_block: "A block that glows",
  obsidian_glass: "Tinted dark, hard to see through",
  wood_platform: "Jump through it from below", stone_platform: "A stone ledge", glass_platform: "A see-through ledge", cloud_platform: "A ledge of cloud",
  spikes: "Hurts on touch", dart_trap: "Shoots when something steps near", flame_trap: "Breathes fire when triggered", pressure_plate: "Triggers traps when stepped on",
  torch: "A flame on a stick", frost_torch: "Burns blue, works in water", mire_torch: "Burns green and steady", ember_torch: "Burns a deep red", crystal_torch: "A violet glow",
  candle: "A small warm flame", lantern: "Hang it from the ceiling", chandelier: "A big light for a big room", floor_lamp: "A lamp on a long leg", campfire: "Warms you and heals slowly",
  glow_lantern: "A cold, green lamp", workbench: "Where it all starts", furnace: "Melts ore into bars", anvil: "For tools, weapons and armour", alchemy_bench: "Brews potions and cooks tonics",
  sawmill: "Turns wood into furniture", loom: "Weaves cloth and banners", cogwright: "A table for clockwork things", ember_forge: "Burns hot enough for emberite and nullstone",
  arcane_desk: "Staffs, tomes and charms", chair: "Housing needs one", table: "Housing needs one", bed: "Sets your spawn point", door: "Opens and closes",
  bookcase: "Full of someone else's notes", sign: "Write a message on it", banner: "A cloth banner", painting: "A small painting", statue: "A stone statue", vase: "A painted vase",
  trophy: "A plain gold trophy", trophy_b: "A plain gold trophy, deep cut", chest: "Store your things", rope: "Climb up, climb down", sunstone_fountain: "Heals those who stand nearby",
  cobweb: "Sticky, and good for thread",
};

/** Recipes of the generated tile items: key -> [station, ingredients, count made]. Missing key = natural item (no recipe). */
const CRAFT = {
  // bricks and glass
  stone_brick: ["furnace", {stone: 1}], clay_brick: ["furnace", {clay: 1}], sandstone_brick: ["furnace", {sandstone: 1}], ice_brick: ["furnace", {ice: 1}],
  bog_brick: ["furnace", {mud: 1}], hive_brick: ["furnace", {hivecomb: 1}], basalt_brick: ["furnace", {basalt: 1}], ember_brick: ["furnace", {ember_rock: 1}],
  snow_brick: ["workbench", {snow: 1}], glass: ["furnace", {sand: 1}], obsidian_glass: ["furnace", {glass: 1, coal: 1}], lamp_block: ["workbench", {glass: 1, torch: 1}],
  // metal and gem blocks
  copper_block: ["workbench", {copper_bar: 5}], ferrite_block: ["anvil", {ferrite_bar: 5}], silvane_block: ["anvil", {silvane_bar: 5}], aurel_block: ["anvil", {aurel_bar: 5}],
  gloom_plate: ["anvil", {gloomite_bar: 5}], rimesteel_plate: ["anvil", {rimesteel_bar: 5}], cog_plate: ["cogwright", {cogmetal_bar: 5}],
  ember_plate: ["ember_forge", {emberite_bar: 5}], null_plate: ["ember_forge", {nullstone_bar: 5}],
  amethyst_block: ["workbench", {amethyst_gem: 5}], diamond_block: ["workbench", {diamond_gem: 5}], ruby_block: ["workbench", {ruby_gem: 5}],
  // platforms, traps
  wood_platform: ["workbench", {[W]: 1}, 2], stone_platform: ["workbench", {stone_brick: 1}, 2], glass_platform: ["workbench", {glass: 1}, 2], cloud_platform: ["workbench", {cloud: 1}, 2],
  spikes: ["workbench", {ferrite_bar: 1, stone: 2}, 2], pressure_plate: ["workbench", {stone: 2, copper_bar: 1}],
  // light
  torch: ["hand", {[W]: 1, dew_gel: 1}, 3], frost_torch: ["workbench", {torch: 3, frostbell: 1}, 3], mire_torch: ["workbench", {torch: 3, bogcap: 1}, 3],
  ember_torch: ["workbench", {torch: 3, emberbud: 1}, 3], crystal_torch: ["workbench", {torch: 3, glow_dust: 1}, 3],
  candle: ["workbench", {silk: 1, dew_gel: 2}, 4], lantern: ["anvil", {ferrite_bar: 1, glass: 1, torch: 1}], chandelier: ["anvil", {aurel_bar: 4, candle: 4, glass: 4}],
  floor_lamp: ["workbench", {copper_bar: 2, glass: 2, torch: 1}], campfire: ["workbench", {[W]: 10, torch: 5}], glow_lantern: ["anvil", {glow_dust: 4, glass: 2, ferrite_bar: 1}],
  // stations
  workbench: ["hand", {[W]: 10}], furnace: ["workbench", {stone: 25, torch: 3}], anvil: ["workbench", {ferrite_bar: 5}],
  alchemy_bench: ["workbench", {[W]: 10, bottle: 3, sunpetal: 2}], sawmill: ["workbench", {[W]: 20, ferrite_bar: 4}], loom: ["workbench", {[W]: 12, silk: 6}],
  cogwright: ["anvil", {cogmetal_bar: 12, master_cog: 3, ferrite_bar: 4}], ember_forge: ["cogwright", {ember_brick: 20, warden_ember: 4, ashwood: 20, cogmetal_bar: 8}],
  arcane_desk: ["anvil", {[W]: 12, glass: 6, silvane_bar: 4, moonbloom: 4}],
  // furniture (base style; the styled variants are in furniture.js)
  chair: ["workbench", {[W]: 4}], table: ["workbench", {[W]: 8}], bed: ["workbench", {[W]: 10, cloth: 5}], door: ["workbench", {[W]: 6}],
  bookcase: ["workbench", {[W]: 20, silk: 6}], sign: ["workbench", {[W]: 6}], chest: ["workbench", {[W]: 8}],
  banner: ["loom", {cloth: 3, [W]: 1}], painting: ["workbench", {[W]: 4, silk: 2, sunpetal: 1}], statue: ["workbench", {stone: 30}], vase: ["workbench", {glass: 4}],
  trophy: ["workbench", {[W]: 8, aurel_bar: 3}], trophy_b: ["workbench", {[W]: 8, aurel_bar: 3}],
  rope: ["hand", {silk: 1}, 4], sunstone_fountain: ["anvil", {aurel_bar: 6, stone_brick: 20, sunsap_bucket: 1}],
};

/** Wall recipes: wall key -> the block that makes four walls at a workbench. */
const WALL_FROM = {
  dirt_wall: "dirt", stone_wall: "stone", sandstone_wall: "sandstone", snow_wall: "snow", ice_wall: "ice", mud_wall: "mud", hive_wall: "hivecomb", ash_wall: "ash",
  deep_wall: "deepstone", glowcap_wall: "glowcap_mud", cloud_wall: "cloud", hazel_wall: "hazel_wood", rimefir_wall: "rimefir_wood", mire_wall: "mirewood",
  stone_brick_wall: "stone_brick", clay_brick_wall: "clay_brick", ember_brick_wall: "ember_brick", vault_blue_wall: "vault_blue", vault_green_wall: "vault_green",
  vault_rose_wall: "vault_rose", glass_wall: "glass", beam_wall: W, sky_wall: "skywood", basalt_wall: "basalt",
};
const WALLS_MADE = 4;

/**
 * Pure function. Darken (factor < 1) or lighten (factor > 1) a #rrggbb colour.
 *
 * @example shade("#808080", 0.5) // "#404040"
 */
export function shade(hex, factor) {
  const channel = i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) * factor)));
  return `#${[0, 1, 2].map(i => channel(i).toString(16).padStart(2, "0")).join("")}`;
}

/** Icon of a tile item: ores and gems as chunks in their gem colour, everything else as the tile itself. */
function tileIcon(tile) {
  if (tile.tags?.includes("ore")) return {art: tile.key.endsWith("_gem") ? "gem" : "ore", c: [tile.gem, shade(tile.gem, 0.65), shade(tile.gem, 1.3)]};
  return {tile: tile.key};
}

const tileItems = TILES.filter(t => t.item !== false).map(tile => {
  if (!DESC[tile.key]) throw new Error(`tile item ${tile.key} has no description in tileitems.js`);
  const tier = TILE_TIER[tile.key] ?? 0;
  const stats = {icon: tileIcon(tile), place: tile.key, value: VALUE[tile.key] ?? MATERIAL_VALUE[tier] * (tile.tags?.includes("ore") ? 2 : 1), ...(tile.station ? {station: tile.station} : {})};
  const name = tile.key === "trophy_b" ? "Deep Trophy" : tile.name;
  return make(tile.kind === "object" ? "object" : "block", tile.key, name, tier, DESC[tile.key], stats, CRAFT[tile.key]);
});

const wallItems = WALLS.filter(w => w.key !== "none").map(wall => {
  const bare = wall.name.replace(/ Wall/, "").replace(/\s*\((.*)\)/, " $1");
  const from = WALL_FROM[wall.key];
  return make("wall", wall.key, wall.name, TILE_TIER[wall.key] ?? 0, `${bare} for the back of a room`,
    {icon: {wall: wall.key}, wall: wall.key, value: 1}, from ? ["workbench", {[from]: 1}, WALLS_MADE] : null);
});

export const TILE_ITEMS = [...tileItems, ...wallItems];

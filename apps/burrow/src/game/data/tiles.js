/**
 * Tile table: every kind of tile in the world. Pure data plus pure helpers. This is the contract between worldgen, sim, renderer and art.
 *
 * Ids are assigned in definition order; 0 is air. Use `T.dirt` (a number) in code, never a raw id: ids change when tiles are added.
 * Save files store tile KEYS (see world/save.js), so reordering is safe for saves.
 *
 * Frame byte (World.frame) for a cell:
 *   objects:  bits 0-2 dx (cell column inside the object), bits 3-5 dy (cell row), bits 6-7 state (style / open / grown).
 *   trees and plants: bits 0-2 are the style/stage (see each tile's `styles`), other bits 0.
 *   blocks: unused (the renderer picks a variant by position hash).
 *
 * Fields:
 *   key, name, kind: 'block' | 'platform' | 'object' | 'tree' | 'plant'
 *   solid: stops movement (platform: one-way; doors: only closed, see doorLike)
 *   hard: hit points; each swing removes the tool's power. minPick: tool power needed at all.
 *   drop: item key dropped (default = key; null = nothing); dropN: count.
 *   light: [r, g, b] each 0..1 emitted. pat + c: art pattern and palette [base, dark, light, accent]. host/gem: ores (host rock pattern + gem colour).
 *   fringe/fringeSides: coloured overlay on open sides (grass top, snow, moss). blend: priority; a higher number bleeds over a lower neighbour.
 *   fall: falls when unsupported. w, h: object size in tiles. states: number of art states (objects). support: 'floor' | 'wall' | 'ceiling' | 'any'.
 *   station: crafting station key this object provides. tags: free labels. sound: dig/hit sound family. damage: contact damage (spikes).
 *   item: false if there is no placeable item (natural parts: trunks, canopies, plants that grow).
 */

const SOLID_DEFAULTS = {kind: "block", solid: true, hard: 100, minPick: 0, sound: "stone", blend: 1, item: true};
const OBJECT_DEFAULTS = {kind: "object", solid: false, hard: 1, minPick: 0, sound: "wood", blend: 0, item: true, support: "floor", w: 1, h: 1, states: 1};

/** Pure function. Tile definition with the solid-block defaults. */
const blk = (key, name, c, extra = {}) => ({key, name, c, pat: "soil", ...SOLID_DEFAULTS, ...extra});
/** Pure function. Ore: a block drawn as `host` rock with gem clusters of colour `gem`. */
const ore = (key, name, gem, minPick, hard, extra = {}) => ({key, name, ...SOLID_DEFAULTS, pat: "ore", host: "rock", c: ["#7b8290", "#5a6070", "#969dab"], gem, minPick, hard, tags: ["ore"], blend: 2, ...extra});
/** Pure function. Object (multi-cell, not solid by default). */
const obj = (key, name, w, h, c, extra = {}) => ({key, name, c, art: key, ...OBJECT_DEFAULTS, w, h, ...extra});

export const TILES = [
  {key: "air", name: "Air", kind: "block", solid: false, hard: 0, minPick: 0, item: false, drop: null, c: ["#000000", "#000000", "#000000"], pat: "none", blend: 0},

  // ---- natural soils and stones
  blk("dirt", "Dirt", ["#7a5232", "#5c3b22", "#946a42"], {hard: 60, sound: "dirt", tags: ["soil"], blend: 3}),
  blk("grass", "Grass", ["#7a5232", "#5c3b22", "#946a42"], {hard: 60, sound: "dirt", drop: "dirt", fringe: "#52b043", fringeSides: "top", tags: ["soil", "grass"], blend: 3, item: false}),
  blk("stone", "Stone", ["#7b8290", "#5a6070", "#969dab"], {pat: "rock", hard: 120, tags: ["stone"], blend: 4}),
  blk("sand", "Sand", ["#d9c27a", "#bfa55c", "#ecdc9a"], {pat: "sand", hard: 40, sound: "sand", fall: true, tags: ["sand"], blend: 2}),
  blk("hardsand", "Hardened Sand", ["#b88f48", "#946f33", "#cea45c"], {pat: "sand", hard: 90, sound: "sand", tags: ["sand"], blend: 3}),
  blk("sandstone", "Sandstone", ["#c9a455", "#a5833c", "#dbbb72"], {pat: "rock", hard: 110, sound: "stone", tags: ["stone"], blend: 3}),
  blk("snow", "Snow", ["#eef4fb", "#cdd9e6", "#ffffff"], {pat: "snow", hard: 40, sound: "snow", tags: ["soil", "snow"], blend: 3}),
  blk("ice", "Ice", ["#9fd8f0", "#74b5d6", "#d8f3ff"], {pat: "ice", hard: 80, sound: "glass", tags: ["ice"], blend: 2}),
  blk("slush", "Slush", ["#b9cbd9", "#92a9bb", "#d6e3ee"], {pat: "snow", hard: 50, sound: "snow", fall: true, blend: 2}),
  blk("mud", "Mud", ["#5e4a3a", "#473529", "#74604d"], {hard: 60, sound: "dirt", tags: ["soil", "mud"], blend: 3}),
  blk("mire_grass", "Mire Grass", ["#5e4a3a", "#473529", "#74604d"], {hard: 60, sound: "dirt", drop: "mud", fringe: "#7f9a3a", fringeSides: "top", tags: ["soil", "grass"], blend: 3, item: false}),
  blk("clay", "Clay", ["#b2694e", "#8f503a", "#c98166"], {hard: 70, sound: "dirt", tags: ["soil"], blend: 3}),
  blk("ash", "Ash", ["#4a4547", "#363234", "#605a5c"], {hard: 80, sound: "dirt", tags: ["soil", "ash"], blend: 3}),
  blk("ember_rock", "Ember Rock", ["#5a2a26", "#3b1816", "#7a3b2e"], {pat: "ember", hard: 240, minPick: 100, light: [0.9, 0.35, 0.1], tags: ["stone"], blend: 4}),
  blk("basalt", "Basalt", ["#2a2733", "#1c1a24", "#3d3a4a"], {pat: "rock", hard: 200, tags: ["stone"], blend: 4}),
  blk("amberstone", "Amberstone", ["#d99a2b", "#a8721a", "#f1bf55"], {pat: "crystal", hard: 100, light: [0.35, 0.2, 0.02], blend: 3}),
  blk("cinder", "Cinder", ["#6a5148", "#4a352f", "#85685b"], {pat: "rock", hard: 100, blend: 3}),
  blk("cloud", "Cloud", ["#f4f8ff", "#d4e0f4", "#ffffff"], {pat: "cloud", hard: 20, sound: "snow", tags: ["cloud"], blend: 1}),
  blk("raincloud", "Raincloud", ["#8d99ad", "#6d7a90", "#aab5c7"], {pat: "cloud", hard: 30, sound: "snow", tags: ["cloud"], blend: 1}),
  blk("hivecomb", "Hivecomb", ["#e0a62e", "#b97d12", "#f2c65a"], {pat: "hive", hard: 160, minPick: 80, light: [0.25, 0.14, 0.02], tags: ["hive"], blend: 4}),
  blk("moss_stone", "Mossy Stone", ["#7b8290", "#5a6070", "#969dab"], {pat: "rock", hard: 120, fringe: "#3f8f4a", fringeSides: "all", tags: ["stone", "moss"], blend: 4, item: true}),
  blk("glowmoss", "Glowmoss Stone", ["#7b8290", "#5a6070", "#969dab"], {pat: "rock", hard: 120, fringe: "#4ee0c8", fringeSides: "all", light: [0.1, 0.55, 0.5], tags: ["stone", "moss"], blend: 4}),
  blk("glowcap_mud", "Glowcap Soil", ["#4a3d5c", "#352b44", "#5f4f75"], {hard: 70, sound: "dirt", fringe: "#5fd4ff", fringeSides: "top", light: [0.1, 0.35, 0.5], tags: ["soil"], blend: 3}),
  blk("deepstone", "Deepstone", ["#4b4f62", "#363a4b", "#62677d"], {pat: "rock", hard: 180, minPick: 50, tags: ["stone"], blend: 4}),
  blk("frozen_stone", "Frozen Stone", ["#8aa2b8", "#667f96", "#a8c0d4"], {pat: "rock", hard: 130, tags: ["stone", "ice"], blend: 4}),

  // ---- ores and gems
  ore("copper_ore", "Copper Ore", "#d98a4e", 30, 130),
  ore("ferrite_ore", "Ferrite Ore", "#b9b2a6", 35, 150),
  ore("silvane_ore", "Silvane Ore", "#cfe4ee", 40, 170),
  ore("aurel_ore", "Aurel Ore", "#f2cf4a", 50, 190),
  ore("gloomite_ore", "Gloomite Ore", "#9a63d9", 55, 220, {light: [0.25, 0.08, 0.4]}),
  ore("cometite_ore", "Cometite Ore", "#6fe0ff", 65, 240, {light: [0.1, 0.35, 0.5], host: "rock"}),
  ore("hivesteel_ore", "Hivesteel Ore", "#e9b13c", 80, 260, {c: ["#a8741e", "#7c5212", "#c9923a"], host: "hive"}),
  ore("rimesteel_ore", "Rimesteel Ore", "#8fe3f5", 95, 280, {c: ["#8aa2b8", "#667f96", "#a8c0d4"]}),
  ore("cogmetal_ore", "Cogmetal Ore", "#e6b25c", 110, 310),
  ore("emberite_ore", "Emberite Ore", "#ff7a3a", 130, 340, {c: ["#5a2a26", "#3b1816", "#7a3b2e"], light: [0.8, 0.3, 0.08]}),
  ore("nullstone_ore", "Nullstone Ore", "#e8e0ff", 150, 380, {light: [0.3, 0.3, 0.5]}),
  ore("amethyst_gem", "Amethyst", "#b06cf0", 0, 120, {light: [0.2, 0.08, 0.3]}),
  ore("topaz_gem", "Topaz", "#f0c040", 0, 120, {light: [0.3, 0.22, 0.05]}),
  ore("sapphire_gem", "Sapphire", "#4a8cf0", 35, 130, {light: [0.08, 0.15, 0.35]}),
  ore("emerald_gem", "Emerald", "#40d070", 35, 130, {light: [0.05, 0.3, 0.12]}),
  ore("ruby_gem", "Ruby", "#e8424a", 40, 150, {light: [0.35, 0.06, 0.06]}),
  ore("diamond_gem", "Diamond", "#e8f8ff", 50, 160, {light: [0.3, 0.32, 0.35]}),
  ore("coal", "Coal", "#2b2b33", 0, 110, {tags: ["ore", "fuel"]}),

  // ---- crafted blocks
  blk("hazel_wood", "Hazel Wood", ["#b87c44", "#8a5a32", "#d09a5c"], {pat: "plank", hard: 70, sound: "wood", tags: ["wood"], blend: 0}),
  blk("rimefir_wood", "Rimefir Wood", ["#b5a58a", "#8a7a62", "#d2c4a8"], {pat: "plank", hard: 70, sound: "wood", tags: ["wood"], blend: 0}),
  blk("mirewood", "Mirewood", ["#7a6a3e", "#574a2a", "#968452"], {pat: "plank", hard: 70, sound: "wood", tags: ["wood"], blend: 0}),
  blk("spindlewood", "Spindlewood", ["#8fb058", "#6a8c3c", "#aecb76"], {pat: "plank", hard: 70, sound: "wood", tags: ["wood"], blend: 0}),
  blk("ashwood", "Ashwood", ["#5a4a4e", "#3e3236", "#76646a"], {pat: "plank", hard: 70, sound: "wood", tags: ["wood"], blend: 0}),
  blk("skywood", "Skywood", ["#e8d6a8", "#c4b080", "#f6ecc8"], {pat: "plank", hard: 70, sound: "wood", tags: ["wood"], blend: 0}),
  blk("stone_brick", "Stone Brick", ["#7b8290", "#4f5564", "#a2a9b6"], {pat: "brick", hard: 130, blend: 0}),
  blk("clay_brick", "Clay Brick", ["#b2694e", "#7e4632", "#d08566"], {pat: "brick", hard: 130, blend: 0}),
  blk("sandstone_brick", "Sandstone Brick", ["#c9a455", "#8f7230", "#e2c37e"], {pat: "brick", hard: 130, blend: 0}),
  blk("snow_brick", "Snow Brick", ["#dbe6f2", "#a3b3c6", "#ffffff"], {pat: "brick", hard: 100, blend: 0}),
  blk("ice_brick", "Ice Brick", ["#9fd8f0", "#5f9ab8", "#d8f3ff"], {pat: "brick", hard: 100, blend: 0}),
  blk("bog_brick", "Bog Brick", ["#5f6b3e", "#3d4727", "#7d8b52"], {pat: "brick", hard: 130, blend: 0}),
  blk("hive_brick", "Hive Brick", ["#d49a28", "#97650f", "#efbf55"], {pat: "brick", hard: 130, blend: 0}),
  blk("basalt_brick", "Basalt Brick", ["#2a2733", "#15131c", "#4a4658"], {pat: "brick", hard: 200, blend: 0}),
  blk("ember_brick", "Ember Brick", ["#6a2e22", "#3b1710", "#9a4a32"], {pat: "brick", hard: 200, light: [0.35, 0.12, 0.03], blend: 0}),
  blk("glass", "Glass", ["#bfe8f2", "#8fc4d6", "#f2fcff"], {pat: "glass", hard: 30, sound: "glass", tags: ["glass"], blend: 0}),
  blk("copper_block", "Copper Block", ["#d98a4e", "#a85f2c", "#f0a874"], {pat: "metal", hard: 120, sound: "metal", blend: 0}),
  blk("ferrite_block", "Ferrite Block", ["#b9b2a6", "#8a8378", "#d8d2c8"], {pat: "metal", hard: 140, sound: "metal", blend: 0}),
  blk("silvane_block", "Silvane Block", ["#cfe4ee", "#9ab4c2", "#f0fbff"], {pat: "metal", hard: 150, sound: "metal", blend: 0}),
  blk("aurel_block", "Aurel Block", ["#f2cf4a", "#b8962a", "#fde88a"], {pat: "metal", hard: 160, sound: "metal", blend: 0}),
  blk("gloom_plate", "Gloom Plate", ["#6c4a9a", "#4a2f72", "#8d68c0"], {pat: "metal", hard: 200, sound: "metal", blend: 0}),
  blk("rimesteel_plate", "Rimesteel Plate", ["#6fb4cc", "#477f96", "#a0dcee"], {pat: "metal", hard: 220, sound: "metal", blend: 0}),
  blk("cog_plate", "Cogwork Plating", ["#a8832e", "#76591a", "#d1aa4e"], {pat: "metal", hard: 250, sound: "metal", blend: 0}),
  blk("ember_plate", "Ember Plate", ["#a8402a", "#6e2412", "#e0633a"], {pat: "metal", hard: 280, sound: "metal", light: [0.3, 0.1, 0.02], blend: 0}),
  blk("null_plate", "Null Plate", ["#2c2a44", "#15142a", "#5a5690"], {pat: "metal", hard: 320, sound: "metal", light: [0.12, 0.1, 0.25], blend: 0}),
  blk("vault_blue", "Vault Brick (Blue)", ["#3a5a8a", "#233a5e", "#5a80b8"], {pat: "brick", hard: 400, minPick: 55, blend: 0, tags: ["vault"]}),
  blk("vault_green", "Vault Brick (Green)", ["#3a8a5a", "#235e3a", "#5ab880"], {pat: "brick", hard: 400, minPick: 55, blend: 0, tags: ["vault"]}),
  blk("vault_rose", "Vault Brick (Rose)", ["#8a3a5a", "#5e233a", "#b85a80"], {pat: "brick", hard: 400, minPick: 55, blend: 0, tags: ["vault"]}),
  blk("amethyst_block", "Amethyst Block", ["#b06cf0", "#7e3cc0", "#d4a0ff"], {pat: "crystal", hard: 120, sound: "glass", blend: 0}),
  blk("diamond_block", "Diamond Block", ["#e8f8ff", "#a8d0e0", "#ffffff"], {pat: "crystal", hard: 160, sound: "glass", blend: 0}),
  blk("ruby_block", "Ruby Block", ["#e8424a", "#a82028", "#ff7a80"], {pat: "crystal", hard: 140, sound: "glass", blend: 0}),
  blk("lamp_block", "Glow Block", ["#fff0b8", "#e0c878", "#ffffff"], {pat: "glass", hard: 60, sound: "glass", light: [0.9, 0.8, 0.5], blend: 0}),
  blk("obsidian_glass", "Dark Glass", ["#3a3a5a", "#22223a", "#6a6a96"], {pat: "glass", hard: 80, sound: "glass", blend: 0}),
  {key: "wood_platform", name: "Wood Platform", kind: "platform", solid: true, hard: 20, minPick: 0, sound: "wood", blend: 0, item: true, pat: "plank", c: ["#b87c44", "#8a5a32", "#d09a5c"], tags: ["platform"]},
  {key: "stone_platform", name: "Stone Platform", kind: "platform", solid: true, hard: 30, minPick: 0, sound: "stone", blend: 0, item: true, pat: "brick", c: ["#7b8290", "#4f5564", "#a2a9b6"], tags: ["platform"]},
  {key: "glass_platform", name: "Glass Platform", kind: "platform", solid: true, hard: 20, minPick: 0, sound: "glass", blend: 0, item: true, pat: "glass", c: ["#bfe8f2", "#8fc4d6", "#f2fcff"], tags: ["platform"]},
  {key: "cloud_platform", name: "Cloud Platform", kind: "platform", solid: true, hard: 10, minPick: 0, sound: "snow", blend: 0, item: true, pat: "cloud", c: ["#f4f8ff", "#d4e0f4", "#ffffff"], tags: ["platform"]},

  // ---- traps and hazards
  blk("spikes", "Spikes", ["#8a8f9c", "#4a4f5c", "#c4c9d4"], {pat: "spike", hard: 100, damage: 30, sound: "metal", tags: ["trap"], blend: 0}),
  blk("thorns", "Thorns", ["#4a6a2a", "#2f4a18", "#7a9a3a"], {pat: "spike", hard: 30, damage: 20, sound: "soft", tags: ["hazard"], blend: 0, item: false}),
  blk("dart_trap", "Dart Trap", ["#6a7080", "#3a3f4c", "#8a90a0"], {pat: "brick", hard: 150, tags: ["trap", "dart"], blend: 0}),
  blk("flame_trap", "Flame Trap", ["#6a5058", "#3a2a30", "#8a6a74"], {pat: "brick", hard: 150, tags: ["trap", "flame"], blend: 0}),
  obj("pressure_plate", "Pressure Plate", 1, 1, ["#9a9fa8", "#6a6f78"], {tags: ["trap", "plate"], sound: "metal"}),

  // ---- trees, plants, decor (natural parts: not placeable items except saplings)
  {key: "trunk_hazel", name: "Hazel Trunk", kind: "tree", solid: false, hard: 90, minPick: 0, sound: "wood", drop: "hazel_wood", dropN: 3, item: false, w: 8, h: 1, states: 1, c: ["#8a5a32", "#5c3b22", "#a67444"], art: "trunk", styles: ["straight", "left", "right", "both", "base", "top"], blend: 0, tags: ["tree", "wood"]},
  {key: "trunk_rimefir", name: "Rimefir Trunk", kind: "tree", solid: false, hard: 90, minPick: 0, sound: "wood", drop: "rimefir_wood", dropN: 3, item: false, w: 8, h: 1, states: 1, c: ["#8a7a62", "#5e5040", "#a89a80"], art: "trunk", styles: ["straight", "left", "right", "both", "base", "top"], blend: 0, tags: ["tree", "wood"]},
  {key: "trunk_mire", name: "Mirewood Trunk", kind: "tree", solid: false, hard: 90, minPick: 0, sound: "wood", drop: "mirewood", dropN: 3, item: false, w: 8, h: 1, states: 1, c: ["#5e5230", "#3e3620", "#7a6c40"], art: "trunk", styles: ["straight", "left", "right", "both", "base", "top"], blend: 0, tags: ["tree", "wood"]},
  {key: "trunk_spindle", name: "Spindle Cactus", kind: "tree", solid: false, hard: 60, minPick: 0, sound: "soft", drop: "spindlewood", dropN: 2, item: false, w: 8, h: 1, states: 1, c: ["#4f9a4a", "#2f6a30", "#74c068"], art: "cactus", styles: ["straight", "left", "right", "both", "base", "top"], blend: 0, tags: ["tree", "wood", "cactus"], damage: 10},
  {key: "trunk_ash", name: "Ashwood Trunk", kind: "tree", solid: false, hard: 100, minPick: 0, sound: "wood", drop: "ashwood", dropN: 3, item: false, w: 8, h: 1, states: 1, c: ["#4a3e42", "#2e2428", "#62545a"], art: "trunk", styles: ["straight", "left", "right", "both", "base", "top"], blend: 0, tags: ["tree", "wood"]},
  {key: "trunk_sky", name: "Skywood Trunk", kind: "tree", solid: false, hard: 80, minPick: 0, sound: "wood", drop: "skywood", dropN: 3, item: false, w: 8, h: 1, states: 1, c: ["#d8c490", "#a89868", "#ece0b4"], art: "trunk", styles: ["straight", "left", "right", "both", "base", "top"], blend: 0, tags: ["tree", "wood"]},
  obj("canopy_hazel", "Hazel Canopy", 5, 4, ["#3f9a3a", "#2a6a2a", "#6cc45a"], {kind: "tree", item: false, drop: null, hard: 20, art: "canopy", support: "any", tags: ["canopy", "tree"], sound: "soft"}),
  obj("canopy_rimefir", "Rimefir Canopy", 5, 4, ["#2f6a5a", "#1e4a40", "#e8f0f8"], {kind: "tree", item: false, drop: null, hard: 20, art: "canopy_fir", support: "any", tags: ["canopy", "tree"], sound: "soft"}),
  obj("canopy_mire", "Mirewood Canopy", 5, 4, ["#5a7a2a", "#3a5518", "#86a646"], {kind: "tree", item: false, drop: null, hard: 20, art: "canopy_mire", support: "any", tags: ["canopy", "tree"], sound: "soft"}),
  obj("canopy_ash", "Ashwood Canopy", 5, 4, ["#5a4a50", "#3a2a30", "#7a6a70"], {kind: "tree", item: false, drop: null, hard: 20, art: "canopy_ash", support: "any", tags: ["canopy", "tree"], sound: "soft"}),
  obj("canopy_sky", "Skywood Canopy", 5, 4, ["#f0d870", "#c0a840", "#fff0a0"], {kind: "tree", item: false, drop: null, hard: 20, art: "canopy", support: "any", tags: ["canopy", "tree"], sound: "soft"}),
  {key: "sapling", name: "Sapling", kind: "plant", solid: false, hard: 1, minPick: 0, sound: "soft", drop: "acorn", item: false, w: 8, h: 1, states: 1, c: ["#4f9a3a", "#2f6a24"], art: "sapling", styles: ["sprout", "small", "medium", "ready"], support: "floor", blend: 0, tags: ["plant", "sapling"]},
  {key: "tallgrass", name: "Tall Grass", kind: "plant", solid: false, hard: 1, minPick: 0, sound: "soft", drop: null, item: false, w: 8, h: 1, states: 1, c: ["#52b043", "#3a8a30"], art: "tallgrass", styles: ["a", "b", "c", "d"], support: "floor", blend: 0, tags: ["plant", "decor"]},
  {key: "flower", name: "Wildflower", kind: "plant", solid: false, hard: 1, minPick: 0, sound: "soft", drop: null, item: false, w: 8, h: 1, states: 1, c: ["#52b043", "#e86a8a"], art: "flower", styles: ["pink", "yellow", "blue", "white"], support: "floor", blend: 0, tags: ["plant", "decor"]},
  {key: "herb_sunpetal", name: "Sunpetal", kind: "plant", solid: false, hard: 1, minPick: 0, sound: "soft", drop: "sunpetal", item: false, w: 8, h: 1, states: 1, c: ["#4f9a3a", "#ffd23a"], art: "herb", styles: ["sprout", "grown", "bloom"], support: "floor", blend: 0, tags: ["plant", "herb"]},
  {key: "herb_moonbloom", name: "Moonbloom", kind: "plant", solid: false, hard: 1, minPick: 0, sound: "soft", drop: "moonbloom", item: false, w: 8, h: 1, states: 1, c: ["#4f8a6a", "#c8d8ff"], art: "herb", styles: ["sprout", "grown", "bloom"], support: "floor", light: [0.12, 0.14, 0.25], blend: 0, tags: ["plant", "herb"]},
  {key: "herb_emberbud", name: "Emberbud", kind: "plant", solid: false, hard: 1, minPick: 0, sound: "soft", drop: "emberbud", item: false, w: 8, h: 1, states: 1, c: ["#6a4a3a", "#ff6a2a"], art: "herb", styles: ["sprout", "grown", "bloom"], support: "floor", light: [0.3, 0.12, 0.02], blend: 0, tags: ["plant", "herb"]},
  {key: "herb_gloomshade", name: "Gloomshade", kind: "plant", solid: false, hard: 1, minPick: 0, sound: "soft", drop: "gloomshade", item: false, w: 8, h: 1, states: 1, c: ["#3a4a5a", "#9a5ad9"], art: "herb", styles: ["sprout", "grown", "bloom"], support: "floor", blend: 0, tags: ["plant", "herb"]},
  {key: "herb_frostbell", name: "Frostbell", kind: "plant", solid: false, hard: 1, minPick: 0, sound: "soft", drop: "frostbell", item: false, w: 8, h: 1, states: 1, c: ["#5a8aa8", "#9ee8ff"], art: "herb", styles: ["sprout", "grown", "bloom"], support: "floor", blend: 0, tags: ["plant", "herb"]},
  {key: "herb_bogcap", name: "Bogcap", kind: "plant", solid: false, hard: 1, minPick: 0, sound: "soft", drop: "bogcap", item: false, w: 8, h: 1, states: 1, c: ["#5a6a3a", "#a8d84a"], art: "herb", styles: ["sprout", "grown", "bloom"], support: "floor", blend: 0, tags: ["plant", "herb"]},
  {key: "vine", name: "Vine", kind: "plant", solid: false, hard: 1, minPick: 0, sound: "soft", drop: null, item: false, w: 8, h: 1, states: 1, c: ["#3f8f3a", "#2a6a2a"], art: "vine", styles: ["a", "b", "tip"], support: "ceiling", blend: 0, tags: ["plant", "decor", "vine"]},
  {key: "mire_vine", name: "Mire Vine", kind: "plant", solid: false, hard: 1, minPick: 0, sound: "soft", drop: null, item: false, w: 8, h: 1, states: 1, c: ["#6a7a2a", "#4a5a18"], art: "vine", styles: ["a", "b", "tip"], support: "ceiling", blend: 0, tags: ["plant", "decor", "vine"]},
  {key: "kelp", name: "Kelp", kind: "plant", solid: false, hard: 1, minPick: 0, sound: "soft", drop: null, item: false, w: 8, h: 1, states: 1, c: ["#2f8a6a", "#1f6a50"], art: "kelp", styles: ["a", "b", "tip"], support: "floor", blend: 0, tags: ["plant", "decor"]},
  {key: "shell", name: "Seashell", kind: "plant", solid: false, hard: 1, minPick: 0, sound: "soft", drop: "seashell", item: false, w: 8, h: 1, states: 1, c: ["#f4d0c8", "#d89a8a"], art: "shell", styles: ["a", "b", "c", "d"], support: "floor", blend: 0, tags: ["plant", "decor"]},
  {key: "small_glowcap", name: "Glowcap", kind: "plant", solid: false, hard: 1, minPick: 0, sound: "soft", drop: "glowcap", item: false, w: 8, h: 1, states: 1, c: ["#5fd4ff", "#2a8ab8"], art: "glowcap", styles: ["a", "b", "c", "d"], support: "floor", light: [0.12, 0.4, 0.55], blend: 0, tags: ["plant", "decor", "glow"]},
  obj("glowcap_stem", "Giant Glowcap Stem", 1, 1, ["#cfd8ff", "#8e9ad0"], {kind: "tree", item: false, drop: "glowcap", art: "glowstem", support: "any", light: [0.1, 0.3, 0.45], tags: ["tree", "glow"], hard: 40, sound: "soft"}),
  obj("glowcap_cap", "Giant Glowcap", 5, 3, ["#5fd4ff", "#2a8ab8", "#b8f0ff"], {kind: "tree", item: false, drop: "glowcap", dropN: 2, art: "glowcap_big", support: "any", light: [0.2, 0.6, 0.85], tags: ["tree", "glow"], hard: 40, sound: "soft"}),
  obj("heartcrystal", "Heart Crystal", 2, 2, ["#e8424a", "#a82028", "#ff9aa0"], {light: [0.5, 0.1, 0.12], sound: "glass", item: false, drop: "heart_crystal", tags: ["crystal"], hard: 60}),
  obj("starcrystal", "Star Crystal", 2, 2, ["#5ab0ff", "#2a6ab8", "#b0dcff"], {light: [0.15, 0.3, 0.6], sound: "glass", item: false, drop: "star_crystal", tags: ["crystal"], hard: 60}),

  // ---- furniture, lights, stations (placeable objects)
  obj("torch", "Torch", 1, 1, ["#ffb347", "#7a5232"], {support: "wall", light: [1, 0.72, 0.3], sound: "wood", tags: ["light"], states: 1}),
  obj("frost_torch", "Frost Torch", 1, 1, ["#7ad8ff", "#7a5232"], {support: "wall", light: [0.35, 0.8, 1], tags: ["light"], art: "torch"}),
  obj("mire_torch", "Mire Torch", 1, 1, ["#a8e84a", "#7a5232"], {support: "wall", light: [0.6, 1, 0.3], tags: ["light"], art: "torch"}),
  obj("ember_torch", "Ember Torch", 1, 1, ["#ff5a3a", "#7a5232"], {support: "wall", light: [1, 0.35, 0.15], tags: ["light"], art: "torch"}),
  obj("crystal_torch", "Crystal Torch", 1, 1, ["#d49aff", "#7a5232"], {support: "wall", light: [0.8, 0.45, 1], tags: ["light"], art: "torch"}),
  obj("candle", "Candle", 1, 1, ["#fff0c8", "#e8b84a"], {support: "floor", light: [0.8, 0.6, 0.25], tags: ["light"]}),
  obj("lantern", "Lantern", 1, 2, ["#ffd070", "#4a4f5c"], {support: "ceiling", light: [1, 0.78, 0.4], tags: ["light"], sound: "metal"}),
  obj("chandelier", "Chandelier", 3, 3, ["#ffd070", "#b8962a"], {support: "ceiling", light: [1, 0.8, 0.45], tags: ["light"], sound: "metal"}),
  obj("floor_lamp", "Floor Lamp", 1, 3, ["#ffe090", "#6a5a3a"], {support: "floor", light: [1, 0.85, 0.5], tags: ["light"]}),
  obj("campfire", "Campfire", 3, 2, ["#ff8a3a", "#6a4a2a"], {support: "floor", light: [1, 0.55, 0.2], tags: ["light", "heal"], station: "campfire"}),
  obj("glow_lantern", "Glow Lantern", 1, 2, ["#9affd8", "#4a4f5c"], {support: "ceiling", light: [0.4, 1, 0.8], tags: ["light"], art: "lantern", sound: "metal"}),
  obj("workbench", "Workbench", 2, 1, ["#b87c44", "#6a4222"], {station: "workbench", tags: ["station"]}),
  obj("furnace", "Furnace", 3, 2, ["#7b8290", "#ff7a3a"], {station: "furnace", light: [0.7, 0.3, 0.1], tags: ["station"], sound: "stone"}),
  obj("anvil", "Anvil", 2, 1, ["#9a9fa8", "#5a5f68"], {station: "anvil", tags: ["station"], sound: "metal"}),
  obj("alchemy_bench", "Alchemy Bench", 2, 1, ["#8a5a32", "#5ad8c0"], {station: "alchemy", tags: ["station"]}),
  obj("sawmill", "Sawmill", 3, 3, ["#b87c44", "#9a9fa8"], {station: "sawmill", tags: ["station"]}),
  obj("loom", "Loom", 3, 2, ["#b87c44", "#e8d0a0"], {station: "loom", tags: ["station"]}),
  obj("cogwright", "Cogwright Table", 3, 2, ["#a8832e", "#6a4a1a"], {station: "cogwright", tags: ["station"], sound: "metal", light: [0.2, 0.14, 0.05]}),
  obj("ember_forge", "Ember Forge", 3, 2, ["#6a2e22", "#ff5a2a"], {station: "ember_forge", light: [0.9, 0.4, 0.1], tags: ["station"], sound: "stone"}),
  obj("arcane_desk", "Arcane Desk", 3, 2, ["#4a3a6a", "#b08aff"], {station: "arcane", light: [0.3, 0.2, 0.5], tags: ["station"]}),
  obj("chair", "Chair", 1, 2, ["#b87c44", "#6a4222"], {tags: ["comfort", "chair"], states: 4}),
  obj("table", "Table", 3, 2, ["#b87c44", "#6a4222"], {tags: ["comfort", "table"], states: 4}),
  obj("bed", "Bed", 4, 2, ["#c84a52", "#b87c44"], {tags: ["comfort", "bed"], states: 4}),
  obj("door", "Door", 1, 3, ["#b87c44", "#6a4222"], {solid: true, states: 2, support: "any", tags: ["door"], doorLike: true, hard: 40}),  // solid: isSolidTile lets only a closed door (frame state 0) stop movement
  obj("bookcase", "Bookcase", 3, 4, ["#8a5a32", "#d8a84a"], {tags: ["comfort", "decor"], states: 4}),
  obj("sign", "Sign", 2, 2, ["#b87c44", "#6a4222"], {support: "any", tags: ["sign"]}),
  obj("banner", "Banner", 1, 3, ["#c84a52", "#e8d070"], {support: "ceiling", states: 4, tags: ["decor", "banner"]}),
  obj("painting", "Painting", 3, 2, ["#6a4222", "#78b8e8"], {support: "any", states: 4, tags: ["decor"]}),
  obj("statue", "Statue", 2, 3, ["#9aa0ac", "#6a707c"], {states: 4, tags: ["decor"], sound: "stone"}),
  obj("vase", "Vase", 1, 2, ["#5a8ac8", "#e8d070"], {states: 4, tags: ["decor"], sound: "glass"}),
  obj("trophy", "Trophy", 2, 2, ["#d8b04a", "#6a4a2a"], {support: "any", states: 4, tags: ["decor", "trophy"]}),
  obj("trophy_b", "Trophy (Deep)", 2, 2, ["#d8b04a", "#6a4a2a"], {support: "any", states: 4, tags: ["decor", "trophy"], art: "trophy"}),
  obj("chest", "Chest", 2, 2, ["#b87c44", "#6a4222"], {states: 4, tags: ["container"], sound: "wood", hard: 40}),
  obj("rope", "Rope", 1, 1, ["#c8a878", "#8a6a44"], {support: "ceiling", tags: ["climb"], sound: "soft", hard: 1}),
  obj("sunstone_fountain", "Sunstone Fountain", 2, 3, ["#e8c050", "#8a6a2a"], {light: [0.5, 0.35, 0.1], tags: ["decor", "heal"], sound: "stone"}),

  // ---- story objects (placed by worldgen; a few craftable)
  obj("altar", "Vault Altar", 3, 2, ["#5a6a8a", "#c8d8ff"], {item: false, drop: null, hard: 9999, minPick: 9999, tags: ["altar", "vault"], light: [0.2, 0.25, 0.45], sound: "stone"}),
  obj("sovereign_altar", "Sovereign Altar", 4, 3, ["#2c2a44", "#b08aff"], {item: false, drop: null, hard: 9999, minPick: 9999, tags: ["altar", "vault"], light: [0.35, 0.2, 0.55], sound: "stone"}),
  obj("warden_brazier", "Warden Brazier", 2, 3, ["#6a2e22", "#ff7a3a"], {item: false, drop: null, hard: 9999, minPick: 9999, tags: ["altar", "cinder"], light: [1, 0.45, 0.12], sound: "stone"}),
  obj("shrine_obelisk", "Buried Shrine", 3, 5, ["#6a707c", "#9affd8"], {item: false, drop: null, hard: 300, minPick: 35, tags: ["shrine"], light: [0.25, 0.5, 0.4], sound: "stone"}),
  obj("cobweb", "Cobweb", 1, 1, ["#e8eef8", "#b8c0d0"], {support: "any", tags: ["decor", "web"], sound: "soft", drop: "cobweb"}),
  obj("rubble", "Rubble", 1, 1, ["#7b8290", "#5a6070"], {item: false, drop: null, tags: ["decor"], sound: "stone"}),
  obj("rail_beam", "Timber Post", 1, 1, ["#8a5a32", "#5c3b22"], {support: "any", item: false, drop: "hazel_wood", tags: ["decor"], art: "post"}),
];

/** Wall (background layer) table. Keys end in `_wall`; the item key equals the wall key. */
const wall = (key, name, c, pat, extra = {}) => ({key, name, c, pat, hard: 40, drop: key, ...extra});
export const WALLS = [
  {key: "none", name: "None", c: ["#000000", "#000000", "#000000"], pat: "none", hard: 0, drop: null},
  wall("dirt_wall", "Dirt Wall", ["#4a3322", "#382518", "#5c4230"], "soil", {natural: true}),
  wall("stone_wall", "Stone Wall", ["#4a505e", "#383d49", "#5c6272"], "rock", {natural: true}),
  wall("sandstone_wall", "Sandstone Wall", ["#8a6e36", "#6e5628", "#a08444"], "rock", {natural: true}),
  wall("snow_wall", "Snow Wall", ["#8fa0b4", "#74869b", "#a8b8cc"], "snow", {natural: true}),
  wall("ice_wall", "Ice Wall", ["#5a8aa8", "#46708c", "#78a8c4"], "ice", {natural: true}),
  wall("mud_wall", "Mud Wall", ["#3a2e24", "#2a211a", "#4a3c2e"], "soil", {natural: true}),
  wall("hive_wall", "Hive Wall", ["#8a5a14", "#6a440c", "#a87020"], "hive", {natural: true}),
  wall("ash_wall", "Ash Wall", ["#2e2a2c", "#221f21", "#3c3638"], "soil", {natural: true}),
  wall("deep_wall", "Deepstone Wall", ["#2e3140", "#22242f", "#3c4052"], "rock", {natural: true}),
  wall("glowcap_wall", "Glowcap Wall", ["#2e2848", "#221d36", "#3e3660"], "soil", {natural: true}),
  wall("cloud_wall", "Cloud Wall", ["#b8c8e0", "#9aaac4", "#d0dcf0"], "cloud", {natural: true}),
  wall("hazel_wall", "Hazel Wall", ["#6a4a2a", "#503820", "#845c36"], "plank"),
  wall("rimefir_wall", "Rimefir Wall", ["#78705e", "#5c5648", "#948a74"], "plank"),
  wall("mire_wall", "Mirewood Wall", ["#4a4228", "#383220", "#5e5434"], "plank"),
  wall("stone_brick_wall", "Stone Brick Wall", ["#4a505e", "#2f343e", "#666c7a"], "brick"),
  wall("clay_brick_wall", "Clay Brick Wall", ["#7a4630", "#5a3222", "#966048"], "brick"),
  wall("ember_brick_wall", "Ember Brick Wall", ["#4a1e16", "#32120c", "#66301f"], "brick", {light: [0.1, 0.03, 0.01]}),
  wall("vault_blue_wall", "Vault Wall (Blue)", ["#233a5e", "#182a46", "#324e7a"], "brick", {hard: 200, minPick: 55}),
  wall("vault_green_wall", "Vault Wall (Green)", ["#235e3a", "#18462a", "#327a4e"], "brick", {hard: 200, minPick: 55}),
  wall("vault_rose_wall", "Vault Wall (Rose)", ["#5e233a", "#461828", "#7a324e"], "brick", {hard: 200, minPick: 55}),
  wall("glass_wall", "Glass Wall", ["#5a7a86", "#46626c", "#7a9aa8"], "glass"),
  wall("beam_wall", "Timber Wall", ["#4a3622", "#382818", "#5e462c"], "plank"),
  wall("sky_wall", "Skywood Wall", ["#a8946a", "#8a7854", "#c4ae80"], "plank"),
  wall("basalt_wall", "Basalt Wall", ["#1c1a24", "#13121a", "#2a2733"], "rock"),
];

/** Liquid table, indexed by LIQ value. */
export const LIQUIDS = [
  null,
  {key: "water", name: "Water", color: [0.2, 0.5, 0.95], alpha: 0.62, light: [0, 0, 0], viscosity: 0.55, damage: 0},
  {key: "lava", name: "Lava", color: [1.0, 0.42, 0.08], alpha: 0.95, light: [1, 0.45, 0.1], viscosity: 0.3, damage: 40},
  {key: "sunsap", name: "Sunsap", color: [0.95, 0.68, 0.12], alpha: 0.85, light: [0.35, 0.22, 0.04], viscosity: 0.2, damage: 0},
];

/** id lookups: `T.dirt` is the id of dirt. `W.dirt_wall` likewise. */
export const T = Object.fromEntries(TILES.map((t, i) => [t.key, i]));
export const W = Object.fromEntries(WALLS.map((w, i) => [w.key, i]));

/** Pure function. Frame byte of an object cell. @example makeFrame(2, 1, 0) // 10 */
export const makeFrame = (dx, dy, state = 0) => (dx & 7) | ((dy & 7) << 3) | ((state & 3) << 6);
/** Pure function. Column of the cell inside its object. @example frameX(10) // 2 */
export const frameX = f => f & 7;
/** Pure function. Row of the cell inside its object. @example frameY(10) // 1 */
export const frameY = f => (f >> 3) & 7;
/** Pure function. State (style, open, grown) bits. @example frameState(makeFrame(0, 0, 2)) // 2 */
export const frameState = f => f >> 6;

/** Pure function. Tile definition by id. @example tileDef(T.dirt).name // "Dirt" */
export const tileDef = id => TILES[id];

/** Pure function. Is the tile an object-like tile with a sprite grid (objects, trees, plants)? @example isObjectLike(TILES[T.chair]) // true */
export const isObjectLike = def => def.kind === "object" || def.kind === "tree" || def.kind === "plant";

/** Pure function. Tile ids that carry a tag. @example tilesWithTag("ore").includes(T.copper_ore) // true */
export const tilesWithTag = tag => TILES.map((t, i) => (t.tags?.includes(tag) ? i : -1)).filter(i => i >= 0);

/** Pure function. Does this tile at this frame block movement entirely (full solid blocks and closed doors)? Platforms are one-way and handled by physics.
 * @example isSolidTile(T.stone, 0) // true; isSolidTile(T.door, makeFrame(0, 0, 1)) // false (open door) */
export function isSolidTile(id, frame) {
  const def = TILES[id];
  if (!def.solid || def.kind === "platform") return false;
  return def.doorLike ? frameState(frame) === 0 : true;
}

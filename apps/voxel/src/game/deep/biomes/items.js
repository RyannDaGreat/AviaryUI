/**
 * Items of the underground biomes (agents/plans/underground_biomes.md, section 9), one batch per biome. items.js calls
 * `registerUndergroundItems(item, R)` at the very end, so no saved item id moves. Blocks of the biomes get their items on their own (blocks.js).
 */

/**
 * Command. Registers the items and recipes of the underground biomes.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 * @param {object[]} blocks - the block registry (blocks.js)
 */
export function registerUndergroundItems(item, R, blocks) {
  for (const b of blocks) if (b.ugItem) item(b.item, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc}); // items of deep/biomes/blocks.js
  // Ash Dunes
  item("ox_horn", "Ox Horn", "material", {icon: {kind: "horn", c1: "#d9d3c4", c2: "#8b8782"}, desc: "A curved ash ox horn. Keep it for the next biome's gear."});
  armor(item, R, {key: "ash_mantle", name: "Ash Mantle", points: 3, wear: 260, heat: 0.7, c1: "#8b8782", c2: "#d9d3c4",
    desc: "Ox hide and ashbloom. Cuts most of the heat of eel bites.", recipe: [[["ox_horn", 3], ["hide", 4], ["ashbloom", 4]], "bench"]});
  // Lava Delta
  item("eel_scale", "Eel Scale", "material", {icon: {kind: "scale", c1: "#3a2d2e", c2: "#ff7a22"}, desc: "A black scale with a glowing seam. It does not burn."});
  armor(item, R, {key: "eelscale_mantle", name: "Eelscale Mantle", points: 5, wear: 360, heat: 0.9, c1: "#3a2d2e", c2: "#ff7a22",
    desc: "Eel scales on horn. Nearly shrugs off lava and eel bites.", recipe: [[["eel_scale", 8], ["ox_horn", 2]], "forge"]});
}

/**
 * The items and recipes of each biome built after the Lava Delta, by biome id. They are registered by `registerBiomeItems`, once per biome at the very end of
 * items.js (never in the middle: that would move every item registered after it), so each biome's call comes after everything older.
 */
const LATE = {
  caves290b() {}, // the Hoard Chest has an item and nothing else
  caves290c() {}, // the Light Shaft has an item and nothing else
  caves290d() {}, // the three camp chests have an item and nothing else
  glowworm294() {}, // Flowstone and the Snare Line have an item and nothing else
  cathedral294() {}, // the stained glass, organ pipes, organ keys and the crypt gate have an item and nothing else
  silk294() {}, // the silk blocks have an item and nothing else (the two other sheets have none: they drop string)
  geode294() {}, // the Great Crystals and the Heart Crystal have an item and nothing else (beams and the seal have none)
  root294(item) {
    item("root_fruit", "Root Fruit", "food", {hunger: 6, glow: 90, icon: {kind: "food", c1: "#ffb347"}, desc: "A glowing root fruit. Eat it to glow for a while."});
  },
  ash294() {}, // Petrified Log and Rusted Plate have an item and nothing else
  lava294() {}, // the Ember Vent and the Lava Crust have an item and nothing else
  vein294(item, R) {
    item("gold_nugget", "Gold Nugget", "material", {icon: {kind: "gold_nugget", c1: "#f0bf3c"}, desc: "Raw gold. Rock munchers eat it. Nine make a gold block."});
    item("silver_lump", "Silver Lump", "material", {icon: {kind: "silver_lump", c1: "#c9d2de"}, desc: "A lump of raw silver, bright white."});
    R("gold_block", 1, [["gold_nugget", 9]], "bench");
    R("gold_nugget", 9, [["gold_block", 1]]);
  },
  column294(item) {
    item("sun_crown", "Sun Crown", "armor", {slot: "head", defense: 3, dur: 400, stack: 1, glow: 13, icon: {kind: "helmet", c1: "#f2c14e", c2: "#fff1b0"},
      desc: "A gold sun crown. It shines brighter than a lamp cap."});
  },
  glowcap294() {}, // the Glowcap Forest blocks have an item and nothing else (the high step twin drops the step)
  salt294() {}, // Grey Salt, Carved Salt, Halite Crystal and the Salt Crystal Lamp have an item and nothing else
  falls294() {}, // the six rainbow bands have an item and nothing else (the beams have none)
  field294() {},
  garden294() {}, // the three Geodes and the three Open Geodes have an item and nothing else (only the first of each three has one)
  sinter294() {}, // the five sinter mats and the Geyser Vent have an item and nothing else
  moon294(item, R) {
    item("moonpetal", "Moonpetal", "material", {icon: {kind: "fiber", c1: "#cfdcff"}, desc: "A moonflower petal. Keep it dry. Four make a moon lamp."});
    item("moon_tea", "Moon Tea", "food", {hunger: 4, glow: 240, icon: {kind: "food", c1: "#b9cfff"}, desc: "Moonpetals steeped with berries. Drink it to glow for a while."});
    R("moon_tea", 1, [["moonpetal", 2], ["berries", 1]], "kiln");
    R("moon_lamp", 1, [["moonpetal", 4], ["glass", 1]], "bench");
  },
  clay294(item, R) { // the clays and fired blocks are items of their blocks; a kiln fires four clays of a colour into one tile, and a pot from red clay and plain clay
    for (const [fired, clay] of [["terracotta", "red_clay"], ["ochre_tile", "ochre_clay"], ["porcelain", "white_clay"], ["blue_glaze", "blue_clay"]]) R(fired, 1, [[clay, 4]], "kiln");
    R("big_pot", 1, [["red_clay", 3], ["clay", 1]], "kiln");
  },
  glass294() {}, // Fused Sand, Desert Glass, Fulgurite, Storm Glass and Prism Glass have an item and nothing else (the other seven colours of prism glass have none)
  orchard294(item, R) {
    item("ember_fruit", "Ember Fruit", "food", {hunger: 4, icon: {kind: "food", c1: "#ff8a2a"}, desc: "A coal-bright fruit. Eat it, make jam or sell it."});
    item("ember_jam", "Ember Jam", "food", {hunger: 10, icon: {kind: "food", c1: "#c8431e"}, desc: "Ember fruit jam. Fills more than bread. The jar stays warm."});
    item("ember_hood", "Ember Hood", "armor", {slot: "head", defense: 2, dur: 240, stack: 1, heat: 0.3, icon: {kind: "helmet", c1: "#5a3a34", c2: "#ff8a3a"},
      desc: "A hide hood. Takes a third off fire, lava and blasts."});
    R("ember_jam", 2, [["ember_fruit", 3]], "kiln");
    R("ember_hood", 1, [["ember_fruit", 4], ["hide", 3]], "bench");
  },
  ribs294(item, R) {
    item("warden_rib", "Warden Rib", "material", {icon: {kind: "bone", c1: "#e8d2c0"}, desc: "A Rib Warden rib. Three and sinew make a cuirass."});
    armor(item, R, {key: "rib_cuirass", name: "Rib Cuirass", points: 6, wear: 600, heat: 0.25, c1: "#e3dccb", c2: "#a0646c",
      desc: "Beast ribs lashed with sinew. Tough, and a quarter off fire.", recipe: [[["warden_rib", 3], ["sinew", 4]], "bench"]});
  },
  spires294() {}, // the Spire Vent has an item and nothing else
  ossuary294() {}, // Skull Wall, Bone Throne and Soul Brazier have an item and nothing else
  magma_chamber(item, R) {
    armor(item, R, {key: "obsidian_mantle", name: "Obsidian Mantle", points: 6, wear: 500, heat: 0.95, c1: "#1c1824", c2: "#8a5ac0",
      desc: "Obsidian plates on slag steel. Best against fire and lava.", recipe: [[["obsidian", 10], ["slag_steel", 2]], "forge"]});
  },
  still_cenote(item, R) {
    item("tide_pearl", "Tide Pearl", "material", {icon: {kind: "pearl", c1: "#ece7f0", c2: "#9ab8d8"}, desc: "A pearl from a Still Cenote clam. Three make a Pearl Helm."});
    item("pearl_helm", "Pearl Helm", "armor", {slot: "head", defense: 2, dur: 220, stack: 1, breath: 8, glow: 3, icon: {kind: "helmet", c1: "#ece7f0", c2: "#7fd0e0"},
      desc: "A pearl-set copper helm. Breath lasts eight times longer under water."});
    R("pearl_helm", 1, [["tide_pearl", 3], ["copper_ingot", 2]], "bench");
  },
  root_mat(item, R) {
    item("root_fibre", "Root Fibre", "material", {icon: {kind: "fiber", c1: "#8a6a3c"}, desc: "Strands stripped from a root. Twist two into stronger rope."});
    R("rope", 4, [["root_fibre", 2]]);
  },
  vein_terraces(item, R) {
    item("ore_pellet", "Ore Pellet", "material", {icon: {kind: "pellet", c1: "#c98a52", c2: "#6e6a64"}, desc: "A small ball of ore an orebeetle left. It smelts without coal."});
    R("copper_ingot", 1, [["ore_pellet", 2]], "kiln");
    R("iron_ingot", 1, [["ore_pellet", 3]], "kiln");
  },
  ember_orchard(item) {
    item("glow_antler", "Glow Antler", "material", {icon: {kind: "horn", c1: "#2c2a2e", c2: "#ff8a2a"}, desc: "An ember elk antler branch, still glowing at the tips."});
  },
  column_hall(item, R) {
    item("slag_nugget", "Slag Nugget", "material", {icon: {kind: "pellet", c1: "#ff7a3a", c2: "#3a2a2a"}, desc: "A slag grub's bead of slag. Two can replace a slag chunk."});
    R("slag_steel", 1, [["slag_nugget", 2], ["iron_ingot", 1], ["coal", 1]], "forge");
  },
  moon_meadow(item) {
    item("capwool", "Capwool", "material", {icon: {kind: "fiber", c1: "#b6c8f0"}, desc: "Soft pale fibre sheared from a capback's cap. It grows back."});
  },
  hanging_caps(item) {
    item("lumen_resin", "Lumen Resin", "material", {icon: {kind: "pellet", c1: "#5fe8e0", c2: "#2f8a9a"}, desc: "Cyan sap from a cap jelly. It glows by itself."});
  },
  drip294() {}, // Travertine has an item and nothing else (the Cave Pearl drops the Tide Pearl)
  spore294() {}, // the Spore Maze has block items only (Spore Hedge, Spore Haze, Spore Cache: made from the blocks' own rows, registerBiomeItems)
  caps294() {}, // the Glow Strand has a block item only (made from the block's own row, registerBiomeItems)
  caves290() {}, // Fossil Stone is its only item (made from the block's own row, registerBiomeItems)
  glowworm_cave() {}, // its only item is the Glowworm Thread block (made from the block's own row, registerBiomeItems)
  fossil294(item, R) {
    item("dig_brush", "Dig Brush", "tool", {tool: "brush", speed: 6, tier: 0, dur: 150, stack: 1, icon: {kind: "brush", c1: "#a0723e", c2: "#d8be78"}, desc: "Use it on a Buried Fossil to lift out the find."});
    item("ammonite_shell", "Ammonite Shell", "material", {icon: {kind: "ammonite", c1: "#d8c8a0", c2: "#8a7048"}, desc: "A coiled shell turned to stone. Fossil hunters buy it."});
    item("giant_tooth", "Giant Tooth", "material", {icon: {kind: "tooth", c1: "#efe8d4", c2: "#a89878"}, desc: "A tooth as long as your hand, from a huge beast."});
    R("dig_brush", 1, [["stick", 1], ["fiber", 3]]);
  },
  rime_hollows(item, R) {
    item("woolly_hide", "Woolly Hide", "material", {icon: {kind: "hide", c1: "#8a5a3a"}, desc: "Long-haired mammoth hide. Eight make a Fur Parka."});
    item("fur_parka", "Fur Parka", "armor", {slot: "chest", defense: 4, dur: 340, stack: 1, warm: 1, icon: {kind: "vest", c1: "#8a5a3a", c2: "#e8dcc8"},
      desc: "A thick mammoth hide coat. Keeps out the cold of ice caves."});
    R("fur_parka", 1, [["woolly_hide", 8], ["fiber", 4]], "bench");
  },
  salt_bed(item, R) {
    item("rock_salt", "Rock Salt", "material", {icon: {kind: "chunk", c1: "#efe6e2", c2: "#c9a8a8"}, desc: "A chunk of pink salt from the Salt Bed. It cures meat."});
    item("salted_rations", "Salted Rations", "food", {hunger: 11, icon: {kind: "ration", c1: "#c47a62"}, desc: "Cured meat that keeps. Fills you more than a grilled chop."});
    R("salted_rations", 2, [["rock_salt", 1], ["grilled_chop", 2]], "kiln");
  },
};

/**
 * Command. Registers the items of one later biome: an item for each of its blocks (blocks marked `ugLate` with the biome's id) and the rows of LATE.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)` @param {Function} R - items.js recipe function @param {object[]} blocks - the block registry
 * @param {string} biome - a key of LATE
 */
export function registerBiomeItems(item, R, blocks, biome) {
  if (!LATE[biome]) throw new Error(`deep/biomes/items.js: no items for ${biome}`);
  for (const b of blocks) if (b.ugLate === biome && !b.hideItem) item(b.item, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  LATE[biome](item, R);
}

/**
 * Command. Registers one chest piece with a heat share (armor/catalog.js does the same for its special pieces) and its recipe.
 *
 * @param {Function} item @param {Function} R @param {{key: string, name: string, points: number, wear: number, heat: number, c1: string, c2: string, desc: string, recipe: [Array, string]}} a
 */
function armor(item, R, a) {
  item(a.key, a.name, "armor", {slot: "chest", defense: a.points, dur: a.wear, stack: 1, heat: a.heat, desc: a.desc, icon: {kind: "vest", c1: a.c1, c2: a.c2}});
  R(a.key, 1, a.recipe[0], a.recipe[1]);
}

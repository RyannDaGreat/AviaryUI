/**
 * Nature blocks: new woods and leaves, fruit, ground cover, flowers, bushes, water plants, coral, snow layers, saplings.
 * blocks.js calls `registerNatureBlocks(def, blocks, ID)` once, after the light parts and before the derived typed arrays,
 * so no older block id moves. Every tile name used here has a painter in nature/tiles.js (paintTiles throws for a missing one).
 *
 * Flags this file introduces (read by other modules):
 *   grassy   ground a plant or sapling may stand on (grass variants, humus)
 *   soft     structures treat the block as "not ground" (snow layers)
 *   sapling  item key a leaf block drops; leafDrop: [item key, chance] extra leaf drop (acorn, pine cone)
 *   grows    tree kind a sapling block turns into (see nature/trees.js)
 *   snowLevel  1..7 eighths of a block of snow in a snow layer block
 *   pickable harvest: a liquid-flagged plant (seaweed) that can still be aimed at and breaks into its drop
 *   carpetY  absolute top height of a carpet (lily pad floats just above the water top)
 */
import {ICE_SHINE} from "../formations/blockdefs.js";
import {snowLayerDrop} from "../throwables/snowball.js";

/** Seven layers of snow stack up to a full block: each is 2/16 of a block high. */
export const SNOW_LEVELS = 7;
/** Sixteenths of a block of height per snow level. */
const SNOW_STEP_16THS = 2;
/** A walker sinks this many sixteenths into a snow layer, so footprints sit in snow instead of on it. */
const SNOW_SINK_16THS = 3;
/** Layers lower than this level have no collision: you wade through a dusting. */
const SNOW_SOLID_FROM = 3;
/** Movement multiplier by snow level (index 0 = level 1): deeper snow is slower to walk through. */
const SNOW_SLOW = [0.94, 0.9, 0.84, 0.76, 0.66, 0.56, 0.46];
/**
 * Lily pad top as a fraction of a block relative to its own cell: the water top below is at -0.1, the pad rides at the floor of the cell above it (0.1 over the
 * water, as a pad does). Its collision box is a sheet LILY_COLLIDE thick (in 16ths) on that floor, so a body stands and hops on it (the lowest a box can start is the cell's floor).
 */
const LILY_TOP = 0, LILY_COLLIDE = 0.1;

/** [species key, display name, wood colour] of the new woods. */
const WOODS = [
  ["redwood", "Redwood", "#8a4a34"], ["acacia", "Acacia", "#9a8668"], ["palm", "Palm", "#a08a60"], ["baobab", "Baobab", "#8f7e6a"],
  ["cherry", "Cherry", "#6e4a48"], ["willow", "Willow", "#7a7a58"], ["cypress", "Cypress", "#6a5c4a"], ["snag", "Weathered", "#8d8a86"], ["juniper", "Juniper", "#9a6a4a"],
];
/** Fallen logs: [wood key of the log item, display name]. */
const FALLEN = [["oak", "Oak"], ["pine", "Pine"], ["cloud", "Cloudbark"], ["bog", "Bogwood"], ["redwood", "Redwood"], ["snag", "Weathered"]];
/** [key, name, colour, leaf kind, sapling item key or null, extra leaf drop or null]. Leaf kind is the family flag other code reads. */
const LEAVES = [
  ["oak_leaves_lime", "Spring Oak Leaves", "#78a848", "oak", "sapling_oak", ["acorn", 0.05]],
  ["oak_leaves_deep", "Deep Oak Leaves", "#3f7a3a", "oak", "sapling_oak", ["acorn", 0.05]],
  ["pine_leaves_blue", "Blue Spruce Needles", "#4a7a82", "pine", "sapling_pine", ["pine_cone", 0.05]],
  ["redwood_leaves", "Redwood Needles", "#2f7048", "pine", "sapling_redwood", ["pine_cone", 0.04]],
  ["juniper_leaves", "Juniper Needles", "#4a7a5a", "pine", "sapling_juniper", null],
  ["cypress_leaves", "Cypress Leaves", "#4f7a55", "bog", null, null],
  ["willow_leaves", "Willow Leaves", "#8aa85e", "oak", "sapling_willow", null],
  ["palm_leaves", "Palm Fronds", "#5a9a40", "oak", "sapling_palm", null],
  ["acacia_leaves", "Acacia Leaves", "#8f9a48", "cloud", "sapling_acacia", null],
  ["baobab_leaves", "Baobab Leaves", "#6f9a4a", "cloud", null, null],
  ["leaves_red", "Red Maple Leaves", "#c4483a", "oak", "sapling_maple", null],
  ["leaves_amber", "Amber Leaves", "#d88a38", "oak", "sapling_maple", null],
  ["leaves_gold", "Gold Leaves", "#d8b83e", "cloud", "sapling_maple", null],
  ["blossom_white_leaves", "White Blossom Leaves", "#f0e8e4", "cloud", "sapling_cherry", null],
];
/** Saplings: [species key, display name, tree kind it grows into, leaf colour]. */
const SAPLINGS = [
  ["oak", "Oak", "oak", "#4c8a42"], ["pine", "Pine", "pine", "#2f6a4c"], ["birch", "Cloudbark", "cloud", "#7ea85a"], ["maple", "Maple", "maple", "#d8743a"],
  ["cherry", "Cherry", "blossom", "#e3a6c0"], ["palm", "Palm", "palm", "#5a9a40"], ["redwood", "Redwood", "redwood", "#2f7048"],
  ["acacia", "Acacia", "acacia", "#8f9a48"], ["willow", "Willow", "willow", "#8aa85e"], ["juniper", "Juniper", "juniper", "#4a7a5a"],
];
/** Flowers: [key suffix, display name, colour]. */
const FLOWERS = [
  ["daisy", "Daisy", "#f4f0e0"], ["poppy", "Poppy", "#d84a3a"], ["tulip", "Tulip", "#e8648a"], ["lavender", "Lavender", "#8a74c8"],
  ["allium", "Allium", "#a47ad0"], ["marigold", "Marigold", "#f0a030"], ["foxglove", "Foxglove", "#d884b8"], ["violet", "Violet", "#6a58b8"],
];
/** Hanging fruit: [block key, display name, item it drops, colour]. */
const FRUITS = [
  ["fruit_acorn", "Acorns", "acorn", "#8a5a30"], ["fruit_cone", "Pine Cone", "pine_cone", "#8a6240"], ["fruit_coconut", "Coconuts", "coconut", "#6a4a30"],
  ["fruit_apple", "Apples", "apple", "#cc3a38"], ["fruit_cherry", "Cherries", "cherries", "#a82444"],
];
/** Coral: [key suffix, display name, colour]. */
const CORALS = [["pink", "Pink", "#e078a0"], ["blue", "Blue", "#5a8ad8"], ["orange", "Orange", "#e8883a"]];

/**
 * Command. Registers every nature block (appends to the registry) and marks each `late` so items.js leaves its block item to nature/items.js.
 *
 * @param {Function} def - blocks.js `def`
 * @param {object[]} blocks - the block registry (to flag older leaf blocks)
 * @param {Record<string, number>} ID - block key to id
 */
export function registerNatureBlocks(def, blocks, ID) {
  const firstId = blocks.length;
  const plantBase = {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", cat: "plants", replaceable: true, attached: "floor", boxes: [[3, 0, 3, 13, 14, 13]]};
  const plant = (key, name, color, o = {}) => def(key, name, key, {...plantBase, color, drop: key, ...o});
  const bushBase = {solid: true, boxes: [[1, 0, 1, 15, 14, 15]], collide: [[2, 0, 2, 14, 12, 14]], slow: 0.6};

  /* ----- ground variants: grass in other colours, forest floor ----- */
  for (const [k, n, c] of [["turf_lush", "Lush Grass Block", "#4f9a40"], ["turf_dry", "Dry Grass Block", "#a0a257"], ["turf_cool", "Cool Grass Block", "#4c9a78"]])
    def(k, n, {top: `${k}_top`, bottom: "dirt", side: `${k}_side`}, {hardness: 0.6, tool: "spade", sound: "grass", color: c, drop: "dirt", grassy: true});
  def("humus", "Forest Humus", {top: "humus_top", bottom: "dirt", side: "humus_side"}, {hardness: 0.6, tool: "spade", sound: "grass", color: "#5a4631", drop: "dirt", grassy: true});
  def("needle_floor", "Needle Floor", {top: "needle_floor_top", bottom: "dirt", side: "humus_side"}, {hardness: 0.6, tool: "spade", sound: "grass", color: "#6a4a30", drop: "dirt", grassy: true});

  /* ----- woods ----- */
  for (const [k, n, c] of WOODS) def(`${k}_log`, `${n} Log`, {top: `${k}_log_top`, bottom: `${k}_log_top`, side: `${k}_log_side`}, {hardness: 1.4, tool: "axe", sound: "wood", color: c, cat: "wood"});
  for (const [k, n] of FALLEN) {
    const log = `${k}_log`, o = {hardness: 1.4, tool: "axe", sound: "wood", cat: "wood", item: log, drop: log, color: k === "snag" ? "#8d8a86" : "#8a6a3e"};
    // a log lying along x shows its ring on the +x and -x faces; one along z on +z and -z; the grain runs along the log
    def(`fallen_${k}_x`, `Fallen ${n} Log`, {"+x": `${log}_top`, "-x": `${log}_top`, side: `${log}_side_h`, top: `${log}_side_h`, bottom: `${log}_side_h`}, o);
    def(`fallen_${k}_z`, `Fallen ${n} Log`, {"+z": `${log}_top`, "-z": `${log}_top`, side: `${log}_side_h`, top: `${log}_side`, bottom: `${log}_side`}, o);
  }
  for (const [k, n, c, kind, sapling, extra] of LEAVES) {
    def(k, n, k, {opaque: false, alpha: "cutout", hardness: 0.2, tool: "any", sound: "leaves", color: c, cat: "wood", lightBlock: 1, drop: null, leaf: kind, sapling, leafDrop: extra});
  }
  // older leaves: saplings and acorns, cones
  const older = {oak_leaves: ["sapling_oak", ["acorn", 0.05]], pine_leaves: ["sapling_pine", ["pine_cone", 0.05]], cloud_leaves: ["sapling_birch", null], ember_leaves: ["sapling_maple", null], blossom_leaves: ["sapling_cherry", null]};
  for (const [k, [sapling, extra]] of Object.entries(older)) Object.assign(blocks[ID[k]], {sapling, leafDrop: extra});
  Object.assign(blocks[ID.grass], {grassy: true});
  def("cap_brown", "Brown Cap Block", "cap_brown", {hardness: 0.5, tool: "axe", sound: "wood", color: "#8a6446", cat: "wood"});
  def("bamboo", "Bamboo", {top: "bamboo_top", bottom: "bamboo_top", side: "bamboo_side"}, {attached: "floor", shape: "box", boxes: [[5, 0, 5, 11, 16, 11]], opaque: false, lightBlock: 0, hardness: 0.5, tool: "axe", sound: "wood", color: "#7aa84a", cat: "wood"});
  plant("bamboo_leaf", "Bamboo Leaves", "#68a448", {attached: null, boxes: [[1, 0, 1, 15, 14, 15]], drop: "stick", dropChance: 0.4});

  /* ----- hanging fruit (under leaves; harvesting leaves the tree alone) ----- */
  for (const [key, name, drop, c] of FRUITS) def(key, name, key, {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "leaves", color: c, cat: "plants", attached: "ceiling", boxes: [[4, 4, 4, 12, 16, 12]], replaceable: true, drop, dropMin: 1, dropMax: 2, noItem: true});

  /* ----- grass, ferns, clover ----- */
  plant("grass_short", "Short Grass", "#74a850", {drop: "fiber", dropChance: 0.15, boxes: [[3, 0, 3, 13, 6, 13]]});
  plant("grass_tall", "Tall Meadow Grass", "#6aa04a", {drop: "fiber", dropChance: 0.4, boxes: [[2, 0, 2, 14, 16, 14]]});
  plant("grass_dry", "Dry Grass", "#b0a45c", {drop: "fiber", dropChance: 0.3, boxes: [[2, 0, 2, 14, 13, 14]]});
  plant("grass_lush", "Lush Grass", "#4f9a44", {drop: "fiber", dropChance: 0.3, boxes: [[2, 0, 2, 14, 13, 14]]});
  plant("grass_cool", "Blue Grass", "#58a07e", {drop: "fiber", dropChance: 0.3, boxes: [[2, 0, 2, 14, 12, 14]]});
  plant("grass_frost", "Frosted Grass", "#b8cfd0", {drop: "fiber", dropChance: 0.3, boxes: [[2, 0, 2, 14, 11, 14]]});
  plant("fern_big", "Large Fern", "#3d8648", {drop: "fiber", dropChance: 0.4, boxes: [[1, 0, 1, 15, 16, 15]]});
  plant("bracken", "Bracken", "#b8793a", {drop: "fiber", dropChance: 0.4, boxes: [[2, 0, 2, 14, 14, 14]]});
  plant("clover", "Clover", "#5fa050", {boxes: [[2, 0, 2, 14, 4, 14]], drop: "clover"});
  for (const [k, n, c] of FLOWERS) plant(`flower_${k}`, n, c, {boxes: [[4, 0, 4, 12, k === "foxglove" || k === "lavender" ? 15 : 12, 12]]});

  /* ----- bushes ----- */
  plant("bush", "Bush", "#4a8a40", {...bushBase, drop: "stick", dropChance: 0.7, dropMin: 1, dropMax: 2});
  plant("bush_bloom", "Flowering Bush", "#5a9a48", {...bushBase, drop: "stick", dropChance: 0.7});
  plant("bush_autumn", "Autumn Bush", "#c27a3a", {...bushBase, drop: "stick", dropChance: 0.7});
  plant("blueberry_bush", "Blueberry Bush", "#3f7a4a", {...bushBase, drop: "blueberries", dropMin: 1, dropMax: 3});
  plant("snow_bush", "Snowy Bush", "#a8bcc0", {...bushBase, drop: "stick", dropChance: 0.7});

  /* ----- wet places ----- */
  plant("cattail", "Cattail", "#8a9a50", {boxes: [[4, 0, 4, 12, 16, 12]]});
  def("lily_pad", "Lily Pad", "lily_pad", {shape: "carpet", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", cat: "plants", replaceable: true, attached: null, boxes: [[0, 0, 0, 16, 1, 16]], collide: [[0, 0, 0, 16, LILY_COLLIDE, 16]], spin: true, carpetY: LILY_TOP, color: "#4a8a4a"});
  // seaweed and coral fans stand inside water: they carry the water flag so neighbouring water draws no wall against them and swimming works
  const wet = (key, name, color, o = {}) => def(key, name, key, {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", cat: "plants", replaceable: true, liquid: "water", level: 8, lightBlock: 2, color, drop: key, pickable: true, boxes: [[2, 0, 2, 14, 16, 14]], ...o});
  wet("seaweed", "Seaweed", "#4a8a58"); wet("kelp", "Kelp", "#6a8a3a");
  for (const [k, n, c] of CORALS) wet(`coral_fan_${k}`, `${n} Coral Fan`, c, {boxes: [[2, 0, 2, 14, 12, 14]]});
  for (const [k, n, c] of CORALS) def(`coral_${k}`, `${n} Coral`, `coral_${k}`, {hardness: 0.8, sound: "stone", color: c, cat: "nature", drop: `coral_${k}`});

  /* ----- mushrooms, carpets, rocks, roots ----- */
  plant("mushroom_brown", "Brown Mushroom", "#8a6a4a", {boxes: [[4, 0, 4, 12, 9, 12]], food: true});
  plant("puffball", "Puffball", "#e8e0d0", {boxes: [[4, 0, 4, 12, 8, 12]], food: true});
  const carpet = (key, name, color, o = {}) => def(key, name, key, {shape: "carpet", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", cat: "plants", replaceable: true, attached: "floor", boxes: [[0, 0, 0, 16, 1, 16]], color, drop: null, ...o});
  carpet("litter_oak", "Oak Leaf Litter", "#9a6a34"); carpet("litter_maple", "Maple Leaf Litter", "#b84a34"); carpet("litter_gold", "Gold Leaf Litter", "#c8a43e");
  carpet("pine_needles", "Pine Needles", "#8a5c36"); carpet("moss_patch", "Moss", "#5e8a4a", {drop: "fiber", dropChance: 0.5});
  carpet("petals_pink", "Pink Petals", "#eab4cc"); carpet("petals_white", "White Petals", "#f0e8ea");
  carpet("pebbles", "Pebbles", "#8f8c88", {drop: "pebble", dropChance: 0.5, sound: "gravel"}); carpet("beach_shells", "Shells", "#e8d8c0", {sound: "sand"});
  plant("rock_small", "Small Rock", "#8a8a88", {boxes: [[3, 0, 3, 13, 7, 13]], drop: "pebble", dropMin: 1, dropMax: 3, sound: "stone"});
  plant("driftwood", "Driftwood", "#a89878", {boxes: [[2, 0, 2, 14, 6, 14]], drop: "stick", dropMin: 1, dropMax: 3, sound: "wood"});
  def("hanging_roots", "Hanging Roots", "hanging_roots", {...plantBase, attached: "ceiling", boxes: [[3, 0, 3, 13, 16, 13]], color: "#a08a68", drop: "fiber", dropChance: 0.5});
  def("willow_strand", "Willow Strand", "willow_strand", {...plantBase, attached: "ceiling", boxes: [[3, 0, 3, 13, 16, 13]], color: "#8aa85e", drop: null});

  /* ----- desert ----- */
  plant("agave", "Agave", "#6a9a78", {boxes: [[1, 0, 1, 15, 11, 15]], damage: 1});
  plant("prickly_pear", "Prickly Pear", "#6aa05a", {boxes: [[2, 0, 2, 14, 11, 14]], damage: 1});
  plant("cactus_flower", "Cactus Flower", "#e86a98", {boxes: [[5, 0, 5, 11, 7, 11]]});
  def("cactus_barrel", "Barrel Cactus", {top: "cactus_barrel_top", bottom: "cactus_barrel_top", side: "cactus_barrel_side"}, {shape: "box", boxes: [[2, 0, 2, 14, 11, 14]], opaque: false, hardness: 0.4, tool: "any", sound: "grass", color: "#5a9a58", damage: 1, cat: "plants", attached: "floor"});

  /* ----- saplings ----- */
  for (const [k, n, grows, c] of SAPLINGS) plant(`sapling_${k}`, `${n} Sapling`, c, {boxes: [[3, 0, 3, 13, 12, 13]], grows, drop: `sapling_${k}`});

  /* ----- snow layers and icicles ----- */
  for (let k = 1; k <= SNOW_LEVELS; k++) {
    const top = k * SNOW_STEP_16THS;
    def(`snow_layer_${k}`, "Snow Layer", "snow", {shape: "layer", snowLevel: k, boxes: [[0, 0, 0, 16, top, 16]], solid: k >= SNOW_SOLID_FROM, collide: k >= SNOW_SOLID_FROM ? [[0, 0, 0, 16, top - SNOW_SINK_16THS, 16]] : null,
      opaque: false, lightBlock: 0, hardness: 0.15, tool: "spade", sound: "snow", color: "#e8f0f6", cat: "nature", replaceable: true, attached: "floor", soft: true,
      slow: SNOW_SLOW[k - 1], ...snowLayerDrop(k), item: "snow_layer"}); // digging a layer gives snowballs, half a snowball per eighth (throwables/snowball.js)
  }
  def("icicle", "Icicle", "icicle", {shape: "taper_down", boxes: [[4, 0, 4, 12, 16, 12]], taper: [8, 2], solid: false, opaque: false, alpha: "blend", shiny: ICE_SHINE, hardness: 0.2, tool: "any", sound: "glass", color: "#bfe4f2", cat: "nature", attached: "ceiling", drop: null, lightBlock: 0, replaceable: true});
  /* ----- shore life: tideline, burrows, tracks, pools, nests (see nature/shore.js for where each belongs) ----- */
  carpet("starfish", "Starfish", "#e0803a", {sound: "sand", desc: "Washed up starfish. Decoration."});
  carpet("kelp_wrack", "Kelp Wrack", "#6f6a3c", {drop: "fiber", dropChance: 0.5, desc: "Dried seaweed the tide left on the sand."});
  carpet("sea_glass", "Sea Glass", "#bfe4d4", {drop: "sea_glass", sound: "glass", desc: "Smooth frosted glass pieces worn by the sea. Rare."});
  carpet("crab_burrow", "Crab Burrows", "#8a7450", {sound: "sand", desc: "Small holes in damp sand. Crabs live here."});
  carpet("bird_tracks", "Bird Tracks", "#9a8f78", {sound: "sand", desc: "Three-toed prints of shore birds in wet sand."});
  wet("anemone", "Sea Anemone", "#e0709c", {boxes: [[3, 0, 3, 13, 10, 13]]});
  def("seabird_nest", "Seabird Nest", {top: "nest_top", bottom: "nest_side", side: "nest_side"}, {shape: "box", boxes: [[3, 0, 3, 13, 5, 13]], solid: false, opaque: false, hardness: 0.3, tool: "any", sound: "grass", color: "#8a6a46", cat: "plants", attached: "floor", drop: "stick", dropMin: 1, dropMax: 3, desc: "A ring of sticks and a few eggs on a rock ledge."});
  // block items of these blocks are registered by registerNatureItems, after every older item, so no saved item id moves
  for (let i = firstId; i < blocks.length; i++) blocks[i].late = true;
}

/**
 * Sundries: the blocks the block-gap audit (agents/reports/voxel2-blocks-gap.md) still listed as missing. Plain data shared by the block
 * registry (blockdefs.js, which the world workers load), the items and recipes (items.js), the tiles (tiles.js) and the runtime (runtime.js).
 *
 *   workstations  Cauldron, Whetstone Wheel, Stone Saw, Loom, Tinker Table, Fletching Bench, Map Table, Compost Bin (each a crafting station
 *                 with recipes of its own), and the Anvil (mends the tool in your hand)
 *   town          Bell (rings: hostile creatures near it reel, and every hostile in earshot is marked), Trodden Path (dig grass with a spade)
 *   caves         Drip Rock and Drip Spikes, Hush Moss (swallows sound), Glimmer Lichen (glows, climbable), Chimestone, Tinted Glass
 *   copper        Copper Block in four stages of age (it weathers near you), each with an oiled twin that stops aging
 *   wonders       Skybeam (on copper: a beam to the sky, and you heal near it), Tide Heart (under water: you never run out of breath near it), Light Rod
 *   trophies      heads of four creatures and the three bosses (rare drops; the bosses always drop theirs)
 *   colour        Glazed Tile in eleven colours (fire coloured plaster in a kiln)
 *   bounce        Jelly Block (bounces you, no fall damage), Syrup Block (slows you, no fall damage)
 */

/** Ages of copper, newest first: [key suffix, name]. A block ages one step at a time; an oiled twin keeps its age. */
export const COPPER_STAGES = [["fresh", "Copper Block"], ["dulled", "Dulled Copper"], ["weathered", "Weathered Copper"], ["verdigris", "Verdigris Copper"]];

/** Glazed tile colours (the plaster colours of blocks.js) and the motif each one is painted with. */
export const GLAZE_COLOURS = [["white", "diamond"], ["gray", "rings"], ["black", "rosette"], ["red", "chevron"], ["orange", "wave"], ["yellow", "rosette"],
  ["green", "diamond"], ["teal", "wave"], ["blue", "rings"], ["purple", "chevron"], ["pink", "rosette"]];

/**
 * Creature heads: [block key suffix, name, creature kind, drop chance]. Bosses drop theirs every time.
 * Colours: skin, dark (eyes, mouth, seams), accent (glow or trim).
 */
export const HEADS = [
  {id: "zombie", trophy: "Dropped now and then by zombies.", name: "Zombie Head", kind: "zombie", chance: 0.04, skin: "#6f8a5e", dark: "#2c3328", accent: "#a6b87a", face: "slack"},
  {id: "mudmaw", trophy: "Dropped now and then by mudmaws.", name: "Mudmaw Head", kind: "mudmaw", chance: 0.05, skin: "#6e5844", dark: "#2e2219", accent: "#c9a26a", face: "maw"},
  {id: "hollow", trophy: "Dropped now and then by hollow armor.", name: "Hollow Helm", kind: "hollowarmor", chance: 0.06, skin: "#7d828c", dark: "#1e2026", accent: "#7fb4e6", face: "visor"},
  {id: "wickimp", trophy: "Dropped now and then by wickimps.", name: "Wickimp Head", kind: "wickimp", chance: 0.05, skin: "#4b3a5c", dark: "#1d1524", accent: "#f0a64a", face: "grin"},
  {id: "vesper", trophy: "Vesper drops it when beaten.", name: "Vesper's Mask", kind: "vesper", chance: 1, skin: "#3a3550", dark: "#141220", accent: "#d8c27a", face: "visor"},
  {id: "mycora", trophy: "Mycora drops it when beaten.", name: "Mycora's Crown", kind: "mycora", chance: 1, skin: "#8a5a78", dark: "#3a2232", accent: "#e6b4d0", face: "maw"},
  {id: "geode", trophy: "The Geode Heart drops it when beaten.", name: "Geode Core", kind: "geodeheart", chance: 1, skin: "#6a5a8c", dark: "#2a2140", accent: "#b89cf0", face: "facets"},
];

/** Crafting stations of this module: station id -> the block that provides it. */
export const STATIONS = {cauldron: "cauldron", grind: "whetwheel", saw: "stone_saw", loom: "loom", tinker: "tinker_table", fletch: "fletch_bench", maps: "map_table", compost: "compost_bin"};

/** Bell: creatures within STUN_RADIUS reel for STUN_SECONDS; every hostile within MARK_RADIUS is marked with rising sparks for MARK_SECONDS. */
export const BELL = {stunRadius: 12, stunSeconds: 2.5, markRadius: 40, markSeconds: 10, markEvery: 0.5};

/**
 * Skybeam and Tide Heart. A Skybeam works on a 3 x 3 floor of copper blocks (any age) with nothing but clear cells above it; near it you
 * heal `heal` health every `healEvery` seconds. A Tide Heart works with water on all six sides; near it, under water, your breath stays full.
 */
export const WONDERS = {skyRadius: 24, heal: 1, healEvery: 3, tideRadius: 16};

/**
 * Copper aging. The scanner walks the cells around you (runtime.js) and each unoiled copper block it passes ages one step with chance
 * `scanSeconds / stageSeconds`, so a block takes `stageSeconds` on average per stage while you are near it.
 */
export const COPPER_AGE = {stageSeconds: 600};

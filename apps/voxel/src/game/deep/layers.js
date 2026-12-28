/**
 * The depth layers of the deep band (y -1 down to the bedrock floor at MIN_Y), as data. The owner: "go down way further like Terraria to hell;
 * layers." Every layer has its own rock, cave shapes, liquids, decorations and creatures, and its own small palette (PALETTE DISCIPLINE: "taking
 * every ingredient in the refrigerator and mixing it into one soup looks ugly as hell"). Which character a layer shows at a place comes from the
 * province map (provinces.js): x and z pick the province, the depth picks the layer.
 *
 * `top` and `bottom` are the nominal heights of a layer; the real boundary between two layers wobbles around `bottom` (see BOUNDARY_WOBBLE).
 * The table must start at y 0 and end on the bedrock floor at MIN_Y; it is checked when this file loads.
 *
 * A palette lists every block key the PLAIN background of the layer may place (`keys`) plus key patterns (`patterns`) for block families. `accent` names the one
 * bright thing. tests/deep.mjs checks that the cells of each layer that lie in no biome only use these, and the cells inside a biome only BIOME_PALETTE.
 * `fog` is the linear colour of the far distance and of the sky dome while the eye is in the layer (render.js `deepSky`).
 */
import {MIN_Y} from "../constants.js";
import {CITY_KEYS} from "./biomes/halls_kit.js";
import {DROWNED_KEYS} from "./biomes/drowned_keys.js";
import {ORCHARD_KEYS} from "./biomes/orchard_blocks.js";
import {RIB_KEYS} from "./biomes/rib_blocks.js";
import {SPIRE_KEYS} from "./biomes/spire_blocks.js";

/** Amplitude (blocks) and horizontal scale (blocks) of the noise that moves each boundary between two layers up and down. */
export const BOUNDARY_WOBBLE = 14, BOUNDARY_SCALE = 180;

/** Ores every rock layer may show in its cave walls (the deep keeps the old ore set; each layer picks its own share in ORE_TABLES). */
const ORE_KEYS = ["coal_ore", "copper_ore", "iron_ore", "sunstone_ore", "frostgem_ore"];

/** The six crystal hues (biomes2/xtalmodels.js) as key patterns. */
const XTAL_ANY = /^xtal_(amber|teal|rose|violet|azure|jade)_/;
const XTAL_TEAL = /^xtal_teal_/;
const WATER = /^water_\d$/, LAVA = /^lava_\d$/;

/**
 * Blocks any REGION biome (deep/biomes/) may place, over any depth: the old layer looks (crystals, glowing fungus and turf, magma and slag) and the blocks of
 * each biome. A cell inside a biome is checked against this; a cell outside every biome only against its layer's plain palette below (tests/deep.mjs).
 */
export const BIOME_PALETTE = {
  keys: ["deepstone", "slate", "basalt", "clay", "gravel", "sand", "chalk", "dirt", "peat", "mud", "hangvine", "litter_oak", "mushroom_brown", "puffball", "pearl_bed", "lanternweed", "root_mat",
    "lodestone", "ore_lichen", "salt", "salt_crust", "salt_lamp", "geode_shell", "moonturf", "glowturf", "lumstem", "lumcap_blue", "lumcap_violet", "lumcap_pink", "lumgill", "sporegrass",
    "lumbell", "glowcap", "dangler", "silverblade", "slagrock", "magmarock", "flower_emberlily", "ashsoil", "hexstone", "cinder_glass", "ash", "grey_ash", "ashbloom", "delta_slate", "seaweed", "kelp",
    "bedrock", "sunstone_ore", ...ORE_KEYS,
    "fossil_stone", "ice", "packedsnow", "snow", "glacier_ice", "lake_ice", "frozen_fall", "frozen_fur", "flower_frostbloom", "bone_block", "dg_bones", "dg_skull", "mossy_brick", "deep_brick", "pillar", "campfire", "crate", "web", "mossstone", "glow_thread", "hoard_chest", "dg_crypt_brick", "skull_wall", "soul_brazier", "bone_throne",
    "stone_brick", "polished", "chain", "hang_lantern", "tome_shelf", "bookshelf", "oak_planks", "oak_log", "snag_log", "hanging_roots", "moss_patch", "lushmoss", "hush_moss", "brass_plate", "brass_pipe", "iron_plate", "beam_gearbox", "light_shaft", "heart_crystal", "resonant_seal", "silk_sheet_y", "silk_sheet_x", "silk_sheet_z", "silk_cable", "silk_cocoon", "silk_victim", "egg_sac", "bandit_strongbox", "smuggler_cache", "cult_altar", "lantern", "barrel", "lantern_paper_blue", "lantern_paper_green", "lantern_paper_red", "obsidian", "basalt_brick", "pillar_basalt_brick", "kiln", "forge", "anvil", "anvil_z", "smokestack",
    "glow_snare", "flowstone", "petrified_log", "rusted_plate",
    "ladder_n", "ladder_e", "ladder_s", "ladder_w", "old_urn", "gold_plate", "dg_sand_brick", "dg_sand_carved", "dg_sand_pillar", "dg_sand_plinth_idol", // the Still Cenote's temple, ladder and offerings
    "sinter_teal", "sinter_green", "sinter_yellow", "sinter_orange", "sinter_rust", "geyser_vent", // the Sinter Terraces (biomes/sinter_terraces.js)
    "grey_salt", "carved_salt", "halite_crystal", "salt_crystal_lamp", "salt_brick", "chalk_brick", "mine_rail_x", "mine_rail_z", "mine_cart", // the Salt Bed (biomes/salt_bed.js)
    "fence", "workbench", "cap_step", "cap_step_hi", "spring_cap", "spore_cloud", "glow_silt", "ladder_w", "ladder_e", "bog_planks_slab", "travertine", "root_log", "heartwood", "sap_vein", "sap", "root_fruit", "rotten_root", "bridge_plank", "lantern_paper_warm", "cot", "stool_oak", "fo_buried", "fo_buried_shell", "fo_amber_clear", "fo_amber_beetle", "fo_amber_fern", "fo_amber_feather", "fo_tools", "fo_crate",
    "garden_path", "garden_loam", "gold_ore", "silver_ore", "geode_lump", "geode_lump_b", "geode_lump_c", // the Crystal Garden, the Geode Field and the Vein Terraces
    "spore_haze", "spore_hedge", "spore_cache", "glow_strand", // the Spore Maze and the Hanging Caps
    "temple_stone", "papyrus_capital", "fluted_column", "glyph_stone", "fire_bowl", // the Column Hall
    "fused_sand", "fulgurite", "desert_glass", "lava_crust", // the Glass Hollows and the lava areas
    "stone_brick_slab", "desk_oak", "rug_red", // the Sunken Library
    "red_clay", "ochre_clay", "white_clay", "blue_clay", "terracotta", "red_brick", "big_pot", // the Clay Beds
    "meadow_turf", "moonbud", // the Moon Meadow
    "steam_vent", "iron_gate","steam_dial_0", "steam_dial_1", "steam_dial_2", "steam_dial_3", "steam_lamp_off", "steam_lamp_on", "gold_plate", "emberlamp", "vault_chest", "brass_chest", "reliquary_chest", "salt_chest", "bone_chest", ...CITY_KEYS, ...DROWNED_KEYS, ...ORCHARD_KEYS, ...RIB_KEYS, ...SPIRE_KEYS], // the last row: the nooks (biomes/nooks.js) and the Glowworm Cave thread
  patterns: [WATER, LAVA, XTAL_ANY, /^stained_/, /^(ladder_[ew]|bog_planks_slab)~wet$/, /^(giant_crystal|prism_beam)_(amber|teal|rose|violet|azure|jade)$/, /^(stalac|stalag|icicle|icemound)/, /^(crystal|spike)_(amber|teal|rose|violet|azure|jade)$/, /^(rainbow|prism)_(red|orange|yellow|green|blue|violet)$/, /^prism_glass_(red|orange|yellow|green|teal|blue|violet)$/],
};

/**
 * The layers, top to bottom. A layer is a DEPTH BAND of plain background: the rock of its caves (palette), how big the caves are and how high the water
 * stands (provinces.js), the ores of its walls and the colour of the far distance. It carries no crystals, fungus or lava of its own: those are regions
 * (deep/biomes/regions.js) with their own x, z and depth, which sit across the layers (owner msg 282i: "fully rainbow on the rainbow level, which is not how
 * Terraria works"). The Underworld is the exception that proves it: its default is the lava sea, and eight regions replace the sea over most of its floor.
 */
export const LAYERS = [
  {
    id: "flooded", name: "Flooded Deep", top: 0, bottom: -160,
    character: "plain stone caves under a still water table, stone drips, old mine levels",
    palette: {
      main: "deepstone, slate, clay and gravel floors, still water", accent: "teal crystal buds on the lake beds",
      keys: ["deepstone", "slate", "clay", "gravel", "seaweed", "kelp", "stalac_a", "stalac_b", "stalac_c", "stalag_a", "stalag_b", "stalag_c",
        // the old mine levels province (Brightpick Mine palette: dark oak, iron rail, amber lantern)
        "oak_log", "oak_planks", "mine_rail_x", "mine_rail_z", "hang_lantern", "crate", "stone_brick", "bandit_strongbox", "campfire", "ladder_w", ...ORE_KEYS],
      patterns: [WATER, XTAL_TEAL, /^(stalac|stalag)/],
    },
    pool: "flooded",
    fog: [0.010, 0.020, 0.026], // dark teal water light
  },
  {
    id: "crystal", name: "Crystal Depths", top: -160, bottom: -384,
    character: "plain deepstone caves; the crystal is in the Crystal Garden and Geode Field regions",
    palette: {main: "deepstone", accent: "none: the regions carry the colour", keys: ["deepstone", ...ORE_KEYS], patterns: []},
    pool: "crystal",
    fog: [0.014, 0.014, 0.020], // dark grey-violet
  },
  {
    id: "glowcap", name: "Glowcap Deep", top: -384, bottom: -608,
    character: "plain slate caves; the glowing fungus is in the Glowcap Forest and Spore Maze regions",
    palette: {main: "slate", accent: "none: the regions carry the glow", keys: ["slate", "deepstone", ...ORE_KEYS], patterns: [WATER]},
    pool: "mushroom",
    fog: [0.012, 0.016, 0.020], // dark blue-grey
  },
  {
    id: "basalt", name: "Basalt Deep", top: -608, bottom: -864,
    character: "plain basalt tunnels and caves; the glowing cracks and the lava are in the Magma Field and Lava Lakes regions",
    palette: {main: "basalt, a few cracks of slagrock and magma rock", accent: "orange glow (a few magma cracks)", keys: ["basalt", "slagrock", "magmarock", "flower_emberlily", ...ORE_KEYS], patterns: [LAVA]},
    pool: "magma",
    fog: [0.024, 0.016, 0.012], // dull brown
  },
  {
    id: "underworld", name: "The Underworld", top: -864, bottom: MIN_Y,
    character: "an open cavern over a sea of lava (the plain Underworld): dark islands, rib arches of basalt, falls of lava from the roof, ember light; bedrock floor",
    palette: {
      main: "cinder glass, ash, basalt", accent: "orange glow (lava, magma rock, ember lilies)",
      keys: ["cinder_glass", "ash", "basalt", "magmarock", "bedrock", "flower_emberlily", "sunstone_ore"], patterns: [LAVA],
    },
    pool: "underworld",
    fog: [0.085, 0.022, 0.008], // red glow of the lava sea
  },
];

/** Blocks under y 0 over which the sky dome and the distance turn from the sky to the deep layer's fog, and the weather stands down (render.js deepSky). */
export const DEEP_SKY_FADE = 32;

/**
 * Pure function. How far the view at a height is in the deep band: 0 at y 0 and above, 1 from DEEP_SKY_FADE blocks under y 0 down.
 *
 * @param {number} y - world height (the eye)
 * @returns {number} 0..1
 * @example deepShare(40) // 0
 * @example deepShare(-16) // 0.5
 * @example deepShare(-600) // 1
 */
export const deepShare = y => Math.min(1, Math.max(0, -y / DEEP_SKY_FADE));

/** Blocks under the world floor over which the deep fog fades to black: the lava glow ends at the bedrock, and below it there is only the void. */
export const VOID_FADE = 64;

/**
 * Pure function. The fog colour (linear rgb) at a depth: each layer's `fog` at the middle of the layer, blended linearly between the
 * middles of two neighbours, so the colour never jumps at a boundary. Above the first middle it is the first layer's, under the last
 * middle the last layer's, and under the floor of the last layer it fades to black over VOID_FADE blocks (the void under the world).
 *
 * @param {number} y - world height (the eye)
 * @param {{top: number, bottom: number, fog: number[]}[]} [table]
 * @returns {number[]} [r, g, b]
 * @example deepFogAt(-80) // [0.010, 0.022, 0.028] (the Flooded Deep's middle)
 * @example deepFogAt(-1000) // [0.085, 0.022, 0.008] (under the Underworld's middle)
 * @example deepFogAt(-1056) // [0.0425, 0.011, 0.004] (half way through the fade, 32 blocks under the floor)
 * @example deepFogAt(-5000) // [0, 0, 0] (far under the world: the void is black)
 * @example deepFogAt(-50, [{top: 0, bottom: -100, fog: [0, 0, 0]}, {top: -100, bottom: -200, fog: [1, 1, 1]}]) // [0, 0, 0]
 * @example deepFogAt(-125, [{top: 0, bottom: -100, fog: [0, 0, 0]}, {top: -100, bottom: -200, fog: [1, 1, 1]}]) // [0.75, 0.75, 0.75]
 */
export function deepFogAt(y, table = LAYERS) {
  const mid = l => (l.top + l.bottom) / 2;
  if (y >= mid(table[0])) return table[0].fog;
  for (let i = 1; i < table.length; i++) {
    const a = table[i - 1], b = table[i];
    if (y >= mid(b)) {
      const t = (mid(a) - y) / (mid(a) - mid(b));
      return a.fog.map((v, k) => v + (b.fog[k] - v) * t);
    }
  }
  const last = table[table.length - 1], dark = Math.min(1, Math.max(0, (last.bottom - y) / VOID_FADE));
  return last.fog.map(v => v * (1 - dark));
}

/** The least light anywhere on the surface (linear rgb, neutral grey: darkness must fade to dark, not to blue; owner msg 295): the floor under every light (render.js uAmbient, shaders/lighting.js ambientFloor). */
export const SURFACE_AMBIENT = [0.0575, 0.0575, 0.0575];
/** How many times brighter the least light is in the deep band. Measured on screenshots of plain caves (same camera, software GL): mean brightness 17 to 28 of 255. Torchlight and glow stand above the floor and do not change. */
export const CAVE_AMBIENT_GAIN = 2.5;
/** How far (0..1) the colour of the least light leans from the surface grey toward the colour of the layer's fog, so each layer keeps its own cast. */
export const CAVE_TINT_SHARE = 0.5;
const LUMA_WEIGHTS = [0.2126, 0.7152, 0.0722];
const luma = c => c.reduce((s, v, i) => s + v * LUMA_WEIGHTS[i], 0);
const mix = (a, b, t) => a + (b - a) * t;

/**
 * Pure function. The least light (linear rgb) for an eye in the deep band: the surface's own at share 0, from share 1 CAVE_AMBIENT_GAIN times as bright by
 * luminance (never per channel: a per-channel boost turns the edge of a torch's light magenta), with a cast toward the layer's fog colour. A plain cave has
 * no sky and no block light, so this floor is all the light it has: without it the rock is black, with it the shapes read and the cave stays dark.
 *
 * @param {number} share - 0..1, deepShare of the eye height
 * @param {number[]} fog - linear [r, g, b] of the layer's fog here (deepFogAt, with the biome's tint)
 * @param {number} [boost] - a further factor on the gain (the biome's `ambient`, eased by probe.js; 1: none)
 * @returns {number[]} linear [r, g, b]
 * @example caveAmbient(0, [0.01, 0.02, 0.03]) // [0.0575, 0.0575, 0.0575] (the surface: unchanged, up to rounding)
 * @example luma(caveAmbient(1, [0.01, 0.02, 0.03])) / luma(SURFACE_AMBIENT) // 2.5
 * @example caveAmbient(1, [0.085, 0.022, 0.008])[0] > caveAmbient(1, [0.01, 0.022, 0.028])[0] // true (the Underworld's floor is redder than the Flooded Deep's)
 * @example caveAmbient(1, [0, 0, 0]).every(Number.isFinite) // true (no fog colour: the surface tint, brighter)
 * @example luma(caveAmbient(1, [0.01, 0.02, 0.03], 2)) / luma(caveAmbient(1, [0.01, 0.02, 0.03])) // 2 (a biome of very dark rock)
 */
export function caveAmbient(share, fog, boost = 1) {
  const base = luma(SURFACE_AMBIENT), fogLuma = luma(fog), lum = mix(base, base * CAVE_AMBIENT_GAIN * boost, share);
  return SURFACE_AMBIENT.map((v, i) => {
    const surfaceTint = v / base, fogTint = fogLuma > 0 ? fog[i] / fogLuma : surfaceTint;
    return lum * mix(surfaceTint, mix(surfaceTint, fogTint, CAVE_TINT_SHARE), share);
  });
}

/** Pure function. The index of a layer by id. @example layerIndex("crystal") // 1 */
export const layerIndex = id => LAYERS.findIndex(l => l.id === id);

/**
 * Pure function. Problems of a layer table: it must start at y 0, run without gaps and end on the floor.
 *
 * @param {{top: number, bottom: number}[]} table
 * @param {number} floor - the world floor (MIN_Y)
 * @returns {string[]} empty when the table is sound
 * @example checkLayers([{top: 0, bottom: -10}, {top: -10, bottom: -20}], -20) // []
 * @example checkLayers([{top: 0, bottom: -10}], -20) // ["the last layer ends at -10, not on the floor at -20"]
 */
export function checkLayers(table, floor) {
  const problems = [];
  if (!table.length || table[0].top !== 0) problems.push("the first layer must start at y 0");
  table.forEach((l, i) => {
    if (l.bottom >= l.top) problems.push(`layer ${i} has no height`);
    if (i > 0 && table[i - 1].bottom !== l.top) problems.push(`layer ${i} does not start where layer ${i - 1} ends`);
    if (i > 0 && l.bottom - l.top > -2 * (BOUNDARY_WOBBLE + 1)) problems.push(`layer ${i} is thinner than two boundary wobbles`);
  });
  const last = table[table.length - 1];
  if (last && last.bottom !== floor) problems.push(`the last layer ends at ${last.bottom}, not on the floor at ${floor}`);
  return problems;
}

const PROBLEMS = checkLayers(LAYERS, MIN_Y);
if (PROBLEMS.length) throw new Error(`deep/layers.js: ${PROBLEMS.join("; ")}`);

/**
 * Pure function. Whether a block key belongs to a palette.
 *
 * @param {{keys: string[], patterns: RegExp[]}} palette @param {string} key
 * @returns {boolean}
 * @example inPalette(LAYERS[0].palette, "slate") // true
 * @example inPalette(LAYERS[0].palette, "basalt") // false
 * @example inPalette(LAYERS[1].palette, "xtal_rose_tipL") // true
 */
export function inPalette(palette, key) {
  return key === "air" || palette.keys.includes(key) || palette.patterns.some(p => p.test(key));
}

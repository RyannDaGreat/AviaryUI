/**
 * Region palettes: the one place that says which walls, floors, doors, roofs and trim go together. A generator asks `lookFor(paletteName, seed)` once
 * per town (or building) and draws only from that look, so a lowland village is cream half-timber, oak doors and one roof colour, a desert town is
 * adobe with pale doors, a city is concrete and glass. Nothing here draws; it only picks block keys (materials.js defines the new blocks,
 * kinds.js the doors).
 *
 * Why: mixing every ingredient into one soup looks bad. A look keeps a place to two wall materials, one base, one beam, one roof family, one door
 * family and one floor family, picked by the seed so neighbouring towns still differ from each other.
 */
import {hash3} from "../noise.js";
import {BIOMES} from "../biomes.js";

/**
 * Palette table. Every list holds block keys, except `door` / `shopDoor` / `gate`, which are multiblock kind keys.
 * wall: two are picked per look (main and accent). roofs: one is picked; an empty list means flat roofs.
 */
export const PALETTES = {
  lowland: {
    walls: ["halftimber_cream", "halftimber_white", "halftimber_ochre", "halftimber_brace"], bases: ["stone_brick", "cobble"], beams: ["oak_log"],
    roofs: ["shingle_red", "shingle_blue", "slate_tile"], doors: ["door_oak", "door_panel_oak"], shopDoors: ["door_glass_wood"], gates: ["gate_oak_double"],
    panes: ["glass"], floors: ["oak_planks", "parquet_oak"], shopFloors: ["parquet_oak", "tile_terracotta", "tile_white"], cottage: true,
  },
  hamlet: {
    walls: ["logwall_oak", "halftimber_cream", "halftimber_ochre"], bases: ["cobble", "flagstone"], beams: ["oak_log"],
    roofs: ["thatch", "shingle_red"], doors: ["door_oak", "door_barn"], shopDoors: ["door_oak"], gates: ["gate_oak_double"],
    panes: ["glass"], floors: ["oak_planks", "flagstone"], shopFloors: ["oak_planks", "flagstone"], cottage: true,
  },
  highland: {
    walls: ["cobble", "logwall_pine", "panelled_pine"], bases: ["cobble", "stone_brick"], beams: ["pine_log"],
    roofs: ["slate_tile"], doors: ["door_pine", "door_panel_pine"], shopDoors: ["door_pine"], gates: ["gate_pine_double"],
    panes: ["glass"], floors: ["pine_planks", "flagstone"], shopFloors: ["flagstone", "pine_planks"], cottage: true,
  },
  wetland: {
    walls: ["logwall_bog", "panelled_bog"], bases: ["cobble", "mossy_brick"], beams: ["bog_log"],
    roofs: ["thatch"], doors: ["door_bog"], shopDoors: ["door_bog"], gates: ["gate_bog_double"],
    panes: ["glass_green", "glass"], floors: ["bog_planks"], shopFloors: ["bog_planks"], cottage: true,
  },
  desert: {
    walls: ["adobe", "adobe_white", "sandstone_brick"], bases: ["sandstone_brick", "sandstone"], beams: ["cloud_log"],
    roofs: [], doors: ["door_cloud", "door_panel_cloud"], shopDoors: ["door_cloud"], gates: ["gate_cloud_double"],
    panes: ["glass", "glass_amber"], floors: ["pavers_sand", "tile_terracotta"], shopFloors: ["tile_terracotta", "tile_blue"], cottage: false,
  },
  castle: {
    walls: ["stone_brick", "cobble"], bases: ["stone_brick"], beams: ["oak_log"],
    roofs: ["slate_tile"], doors: ["door_iron"], shopDoors: ["door_iron"], gates: ["gate_iron_double"],
    panes: ["glass"], floors: ["flagstone", "parquet_dark", "tile_checker"], shopFloors: ["flagstone"], cottage: false,
  },
  city: {
    walls: ["concrete", "concrete_panel", "panelled_cloud"], bases: ["concrete_dark"], beams: ["cloud_log"],
    roofs: [], doors: ["door_glass", "door_glass_wood"], shopDoors: ["door_auto"], gates: ["gate_iron_double"],
    panes: ["curtain_glass", "curtain_glass_dark"], floors: ["terrazzo", "tile_white", "parquet_oak"], shopFloors: ["terrazzo", "tile_checker", "marble_dark"], cottage: false,
  },
};

/** Pitched roof of small houses in a palette whose big buildings have flat roofs (desert, city): the pitched family has to exist for drawHouse. */
const GABLE_FALLBACK = "thatch";

/** Biome key to palette name. Biomes not listed (the age biomes, anything new) take `DEFAULT_PALETTE`. */
const BIOME_PALETTE = {
  bay: "lowland", flats: "lowland", bloom: "lowland", dell: "lowland", glade: "lowland", crater: "lowland", weald: "lowland",
  woods: "hamlet", savanna: "hamlet",
  needle: "highland", frost: "highland", peaks: "highland", taiga: "highland",
  bog: "wetland", sinkhole: "wetland", hollow: "wetland", moonspore: "wetland",
  mesa: "desert", dunes: "desert", oasis: "desert",
};
const DEFAULT_PALETTE = "lowland";

/**
 * Pure function. The palette name of a biome key.
 *
 * @param {string} biomeKey - key from biomes.js
 * @returns {string} palette name, a key of PALETTES
 *
 * @example paletteOfBiome("dunes") // "desert"
 * @example paletteOfBiome("age_stone") // "lowland"
 */
export const paletteOfBiome = biomeKey => BIOME_PALETTE[biomeKey] ?? DEFAULT_PALETTE;

/**
 * Query. The palette name of the land at a world position (reads the generator's biome).
 *
 * @param {object} gen - terrain generator (biomeAt)
 * @example paletteAt(gen, 100, -40) // "hamlet"
 */
export const paletteAt = (gen, x, z) => paletteOfBiome(BIOMES[gen.biomeAt(x, z)].key);

/** Pure function. Picks an element of a list by seed and a salt, so each field of a look gets its own pick. @example choose(["a", "b"], 7, 1) // "a" or "b", the same every time */
const choose = (list, seed, salt) => list[hash3(seed, salt, 0, 0x5eed) % list.length];

/**
 * Pure function. One look: the few choices a town or building draws from. Deterministic in (paletteName, seed).
 *
 * @param {string} paletteName - key of PALETTES
 * @param {number} seed - integer seed of the place
 * @returns {{palette: string, walls: string[], base: string, beam: string, roof: string|null, gable: string, door: string, shopDoor: string, gate: string, pane: string,
 *   floor: string, shopFloor: string, cottage: boolean}} walls holds two block keys (main, accent); roof is null for flat roofs
 *
 * @example lookFor("desert", 5).roof // null
 * @example lookFor("desert", 5).gable // "thatch"
 * @example lookFor("lowland", 5).walls.length // 2
 */
export function lookFor(paletteName, seed) {
  const p = PALETTES[paletteName];
  if (!p) throw new Error(`palettes.js: no palette "${paletteName}"`);
  const main = choose(p.walls, seed, 1), rest = p.walls.filter(w => w !== main);
  return {
    palette: paletteName, walls: [main, rest.length ? choose(rest, seed, 2) : main], base: choose(p.bases, seed, 3), beam: choose(p.beams, seed, 4),
    roof: p.roofs.length ? choose(p.roofs, seed, 5) : null, gable: p.roofs.length ? choose(p.roofs, seed, 5) : GABLE_FALLBACK, door: choose(p.doors, seed, 6), shopDoor: choose(p.shopDoors, seed, 7), gate: choose(p.gates, seed, 8),
    pane: choose(p.panes, seed, 9), floor: choose(p.floors, seed, 10), shopFloor: choose(p.shopFloors, seed, 11), cottage: p.cottage,
  };
}

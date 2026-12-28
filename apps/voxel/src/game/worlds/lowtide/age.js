/**
 * Low Tide: the adventure world where the sea drains away and comes back on an eight-day cycle (premise: agents/plans/lowtide_premise.md,
 * plan: agents/plans/lowtide.md). This file is plain data shared by the generator (world workers), the block registry, the Ages catalog,
 * the biome table and the runtime, so it holds no DOM or three.js code.
 *
 * Heights (world y; an Age column is 0..127, ages/kit.js): the trench floors lie near TRENCH_FLOOR, the plains near PLAINS_BASE, the
 * ridges up to PLAINS_BASE + RIDGE_RISE, the former islands rise to ISLAND_TOP with a Highdry village on the flat top. The tide
 * (tide.js) runs from TIDE_LOW (day 6, slack water) to TIDE_HIGH (the Flood's peak): over every ridge, under every village.
 *
 * Glossary: Highdry = the people of the former islands; Shelf = the shallow sea floor round the islands and the start; trench = a long
 * deep cut in the floor (it drains last, on day 5); the Stair = the Hadal Stair, a trench cut into steps.
 */

/** Ground heights (y of the top block). */
export const PLAINS_BASE = 31, PLAINS_AMP = 6, RIDGE_RISE = 20, SHELF_TOP = 37, TRENCH_FLOOR = 9, HADAL_FLOOR = 3, ISLAND_TOP = 112;
/** Tide range: the lowest level (day 6) and the peak of the Flood (end of day 8), in world y of the water surface. */
export const TIDE_LOW = 4, TIDE_HIGH = 62;

/** Where the wrecked ferry lies (its middle), and where you wake inside it: the stern cabin's floor, facing the tide clock on the stern wall (yaw 0 looks toward -z, PI / 2 toward -x). */
export const FERRY = {x: 0, z: 0, length: 46, beam: 12, keel: 33, deck: 42};
export const START = {spawn: [-15.5, 39, 0.5], yaw: Math.PI / 2};

/** Former islands lie on a grid of cells this wide (blocks); a cell may hold one island at a jittered point. */
export const ISLAND_CELL = 1150;
/** No island within this distance of the start: "four hundred blocks from the nearest thing that was ever dry land". */
export const ISLAND_CLEAR = 400;
/** The first island, placed by hand so it is a fixed walk from the ferry (the Highdry demo goes there). */
export const FIRST_ISLAND = {x: 560, z: -190};
/** The Hadal Stair: its mouth (a fixed point on the plain), the bearing it cuts along (radians, x toward z), its length and width. */
export const STAIR = {x: -380, z: 240, angle: 2.3, length: 260, width: 14, step: 6, rise: 3};

/**
 * Biome row ids of Low Tide (biomes.js reads LOWTIDE_BIOMES). Ids 240..248, consecutive from SHELF (gen.js packs them as an offset from it).
 * Taken so far by others: the Ages 64.., the belt's cube faces and station 96..126, the Yellow Rooms 232 (biome ids are one byte).
 */
export const LT_BIOME = {SHELF: 240, KELP: 241, BLEACH: 242, WRECKS: 243, BRINE: 244, SMOKERS: 245, STAIR: 246, HIGHDRY: 247, TRENCH: 248};

/** The biome rows: name, map colour, music mood, the land biome whose look they borrow, fauna (vanilla creatures, few: the place is lonely). */
export const LOWTIDE_BIOMES = [
  {id: LT_BIOME.SHELF, key: "lt_shelf", name: "The Shelf", color: "#d8c690", music: "meadow", like: "bay", fauna: [], water: [["fish", 1]]},
  {id: LT_BIOME.KELP, key: "lt_kelp", name: "Kelp Graves", color: "#7a5a30", music: "swamp", like: "bog", fauna: [], water: []},
  {id: LT_BIOME.BLEACH, key: "lt_bleach", name: "The Bleach", color: "#f0ece0", music: "snow", like: "dunes", fauna: [], water: []},
  {id: LT_BIOME.WRECKS, key: "lt_wrecks", name: "Wreckfields", color: "#b0582a", music: "desert", like: "mesa", fauna: [], water: []},
  {id: LT_BIOME.BRINE, key: "lt_brine", name: "Brine Flats", color: "#e8f0f0", music: "snow", like: "dunes", fauna: [], water: []},
  {id: LT_BIOME.SMOKERS, key: "lt_smokers", name: "The Smokers", color: "#4a3a3a", music: "cave", like: "mesa", fauna: [], water: []},
  {id: LT_BIOME.STAIR, key: "lt_stair", name: "The Hadal Stair", color: "#2a3448", music: "cave", like: "peaks", fauna: [], water: []},
  {id: LT_BIOME.HIGHDRY, key: "lt_highdry", name: "Highdry Peaks", color: "#4a8a4a", music: "sky", like: "flats", fauna: [["finch", 2]], water: []},
  {id: LT_BIOME.TRENCH, key: "lt_trench", name: "The Deep Floor", color: "#3a4a52", music: "cave", like: "bay", fauna: [], water: []},
];

/**
 * The Age row (the shape ages/catalog.js uses). `time` is null: the runtime drives the day from the tide clock. `lowtide` routes the
 * terrain to this world's own generator (ages/terrainAge.js).
 */
export const LOWTIDE_AGE = {
  id: "lowtide", name: "Low Tide", lowtide: true, cover: "#2f5a5a", trim: "#d9823a", music: "meadow", fauna: [],
  look: {time: null, rate: 0, zenith: [0.46, 0.56, 0.64], horizon: [0.9, 0.84, 0.74], mix: 0.75, fog: 0.75, mist: 0.9, sunTilt: 0.5, light: [1.05, 0.98, 0.9]},
  blurb: "The sea left. It did not say how long it would be gone.",
  pages: [
    "A ferry on its side in the mud, on the floor of a dead ocean. Kelp dried into brown vaults, white coral that chimes in the wind, ships stacked like firewood, and far off, mountains that used to be islands.",
    "The sea comes back on the seventh day. It rises through the trenches, over the plains, over the ridges. Build up, or build tight.",
  ],
  spawn: START.spawn, yaw: START.yaw, view: {pos: [-30, 48, 26], at: [0, 40, 0], sway: 3}, notes: [], onward: "home",
};

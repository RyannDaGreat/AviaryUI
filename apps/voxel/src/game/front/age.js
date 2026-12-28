/**
 * The Front: a military-shooter campaign world (owner msg 290: "a full military-shooter area of the world ... linear missions in the style of a corridor shooter where
 * you travel, sometimes in a tank, enemies that shoot back so you dodge and weave"). Inspiration only: the name, the factions, the missions and the look are our own.
 * This file is plain data shared by the generator (world workers), the Ages catalog, the biome table, the runtime and the demos, so it holds no DOM or three.js code.
 *
 * The world is one long corridor. x runs east along the campaign, z across it. The player starts in the surf at x = 0 and the last mission ends at END_X. The
 * corridor bends gently (`centreZ`), and cliffs shut it in on both sides (route.js `groundAt`), so the way on is the only way.
 *
 * Glossary: mission = one stretch of the corridor with a name and a list of steps (route.js MISSIONS); step = one objective (reach a place, clear a zone);
 * checkpoint = the spot you return to after a death (the start of the mission you are in); piece = a small set piece drawn by the generator (a sandbag nest, a pillbox,
 * a trench) with the soldiers who hold it; Pale Regiment = the enemy; Vanguard = the player's side.
 */

/** Biome row ids of the world (biomes.js reads FRONT_BIOMES): 160..179, free of Cinder 150..156 and Low Tide 240..248 (biome ids are one byte). One row per mission. */
export const FR_BIOME = {BEACH: 160, TOWN: 161, BRIDGE: 162, TANKRUN: 163, COMPOUND: 164, CITADEL: 165, JUNGLE: 166, RIG: 167, SILO: 168, AIRBASE: 169, REDOUBT: 170, CONVOY: 171, VIADUCT: 172, STEEL: 173, SHORE: 174, STRIKE: 175, IRONHOLD: 176, LIFELINE: 177, KESTREL: 178, BLACKOUT: 179};

/** The biome rows: name, map colour, music theme, the land biome whose look they borrow (fauna: the world spawns by its own rules, the soldiers come from the generator). */
export const FRONT_BIOMES = [
  {id: FR_BIOME.BEACH, key: "fr_beach", name: "Landing Beach", color: "#d8c690", music: "front", like: "dunes", fauna: [], water: []},
  {id: FR_BIOME.TOWN, key: "fr_town", name: "Harrow Town", color: "#8a7a6a", music: "front", like: "flats", fauna: [], water: []},
  {id: FR_BIOME.BRIDGE, key: "fr_bridge", name: "Greywater Gorge", color: "#6a7a80", music: "front", like: "flats", fauna: [], water: []},
  {id: FR_BIOME.TANKRUN, key: "fr_tankrun", name: "The Tank Run", color: "#8a7a4a", music: "front", like: "flats", fauna: [], water: []},
  {id: FR_BIOME.COMPOUND, key: "fr_compound", name: "Ridgeback Compound", color: "#5a6048", music: "front", like: "flats", fauna: [], water: []},
  {id: FR_BIOME.CITADEL, key: "fr_citadel", name: "The Citadel", color: "#4a4a52", music: "front", like: "flats", fauna: [], water: []},
  {id: FR_BIOME.JUNGLE, key: "fr_jungle", name: "Mossgate Jungle", color: "#3a6a30", music: "front", like: "woods", fauna: [], water: []},
  {id: FR_BIOME.RIG, key: "fr_rig", name: "Brinewatch Bay", color: "#3a5a7a", music: "front", like: "bay", fauna: [], water: []},
  {id: FR_BIOME.REDOUBT, key: "fr_redoubt", name: "The Redoubt", color: "#2a3040", music: "front", like: "flats", fauna: [], water: []},
  {id: FR_BIOME.AIRBASE, key: "fr_airbase", name: "Greystrip Airbase", color: "#7a8490", music: "front", like: "flats", fauna: [], water: []},
  {id: FR_BIOME.SILO, key: "fr_silo", name: "Launch Fields", color: "#9a9a96", music: "front", like: "flats", fauna: [], water: []},
  {id: FR_BIOME.CONVOY, key: "fr_convoy", name: "Dustroad", color: "#c4a870", music: "front", like: "savanna", fauna: [], water: []},
  {id: FR_BIOME.VIADUCT, key: "fr_viaduct", name: "Ironspan Canyon", color: "#8a7a68", music: "front", like: "mesa", fauna: [], water: []},
  {id: FR_BIOME.STEEL, key: "fr_steel", name: "The Steelfields", color: "#6a7058", music: "front", like: "flats", fauna: [], water: []},
  {id: FR_BIOME.SHORE, key: "fr_shore", name: "Longshore Bay", color: "#4a78a0", music: "front", like: "bay", fauna: [], water: []},
  {id: FR_BIOME.STRIKE, key: "fr_strike", name: "Skyhammer Plains", color: "#a89c6a", music: "front", like: "savanna", fauna: [], water: []},
  {id: FR_BIOME.IRONHOLD, key: "fr_ironhold", name: "Ironhold", color: "#505058", music: "front", like: "peaks", fauna: [], water: []},
  {id: FR_BIOME.LIFELINE, key: "fr_lifeline", name: "Stonecamp Hills", color: "#8a7a58", music: "front", like: "savanna", fauna: [], water: []},
  {id: FR_BIOME.KESTREL, key: "fr_kestrel", name: "Kestrel Field", color: "#8a9096", music: "front", like: "flats", fauna: [], water: []},
  {id: FR_BIOME.BLACKOUT, key: "fr_blackout", name: "The Depot at Night", color: "#1e2434", music: "front", like: "flats", fauna: [], water: []},
];

/** The sea's surface (y), the flat inland level (y), and the column's top: ages/kit.js LEGACY_H (the two top layers are bedrock). */
export const SEA_Y = 40, LAND_Y = 44, TOP_Y = 127;
/** Brinewatch Bay (the oil rig): the stretch of the road (x range) that runs over open water, the length (blocks) of the shore's slope at each end, how deep the bay is cut under the land, and the height of the rig's deck and causeway. */
export const RIG = {x0: 2390, x1: 2770, edge: 30, depth: 16};
export const DECK_Y = LAND_Y + 3;
/** Greystrip Airbase's runway: a levelled slate strip along x (x range, z range), eased into the ground over `edge` blocks. Its road bends away: route.js flattens the road to z = 0 there. */
export const RUNWAY = {x0: 3270, x1: 3595, z0: 14, z1: 30, edge: 4};
/** The Greywater Bridge: the flat approach (x range, ground blended level) and the deck's height; the deck is one block thick, resting on pillars down to the river. */
export const BRIDGE = {x0: 700, x1: 800}, BRIDGE_Y = LAND_Y + 3;
/** The corridor's half width (blocks): past it the ground climbs WALL_STEP blocks per block, a cliff nobody walks up. */
export const HALF = 56, WALL_STEP = 3;
/** Where Act I ends (the Citadel's back gate); Act II (the jungle outpost and on) continues east from it. */
export const ACT_ONE_END = 1900;
/** Where Act II ends (the Redoubt's keep); Act III (the convoy road and on, act3.js) continues east from it. */
export const ACT_TWO_END = 3800;
/** Where Act III ends (Ironhold's flag); Act IV (the prison camp and on, act4.js) continues east from it. */
export const ACT_THREE_END = 6450;
/** The last x of the campaign, and the sea's far edge west of the start (a cliff stands there). Hard limit: the site must fit one 8192 block grid cell of the shared world (site.js), 7900 at most. */
export const END_X = 7780, SEA_X = -150;

/** Where you arrive when you did not come through a book: in the shallows behind the landing craft, facing east. */
export const START = {spawn: [14.5, SEA_Y + 3, 0.5], yaw: -Math.PI / 2};

/**
 * The Age row (the shape ages/catalog.js uses). `front` routes the terrain to this world's own generator (ages/terrainAge.js). Its look is a flat grey morning with
 * smoke: the day does not run (rate 0), so every mission is lit the same.
 */
export const FRONT_AGE = {
  id: "front", name: "The Front", front: true, cover: "#4a5240", trim: "#c8b070", music: "front", fauna: [],
  look: {time: 0.34, rate: 0, zenith: [0.45, 0.5, 0.56], horizon: [0.72, 0.72, 0.7], mix: 0.9, fog: 0.9, mist: 0.4, sunTilt: 0.5, light: [0.95, 0.92, 0.9]},
  blurb: "A war on one long road: land on the beach, take the town, cross the gorge, drive a tank through the guns, break the compound and storm the Citadel.",
  pages: [
    "The Pale Regiment holds the whole coast road. Nobody has taken it from the sea before.",
    "Go in with the Vanguard: land on the beach, push east and do not stop. Every mission ends at a safe line where you can rest.",
  ],
  spawn: START.spawn, yaw: START.yaw, view: {pos: [30, SEA_Y + 14, 40], at: [60, SEA_Y + 3, 0], sway: 2}, notes: [], onward: "home",
};

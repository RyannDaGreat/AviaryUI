/**
 * Water kinds by place. waters/seas.js holds the table of kinds (colour, clarity, swell, drink); this file decides which kind a body of water is.
 *
 * The answer comes from cheap facts, never from storage: the climate and the region's biome (a per-area lookup, one per 4 x 4 blocks of a mesh job), the height
 * of the surface, whether the sky is open over it, how fast it flows, how big the body is, and how open the water around is (a lake or the sea).
 *
 *   in a cave or under a roof           Cave Pool
 *   near a sick patch (plague/blight)   Tainted Water
 *   a big open body at sea level        the sea basin's own look (seas.js: open, lagoon, grey, kelp, deep, milk, tea), swamp water off a bog
 *   fast water                          River Water
 *   a small body on a rocky shore       Tide Pool
 *   high in the mountains               Spring Water, or Glacial Melt where it is cold
 *   everything else by the region       swamp, murky pond, pond, lake, oasis, hot spring, glacial melt, spring
 *
 * Other worlds (an Age, a cube world) have one fixed kind each (AGE_KIND).
 *
 * Plain data and pure functions (no DOM, no three.js) except `waterAreaAt`, which reads the terrain.
 */
import {BIOME} from "../biomes.js";
import {SEA as SEA_LEVEL} from "../constants.js";
import {hash3, rand01} from "../noise.js";
import {parseAgeSeed} from "../ages/catalog.js";
import {hasTidePools} from "../nature/shore.js";
import {patchesNear} from "../plague/blightrules.js";
import {SEA, SEAS, seaIdAt, potable} from "./seas.js";

/** A surface within this many blocks of the sea level is the sea's surface (the sea fills to SEA_LEVEL; waves and tides never move the water blocks themselves). */
const SEA_SURFACE_SLACK = 1;
/** A body whose measure (mesher.js waterLayer: 0 a trough .. 1 the middle is 9 or more blocks from shore) is at least this is a big body; below it a pond. */
const BIG_BODY = 1;
/** Water with at least this share of the compass rays running over water for 30 and 60 blocks is open sea (nature/shore.js OPEN_FETCH); with less, the water is enclosed: a lake. */
const OPEN_WATER_FETCH = 0.12;
/** Flow speed (mesher.js: the surface drops this many blocks per block; spreading water on flat ground is 0.11) from which water counts as a river. */
export const RIVER_SPEED = 0.2;
/** Heights above the sea level from which a still water is a mountain water. */
const ALPINE_ABOVE = 20;
/** Bodies smaller than this measure are ponds, bigger ones lakes (in the plain regions). */
const POND_MEASURE = 0.5;
/** Share of the plain ponds that are murky, share of the savanna and warm wet waters that are, and share of desert pools that are hot springs. */
const MURKY_SHARE = 0.3, WARM_MURKY_SHARE = 0.6, HOT_SPRING_SHARE = 0.5;
/** Climate (terrain.js fields, about -0.5 .. 0.5): below this temp a water is glacial in a cold biome; above WARM_ABOVE with humidity over WET_ABOVE a still water is swamp-like. */
const COLD_BELOW = -0.25, WARM_ABOVE = 0.14, WET_ABOVE = 0.12;
/** How far (blocks) from the edge of a sick patch (plague/blightrules.js: heart radius MAX_RADIUS) water is tainted, and the world cell the pond roll is shared over (blocks). */
const TAINT_REACH = 40, ROLL_CELL = 24, ROLL_SALT = 9411;

/** The one kind of each other world's water, by Age or cube world id (seed "age:<id>:<base>"). Worlds not listed keep the classic open sea. */
export const AGE_KIND = {
  lowtide: SEA.brine, saltcellar: SEA.brine, tide: SEA.brine, garden: SEA.lake, glow: SEA.glow, gloam: SEA.glow, titan: SEA.amber,
  amateria: SEA.spring, mirrormere: SEA.spring, kettle: SEA.tea, hushbell: SEA.glacial, kilnglass: SEA.hotspring,
};

/**
 * Pure function. The kind of an other world's water from its seed string, or null for a home world seed.
 *
 * @param {string|number} seed
 * @returns {number|null} index into SEAS
 * @example fixedKindOfSeed("age:lowtide:penguin") === SEA.brine // true
 * @example fixedKindOfSeed("age:moon:penguin") // SEA.open (a world not in the table keeps the classic water)
 * @example fixedKindOfSeed("penguin") // null
 */
export function fixedKindOfSeed(seed) {
  const age = parseAgeSeed(seed);
  return age ? AGE_KIND[age[0]] ?? SEA.open : null;
}

/**
 * Pure function. The kind of a water from the facts about the place and the body.
 *
 * @param {{fixed?: number, sea: number, biome: number, temp: number, humid: number, roll: number, fetch: number, rocky: boolean, taint: boolean}|null} area - what the 4 x 4 block area says (waterAreaAt); null: no area (an assembly): the classic look, a pond when small
 * @param {{y: number, measure: number, speed: number, covered: boolean}} body - y: world height of the surface; measure: 0 (trough) .. 1 (big body); speed: flow of the surface; covered: no open sky above it
 * @returns {number} index into SEAS
 *
 * @example pickWaterKind({sea: 0, biome: BIOME.FLATS, temp: 0, humid: 0, roll: 0.9, fetch: 0.8, rocky: false, taint: false}, {y: 32, measure: 1, speed: 0, covered: false}) // SEA.open (the sea)
 * @example pickWaterKind({sea: 0, biome: BIOME.BOG, temp: 0, humid: 0.3, roll: 0.5, fetch: 0, rocky: false, taint: false}, {y: 32, measure: 0.4, speed: 0, covered: false}) // SEA.swamp
 * @example pickWaterKind({sea: 0, biome: BIOME.PEAKS, temp: -0.4, humid: 0, roll: 0.5, fetch: 0, rocky: false, taint: false}, {y: 80, measure: 0.8, speed: 0, covered: false}) // SEA.spring
 * @example pickWaterKind({sea: 0, biome: BIOME.WOODS, temp: 0, humid: 0, roll: 0.9, fetch: 0, rocky: false, taint: false}, {y: 50, measure: 0.2, speed: 0.5, covered: false}) // SEA.river
 * @example pickWaterKind({sea: 0, biome: BIOME.WOODS, temp: 0, humid: 0, roll: 0.9, fetch: 0, rocky: false, taint: false}, {y: 20, measure: 0.4, speed: 0, covered: true}) // SEA.cave
 */
export function pickWaterKind(area, body) {
  if (area?.fixed !== undefined) return area.fixed;
  if (body.covered) return SEA.cave;
  if (!area) return body.measure < POND_MEASURE ? SEA.pond : SEA.lake;
  const atSea = Math.abs(body.y - SEA_LEVEL) <= SEA_SURFACE_SLACK, big = body.measure >= BIG_BODY;
  if (atSea && big && area.fetch >= OPEN_WATER_FETCH) return area.biome === BIOME.BOG ? SEA.swamp : area.sea; // the sea off a bog is swamp water too: the bog's rivers and rot colour the whole bay
  if (area.taint) return SEA.tainted;
  if (body.speed >= RIVER_SPEED) return SEA.river;
  if (atSea && area.fetch >= OPEN_WATER_FETCH && area.rocky) return SEA.tidepool; // a tide pool needs the open sea beside it: a lake in steep rock is no tide pool
  if (body.y > SEA_LEVEL + ALPINE_ABOVE) return area.temp < COLD_BELOW || area.biome === BIOME.FROST ? SEA.glacial : SEA.spring;
  return regionKind(area, body.measure);
}

/**
 * Pure function. The kind of a still fresh water by its region (biome and climate), for a water that is not sea, cave, river or alpine.
 *
 * @example regionKind({biome: BIOME.OASIS, temp: 0.3, humid: 0, roll: 0.5}, 0.2) // SEA.oasis
 * @example regionKind({biome: BIOME.FROST, temp: -0.4, humid: 0, roll: 0.5}, 0.2) // SEA.glacial
 * @example regionKind({biome: BIOME.DUNES, temp: 0.4, humid: 0, roll: 0.1}, 0.2) // SEA.hotspring
 */
export function regionKind({biome, temp, humid, roll}, measure) {
  switch (biome) {
    case BIOME.BOG: return SEA.swamp;
    case BIOME.HOLLOW: return SEA.murky;
    case BIOME.OASIS: return SEA.oasis;
    case BIOME.FROST: return SEA.glacial;
    case BIOME.PEAKS: case BIOME.NEEDLE: return SEA.spring;
    case BIOME.SINKHOLE: return SEA.pond;
    case BIOME.DUNES: case BIOME.MESA: return roll < HOT_SPRING_SHARE ? SEA.hotspring : SEA.pond;
    case BIOME.SAVANNA: return roll < WARM_MURKY_SHARE ? SEA.murky : SEA.pond;
    default: break;
  }
  if (temp > WARM_ABOVE && humid > WET_ABOVE) return roll < WARM_MURKY_SHARE ? SEA.murky : SEA.pond;
  if (temp < COLD_BELOW) return SEA.spring;
  if (measure >= POND_MEASURE) return SEA.lake;
  return roll < MURKY_SHARE ? SEA.murky : SEA.pond;
}

/**
 * Query. What the area around a point says about its water, or an area with one fixed kind for another world. Cheap: a region lookup, a climate lookup and the
 * sea basin; the fetch and the shore class are measured the first time something reads them (an 8-block cell cache in the terrain).
 *
 * @param {object} terrain - terrain.js generator (regionAt, climateAt, openFetchAt, shoreClassAt, seed)
 * @param {number} x @param {number} z - world position
 * @returns {{sea: number, biome: number, temp: number, humid: number, roll: number, fetch: number, rocky: boolean, taint: boolean}} (fetch and rocky are read on demand)
 * @example waterAreaAt(createTerrain(7), 0, 0).sea // an index into SEAS
 */
export function waterAreaAt(terrain, x, z) {
  const {temp, humid} = terrain.climateAt(x, z);
  const area = {
    sea: seaIdAt(terrain.seed, terrain.climateAt, x, z), biome: terrain.regionAt(x, z).biome, temp, humid,
    roll: rand01(hash3(terrain.seed, Math.floor(x / ROLL_CELL), Math.floor(z / ROLL_CELL), ROLL_SALT)),
    taint: patchesNear(terrain.seed, x, z, TAINT_REACH).length > 0,
  };
  Object.defineProperty(area, "fetch", {get: () => terrain.openFetchAt(x, z), enumerable: true});
  Object.defineProperty(area, "rocky", {get: () => hasTidePools(terrain.shoreClassAt(x, z)), enumerable: true});
  return area;
}

/**
 * Pure function. What happens when you drink a kind of water as it is.
 *
 * @param {number} style - index into SEAS
 * @returns {{safe: boolean, boilFixes: boolean, line: string}} safe: no harm; boilFixes: boiling or filtering makes it safe (the look-at line says so)
 * @example drinkVerdict(SEA.spring).safe // true
 * @example drinkVerdict(SEA.swamp).boilFixes // true
 * @example drinkVerdict(SEA.open).line // "Salt water. Do not drink it: it makes you sicker."
 * @example drinkVerdict(SEA.tainted).line // "Do not drink this: it would make you sick, and boiling does not help."
 */
export function drinkVerdict(style) {
  const s = SEAS[style];
  if (potable(style)) return {safe: true, boilFixes: false, line: "You can drink this."};
  if (s.drink === "boil") return {safe: false, boilFixes: true, line: "Do not drink this raw: it makes you sick. Boil it or filter it first."};
  return {safe: false, boilFixes: false, line: s.drink === "salt" ? "Salt water. Do not drink it: it makes you sicker." : "Do not drink this: it would make you sick, and boiling does not help."};
}

/** How far (blocks) the camera looks around to tell a big water from a small one, and up to find the surface and a roof. Both only decide a look, so they are short. */
const VIEW_PROBE = 9, VIEW_UP = 64;
/** The body measure a camera in water guesses: all four probes wet = a big body; otherwise a small one. */
const VIEW_BIG = 1, VIEW_SMALL = 0.3;

/**
 * Query. The kind of water the camera is in (for the underwater fog), by the same rules as the mesher with what a camera can see cheaply: the surface above it, a roof
 * over that, and whether water lies all around. A guess of the body's size and no flow: the fog only needs the kind.
 *
 * @param {object} terrain - terrain.js generator, or any terrain object
 * @param {(x: number, y: number, z: number) => boolean} isWater @param {(x: number, y: number, z: number) => boolean} isOpaque - block tests (integers)
 * @param {number} x @param {number} y @param {number} z - camera position
 * @returns {number} index into SEAS
 * @example viewWaterKind({seed: "age:lowtide:s"}, () => true, () => false, 0, 10, 0) === SEA.brine // true
 */
export function viewWaterKind(terrain, isWater, isOpaque, x, y, z) {
  const fixed = fixedKindOfSeed(terrain.seed);
  if (fixed !== null) return fixed;
  if (!terrain.climateAt) return SEA.open;
  const bx = Math.floor(x), bz = Math.floor(z);
  let top = Math.floor(y);
  for (let n = 0; n < VIEW_UP && isWater(bx, top + 1, bz); n++) top++;
  let covered = false;
  for (let n = 1; n <= VIEW_UP && !covered; n++) covered = isOpaque(bx, top + n, bz);
  const probes = [[VIEW_PROBE, 0], [-VIEW_PROBE, 0], [0, VIEW_PROBE], [0, -VIEW_PROBE]];
  const area = waterAreaAt(terrain, x, z);
  // water all around, or water that is open to the sea (a coast has land within the probes but still is the sea): a big body
  const measure = probes.every(([dx, dz]) => isWater(bx + dx, top, bz + dz)) || area.fetch >= OPEN_WATER_FETCH ? VIEW_BIG : VIEW_SMALL;
  return pickWaterKind(area, {y: top, measure, speed: 0, covered});
}

/**
 * Terrain object of the Cinderlands: ages/terrainAge.js hands the seed "age:cinder:<base seed>" here. It wraps the generator (gen.js) in the small API the rest of
 * the game uses (columns, surface height, region and biome lookups). No far land: under a roof the loaded columns are all there is to see (lod/index.js draws
 * nothing for a terrain with neither `lodSample` nor `lodPoint`). Runs in the world workers and on the main thread: no DOM, no three.js.
 */
import {seedToInt} from "../../noise.js";
import {cinderGenerator} from "./gen.js";
import {CINDER_AGE, CINDER_BIOMES} from "./age.js";

/** Region id of the world (the finds code uses `id & 255`; the Ages take 1000 and up, Low Tide 1100). */
const REGION_ID = 1130;
/** Nominal region size in blocks (the atlas shows it as a number): one placement cell of fields.js. */
const REGION_SIZE = 520;
/** Biome row by id, for region names. */
const BIOME_BY_ID = new Map(CINDER_BIOMES.map(b => [b.id, b]));

/**
 * Query. Terrain of a Cinderlands seed.
 *
 * @param {string} seedString - "age:cinder:<base seed>"
 * @param {string} base - the base seed
 * @returns {object} terrain API: seed, age, cinder, generateColumn(cx, cz), surfaceY, biomeAt, regionAt, regionName, profile, region, islandAt, regions
 */
export function createCinderTerrain(seedString, base) {
  const gen = cinderGenerator(seedToInt(base));
  const regionOf = biome => ({id: REGION_ID + biome, biome, size: REGION_SIZE, tier: 0});
  return {
    seed: seedString, age: CINDER_AGE, cinder: gen,
    generateColumn: (cx, cz) => gen.column(cx, cz),
    surfaceY: (x, z) => gen.surfaceY(x, z),
    biomeAt: (x, z) => gen.biomeAt(x, z),
    regionAt: (x, z) => ({region: regionOf(gen.biomeAt(x, z))}),
    regionName: (r, z) => BIOME_BY_ID.get(typeof r === "object" ? r.biome : gen.biomeAt(r, z))?.name ?? CINDER_AGE.name, // atlas.js passes the region row, others (x, z)
    profile: (x, z) => ({h: gen.surfaceY(x, z), biome: gen.biomeAt(x, z)}),
    region: () => 0, // cave region flags (the cave effects read them): none here
    islandAt: () => null,
    regions: {regionsIn: () => [], shapeAt: () => null}, // the structure planners ask for region anchors: none here
  };
}

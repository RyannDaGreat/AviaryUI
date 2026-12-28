/**
 * Terrain object of Low Tide: ages/terrainAge.js hands the seed "age:lowtide:<base seed>" here. It wraps the generator (gen.js) in the small
 * API the rest of the game uses (columns, surface height, region and biome lookups) plus `lodPoint` for the far land (lod/sample.js), so
 * the drained sea floor and the far mountains show past the loaded columns. Runs in the world workers, the far-land worker and on the
 * main thread: no DOM, no three.js.
 */
import {seedToInt} from "../../noise.js";
import {lowTideGenerator} from "./gen.js";
import {LOWTIDE_AGE, LOWTIDE_BIOMES} from "./age.js";

/** Region id of Low Tide (the finds code uses `id & 255`; the Ages take 1000 and up, ages/terrainAge.js). */
const REGION_ID = 1100;
/** Nominal region size in blocks (the atlas shows it as a number): one island cell. */
const REGION_SIZE = 720;
/** Biome row by id, for region names. */
const BIOME_BY_ID = new Map(LOWTIDE_BIOMES.map(b => [b.id, b]));

/**
 * Query. Terrain of a Low Tide seed.
 *
 * @param {string} seedString - "age:lowtide:<base seed>"
 * @param {string} base - the base seed
 * @returns {object} terrain API: seed, age, generateColumn(cx, cz, extras), surfaceY, biomeAt, regionAt, regionName, profile, region, islandAt, regions, lodPoint, lowtide
 */
export function createLowTideTerrain(seedString, base) {
  const gen = lowTideGenerator(seedToInt(base));
  const regionOf = biome => ({id: REGION_ID + biome, biome, size: REGION_SIZE, tier: 0});
  return {
    seed: seedString, age: LOWTIDE_AGE, lowtide: gen,
    generateColumn: (cx, cz, extras) => gen.column(cx, cz, extras),
    surfaceY: (x, z) => gen.surfaceY(x, z),
    biomeAt: (x, z) => gen.biomeAt(x, z),
    regionAt: (x, z) => ({region: regionOf(gen.biomeAt(x, z))}),
    regionName: (r, z) => BIOME_BY_ID.get(typeof r === "object" ? r.biome : gen.biomeAt(r, z))?.name ?? LOWTIDE_AGE.name, // atlas.js passes the region row, others (x, z)
    profile: (x, z) => ({h: gen.surfaceY(x, z), biome: gen.biomeAt(x, z)}),
    region: () => 0, // cave region flags (the cave effects read them): none here
    islandAt: () => null,
    regions: {regionsIn: () => [], shapeAt: () => null}, // the structure planners ask for region anchors: none here
    lodPoint: (x, z, palette) => gen.lodPoint(x, z, palette),
  };
}

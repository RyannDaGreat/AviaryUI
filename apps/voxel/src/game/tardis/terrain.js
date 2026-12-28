/**
 * Terrain object of the inside of the Tardis: wraps the generator (gen.js) in the small API the rest of the game uses for any world (columns, surface height, region and biome lookups).
 * Runs in the world workers and on the main thread, so it imports no DOM or three.js code. ages/terrainAge.js hands every "age:tardis:<base>" seed here.
 */
import {seedToInt} from "../noise.js";
import {tardisGenerator} from "./gen.js";
import {TARDIS_BIOME} from "./catalog.js";

/** Region id of the inside (the finds code uses `id & 255`) and its nominal size in blocks (the atlas shows it as a number). */
const REGION_ID = 1121, REGION_SIZE = 128;

/**
 * Query. Terrain generator for the inside of the Tardis.
 *
 * @param {string} seedString - "age:tardis:<base seed>"
 * @param {object} age - the catalog row
 * @param {string} base - the home world's seed
 * @returns {object} terrain API (the same shape as liminal/terrain.js)
 */
export function createTardisTerrain(seedString, age, base) {
  const gen = tardisGenerator(seedToInt(base)), region = {id: REGION_ID, biome: TARDIS_BIOME, size: REGION_SIZE, tier: 0};
  return {
    seed: seedString, age,
    generateColumn: (cx, cz) => { const col = gen.column(cx, cz); col.biomes.fill(TARDIS_BIOME); return col; },
    surfaceY: (x, z) => gen.surfaceY(x, z),
    biomeAt: () => TARDIS_BIOME,
    regionAt: () => ({region}),
    regionName: () => age.name,
    profile: (x, z) => ({h: gen.surfaceY(x, z), biome: TARDIS_BIOME}),
    region: () => 0, // cave region flags (the cave effects read them): none here
    islandAt: () => null,
    regions: {regionsIn: () => [], shapeAt: () => null}, // the structure planners ask for region anchors: none here
  };
}

/**
 * Terrain object of Amateria: ages/terrainAge.js hands the seed "age:amateria:<base seed>" here. It wraps the generator (gen.js) in the small API the
 * rest of the game uses (columns, surface height, region and biome lookups). No far land: the sea fades into the fog. Runs in the world workers and on
 * the main thread: no DOM, no three.js.
 */
import {seedToInt} from "../../noise.js";
import {amateriaGenerator} from "./gen.js";
import {AMATERIA_AGE, AM_BIOME} from "./age.js";

/** Region id of the world (the finds code uses `id & 255`; the Ages take 1000 and up, Low Tide 1100, the Cinderlands 1130). */
const REGION_ID = 1160;
/** Nominal region size in blocks (the atlas shows it as a number). */
const REGION_SIZE = 520;

/**
 * Query. Terrain of an Amateria seed.
 *
 * @param {string} seedString - "age:amateria:<base seed>"
 * @param {string} base - the base seed
 * @returns {object} terrain API: seed, age, amateria, generateColumn(cx, cz), surfaceY, biomeAt, regionAt, regionName, profile, region, islandAt, regions
 */
export function createAmateriaTerrain(seedString, base) {
  const gen = amateriaGenerator(seedToInt(base));
  const region = {id: REGION_ID, biome: AM_BIOME, size: REGION_SIZE, tier: 0};
  return {
    seed: seedString, age: AMATERIA_AGE, amateria: gen,
    generateColumn: (cx, cz) => gen.column(cx, cz),
    surfaceY: (x, z) => gen.surfaceY(x, z),
    biomeAt: () => AM_BIOME,
    regionAt: () => ({region}),
    regionName: () => AMATERIA_AGE.name,
    profile: (x, z) => ({h: gen.surfaceY(x, z), biome: AM_BIOME}),
    region: () => 0, // cave region flags (the cave effects read them): none here
    islandAt: () => null,
    regions: {regionsIn: () => [], shapeAt: () => null}, // the structure planners ask for region anchors: none here
  };
}

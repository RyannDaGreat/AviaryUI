/**
 * Terrain object of the Front: ages/terrainAge.js hands the seed "age:front:<base seed>" here. It wraps the generator (gen.js) in the small API the rest of the game uses
 * (columns, surface height, region and biome lookups). No far land: the corridor is shut in by cliffs and the loaded columns are all there is to see (lod/index.js draws
 * nothing for a terrain with neither `lodSample` nor `lodPoint`). Runs in the world workers and on the main thread: no DOM, no three.js.
 */
import {seedToInt} from "../noise.js";
import {frontGenerator} from "./gen.js";
import {FRONT_AGE, FRONT_BIOMES} from "./age.js";
import {MISSIONS, missionIndexAt} from "./route.js";

/** Region id of the world (the finds code uses `id & 255`; the Ages take 1000 and up, Low Tide 1100, the Cinderlands 1130). */
const REGION_ID = 1160;
/** Biome row by id, for region names. */
const BIOME_BY_ID = new Map(FRONT_BIOMES.map(b => [b.id, b]));

/**
 * Query. Terrain of a Front seed.
 *
 * @param {string} seedString - "age:front:<base seed>"
 * @param {string} base - the base seed
 * @returns {object} terrain API: seed, age, front, generateColumn(cx, cz), surfaceY, biomeAt, regionAt, regionName, profile, region, islandAt, regions
 */
export function createFrontTerrain(seedString, base) {
  const gen = frontGenerator(seedToInt(base));
  const regionOf = biome => ({id: REGION_ID + biome, biome, size: MISSIONS[1].x1 - MISSIONS[1].x0, tier: 0});
  return {
    seed: seedString, age: FRONT_AGE, front: gen, frontMission: x => missionIndexAt(x), // frontMission: the mission of a world x (the home world's Front site has the same call)
    generateColumn: (cx, cz) => gen.column(cx, cz),
    surfaceY: (x, z) => gen.surfaceY(x, z),
    biomeAt: (x, z) => gen.biomeAt(x, z),
    regionAt: (x, z) => ({region: regionOf(gen.biomeAt(x, z))}),
    regionName: (r, z) => BIOME_BY_ID.get(typeof r === "object" ? r.biome : gen.biomeAt(r, z))?.name ?? FRONT_AGE.name, // atlas.js passes the region row, others (x, z)
    profile: (x, z) => ({h: gen.surfaceY(x, z), biome: gen.biomeAt(x, z), mission: MISSIONS[missionIndexAt(x)].id}),
    region: () => 0, // cave region flags (the cave effects read them): none here
    islandAt: () => null,
    regions: {regionsIn: () => [], shapeAt: () => null}, // the structure planners ask for region anchors: none here
  };
}

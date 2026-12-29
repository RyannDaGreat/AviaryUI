/**
 * Terrain object of an Age world. `createTerrain` (terrain.js) hands every seed string of the form "age:<id>:<base>" to
 * `createAgeTerrain`, which wraps the Age's own generator in the small API the rest of the game uses (columns, surface height,
 * region and biome lookups). It runs in the world workers and on the main thread, so it imports no DOM or three.js code.
 */
import {ERA_OLD} from "../world/era.js";
import {AGES, ageById, ageIndex, parseAgeSeed} from "./catalog.js";
import {AGE_BIOME_BASE} from "../biomes.js";
import {seedToInt} from "../noise.js";
import {kettleGenerator} from "./gen/kettle.js";
import {PLACE_GENERATORS} from "./gen/index.js";
import {boughGenerator} from "./gen/bough.js";
import {noonGenerator} from "./gen/noonwatch.js";
import {createLiminalTerrain} from "../liminal/terrain.js";
import {createTardisTerrain} from "../tardis/terrain.js";
import {createLowTideTerrain} from "../worlds/lowtide/terrain.js";
import {createCinderTerrain} from "../worlds/cinder/terrain.js";
import {createAmateriaTerrain} from "../worlds/amateria/terrain.js";
import {createFrontTerrain} from "../front/terrain.js";
import {createFrontierTerrain} from "../frontier/world/terrain.js";
import {createCubeTerrain} from "../space/terrain.js";
import {stampColumn, ageViable, ageGround} from "../vignettes/worlds.js"; // the postcard rack (vignettes/worlds.js)
import {stationGenerator} from "../space/orbital.js";

/** Generator factories of the Ages (PLACE_GENERATORS: the seven later ones, gen/index.js); a belt station Age uses the station generator. */
const FULL_GENERATORS = {kettle: kettleGenerator, bough: boughGenerator, noonwatch: noonGenerator, ...PLACE_GENERATORS};

/** Region id offset: Age regions get ids from here up (the finds code uses `id & 255`). */
const AGE_REGION_BASE = 1000;
/** Nominal region size in blocks (the atlas shows it as a number). */
const AGE_REGION_SIZE = 400;

/**
 * Query. Terrain generator for an Age seed.
 *
 * @param {string} seedString - "age:<id>:<base seed>"
 * @returns {object} terrain API: seed, age, generateColumn(cx, cz), surfaceY, biomeAt, regionAt, regionName, region (flags, always 0), profile, islandAt
 */
export function createAgeTerrain(seedString, era = ERA_OLD) {
  const [id, base] = parseAgeSeed(seedString);
  const age = ageById(id);
  if (!age) throw new Error(`unknown Age "${id}" in seed ${seedString}`);
  if (age.liminal) return createLiminalTerrain(seedString, age, base, era); // the Yellow Rooms (liminal/terrain.js)
  if (age.tardis) return createTardisTerrain(seedString, age, base); // the inside of the Tardis (tardis/terrain.js)
  if (age.lowtide) return createLowTideTerrain(seedString, base); // Low Tide's own generator (worlds/lowtide/terrain.js)
  if (age.front) return createFrontTerrain(seedString, base); // the Front's own generator (front/terrain.js)
  if (age.frontier) return createFrontierTerrain(seedString); // the Frontier demo: towns of a pre-simulated economy (frontier/world/terrain.js)
  if (age.cinder) return createCinderTerrain(seedString, base); // the Cinderlands' own generator (worlds/cinder/terrain.js)
  if (age.amateria) return createAmateriaTerrain(seedString, base); // Amateria's own generator (worlds/amateria/terrain.js)
  if (age.cube) return Object.assign(createCubeTerrain(seedString, id, base), {age}); // a cube world of the belt (space/terrain.js); the same object, its methods read its `chart`
  const index = ageIndex(id);
  const biome = age.biome ?? AGE_BIOME_BASE + index; // a belt Age (space/ages.js) brings its own biome row and generator
  const make = FULL_GENERATORS[id] ?? (age.station ? stationGenerator : null);
  if (!make) throw new Error(`Age "${id}" has no generator`);
  const gen = make(seedToInt(base));
  const region = {id: AGE_REGION_BASE + index, biome, size: AGE_REGION_SIZE, tier: 0};
  const detailSeed = seedToInt(base), rackGround = FULL_GENERATORS[id] ? ageGround(gen) : null, rackViable = rackGround && ageViable(rackGround); // a belt station has no ground for a rack
  return {
    seed: seedString, age,
    generateColumn: (cx, cz) => { const col = gen.column(cx, cz); col.biomes.fill(biome); if (rackViable) stampColumn("age", detailSeed, col, cx, cz, rackGround.top, rackViable); return col; }, // every cell holds the Age's biome id (the HUD and atlas read it)
    surfaceY: (x, z) => gen.surfaceY(x, z),
    biomeAt: () => biome,
    regionAt: () => ({region}),
    regionName: () => age.name,
    profile: (x, z) => ({h: gen.surfaceY(x, z), biome}),
    region: () => 0, // cave region flags (the cave effects read them): an Age has none
    islandAt: () => null,
    regions: {regionsIn: () => [], shapeAt: () => null}, // the structure planners ask for region anchors: an Age has none
  };
}

export {AGES};

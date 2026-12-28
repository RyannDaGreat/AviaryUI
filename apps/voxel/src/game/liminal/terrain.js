/**
 * Terrain object of the Yellow Rooms: wraps the generator (gen.js) in the small API the rest of the game uses for any world (columns,
 * surface height, region and biome lookups). Runs in the world workers and on the main thread, so it imports no DOM or three.js code.
 * ages/terrainAge.js hands every "age:yellowrooms:<base>" seed here.
 */
import {seedToInt} from "../noise.js";
import {yellowRoomsGenerator} from "./gen.js";
import {LIMINAL_BIOME} from "./catalog.js";
import {levelById} from "./levels/registry.js";
import {withVariety} from "./variety.js";
import {ERA_OLD, ERA_BACKROOMS, atLeast} from "../world/era.js";

/** Region id of the level (the finds code uses `id & 255`) and its nominal size in blocks (the atlas shows it as a number). */
const REGION_ID = 1120, REGION_SIZE = 4096;

/**
 * Query. Terrain generator for the Yellow Rooms.
 *
 * @param {string} seedString - "age:yellowrooms:<base seed>"
 * @param {object} age - the catalog row
 * @param {string} base - the home world's seed
 * @param {number} [era] - the world era (world/era.js): from ERA_BACKROOMS on the level is wrapped by liminal/variety.js
 * @returns {object} terrain API: seed, age, flipAt, generateColumn, surfaceY, biomeAt, regionAt, regionName, region, profile, islandAt, regions, liminal
 */
export function createLiminalTerrain(seedString, age, base, era = ERA_OLD) {
  const level = age.level ? levelById(age.id) : null, plain = level ? level.generator(seedToInt(base)) : yellowRoomsGenerator(seedToInt(base)), gen = atLeast({era}, ERA_BACKROOMS) ? withVariety(age.id, plain, seedToInt(base)) : plain, region = {id: REGION_ID, biome: LIMINAL_BIOME, size: REGION_SIZE, tier: 0};
  return {
    seed: seedString, age, liminal: gen,
    flipAt: gen.flipAt, // a room of flipped gravity (gravity/flip.js): the generator's own, if the level has any
    generateColumn: (cx, cz) => { const col = gen.column(cx, cz); col.biomes.fill(LIMINAL_BIOME); return col; },
    surfaceY: (x, z) => gen.surfaceY(x, z),
    biomeAt: () => LIMINAL_BIOME,
    regionAt: () => ({region}),
    regionName: () => age.name,
    profile: (x, z) => ({h: gen.surfaceY(x, z), biome: LIMINAL_BIOME}),
    region: () => 0, // cave region flags (the cave effects read them): none here
    islandAt: () => null,
    regions: {regionsIn: () => [], shapeAt: () => null}, // the structure planners ask for region anchors: none here
  };
}

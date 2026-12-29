/**
 * The terrain side of the insides of the Tardises (site.js): `withInteriors(terrain)` wraps the terrain of ANY world (the home world and every Age: terrain.js `createTerrain`), so that
 * every column in the reserved far region is the plan of the interior that belongs there (gen.js) instead of land. Runs in the world workers and on the main thread, so it imports no DOM or
 * three.js code. Nothing is stored: a column is a pure function of its place, so the inside is "built" the first time anyone (or a pin, world.js) loads it, costs nothing before, and what
 * players change in it (furniture, the console's switches) is saved in the world's edits like any other block.
 *
 * The region has no land, no structures, no creatures of its own (biome 233 has no fauna) and, being roofed, no weather. Its deep band (under y 0) is solid white wall, so nothing hollow lies below.
 */
import {CS} from "../constants.js";
import {tardisGenerator, B} from "./gen.js";
import {TARDIS_BIOME} from "./catalog.js";
import {interiorAt, originOf, columnInRegion} from "./site.js";
import {FLOOR} from "./plan.js";

/** The generator of the plan (made once per thread). */
let plan = null;

/**
 * Query. The column of the plan at a world column of the region (the plan's local column of the interior that owns it). Blank air outside the plan's footprint.
 *
 * @param {number} cx @param {number} cz - world column, in the region
 * @returns {{blocks: Uint16Array, surf: Int32Array, biomes: Uint8Array, spawns: object[]}}
 */
export function interiorColumn(cx, cz) {
  plan ??= tardisGenerator(0);
  const o = originOf(interiorAt(cx * CS, cz * CS)), col = plan.column(cx - o.x / CS, cz - o.z / CS);
  col.biomes.fill(TARDIS_BIOME);
  return col;
}

/**
 * Query. A deep slab of the region: solid white wall all through (nothing hollow under an interior).
 *
 * @param {number} y0 @param {number} y1 - the slab's rows, y0 <= y < y1
 * @returns {{blocks: Uint16Array, spawns: object[]}} index ((y - y0) * CS + z) * CS + x
 */
export function interiorDeep(y0, y1) {
  return {blocks: new Uint16Array(CS * CS * (y1 - y0)).fill(B("lab_panel_white")), spawns: []};
}

/**
 * Query. The terrain of a world with the interiors in it: the same object with the column generators (surface and deep), the ground height, the biome and the profile answering for the region.
 * The wrapped terrain stays the prototype, so every other call (its getters included) is the terrain's own.
 *
 * @param {object} terrain - from createTerrain
 * @returns {object}
 */
export function withInteriors(terrain) {
  const inRegion = (x, z) => interiorAt(Math.floor(x), Math.floor(z)) >= 0;
  let neutral = null; // the climate numbers of the world's own middle column: the weather reads humid/season/etc. from the profile of the column the player stands in (its biome stays the middle column's, which the weather knows), and a profile without them gives it NaN (a frozen frame)
  const profileInRegion = () => neutral ??= {...terrain.profile(0, 0), h: FLOOR};
  const own = {
    generateColumn: {value: (cx, cz, extras, onProgress) => columnInRegion(cx, cz) ? interiorColumn(cx, cz) : terrain.generateColumn(cx, cz, extras, onProgress)},
    surfaceY: {value: (x, z) => inRegion(x, z) ? FLOOR : terrain.surfaceY(x, z)},
    biomeAt: {value: (x, z) => inRegion(x, z) ? TARDIS_BIOME : terrain.biomeAt(x, z)},
    profile: {value: (x, z) => inRegion(x, z) ? profileInRegion() : terrain.profile(x, z)},
  };
  if (terrain.generateDeep) own.generateDeep = {value: (cx, cz, y0, y1, extras) => columnInRegion(cx, cz) ? interiorDeep(y0, y1) : terrain.generateDeep(cx, cz, y0, y1, extras)};
  return Object.create(terrain, own);
}

/**
 * Weather of one world among many (owner msg 289 idea 9): every world with air has its own weather map (its own seed), its own clock (`Weather.t`, which only runs
 * while the player is in that world and is saved with it), its own climate and its own set of kinds, all read from the World Profile (universe/profiles.js). This
 * file holds the pure parts: the climate of a place outside the home world, and how a world's sky takes the weather.
 *
 * The home terrain tells the model a biome, a humidity and a season. A cube world has the biome rows of its faces (each borrows a home biome, `like`), an Age has one
 * biome, and neither has regions or seasons, so their climate is the home biome they are like plus the offsets of the profile.
 */
import {BIOMES} from "../biomes.js";
import {SPACE_BIOMES} from "../space/worlds.js";
import {HOME, climateOf} from "../universe/profiles.js";
import {coldNow} from "../seasons.js";
import {siteOf} from "./model.js";
import {MIST_BASE} from "./sky.js";
import {clamp} from "../noise.js";

/** The home biome id of a biome key. @example homeBiome("frost") // BIOME.FROST */
const homeBiome = key => { const id = BIOMES.findIndex(b => b?.key === key); if (id < 0) throw new Error(`weather: no home biome "${key}"`); return id; };

/** The `like` key of every cube face biome row, by biome id. */
/** The base season a seasonal world has: one that follows the season clock (seasons.js followsClock), so it turns through all four. */
const SEASONAL_BASE = "summer";

const FACE_LIKE = new Map(SPACE_BIOMES.map(r => [r.id, r.like]));

/**
 * Pure function. The climate of a place for the weather model (weather/model.js `siteOf`'s result), in any world.
 *
 * Home: the terrain profile, with the season clock. Another world: the home biome the place is like (the face of a cube world, else the profile's `like`) with the
 * profile's offsets (universe/profiles.js `climateOf`), and no season.
 *
 * @param {string} worldId - "home", a cube world or an Age
 * @param {{biome: number, humid?: number, season?: string, h?: number, lm?: object}} profile - `terrain.profile(x, z)`
 * @param {number} y - height in blocks (the snow line depends on it)
 * @param {number} [phase] - the season clock (home only)
 * @returns {{humid: number, cold: number, arid: number, harbour: number, biome: number}}
 *
 * @example siteForWorld("frost", {biome: 120}, 40).cold // 1
 * @example siteForWorld("ember", {biome: 120}, 40).arid // 1
 * @example siteForWorld("bough", {biome: 200}, 40).humid // 0.25
 * @example siteForWorld("home", {biome: 4, humid: 0}, 40).cold // 1 (biome 4 is Frostbite Shelf)
 */
export function siteForWorld(worldId, profile, y, phase) {
  if (worldId === HOME) return siteOf(profile, y, phase);
  const climate = climateOf(worldId), like = FACE_LIKE.get(profile.biome) ?? climate.like;
  const site = climate.seasonal ? siteOf({biome: homeBiome(like), humid: climate.humid ?? 0, season: SEASONAL_BASE}, y, phase) : siteOf({biome: homeBiome(like), humid: climate.humid ?? 0}, y); // a seasonal world's year follows the clock like a temperate home region
  for (const k of ["cold", "arid", "harbour"]) if (climate[k] !== undefined) site[k] = climate[k];
  return site;
}

/**
 * Pure function. The sky arguments of the weather in a world whose own sky (an Age's `skyArgs`) is already set: the weather's fog scale takes the world's, and the world's
 * mist is raised by what the weather adds to the plain mist. At home (no world args) the weather's arguments stand as they are.
 *
 * @param {{sky: object, fogScale: number, mist: number, brightness: number}} args - from `Weather.renderArgs`
 * @param {{fogScale?: number, mist?: number}} world - `ages.skyArgs()` (empty at home)
 * @returns {object} the same arguments, joined with the world's
 *
 * @example underWorld({fogScale: 0.5, mist: 0.5}, {fogScale: 0.8, mist: 0.4}).fogScale // 0.4
 * @example underWorld({fogScale: 0.5, mist: 0.22}, {fogScale: 0.8, mist: 0.9}).mist // 0.9 (plain weather adds nothing)
 * @example underWorld({fogScale: 0.5, mist: 0.5}, {}).fogScale // 0.5
 */
export function underWorld(args, world) {
  if (world.fogScale === undefined) return args;
  return {...args, fogScale: args.fogScale * world.fogScale, mist: clamp((world.mist ?? MIST_BASE) + args.mist - MIST_BASE, 0, 1)};
}

/**
 * Pure function. How cold a place is, 0..1 (where snow lies and builds up): `coldNow` at home, the world's climate elsewhere (a cube world's biome ids mean nothing to the
 * home tables, which is why snow fell on the Frost Cube and left the ground bare).
 *
 * @param {string} worldId @param {{biome: number, season?: string}} profile - `terrain.profile(x, z)` @param {number} y @param {number} [phase]
 * @returns {number}
 *
 * @example coldAtPlace("frost", {biome: 120}, 40) // 1
 * @example coldAtPlace("tide", {biome: 108}, 40) // 0
 * @example coldAtPlace("home", {biome: 4, season: "winter"}, 40, 0) // 1
 */
export const coldAtPlace = (worldId, profile, y, phase) => worldId === HOME ? coldNow(profile.biome, y, profile.season, phase) : siteForWorld(worldId, profile, y).cold;

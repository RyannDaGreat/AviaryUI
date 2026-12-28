/**
 * The one answer to "is there air here?", for every system that brings Earth life or Earth weather: creature spawns, fireflies, falling leaves,
 * breath mist, birds, crickets, frogs, rain, wind. A world with no air (the Moon, the Orbital Station) has none of it. Each such system asks
 * `lifeless(world)` instead of checking for a body of its own, so a new airless world needs one row in worlds.js (`atmosphere: null`) and nothing else.
 * Plain data only (no DOM, no three.js): the main bundle, the workers and the node tests all import it.
 */

/**
 * Pure function. Whether a terrain object belongs to a world without air: a cube world whose row has `atmosphere: null`, or the Orbital Station.
 *
 * @param {{cube?: {atmosphere: object|null}, age?: {station?: boolean}}|null|undefined} terrain - a world's terrain object (`world.terrain`)
 * @returns {boolean}
 *
 * @example airless({cube: {atmosphere: null}}) // true (the Moon)
 * @example airless({cube: {atmosphere: {fade0: 1800, fade1: 3000}}}) // false (the Garden Cube)
 * @example airless({age: {station: true}}) // true (the Orbital Station)
 * @example airless({}) // false (the home world, or any other Age)
 */
export function airless(terrain) {
  if (!terrain) return false;
  if (terrain.cube) return !terrain.cube.atmosphere;
  return terrain.age?.station === true;
}

/**
 * Pure function. Whether a loaded world has no air, and so no butterflies, birds, fireflies, rain, wind or leaves.
 *
 * @param {{terrain?: object}|null|undefined} world - a World (world.js) or anything with a `terrain`
 * @returns {boolean}
 *
 * @example lifeless({terrain: {cube: {atmosphere: null}}}) // true
 * @example lifeless({terrain: {}}) // false
 * @example lifeless(null) // false
 */
export const lifeless = world => airless(world?.terrain);

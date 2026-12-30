/**
 * Fishing water for the varied land: the lake or river stretch nearest each town where anglers can stand. The Frontier's fishing (sites.js fishSite) works on a "lake" record
 * {x, z, r, town} of the ground; the varied land has no drawn lakes, so this makes one such record per town from the land's real water (land.waterAt: lakes, sea, rivers),
 * and fishSite then finds the shore spots, the bait patch and the jetty on it exactly as on the plain Frontier. The record also carries `level`: the height of the shore (one above
 * the water's top block), because the water of this land lies at its own heights and not at the town's.
 * Runs in the world workers and on the main thread: no DOM, no three.js. Every distance here is invented and not approved by owner.
 *
 * Glossary: pseudo-lake = the {x, z, r, town, level} record standing for a bit of natural water; shore ray = the walk from a water cell toward the town to its first dry cell;
 * candidate = a water cell found by the rings round the town or on a river's line, the place a shore ray starts from.
 */
import {fishSite} from "../sites.js";

/** Blocks between rings, and directions per ring, of the search for lakes and sea round a town (rivers are found along their lines instead: they are too narrow for the rings). */
const SEARCH_STEP = 8, SEARCH_DIRECTIONS = 24;
/** Furthest water (blocks beyond the town's reach) an angler is sent to: past this the walk to the water is longer than the fishing (a choice of ours, not a technical limit). */
export const FISH_SEARCH_OUT = 260;
/** Radius of a pseudo-lake (blocks) and how far (blocks) its middle lies beyond the shore: the shore wobble of fishSite's rays reaches round it. */
export const PSEUDO_RADIUS = 9, PSEUDO_BEYOND = 5;
/** Step (blocks) of the shore ray. */
const RAY_STEP = 0.5;
/** Fewest shore spots a pseudo-lake must hold to be worth a fishing place. */
const MIN_SPOTS = 3;

/**
 * Query. The water cells to try for a town, nearest first: where the rings round the town meet water, and the points of the rivers' lines that are wet.
 *
 * @param {{cx: number, cz: number, reach: number}} town @param {{waterAt: (x: number, z: number) => boolean}} ground
 * @param {Array<{pts: number[][]}>} rivers - polylines of [x, z, level] @returns {number[][]} [x, z] cells, by distance from the town's middle
 * @example candidatesOf({cx: 0, cz: 0, reach: 50}, {waterAt: (x, z) => x > 80}, []).length > 0 // true
 */
export function candidatesOf(town, ground, rivers) {
  const out = [];
  for (let ring = SEARCH_STEP; ring <= FISH_SEARCH_OUT; ring += SEARCH_STEP) for (let k = 0; k < SEARCH_DIRECTIONS; k++) {
    const a = k / SEARCH_DIRECTIONS * 2 * Math.PI, d = town.reach + ring, x = Math.floor(town.cx + Math.cos(a) * d), z = Math.floor(town.cz + Math.sin(a) * d);
    if (ground.waterAt(x, z)) out.push([x, z]);
  }
  for (const r of rivers) for (const [px, pz] of r.pts) {
    const x = Math.floor(px), z = Math.floor(pz);
    if (Math.hypot(x - town.cx, z - town.cz) <= town.reach + FISH_SEARCH_OUT && ground.waterAt(x, z)) out.push([x, z]);
  }
  return out.sort((p, q) => Math.hypot(p[0] - town.cx, p[1] - town.cz) - Math.hypot(q[0] - town.cx, q[1] - town.cz));
}

/**
 * Query. The pseudo-lake of one town: the nearest water where fishSite finds a fishing place. Null when no such water lies within FISH_SEARCH_OUT.
 *
 * @param {{id: number, cx: number, cz: number, reach: number}} town
 * @param {{waterAt: Function, heightAt: Function, waterY: Function}} ground - paint.js makeGround result (of a land) @param {Array<{pts: number[][]}>} rivers
 * @returns {{x: number, z: number, r: number, depth: number, seed: number, town: number, level: number}|null}
 * @example pseudoLakeOf({id: 0, cx: 0, cz: 0, reach: 40}, ground, [])?.level // 33 (a lake whose water's top block is at 32)
 */
export function pseudoLakeOf(town, ground, rivers) {
  const wet = (x, z) => ground.waterAt(Math.floor(x), Math.floor(z));
  for (const [x, z] of candidatesOf(town, ground, rivers)) {
    const len = Math.hypot(x - town.cx, z - town.cz), dx = (x - town.cx) / len, dz = (z - town.cz) / len;
    let shore = len; // walk back toward the town to the first dry point: the shore of this water along the ray
    while (shore > 0 && wet(town.cx + dx * shore, town.cz + dz * shore)) shore -= RAY_STEP;
    const sx = town.cx + dx * shore, sz = town.cz + dz * shore, wx = town.cx + dx * (shore + RAY_STEP), wz = town.cz + dz * (shore + RAY_STEP);
    const lake = {x: sx + dx * PSEUDO_BEYOND, z: sz + dz * PSEUDO_BEYOND, r: PSEUDO_RADIUS, depth: 1, seed: town.id, town: town.id, level: Math.floor(ground.waterY(Math.floor(wx), Math.floor(wz))) + 1}; // a river's level is fractional: its water fills the blocks up to the floor
    const site = fishSite(town, {lakes: [lake], waterAt: ground.waterAt, heightAt: ground.heightAt});
    if (site && site.spots.length >= MIN_SPOTS) return lake;
  }
  return null;
}

/**
 * Query. The pseudo-lakes of the towns (one for each town that has fishable water within reach).
 *
 * @param {Array<{id: number, cx: number, cz: number, reach: number}>} towns @param {object} ground - paint.js makeGround result (of a land) @param {Array<{pts: number[][]}>} rivers
 * @returns {object[]} pseudo-lakes, see pseudoLakeOf
 * @example landLakes(PLAN.towns, ground, LAND_DATA.rivers).map(l => l.town) // [0, 1, 2, 3, 4, 5, 6, 7] (every town with water to fish)
 */
export const landLakes = (towns, ground, rivers) => towns.map(t => pseudoLakeOf(t, ground, rivers)).filter(Boolean);

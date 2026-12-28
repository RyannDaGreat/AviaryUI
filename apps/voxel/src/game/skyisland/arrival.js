/**
 * Where to start a demo of a sky island or an airship: found from the world's own terrain, so the demos keep working when the terrain generator changes.
 */
import {createTerrain} from "../terrain.js";
import {siteOfCell, cellOf, SITE_CELL} from "./layout.js";
import {SEA} from "../constants.js";
import {ERA_OLD} from "../world/era.js";

/** Terrain of a seed in a world era (default ERA_OLD, the era of the demo worlds), made once. */
const terrains = new Map();
const terrainOf = (seed, era) => { const key = seed + "@" + era; if (!terrains.has(key)) terrains.set(key, createTerrain(seed, era)); return terrains.get(key); };

/** Rings of cells searched for a site before giving up (the search ends: a world with none is an error). */
const MAX_RING = 12;
/** Blocks behind the anchor (away from the island) where the visitor stands, and the lift (blocks) above the ground there. */
const BEHIND_ANCHOR = 4;
/** Open ground for the airship: the ground must be land at least this far above the sea and below this height, in a step of this many blocks, up to this many steps out. */
const LAND_MIN = 3, LAND_MAX = 55, SEARCH_STEP = 24, SEARCH_STEPS = 12;
/** How far above the ground the hovering airship's pivot sits: the hull reaches 3 blocks below the pivot, plus 3 blocks of air. */
const SHIP_LIFT = 6;

/**
 * Query. The sky island nearest to a point: a standing place at the foot of its climbable chain, facing the island.
 *
 * @param {string|number} seed - world seed
 * @param {number[]} [from] - [x, z]
 * @param {boolean} [big] - only islands with a town (the small ones have a hut)
 * @param {number} [era] - the world era of the terrain the island stands over
 * @returns {{x: number, y: number, z: number, yaw: number, pitch: number, site: object}}
 * @throws {Error} when no site lies within the search
 */
export function skyIslandArrival(seed, from = [0, 0], big = false, era = ERA_OLD) {
  const terrain = terrainOf(seed, era), [cx, cz] = cellOf(from[0], from[1]);
  let best = null;
  for (let ring = 0; ring <= MAX_RING && !(best && best.d < ring * SITE_CELL * 0.7); ring++) {
    for (let ix = cx - ring; ix <= cx + ring; ix++) for (let iz = cz - ring; iz <= cz + ring; iz++) {
      if (Math.max(Math.abs(ix - cx), Math.abs(iz - cz)) !== ring) continue;
      const site = siteOfCell(terrain, ix, iz);
      if (!site || (big && !site.big)) continue;
      const d = Math.hypot(site.pos[0] - from[0], site.pos[2] - from[1]);
      if (!best || d < best.d) best = {site, d};
    }
  }
  if (!best) throw new Error(`skyisland: no site within ${MAX_RING} cells of ${from}`);
  const a = best.site.chains[0].anchor, dx = best.site.pos[0] - a.x, dz = best.site.pos[2] - a.z, len = Math.hypot(dx, dz);
  const x = a.x + 0.5 - dx / len * BEHIND_ANCHOR, z = a.z + 0.5 - dz / len * BEHIND_ANCHOR;
  return {x, y: terrain.surfaceY(Math.floor(x), Math.floor(z)) + 1, z, yaw: Math.atan2(-dx, -dz), pitch: 0.35, site: best.site};
}

/**
 * Query. Open land near a point for the airship demo: the airship hovers above it and the player starts on its deck.
 *
 * @param {string|number} seed
 * @param {number[]} [from] - [x, z]
 * @param {number} [era] - the world era of the terrain
 * @returns {{ship: {x: number, y: number, z: number, yaw: number}, player: {x: number, y: number, z: number, yaw: number, pitch: number}}}
 * @throws {Error} when no land is found
 */
export function airshipSpot(seed, from = [0, 0], era = ERA_OLD) {
  const terrain = terrainOf(seed, era);
  for (let step = 0; step <= SEARCH_STEPS; step++) for (let k = 0; k < Math.max(1, step * 8); k++) {
    const a = k / Math.max(1, step * 8) * Math.PI * 2, x = Math.round(from[0] + Math.cos(a) * step * SEARCH_STEP), z = Math.round(from[1] + Math.sin(a) * step * SEARCH_STEP);
    const h = terrain.profile(x, z).h;
    if (h < SEA + LAND_MIN || h > LAND_MAX) continue;
    const y = terrain.surfaceY(x, z) + SHIP_LIFT;
    return {ship: {x, y, z, yaw: 0}, player: {x: x + 0.5, y: y + 1, z: z + 2.5, yaw: 0, pitch: 0}};
  }
  throw new Error(`airship: no open land near ${from}`);
}

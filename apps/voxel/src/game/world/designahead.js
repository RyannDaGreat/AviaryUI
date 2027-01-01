/**
 * Designing the Underworld courses ahead of the player (coasters/plan.js UNDERWORLD, a world of ERA_UNDERWORLD). A course takes a minute of one thread to design, so the page asks the planner's design worker (planner.js PlanScout)
 * for the cells the player can reach before it is done, and holds back only the chunk columns that touch the zone of a cell not yet designed. The arithmetic of it is here: which cells, how far.
 */
import {NATURAL} from "../structures/kinds.js";
import {cellsAround} from "../structures.js";
import {UNDERWORLD, underworldZoneAt} from "../coasters/plan.js";

/** Pure function. The key of an Underworld cell in a design table. @example cellKeyOf(-1, 2) // "-1,2" */
export const cellKeyOf = (ix, iz) => `${ix},${iz}`;

/**
 * Pure function. How far from a player a zone can be and still be designed ahead: what the player covers in the time a design takes (`speed` times `designSeconds`) plus the loaded ring
 * (a column that touches the zone asks for the design, and the ring of loaded columns reaches `ring` blocks past the player).
 *
 * @param {number} speed - top speed the player can go at now, blocks per second (player.js PLAYER.sprint on foot, PLAYER.flySprint in flight, cart.js PHYS.maxSpline + PHYS.boost on a ride)
 * @param {number} designSeconds - seconds one design took (measured by the design worker)
 * @param {number} ring - blocks from the player to the farthest loaded column
 * @example reachOf(22, 71, 128) // 1690 (a flight at 22 blocks per second over a design of 71 s)
 * @example reachOf(6.6, 36, 112) // 349.6 (a walk)
 */
export const reachOf = (speed, designSeconds, ring) => speed * designSeconds + ring;

/**
 * Pure function. The top speed (blocks per second) of how a player moves now: what the design reach (reachOf) is worked out for. Spectator warp is not counted (a debug camera that moves a fifth of the distance each second has no top speed).
 *
 * @param {{flying: boolean, gliding: boolean, riding: boolean, scale: number}} how - scale: the player's speed multipliers (player.js speedBoost, speedScale)
 * @param {{walk: number, fly: number, glide: number, ride: number}} speeds - the top speed of each way
 * @example topSpeedOf({flying: false, gliding: false, riding: false, scale: 1}, {walk: 6.6, fly: 22, glide: 24, ride: 116}) // 6.6
 * @example topSpeedOf({flying: true, gliding: false, riding: false, scale: 2}, {walk: 6.6, fly: 22, glide: 24, ride: 116}) // 44
 */
export const topSpeedOf = ({flying, gliding, riding, scale}, {walk, fly, glide, ride}) => scale * (riding ? ride : gliding ? glide : flying ? fly : walk);

/**
 * Pure function. The distance from a point to a rectangle [x0, z0, x1, z1] (0 inside). @example distanceToRect([0, 0], [3, 4, 9, 9]) // 5 @example distanceToRect([5, 5], [0, 0, 9, 9]) // 0
 */
export const distanceToRect = ([x, z], [x0, z0, x1, z1]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));

/**
 * Pure function. The seconds until a point moving at a constant velocity is inside a rectangle: 0 when it is inside now, Infinity when it never gets there (it stands still outside, or moves away or past).
 *
 * @param {number[]} pos - [x, z] @param {number[]} velocity - [vx, vz] blocks per second @param {number[]} rect - [x0, z0, x1, z1]
 * @example timeToRect([0, 0], [10, 0], [100, -5, 200, 5]) // 10 (the near edge, 100 blocks away)
 * @example timeToRect([0, 0], [0, 10], [100, -5, 200, 5]) // Infinity (it passes beside it)
 * @example timeToRect([150, 0], [0, 0], [100, -5, 200, 5]) // 0
 */
export function timeToRect([x, z], [vx, vz], [x0, z0, x1, z1]) {
  let enter = 0, leave = Infinity;
  for (const [p, v, lo, hi] of [[x, vx, x0, x1], [z, vz, z0, z1]]) {
    if (v === 0) { if (p < lo || p > hi) return Infinity; continue; }
    const a = (lo - p) / v, b = (hi - p) / v;
    enter = Math.max(enter, Math.min(a, b)); leave = Math.min(leave, Math.max(a, b));
  }
  return enter <= leave ? enter : Infinity;
}

/**
 * Query (memoized zones). The Underworld cells whose zone lies within `reach` blocks of a point: the cells to design ahead. Those the player is heading for come first, the one it gets to first at its present velocity (a zone grown by `ring`, the loaded ring: the
 * design is wanted when the ring touches it), then the others, nearest zone first. Empty before ERA_UNDERWORLD (no zone).
 *
 * @param {object} gen - {seed, era} @param {number[]} pos - [x, z] world blocks @param {number} reach - blocks (reachOf) @param {number[]} [velocity] - [vx, vz] blocks per second of the player @param {number} [ring] - blocks
 * @returns {Array<{ix: number, iz: number, distance: number, seconds: number}>} seconds: until the player is at the zone at its velocity (Infinity when it is not heading for it)
 * @example cellsInReach({seed: 1, era: 27}, [0, 0], 1e6) // [] (an era before the Underworld coasters)
 */
export function cellsInReach(gen, pos, reach, velocity = [0, 0], ring = 0) {
  const cell = UNDERWORLD.cell, found = [];
  for (let iz = Math.floor((pos[1] - reach) / cell) - 1; iz <= Math.floor((pos[1] + reach) / cell) + 1; iz++) for (let ix = Math.floor((pos[0] - reach) / cell) - 1; ix <= Math.floor((pos[0] + reach) / cell) + 1; ix++) {
    const zone = underworldZoneAt(gen, ix, iz), distance = zone && distanceToRect(pos, zone.rect);
    if (zone && distance <= reach) found.push({ix, iz, distance, seconds: timeToRect(pos, velocity, [zone.rect[0] - ring, zone.rect[1] - ring, zone.rect[2] + ring, zone.rect[3] + ring])});
  }
  return found.sort((a, b) => a.seconds === b.seconds ? a.distance - b.distance : a.seconds < b.seconds ? -1 : 1); // (two Infinity seconds are equal here: the nearer zone first)
}

/**
 * Query (memoized zones). The Underworld cells whose zone a world rectangle touches (a chunk column's): the cells whose design the column needs. Empty before ERA_UNDERWORLD.
 *
 * @param {object} gen - {seed, era} @param {number[]} rect - [x0, z0, x1, z1] @returns {number[][]} [[ix, iz], ...]
 * @example zoneCellsTouching({seed: 1, era: 27}, [0, 0, 15, 15]) // []
 */
export const zoneCellsTouching = (gen, rect) => cellsAround(NATURAL.find(k => k.name === "underworld"), rect, gen);

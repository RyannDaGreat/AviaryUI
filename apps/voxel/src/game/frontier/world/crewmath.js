/**
 * The arithmetic of the builders' crews (crew.js), with no world and no three.js in it: which sim good a block is made of, how much of a job the labour has paid for, how many trips to start,
 * where a builder can stand. Every number here is invented, not approved by owner.
 */
import {workShare} from "./roadwork.js";

/** A builder is given this many blocks of backlog; more than this is laid at once (no animated builder carries a hundred blocks in a few seconds). */
export const BACKLOG_PER_BUILDER = 2;

/**
 * Pure function. The sim good a block is made of: stone-like blocks (stone, brick, cobble, slabs and stairs of them) are stone; wood, doors, ladders, glass and the rest are planks (the sim has no other
 * building goods).
 * @param {string} name - the block's registry name
 * @returns {"stone"|"plank"}
 * @example goodForName("stone_brick") // "stone"
 * @example goodForName("stone_brick_stair_n") // "stone"
 * @example goodForName("planks_oak") // "plank"
 * @example goodForName("door_oak_a") // "plank"
 */
export const goodForName = name => (/stone|brick|cobble|rubble|slate|granite|marble|concrete/.test(name) ? "stone" : "plank");

/**
 * Pure function. The share (0..1) of a job the sim's labour has paid for at a time of day: the labour days done, plus today's share of what the builders at work do of it (as the road crews
 * show a stretch, roadwork.js laidFraction), none of today's while the project is stalled; all of it once the sim has finished it.
 *
 * @param {{daysDone: number, daysTotal: number, stalled: string|null}|null} project - the sim's project (a mend, a building under way, the ring), or null (none: finished, or not yet started)
 * @param {number} pct - percent done without today's share (100 when the sim has nothing left to do) @param {number} crew - builders at work on it @param {number} dayFrac - fraction of the sim day gone
 * @returns {number} 0..1
 * @example labourShare(null, 100, 0, 0.3) // 1
 * @example labourShare({daysDone: 0, daysTotal: 2, stalled: "no stone"}, 0, 1, 0.9) // 0
 * @example labourShare({daysDone: 1, daysTotal: 2, stalled: null}, 50, 1, 0) // 0.5
 * @example labourShare({daysDone: 0, daysTotal: 2, stalled: null}, 0, 2, 1) // 1
 */
export function labourShare(project, pct, crew, dayFrac) {
  if (!project) return pct >= 100 ? 1 : pct / 100;
  if (!project.daysTotal) return 0;
  return Math.min(1, (project.daysDone + (project.stalled ? 0 : workShare(dayFrac) * crew)) / project.daysTotal);
}

/**
 * Pure function. How many of a job's blocks are put back at a share of the labour.
 * @param {number} total - blocks of the job (put back and still missing) @param {number} share - labourShare @returns {number}
 * @example blocksAllowed(10, 0.37) // 3
 * @example blocksAllowed(10, 1) // 10
 */
export const blocksAllowed = (total, share) => Math.floor(total * share + 1e-9);

/**
 * Pure function. Trips to start now: the blocks the labour will have paid for by the time a trip started now ends (`shareAhead` = the share a trip's length ahead), less those put back and those
 * being carried, but never more than free builders can take.
 * @param {{total: number, placed: number, inFlight: number, shareAhead: number, free: number}} a
 * @returns {number}
 * @example tripsToStart({total: 10, placed: 2, inFlight: 0, shareAhead: 0.5, free: 2}) // 2
 * @example tripsToStart({total: 10, placed: 4, inFlight: 1, shareAhead: 0.5, free: 2}) // 0
 */
export const tripsToStart = ({total, placed, inFlight, shareAhead, free}) => Math.max(0, Math.min(free, blocksAllowed(total, shareAhead) - placed - inFlight));

/**
 * Pure function. The nearest cell (by distance) within a radius that a person can stand on: walkable in the town's sense and with air at the feet and the head.
 * @param {(x: number, z: number) => boolean} open @param {(x: number, z: number) => boolean} clear - air at the feet and head of the cell @param {number[]} p - [x, z] @param {number} radius
 * @returns {number[]|null} [x, z] cell centre, null when there is none
 * @example standNear(() => true, (x) => x !== 3, [3.5, 2.5], 3) // [2.5, 2.5]
 */
export function standNear(open, clear, p, radius) {
  const cx = Math.floor(p[0]), cz = Math.floor(p[1]);
  let best = null, bd = Infinity;
  for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) {
    const d = Math.hypot(dx + 0.5 - (p[0] - cx), dz + 0.5 - (p[1] - cz));
    if (d < bd && open(cx + dx, cz + dz) && clear(cx + dx, cz + dz)) { bd = d; best = [cx + dx + 0.5, cz + dz + 0.5]; }
  }
  return best;
}

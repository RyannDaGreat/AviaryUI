/**
 * The arithmetic of the builders' crews (crew.js), with no world and no three.js in it: which sim good a block is made of, how much of a job the labour has paid for, how many trips to start,
 * where a builder can stand. Every number here is invented, not approved by owner.
 */
import {builderShare} from "./roadwork.js";

/**
 * Pure function. How long a lift and a set take so that a crew keeps the sim's pace: the crew owes `owed` blocks for the day (what the day's labour pays for, less what is laid) and has `secondsLeft` of working
 * time left, so it has secondsLeft / owed seconds for each block. Blocks are set one at a time (the ops of a job are laid in order), so a set takes at most that long; and each builder, who lays one block in `crew`,
 * has crew * that long for their own round of each block: the walk to the pile and back and the lift (`overhead`, a share of them for each block of the armful) and the set. Never longer than the natural times
 * (a builder does not dawdle to make the day last). A crew that is behind (a late start, a day skipped in view) works faster until it has caught up.
 *
 * @param {{owed: number, secondsLeft: number, crew: number, overhead: number, lift: number, set: number}} a - lift, set: the natural seconds; overhead: seconds of walking and lifting for each block, for a builder
 * @returns {{lift: number, set: number}} seconds
 * @example paceTiming({owed: 31, secondsLeft: 230, crew: 1, overhead: 1.4, lift: 1.6, set: 2.4}) // {lift: 1.6, set: 2.4} (7 s a block: the natural times fit)
 * @example paceTiming({owed: 31, secondsLeft: 87, crew: 1, overhead: 1.4, lift: 1.6, set: 2.4}).set // 1.4 (2.8 s a block, 1.4 of it walking: a quick hammer)
 * @example paceTiming({owed: 94, secondsLeft: 100, crew: 3, overhead: 1.4, lift: 1.6, set: 2.4}).set // 1.06 (three builders: a block every 1.06 s)
 */
export function paceTiming({owed, secondsLeft, crew, overhead, lift, set}) {
  const each = secondsLeft / Math.max(1, owed), own = each * Math.max(1, crew);
  return {lift: Math.min(lift, Math.max(MIN_SWING, own)), set: Math.min(set, Math.max(MIN_SWING, Math.min(each, own - overhead)))};
}

/** Seconds of the shortest swing: one frame at 60 per second (a shorter one is never drawn, and the poses divide by it). */
export const MIN_SWING = 1 / 60;

/**
 * Pure function. The blocks one trip carries: the first block of the queue, and while they are blocks to set (not to take out) and of the same good, the blocks after it, up to `most`. A block to take out
 * is a trip of its own.
 * @param {number[][]} queue - [x, y, z, id, take] in the order they are laid @param {number} most - the arms' hold @param {(op: number[]) => string} goodOf
 * @returns {number[][]}
 * @example chunkOps([[0, 4, 0, 1], [1, 4, 0, 1], [2, 4, 0, 9]], 4, op => (op[3] === 9 ? "stone" : "plank")).length // 2 (the third is another good)
 * @example chunkOps([[0, 4, 0, 1, 1], [1, 4, 0, 1]], 4, () => "plank").length // 1 (a block to take out goes alone)
 * @example chunkOps([], 4, () => "plank") // []
 */
export function chunkOps(queue, most, goodOf) {
  if (!queue.length) return [];
  if (queue[0][4]) return [queue[0]];
  const good = goodOf(queue[0]), out = [];
  for (const op of queue) { if (op[4] || out.length >= most || goodOf(op) !== good) break; out.push(op); }
  return out;
}

/**
 * Pure function. How many blocks a trip takes now: a full armful when the labour has paid for that many, fewer only when the day's labour will pay for no more than that (the last blocks of the day).
 * @param {number} available - blocks the labour has paid for and nobody has taken up @param {number} most - the arms' hold @param {boolean} lastOfDay - the day's labour pays for no more than `available`
 * @returns {number} 0..most
 * @example tripSize(6, 4, false) // 4
 * @example tripSize(3, 4, false) // 0 (wait for a full armful)
 * @example tripSize(3, 4, true) // 3
 */
export const tripSize = (available, most, lastOfDay) => (available >= most ? most : lastOfDay ? Math.max(0, available) : 0);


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
  return Math.min(1, (project.daysDone + (project.stalled ? 0 : builderShare(dayFrac) * crew)) / project.daysTotal);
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

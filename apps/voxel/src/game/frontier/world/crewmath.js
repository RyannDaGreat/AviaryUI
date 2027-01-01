/**
 * The arithmetic of the builders' crews (crew.js), with no world and no three.js in it: which sim good a block is made of, how much of a job the labour has paid for (the far side only),
 * where a builder can stand. Every number here is invented, not approved by owner.
 */
import {builderShare} from "./roadwork.js";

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
 * Pure function. How many blocks a trip takes now: what the labour has paid for and nobody has taken up, as many as the pack holds (the game's inventory rules, crewstock.js roomFor); never ahead of the labour.
 * @param {number} available - blocks the labour has paid for and nobody has taken up @param {number} most - what the pack can hold of the item
 * @returns {number} 0..most
 * @example tripSize(6, 4) // 4
 * @example tripSize(3, 64) // 3 (a builder does not wait for a full pack)
 * @example tripSize(-1, 64) // 0
 */
export const tripSize = (available, most) => Math.max(0, Math.min(available, most));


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

/**
 * Pure function. A trip's timeline with the seconds of every walk replaced: the time a body's own route takes (day/walktime.js routeSeconds: the surface of each cell counts, a made path is faster)
 * instead of the length over one flat speed. The acts keep their seconds; the sums are made again.
 * @param {{segs: object[], preCount: number}} timeline - rounds.js roundTimeline result (once-only part only: no loop) @param {(walk: object) => number} secondsOf - seconds a walk segment takes
 * @returns {{segs: object[], preCount: number, preSeconds: number, loopSeconds: number}}
 * @example retimeWalks({segs: [{kind: "walk", seconds: 10}, {kind: "act", seconds: 2}], preCount: 2}, w => w.seconds / 2).preSeconds // 7 (the walk is twice as fast, the act stays 2)
 */
export function retimeWalks(timeline, secondsOf) {
  const segs = timeline.segs.map(s => (s.kind === "walk" ? {...s, seconds: secondsOf(s)} : s));
  return {...timeline, segs, preSeconds: segs.slice(0, timeline.preCount).reduce((a, s) => a + s.seconds, 0), loopSeconds: segs.slice(timeline.preCount).reduce((a, s) => a + s.seconds, 0)};
}

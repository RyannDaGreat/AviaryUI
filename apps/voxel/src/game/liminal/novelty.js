/**
 * How repetitive a Backrooms level feels, as numbers. Explore from the arrival over the cells a player can walk to; the nearest patches (CELL x CELL blocks, one per storey) are what the walker looks at. A patch has a signature: what the walls, the floor and the ceiling are made of,
 * how closed the patch is, and how many lights hang in it. Decor that is random per cell (stains, outlets, puddles) is left out on purpose: the
 * signature is what a player would call "the same kind of place".
 *
 *   distinct   how many different signatures the walk met (of `cells` patches)
 *   biggestSame the biggest group of touching patches with the same signature (how far you can go seeing one thing)
 *   novelty    patches that are new within the last WINDOW patches, per 100 blocks walked
 *   props      patches that hold a prop (the block ids the caller names: furniture), per 100 blocks walked
 *
 * Pure functions over `blockAt(x, y, z) -> id` (any generated level), so the same code measures the level before and after a change.
 */
import {blocks} from "../blocks.js";

/** Patch size in blocks, and the blocks between two patches on the walk (a patch each time you have walked one patch). */
export const CELL = 8;
/** Rows read above and below the floor: the eye slab is floor + 1 .. floor + SLAB, the ceiling is looked for up to floor + CEIL_REACH. */
export const SLAB = 2, CEIL_REACH = 8;
/** A patch is new when its signature was not among the last WINDOW patches (about 16 rooms back: what you still remember walking). */
export const WINDOW = 16;
/** Light level from which a block counts as a hanging light. */
const LIGHT_MIN = 8;
/** Closed-ness buckets: the share of eye-slab cells that are solid, in quarters. */
const CLOSED_BUCKETS = 4;

/**
 * Pure function. The most common value of a list of numbers (ties: the smaller), 0 for an empty list.
 * @example mode([3, 3, 7, 7, 7]) // 7
 * @example mode([]) // 0
 */
export function mode(list) {
  const n = new Map();
  let best = 0, bestN = 0;
  for (const v of list) { const c = (n.get(v) ?? 0) + 1; n.set(v, c); if (c > bestN || (c === bestN && v < best)) { best = v; bestN = c; } }
  return best;
}

/**
 * Query. The signature of the patch whose corner is (x0, z0), read at floor row `fy`.
 *
 * @param {(x: number, y: number, z: number) => number} blockAt
 * @param {number} x0 @param {number} z0 @param {number} fy - y of the floor blocks
 * @param {Set<number>} [propIds] - block ids that count as a prop (furniture): the patch's `props` is how many it holds
 * @returns {string} e.g. "wall:12 floor:5 ceil:9 closed:2 lights:1"
 * @example // signature(blockAt, 0, 0, 40) // "wall:12 floor:5 ceil:9 closed:2 lights:1"
 */
export function signature(blockAt, x0, z0, fy, propIds = new Set()) {
  const wall = [], floor = [], ceil = [], isProp = [];
  let solid = 0, slabCells = 0, lights = 0;
  for (let z = z0; z < z0 + CELL; z++) for (let x = x0; x < x0 + CELL; x++) {
    floor.push(blockAt(x, fy, z));
    for (let y = fy + 1; y <= fy + SLAB; y++) {
      const id = blockAt(x, y, z), def = blocks[id];
      slabCells++;
      if (id && def.opaque) { solid++; wall.push(id); } if (propIds.has(id)) isProp.push(id);
    }
    for (let y = fy + SLAB + 1; y <= fy + CEIL_REACH; y++) {
      const id = blockAt(x, y, z), def = blocks[id];
      if (id && def.solid) { ceil.push(id); if ((def.light ?? 0) >= LIGHT_MIN) lights++; break; }
    }
  }
  const closed = Math.min(CLOSED_BUCKETS - 1, Math.floor(solid / slabCells * CLOSED_BUCKETS)), lightBucket = Math.min(2, lights >> 2);
  return {key: `wall:${mode(wall)} floor:${mode(floor)} ceil:${mode(ceil)} closed:${closed} lights:${lightBucket}`, props: isProp.length};
}

/**
 * Pure function. Metrics of a list of signature keys walked in order.
 *
 * @param {string[]} keys - signatures in walking order
 * @returns {{cells: number, distinct: number, longestRun: number, fresh: number}} fresh: keys not among the previous WINDOW
 * @example walkStats(["a", "a", "b", "a", "c"]) // {cells: 5, distinct: 3, longestRun: 2, fresh: 3}
 * @example walkStats([]) // {cells: 0, distinct: 0, longestRun: 0, fresh: 0}
 */
export function walkStats(keys) {
  let run = 0, longestRun = 0, fresh = 0;
  keys.forEach((k, i) => {
    run = i && keys[i - 1] === k ? run + 1 : 1;
    longestRun = Math.max(longestRun, run);
    if (!keys.slice(Math.max(0, i - WINDOW), i).includes(k)) fresh++;
  });
  return {cells: keys.length, distinct: new Set(keys).size, longestRun, fresh};
}

/** Blocks from the arrival that the exploration looks at, and the most walkable cells it visits (the memory of one measurement: a level has no end). */
export const REACH = 96, MAX_CELLS = 40000;

/**
 * Query. The cells a player can walk to from `start`, nearest first: a breadth-first search over standing cells (solid below, two free rows above), stepping one
 * block up or down at a time, within REACH blocks of the start.
 *
 * @param {(x: number, y: number, z: number) => number} blockAt
 * @param {{x: number, y: number, z: number}} start - feet position (integers)
 * @returns {{x: number, y: number, z: number}[]}
 */
export function explore(blockAt, start) {
  const solid = (x, y, z) => { const id = blockAt(x, y, z); return id > 0 && !!blocks[id].solid; };
  const free = (x, y, z) => { const id = blockAt(x, y, z); return id === 0 || !blocks[id].solid; };
  const stand = (x, y, z) => solid(x, y - 1, z) && free(x, y, z) && free(x, y + 1, z);
  const key = (x, y, z) => x + "," + y + "," + z, seen = new Set([key(start.x, start.y, start.z)]), queue = [start];
  for (let q = 0; q < queue.length && queue.length < MAX_CELLS; q++) {
    const c = queue[q];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = c.x + dx, z = c.z + dz;
      if (Math.hypot(x - start.x, z - start.z) > REACH) continue;
      for (const y of [c.y, c.y + 1, c.y - 1]) {
        if (!stand(x, y, z) || seen.has(key(x, y, z))) continue;
        if (y === c.y + 1 && !free(c.x, c.y + 2, c.z)) continue; // the step up needs head room at the foot of it
        seen.add(key(x, y, z)); queue.push({x, y, z});
        break;
      }
    }
  }
  return queue;
}

/**
 * Query. The patches (CELL x CELL, one per storey) of the cells a player reaches, nearest first, at most `count`.
 * @returns {{x0: number, z0: number, y: number}[]} y: the standing height of the patch's first cell
 */
export function patchesOf(cells, count) {
  const seen = new Set(), out = [];
  for (const c of cells) {
    const x0 = Math.floor(c.x / CELL) * CELL, z0 = Math.floor(c.z / CELL) * CELL, k = x0 + "," + z0 + "," + Math.floor(c.y / (CEIL_REACH + 1));
    if (seen.has(k)) continue;
    seen.add(k); out.push({x0, z0, y: c.y});
    if (out.length >= count) break;
  }
  return out;
}

/**
 * Pure function. The patches in the order a walker would take them: from the first, always to the nearest patch not yet seen. Also the blocks walked.
 *
 * @param {{x0: number, z0: number}[]} patches
 * @returns {{order: object[], blocks: number}}
 * @example tour([{x0: 0, z0: 0}, {x0: 80, z0: 0}, {x0: 8, z0: 0}]).order.map(p => p.x0) // [0, 8, 80]
 * @example tour([{x0: 0, z0: 0}, {x0: 8, z0: 0}]).blocks // 8
 */
export function tour(patches) {
  const left = [...patches], order = [left.shift()];
  let walked = 0;
  while (left.length) {
    const at = order[order.length - 1];
    let best = 0, bestD = Infinity;
    left.forEach((p, i) => { const d = Math.abs(p.x0 - at.x0) + Math.abs(p.z0 - at.z0); if (d < bestD) { bestD = d; best = i; } });
    walked += bestD; order.push(left.splice(best, 1)[0]);
  }
  return {order, blocks: walked};
}

/**
 * Pure function. The size of the biggest group of touching patches with the same signature (4-neighbours in the CELL grid, same storey): how far you can go seeing one thing.
 *
 * @param {{x0: number, z0: number, y: number, key: string}[]} patches
 * @example biggestSame([{x0: 0, z0: 0, y: 1, key: "a"}, {x0: 8, z0: 0, y: 1, key: "a"}, {x0: 16, z0: 0, y: 1, key: "b"}]) // 2
 */
export function biggestSame(patches) {
  const at = new Map(patches.map(p => [p.x0 + "," + p.z0 + "," + Math.floor(p.y / (CEIL_REACH + 1)), p])), done = new Set();
  let best = 0;
  for (const [k, p] of at) {
    if (done.has(k)) continue;
    let size = 0; const stack = [k]; done.add(k);
    while (stack.length) {
      const [x, z, s] = stack.pop().split(",").map(Number), here = at.get(x + "," + z + "," + s);
      size++;
      for (const [dx, dz] of [[CELL, 0], [-CELL, 0], [0, CELL], [0, -CELL]]) {
        const n = (x + dx) + "," + (z + dz) + "," + s;
        if (at.has(n) && !done.has(n) && at.get(n).key === here.key) { done.add(n); stack.push(n); }
      }
    }
    best = Math.max(best, size);
  }
  return best;
}

/**
 * Query. The repetition numbers of a level: explore from the arrival, take the nearest `count` patches, read each one's signature, walk them in order.
 *
 * @param {(x: number, y: number, z: number) => number} blockAt
 * @param {{x: number, y: number, z: number}} start - feet position of the arrival (integers)
 * @param {number} count - patches to look at
 * @param {Set<number>} [propIds] - see signature()
 * @returns {{cells: number, distinct: number, biggestSame: number, novelty: number, props: number}} novelty and props: per 100 blocks walked
 */
export function measureLevel(blockAt, start, count, propIds = new Set()) {
  const patches = patchesOf(explore(blockAt, start), count).map(p => ({...p, ...(s => ({key: s.key, props: s.props}))(signature(blockAt, p.x0, p.z0, p.y - 1, propIds))}));
  const {order, blocks: walked} = tour(patches), stats = walkStats(order.map(p => p.key)), per100 = n => walked ? n / walked * 100 : 0;
  return {cells: patches.length, distinct: stats.distinct, biggestSame: biggestSame(patches), novelty: per100(stats.fresh), props: per100(order.filter(p => p.props > 0).length)};
}

/**
 * Collecting the blocks of a contraption: a flood fill from a seed block over the connected blocks you want to move.
 */

/** Largest contraption `collectConnected` gathers unless asked for more: a flood fill that leaks into the ground would otherwise try to lift the whole world. */
export const DEFAULT_MAX_BLOCKS = 20000;

/** The six face neighbours of a cell. */
const STEPS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/**
 * Query. Blocks connected to a seed cell (sharing faces), nearest first.
 *
 * @param {{getBlock: (x: number, y: number, z: number) => number}} world
 * @param {number[]} seed - [x, y, z] world cell
 * @param {object} [o]
 * @param {(id: number, x: number, y: number, z: number) => boolean} [o.take] - which blocks join (default: any non-air block)
 * @param {number} [o.maxBlocks] - stop here; a larger contraption throws instead of being cut short
 * @returns {Array<{x: number, y: number, z: number, id: number}>}
 *
 * @example collectConnected({getBlock: (x, y, z) => y === 0 && x >= 0 && x < 3 && z === 0 ? 7 : 0}, [0, 0, 0]).length // 3
 */
export function collectConnected(world, seed, {take = () => true, maxBlocks = DEFAULT_MAX_BLOCKS} = {}) {
  const key = (x, y, z) => `${x},${y},${z}`;
  const seen = new Set([key(...seed)]), out = [], queue = [seed];
  for (let head = 0; head < queue.length; head++) {
    const [x, y, z] = queue[head], id = world.getBlock(x, y, z);
    if (id <= 0 || !take(id, x, y, z)) continue;
    if (out.length >= maxBlocks) throw new Error(`collectConnected: more than ${maxBlocks} connected blocks (the seed may touch the ground)`);
    out.push({x, y, z, id});
    for (const [dx, dy, dz] of STEPS) {
      const k = key(x + dx, y + dy, z + dz);
      if (!seen.has(k)) { seen.add(k); queue.push([x + dx, y + dy, z + dz]); }
    }
  }
  return out;
}

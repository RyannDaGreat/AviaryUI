/**
 * Small pure helpers of the dungeons: facings, the local frame of a room (u across, v forward, y up) turned into world cells, and boxes.
 * Imports nothing, so the block registry can use it.
 */

/** Facing index to its [dx, dz] step: 0 n(-z), 1 e(+x), 2 s(+z), 3 w(-x) (the same as blocks.js FACING_STEP). */
export const FACINGS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/**
 * Pure function. Facing after `turns` clockwise quarter turns (seen from above).
 *
 * @example turn(0, 1) // 1
 * @example turn(3, 2) // 1
 */
export const turn = (facing, turns) => (((facing + turns) % 4) + 4) % 4;

/**
 * Pure function. A local offset (u to the right, v forward) of a frame whose forward is `facing`, as a world [dx, dz].
 * Forward is the facing's step; right is the facing turned once clockwise.
 *
 * @param {number} u @param {number} v
 * @param {number} facing - 0 n .. 3 w
 * @returns {number[]} [dx, dz]
 * @example localToWorld(0, 1, 0) // [0, -1] (forward of a north frame is -z)
 * @example localToWorld(1, 0, 0) // [1, 0] (right of a north frame is +x)
 * @example localToWorld(2, 3, 1) // [3, 2] (an east frame: forward +x, right +z)
 */
export function localToWorld(u, v, facing) {
  const [fx, fz] = FACINGS[facing], [rx, rz] = FACINGS[(facing + 1) & 3];
  return [u * rx + v * fx, u * rz + v * fz];
}

/**
 * Pure function. Whether two inclusive boxes [x0, z0, x1, z1] overlap.
 *
 * @example boxesOverlap([0, 0, 4, 4], [4, 4, 8, 8]) // true
 * @example boxesOverlap([0, 0, 4, 4], [5, 0, 8, 4]) // false
 */
export const boxesOverlap = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/**
 * Pure function. A uint32 hash of integers (FNV-like mix), the same in every worker.
 *
 * @example hashInts(1, 2, 3) === hashInts(1, 2, 3) // true
 * @example hashInts(1, 2, 3) === hashInts(3, 2, 1) // false
 */
export function hashInts(...ns) {
  let h = 2166136261;
  for (const n of ns) { h = Math.imul(h ^ (n | 0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); }
  return (h ^ (h >>> 15)) >>> 0;
}

/**
 * Near-pure function (the returned generator advances its own state). A seeded float generator in [0, 1) (mulberry32).
 *
 * @example rngOf(7)() === rngOf(7)() // true
 */
export function rngOf(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure function. Cell key of a world cell for Maps.
 *
 * @example cellKey(1, -2, 3) // "1,-2,3"
 */
export const cellKey = (x, y, z) => `${x},${y},${z}`;

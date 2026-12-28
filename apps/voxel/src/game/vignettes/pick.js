/**
 * Picking: pure geometry for aiming at the things of the vignettes (a seat, a person, a note).
 */

/**
 * Pure function. Distance along a ray to an axis-aligned box, or null when the ray misses it (the slab method).
 *
 * @param {number[]} o - ray origin [x, y, z]
 * @param {number[]} d - ray direction [x, y, z] (need not be unit length; the result is in units of d)
 * @param {number[]} lo - box minimum corner
 * @param {number[]} hi - box maximum corner
 * @returns {number|null} t >= 0
 *
 * @example rayBox([0, 0, 0], [1, 0, 0], [2, -1, -1], [3, 1, 1]) // 2
 * @example rayBox([0, 0, 0], [0, 1, 0], [2, -1, -1], [3, 1, 1]) // null
 * @example rayBox([2.5, 0, 0], [1, 0, 0], [2, -1, -1], [3, 1, 1]) // 0 (inside)
 */
export function rayBox(o, d, lo, hi) {
  let tNear = 0, tFar = Infinity;
  for (let a = 0; a < 3; a++) {
    if (d[a] === 0) { if (o[a] < lo[a] || o[a] > hi[a]) return null; continue; }
    const t1 = (lo[a] - o[a]) / d[a], t2 = (hi[a] - o[a]) / d[a];
    tNear = Math.max(tNear, Math.min(t1, t2));
    tFar = Math.min(tFar, Math.max(t1, t2));
    if (tNear > tFar) return null;
  }
  return tNear;
}

/** Default half sizes [hx, hy, hz] and the height of the box centre above the entity's y, by act: what a click may hit. */
export const HIT_DEFAULTS = {
  sit: [0.7, 0.5, 0.7, 0.45], talk: [0.45, 0.95, 0.45, 0.9], read: [0.45, 0.6, 0.45, 0.5], look: [0.6, 0.8, 0.6, 0.7], inspect: [0.6, 0.5, 0.6, 0.4], take: [0.5, 0.4, 0.5, 0.3],
};

/**
 * Pure function. The box of an entity's spot, around its position (or a moving seat's current position `at`): its `hit` override
 * [hx, hy, hz, cy] or the default for its act.
 *
 * @param {{x: number, y: number, z: number, act: string, hit?: number[]}} e
 * @param {{x: number, y: number, z: number}|null} [at] - current position when the entity moves
 * @returns {{lo: number[], hi: number[]}}
 *
 * @example spotBox({x: 10, y: 5, z: 10, act: "read"}).lo // [9.55, 4.9, 9.55]
 */
export function spotBox(e, at = null) {
  const [hx, hy, hz, cy] = e.hit ?? HIT_DEFAULTS[e.act] ?? HIT_DEFAULTS.inspect, c = at ?? e, yc = c.y + cy;
  return {lo: [c.x - hx, yc - hy, c.z - hz], hi: [c.x + hx, yc + hy, c.z + hz]};
}

/**
 * Aiming at a flat board: the one geometry the sign reader needs, kept apart from the game so a node test can run it.
 */

/**
 * Pure function. Where a ray meets a flat rectangle, as the distance along the ray, or null when it misses (parallel, behind, outside the rectangle). The ray
 * direction must be a unit vector.
 *
 * @param {number[]} origin - [x, y, z]
 * @param {number[]} dir - unit [x, y, z]
 * @param {{centre: number[], normal: number[], right: number[], w: number, h: number}} rect - plane face: its middle, unit normal, unit right and size (blocks); up is normal x right
 * @returns {number|null}
 *
 * @example rayRect([0, 0, 0], [0, 0, 1], {centre: [0, 0, 5], normal: [0, 0, -1], right: [1, 0, 0], w: 2, h: 1}) // 5
 * @example rayRect([0, 0, 0], [0, 0, 1], {centre: [3, 0, 5], normal: [0, 0, -1], right: [1, 0, 0], w: 2, h: 1}) // null (3 blocks to the side)
 */
export function rayRect(origin, dir, {centre, normal, right, w, h}) {
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const facing = dot(dir, normal);
  if (Math.abs(facing) < PARALLEL) return null;
  const t = dot([centre[0] - origin[0], centre[1] - origin[1], centre[2] - origin[2]], normal) / facing;
  if (t <= 0) return null;
  const at = [origin[0] + dir[0] * t - centre[0], origin[1] + dir[1] * t - centre[1], origin[2] + dir[2] * t - centre[2]];
  const up = [normal[1] * right[2] - normal[2] * right[1], normal[2] * right[0] - normal[0] * right[2], normal[0] * right[1] - normal[1] * right[0]];
  return Math.abs(dot(at, right)) <= w / 2 && Math.abs(dot(at, up)) <= h / 2 ? t : null;
}

/** A ray whose direction has less than this against the board's normal runs along the board: no hit (dividing by it would send t to infinity). */
const PARALLEL = 1e-9;

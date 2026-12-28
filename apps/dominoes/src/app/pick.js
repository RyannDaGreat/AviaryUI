/** Ray picking against tiles and static boxes, done on the pose arrays so it works the same while editing, simulating and replaying. */
import {DOMINO} from "./constants.js";

/**
 * Pure function. Distance along a ray to an oriented box, or Infinity. Slab test in the box's own frame.
 *
 * @param {number[]} o - ray origin [x, y, z]
 * @param {number[]} d - ray direction [x, y, z] (unit)
 * @param {number[]} c - box centre
 * @param {number[]} q - box rotation quaternion [x, y, z, w]
 * @param {number[]} h - half extents along the box axes
 * @returns {number} t >= 0 of the first hit
 *
 * @example rayOBB([0, 0, -5], [0, 0, 1], [0, 0, 0], [0, 0, 0, 1], [1, 1, 1]) // 4
 * @example rayOBB([0, 5, -5], [0, 0, 1], [0, 0, 0], [0, 0, 0, 1], [1, 1, 1]) // Infinity
 */
export function rayOBB(o, d, c, q, h) {
  const [rx, ry, rz] = [o[0] - c[0], o[1] - c[1], o[2] - c[2]];
  const [lo, ld] = [inverseRotate(q, rx, ry, rz), inverseRotate(q, d[0], d[1], d[2])];
  let near = 0, far = Infinity;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(ld[a]) < 1e-9) { if (Math.abs(lo[a]) > h[a]) return Infinity; continue; }
    let [t0, t1] = [(-h[a] - lo[a]) / ld[a], (h[a] - lo[a]) / ld[a]];
    if (t0 > t1) [t0, t1] = [t1, t0];
    near = Math.max(near, t0);
    far = Math.min(far, t1);
    if (near > far) return Infinity;
  }
  return near;
}

/** Pure function. Rotates (x, y, z) by the inverse of the unit quaternion q. */
function inverseRotate(q, x, y, z) {
  const [qx, qy, qz, qw] = [-q[0], -q[1], -q[2], q[3]];
  const [tx, ty, tz] = [2 * (qy * z - qz * y), 2 * (qz * x - qx * z), 2 * (qx * y - qy * x)];
  return [x + qw * tx + (qy * tz - qz * ty), y + qw * ty + (qz * tx - qx * tz), z + qw * tz + (qx * ty - qy * tx)];
}

/**
 * Pure function. Nearest tile hit by a ray.
 *
 * @param {Float32Array} poses - 7 floats per tile (x, y, z, qx, qy, qz, qw)
 * @param {Float32Array} scale - size scale k per tile
 * @param {number} n - tile count
 * @returns {{i: number, t: number} | null}
 *
 * @example // one upright tile at the origin, ray from the front
 * rayTiles([0, 0, -5], [0, 0, 1], new Float32Array([0, 0.5, 0, 0, 0, 0, 1]), new Float32Array([1]), 1) // {i: 0, t: 4.92}
 */
export function rayTiles(o, d, poses, scale, n) {
  let best = null;
  const half = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const p = i * 7, k = scale[i];
    half[0] = DOMINO.width * k / 2; half[1] = DOMINO.height * k / 2; half[2] = DOMINO.thickness * k / 2;
    const t = rayOBB(o, d, [poses[p], poses[p + 1], poses[p + 2]], [poses[p + 3], poses[p + 4], poses[p + 5], poses[p + 6]], half);
    if (t < (best?.t ?? Infinity)) best = {i, t};
  }
  return best;
}

/** Pure function. Nearest static box hit by a ray: {index, t} or null. Statics are the compile() records. */
export function rayStatics(o, d, statics) {
  let best = null;
  statics.forEach((s, index) => {
    const t = rayOBB(o, d, [s.x, s.y, s.z], s.q, [s.sx / 2, s.sy / 2, s.sz / 2]);
    if (t < (best?.t ?? Infinity)) best = {index, t};
  });
  return best;
}

/**
 * Pure function. Where a ray meets the floor (y = 0) or the top of a static box, whichever is first.
 * Returns the hit point and whether it landed on a box (so the caller knows the level to build on).
 *
 * @returns {{point: number[], onStatic: boolean} | null}
 *
 * @example rayGround([0, 10, 0], [0, -1, 0], []) // {point: [0, 0, 0], onStatic: false}
 */
export function rayGround(o, d, statics) {
  const toFloor = Math.abs(d[1]) > 1e-6 ? -o[1] / d[1] : -1;  // the camera may be below the floor: only a hit ahead of it counts
  const floor = toFloor > 0 ? toFloor : Infinity, hit = rayStatics(o, d, statics);
  const t = Math.min(floor, hit?.t ?? Infinity);
  if (t === Infinity) return null;
  return {point: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], onStatic: t === hit?.t};
}

/**
 * Pure function. Distance along a ray to a sphere, or Infinity.
 *
 * @example raySphere([0, 0, -5], [0, 0, 1], [0, 0, 0], 1) // 4
 */
export function raySphere(o, d, c, r) {
  const [lx, ly, lz] = [c[0] - o[0], c[1] - o[1], c[2] - o[2]], along = lx * d[0] + ly * d[1] + lz * d[2];
  const miss2 = lx * lx + ly * ly + lz * lz - along * along, inside = r * r - miss2;
  if (inside < 0) return Infinity;
  const t = along - Math.sqrt(inside);
  return t >= 0 ? t : Infinity;
}

/** Pure function. Where a ray crosses the horizontal plane at height y: [x, z], or null when it never does. */
export function rayPlane(o, d, y) {
  if (Math.abs(d[1]) < 1e-6) return null;
  const t = (y - o[1]) / d[1];
  return t < 0 ? null : [o[0] + d[0] * t, o[2] + d[2] * t];
}

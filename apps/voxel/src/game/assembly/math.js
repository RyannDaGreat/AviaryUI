/**
 * Small vector and quaternion maths for assemblies. Vectors are [x, y, z]; quaternions are [x, y, z, w] (unit length, same
 * order as three.js); a rotation matrix is 9 numbers in row-major order [m00, m01, m02, m10, ...].
 */

/** Pure function. Identity quaternion. @example IDENTITY_QUAT // [0, 0, 0, 1] */
export const IDENTITY_QUAT = [0, 0, 0, 1];

/**
 * Pure function. Quaternion of a turn of `angle` radians about a unit axis.
 *
 * @example quatFromAxisAngle([0, 1, 0], Math.PI).map(v => +v.toFixed(3)) // [0, 1, 0, 0]
 */
export function quatFromAxisAngle(axis, angle) {
  const s = Math.sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
}

/**
 * Pure function. Quaternion of a turn about the vertical axis; positive yaw turns the way the player's yaw does (counter-clockwise seen from above).
 *
 * @example quatFromYaw(Math.PI / 2).map(v => +v.toFixed(3)) // [0, 0.707, 0, 0.707]
 */
export const quatFromYaw = yaw => quatFromAxisAngle([0, 1, 0], yaw);

/** Pure function. Hamilton product a * b (turn by b first, then by a). @example quatMul([0, 0, 0, 1], [0, 1, 0, 0]) // [0, 1, 0, 0] */
export function quatMul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

/** Pure function. Unit quaternion pointing the same way as q. @example quatNormalize([0, 0, 0, 2]) // [0, 0, 0, 1] */
export function quatNormalize(q) {
  const n = Math.hypot(q[0], q[1], q[2], q[3]);
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
}

/**
 * Pure function. The quaternion after turning by the world-frame angular velocity `w` (radians per second, a vector) for `dt` seconds.
 *
 * @example quatIntegrate([0, 0, 0, 1], [0, Math.PI, 0], 1).map(v => +v.toFixed(3)) // [0, 1, 0, 0]
 */
export function quatIntegrate(q, w, dt) {
  const speed = Math.hypot(w[0], w[1], w[2]);
  if (speed * dt < 1e-12) return q;
  const step = quatFromAxisAngle([w[0] / speed, w[1] / speed, w[2] / speed], speed * dt);
  return quatNormalize(quatMul(step, q));
}

/**
 * Pure function. Rotation matrix (row-major, 9 numbers) of a unit quaternion.
 *
 * @example quatToMatrix([0, 0, 0, 1]) // [1, 0, 0, 0, 1, 0, 0, 0, 1]
 * @example quatToMatrix(quatFromYaw(Math.PI / 2)).map(v => +v.toFixed(3)) // [0, 0, 1, 0, 1, 0, -1, 0, 0]
 */
export function quatToMatrix([x, y, z, w]) {
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
  ];
}

/** Pure function. Matrix times vector. @example mulMat([0, 0, 1, 0, 1, 0, -1, 0, 0], [1, 2, 3]) // [3, 2, -1] */
export const mulMat = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];

/** Pure function. Transposed matrix times vector (the inverse turn for a rotation matrix). @example mulMatT([0, 0, 1, 0, 1, 0, -1, 0, 0], [3, 2, -1]) // [1, 2, 3] */
export const mulMatT = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];

/**
 * Pure function. The turn about the vertical axis (radians, same sign as the player's yaw) that a quaternion makes a horizontal forward vector (-z) take.
 *
 * @example quatYaw(quatFromYaw(0.5)).toFixed(3) // "0.500"
 * @example quatYaw(quatMul(quatFromAxisAngle([1, 0, 0], 0.1), quatFromYaw(-1))).toFixed(2) // "-1.00"
 */
export function quatYaw(q) {
  const f = mulMat(quatToMatrix(q), [0, 0, -1]);
  return Math.atan2(-f[0], -f[2]);
}

/** Pure function. Squared distance between two points. @example dist2([0, 0, 0], [1, 2, 2]) // 9 */
export const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/**
 * Pure function. Quarter turns (0..3) about the vertical axis nearest to a yaw angle, as the block-facing convention does.
 *
 * @example quarterTurns(Math.PI / 2 + 0.1) // 1
 * @example quarterTurns(-0.2) // 0
 * @example quarterTurns(-Math.PI / 2) // 3
 */
export const quarterTurns = yaw => ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4;

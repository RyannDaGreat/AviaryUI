/**
 * Camera math: vectors and unit quaternions as plain arrays. A camera is {pos: [x, y, z], quat: [x, y, z, w], fov}.
 * With the identity quaternion the camera looks down -Z with +Y up and +X to the right.
 * All positions are JavaScript doubles; only the packed uniforms drop to float32.
 */

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = a => Math.hypot(a[0], a[1], a[2]);

/**
 * Pure function. Unit vector in the direction of a.
 *
 * @param {number[]} a - [x, y, z], not the zero vector
 * @returns {number[]}
 *
 * @example normalize([0, 3, 4]) // [0, 0.6, 0.8]
 */
export function normalize(a) {
  const n = length(a);
  if (n === 0) throw new Error("Cannot normalize the zero vector");
  return [a[0] / n, a[1] / n, a[2] / n];
}

/**
 * Pure function. Hamilton product a * b of two quaternions [x, y, z, w]: apply b first, then a.
 *
 * @param {number[]} a - [x, y, z, w]
 * @param {number[]} b - [x, y, z, w]
 * @returns {number[]}
 *
 * @example quatMul([0, 0, 0, 1], [0, 0.5, 0, 0.8660254]) // [0, 0.5, 0, 0.8660254]
 */
export function quatMul(a, b) {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

/**
 * Pure function. Unit quaternion for a turn of `angle` radians about a unit axis.
 *
 * @param {number[]} axis - Unit [x, y, z]
 * @param {number} angle - Radians
 * @returns {number[]} [x, y, z, w]
 *
 * @example quatAxisAngle([0, 1, 0], Math.PI).map(v => +v.toFixed(3)) // [0, 1, 0, 0]
 */
export function quatAxisAngle(axis, angle) {
  const s = Math.sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
}

/**
 * Pure function. Rotates a vector by a unit quaternion.
 *
 * @param {number[]} q - Unit [x, y, z, w]
 * @param {number[]} v - [x, y, z]
 * @returns {number[]}
 *
 * @example rotate(quatAxisAngle([0, 1, 0], Math.PI / 2), [0, 0, -1]).map(v => +v.toFixed(3)) // [-1, 0, 0]
 */
export function rotate(q, v) {
  const u = [q[0], q[1], q[2]], t = mul(cross(u, v), 2);
  return add(add(v, mul(t, q[3])), cross(u, t));
}

/**
 * Pure function. Scales a quaternion to length 1.
 *
 * @param {number[]} q - [x, y, z, w]
 * @returns {number[]}
 *
 * @example normalizeQuat([0, 0, 0, 2]) // [0, 0, 0, 1]
 */
export function normalizeQuat(q) {
  const n = Math.hypot(q[0], q[1], q[2], q[3]);
  if (n === 0) throw new Error("Cannot normalize the zero quaternion");
  return q.map(v => v / n);
}

/**
 * Pure function. The camera's right, up and forward unit vectors.
 *
 * @param {number[]} quat - Unit [x, y, z, w]
 * @returns {{right: number[], up: number[], fwd: number[]}}
 *
 * @example basis([0, 0, 0, 1]) // {right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1]}
 */
export function basis(quat) {
  return {right: rotate(quat, [1, 0, 0]), up: rotate(quat, [0, 1, 0]), fwd: rotate(quat, [0, 0, -1])};
}

/**
 * Pure function. Quaternion of a camera at `from` looking at `to` with the given world up.
 *
 * @param {number[]} from - Eye position
 * @param {number[]} to - Target position (not equal to from)
 * @param {number[]} [up] - World up, default +Y; must not be parallel to the view direction
 * @returns {number[]} Unit [x, y, z, w]
 *
 * @example lookAt([0, 0, 4], [0, 0, 0]).map(v => +v.toFixed(3)) // [0, 0, 0, 1]
 */
export function lookAt(from, to, up = [0, 1, 0]) {
  const fwd = normalize(sub(to, from));
  const right = normalize(cross(fwd, up));
  const trueUp = cross(right, fwd);
  const [m00, m10, m20] = right, [m01, m11, m21] = trueUp, [m02, m12, m22] = [-fwd[0], -fwd[1], -fwd[2]];
  const trace = m00 + m11 + m22;
  let q;
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4];
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s];
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s];
  }
  return normalizeQuat(q);
}

/**
 * Pure function. Turns a camera by yaw about the world up axis, then pitch about its own right axis.
 *
 * @param {number[]} quat - Unit [x, y, z, w]
 * @param {number} yaw - Radians, positive turns left
 * @param {number} pitch - Radians, positive looks up
 * @returns {number[]} Unit quaternion
 *
 * @example look([0, 0, 0, 1], Math.PI / 2, 0).map(v => +v.toFixed(3)) // [0, 0.707, 0, 0.707]
 */
export function look(quat, yaw, pitch) {
  const yawed = quatMul(quatAxisAngle([0, 1, 0], yaw), quat);
  return normalizeQuat(quatMul(yawed, quatAxisAngle([1, 0, 0], pitch)));
}

/**
 * Pure function. Orbits a camera around the point `dist` in front of it.
 *
 * @param {{pos: number[], quat: number[]}} camera - Camera to turn
 * @param {number} dist - Distance from the camera to the pivot
 * @param {number} yaw - Radians, positive moves the camera to the right of the pivot
 * @param {number} pitch - Radians, positive moves the camera down
 * @returns {{pos: number[], quat: number[]}}
 *
 * @example orbit({pos: [0, 0, 4], quat: [0, 0, 0, 1]}, 4, 0, 0) // {pos: [0, 0, 4], quat: [0, 0, 0, 1]}
 */
export function orbit(camera, dist, yaw, pitch) {
  const pivot = add(camera.pos, mul(basis(camera.quat).fwd, dist));
  const quat = look(camera.quat, yaw, pitch);  // moving the camera right of the pivot turns its view left
  return {pos: sub(pivot, mul(basis(quat).fwd, dist)), quat};
}

/**
 * Pure function. Rolls a camera about its view axis so that its right vector is level again.
 *
 * @param {number[]} quat - Unit [x, y, z, w]
 * @returns {number[]} Unit quaternion with the same view direction
 *
 * @example levelHorizon(quatAxisAngle([0, 0, -1], 0.5)).map(v => +v.toFixed(3)) // [0, 0, 0, 1]
 */
export function levelHorizon(quat) {
  const {fwd} = basis(quat);
  const flat = Math.abs(fwd[1]) > 0.9999;
  return flat ? quat : lookAt([0, 0, 0], fwd);
}

/**
 * Pure function. Spherical interpolation between two unit quaternions along the shorter arc.
 *
 * @param {number[]} a - Unit quaternion at t = 0
 * @param {number[]} b - Unit quaternion at t = 1
 * @param {number} t - 0 to 1
 * @returns {number[]}
 *
 * @example slerp([0, 0, 0, 1], quatAxisAngle([0, 1, 0], Math.PI / 2), 0.5).map(v => +v.toFixed(3)) // [0, 0.383, 0, 0.924]
 */
export function slerp(a, b, t) {
  let cos = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sign = cos < 0 ? -1 : 1;
  cos *= sign;
  const NEARLY_PARALLEL = 0.9995;  // below this angle sin() is too small to divide by safely, so use a straight blend
  if (cos > NEARLY_PARALLEL) return normalizeQuat(a.map((v, i) => v + (sign * b[i] - v) * t));
  const angle = Math.acos(cos), s = Math.sin(angle);
  const wa = Math.sin((1 - t) * angle) / s, wb = Math.sin(t * angle) / s;
  return a.map((v, i) => v * wa + sign * b[i] * wb);
}

/**
 * Pure function. Catmull-Rom spline through p1 and p2 (p0 and p3 are the neighbours), at t in 0..1.
 * Works on numbers or equal-length arrays.
 *
 * @param {number|number[]} p0 - Point before the segment
 * @param {number|number[]} p1 - Segment start
 * @param {number|number[]} p2 - Segment end
 * @param {number|number[]} p3 - Point after the segment
 * @param {number} t - 0 to 1
 * @returns {number|number[]}
 *
 * @example catmullRom(0, 1, 2, 3, 0.5) // 1.5
 * @example catmullRom([0, 0], [1, 0], [2, 1], [3, 1], 1) // [2, 1]
 */
export function catmullRom(p0, p1, p2, p3, t) {
  const one = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  return typeof p1 === "number" ? one(p0, p1, p2, p3) : p1.map((_, i) => one(p0[i], p1[i], p2[i], p3[i]));
}

/**
 * Pure function. Position along a segment when the distance to the surface shrinks (or grows) exponentially:
 * the camera keeps the same relative speed, so a dive from far to very near looks even instead of
 * rushing at the end. With equal distances it is the identity.
 *
 * @param {number} f - Fraction of the segment in time, 0 to 1
 * @param {number} d0 - Distance to the surface at the start (> 0)
 * @param {number} d1 - Distance to the surface at the end (> 0)
 * @returns {number} Fraction of the path travelled, 0 to 1
 *
 * @example zoomFraction(0.5, 1, 1) // 0.5
 * @example zoomFraction(0.5, 1, 0.01).toFixed(3) // "0.909"
 */
export function zoomFraction(f, d0, d1) {
  const ratio = d1 / d0;
  const NEARLY_EQUAL = 1e-6;  // below this log(ratio) cancels; the plain fraction is the limit
  if (Math.abs(ratio - 1) < NEARLY_EQUAL) return f;
  return (1 - Math.pow(ratio, f)) / (1 - ratio);
}

/**
 * Pure function. Makes each quaternion in a list share a hemisphere with its predecessor, so a spline through
 * them does not take the long way round.
 *
 * @param {number[][]} quats - Unit quaternions
 * @returns {number[][]}
 *
 * @example alignQuats([[0, 0, 0, 1], [0, 0, 0, -1]]) // [[0, 0, 0, 1], [0, 0, 0, 1]] (the second is negated)
 */
export function alignQuats(quats) {
  const out = [quats[0]];
  for (let i = 1; i < quats.length; i++) {
    const prev = out[i - 1], q = quats[i];
    out.push(prev[0] * q[0] + prev[1] * q[1] + prev[2] * q[2] + prev[3] * q[3] < 0 ? q.map(v => -v) : q);
  }
  return out;
}

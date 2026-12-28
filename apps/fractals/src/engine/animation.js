/**
 * Keyframe animation. A keyframe is {t, pos, quat, nums, d}: time in seconds, camera position and orientation,
 * a flat snapshot of every animatable number (scene.js snapshotNumbers), and the distance to the nearest surface
 * at the camera. Positions follow a Hermite path with limited tangents (no overshoot into the solid), orientations
 * a smooth quaternion path, and numbers a monotone cubic (they never swing past the keyframe values).
 */
import {alignQuats, normalizeQuat, zoomFraction} from "./camera.js";

/**
 * Pure function. Cubic Hermite blend of two values (numbers or arrays) with end tangents.
 *
 * @param {number|number[]} p0 - Value at s = 0
 * @param {number|number[]} p1 - Value at s = 1
 * @param {number|number[]} m0 - Tangent at s = 0 (change per unit s)
 * @param {number|number[]} m1 - Tangent at s = 1
 * @param {number} s - 0 to 1
 * @returns {number|number[]}
 *
 * @example hermite(0, 1, 0, 0, 0.5) // 0.5
 * @example hermite([0, 0], [2, 4], [0, 0], [0, 0], 1) // [2, 4]
 */
export function hermite(p0, p1, m0, m1, s) {
  const s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  const one = (a, b, c, d) => h00 * a + h10 * c + h01 * b + h11 * d;
  return typeof p0 === "number" ? one(p0, p1, m0, m1) : p0.map((_, i) => one(p0[i], p1[i], m0[i], m1[i]));
}

/**
 * Pure function. Smooth ease: slope 0 at both ends.
 *
 * @param {number} f - 0 to 1
 * @returns {number}
 *
 * @example smoothstep(0.5) // 0.5
 * @example smoothstep(0) // 0
 */
export const smoothstep = f => f * f * (3 - 2 * f);

/**
 * Pure function. Monotone tangent for a number track at an interior key (Fritsch-Carlson): zero at a peak or
 * a dip, otherwise a harmonic mean of the neighbouring slopes. The curve never leaves the range of the keys.
 *
 * @param {number} before - Slope of the segment before the key (units per second)
 * @param {number} after - Slope of the segment after the key
 * @returns {number}
 *
 * @example monotoneTangent(1, 1) // 1
 * @example monotoneTangent(1, -1) // 0
 * @example monotoneTangent(2, 1).toFixed(3) // "1.333"
 */
export function monotoneTangent(before, after) {
  if (before * after <= 0) return 0;
  return 2 * before * after / (before + after);
}

/**
 * Pure function. Position tangent at key i (per second): the central difference, shortened to the length of the
 * shorter neighbouring segment's per-second speed, so the path cannot loop out of a tight dive.
 *
 * @param {number[]} before - Previous position (or this one at the start)
 * @param {number[]} here - This position
 * @param {number[]} after - Next position (or this one at the end)
 * @param {number} dtBefore - Seconds since the previous key (> 0 unless at the start)
 * @param {number} dtAfter - Seconds to the next key (> 0 unless at the end)
 * @returns {number[]} velocity
 *
 * @example positionTangent([0, 0, 0], [1, 0, 0], [2, 0, 0], 1, 1) // [1, 0, 0]
 * @example positionTangent([0, 0, 0], [1, 0, 0], [1, 0, 0], 1, 1) // [0, 0, 0] (the next key is where it already is)
 */
export function positionTangent(before, here, after, dtBefore, dtAfter) {
  const dt = dtBefore + dtAfter;
  if (dt === 0) return [0, 0, 0];
  const central = here.map((_, i) => (after[i] - before[i]) / dt);
  const speedLimit = Math.min(...[[before, dtBefore], [after, dtAfter]].filter(([, d]) => d > 0)
    .map(([other, d]) => Math.hypot(...here.map((v, i) => other[i] - v)) / d));
  const speed = Math.hypot(...central);
  return speed > speedLimit && speed > 0 ? central.map(v => v * speedLimit / speed) : central;
}

/**
 * Pure function. Index of the segment holding time t in a sorted list of keyframes (the last key holds t after it).
 *
 * @param {{t: number}[]} keys - Sorted keyframes
 * @param {number} t - Seconds
 * @returns {number} i, so that keys[i].t <= t < keys[i + 1].t
 *
 * @example segmentIndex([{t: 0}, {t: 2}, {t: 5}], 3) // 1
 * @example segmentIndex([{t: 0}, {t: 2}], 9) // 1
 */
export function segmentIndex(keys, t) {
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1].t <= t) i++;
  return i;
}

/**
 * Pure function. The camera and numbers at time t along a keyframe track.
 *
 * @param {object[]} keys - Keyframes sorted by t; at least one
 * @param {number} t - Seconds
 * @param {{ease?: "flow"|"stop"}} [options] - "flow" keeps moving through keys; "stop" eases to rest at each key
 * @returns {{pos: number[], quat: number[], nums: Object<string, number>}}
 *
 * @example sampleTrack([{t: 0, pos: [0, 0, 0], quat: [0, 0, 0, 1], nums: {a: 0}, d: 1}, {t: 2, pos: [2, 0, 0], quat: [0, 0, 0, 1], nums: {a: 4}, d: 1}], 1, {ease: "stop"}).pos // [1, 0, 0]
 */
export function sampleTrack(keys, t, {ease = "flow"} = {}) {
  if (!keys.length) throw new Error("A track needs at least one keyframe");
  if (keys.length === 1 || t <= keys[0].t) return pick(keys[0]);
  const last = keys[keys.length - 1];
  if (t >= last.t) return pick(last);
  const i = segmentIndex(keys, t), a = keys[i], b = keys[i + 1];
  const span = b.t - a.t, f = (t - a.t) / span;
  const stop = ease === "stop";
  const eased = stop ? smoothstep(f) : f;
  const prev = keys[Math.max(i - 1, 0)], next = keys[Math.min(i + 2, keys.length - 1)];
  const dtBefore = i > 0 ? a.t - prev.t : 0, dtAfter = i + 2 < keys.length ? next.t - b.t : 0;

  const zoomed = zoomFraction(eased, a.d, b.d);  // the same relative speed while the surface gets nearer or farther
  const m0 = stop ? [0, 0, 0] : positionTangent(prev.pos, a.pos, b.pos, dtBefore, span).map(v => v * span);
  const m1 = stop ? [0, 0, 0] : positionTangent(a.pos, b.pos, next.pos, span, dtAfter).map(v => v * span);
  const pos = hermite(a.pos, b.pos, m0, m1, zoomed);

  const quats = alignQuats([prev.quat, a.quat, b.quat, next.quat]);
  const quat = normalizeQuat(quatSpline(quats, eased));

  const nums = {};
  for (const key of Object.keys(a.nums)) {
    if (!(key in b.nums)) { nums[key] = a.nums[key]; continue; }
    const slope = (x, y, dt) => (dt > 0 ? (y - x) / dt : 0);
    const here = slope(a.nums[key], b.nums[key], span);
    const mA = stop ? 0 : monotoneTangent(i > 0 && key in prev.nums ? slope(prev.nums[key], a.nums[key], dtBefore) : here, here);
    const mB = stop ? 0 : monotoneTangent(here, i + 2 < keys.length && key in next.nums ? slope(b.nums[key], next.nums[key], dtAfter) : here);
    nums[key] = hermite(a.nums[key], b.nums[key], mA * span, mB * span, eased);
  }
  return {pos, quat, nums};
}

/**
 * Pure function. The keyframe's own camera and numbers.
 *
 * @param {{pos: number[], quat: number[], nums: object}} key
 * @returns {{pos: number[], quat: number[], nums: object}}
 *
 * @example pick({pos: [1, 2, 3], quat: [0, 0, 0, 1], nums: {a: 1}, t: 0}).pos // [1, 2, 3]
 */
function pick(key) {
  return {pos: [...key.pos], quat: [...key.quat], nums: {...key.nums}};
}

/**
 * Pure function. Quaternion spline through q1 and q2 using q0 and q3 as neighbours (Catmull-Rom on the four
 * components; the caller normalizes). The input quaternions must share a hemisphere (alignQuats).
 *
 * @param {number[][]} quats - [q0, q1, q2, q3]
 * @param {number} t - 0 to 1
 * @returns {number[]}
 *
 * @example quatSpline([[0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1]], 0.5) // [0, 0, 0, 1]
 */
export function quatSpline([q0, q1, q2, q3], t) {
  const one = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  return q1.map((_, i) => one(q0[i], q1[i], q2[i], q3[i]));
}

/**
 * Pure function. Keyframes sorted by time (a new array).
 *
 * @param {{t: number}[]} keys
 * @returns {{t: number}[]}
 *
 * @example sortKeys([{t: 3}, {t: 1}]).map(k => k.t) // [1, 3]
 */
export const sortKeys = keys => [...keys].sort((x, y) => x.t - y.t);

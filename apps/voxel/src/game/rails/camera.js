/**
 * The rider's camera. The view is the cart's frame (forward, up, right) turned by the rider's own look (yaw to the left, pitch up), so
 * it banks in turns, pitches on slopes and turns upside down in a loop. The renderer takes yaw, pitch and roll (three.js Euler order YXZ),
 * so the basis is converted to those angles. Pure functions.
 */
import {vec} from "./track.js";

/** The rider's eyes over the cart's track point, along the cart's up: the seat's height plus a head (seat.js), so the view clears the rim and looks over it. */
export {EYE_HEIGHT} from "./seat.js";

const {cross, dot, unit: norm} = vec;
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/**
 * Pure function. The camera basis for a cart frame and a look: `forward` and `up` are the cart's, `yaw` turns left, `pitch` looks up.
 *
 * @param {number[]} forward - unit direction of travel
 * @param {number[]} up - unit up of the cart
 * @param {number} yaw - radians, positive to the left
 * @param {number} pitch - radians, positive up
 * @returns {{right: number[], up: number[], back: number[]}}
 *
 * @example viewBasis([0, 0, -1], [0, 1, 0], 0, 0) // {right: [1, 0, 0], up: [0, 1, 0], back: [0, 0, 1]}
 */
export function viewBasis(forward, up, yaw, pitch) {
  const right = norm(cross(forward, up)), cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const f1 = add(scale(forward, cy), scale(right, -sy)), r1 = add(scale(right, cy), scale(forward, sy));
  const f2 = add(scale(f1, cp), scale(up, sp)), u2 = add(scale(up, cp), scale(f1, -sp));
  return {right: r1, up: u2, back: scale(f2, -1)};
}

/**
 * Pure function. The renderer's angles of a camera basis: {yaw (left positive), pitch (up positive), roll}.
 *
 * @example eulerYXZ({right: [0, 0, -1], up: [0, 1, 0], back: [1, 0, 0]}) // {yaw: Math.PI / 2, pitch: 0, roll: 0}: looking west
 * @example eulerYXZ({right: [1, 0, 0], up: [0, -1, 0], back: [0, 0, -1]}).roll // upside down looking south: roll is half a turn
 */
export function eulerYXZ({right, up, back}) {
  const pitch = Math.asin(-Math.max(-1, Math.min(1, back[1])));
  if (Math.abs(back[1]) < 0.9999999) return {yaw: Math.atan2(back[0], back[2]), pitch, roll: Math.atan2(right[1], up[1])};
  return {yaw: Math.atan2(-right[2], right[0]), pitch, roll: 0}; // looking straight up or down: roll folds into yaw
}

/** The cosine of a view turned exactly sideways is float noise this small; below it the view faces neither end of the track. */
const SIDEWAYS = 1e-9;

/**
 * Pure function. Which end of the track the rider's view looks toward: +1 for the cart's end 1, -1 for end 0. The view is the smoothed frame turned by the
 * rider's look yaw, so looking over the shoulder (yaw about PI) flips it. Exactly sideways counts as the way the frame points.
 *
 * @param {number} yaw - rider's look yaw relative to the frame (radians)
 * @param {number[]} frameT - unit tangent of the view frame
 * @param {number[]} cartT - unit tangent of the track under the cart (toward its end 1)
 * @returns {1|-1}
 * @example lookAlong(0, [0, 0, -1], [0, 0, -1]) // 1
 * @example lookAlong(Math.PI, [0, 0, -1], [0, 0, -1]) // -1  (looking backwards)
 * @example lookAlong(Math.PI, [0, 0, 1], [0, 0, -1]) // 1  (frame points the other way, and so does the view)
 */
export function lookAlong(yaw, frameT, cartT) {
  const c = Math.cos(yaw);
  return (dot(frameT, cartT) < 0 ? -1 : 1) * (Math.abs(c) < SIDEWAYS ? 1 : Math.sign(c));
}

/**
 * Pure function. Moves a frame toward a new one by `k` (0..1) and makes it orthonormal again: the smoothed frame of the camera,
 * so a sharp change of direction (the foot of a slope) turns the view over a moment instead of in one frame.
 *
 * @param {{t: number[], u: number[]}} from @param {{t: number[], u: number[]}} to
 * @example blendFrame({t: [0, 0, -1], u: [0, 1, 0]}, {t: [0, 1, 0], u: [0, 0, 1]}, 0.5).t // about [0, 0.38, -0.92]
 */
export function blendFrame(from, to, k) {
  const t = norm(add(scale(from.t, 1 - k), scale(to.t, k))), u0 = add(scale(from.u, 1 - k), scale(to.u, k));
  return {t, u: norm(add(u0, scale(t, -dot(u0, t))))};
}

// Camera helpers: presets, fitting, eased spherical interpolation. Pure.

/**
 * Camera directions (from the box centre toward the camera) in MATH coordinates.
 * iso: x points right-and-toward the viewer, y away, z up. top keeps a tiny -y so the view has a defined
 * "up" (math +y up on screen) instead of the degenerate straight-down orbit.
 */
export const PRESETS = {
  iso: [0.95, -1.7, 0.95],
  top: [0, -1e-4, 1],
  front: [0, -1, 0],
  side: [1, 0, 0],
};

/**
 * Pure function. Math direction -> world direction (world = (x, z, -y), see transform.js), normalized.
 *
 * @param {number[]} d - [x, y, z] math
 * @returns {number[]} [X, Y, Z] world unit vector
 *
 * @example mathDirToWorld([0, -1, 0]) // [0, 0, 1]
 */
export function mathDirToWorld([x, y, z]) {
  const len = Math.hypot(x, y, z);
  return [x / len, z / len, -y / len || 0];
}

/**
 * Pure function. Ease-in-out cubic on [0, 1].
 *
 * @example easeInOutCubic(0.5) // 0.5
 * @example easeInOutCubic(0.25) // 0.0625
 */
export function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

/**
 * Pure function. Interpolates angles along the shorter way round.
 *
 * @example lerpAngle(3, -3, 0.5) // ≈ ±3.1416 (crosses π instead of passing through 0)
 */
export function lerpAngle(a, b, t) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * t;
}

/**
 * Pure function. Interpolated camera state between two states, t in [0, 1] already eased.
 * States are {target: [x,y,z], radius, theta, phi, zoom} (spherical about the target, three.js convention).
 *
 * @example lerpCamera({target: [0,0,0], radius: 2, theta: 0, phi: 1, zoom: 1}, {target: [2,0,0], radius: 4, theta: 1, phi: 1, zoom: 3}, 0.5)
 * // {target: [1,0,0], radius: 3, theta: 0.5, phi: 1, zoom: 2}
 */
export function lerpCamera(a, b, t) {
  const lerp = (x, y) => x + (y - x) * t;
  return {
    target: a.target.map((v, i) => lerp(v, b.target[i])),
    radius: lerp(a.radius, b.radius),
    theta: lerpAngle(a.theta, b.theta, t),
    phi: lerp(a.phi, b.phi),
    zoom: lerp(a.zoom, b.zoom),
  };
}

/**
 * Pure function. Framing of a point set seen from direction `dir` (target at the origin): the perspective
 * camera distance and the orthographic half-height at which every point is inside the view with `margin`.
 * Camera basis as in three.js lookAt: z = dir, x = up × z, y = z × x.
 *
 * @param {number[][]} points - [[x, y, z], ...] relative to the target, world
 * @param {number[]} dir - unit vector from target toward the camera
 * @param {number[]} up - camera up hint
 * @param {number} fovDeg - vertical field of view
 * @param {number} aspect - width / height
 * @param {number} margin - 1 = touching the frame
 * @returns {{distance: number, halfHeight: number}}
 *
 * @example fitPoints([[1, 1, 0], [-1, -1, 0]], [0, 0, 1], [0, 1, 0], 90, 1, 1) // {distance: 1, halfHeight: 1}
 */
export function fitPoints(points, dir, up, fovDeg, aspect, margin) {
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => a.map((v) => v / Math.hypot(...a));
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const z = unit(dir), x = unit(cross(up, z)), y = cross(z, x);
  const tanV = Math.tan((fovDeg * Math.PI) / 360);
  let distance = 0, halfHeight = 0;
  for (const p of points) {
    const [px, py, pz] = [dot(p, x), dot(p, y), dot(p, z)];
    const extent = Math.max(Math.abs(px) / aspect, Math.abs(py)) * margin; // half-height this point needs
    distance = Math.max(distance, pz + extent / tanV);
    halfHeight = Math.max(halfHeight, extent);
  }
  return {distance, halfHeight};
}

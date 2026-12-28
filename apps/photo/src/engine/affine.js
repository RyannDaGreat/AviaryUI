// 2D affine transforms as [a, b, c, d, e, f] (the canvas setTransform order): x' = a·x + c·y + e, y' = b·x + d·y + f.
// All functions are pure.

/** Pure function. The identity transform. @example IDENTITY // [1, 0, 0, 1, 0, 0] */
export const IDENTITY = Object.freeze([1, 0, 0, 1, 0, 0]);

/**
 * Pure function. Compose: apply `n` first, then `m` (m · n).
 *
 * @example multiply(translate(10, 0), scale(2, 2)) // [2, 0, 0, 2, 10, 0]  (scale, then move right 10)
 */
export function multiply(m, n) {
  return [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

/**
 * Pure function. The inverse transform. Throws when the transform is singular (zero scale).
 *
 * @example invert([2, 0, 0, 2, 10, 0]) // [0.5, 0, 0, 0.5, -5, 0]
 */
export function invert(m) {
  const det = m[0] * m[3] - m[1] * m[2];
  if (Math.abs(det) < 1e-12) throw new Error("Transform has zero area and cannot be inverted");
  return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
}

/**
 * Pure function. Transform a point.
 *
 * @example apply([2, 0, 0, 2, 10, 0], {x: 1, y: 1}) // {x: 12, y: 2}
 */
export function apply(m, p) {
  return {x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5]};
}

/** Pure function. A move. @example translate(3, 4) // [1, 0, 0, 1, 3, 4] */
export function translate(x, y) { return [1, 0, 0, 1, x, y]; }

/** Pure function. A scale about the origin. @example scale(2, 3) // [2, 0, 0, 3, 0, 0] */
export function scale(sx, sy) { return [sx, 0, 0, sy, 0, 0]; }

/**
 * Pure function. A rotation about the origin by `angle` radians (clockwise on screen, since y points down).
 *
 * @example rotate(Math.PI / 2).map(v => Math.round(v)) // [0, 1, -1, 0, 0, 0]
 */
export function rotate(angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [c, s, -s, c, 0, 0];
}

/**
 * Pure function. Bounds of a w×h rectangle at the origin after the transform.
 *
 * @example transformedBounds(scale(2, 2), 10, 5) // {x: 0, y: 0, w: 20, h: 10}
 */
export function transformedBounds(m, w, h) {
  const corners = [{x: 0, y: 0}, {x: w, y: 0}, {x: 0, y: h}, {x: w, y: h}].map(p => apply(m, p));
  const xs = corners.map(p => p.x), ys = corners.map(p => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return {x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y};
}

/**
 * Pure function. Column-major 3×3 matrix for a GLSL mat3 uniform.
 *
 * @example toMat3([2, 0, 0, 2, 10, 0]) // Float32Array [2, 0, 0, 0, 2, 0, 10, 0, 1]
 */
export function toMat3(m) {
  return new Float32Array([m[0], m[1], 0, m[2], m[3], 0, m[4], m[5], 1]);
}

/**
 * Pure function. The transform from document pixels to the UV of a texture covering `rect` (document pixels).
 *
 * @example docToUv({x: 10, y: 0, w: 100, h: 50}) // [0.01, 0, 0, 0.02, -0.1, 0]
 */
export function docToUv(rect) {
  return [1 / rect.w, 0, 0, 1 / rect.h, -rect.x / rect.w, -rect.y / rect.h];
}

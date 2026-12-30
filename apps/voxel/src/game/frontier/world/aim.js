/**
 * Which resident the crosshair means. A figure is a thin target far away and moves, so an exact ray often slips past it; the player means the one the crosshair is nearest to.
 */

/** Radians the crosshair may be off a resident's middle and still mean them (about 1.7 degrees; invented, not approved by owner). */
export const AIM_TOLERANCE = 0.03;

/**
 * Pure function. The index of the point nearest to the aim line within `tolerance` radians of the direction, or -1.
 *
 * @param {number[]} eye - [x, y, z] @param {number[]} dir - unit vector (x, y, z) @param {number[][]} points - [[x, y, z], ...] @param {number} tolerance - radians
 * @returns {number} index into points, or -1
 * @example nearestToAim([0, 0, 0], [0, 0, 1], [[1, 0, 10], [0, 0.1, 10], [0, 0, -5]], 0.03) // 1  (0.01 rad off; the first is 0.1 rad off, the third is behind)
 * @example nearestToAim([0, 0, 0], [0, 0, 1], [[5, 0, 10]], 0.03) // -1
 */
export function nearestToAim(eye, dir, points, tolerance) {
  let best = -1, bestAngle = tolerance;
  points.forEach((p, i) => {
    const d = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]], len = Math.hypot(...d);
    if (len < 1e-6) return;
    const angle = Math.acos(Math.min(1, Math.max(-1, (d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2]) / len)));
    if (angle <= bestAngle) { best = i; bestAngle = angle; }
  });
  return best;
}

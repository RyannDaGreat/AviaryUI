/**
 * Where an audience stands: rings round the stage, on the side the performer faces. Pure; the gnomes that walk to the spots are moved by performers/runtime.js.
 *
 * Yaw convention (as everywhere in the game): yaw 0 faces -z, so a gnome at yaw faces (-sin yaw, -cos yaw) in (x, z).
 */

/** Blocks from the stage to the first ring, and between two rings and between two neighbours of a ring: about two gnome widths (a gnome is 0.6 wide), so a ring does not overlap itself. */
export const RING_START = 2.4, SPACING = 1.2;
/** Radians of the half circle in front of the performer where the audience stands (a bit over a half circle, so a listener may stand a little beside the performer). */
export const ARC = 1.15 * Math.PI;
/** Blocks from the stage within which an idle gnome is called to listen: about one plaza (alive/villages.js VILLAGE_RADIUS is 48 for a village; a plaza is smaller). */
export const CROWD_RADIUS = 20;

/**
 * Pure function. How many spots ring number `ring` holds (ring 0 is the nearest): as many as fit on its arc at SPACING.
 *
 * @param {number} ring - 0, 1, 2 ...
 * @returns {number}
 * @example ringCapacity(0) // 7
 * @example ringCapacity(1) > ringCapacity(0) // true (a wider ring holds more)
 */
export const ringCapacity = ring => Math.max(1, Math.floor(ARC * (RING_START + ring * SPACING) / SPACING));

/**
 * Pure function. The offset [dx, dz] from the stage of the audience spot number `k` (0 is the nearest, straight in front; the spots fill the rings from the inside, each ring from its
 * middle outward, left and right in turn). There is no last spot: the rings grow with the crowd.
 *
 * @param {number} k - spot number, 0 and up @param {number} face - the performer's yaw
 * @returns {number[]} [dx, dz] in blocks
 *
 * @example ringSpot(0, 0).map(n => +n.toFixed(2)) // [0, -2.4] (a performer facing -z has its first listener straight ahead at 2.4 blocks)
 * @example ringSpot(0, Math.PI / 2).map(n => +n.toFixed(2)) // [-2.4, 0] (facing -x)
 * @example new Set(Array.from({length: 40}, (_, k) => ringSpot(k, 0).map(n => n.toFixed(2)).join())).size // 40 (every spot is its own)
 */
export function ringSpot(k, face) {
  let ring = 0, left = k;
  while (left >= ringCapacity(ring)) left -= ringCapacity(ring++);
  const cap = ringCapacity(ring), radius = RING_START + ring * SPACING, step = ARC / cap;
  const slot = Math.ceil(left / 2) * (left % 2 ? 1 : -1), angle = slot * step; // 0, +1, -1, +2, -2 ... from the middle
  const dir = face + angle;
  return [-Math.sin(dir) * radius, -Math.cos(dir) * radius];
}

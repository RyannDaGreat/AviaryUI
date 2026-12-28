/**
 * Corridor ribs: the structural frames of a spaceship corridor, repeated every `spacing` metres down -Z. Also exports
 * the corridor's cross-section, shared by the other corridor-* generators so every part lines up.
 */
import * as THREE from "three";
import {mergeOrThrow} from "./pool-basin.js";

const BEVEL_SEGMENTS = 3;   // enough for the rib edges to catch a rounded highlight

/**
 * Pure function. The corridor's cross-section as an open polyline from the left floor corner, up the left wall,
 * across the chamfered ceiling and down to the right floor corner (clockwise, so the left normal points outwards).
 *
 * Args:
 *   width (number): wall to wall, metres
 *   height (number): floor to ceiling, metres
 *   chamfer (number): size of the 45° cut at each top corner, metres
 *
 * Returns:
 *   [[x, y]]: 6 points
 *
 * Examples:
 *   >>> // corridorProfile(3, 2.8, 0.6) -> [[-1.5, 0], [-1.5, 2.2], [-0.9, 2.8], [0.9, 2.8], [1.5, 2.2], [1.5, 0]]
 */
export function corridorProfile(width, height, chamfer) {
  const w = width / 2;
  return [[-w, 0], [-w, height - chamfer], [-w + chamfer, height], [w - chamfer, height], [w, height - chamfer], [w, 0]];
}

/**
 * Pure function. Offsets an open polyline sideways with mitred corners; positive distance moves along the left normal
 * (outwards for corridorProfile). End points move perpendicular to their segment.
 *
 * Args:
 *   points ([[x, y]])
 *   distance (number): metres
 *
 * Returns:
 *   [[x, y]]
 *
 * Examples:
 *   >>> // offsetPolyline([[0, 0], [0, 1], [1, 1]], 0.1) -> [[-0.1, 0], [-0.1, 1.1], [1, 1.1]]
 */
export function offsetPolyline(points, distance) {
  const normal = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy); return [-dy / length, dx / length]; };
  return points.map((point, i) => {
    const before = i > 0 ? normal(points[i - 1], point) : null, after = i < points.length - 1 ? normal(point, points[i + 1]) : null;
    if (!before || !after) { const n = before ?? after; return [point[0] + n[0] * distance, point[1] + n[1] * distance]; }
    const sum = [before[0] + after[0], before[1] + after[1]], length = Math.hypot(...sum), mid = [sum[0] / length, sum[1] / length];
    const miter = distance / (mid[0] * before[0] + mid[1] * before[1]);
    return [point[0] + mid[0] * miter, point[1] + mid[1] * miter];
  });
}

/**
 * Pure function. Profile segments as {start, end, length, normal (inwards), mid}, for placing parts along walls and ceiling.
 *
 * Examples:
 *   >>> // profileSegments(corridorProfile(3, 2.8, 0.6))[0] -> {start: [-1.5, 0], end: [-1.5, 2.2], length: 2.2, normal: [1, 0], ...}
 */
export function profileSegments(points) {
  return points.slice(0, -1).map((start, i) => {
    const end = points[i + 1], dx = end[0] - start[0], dy = end[1] - start[1], length = Math.hypot(dx, dy);
    return {start, end, length, direction: [dx / length, dy / length], normal: [dy / length, -dx / length], mid: [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2]};
  });
}

/**
 * Pure function. Number of bays in a corridor length (at least one).
 *
 * Examples:
 *   >>> // bayCount(14.4, 1.2) -> 12
 */
export function bayCount(length, spacing) {
  return Math.max(1, Math.round(length / spacing));
}

export default {
  name: "corridor-ribs",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Corridor ribs",
  params: {width: 3, height: 2.8, chamfer: 0.6, length: 14.4, spacing: 1.2, depth: 0.16, embed: 0.06, thickness: 0.24, bevel: 0.025},
  /**
   * Pure function. One U-shaped frame at z = 0 and one every `spacing` down to z = -length.
   *
   * Args:
   *   width, height, chamfer (number): the cross-section (see corridorProfile)
   *   length, spacing (number): corridor length and rib pitch, metres
   *   depth (number): how far a rib stands proud of the walls, metres
   *   embed (number): how far it reaches into the walls, metres (hides the joint)
   *   thickness (number): rib size along the corridor, metres
   *   bevel (number): edge rounding, metres
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({...defaults}) -> 13 frames, 1.2 m apart
   */
  build({width, height, chamfer, length, spacing, depth, embed, thickness, bevel}) {
    const profile = corridorProfile(width, height, chamfer);
    const outer = offsetPolyline(profile, embed - bevel), inner = offsetPolyline(profile, -depth + bevel);  // ExtrudeGeometry bevels grow the outline: shrink by the bevel to keep the stated size
    const shape = new THREE.Shape([...outer, ...inner.reverse()].map(([x, y]) => new THREE.Vector2(x, y)));
    const rib = new THREE.ExtrudeGeometry(shape, {depth: thickness - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: BEVEL_SEGMENTS, curveSegments: 1});
    rib.translate(0, 0, -thickness / 2 + bevel);
    const ribs = [];
    for (let i = 0; i <= bayCount(length, spacing); i++) ribs.push(rib.clone().translate(0, 0, -i * spacing));
    return mergeOrThrow(ribs);
  },
};

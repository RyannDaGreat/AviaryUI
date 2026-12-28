/** Chess king: the tallest turned piece, a crown with a domed top, and a beveled cross pattée standing on it. */
import * as THREE from "three";
import {collarGroups, extrudeShape, finishPiece, footGroups, joinGroups, revolve, sampleProfile} from "./chess-base.js";

const FOOT_RADIUS = 19;    // mm: a king's base is ~38 mm across
const CROWN_TOP = 81.4;    // mm: the flat top of the turned part, where the cross stands
const CROSS_DEPTH = 3.6;   // mm: thickness of the cross
const CROSS_BEVEL = 0.6;   // mm
const SEAM_GAP = 0.02;     // mm: the cross floats this far above the crown so the two closed shells never overlap

/**
 * Pure function. The king's profile groups in mm, bottom to top.
 *
 * Examples:
 *   >>> // kingGroups().at(-1) -> [[3.4, 81.4], [0, 81.4]]
 */
function kingGroups() {
  const foot = footGroups(FOOT_RADIUS);
  const stem = [[foot.top, [10.6, 18], [7.6, 36], [6.6, 50]]];
  const collar = collarGroups([6.6, 50], 11.8, 2.8, 9.0);
  const bead = [[collar.top, [10.0, collar.top[1] + 1.0], [9.0, collar.top[1] + 2.0]], [[9.0, collar.top[1] + 2.0], [6.4, collar.top[1] + 2.8]]];
  const y = collar.top[1] + 2.8;
  return joinGroups(foot, stem, collar, bead, [
    [[6.4, y], [7.2, y + 3.4], [9.6, 70], [11.0, 75]],          // flaring crown
    [[11.0, 75], [11.4, 76.1], [10.6, 77.0]],                   // rounded rim
    [[10.6, 77.0], [8.2, 77.7], [5.2, 79.2], [3.7, 80.4]],      // domed top
    [[3.7, 80.4], [3.4, CROWN_TOP]],
    [[3.4, CROWN_TOP], [0, CROWN_TOP]],
  ]);
}

/**
 * Pure function. A cross pattée outline in mm (arms flare towards their ends), base at y = 0.
 *
 * Returns:
 *   THREE.Shape
 *
 * Examples:
 *   >>> // crossShape().getPoints().length -> 13 (a closed 12-gon)
 */
function crossShape() {
  const centre = 7.6, waist = 1.3, end = 2.3, arm = 5.2, top = 12.6;  // mm
  const outline = [[-1.9, 0], [1.9, 0], [waist, centre - waist], [arm, centre - end], [arm, centre + end * 0.9], [waist, centre + waist],
    [end, top], [-end, top], [-waist, centre + waist], [-arm, centre + end * 0.9], [-arm, centre - end], [-waist, centre - waist]];
  return new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
}

export default {
  name: "chess-king",
  label: "Chess king",
  params: {height: 0.095, segments: 128},  // a tournament king is ~9.5 cm tall
  /**
   * Pure function. The king geometry, standing on y = 0, the cross's face towards +Z.
   *
   * Args:
   *   params ({height (m), segments (steps around)})
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({height: 0.095, segments: 128}).boundingBox.max.y -> 0.095
   */
  build({height, segments}) {
    const cross = extrudeShape(crossShape(), CROSS_DEPTH, CROSS_BEVEL, {curveSegments: 1});
    cross.translate(0, CROWN_TOP + CROSS_BEVEL + SEAM_GAP, 0);
    return finishPiece([revolve(sampleProfile(kingGroups()), segments), cross], height);
  },
};

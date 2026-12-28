/**
 * Chess knight: a turned foot carrying a horse head. The head is the side silhouette of a Staunton knight (arched neck,
 * mane, ears, muzzle with an open mouth) extruded with a rounded bevel, like a cut-glass knight. Snout faces
 * +X. (The flat sides are not tapered: bending the extrusion's large cap triangles would facet the glass.)
 */
import * as THREE from "three";
import {extrudeShape, finishPiece, footGroups, joinGroups, revolve, sampleProfile} from "./chess-base.js";

const FOOT_RADIUS = 16;   // mm: a knight's base is ~32 mm across
const PLINTH_TOP = 14.6;  // mm: the flat top of the turned part, where the head stands
const HEAD_DEPTH = 15;    // mm: thickness of the head at the neck
const HEAD_BEVEL = 1.4;   // mm: rounding of the head's edges (an inset "pillow" bevel folds over in the narrow mouth and ears)
const SEAM_GAP = 0.02;    // mm: the head floats this far above the plinth so the two closed shells never overlap

/**
 * Pure function. The horse head silhouette in mm (y = 0 at the bottom of the neck, snout towards +X).
 *
 * Returns:
 *   THREE.Shape
 *
 * Examples:
 *   >>> // headShape().getPoints().length -> a closed outline of ~150 points, 46 mm tall
 */
function headShape() {
  const v = (x, y) => new THREE.Vector2(x, y);
  const shape = new THREE.Shape();
  shape.moveTo(8.5, 0);
  shape.splineThru([v(9.2, 5), v(8.4, 11), v(6.6, 16), v(8.6, 20), v(13.8, 23.4), v(19.2, 25.4), v(21.7, 26.6), v(22.4, 27.5)]);  // chest, throat, jaw, chin
  shape.lineTo(22.3, 28.3);                                                     // lip (keeps the chin corner blunt enough for the bevel)
  shape.lineTo(17.6, 29.8);                                                     // open mouth
  shape.lineTo(22.2, 32.1);
  shape.splineThru([v(21.6, 33.2), v(19.6, 35.2), v(15.8, 37.4), v(11.8, 39.8), v(8.6, 41.8)]);  // nose and the bridge up to the forehead
  shape.lineTo(6.9, 45.6);                                                      // ear
  shape.lineTo(4.4, 47.6);
  shape.lineTo(2.6, 43.6);
  shape.splineThru([v(-1.2, 43.0), v(-4.6, 40.6), v(-6.4, 39.4)]);              // poll and the top of the mane
  shape.lineTo(-6.0, 37.6);                                                     // mane locks: small steps down the back
  shape.splineThru([v(-8.4, 35.6), v(-9.6, 33.0)]);
  shape.lineTo(-9.0, 31.4);
  shape.splineThru([v(-11.0, 28.6), v(-12.0, 25.2)]);
  shape.lineTo(-11.4, 23.6);
  shape.splineThru([v(-12.6, 19.4), v(-12.6, 13.0), v(-11.6, 6.0), v(-10.6, 0)]);
  shape.lineTo(8.5, 0);
  return shape;
}

/**
 * Pure function. The turned part's profile groups in mm.
 *
 * Examples:
 *   >>> // plinthGroups().at(-1) -> [[12.4, 14.6], [0, 14.6]]
 */
function plinthGroups() {
  const foot = footGroups(FOOT_RADIUS);
  return joinGroups(foot, [
    [foot.top, [10.4, 10.5], [11.5, 12.2], [12.6, 13.2]],
    [[12.6, 13.2], [12.85, 13.9], [12.4, PLINTH_TOP]],
    [[12.4, PLINTH_TOP], [0, PLINTH_TOP]],
  ]);
}

export default {
  name: "chess-knight",
  label: "Chess knight",
  params: {height: 0.06, segments: 96},  // a tournament knight is ~6 cm tall
  /**
   * Pure function. The knight geometry, standing on y = 0, snout towards +X.
   *
   * Args:
   *   params ({height (m), segments (steps around the foot)})
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({height: 0.06, segments: 96}).boundingBox.max.y -> 0.06
   */
  build({height, segments}) {
    const head = extrudeShape(headShape(), HEAD_DEPTH, HEAD_BEVEL, {curveSegments: 16});
    head.translate(0, PLINTH_TOP + HEAD_BEVEL + SEAM_GAP, 0);  // the bevel grows the outline by HEAD_BEVEL, below y = 0 too
    return finishPiece([revolve(sampleProfile(plinthGroups()), segments), head], height);
  },
};

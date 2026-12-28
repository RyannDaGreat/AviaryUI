/** Chess rook: a turned tower with a hollow top whose rim is cut into crenellations (carved by deforming the lathe mesh). */
import {finishPiece, footGroups, joinGroups, revolve, sampleProfile, smoothstep} from "./chess-base.js";

const FOOT_RADIUS = 16;     // mm: a rook's base is ~32 mm across
const TURRET_RADIUS = 11.6; // mm: outer wall of the turret
const WALL = 3.0;           // mm: turret wall thickness
const TOP = 52;             // mm: top of the merlons
const RECESS_FLOOR = 45.5;  // mm: floor inside the turret
const NOTCH_DEPTH = 4.5;    // mm: how deep the crenels cut down
const NOTCH_BAND = 1.5;     // mm: wall below the crenel floor that stretches to make room (keeps the mesh closed)
const MERLONS = 6;
const CRENEL_FRACTION = 0.34;  // share of each merlon period that is cut away
const CRENEL_EDGE = 0.03;      // share of a period over which a crenel's side ramps; with 120 steps around this is ~1 step: a crisp cut

/**
 * Pure function. The rook's profile groups in mm, bottom to top (the merlons come from the deform).
 *
 * Examples:
 *   >>> // rookGroups().at(-1) -> [[8.6, 45.5], [0, 45.5]] (the recess floor)
 */
function rookGroups() {
  const foot = footGroups(FOOT_RADIUS), inner = TURRET_RADIUS - WALL;
  return joinGroups(foot, [
    [foot.top, [10.1, 12], [9.5, 24], [9.7, 34], [10.6, 37]],          // tower, waisted
    [[10.6, 37], [12.6, 37.6]],                                         // ledge under the parapet
    [[12.6, 37.6], [13.0, 38.9], [12.6, 40.2]],                         // rounded band
    [[12.6, 40.2], [TURRET_RADIUS, 40.8]],
    [[TURRET_RADIUS, 40.8], [TURRET_RADIUS, TOP]],                      // turret wall
    [[TURRET_RADIUS, TOP], [inner, TOP]],                               // rim
    [[inner, TOP], [inner, RECESS_FLOOR]],                              // inner wall
    [[inner, RECESS_FLOOR], [0, RECESS_FLOOR]],
  ]);
}

/**
 * Pure function. 1 inside a crenel (the gap between merlons), 0 on a merlon, with a short smooth ramp between.
 *
 * Args:
 *   angle (number): radians around the axis
 *
 * Returns:
 *   number in [0, 1]
 *
 * Examples:
 *   >>> // crenel(Math.PI / 6 * CRENEL_FRACTION) -> 1 (middle of the first crenel)
 */
function crenel(angle) {
  const phase = ((angle * MERLONS / (2 * Math.PI)) % 1 + 1) % 1;
  return smoothstep(0, CRENEL_EDGE, phase) * smoothstep(CRENEL_FRACTION, CRENEL_FRACTION - CRENEL_EDGE, phase);
}

/**
 * Command (mutates p). Lowers the top band of the turret inside the crenels: vertices between the band bottom and the
 * top are squeezed down so the rim sits NOTCH_DEPTH lower there.
 *
 * Args:
 *   p (THREE.Vector3): vertex in mm, mutated
 *   angle (number): radians around the axis
 */
function cutCrenels(p, angle) {
  const bottom = TOP - NOTCH_DEPTH - NOTCH_BAND;
  if (p.y <= bottom) return;
  const squeezed = bottom + (p.y - bottom) * NOTCH_BAND / (NOTCH_BAND + NOTCH_DEPTH);
  p.y += (squeezed - p.y) * crenel(angle);
}

export default {
  name: "chess-rook",
  label: "Chess rook",
  params: {height: 0.055, segments: 120},  // a tournament rook is ~5.5 cm tall
  /**
   * Pure function. The rook geometry, standing on y = 0.
   *
   * Args:
   *   params ({height (m), segments (steps around; a multiple of 6 x 20 keeps the crenels crisp)})
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({height: 0.055, segments: 120}).boundingBox.max.y -> 0.055
   */
  build({height, segments}) {
    return finishPiece([revolve(sampleProfile(rookGroups()), segments, cutCrenels)], height);
  },
};

/** Chess pawn: a turned Staunton pawn (foot, tapered stem, collar, ball head), a closed solid for glass. */
import {arc, collarGroups, finishPiece, footGroups, joinGroups, revolve, sampleProfile} from "./chess-base.js";

const FOOT_RADIUS = 14;   // mm: a tournament pawn's base is ~28 mm across
const HEAD_RADIUS = 9.5;  // mm
const NECK_RADIUS = 3.9;  // mm: where the head ball meets the collar

/**
 * Pure function. The pawn's profile groups in mm, bottom to top.
 *
 * Returns:
 *   groups for sampleProfile
 *
 * Examples:
 *   >>> // pawnGroups().at(-1).at(-1) -> [0, 44.36] (the top of the head, up to rounding)
 */
function pawnGroups() {
  const foot = footGroups(FOOT_RADIUS);
  const stem = [[foot.top, [7.0, 13.5], [5.6, 19], [5.2, 22]]];
  const collar = collarGroups([5.2, 22], 9.0, 2.2, 4.4);
  const neckTop = [NECK_RADIUS, collar.top[1] + 1.1];
  const start = -Math.acos(NECK_RADIUS / HEAD_RADIUS) * 180 / Math.PI;
  const headCentre = neckTop[1] + HEAD_RADIUS * Math.sin(-start * Math.PI / 180);
  return joinGroups(foot, stem, collar, [[collar.top, neckTop]], [arc(0, headCentre, HEAD_RADIUS, start, 90, 48)]);
}

export default {
  name: "chess-pawn",
  label: "Chess pawn",
  params: {height: 0.05, segments: 96},  // a tournament pawn is ~5 cm tall
  /**
   * Pure function. The pawn geometry, standing on y = 0.
   *
   * Args:
   *   params ({height (m), segments (steps around)})
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({height: 0.05, segments: 96}).boundingBox.max.y -> 0.05
   */
  build({height, segments}) {
    return finishPiece([revolve(sampleProfile(pawnGroups()), segments)], height);
  },
};

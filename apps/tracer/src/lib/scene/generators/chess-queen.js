/** Chess queen: a tall turned Staunton queen with a flared crown whose rim rises into points, each tipped with a ball. */
import * as THREE from "three";
import {arc, collarGroups, finishPiece, footGroups, joinGroups, revolve, sampleProfile, smoothstep} from "./chess-base.js";

const FOOT_RADIUS = 18;      // mm: a queen's base is ~36 mm across
const CROWN_POINTS = 8;
const POINT_LIFT = 5.5;      // mm: how far the crown's points rise above its rim
const POINT_SHARPNESS = 1.6; // exponent on the zigzag: > 1 makes the valleys round and the points narrow
const LIFT_FROM = 63;        // mm: the crown starts rising into its points above this height
const RIM_TOP = 73.6;        // mm: top of the crown's rim
const RIM_RADIUS = 10.6;     // mm: where the balls sit, on the rim's crest
const INNER_RADIUS = 7.0;    // mm: the dish and the dome inside the crown do not rise
const BALL_RADIUS = 1.7;     // mm
const FINIAL_RADIUS = 2.8;   // mm

/**
 * Pure function. The queen's profile groups in mm, bottom to top.
 *
 * Examples:
 *   >>> // queenGroups().at(-1).at(-1) -> [0, 83.0] (the top of the finial, up to rounding)
 */
function queenGroups() {
  const foot = footGroups(FOOT_RADIUS);
  const stem = [[foot.top, [10.2, 16], [7.6, 32], [6.2, 46]]];
  const collar = collarGroups([6.2, 46], 11.2, 2.6, 8.6);
  const bead = [[collar.top, [9.6, collar.top[1] + 1.0], [8.6, collar.top[1] + 2.0]], [[8.6, collar.top[1] + 2.0], [5.8, collar.top[1] + 2.6]]];
  const y = collar.top[1] + 2.6;
  const crown = [
    [[5.8, y], [6.5, y + 3], [8.4, LIFT_FROM + 1], [10.4, 70], [11.4, 72.4]],   // flaring cup
    [[11.4, 72.4], [11.3, 73.3], [RIM_RADIUS, RIM_TOP], [9.6, 73.5]],           // rounded rim
    [[9.6, 73.5], [6.6, 72.2], [3.8, 72.4]],                                     // dish inside the crown
    [[3.8, 72.4], [4.5, 75.0], [3.4, 77.6], [1.6, 78.4]],                        // central dome
  ];
  const finialStart = -Math.acos(1.6 / FINIAL_RADIUS) * 180 / Math.PI;
  const finialCentre = 78.4 + FINIAL_RADIUS * Math.sin(-finialStart * Math.PI / 180) - 0.5;  // the ball sinks a little into the dome
  const finial = [[[1.6, 78.4], [1.45, finialCentre + FINIAL_RADIUS * Math.sin(finialStart * Math.PI / 180)]], arc(0, finialCentre, FINIAL_RADIUS, finialStart, 90, 16)];
  return joinGroups(foot, stem, collar, bead, crown, finial);
}

/**
 * Pure function. 1 at the middle of a crown point, falling to 0 at the valleys between points.
 *
 * Args:
 *   angle (number): radians around the axis
 *
 * Returns:
 *   number in [0, 1]
 *
 * Examples:
 *   >>> // crownPoint(0) -> 1
 */
function crownPoint(angle) {
  const phase = ((angle * CROWN_POINTS / (2 * Math.PI)) % 1 + 1) % 1;
  return Math.pow(Math.abs(2 * phase - 1), POINT_SHARPNESS);
}

/**
 * Command (mutates p). Raises the crown's outer rim into points; the inner dish and dome stay put.
 *
 * Args:
 *   p (THREE.Vector3): vertex in mm, mutated
 *   angle (number): radians around the axis
 */
function raisePoints(p, angle) {
  if (p.y <= LIFT_FROM) return;
  const radius = Math.hypot(p.x, p.z);
  const weight = smoothstep(LIFT_FROM, RIM_TOP - 1, p.y) * smoothstep(INNER_RADIUS - 0.6, INNER_RADIUS + 1.2, radius);
  p.y += POINT_LIFT * crownPoint(angle) * weight;
}

/**
 * Pure function. The balls on the crown's points, in mm, matching raisePoints.
 *
 * Args:
 *   segments (number): sphere detail
 *
 * Returns:
 *   THREE.BufferGeometry[]
 *
 * Examples:
 *   >>> // crownBalls(16).length -> 8
 */
function crownBalls(segments) {
  return Array.from({length: CROWN_POINTS}, (_, i) => {
    const angle = 2 * Math.PI * i / CROWN_POINTS;
    const ball = new THREE.SphereGeometry(BALL_RADIUS, segments, segments / 2);
    ball.translate(RIM_RADIUS * Math.sin(angle), RIM_TOP + POINT_LIFT + BALL_RADIUS * 0.55, RIM_RADIUS * Math.cos(angle));  // sunk a little into the tip
    return ball;
  });
}

export default {
  name: "chess-queen",
  label: "Chess queen",
  params: {height: 0.085, segments: 128},  // a tournament queen is ~8.5 cm tall
  /**
   * Pure function. The queen geometry, standing on y = 0.
   *
   * Args:
   *   params ({height (m), segments (steps around)})
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({height: 0.085, segments: 128}).boundingBox.max.y -> 0.085
   */
  build({height, segments}) {
    const body = revolve(sampleProfile(queenGroups()), segments, raisePoints);
    return finishPiece([body, ...crownBalls(Math.max(8, Math.round(segments / 6)))], height);
  },
};

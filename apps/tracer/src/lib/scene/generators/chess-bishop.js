/** Chess bishop: a turned Staunton bishop whose mitre (the egg-shaped head) has the classic diagonal slit cut into it. */
import * as THREE from "three";
import {arc, collarGroups, finishPiece, footGroups, joinGroups, revolve, sampleProfile, smoothstep} from "./chess-base.js";

const FOOT_RADIUS = 15.5;   // mm: a bishop's base is ~31 mm across
const FINIAL_RADIUS = 2.6;  // mm: the ball on top of the mitre
const SLIT_CENTRE = new THREE.Vector2(0, 55.5);  // mm (r, y): the slit's plane passes through here
const SLIT_TILT = 38;       // degrees from horizontal; the slit rises towards +X
const SLIT_HALF_WIDTH = 1.25;  // mm: a 2.5 mm wide saw cut
const SLIT_FLOOR = -2.2;    // mm along the slit from the axis: the cut goes a little past the middle of the head
const SLIT_EDGE = 0.55;     // fraction of the half width over which the wall ramps (sharp, but never a fold)
const MITRE_SAMPLES_PER_MM = 2.4;  // ~0.4 mm apart: the 2 mm slit gets several rows across
const HEAD_BOTTOM = 44;     // mm: the slit only cuts the mitre, never the collar under it

/**
 * Pure function. The bishop's profile groups in mm, bottom to top, split where the mitre starts (the mitre is sampled
 * finer, so the slit's walls are crisp).
 *
 * Returns:
 *   {lower: groups up to the neck, mitre: groups of the mitre and finial}
 *
 * Examples:
 *   >>> // bishopGroups().mitre.at(-1).at(-1) -> [0, 69.0] (the top of the finial, up to rounding)
 */
function bishopGroups() {
  const foot = footGroups(FOOT_RADIUS);
  const stem = [[foot.top, [8.0, 16], [6.0, 30], [5.4, 37]]];
  const collar = collarGroups([5.4, 37], 9.6, 2.4, 7.2);
  const bead = [[collar.top, [8.1, collar.top[1] + 0.8], [7.4, collar.top[1] + 1.6]], [[7.4, collar.top[1] + 1.6], [5.0, collar.top[1] + 2.0]]];
  const neckY = collar.top[1] + 2.0;
  const mitre = [[[5.0, neckY], [7.6, neckY + 2.4], [9.1, neckY + 7.0], [8.6, neckY + 12], [6.4, neckY + 16.4], [3.2, neckY + 19.4], [1.5, neckY + 20.4]]];
  const finialStart = -Math.acos(1.5 / FINIAL_RADIUS) * 180 / Math.PI;
  const finialCentre = neckY + 20.4 + FINIAL_RADIUS * Math.sin(-finialStart * Math.PI / 180) - 0.6;  // the ball sinks a little into the mitre's tip
  const finial = [[[1.5, neckY + 20.4], [1.5 * 0.9, finialCentre + FINIAL_RADIUS * Math.sin(finialStart * Math.PI / 180)]], arc(0, finialCentre, FINIAL_RADIUS, finialStart, 90, 16)];
  return {lower: joinGroups(foot, stem, collar, bead), mitre: joinGroups(mitre, finial)};
}

/**
 * Command (mutates p). Cuts the mitre slit: inside a tilted slab of SLIT_HALF_WIDTH, surface points beyond the slit
 * floor slide along the slab back to the floor. The walls form where the slide ramps in, so the mesh stays closed.
 *
 * Args:
 *   p (THREE.Vector3): vertex in mm, mutated
 */
function cutSlit(p) {
  if (p.y < HEAD_BOTTOM) return;
  const tilt = THREE.MathUtils.degToRad(SLIT_TILT);
  const along = new THREE.Vector2(Math.cos(tilt), Math.sin(tilt)), across = new THREE.Vector2(-Math.sin(tilt), Math.cos(tilt));
  const offset = new THREE.Vector2(p.x - SLIT_CENTRE.x, p.y - SLIT_CENTRE.y);
  const u = offset.dot(along), s = offset.dot(across);
  const inside = smoothstep(SLIT_HALF_WIDTH, SLIT_HALF_WIDTH * SLIT_EDGE, Math.abs(s));
  if (inside === 0 || u <= SLIT_FLOOR) return;
  const slide = (u - SLIT_FLOOR) * inside;
  p.x -= along.x * slide;
  p.y -= along.y * slide;
}

export default {
  name: "chess-bishop",
  label: "Chess bishop",
  params: {height: 0.07, segments: 128},  // a tournament bishop is ~7 cm tall
  /**
   * Pure function. The bishop geometry, standing on y = 0, slit facing +X.
   *
   * Args:
   *   params ({height (m), segments (steps around; the slit needs ~128 to look clean)})
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({height: 0.07, segments: 128}).boundingBox.max.y -> 0.07
   */
  build({height, segments}) {
    const {lower, mitre} = bishopGroups();
    const profile = [...sampleProfile(lower), ...sampleProfile(mitre, MITRE_SAMPLES_PER_MM).slice(1)];  // slice: the neck point is in both
    return finishPiece([revolve(profile, segments, cutSlit)], height);
  },
};

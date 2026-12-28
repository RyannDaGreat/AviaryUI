/**
 * Watch case: a 40 mm turned case middle with a domed screw-down caseback, the inner flange (rehaut) that slopes down
 * to the dial, and four curved lugs. Also holds the watch's shared dimensions: every watch-* generator builds its part
 * already in place in the same watch frame, so a scene gives all parts one position and rotation.
 *
 * Watch frame (mm, scaled to metres at the end): the dial faces +Y, 12 o'clock is -Z, 3 o'clock is +X, the caseback
 * rests on y = 0.
 */
import * as THREE from "three";
import {MM, creaseMerge, extrudeShape, joinGroups, revolve, sampleProfile} from "./chess-base.js";

export const CASE_RADIUS = 20;      // mm: a 40 mm watch
export const BAND_TOP = 9.4;        // mm: top of the case middle, where the bezel sits
export const DIAL_Y = 8.0;          // mm: the dial's surface
export const DIAL_RADIUS = 15.8;    // mm
export const CRYSTAL_SEAT = 10.4;   // mm: underside of the crystal
export const BEZEL_INNER = 16.4;    // mm: the bezel's opening
export const CRYSTAL_RADIUS = 16.3; // mm: 0.1 mm clear of the bezel
export const SPRING_BAR = {along: 23.4, y: 4.6};  // mm: the bars between the lugs that the strap wraps (distance out from the centre along 12-6, height)
export const STRAP_WIDTH = 19.6;    // mm: a 20 mm strap, a hair narrower than the gap between the lugs
const LUG_GAP = 20.2;               // mm: inside distance between a pair of lugs
const LUG_THICKNESS = 2.6;          // mm
const LUG_BEVEL = 0.55;             // mm: rounded lug edges, polished
const SEGMENTS = 160;               // steps around: the polished band reflects long softboxes, which shows any facet

/**
 * Pure function. The case middle's profile groups in mm: caseback, band, bezel seat, rehaut, dial floor.
 *
 * Examples:
 *   >>> // caseGroups().at(-1) -> [[15.8, 8], [0, 8]] (the floor the dial lies on)
 */
function caseGroups() {
  return joinGroups([
    [[0, 0], [12, 0]],                                                        // caseback centre
    [[12, 0], [13.5, 0.6]],
    [[13.5, 0.6], [16.5, 1.0], [18.4, 1.8]],                                  // domed caseback rim
    [[18.4, 1.8], [19.0, 2.0]],
    [[19.0, 2.0], [19.85, 3.0], [20.1, 5.0], [20.0, 7.6], [19.6, 8.8]],     // the band: convex, polished
    [[19.6, 8.8], [19.0, BAND_TOP]],
    [[19.0, BAND_TOP], [17.4, BAND_TOP]],                                     // bezel seat
    [[17.4, BAND_TOP], [DIAL_RADIUS, DIAL_Y + 0.2]],                          // rehaut
    [[DIAL_RADIUS, DIAL_Y + 0.2], [DIAL_RADIUS, DIAL_Y]],
    [[DIAL_RADIUS, DIAL_Y], [0, DIAL_Y]],
  ]);
}

/**
 * Pure function. A lug's side profile: x = distance out from the case centre along 12-6, y = height (mm).
 *
 * Returns:
 *   THREE.Shape
 *
 * Examples:
 *   >>> // lugShape().getPoints() -> outline from inside the band (x = 16) out to the rounded tip at x ≈ 26
 */
function lugShape() {
  const v = (x, y) => new THREE.Vector2(x, y);
  const shape = new THREE.Shape();
  shape.moveTo(16, 1.8);
  shape.lineTo(16, BAND_TOP - 0.5);
  shape.splineThru([v(19.5, 8.9), v(22.6, 8.0), v(25.0, 6.8), v(26.1, 5.2), v(25.6, 3.4), v(23.4, 2.6), v(19.5, 2.1)]);
  shape.lineTo(16, 1.8);
  return shape;
}

/**
 * Pure function. The four lugs, in mm, in the watch frame.
 *
 * Returns:
 *   THREE.BufferGeometry[]
 *
 * Examples:
 *   >>> // lugs().length -> 4
 */
function lugs() {
  const out = [];
  for (const end of [1, -1]) {            // +1: 6 o'clock (+Z), -1: 12 o'clock (-Z)
    for (const side of [1, -1]) {         // +1: 3 o'clock side (+X)
      const lug = extrudeShape(lugShape(), LUG_THICKNESS, LUG_BEVEL);
      lug.rotateY(-end * Math.PI / 2);    // the profile's x now runs along ±Z, the thickness along X
      lug.translate(side * (LUG_GAP / 2 + LUG_THICKNESS / 2), 0, 0);
      out.push(lug);
    }
  }
  return out;
}

export default {
  name: "watch-case",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Watch case",
  params: {},
  /**
   * Pure function. The case middle and lugs in the watch frame, metres.
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({}).boundingBox -> x ±0.0201, y 0..0.0094, z ±0.0267
   */
  build() {
    const geometry = creaseMerge([revolve(sampleProfile(caseGroups(), 2), SEGMENTS), ...lugs()]);
    return geometry.scale(MM, MM, MM);
  },
};

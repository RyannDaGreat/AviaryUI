/** Watch crown: a knurled winding crown on its tube at 3 o'clock. */
import {MM, creaseMerge, joinGroups, revolve, sampleProfile, smoothstep} from "./chess-base.js";
import {CASE_RADIUS} from "./watch-case.js";

const CROWN_RADIUS = 3.3;   // mm: a 6.6 mm crown
const GRIP_FROM = 2.7, GRIP_TO = 5.5;  // mm along the crown's axis: the knurled part
const RIDGES = 28;
const RIDGE_DEPTH = 0.22;   // mm
const SEGMENTS = 168;       // 6 steps per ridge
const AXIS_HEIGHT = 5.0;    // mm: the crown sits at the middle of the band
const SINK = 0.7;           // mm: the tube starts inside the band

/**
 * Pure function. The crown's profile groups in mm, along its own axis (y) from the case outwards.
 *
 * Examples:
 *   >>> // crownGroups().at(-1).at(-1) -> [0, 6.3]
 */
function crownGroups() {
  return joinGroups([
    [[0, 0], [1.6, 0]],
    [[1.6, 0], [1.6, 2.2]],                                          // tube
    [[1.6, 2.2], [3.0, 2.3]],
    [[3.0, 2.3], [CROWN_RADIUS, 2.8], [CROWN_RADIUS, 5.3], [3.0, 5.9]],  // grip
    [[3.0, 5.9], [2.2, 6.2], [0, 6.3]],                              // domed end
  ]);
}

/**
 * Command (mutates p). Fluting on the grip: narrow rounded grooves.
 *
 * Args:
 *   p (THREE.Vector3): vertex in mm (crown axis = y), mutated
 *   angle (number): radians around the axis
 */
function knurl(p, angle) {
  const radius = Math.hypot(p.x, p.z);
  if (radius < CROWN_RADIUS - 0.4) return;
  const band = smoothstep(GRIP_FROM - 0.2, GRIP_FROM + 0.3, p.y) * smoothstep(GRIP_TO + 0.2, GRIP_TO - 0.3, p.y);
  const groove = Math.pow(0.5 + 0.5 * Math.cos(angle * RIDGES), 3);
  const scale = 1 - RIDGE_DEPTH * groove * band / radius;
  p.x *= scale; p.z *= scale;
}

export default {
  name: "watch-crown",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Watch crown",
  params: {},
  /**
   * Pure function. The crown in the watch frame (on +X), metres.
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({}).boundingBox -> x 0.0193..0.0256, centred on y = 0.005
   */
  build() {
    const geometry = creaseMerge([revolve(sampleProfile(crownGroups(), 3), SEGMENTS, knurl)]);
    geometry.rotateZ(-Math.PI / 2);  // the crown's axis (+Y) now points to 3 o'clock (+X)
    geometry.translate(CASE_RADIUS - SINK, AXIS_HEIGHT, 0);
    return geometry.scale(MM, MM, MM);
  },
};

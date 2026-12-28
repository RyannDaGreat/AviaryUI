/**
 * Watch strap: a leather strap swept along a closed loop (as if buckled round a wrist) from the 6 o'clock spring bar,
 * under the caseback, to the 12 o'clock one. Rounded-rectangle section that tapers towards the buckle side.
 * UVs are in physical units (UV_SPAN mm per unit, the same along and across) so grain patterns stay round.
 */
import * as THREE from "three";
import {MM} from "./chess-base.js";
import {SPRING_BAR, STRAP_WIDTH} from "./watch-case.js";

export const UV_SPAN = 40;        // mm of strap per UV unit, along and across
const TAPER_WIDTH = 16;           // mm: width at the bottom of the loop (a 20/16 taper)
const THICKNESS_AT_LUGS = 3.8;    // mm: padded near the case
const THICKNESS_AT_BUCKLE = 3.0;  // mm
const CORNER = 1.3;               // mm: radius of the section's rounded edges
const SECTION_STEPS = 40;         // points around the section
const PATH_STEPS = 360;           // rings along the loop: ~0.6 mm apart, smooth highlights on the curved leather

/**
 * Pure function. The strap's centre line in the watch frame (mm): starts just inside the 6 o'clock spring bar, loops
 * down under the caseback and ends inside the 12 o'clock bar. Lies in the x = 0 plane.
 *
 * Returns:
 *   THREE.CatmullRomCurve3
 *
 * Examples:
 *   >>> // strapPath().getPointAt(0.5) -> about (0, -46.5, 0), the bottom of the loop
 */
export function strapPath() {
  const a = SPRING_BAR.along, y = SPRING_BAR.y;
  const half = [[a - 2.0, y + 0.35], [a + 1.1, y - 0.2], [a + 4.6, y - 3.6], [30.4, -9], [30.6, -18], [27.4, -30.5], [17, -42], [0, -46.5]];  // (z, y)
  const points = [...half, ...half.slice(0, -1).reverse().map(([z, py]) => [-z, py])].map(([z, py]) => new THREE.Vector3(0, py, z));
  return new THREE.CatmullRomCurve3(points, false, "centripetal");
}

/**
 * Pure function. Strap width and thickness at a point along the loop.
 *
 * Args:
 *   t (number): 0..1 along strapPath
 *
 * Returns:
 *   {width, thickness} in mm
 *
 * Examples:
 *   >>> // strapSection(0) -> {width: 19.6, thickness: 3.8}; strapSection(0.5) -> {width: 16, thickness: 3.0}
 */
export function strapSection(t) {
  const middle = Math.sin(Math.PI * t);  // 0 at the lugs, 1 at the bottom of the loop
  return {width: STRAP_WIDTH + (TAPER_WIDTH - STRAP_WIDTH) * middle, thickness: THICKNESS_AT_LUGS + (THICKNESS_AT_BUCKLE - THICKNESS_AT_LUGS) * middle};
}

/**
 * Pure function. The outward normal of the loop at t (in the loop's plane, pointing away from the wrist).
 *
 * Examples:
 *   >>> // loopNormal(strapPath(), 0.5) -> (0, -1, 0) at the bottom of the loop
 */
export function loopNormal(path, t) {
  const tangent = path.getTangentAt(t);
  return new THREE.Vector3(0, tangent.z, -tangent.y).normalize();  // the loop runs clockwise in (z, y): outward is the tangent turned left
}

/**
 * Pure function. A point on a rounded rectangle's outline, counter-clockwise from the middle of the outer face.
 *
 * Args:
 *   s (number): 0..1 around the outline
 *   halfWidth, halfThickness, corner (number): mm
 *
 * Returns:
 *   [across, out]: across the strap (along X) and out of the loop (along the normal), mm
 *
 * Examples:
 *   >>> // roundedRect(0, 10, 2, 1) -> [0, 2] (middle of the outer face)
 */
function roundedRect(s, halfWidth, halfThickness, corner) {
  const angle = 2 * Math.PI * s;
  const dx = Math.sin(angle), dy = Math.cos(angle);
  // a superellipse-like square-ish outline: push the unit circle out to the box, then round the corners
  const scale = 1 / Math.max(Math.abs(dx) / halfWidth, Math.abs(dy) / halfThickness);
  let x = dx * scale, y = dy * scale;
  const cx = Math.sign(x) * (halfWidth - corner), cy = Math.sign(y) * (halfThickness - corner);
  if (Math.abs(x) > halfWidth - corner && Math.abs(y) > halfThickness - corner) {
    const ox = x - cx, oy = y - cy, length = Math.hypot(ox, oy);
    x = cx + ox / length * corner; y = cy + oy / length * corner;
  }
  return [x, y];
}

export default {
  name: "watch-strap",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Watch strap",
  params: {},
  /**
   * Pure function. The strap loop in the watch frame, metres, with its ends capped.
   *
   * Returns:
   *   THREE.BufferGeometry: indexed, position + normal + uv
   *
   * Examples:
   *   >>> // build({}).boundingBox -> x ±0.0098, y -0.048..0.007, z ±0.032
   */
  build() {
    const path = strapPath(), length = path.getLength();
    const positions = [], uvs = [], index = [];
    for (let i = 0; i <= PATH_STEPS; i++) {
      const t = i / PATH_STEPS, centre = path.getPointAt(t), normal = loopNormal(path, t), {width, thickness} = strapSection(t);
      for (let j = 0; j < SECTION_STEPS; j++) {
        const s = j / SECTION_STEPS, [across, out] = roundedRect(s, width / 2, thickness / 2, CORNER);
        positions.push(centre.x + across, centre.y + normal.y * out, centre.z + normal.z * out);
        uvs.push(t * length / UV_SPAN, s * 2 * (width + thickness) / UV_SPAN);
      }
    }
    for (let i = 0; i < PATH_STEPS; i++) {
      for (let j = 0; j < SECTION_STEPS; j++) {
        const a = i * SECTION_STEPS + j, b = i * SECTION_STEPS + (j + 1) % SECTION_STEPS, c = a + SECTION_STEPS, d = b + SECTION_STEPS;
        index.push(a, c, b, b, c, d);
      }
    }
    for (const [ring, flip] of [[0, true], [PATH_STEPS, false]]) {  // caps: a fan at each end
      const centre = path.getPointAt(ring / PATH_STEPS), first = ring * SECTION_STEPS, hub = positions.length / 3;
      positions.push(centre.x, centre.y, centre.z); uvs.push(0, 0);
      for (let j = 0; j < SECTION_STEPS; j++) {
        const a = first + j, b = first + (j + 1) % SECTION_STEPS;
        index.push(...(flip ? [hub, b, a] : [hub, a, b]));
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry.scale(MM, MM, MM);
  },
};

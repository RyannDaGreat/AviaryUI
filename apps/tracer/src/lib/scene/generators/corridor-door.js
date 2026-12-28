/**
 * Corridor door: the end wall of the corridor with a sliding double door. One part per material:
 * "wall" (the bulkhead with the doorway cut out), "leaves" (the two door leaves), "frame" (the hazard-striped
 * surround) and "glow" (a thin light line round the doorway). The door faces +Z; the floor is y = 0.
 */
import * as THREE from "three";
import {corridorProfile} from "./corridor-ribs.js";
import {mergeOrThrow} from "./pool-basin.js";

const BEVEL_SEGMENTS = 3;
const SEAM = 0.012;            // the gap where the two leaves meet
const LEAF_THICKNESS = 0.08;
const LEAF_BEVEL = 0.015;
const FRAME_THICKNESS = 0.05;  // the surround stands 5 cm proud of the bulkhead
const FRAME_BEVEL = 0.012;
const GLOW_WIDTH = 0.025;      // a 2.5 cm light line
const GLOW_PROUD = 0.004;      // sits just in front of the frame so they never z-fight

/**
 * Pure function. The doorway outline: a rectangle with its two top corners cut at 45°, centred on x = 0, from y = 0.
 *
 * Args:
 *   width, height, chamfer (number): metres
 *   grow (number): outline offset outwards, metres (the bottom stays on the floor)
 *
 * Returns:
 *   [THREE.Vector2]: counter-clockwise
 *
 * Examples:
 *   >>> // doorOutline(1.6, 2.2, 0.35, 0).length -> 6
 */
export function doorOutline(width, height, chamfer, grow) {
  const w = width / 2 + grow, h = height + grow, c = chamfer + grow * (2 - Math.SQRT2);  // offsetting all three edges by `grow` lengthens the 45° cut by (2 - √2) · grow
  return [[-w, 0], [w, 0], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c]].map(([x, y]) => new THREE.Vector2(x, y));
}

/**
 * Pure function. An outline ring between two outlines, as a shape with a hole.
 *
 * Examples:
 *   >>> // ringShape(doorOutline(1.6, 2.2, 0.35, 0.1), doorOutline(1.6, 2.2, 0.35, 0)).holes.length -> 1
 */
function ringShape(outer, inner) {
  const shape = new THREE.Shape(outer);
  shape.holes.push(new THREE.Path([...inner].reverse()));
  return shape;
}

/**
 * Pure function. Extrudes a shape towards +Z with rounded edges, its back face at z = 0.
 *
 * Examples:
 *   >>> // extrude(shape, 0.05, 0.01).boundingBox after computeBoundingBox() -> z from 0 to 0.05
 */
function extrude(shape, thickness, bevel) {
  const geometry = new THREE.ExtrudeGeometry(shape, {depth: thickness - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: BEVEL_SEGMENTS, curveSegments: 1});
  return geometry.translate(0, 0, bevel);
}

/**
 * Pure function. One door leaf's outline: the half of the doorway on one side of the seam, pulled in by `inset`
 * on every side (ExtrudeGeometry bevels grow the outline back by that much).
 *
 * Args:
 *   side (number): -1 left, 1 right
 *   width, height, chamfer (number): the doorway, metres
 *   inset (number): metres
 *
 * Returns:
 *   [THREE.Vector2]: counter-clockwise
 *
 * Examples:
 *   >>> // leafOutline(1, 1.6, 2.2, 0.35, 0) -> [(0.006, 0), (0.8, 0), (0.8, 1.85), (0.45, 2.2), (0.006, 2.2)]
 */
function leafOutline(side, width, height, chamfer, inset) {
  const near = SEAM / 2 + inset, far = width / 2 - inset, top = height - inset, cut = chamfer;
  const points = [[near, inset], [far, inset], [far, top - cut], [far - cut, top], [near, top]];
  const placed = points.map(([x, y]) => new THREE.Vector2(side * x, y));
  return side > 0 ? placed : placed.reverse();  // mirroring flips the winding: reverse to keep it counter-clockwise
}

export default {
  name: "corridor-door",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Corridor door",
  params: {width: 3, height: 2.8, chamfer: 0.6, doorWidth: 1.6, doorHeight: 2.2, doorChamfer: 0.35, frame: 0.14, part: "leaves"},
  /**
   * Pure function. One part of the door assembly (see the file comment).
   *
   * Args:
   *   width, height, chamfer (number): the corridor cross-section, which the bulkhead fills
   *   doorWidth, doorHeight, doorChamfer (number): the doorway, metres
   *   frame (number): width of the striped surround, metres
   *   part (string): "wall" | "leaves" | "frame" | "glow"
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({...defaults, part: "frame"}) -> a 14 cm surround round a 1.6 x 2.2 m doorway
   */
  build({width, height, chamfer, doorWidth, doorHeight, doorChamfer, frame, part}) {
    const opening = doorOutline(doorWidth, doorHeight, doorChamfer, 0);
    if (part === "wall") {
      const bulkhead = corridorProfile(width + 0.2, height + 0.1, chamfer).map(([x, y]) => new THREE.Vector2(x, y)).reverse();  // 10 cm oversize: the edges hide in the walls
      return new THREE.ShapeGeometry(ringShape(bulkhead, doorOutline(doorWidth, doorHeight, doorChamfer, frame * 0.5)));
    }
    if (part === "frame") return extrude(ringShape(doorOutline(doorWidth, doorHeight, doorChamfer, frame), opening), FRAME_THICKNESS, FRAME_BEVEL);
    if (part === "glow") return extrude(ringShape(doorOutline(doorWidth, doorHeight, doorChamfer, GLOW_WIDTH), opening), FRAME_THICKNESS + GLOW_PROUD, 0);
    if (part !== "leaves") throw new Error(`corridor-door: unknown part "${part}"`);
    return mergeOrThrow([-1, 1].map(side => extrude(new THREE.Shape(leafOutline(side, doorWidth, doorHeight, doorChamfer, LEAF_BEVEL)), LEAF_THICKNESS, LEAF_BEVEL)));
  },
};

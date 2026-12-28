/** Swim ring: an inflatable ring in alternating colour segments; build one object per colour (part 0 and part 1). */
import * as THREE from "three";
import {mergeOrThrow} from "./pool-basin.js";

const RADIAL = 48;     // around the tube
const TUBULAR = 64;    // along each segment

export default {
  name: "pool-ring",
  label: "Swim ring",
  params: {radius: 0.32, tube: 0.11, segments: 6, part: 0},
  /**
   * Pure function. Every other segment of a torus lying in the XZ plane (hole along Y): part 0 gives segments
   * 0, 2, 4..., part 1 gives 1, 3, 5..., so two objects with two materials make a striped ring.
   *
   * Args:
   *   radius (number): ring radius to the tube centre, metres
   *   tube (number): tube radius, metres
   *   segments (number): even number of colour segments
   *   part (number): 0 or 1
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({radius: 0.32, tube: 0.11, segments: 6, part: 1}) -> three 60° pieces of the ring
   */
  build({radius, tube, segments, part}) {
    const arc = 2 * Math.PI / segments, pieces = [];
    for (let i = part; i < segments; i += 2) pieces.push(new THREE.TorusGeometry(radius, tube, RADIAL, TUBULAR, arc).rotateZ(i * arc).rotateX(-Math.PI / 2));
    return mergeOrThrow(pieces);
  },
};

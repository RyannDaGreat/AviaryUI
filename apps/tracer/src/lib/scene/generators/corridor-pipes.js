/** Corridor pipes: conduits running the length of the lower walls, with a clamp collar at every rib. */
import * as THREE from "three";
import {mergeOrThrow} from "./pool-basin.js";
import {bayCount} from "./corridor-ribs.js";

const RADIAL = 32;            // round enough for a glossy highlight along each pipe
const COLLAR_GROWTH = 1.35;   // a clamp collar is about a third wider than its pipe
const COLLAR_LENGTH = 0.06;

export default {
  name: "corridor-pipes",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Corridor pipes",
  params: {width: 3, length: 14.4, spacing: 1.2, inset: 0.085, heights: [0.2, 0.31, 0.42], radii: [0.04, 0.028, 0.034]},
  /**
   * Pure function. Pipes on both walls at the given heights, from z = 0 to z = -length, with collars at the rib positions.
   *
   * Args:
   *   width (number): wall to wall, metres
   *   length, spacing (number): corridor length and rib pitch, metres
   *   inset (number): pipe centre distance from the wall, metres
   *   heights, radii ([number]): one entry per pipe on each wall, metres
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({...defaults}) -> 6 pipes, each with 13 collars
   */
  build({width, length, spacing, inset, heights, radii}) {
    const parts = [], bays = bayCount(length, spacing), run = bays * spacing;
    for (const side of [-1, 1]) {
      heights.forEach((y, i) => {
        const x = side * (width / 2 - inset);
        parts.push(new THREE.CylinderGeometry(radii[i], radii[i], run, RADIAL, 1, true).rotateX(Math.PI / 2).translate(x, y, -run / 2));
        for (let rib = 0; rib <= bays; rib++) parts.push(new THREE.CylinderGeometry(radii[i] * COLLAR_GROWTH, radii[i] * COLLAR_GROWTH, COLLAR_LENGTH, RADIAL).rotateX(Math.PI / 2).translate(x, y, -rib * spacing));
      });
    }
    return mergeOrThrow(parts.map(part => part.toNonIndexed()));
  },
};

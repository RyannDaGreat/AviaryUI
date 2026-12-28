/** Watch indices: twelve applied, faceted baton hour markers (doubled at 12), polished to flash like the hands. */
import * as THREE from "three";
import {MM, creaseMerge} from "./chess-base.js";
import {DIAL_Y} from "./watch-case.js";
import {bladeSolid} from "./watch-hand.js";

const FACET_CREASE = THREE.MathUtils.degToRad(10);  // cut flat facets
const OUTER = 14.3;          // mm from the centre to the outer end of each baton
const LENGTH = 3.6;          // mm
const HALF_WIDTH = 0.55;     // mm
const EDGE = 0.22, RIDGE = 0.28;  // mm: vertical edge, then the faceted roof
const TWELVE_OFFSET = 0.85;  // mm: the doubled marker at 12 sits this far either side of the axis
const LIFT = 0.01;           // mm above the dial

/**
 * Pure function. One baton pointing along -Z, its outer end at OUTER, in mm.
 *
 * Examples:
 *   >>> // baton(0) -> a 3.6 x 1.1 mm faceted bar between z = -14.3 and z = -10.7
 */
function baton(offsetX) {
  const blade = bladeSolid({tail: -OUTER + LENGTH, shoulderA: -OUTER + LENGTH - HALF_WIDTH, shoulderB: -OUTER + HALF_WIDTH, tip: -OUTER, halfWidth: HALF_WIDTH, edge: EDGE, ridge: RIDGE});
  blade.translate(offsetX, 0, 0);
  return blade;
}

export default {
  name: "watch-indices",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Watch indices",
  params: {},
  /**
   * Pure function. All hour markers in the watch frame, metres.
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({}) -> 13 faceted batons on a 28.6 mm circle
   */
  build() {
    const parts = [];
    for (let hour = 0; hour < 12; hour++) {
      const markers = hour === 0 ? [baton(-TWELVE_OFFSET), baton(TWELVE_OFFSET)] : [baton(0)];
      for (const marker of markers) { marker.rotateY(-hour * Math.PI / 6); parts.push(marker); }
    }
    const geometry = creaseMerge(parts, FACET_CREASE);
    geometry.translate(0, DIAL_Y + LIFT, 0);
    return geometry.scale(MM, MM, MM);
  },
};

/** Watch dial: the flat disc under the hands, with planar UVs centred on the pinion (for radial patterns like sunburst). */
import * as THREE from "three";
import {MM} from "./chess-base.js";
import {DIAL_RADIUS, DIAL_Y} from "./watch-case.js";

const SEGMENTS = 160;
const LIFT = 0.01;   // mm above the case floor, so the two never share a plane

export default {
  name: "watch-dial",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Watch dial",
  params: {},
  /**
   * Pure function. The dial disc facing +Y in the watch frame, metres. UV (0.5, 0.5) is the centre, v grows towards 12.
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({}).boundingBox -> radius 0.0158 at y 0.00801
   */
  build() {
    const geometry = new THREE.CircleGeometry(DIAL_RADIUS, SEGMENTS);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, DIAL_Y + LIFT, 0);
    return geometry.scale(MM, MM, MM);
  },
};

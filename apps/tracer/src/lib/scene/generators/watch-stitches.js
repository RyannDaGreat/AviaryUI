/** Watch stitches: two rows of saddle stitches along the outer face of the leather strap (give them a thread material). */
import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {MM} from "./chess-base.js";
import {loopNormal, strapPath, strapSection} from "./watch-strap.js";

const PITCH = 2.0;          // mm between stitches: a fine hand-stitched strap
const STITCH_LENGTH = 1.35; // mm of each visible thread
const THREAD = 0.42;        // mm: thread width
const RAISE = 0.12;         // mm: how far a stitch stands proud of the leather
const INSET = 1.6;          // mm in from the strap's edge
const CLEAR_OF_LUGS = 5.5;  // mm: no stitches at the ends, which disappear between the lugs
const SEGMENTS = 6;         // steps around each thread capsule

export default {
  name: "watch-stitches",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Watch stitches",
  params: {},
  /**
   * Pure function. The stitches in the watch frame, metres, sitting on watch-strap's outer face.
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({}) -> ~210 small thread capsules in two rows
   */
  build() {
    const path = strapPath(), length = path.getLength(), parts = [];
    for (let s = CLEAR_OF_LUGS; s <= length - CLEAR_OF_LUGS; s += PITCH) {
      const t = s / length, centre = path.getPointAt(t), normal = loopNormal(path, t), tangent = path.getTangentAt(t);
      const {width, thickness} = strapSection(t);
      for (const side of [1, -1]) {
        const stitch = new THREE.CapsuleGeometry(THREAD / 2, STITCH_LENGTH - THREAD, 2, SEGMENTS);  // along its local Y
        stitch.scale(1, 1, 0.6);  // flattened thread
        const across = new THREE.Vector3(1, 0, 0);
        const basis = new THREE.Matrix4().makeBasis(across, tangent, new THREE.Vector3().crossVectors(across, tangent));  // right-handed, so the winding stays outward
        stitch.applyMatrix4(basis);
        const position = centre.clone().addScaledVector(normal, thickness / 2 - THREAD * 0.3 + RAISE).add(new THREE.Vector3(side * (width / 2 - INSET), 0, 0));
        stitch.translate(position.x, position.y, position.z);
        parts.push(stitch);
      }
    }
    return mergeGeometries(parts).scale(MM, MM, MM);
  },
};

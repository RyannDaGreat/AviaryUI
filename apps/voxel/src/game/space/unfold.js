/**
 * The cube of a world laid out as a net round the face under the eye, and folded up. A cube world is flat ground (a chart that lays the faces of a belt flat in a row, cube.js) and the
 * home world is an endless plane: seen from a climbing ship, the plane has to become a cube. Drawing the cube as a net that is folded up as the ship rises (owner msg 293: halfway up
 * the geometry switched from plane to cube at once) makes that one continuous shape: flat, the four sides lie in the plane of the top face and carry it on, the bottom lies beyond one
 * of them; folded, it is the cube. Main thread only (three.js).
 */
import * as THREE from "three";
import {NORMALS} from "./cube.js";

/** Pure function (allocates). A matrix turning about an axis through a point. @example hinge(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), Math.PI).elements[0] // -1 */
const hinge = (at, axis, angle) => new THREE.Matrix4().makeTranslation(at.x, at.y, at.z).multiply(new THREE.Matrix4().makeRotationAxis(axis, angle)).multiply(new THREE.Matrix4().makeTranslation(-at.x, -at.y, -at.z));

/**
 * Pure function (allocates). The matrix of every face of a cube centred on the origin when it is folded up by a share: the face under the eye stays, each side turns about the
 * edge it shares with it, the bottom turns about the edge it shares with the first side (and goes with that side). A face's own vertices are in the cube's frame (view.js).
 *
 * @param {number} top - index of the face under the eye (cube.js NORMALS)
 * @param {number} fold - 0 a flat net .. 1 the cube
 * @param {number} h - half the cube's width
 * @returns {THREE.Matrix4[]} by face index; all identity at fold 1
 * @example // unfoldMatrices(2, 0, 8)[0] lays the +x face flat beyond the +x edge of the +y face: its centre (8, 0, 0) goes to (16, 8, 0)
 * @example // unfoldMatrices(2, 1, 8).every(m => m.equals(new THREE.Matrix4())) is true
 */
export function unfoldMatrices(top, fold, h) {
  const out = NORMALS.map(() => new THREE.Matrix4());
  if (fold >= 1) return out;
  const turn = -(Math.PI / 2) * (1 - fold), n = new THREE.Vector3(...NORMALS[top]);
  const sides = [0, 1, 2, 3, 4, 5].filter(f => f !== top && f !== (top ^ 1));
  for (const s of sides) {
    const m = new THREE.Vector3(...NORMALS[s]);
    out[s] = hinge(n.clone().add(m).multiplyScalar(h), n.clone().cross(m), turn);
  }
  const first = new THREE.Vector3(...NORMALS[sides[0]]);
  out[top ^ 1] = out[sides[0]].clone().multiply(hinge(first.clone().sub(n).multiplyScalar(h), n.clone().cross(first), turn)); // the bottom hangs on the first side's far edge
  return out;
}

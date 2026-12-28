/**
 * Solder joints of through-hole pads: a tall cone of solder on the far side of the board, where the leg comes out, and a small
 * fillet on the part side. All joints of a board are merged into one geometry. Surface-mount joints are not modelled (the textured
 * pad and the part's own terminal already read as one soldered contact).
 */
import * as THREE from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {toWorld} from "./geometry3d.js";

const FAR_SIDE_HEIGHT = 0.6;  // mm: the cone on the side the leg comes out
const NEAR_SIDE_HEIGHT = 0.25;  // mm: the fillet on the side the part sits
const PAD_FILL = 0.46;  // joint base radius as a share of the pad's short side: nearly the whole pad is wetted
const JOINT_SEGMENTS = 14;

/**
 * Pure function. Profile of a solder joint seen from the side: radius and height pairs from the pad up to the tip, concave like a real fillet.
 * @param {number} radius base radius, mm
 * @param {number} height mm
 * @returns {number[][]} [[r, y], ...] bottom to top
 * @example jointProfile(1, 0.8)[0] // [0, 0]
 * @example jointProfile(1, 0.8).at(-1) // [0, 0.8]
 */
export function jointProfile(radius, height) {
  return [[0, 0], [radius, 0], [radius * 0.8, height * 0.14], [radius * 0.55, height * 0.38], [radius * 0.36, height * 0.7], [radius * 0.3, height], [0, height]];
}

/**
 * Query. One merged geometry with a joint on both faces of every through-hole pad that has a part (null when there are none).
 * @param {object[]} pads from placedPads ({x, y, w, h, drill, npth, fpUid})
 * @param {(fpUid: string) => 'top'|'bottom'|undefined} sideOf which face a footprint is on
 * @param {{cx: number, cy: number}} frame from boardFrame
 * @param {number} thickness board thickness, mm
 * @returns {THREE.BufferGeometry|null}
 */
export function solderGeometry(pads, sideOf, frame, thickness) {
  const pieces = [];
  for (const pad of pads) {
    if (!pad.drill || pad.npth || !sideOf(pad.fpUid)) continue;
    const radius = (Math.min(pad.w, pad.h) / 2) * (PAD_FILL / 0.5), partOnTop = sideOf(pad.fpUid) === "top";
    for (const faceIsTop of [true, false]) {
      const far = faceIsTop !== partOnTop, h = far ? FAR_SIDE_HEIGHT : NEAR_SIDE_HEIGHT;
      const g = new THREE.LatheGeometry(jointProfile(radius, h).map(([r, y]) => new THREE.Vector2(r, y)), JOINT_SEGMENTS);
      if (!faceIsTop) g.rotateX(Math.PI);  // hangs below the bottom face
      const [x, , z] = toWorld([pad.x, pad.y], frame, faceIsTop ? thickness / 2 : -thickness / 2);
      pieces.push(g.translate(x, faceIsTop ? thickness / 2 : -thickness / 2, z));
    }
  }
  if (!pieces.length) return null;
  const merged = mergeGeometries(pieces, false);
  pieces.forEach(g => g.dispose());
  return merged;
}

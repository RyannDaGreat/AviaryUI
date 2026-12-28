/**
 * The arrow on every launch pad. A pad throws along the arc to its own target, so its arrow is drawn per pad (one merged mesh per annex)
 * and turned to the horizontal direction of the throw; a block tile could only show one fixed direction.
 */
import * as THREE from "three";
import {ballistic} from "./geometry.js";
import {PAD_TOP} from "./constants.js";

/** Arrow size (blocks), along the throw (s) and across it (w): shaft from the tail to the head, head from the shaft to the tip. */
const TAIL = -0.38, HEAD_START = 0.06, TIP = 0.42, SHAFT_HALF = 0.12, HEAD_HALF = 0.32;
/** Lift over the pad's top face (blocks): the arrow floats this far above it so it never z-fights the tile. */
const LIFT = 0.012;
/** Arrow colour: the cyan of the pads' tile (tiles.js CYAN). */
const ARROW_COLOUR = 0x56cee8;

/**
 * Pure function. Compass bearing of the throw of a pad, in radians, in the camera's yaw convention (0 is toward -z, pi/2 toward -x).
 *
 * @param {{x: number, z: number, target: number[]}} pad - `x`, `z` the pad's cell, `target` the [x, y, z] it throws to
 * @returns {number}
 *
 * @example padAzimuth({x: 0, z: 0, target: [0.5, 0, -5.5]}) // 0 (north)
 * @example padAzimuth({x: 0, z: 0, target: [-4.5, 0, 0.5]}) // Math.PI / 2 (west)
 */
export const padAzimuth = ({x, z, target}) => Math.atan2(-(target[0] - (x + 0.5)), -(target[2] - (z + 0.5)));

/**
 * Pure function. The triangles of one pad's arrow, in world coordinates, lying flat on the pad and pointing along its throw.
 *
 * @param {{x: number, y: number, z: number, target: number[]}} pad
 * @returns {number[][][]} triangles, each three [x, y, z] corners (a shaft of two, a head of one)
 *
 * @example padArrow({x: 0, y: 0, z: 0, target: [0.5, 0, -5.5]})[2][2].map(v => +v.toFixed(2)) // [0.5, 0.2, 0.08] (the tip, north of the centre)
 */
export function padArrow(pad) {
  const a = padAzimuth(pad), f = [-Math.sin(a), -Math.cos(a)], r = [Math.cos(a), -Math.sin(a)];
  const y = pad.y + PAD_TOP + LIFT;
  const at = (s, w) => [pad.x + 0.5 + f[0] * s + r[0] * w, y, pad.z + 0.5 + f[1] * s + r[1] * w];
  return [
    [at(TAIL, -SHAFT_HALF), at(HEAD_START, -SHAFT_HALF), at(HEAD_START, SHAFT_HALF)],
    [at(TAIL, -SHAFT_HALF), at(HEAD_START, SHAFT_HALF), at(TAIL, SHAFT_HALF)],
    [at(HEAD_START, -HEAD_HALF), at(TIP, 0), at(HEAD_START, HEAD_HALF)],
  ];
}

/**
 * Pure function. Bearing of an arrow (its tail-centre to its tip), same convention as padAzimuth.
 *
 * @param {number[][][]} tris - from padArrow
 * @returns {number}
 */
export function arrowAzimuth(tris) {
  const tip = tris[2][1], tail = [(tris[0][0][0] + tris[1][2][0]) / 2, 0, (tris[0][0][2] + tris[1][2][2]) / 2];
  return Math.atan2(-(tip[0] - tail[0]), -(tip[2] - tail[2]));
}

/**
 * Pure function. The bearing of the real throw of a pad: the horizontal part of the velocity `ballistic` gives from the pad's centre.
 *
 * @param {{x: number, y: number, z: number, target: number[], apex: number}} pad
 * @returns {number}
 */
export function throwAzimuth(pad) {
  const {vel} = ballistic([pad.x + 0.5, pad.y, pad.z + 0.5], pad.target, pad.apex);
  return Math.atan2(-vel[0], -vel[2]);
}

/**
 * Command. Builds one mesh holding the arrows of all the pads of an annex and adds it to the scene; the caller removes it with `disposeMarks`.
 *
 * @param {THREE.Scene} scene
 * @param {object[]} pads - the plan's pads
 * @returns {THREE.Mesh|null} null when there are no pads
 */
export function addPadMarks(scene, pads) {
  if (!pads.length) return null;
  const pos = new Float32Array(pads.length * 3 * 3 * 3);
  pads.forEach((p, i) => padArrow(p).flat().forEach((v, j) => pos.set(v, (i * 9 + j) * 3)));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.MeshBasicMaterial({color: ARROW_COLOUR, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2});
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; // the box of the mesh is not kept in step with the annex's world position; the mesh is tiny
  scene.add(mesh);
  return mesh;
}

/** Command. Removes a mesh made by addPadMarks from its scene and frees it. */
export function disposeMarks(mesh) {
  if (!mesh) return;
  mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose();
}

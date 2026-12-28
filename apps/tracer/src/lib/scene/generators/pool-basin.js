/** Pool basin: the tiled inside of a rectangular swimming pool (floor and four walls, open at the top), UVs in metres. */
import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Pure function. A plane facing +Z whose UVs run in metres, so a tile pattern keeps its real size on any wall.
 *
 * Args:
 *   width (number): metres along X
 *   height (number): metres along Y
 *
 * Returns:
 *   THREE.BufferGeometry: indexed, with normals and uvs (u from 0 to width, v from 0 to height)
 *
 * Examples:
 *   >>> // metricPlane(4, 1.2).attributes.uv.getX(1) -> 4
 */
export function metricPlane(width, height) {
  const geometry = new THREE.PlaneGeometry(width, height);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * width, uv.getY(i) * height);
  return geometry;
}

/**
 * Pure function. Merges geometries and throws if three.js refuses (it only logs and returns null).
 *
 * Examples:
 *   >>> // mergeOrThrow([boxA, boxB]).attributes.position.count -> boxA count + boxB count
 */
export function mergeOrThrow(geometries) {
  const merged = mergeGeometries(geometries);
  if (!merged) throw new Error("mergeGeometries failed: the parts have different attributes or indexing");
  return merged;
}

export default {
  name: "pool-basin",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Pool basin",
  params: {width: 4.5, length: 7, depth: 1.3},
  /**
   * Pure function. The floor and walls of the pool, facing inwards. The rim is at y = 0, the floor at y = -depth;
   * the pool spans x in [-width/2, width/2] and z in [-length/2, length/2].
   *
   * Args:
   *   width, length, depth (number): inside sizes in metres
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({width: 4.5, length: 7, depth: 1.3}).boundingBox after computeBoundingBox() -> y from -1.3 to 0
   */
  build({width, length, depth}) {
    const halfW = width / 2, halfL = length / 2, midY = -depth / 2;
    const floor = metricPlane(width, length).rotateX(-Math.PI / 2).translate(0, -depth, 0);
    const far = metricPlane(width, depth).translate(0, midY, -halfL);
    const near = metricPlane(width, depth).rotateY(Math.PI).translate(0, midY, halfL);
    const left = metricPlane(length, depth).rotateY(Math.PI / 2).translate(-halfW, midY, 0);
    const right = metricPlane(length, depth).rotateY(-Math.PI / 2).translate(halfW, midY, 0);
    return mergeOrThrow([floor, far, near, left, right]);
  },
};

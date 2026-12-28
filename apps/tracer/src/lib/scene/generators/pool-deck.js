/** Pool deck: the flat paved ground around a pool, a big square with the pool's rectangle cut out, UVs in metres. */
import * as THREE from "three";

export default {
  name: "pool-deck",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Pool deck",
  params: {size: 24, holeWidth: 5.1, holeLength: 7.6},
  /**
   * Pure function. A square ground slab at y = 0 facing +Y with a centred rectangular hole.
   *
   * Args:
   *   size (number): side of the deck in metres
   *   holeWidth, holeLength (number): the hole along X and Z in metres
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({size: 24, holeWidth: 5, holeLength: 7}) -> a 24 m square with a 5 x 7 m hole
   */
  build({size, holeWidth, holeLength}) {
    const half = size / 2, hw = holeWidth / 2, hl = holeLength / 2;
    const shape = new THREE.Shape([new THREE.Vector2(-half, -half), new THREE.Vector2(half, -half), new THREE.Vector2(half, half), new THREE.Vector2(-half, half)]);
    shape.holes.push(new THREE.Path([new THREE.Vector2(-hw, -hl), new THREE.Vector2(-hw, hl), new THREE.Vector2(hw, hl), new THREE.Vector2(hw, -hl)]));
    return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);  // shape y becomes -z; ShapeGeometry uvs are the shape coordinates, so metres
  },
};

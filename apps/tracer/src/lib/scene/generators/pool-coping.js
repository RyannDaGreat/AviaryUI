/** Pool coping: the rounded stone edge that frames a pool, a rectangular ring slab with bullnose edges. */
import * as THREE from "three";

const CURVE_SEGMENTS = 1;     // the ring is straight-sided: one segment per side
const BEVEL_SEGMENTS = 6;     // enough for the bullnose to catch a smooth highlight

export default {
  name: "pool-coping",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Pool coping",
  params: {innerWidth: 4.42, innerLength: 6.92, band: 0.32, thickness: 0.05, bevel: 0.022},
  /**
   * Pure function. A rectangular ring slab lying flat with its underside at y = 0 and rounded edges all round.
   *
   * Args:
   *   innerWidth, innerLength (number): the opening in metres (a little smaller than the pool, so the stone overhangs the water)
   *   band (number): width of the stone ring in metres
   *   thickness (number): slab thickness in metres
   *   bevel (number): radius of the rounded edges in metres
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({innerWidth: 4.4, innerLength: 6.9, band: 0.32, thickness: 0.05, bevel: 0.02}) -> a 5.04 x 7.54 m frame
   */
  build({innerWidth, innerLength, band, thickness, bevel}) {
    const rect = (w, l) => [new THREE.Vector2(-w / 2, -l / 2), new THREE.Vector2(w / 2, -l / 2), new THREE.Vector2(w / 2, l / 2), new THREE.Vector2(-w / 2, l / 2)];
    const outerW = innerWidth + 2 * band - 2 * bevel, outerL = innerLength + 2 * band - 2 * bevel;  // ExtrudeGeometry bevels grow outwards: shrink the outline to keep the stated size
    const shape = new THREE.Shape(rect(outerW, outerL));
    shape.holes.push(new THREE.Path(rect(innerWidth + 2 * bevel, innerLength + 2 * bevel).reverse()));
    const geometry = new THREE.ExtrudeGeometry(shape, {depth: thickness - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: BEVEL_SEGMENTS, curveSegments: CURVE_SEGMENTS});
    return geometry.rotateX(-Math.PI / 2).translate(0, bevel, 0);  // extrusion runs along +Z: turn it to run up, resting on y = 0
  },
};

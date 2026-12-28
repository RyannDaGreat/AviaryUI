/** Pool strip: a flat tiled band (lane line, waterline band) with UVs in metres, lying flat facing +Y. */
import {metricPlane} from "./pool-basin.js";

export default {
  name: "pool-strip",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Tile strip",
  params: {width: 0.25, length: 5},
  /**
   * Pure function. A flat rectangle facing +Y, centred on the origin, width along X and length along Z.
   *
   * Args:
   *   width, length (number): metres
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({width: 0.25, length: 5}).attributes.normal.getY(0) -> 1
   */
  build({width, length}) {
    return metricPlane(width, length).rotateX(-Math.PI / 2);
  },
};

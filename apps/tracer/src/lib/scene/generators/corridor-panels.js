/** Corridor panels: bevelled wall and ceiling plates between the ribs, or (part "backing") the dark hull behind them. */
import * as THREE from "three";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {mergeOrThrow, metricPlane} from "./pool-basin.js";
import {corridorProfile, profileSegments, bayCount, offsetPolyline} from "./corridor-ribs.js";

const PANEL_SEGMENTS = 3;    // rounded-box smoothness: the bevels catch the light strips

/**
 * Pure function. Turns a flat part built in segment space (x along the segment, y inwards, z against the corridor)
 * so it lies on a profile segment.
 *
 * Args:
 *   geometry (THREE.BufferGeometry): mutated and returned
 *   segment (object): from profileSegments
 *   along (number): position along the segment from its start, metres
 *   inset (number): distance in from the segment, metres
 *   z (number): position along the corridor
 *
 * Returns:
 *   THREE.BufferGeometry
 *
 * Examples:
 *   >>> // placeOnSegment(box, leftWallSegment, 1.1, 0.02, -0.6) -> box standing on the left wall, 1.1 m up
 */
export function placeOnSegment(geometry, segment, along, inset, z) {
  const [dx, dy] = segment.direction, [nx, ny] = segment.normal;
  const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(dx, dy, 0), new THREE.Vector3(nx, ny, 0), new THREE.Vector3(0, 0, -1));  // direction x inward normal = -Z: a right-handed basis, so triangle winding is not mirrored
  basis.setPosition(segment.start[0] + dx * along + nx * inset, segment.start[1] + dy * along + ny * inset, z);
  return geometry.applyMatrix4(basis);
}

export default {
  name: "corridor-panels",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Corridor panels",
  params: {width: 3, height: 2.8, chamfer: 0.6, length: 14.4, spacing: 1.2, ribThickness: 0.24, thickness: 0.05, gap: 0.035, bevel: 0.012, panelSize: 1.15, chamferPanels: false, part: "panels"},
  /**
   * Pure function. Panels: one bevelled plate per bay per wall and ceiling segment (long walls split into plates near
   * panelSize tall), standing `thickness` proud of the hull. Backing: the hull itself, one flat strip per segment for
   * the full length, so nothing shows through the seams.
   *
   * Args:
   *   width, height, chamfer, length, spacing: the corridor (see corridor-ribs)
   *   ribThickness (number): the ribs' size along the corridor, so plates fit between them
   *   thickness, gap, bevel (number): plate depth, the seam between plates, edge rounding (metres)
   *   panelSize (number): target plate size along a segment, metres
   *   chamferPanels (boolean): plate the chamfers too (false leaves them as bare channels for light strips)
   *   part (string): "panels" or "backing"
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({...defaults, part: "panels"}) -> 12 bays x (2 + 2 + 2) wall plates and 12 ceiling plates
   */
  build({width, height, chamfer, length, spacing, ribThickness, thickness, gap, bevel, panelSize, chamferPanels, part}) {
    const bays = bayCount(length, spacing), segments = profileSegments(corridorProfile(width, height, chamfer));
    if (part === "backing") {
      const hull = profileSegments(offsetPolyline(corridorProfile(width, height, chamfer), 0.001));  // a millimetre behind the plates' back faces
      return mergeOrThrow(hull.map(segment => placeOnSegment(metricPlane(segment.length, bays * spacing).rotateX(-Math.PI / 2), segment, segment.length / 2, 0, -bays * spacing / 2).toNonIndexed()));
    }
    if (part !== "panels") throw new Error(`corridor-panels: unknown part "${part}"`);
    const plates = [], depth = spacing - ribThickness - gap;
    segments.forEach((segment, index) => {
      const isChamfer = index === 1 || index === 3;
      if (isChamfer && !chamferPanels) return;
      const count = Math.max(1, Math.round(segment.length / panelSize)), size = segment.length / count;
      for (let bay = 0; bay < bays; bay++) {
        for (let i = 0; i < count; i++) {
          const plate = new RoundedBoxGeometry(size - gap, thickness, depth, PANEL_SEGMENTS, bevel);
          plates.push(placeOnSegment(plate, segment, (i + 0.5) * size, thickness / 2, -(bay + 0.5) * spacing));
        }
      }
    });
    return mergeOrThrow(plates.map(plate => plate.index ? plate.toNonIndexed() : plate));
  },
};

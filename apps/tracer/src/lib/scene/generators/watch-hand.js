/**
 * Watch hand: faceted dauphine hour and minute hands (a long kite with a raised centre ridge, so one facet flashes
 * while the other stays dark) and a slim needle seconds hand, each with its hub, set to an angle on the dial.
 */
import * as THREE from "three";
import {MM, creaseMerge} from "./chess-base.js";
import {DIAL_Y} from "./watch-case.js";

const FACET_CREASE = THREE.MathUtils.degToRad(10);  // every facet keeps its own normal: hands are cut flat, not rounded

/**
 * Hand kinds: blade outline (mm, pointing to -Z from the pinion), ridge height, height above the dial, hub radius.
 * The facets slope ~11° (ridge / halfWidth): steep enough that the two sides read differently, shallow enough that a
 * facet facing up still mirrors a softbox just above the camera instead of the black studio.
 */
const HANDS = {
  hour: {tail: 2.4, shoulder: -1.6, tip: -10.2, halfWidth: 1.15, edge: 0.14, ridge: 0.23, lift: 0.7, hub: 1.5},
  minute: {tail: 2.6, shoulder: -1.8, tip: -14.8, halfWidth: 0.95, edge: 0.14, ridge: 0.19, lift: 1.25, hub: 1.25},
  second: {tail: 4.6, shoulder: 0.2, tip: -14.6, halfWidth: 0.22, edge: 0.12, ridge: 0.06, lift: 1.8, hub: 0.75},
};

/**
 * Pure function. A faceted blade: an outline of up to six points (tail, two right shoulders, tip, two left shoulders)
 * with vertical edges, a flat bottom, and a top roofed up to a centre ridge. With shoulderA = shoulderB it is a kite
 * (dauphine hand); with two shoulders it is an elongated hexagon (a faceted baton index).
 *
 * Args:
 *   spec ({tail, shoulderA, shoulderB, tip: z positions in mm (tail > shoulderA >= shoulderB > tip),
 *          halfWidth, edge (height of the vertical edge), ridge (rise of the ridge above the edge)})
 *
 * Returns:
 *   THREE.BufferGeometry: indexed, position + uv, closed, bottom on y = 0
 *
 * Examples:
 *   >>> // bladeSolid({tail: 2, shoulderA: -1, shoulderB: -1, tip: -10, halfWidth: 1, edge: 0.1, ridge: 0.3}) -> a 12 mm dauphine blade
 */
export function bladeSolid({tail, shoulderA, shoulderB, tip, halfWidth, edge, ridge}) {
  const outline = [[0, tail], [halfWidth, shoulderA], [halfWidth, shoulderB], [0, tip], [-halfWidth, shoulderB], [-halfWidth, shoulderA]];
  const count = outline.length;
  const positions = [];
  outline.forEach(([x, z]) => positions.push(x, 0, z));                  // 0..5: bottom outline
  outline.forEach(([x, z]) => positions.push(x, edge, z));               // 6..11: top outline
  positions.push(0, edge + ridge, shoulderA, 0, edge + ridge, shoulderB);  // 12, 13: ridge
  const T = i => count + i, RA = 12, RB = 13;
  const index = [
    0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 5, 4,                                  // bottom (faces down)
    T(0), T(1), RA, RA, T(1), T(2), RA, T(2), RB, RB, T(2), T(3),        // right roof
    T(0), RA, T(5), RA, T(4), T(5), RA, RB, T(4), RB, T(3), T(4),        // left roof
  ];
  for (let i = 0; i < count; i++) { const j = (i + 1) % count; index.push(i, j, T(j), i, T(j), T(i)); }  // edges
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(positions.length / 3 * 2).fill(0), 2));
  geometry.setIndex(dropDegenerate(positions, index));
  return geometry;
}

/**
 * Pure function. Removes zero-area triangles (a kite's shoulders coincide, which collapses some faces).
 *
 * Examples:
 *   >>> // dropDegenerate([0,0,0, 1,0,0, 2,0,0], [0, 1, 2]) -> []
 */
function dropDegenerate(positions, index) {
  const out = [], p = i => new THREE.Vector3(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
  for (let t = 0; t < index.length; t += 3) {
    const a = p(index[t]), b = p(index[t + 1]), c = p(index[t + 2]);
    if (b.sub(a).cross(c.sub(a)).lengthSq() > 1e-12) out.push(index[t], index[t + 1], index[t + 2]);
  }
  return out;
}

export default {
  name: "watch-hand",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Watch hand",
  params: {kind: "minute", angle: 60},
  /**
   * Pure function. One hand with its hub, turned clockwise (seen from above the dial) by `angle` from 12 o'clock,
   * in the watch frame, metres.
   *
   * Args:
   *   params ({kind: "hour"|"minute"|"second", angle: degrees clockwise from 12})
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({kind: "minute", angle: 90}) -> the minute hand pointing at 3 o'clock (+X)
   */
  build({kind, angle}) {
    const spec = HANDS[kind];
    if (!spec) throw new Error(`watch-hand: unknown kind "${kind}" (hour, minute or second)`);
    const blade = bladeSolid({...spec, shoulderA: spec.shoulder, shoulderB: spec.shoulder});
    const hub = new THREE.CylinderGeometry(spec.hub, spec.hub, spec.edge + spec.ridge, 48);
    hub.translate(0, (spec.edge + spec.ridge) / 2, 0);
    const geometry = creaseMerge([blade, hub], FACET_CREASE);
    geometry.rotateY(-THREE.MathUtils.degToRad(angle));
    geometry.translate(0, DIAL_Y + spec.lift, 0);
    return geometry.scale(MM, MM, MM);
  },
};

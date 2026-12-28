/** Pool ladder: two chrome handrails that rise out of the water and arch over the coping onto the deck, with treads. */
import * as THREE from "three";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {mergeOrThrow} from "./pool-basin.js";

const TUBE_SEGMENTS = 160;        // along each rail: the arch stays round in close-ups
const TUBE_RADIAL = 24;
const TREAD_DEPTH = 0.09;         // a real stainless ladder tread is about 9 cm deep and 2 cm thick
const TREAD_THICKNESS = 0.022;
const TREAD_ROUNDING = 0.008;
const TREAD_SEGMENTS = 3;

/**
 * Pure function. The centre line of one handrail in ladder space: up out of the water at `standoff` from the wall
 * (the wall is the plane z = 0, the pool is +z, the deck is -z, the rim is y = 0), over an arch, down to the deck.
 *
 * Args:
 *   x (number): rail position across the ladder, metres
 *   p (object): build params
 *
 * Returns:
 *   THREE.CurvePath
 *
 * Examples:
 *   >>> // railPath(0.25, defaults).getPoint(0) -> Vector3(0.25, -bottom, standoff)
 */
function railPath(x, {bottom, height, standoff, reach, arch}) {
  const path = new THREE.CurvePath();
  const foot = new THREE.Vector3(x, -bottom, standoff), riseTop = new THREE.Vector3(x, height, standoff);
  const landTop = new THREE.Vector3(x, height, -reach), anchor = new THREE.Vector3(x, 0, -reach);
  path.add(new THREE.LineCurve3(foot, riseTop));
  path.add(new THREE.CubicBezierCurve3(riseTop, new THREE.Vector3(x, height + arch, standoff), new THREE.Vector3(x, height + arch, -reach), landTop));
  path.add(new THREE.LineCurve3(landTop, anchor));
  return path;
}

export default {
  name: "pool-ladder",
  label: "Pool ladder",
  params: {span: 0.52, radius: 0.022, bottom: 1.0, height: 0.5, standoff: 0.1, reach: 0.42, arch: 0.36, treads: 3, treadSpacing: 0.27},
  /**
   * Pure function. Both rails and the treads, in ladder space (see railPath).
   *
   * Args:
   *   span (number): distance between the rails, metres
   *   radius (number): tube radius, metres (a real handrail is 4-5 cm across)
   *   bottom (number): how deep the rails reach under the rim, metres
   *   height, reach, arch (number): top of the straight rise, how far onto the deck the rail lands, extra height of the arch
   *   standoff (number): rail distance from the wall
   *   treads (number): number of treads; treadSpacing (number): vertical step, metres
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build(defaults) -> two arched rails 0.52 m apart with three treads under the water line
   */
  build(params) {
    const {span, radius, treads, treadSpacing, standoff} = params;
    const parts = [-span / 2, span / 2].map(x => new THREE.TubeGeometry(railPath(x, params), TUBE_SEGMENTS, radius, TUBE_RADIAL, false).toNonIndexed());
    for (let i = 0; i < treads; i++) {
      const tread = new RoundedBoxGeometry(span, TREAD_THICKNESS, TREAD_DEPTH, TREAD_SEGMENTS, TREAD_ROUNDING);
      parts.push(tread.translate(0, -(i + 1) * treadSpacing, standoff));
    }
    return mergeOrThrow(parts.map(part => part.index ? part.toNonIndexed() : part));
  },
};

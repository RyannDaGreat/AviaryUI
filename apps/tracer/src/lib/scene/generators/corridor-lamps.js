/** Corridor lamps: small indicator lamps on the inner face of every rib, a pair per rib at the same height. */
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {mergeOrThrow} from "./pool-basin.js";
import {bayCount} from "./corridor-ribs.js";

const LAMP_SEGMENTS = 2;

export default {
  name: "corridor-lamps",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Rib lamps",
  params: {width: 3, length: 14.4, spacing: 1.2, ribDepth: 0.16, y: 1.25, lampWidth: 0.03, lampHeight: 0.16, proud: 0.008},
  /**
   * Pure function. A small rounded bar on each rib's inner face, both walls.
   *
   * Args:
   *   width, length, spacing (number): the corridor (see corridor-ribs)
   *   ribDepth (number): how far ribs stand proud of the walls, metres
   *   y (number): lamp height, metres
   *   lampWidth, lampHeight, proud (number): lamp size across the rib, height and how far it stands out, metres
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({...defaults}) -> 26 bars 16 cm tall at 1.25 m
   */
  build({width, length, spacing, ribDepth, y, lampWidth, lampHeight, proud}) {
    const lamps = [];
    for (let rib = 0; rib <= bayCount(length, spacing); rib++) {
      for (const side of [-1, 1]) lamps.push(new RoundedBoxGeometry(proud * 2, lampHeight, lampWidth, LAMP_SEGMENTS, proud * 0.9).translate(side * (width / 2 - ribDepth), y, -rib * spacing));
    }
    return mergeOrThrow(lamps);  // RoundedBoxGeometry is already non-indexed
  },
};

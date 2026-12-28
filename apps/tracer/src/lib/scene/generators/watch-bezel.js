/** Watch bezel: a polished, softly domed ring around the crystal with a fine coin edge on its outer wall. */
import {MM, creaseMerge, joinGroups, revolve, sampleProfile, smoothstep} from "./chess-base.js";
import {BAND_TOP, BEZEL_INNER} from "./watch-case.js";

const OUTER = 19.25;        // mm: the bezel overhangs the band a little
const TOP = 11.9;           // mm
const COIN_EDGE_RIDGES = 120;
const COIN_EDGE_DEPTH = 0.06;  // mm: fine knurling that breaks the light into a sparkle
const SEGMENTS = 480;       // 4 steps per ridge

/**
 * Pure function. The bezel's closed cross-section in mm, counter-clockwise in (r, y) so the faces point out.
 *
 * Examples:
 *   >>> // bezelGroups()[0] -> [[16.4, 9.4], [19.25, 9.4]] (the underside)
 */
function bezelGroups() {
  return joinGroups([
    [[BEZEL_INNER, BAND_TOP], [OUTER, BAND_TOP]],
    [[OUTER, BAND_TOP], [OUTER, BAND_TOP + 0.9]],                                       // coin edge
    [[OUTER, BAND_TOP + 0.9], [19.0, 10.9], [17.9, 11.65], [16.9, TOP]],                // polished dome
    [[16.9, TOP], [BEZEL_INNER, TOP - 0.25]],
    [[BEZEL_INNER, TOP - 0.25], [BEZEL_INNER, BAND_TOP]],
  ]);
}

/**
 * Command (mutates p). Cuts the coin edge: shallow grooves on the outer wall only.
 *
 * Args:
 *   p (THREE.Vector3): vertex in mm, mutated
 *   angle (number): radians around the axis
 */
function coinEdge(p, angle) {
  const radius = Math.hypot(p.x, p.z);
  const onWall = smoothstep(OUTER - 0.05, OUTER, radius) * smoothstep(BAND_TOP, BAND_TOP + 0.15, p.y) * smoothstep(BAND_TOP + 0.9, BAND_TOP + 0.75, p.y);
  const groove = Math.pow(0.5 + 0.5 * Math.cos(angle * COIN_EDGE_RIDGES), 2);
  const scale = 1 - COIN_EDGE_DEPTH * groove * onWall / radius;
  p.x *= scale; p.z *= scale;
}

export default {
  name: "watch-bezel",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Watch bezel",
  params: {},
  /**
   * Pure function. The bezel ring in the watch frame, metres.
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({}).boundingBox -> radius 0.01925, y 0.0094..0.0119
   */
  build() {
    return creaseMerge([revolve(sampleProfile(bezelGroups(), 3), SEGMENTS, coinEdge)]).scale(MM, MM, MM);
  },
};

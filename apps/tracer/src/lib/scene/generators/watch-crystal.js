/** Watch crystal: a sapphire disc with a gently domed top, a solid 2 mm thick (so it refracts the dial). */
import {MM, creaseMerge, joinGroups, revolve, sampleProfile} from "./chess-base.js";
import {CRYSTAL_RADIUS, CRYSTAL_SEAT} from "./watch-case.js";

const EDGE_TOP = 11.6;   // mm: top of the crystal's vertical edge
const DOME_TOP = 12.6;   // mm: centre of the dome
const SEGMENTS = 160;

/**
 * Pure function. The crystal's profile groups in mm, axis to axis.
 *
 * Examples:
 *   >>> // crystalGroups().at(-1).at(-1) -> [0, 12.6]
 */
function crystalGroups() {
  return joinGroups([
    [[0, CRYSTAL_SEAT], [CRYSTAL_RADIUS, CRYSTAL_SEAT]],
    [[CRYSTAL_RADIUS, CRYSTAL_SEAT], [CRYSTAL_RADIUS, EDGE_TOP]],
    [[CRYSTAL_RADIUS, EDGE_TOP], [15.7, 12.05], [11, 12.45], [5, 12.58], [0, DOME_TOP]],
  ]);
}

export default {
  name: "watch-crystal",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Watch crystal",
  params: {},
  /**
   * Pure function. The crystal in the watch frame, metres.
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({}).boundingBox -> radius 0.0163, y 0.0104..0.0126
   */
  build() {
    return creaseMerge([revolve(sampleProfile(crystalGroups(), 2), SEGMENTS)]).scale(MM, MM, MM);
  },
};

/**
 * The universe atlas row of Dinosaur Valley (universe/index.js; one import line there adds it): the nearest valley of the sample world, started at the visitor's spot
 * on its south side looking over the valley at the volcano (the Places row `dinosaurs:valley`, places.js). The valley is natural (placed by world generation), so no forced request.
 */
import {locate, terrainFor} from "../places.js";
import {UNIVERSE_SEED} from "../universe/seed.js";

/** Id of the Places row of the valley (places.js `planKind`). */
export const VALLEY_PLACE = "dinosaurs:valley";

/** Query (memoized). The visitor's spot at the nearest valley of the sample world: {start, subject}. */
const spot = (() => {
  let memo = null;
  return () => {
    if (!memo) {
      const s = locate(VALLEY_PLACE, terrainFor(UNIVERSE_SEED), {x: 0, z: 0});
      if (!s) throw new Error(`dinosaurs atlas: the sample world has no ${VALLEY_PLACE}`);
      memo = {start: {x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch ?? 0}, subject: {focus: s.focus}};
    }
    return memo;
  };
})();

export const DINO_ROWS = [
  {id: "dino_valley", name: "Dinosaur Valley", body: "home", ring: "far", made: "site", reach: "walk",
    blurb: "A valley of tree ferns, cycads and tall conifers with a swamp lake, tar pits, a smoking volcano and dinosaurs of every kind. Catch them in Buddyballs.",
    start: () => spot().start, subject: () => spot().subject},
];

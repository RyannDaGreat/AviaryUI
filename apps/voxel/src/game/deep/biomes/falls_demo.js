/**
 * The Falls Reach demo (deep/biomes/falls_reach.js): the start is the Places spot of the biome in the sample world (deep/places.js `findBiomeSpot`; tests/falls294_layout.mjs checks that it
 * still is). A change to the placement or the shape of the hall can move the spot: run the test and copy the spot it prints.
 */
import {demoAt, BASICS} from "./nook_demos.js";

/** Where to start: [x, y, z, yaw]; y is the first free block above the floor. On the south shore, facing the fall. */
export const FALLS_STARTS = {falls_reach: [-227.5, -384, 57.5, -0.318]};
/** A rowboat for the rapids on top of the basics (the lamp is for the path behind the water). */
const FALLS_KIT = [...BASICS, ["rowboat", 1]];

export const FALLS_DEMO = demoAt(FALLS_STARTS, "falls_reach", "Falls Reach Waterfall Cave", "mdi:waterfall",
  "A waterfall cavern: a lake under a cliff over two hundred blocks high, with a river pouring off the top in one wide ribbon into the mist. A path climbs the west wall to a ledge behind the water, with a low door to a hidden room and a chest. A rainbow stands on the lake. East of the lake a river runs down rapids: put the rowboat in at the top.",
  FALLS_KIT);

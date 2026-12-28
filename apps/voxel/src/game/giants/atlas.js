/**
 * Rows of the Land of Giants for the universe atlas (universe/index.js; one import line there adds them): the nearest land of the sample world, started at
 * the spot of its Places row (giants/places.js). The lands are natural (placed by world generation), so no forced requests.
 */
import {locate, terrainFor} from "../places.js";
import {UNIVERSE_SEED} from "../universe/seed.js";

/** Query (memoized). The visitor's spot at the nearest land of a Places row of the sample world: {start, subject}. */
const spotOf = (() => {
  const memo = new Map();
  return id => {
    if (!memo.has(id)) {
      const s = locate(id, terrainFor(UNIVERSE_SEED), {x: 0, z: 0});
      if (!s) throw new Error(`giants atlas: the sample world has no ${id}`);
      memo.set(id, {start: {x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch ?? 0}, subject: {focus: s.focus}});
    }
    return memo.get(id);
  };
})();

/** Pure function. An atlas row at the nearest land. @example row("land", "Land of Giants", "middle", "...").id // "giants_land" */
const row = (place, name, ring, blurb) => ({
  id: `giants_${place}`, name, body: "home", ring, made: place === "land" || place === "hall" ? "site" : "vast", reach: "walk", blurb,
  start: () => spotOf(`giants:${place}`).start, subject: () => spotOf(`giants:${place}`).subject,
});

export const GIANT_ROWS = [
  row("land", "Land of Giants", "middle", "A meadow with a hall built for giants: a door five times your height, a pasture with a shepherd giant and his sheep, a reading giant by the hearth."),
  row("hall", "Giants' hall", "middle", "Inside the giants' hall: armchairs, a table, a bed and a hearth at giant size, with ladders up the legs and a doormat you can read. Hide under the table."),
  row("beanstalk", "The Beanstalk", "middle", "A beanstalk behind the giants' hall. Climb it through the clouds: about a minute and a half of vines and leaves to rest on."),
  row("realm", "Cloud realm", "middle", "A castle of cloud at the top of the beanstalk, with a giant on a throne, a golden harp, a chest of rare things and a goose that lays golden eggs."),
];

/**
 * Places menu rows of the Ages: one per Age. Choosing one links you to the Age's arrival point (from any
 * world); inside the Age it puts you back at the arrival point. places.js registers these rows.
 */
import {AGES} from "./catalog.js";

/** Menu group of the rows. */
const GROUP = "Ages";

/**
 * Query. A Places row for an Age: links there (or walks you back to its arrival point when you are already in it).
 *
 * @param {object} age - catalog entry
 * @returns {object} a Places kind {id, label, group, blurb, locate}
 */
function agePlace(age) {
  return {id: `age:${age.id}`, label: age.name, group: GROUP, blurb: age.blurb, time: null,
    locate: () => ({x: 0, y: 0, z: 0, yaw: 0, travel: async g => {
      const [x, y, z] = age.spawn;
      if (g.ages.id === age.id) { g.player.teleport(x, y, z); g.player.yaw = age.yaw; return age.name; }
      await g.ages.link(age.id);
      return age.name;
    }})};
}

/** The rows, in catalog order. */
export const AGE_PLACES = AGES.map(agePlace);

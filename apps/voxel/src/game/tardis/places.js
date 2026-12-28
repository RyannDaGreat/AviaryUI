/**
 * Places rows of the Tardis (vast/places.js lists them; places.js registers them): one row for the box itself, and one per room inside. The inside lies in the same world as its box (site.js), so a row
 * puts you in the room of the box nearest to you in this world (a box is put down a few blocks away when the world has none): no other world is loaded.
 */
import {SPOTS} from "./plan.js";

/** Menu group of the rows. */
export const GROUP = "The Tardis";

/**
 * Query. A Places row for one room of the Tardis.
 *
 * @param {string} key - a SPOTS key (plan.js)
 * @param {string} label - the row's name
 * @param {string} blurb - one line
 * @returns {object} a Places kind {id, label, group, blurb, locate}
 */
function roomRow(key, label, blurb) {
  const s = SPOTS[key];
  return {
    id: `tardis:${key}`, label, group: GROUP, blurb, time: null,
    locate: () => ({x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: 0, exact: true, travel: async g => { await g.tardis.warpInside(key); return label; }}),
  };
}

export const PLACES = [
  roomRow("console", "The Tardis", "A police box that is bigger on the inside: a white hall with round lights in the walls, a six-sided console and a glass column that rises and falls. Pull the big lever to travel."),
  roomRow("scanner", "The Tardis: scanner", "The scanner wall of the console room, with a picture of the outside."),
  roomRow("wardrobe", "The Tardis: wardrobe", "Rails of coats and hats from every age, tall wardrobes and a long mirror."),
  roomRow("library", "The Tardis: library", "Bookcases to the ceiling, a reading table, armchairs and a lamp."),
  roomRow("bedroom", "The Tardis: bedroom", "A narrow bedroom with a bed, a wardrobe and a lamp."),
  roomRow("workshop", "The Tardis: workshop", "Benches, drawers and instruments under a lamp."),
  roomRow("lounge", "The Tardis: lounge", "A long couch, armchairs, a round table and a food machine."),
  roomRow("engine", "The Tardis: engine room", "Tall glass tubes of light on a dais, brass rings and panels along the walls."),
];

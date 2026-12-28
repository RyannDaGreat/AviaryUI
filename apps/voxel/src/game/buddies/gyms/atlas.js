/**
 * Rows of the Buddy gyms for the universe atlas (universe/index.js; one import line there adds them). Each gym stands at its region of
 * universe/regions.js (kind "gym", the row's `gym` names it); a visit starts in its yard, facing the door. The gym is raised by sites.js
 * the first time a player comes near, so the visit itself builds nothing. Kept light (no gym files) so the menus can read it.
 */
import {REGIONS} from "../../universe/regions.js";

/** Blocks between a visitor and the gym's door: the visitor stands in the yard, looking north at it (sites.js raises the gym round the door). */
export const DOOR_AHEAD = 4;

/** The gyms: id (region, atlas row and demo), name, icon, blurb. */
export const GYM_PLACES = [
  ["gym_glasshouse", "Glasshouse Gym", "mdi:flower", "A palm house of green glass. Find the way through the hedge maze, beat two gardeners, then Leader Fern and her giant Sporeling."],
  ["gym_frost", "Frost Rink Gym", "mdi:snowflake", "Ice under blue glass. Slide through the gaps in the snow walls, beat two skaters, then Leader Skadi and her giant Waddler."],
  ["gym_forge", "Forge Gym", "mdi:anvil", "Black iron over a lava lake. Cross on the plates as they rise and sink, beat two smiths, then Leader Brann and his giant Boulderback."],
  ["gym_lantern", "Lantern Gym", "mdi:lamp", "A dark maze lit by gold lanterns. Follow the light, beat two lamplighters, then Leader Noctua and her giant Nightkite."],
];

/** Query. The door of a gym (its region's centre). @throws {Error} when no region names the gym */
function doorOf(id) {
  const r = REGIONS.find(row => row.kind === "gym" && row.gym === id);
  if (!r) throw new Error(`buddy gyms: no region of universe/regions.js holds ${id}`);
  return r.at;
}

export const GYM_ROWS = GYM_PLACES.map(([id, name, , blurb]) => {
  const [x, z] = doorOf(id);
  return {id, name, body: "home", ring: "far", made: "build", reach: "walk", blurb, start: [x + 0.5, undefined, z + DOOR_AHEAD + 0.5, 0, 0], subject: {open: true, length: DOOR_AHEAD - 1}};
});

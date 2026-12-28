/**
 * The vampire castle's row for the universe atlas (universe/index.js imports it with one line): a fixed site (the castle is generated in every world
 * of the universe seed, vampire/site.js), reached on foot or through the Places menu and the Vampire Castle demo. A visit starts on the road below the
 * castle, looking up the pike-lined road at the gate. Kept light: it reads only place.js.
 */
import {CASTLE} from "./place.js";

/** The visitor stands on the road this many blocks south of the castle's middle: just past the foot of the crag (natural ground: the arrival search settles only on it), looking north up the road at the castle. */
const ROAD_START = 100;
/**
 * How far up the visitor looks at the start (radians above level, 0.3 is about 17 degrees). From the foot of the crag the gate and the towers are 25 to 50 degrees above the eye,
 * so a level look shows only the slope and the pikes: with this the castle fills the top of the first view (tests/vampire_view.mjs).
 */
const START_PITCH = 0.3;
/** Blocks ahead of the start that must be open air (the road climbs; the gatehouse is farther). */
const OPEN_AHEAD = 3;

export const CASTLE_ROWS = [{
  id: "vampire_castle", name: "Vampire Castle", body: "home", ring: "far", made: "site", reach: "walk",
  blurb: "A castle on a crag with people on pikes along the road. Vampires live in it and keep to the dark: sun and lamps burn them.",
  sites: [{kind: "vampire_castle", x: CASTLE.x, z: CASTLE.z, reach: CASTLE.reach}],
  start: [CASTLE.x + 0.5, undefined, CASTLE.z + ROAD_START + 0.5, 0, START_PITCH],
  subject: {open: true, length: OPEN_AHEAD},
}];

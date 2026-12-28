/**
 * The Tank Arena's row for the universe atlas (universe/index.js imports it with one line): a fixed site (the valley is generated in every
 * world of the universe seed, tankarena/site.js), reached on foot or through the Places menu and the Tank Arena demo. A visit starts behind
 * the west start spot, looking east down the valley at the other tanks. Kept light: it reads only place.js.
 */
import {ARENA, startSpots} from "./place.js";

/** The visitor stands this many blocks behind (west of) the first tank and this far to its side (south of it, clear of its tracks), so the whole tank and the valley are in view. */
const BEHIND = 13, SIDE = 8;
/** Blocks ahead of the start that must be open (the parked tanks are vehicles, not blocks). */
const OPEN_AHEAD = 3;

const first = startSpots(2)[0];

export const ARENA_ROWS = [{
  id: "tank_arena", name: "Tank Arena", body: "home", ring: "far", made: "site", reach: "walk",
  blurb: "A grassy valley between two snowy mountains where tanks take turns to shell each other. Get in a tank to play against bots.",
  sites: [{kind: "tank_arena", x: ARENA.x, z: ARENA.z, reach: ARENA.reach}],
  start: [first.x - BEHIND + 0.5, undefined, first.z + SIDE + 0.5, -Math.PI / 2, -0.12],
  subject: {open: true, length: OPEN_AHEAD},
}];

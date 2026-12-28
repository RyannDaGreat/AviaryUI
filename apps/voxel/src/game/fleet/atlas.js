/**
 * The Fleet Anchorage's row for the universe atlas (universe/index.js imports it with one line): a fixed site (the flooded berth and the carrier in
 * it are generated in every world of the universe seed, site.js), reached by boat, by air, or through the Places menu. A visit starts on the flight
 * deck beside the island, looking down the runway toward the bow, and brings the carrier's planes to their places (runtime.js).
 */
import {SEA} from "../constants.js";
import {ANCHORAGES, SHIP, CARRIER_YAW} from "./place.js";
import {BASES, BASE_YAW} from "./base_place.js";

/** The visitor stands this far behind the island's front (u) and this far to starboard of the centre line (v): on the deck, clear of the catapult track and the lights. */
const STAND_U = -12, STAND_V = 6;
/** Blocks ahead of the start that must be open (the runway). */
const OPEN_AHEAD = 6;

/** The visitor stands this far west of the base's middle (u) and this far north of the runway's middle line (v): on the strip between the apron and the runway, at the runway's head. */
const BASE_STAND_U = -86, BASE_STAND_V = -10;

/** The airbases' rows: land sites, reached on foot or by air. A visit starts at the head of the runway; the base's garrison and planes are made on arrival (baseops.js). */
const BASE_ROWS = BASES.map(b => ({
  id: b.id, name: b.name, body: "home", ring: "far", made: "site", reach: "walk",
  blurb: "An enemy-held airbase: a runway, hangars, a control tower, a fuel dump and anti-air guns. Enemy planes wait on the apron. /mission capture takes it: then it is yours, with planes to fly (a biplane with a glider on tow, a VTOL jet, a blimp).",
  sites: [{kind: "airbase", x: b.x, z: b.z, reach: b.reach}],
  start: [b.x + BASE_STAND_U + 0.5, b.L + 1, b.z + BASE_STAND_V + 0.5, BASE_YAW, 0],
  subject: {open: true, length: OPEN_AHEAD},
  arrive: async game => (await import("./baseops.js")).placeBase(game),
}));

const CARRIER_ROWS = ANCHORAGES.map(a => ({
  id: a.id, name: a.name, body: "home", ring: "far", made: "site", reach: "fly",
  blurb: a.enemy ? "An enemy carrier group: a carrier with enemy planes on its deck, pirate crew and warships in its bay. Its planes scramble when you come near. /mission assault sinks the group for a reward."
    : "An aircraft carrier moored in a flooded bay: a flight deck, a hangar, crew quarters and a bridge. Planes wait on the deck. Right click the pilot console of one to fly.",
  sites: [{kind: "carrier", x: a.x, z: a.z, reach: a.reach}],
  start: [a.x + STAND_U + 0.5, SEA + SHIP.deckH + 1, a.z + STAND_V + 0.5, CARRIER_YAW, 0],
  subject: {open: true, length: OPEN_AHEAD},
  arrive: async game => (await import("./runtime.js")).placePlanes(game),
}));

export const FLEET_ROWS = [...CARRIER_ROWS, ...BASE_ROWS];

/**
 * Demos of Amateria (demos.js lists them after its own): the landing, the tower door and the cupola. Each starts the Age at a chosen spot.
 */
import {ageSeed} from "../../ages/catalog.js";
import {AMATERIA_AGE, TOWER, DIAL_AT} from "./age.js";
import {SPOTS} from "./places.js";

/** The sample world of every demo (the universe seed). */
const SAMPLE = "penguin";
/** Kit: a way home and a few torches. */
const KIT = [["book_home", 1], ["torch", 4]];

/** Pure function. A player row at a spot {x, y, z, yaw}. @example playerAt({x: 1, y: 2, z: 3, yaw: 0}).spawn // [1, 2, 3] */
export const playerAt = ({x, y, z, yaw}) => ({x, y, z, yaw, pitch: 0, spawn: [x, y, z]});

/** The middle dial of the switchboard: what the cupola demos look at (the glass room is closed, so the view check wants a subject, not open sky). */
const DIAL_VIEW = [TOWER.x + DIAL_AT[1][0] + 0.5, TOWER.cupolaFloor + 1.5, TOWER.z + DIAL_AT[1][1] + 0.5];

const seed = ageSeed(AMATERIA_AGE.id, SAMPLE);

export const AMATERIA_DEMOS = [
  {
    id: "amateria", name: "Amateria (Myst-style Age)", icon: "mdi:temple-buddhist",
    blurb: "A Myst-style Age reached by linking book: a pier over a dark sea at dusk, a red pagoda tower, three machines on three rocks and a long ride in a glass orb at the end. Thunder far off.",
    spec: {name: "Amateria", seed, mode: "survival", give: KIT, player: playerAt(SPOTS.arrival)},
    subject: {open: true},
  },
  {
    id: "amateria_cupola", name: "Amateria: the cupola", icon: "mdi:orbit",
    blurb: "The glass room on top of the red tower: three fork dials, a cradle and a blue lamp, with the whole island of tracks laid out below.",
    spec: {name: "Amateria: the cupola", seed, mode: "survival", give: KIT, player: playerAt(SPOTS.cupola)},
    subject: {at: DIAL_VIEW},
  },
  {
    id: "amateria_ride", name: "Amateria: ready to ride", icon: "mdi:ferris-wheel",
    blurb: "All three machines solved and the dials set to the true route: step on the cradle and ride the glass orb out over the sea to the Far Light.",
    spec: {name: "Amateria: ready to ride", seed, mode: "survival", give: KIT, player: playerAt(SPOTS.cupola), ageState: {solved: [true, true, true], autoDials: true}},
    subject: {at: DIAL_VIEW},
  },
];

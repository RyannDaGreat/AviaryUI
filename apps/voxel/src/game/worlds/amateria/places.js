/**
 * Places rows of Amateria (places.js registers them, group "Amateria"): the arrival, the tower's plaza, the cupola, the three machines and the Far Light. From
 * another world a row links you to the Age (ages/manager.js `link`) and puts you at the spot; inside the Age it takes you there directly. Every spot has an
 * explicit height (the sea is below it: a ground search would find the water).
 */
import {AMATERIA_AGE, ARRIVAL, DECK_Y, TOWER, FAR_LIGHT} from "./age.js";
import {worldXZ} from "./machines.js";

/** Menu group. */
const GROUP = "Amateria";
/** Blocks in front of a machine's note where its spot stands (local lz), and the spot's height over the deck's top block. */
const MACHINE_BACK = -7, STAND = DECK_Y + 1;
/** Yaw of a player facing north (0), east, west: the game turns the view by `-sin(yaw), -cos(yaw)`. */
const FACE = {north: 0, east: -Math.PI / 2, west: Math.PI / 2, south: Math.PI};

/**
 * Pure function. The spot in front of a machine, looking at it.
 *
 * @param {string} name - machine @param {number} yaw - facing
 * @returns {{x: number, y: number, z: number, yaw: number}}
 * @example machineSpot("chime", FACE.east) // {x: 98.5, y: 46, z: 0.5, yaw: -1.5707963267948966}
 */
export const machineSpot = (name, yaw) => { const [x, z] = worldXZ(name, 0, MACHINE_BACK); return {x: x + 0.5, y: STAND, z: z + 0.5, yaw}; };

/** The spots by place id (all fixed: the world is hand made, so nothing here depends on the seed). */
export const SPOTS = {
  arrival: {x: ARRIVAL.spawn[0], y: ARRIVAL.spawn[1], z: ARRIVAL.spawn[2], yaw: ARRIVAL.yaw},
  tower: {x: 0.5, y: STAND, z: 16.5, yaw: FACE.north},
  cupola: {x: -1.5, y: TOWER.cupolaFloor + 1, z: 0.5, yaw: FACE.south}, // facing the dials, west of the track, which leaves by the arch at x 0
  weighbridge: machineSpot("weighbridge", FACE.north),
  chime: machineSpot("chime", FACE.east),
  tumble: machineSpot("tumble", FACE.west),
  farlight: {x: FAR_LIGHT.x + 0.5, y: STAND, z: FAR_LIGHT.z + 14.5, yaw: FACE.north},
};

/**
 * Query. The spot that takes the player to a point of Amateria: directly when already there, else a link with the arrival moved.
 *
 * @param {{x: number, y: number, z: number, yaw: number}} s - the spot @param {string} label - what to tell the player
 */
function travelTo(s, label) {
  return {x: 0, y: 0, z: 0, yaw: 0, travel: async g => {
    if (g.ages.id === AMATERIA_AGE.id) {
      g.player.teleport(s.x, s.y, s.z); g.player.yaw = s.yaw; g.player.pitch = 0;
      g.loading = true;
      return label;
    }
    await g.ages.link(AMATERIA_AGE.id, {arrive: spec => ({...spec, player: {...spec.player, x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: 0, spawn: spec.player?.spawn ?? [s.x, s.y, s.z]}})});
    return label;
  }};
}

export const AMATERIA_PLACES = [
  {id: "amateria:arrival", label: "Amateria: the landing", group: GROUP, blurb: "A Myst-style Age at dusk: arrive by linking book on a wooden pier over a dark sea, with a red pagoda tower ahead.",
    locate: () => travelTo(SPOTS.arrival, "Amateria: the landing")},
  {id: "amateria:tower", label: "The Spindle (tower door)", group: GROUP, blurb: "The red tower in the middle of the island, its door sealed with three locks, a stair of half steps inside.",
    locate: () => travelTo(SPOTS.tower, "Amateria: the Spindle")},
  {id: "amateria:cupola", label: "The cupola (switchboard and cradle)", group: GROUP, blurb: "The glass room on top of the tower: three dials, a cradle and a blue lamp. The ride begins here.",
    locate: () => travelTo(SPOTS.cupola, "Amateria: the cupola")},
  {id: "amateria:weighbridge", label: "Weighbridge (north)", group: GROUP, blurb: "A balance machine on a rock to the north: weights, a notch for the pan and a beam that tells you when it is level.",
    locate: () => travelTo(SPOTS.weighbridge, "Amateria: the Weighbridge")},
  {id: "amateria:chime", label: "Chime Run (east)", group: GROUP, blurb: "A track of five singing hoops on the east rock, a music drum and five tuning pegs.",
    locate: () => travelTo(SPOTS.chime, "Amateria: the Chime Run")},
  {id: "amateria:tumble", label: "Tumble Board (west)", group: GROUP, blurb: "A pinball board on the west rock: six flippers, three orbs and four bins.",
    locate: () => travelTo(SPOTS.tumble, "Amateria: the Tumble Board")},
  {id: "amateria:farlight", label: "The Far Light", group: GROUP, blurb: "A small red lighthouse out at sea, its door sealed until the ride is done. The vault and a way home are inside.",
    locate: () => travelTo(SPOTS.farlight, "Amateria: the Far Light")},
];

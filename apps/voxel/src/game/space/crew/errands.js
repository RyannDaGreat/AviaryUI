/**
 * What a landed ship's crew does, as data: the spots round the pad and a list of steps for each role of a trip. All spots are in the ship's frame
 * (blocks; x to the ship's right, z toward its tail; the origin is the ship's local (0, 0, 0), the pad's middle), so they follow the pad's heading.
 *
 * The left wing hangs over the strip beside the door at z 2..7 (x -8..-4), so every spot is left of x -9 and the way to the door goes by the LANE
 * (a straight run along z 1.5, the only gap in the wing's shade). Steps: {go: [x, z]} walks; {act, dur, face, carry, drop, sale, plant} stands and
 * does something for `dur` seconds, and may switch what is carried (`carry`: a CARRY kind, or null), leave goods at the site (`drop`), take coins
 * (`sale`) or put something in the ground (`plant`: "flag" or "probe").
 */
import {DOOR} from "./hull.js";

/** Where things are, ship-local [x, z]: the lane to the door, the cargo stack with the spot a crew stands at to lift from it, the working site (stall, pile or table) with its two spots, and the other errand spots. */
export const SPOTS = {
  lane: [-9.5, 1.5], foot: DOOR.foot, sill: DOOR.sill, inside: DOOR.inside,
  cargo: {at: [-9.4, -2.2], stand: [-8, -1.4]},
  site: {at: [-11.2, 6], stand: [-9.8, 5.2], other: [-9.8, 7.2]},
  survey: [-10.5, -6], sample: [-10.5, 10], view: [-10.5, -9], flag: [-10.5, 9.8],
};
/** Where the townspeople who come to wave the ship off stand (ship-local, beyond the pad's edge), and the spot a passenger walks to before the ramp. */
export const WAVE_SPOTS = [[-17, -3], [-17, 6]], BOARDING_QUEUE = [-14, 1.5];
/** Walking pace of the crew as a share of a gnome's speed. */
export const PACE = 0.9;
/** A hauler makes this many trips from the cargo to the site. */
const TRIPS = 2;

/** What the card says for an act, after "Now:" . */
export const ACT_WORDS = {
  fetch: "picking up a crate", unload: "unloading at the site", trade: "haggling at the stall", count: "counting coins", survey: "scanning the ground",
  check: "checking the load", look: "taking in the view", point: "pointing out the sights", plant: "planting a marker", sample: "collecting a sample", log: "writing up the readings", wave: "waving", idle: "waiting by the ship",
};
/** What the card says for a walk. */
export const GO_WORDS = {lane: "walking to the ramp", foot: "walking to the ramp", sill: "going aboard", inside: "going aboard", cargo: "walking to the cargo", site: "walking to the site", spot: "walking to a work spot"};

const go = (to, why = "spot") => ({go: to, why});
const act = (name, dur, face, extra = {}) => ({act: name, dur, face, ...extra});

/** Pure function. The steps of one trip of a hauler: lift a crate at the cargo, carry it to the site, put it down. @param {number} good - index of the goods the crate holds */
const haul = good => [go(SPOTS.cargo.stand, "cargo"), act("fetch", 1.4, SPOTS.cargo.at, {carry: "crate", good, take: true}), go(SPOTS.site.stand, "site"), act("unload", 2.2, SPOTS.site.at, {carry: null, drop: good})];

/** The errand of each role, by name. */
const ROLE_STEPS = {
  hauler: () => Array.from({length: TRIPS}, (_, i) => haul(i)).flat(),
  trader: () => [go(SPOTS.site.other, "site"), act("trade", 4.5, SPOTS.site.at, {sale: true}), act("count", 3, SPOTS.site.at)],
  foreman: () => [go(SPOTS.survey), act("survey", 6, SPOTS.site.at, {carry: "scanner"}), go(SPOTS.site.other, "site"), act("check", 3.5, SPOTS.site.at, {carry: null})],
  surveyor: () => [go(SPOTS.survey), act("survey", 6, SPOTS.site.at, {carry: "scanner"}), act("plant", 3, SPOTS.survey, {carry: null, plant: "probe"}), go(SPOTS.site.other, "site"), act("log", 4, SPOTS.site.at)],
  sampler: () => [go(SPOTS.sample), act("sample", 4, SPOTS.view, {carry: "jar"}), go(SPOTS.site.stand, "site"), act("unload", 2, SPOTS.site.at, {carry: null, drop: 0})],
  sightseer: () => [go(SPOTS.view), act("look", 5, [-30, -9]), go(SPOTS.flag), act("plant", 3, [-30, 9.8], {plant: "flag"}), act("wave", 3, [-30, 0])],
  guide: () => [go(SPOTS.view), act("point", 5, [-30, -9]), go(SPOTS.flag), act("wave", 4, [-30, 0])],
};

/** Pure function. The way back aboard from anywhere: along the lane, up the steps, in at the door. */
export const boardSteps = () => [go(SPOTS.lane, "lane"), go(SPOTS.foot, "foot"), go(SPOTS.sill, "sill"), {...go(SPOTS.inside, "inside"), board: true}];

/**
 * Pure function. All the steps of one astronaut for one visit: out of the door to the foot of the steps, the errand of its role, back aboard.
 *
 * @param {string} role - a key of ROLE_STEPS (plan.js ROLES)
 * @returns {Array<object>}
 * @example outSteps("hauler").length // 14 (2 to the lane, 2 trips of 4, 4 to go aboard)
 * @example outSteps("trader")[0].go // [-9.8, 7.2]
 * @example outSteps("guide").at(-1).board // true
 * @example outSteps("sightseer").some(s => s.plant === "flag") // true
 */
export function outSteps(role) {
  const make = ROLE_STEPS[role];
  if (!make) throw new Error(`crew: no errand for role "${role}"`);
  return [go(SPOTS.foot, "foot"), go(SPOTS.lane, "lane"), ...make(), ...boardSteps()];
}

/**
 * Pure function. The steps of a townsperson who comes to the pad: it walks to a spot and waves until the ship has gone (a passenger boards instead).
 * @param {number} k - which spot of WAVE_SPOTS @param {boolean} passenger
 * @returns {Array<object>}
 * @example folkSteps(0, false)[1].act // "wave"
 * @example folkSteps(0, true).at(-1).passenger // true
 */
export function folkSteps(k, passenger) {
  if (passenger) return [go(BOARDING_QUEUE, "lane"), ...boardSteps().map(s => s.board ? {...s, passenger: true} : s)];
  return [go(WAVE_SPOTS[k % WAVE_SPOTS.length], "spot"), act("wave", Infinity, SPOTS.foot)];
}

/**
 * Pure function. The steps of a passenger who got off the ship: out of the door, a wave from the ramp, then it is a townsperson again.
 * @example arrivalSteps().at(-1).free // true
 */
export const arrivalSteps = () => [go(SPOTS.foot, "foot"), go(SPOTS.lane, "lane"), act("wave", 3, SPOTS.foot), {...act("idle", 0, SPOTS.foot), free: true}];

/** Seconds a walk of `distance` blocks takes at the crew's pace (the gnome's speed is 2.2). @param {number} distance @param {number} speed @returns {number} */
export const walkSeconds = (distance, speed) => distance / (speed * PACE);

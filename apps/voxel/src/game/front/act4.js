/**
 * Act IV of the Front (owner msg 290/291: "a military-shooter campaign ... keep expanding"): the geometry and the fixed places of the last three missions, as plain data and small pure
 * functions that the generator (gen.js, pieces.js, draw_act4.js), the runtime (steps4.js, hostage.js) and the tests all read. No DOM, no three.js.
 *
 * The missions (route.js): Operation Lifeline (free the hostages of a prison camp and bring them to the extraction flag), Kestrel Field (take an enemy airfield, then fly off in the
 * planes of the Military Airbase's apron) and Operation Blackout (a night raid: light the three ammunition dumps of the depot, put down the General, get out).
 *
 * Glossary: hostage = a Vanguard prisoner in a cage; extraction line = the x the freed hostages must reach to be safe; capture = holding the airfield's flag for a while with no defender near it;
 * dump = a pile of crates with a Blast Keg in the middle, lit with the Fuse Lighter like the viaduct's charges.
 */
import {ACT_THREE_END} from "./age.js";
import {APRON_SLOTS} from "../fleet/base_place.js";

/** The mission starts (x) of Act IV, in order: the stretch of each is up to the next (the last ends at END_X). */
export const A4 = {lifeline: ACT_THREE_END, kestrel: 6900, blackout: 7340};

/** The prison camp: each cage is a 7 block square pen at x and `dz` blocks off the road's middle (a hostage stands in the middle of it), and the x of the extraction line. */
export const LIFELINE = {cages: [{x: 6590, dz: -24}, {x: 6640, dz: 26}, {x: 6700, dz: -22}, {x: 6750, dz: 24}], cageHalf: 3, extract: 6850};

/**
 * What a rescue needs: this share of the hostages must reach the line alive (a hostage the guards shoot is lost). Design reason: a mission that one stray burst can make unwinnable is
 * worse than one that forgives a loss; when more are lost than that, the camp is refilled with fresh prisoners (steps4.js).
 */
export const SAFE_SHARE = 0.5;

/** Kestrel Field's runway: a levelled slate strip along x (the same shape as age.js RUNWAY), the flag of the capture (x, offset from the road's middle) and the capture rules. */
export const AIRFIELD = {x0: 6990, x1: 7290, z0: 14, z1: 30, edge: 4};
/** The capture: stand within `radius` blocks of the flag for `seconds` with no defender within `contest` blocks of it. */
export const CAPTURE = {x: 7255, dz: -14, radius: 10, seconds: 8, contest: 45};
/** After the capture, the planes of the Military Airbase's apron (fleet/base_place.js APRON_SLOTS: the same types, in the same order) park on the runway: the first at `x`, `gap` blocks apart (a bomber is 26 long). */
export const AIRFIELD_PLANES = {x: 7030, gap: 30};

/** The ammunition dumps of the night raid: x and the offset from the road's middle; the Blast Keg stands in the middle of each. */
export const DUMPS = [{x: 7470, dz: 24}, {x: 7580, dz: -26}, {x: 7690, dz: 22}];

/**
 * Pure function. The planes that park on Kestrel Field after the capture: Highfield's apron types, left to right along the strip.
 * @returns {{type: string, x: number}[]}
 * @example airfieldPlanes().map(p => p.type).join() // "fighter,fighter,attack_jet,bomber,vtol_jet,helicopter"
 * @example airfieldPlanes()[1].x // 7060
 */
export const airfieldPlanes = () => APRON_SLOTS.map((s, i) => ({type: s.type, x: AIRFIELD_PLANES.x + i * AIRFIELD_PLANES.gap}));

/**
 * Pure function. How the rescue stands from the state of each prisoner ("caged", "freed", "safe" or "lost").
 * @param {string[]} slots
 * @returns {{total: number, caged: number, freed: number, safe: number, lost: number, done: boolean, failed: boolean}}
 * @example rescueState(["safe", "safe", "freed", "lost"]) // {total: 4, caged: 0, freed: 1, safe: 2, lost: 1, done: false, failed: false}
 * @example rescueState(["safe", "safe", "lost", "lost"]).done // true (half are safe, the rest are lost)
 * @example rescueState(["safe", "lost", "lost", "lost"]).failed // true
 */
export function rescueState(slots) {
  const n = k => slots.filter(s => s === k).length, total = slots.length, need = Math.ceil(total * SAFE_SHARE);
  const safe = n("safe"), lost = n("lost");
  return {total, caged: n("caged"), freed: n("freed"), safe, lost, done: safe >= need && safe + lost === total, failed: total - lost < need};
}

/**
 * Pure function. The seconds the flag has been held after a frame: it grows while the player stands on the flag and no defender is near it, and falls back otherwise.
 * @param {number} held - seconds so far @param {number} dt @param {boolean} onFlag @param {boolean} contested - a defender is near the flag
 * @example holdStep(3, 1, true, false) // 4
 * @example holdStep(3, 1, true, true) // 2
 * @example holdStep(CAPTURE.seconds - 0.5, 1, true, false) // 8
 */
export const holdStep = (held, dt, onFlag, contested) => (onFlag && !contested ? Math.min(CAPTURE.seconds, held + dt) : Math.max(0, held - dt));

/**
 * Pure function. The block position [x, dz] of each hostage's cage middle: x and the offset from the road's middle.
 * @example cageSpots()[0] // [6590, -24]
 */
export const cageSpots = () => LIFELINE.cages.map(c => [c.x, c.dz]);

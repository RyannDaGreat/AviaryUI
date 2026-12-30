/**
 * After a person is struck down in the street and lives: the household comes out of the door, runs to them, kneels, lifts them to their feet and helps them home through the door (or, when no one
 * of the household was at home, the victim lies a while and then gets up and limps home alone). A pure function of the plan's inputs and the seconds into the scene: nothing is stored.
 *
 * Every number is invented, not approved by owner. Seconds, blocks, radians.
 * Glossary: lie = the spot the victim fell at; route = the polyline from the lie to the inside of the victim's own house (the last point is inside, out of sight); kin = the household members
 * who were at home when the bell rang (the others are outdoors with their own part to play); slot = the spot a kneeling or helping kin stands at beside the victim; hidden = indoors, not drawn.
 */
import {lengthOf, reversed, yawOf, pointOn, sideOf} from "./lines.js";
import {RISE_SECONDS} from "./acts.js";

/** Speeds (blocks per second): kin running out to the fallen, and the helped walk home (a person who has been struck walks slowly). */
export const KIN_RUN = 3.4, HELP_WALK = 0.9;
/** Seconds: the door opens for the next kin; kin kneel over the fallen before they lift them; a lone victim lies before they try to rise. */
export const OPEN_GAP = 0.35, TEND_SECONDS = 2.5, ALONE_WAIT = 4;
/** Blocks from the victim's middle that the first two kin stand at (one each side), and the further blocks each next kin stands back behind. */
export const SLOT_SIDE = 0.5, SLOT_BEHIND = 0.9;

/**
 * Pure function. Where kin number `k` stands beside a victim at `at` heading `heading` (a unit [dx, dz] along the walk home): the first two one each side, the rest behind in a line.
 * @param {number[]} at - [x, z] @param {number[]} heading - unit [dx, dz] @param {number} k - 0, 1, 2 ...
 * @returns {number[]} [x, z]
 * @example slotOf([0, 0], [1, 0], 0) // [-0, 0.5] (x forward; +z is the walker's right)
 * @example slotOf([0, 0], [1, 0], 2) // [-0.9, 0]
 */
export function slotOf(at, heading, k) {
  const [sx, sz] = sideOf(heading), sign = k === 0 ? 1 : -1;
  if (k < 2) return [at[0] + sx * SLOT_SIDE * sign, at[1] + sz * SLOT_SIDE * sign];
  const back = (k - 1) * SLOT_BEHIND;
  return [at[0] - heading[0] * back, at[1] - heading[1] * back];
}

/**
 * Pure function. The aftermath of a blow.
 *
 * @param {object} i - inputs
 * @param {number[]} i.lie - [x, z] where the victim lies
 * @param {number} i.face - yaw the victim lies facing
 * @param {number[][]} i.route - waypoints from the lie to the inside of the victim's house (at least two: the doorway and the inside)
 * @param {number[]} i.door - [x, z] of the doorway (where the sound of the door is placed)
 * @param {number} i.kin - how many of the household come out (0 or more)
 * @param {number} i.from - seconds into the scene the door opens (the dead are gone or down)
 * @returns {{victim: {at: Function}, kin: Array<{at: Function}>, end: number, cues: object[], from: number}} at(t) -> {x, z, yaw, act, actT, moving, hidden}; end = seconds into the scene when the last of them
 *   is indoors; cues sorted by time
 * @example planAftermath({lie: [0, 0], face: 0, route: [[0, 10], [0, 12]], door: [0, 11], kin: 2, from: 0}).victim.at(100).hidden // true
 */
export function planAftermath({lie, face, route, door, kin, from}) {
  const inside = route.at(-1), home = [lie, ...route], ahead = pointOn(home, 0.01), heading = [ahead.dx, ahead.dz];
  const startK = k => from + k * OPEN_GAP;
  const slots = Array.from({length: kin}, (_, k) => slotOf(lie, heading, k));
  const runPath = k => [...reversed(route.slice(0, -1)), slots[k]]; // from the inside, out through the door, to the slot
  const arrive = k => startK(k) + lengthOf([inside, ...runPath(k)]) / KIN_RUN;
  const gathered = kin ? Math.max(...slots.map((_, k) => arrive(k))) : from + ALONE_WAIT;
  const liftAt = gathered + (kin ? TEND_SECONDS : 0), helpAt = liftAt + RISE_SECONDS, inAt = helpAt + lengthOf(home) / HELP_WALK;

  const victim = {at: t => {
    const lying = {x: lie[0], z: lie[1], yaw: face, act: "struck", actT: t - from + 1, moving: false, hidden: false};
    if (t < liftAt) return lying;
    if (t < helpAt) return {...lying, act: "rise", actT: t - liftAt};
    const w = pointOn(home, (t - helpAt) * HELP_WALK);
    return {x: w.x, z: w.z, yaw: yawOf(w.dx, w.dz), act: "limp", actT: t - helpAt, moving: !w.done, hidden: t >= inAt};
  }};

  const kinAt = k => t => {
    if (t < startK(k)) return {x: inside[0], z: inside[1], yaw: 0, act: "idle", actT: 0, moving: false, hidden: true};
    const look = yawOf(lie[0] - slots[k][0], lie[1] - slots[k][1]); // kin look at the fallen
    if (t < arrive(k)) { const w = pointOn([inside, ...runPath(k)], (t - startK(k)) * KIN_RUN); return {x: w.x, z: w.z, yaw: yawOf(w.dx, w.dz), act: "flee", actT: t - startK(k), moving: true, hidden: false}; }
    if (t < helpAt) return {x: slots[k][0], z: slots[k][1], yaw: look, act: "tend", actT: t - arrive(k), moving: false, hidden: false};
    const w = pointOn(home, (t - helpAt) * HELP_WALK), s = slotOf([w.x, w.z], [w.dx || heading[0], w.dz || heading[1]], k);
    return {x: s[0], z: s[1], yaw: yawOf(w.dx, w.dz), act: "support", actT: t - helpAt, moving: !w.done, hidden: t >= inAt};
  };

  const cues = [{t: from, name: "door_wood_open", at: door, volume: 0.7}, {t: inAt, name: "door_wood_close", at: door, volume: 0.7}];
  return {victim, kin: slots.map((_, k) => ({at: kinAt(k)})), end: inAt, cues, from, gathered, liftAt, helpAt};
}

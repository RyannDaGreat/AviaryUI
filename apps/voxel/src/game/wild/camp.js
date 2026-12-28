/**
 * Campfire stories at wild places (reuses vignettes/campfire_tales.js). A place with a fire and log seats may have a storyteller on one of the seats: sit on another
 * and the tale goes on, a line every few seconds; right click the teller and each click is the next line. The entities are listed in the plan (`plan.entities`),
 * the vignette runtime reads them (vignettes/runtime.js PLAN_KINDS), so the tale is the same for every visit and nothing is saved.
 */
import {unit} from "../structures/finds/wonders/shared.js";
import {rotateOffset, turnFacing} from "../structures/kit.js";
import {tellOf} from "../vignettes/campfire_tales.js";

/** Height over the ground block of a seat that is one full block high (a log or stump) and of the figure sitting on it. */
export const SEAT_TOP = 2;
/** Size of the box a click on the teller must hit: [half u, half height, half v, centre height] (the same as the campfire scene's teller). */
const TELLER_HIT = [0.5, 1.0, 0.5, 0.9];
/** Salts of the dice: whether a place has a teller, and which tale. */
const TELLER_SALT = 90, TALE_SALT = 91;
/** The model of the teller (vignettes/models.js): an entity prop of the vignette runtime, like the campfire scene's own teller, not a find prop record. */
const TELLER_MODEL = "vg_person";

/**
 * Pure function. The local facing (0 n, 1 e, 2 s, 3 w; north is -v) that looks from a seat to the fire.
 *
 * @param {number[]} seat - [u, v] @param {number[]} fire - [u, v]
 * @returns {number}
 * @example facingTo([2, 0], [0, 0]) // 3 (the fire is to the west)
 * @example facingTo([1, -3], [0, 0]) // 2 (the fire is to the south)
 */
export function facingTo([su, sv], [fu, fv]) {
  const du = fu - su, dv = fv - sv;
  return Math.abs(du) > Math.abs(dv) ? (du > 0 ? 1 : 3) : (dv > 0 ? 2 : 0);
}

/**
 * Pure function. The entities of a campfire with log seats: every seat can be sat on, and when the roll says so one of them holds a storyteller.
 *
 * @param {{x: number, z: number, L: number, seed: number}} spec - the place
 * @param {number} rot - quarter turns of the place's frame
 * @param {number[]} fire - local [u, v] of the fire
 * @param {number[][]} seats - local [u, v] of the seats, each a full block high (SEAT_TOP)
 * @param {number} tellerShare - chance (0..1) that the fire has a teller
 * @returns {object[]} entities in the shape the vignette scene builder makes (world x, y, z and rot)
 * @example fireEntities({x: 0, z: 0, L: 40, seed: 3}, 0, [0, 0], [[2, 0], [0, 2]], 1).filter(e => e.act === "tell").length // 1
 * @example fireEntities({x: 0, z: 0, L: 40, seed: 3}, 0, [0, 0], [[2, 0], [0, 2]], 0).every(e => e.act === "sit") // true
 */
export function fireEntities(spec, rot, fire, seats, tellerShare) {
  const teller = unit(spec, TELLER_SALT, 0) < tellerShare, tale = tellOf(unit(spec, TALE_SALT, 0)), tellerAt = Math.floor(unit(spec, TELLER_SALT, 1) * seats.length);
  const at = ([u, v], y, face, extra) => {
    const [dx, dz] = rotateOffset(u, v, rot);
    return {prop: "", ...extra, x: spec.x + dx + 0.5, y: spec.L + y, z: spec.z + dz + 0.5, rot: turnFacing(face, rot)};
  };
  const made = seats.map((seat, i) => {
    const face = facingTo(seat, fire);
    if (!teller) return at(seat, SEAT_TOP, face, {act: "sit", say: "The fire talks to itself. You do not have to answer."});
    if (i === tellerAt) return at(seat, SEAT_TOP, face, {prop: TELLER_MODEL, look: "storyteller", pose: "sit", act: "tell", story: tale.lines, hit: TELLER_HIT, hint: "Right click to hear the next line"});
    return at(seat, SEAT_TOP, face, {act: "sit", tick: "story", story: tale.lines, hint: "Right click to sit and listen", say: `The teller nods you in. "${tale.title}."`});
  });
  return made.map((e, i) => ({...e, id: `${spec.x},${spec.z}#${i}`}));
}

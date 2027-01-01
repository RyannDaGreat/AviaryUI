/**
 * A creature that a PERSON of the world killed (a villager's arrow or blow: actor/arrows.js, actor.js attackJob set `byPerson`) and that is game (a deer) is not removed at once: it falls and lies where it is as a CARCASS
 * that carries what it would have dropped, and whoever wants the meat and the hide butchers it on the spot (actor.js butcherJob, a timed act): the goods fall from the butchering, not from the kill.
 * What the PLAYER gets for a kill is unchanged: the player's kills never set `byPerson`, so they drop at once as before (mobs.js kill).
 * A carcass left alone rots away after CARCASS_SECONDS. Every figure here is invented and not approved by owner.
 *
 * Glossary: carcass = a dead game creature that stays in the world (`m.carcass = {drops, at}`, health 0); butcher = to take its goods off it (they fall at its place, the carcass goes).
 */

/** The kinds that are game: a person's kill of one of these leaves a carcass. Not approved by owner. */
export const CARCASS_KINDS = ["deer"];
/** Game seconds a carcass lies before it rots away if nobody butchers it. Not approved by owner. */
export const CARCASS_SECONDS = 900;

/**
 * Pure function. Whether a creature that just died is to lie as a carcass: game, killed by a person, not eaten.
 *
 * @param {{kind: string, byPerson?: boolean}} m @param {boolean} eaten - a predator caught it
 * @returns {boolean}
 *
 * @example fellsCarcass({kind: "deer", byPerson: true}, false) // true
 * @example fellsCarcass({kind: "deer"}, false) // false (the player's kill drops at once)
 * @example fellsCarcass({kind: "zombie", byPerson: true}, false) // false (not game)
 * @example fellsCarcass({kind: "deer", byPerson: true}, true) // false (a wolf ate it)
 */
export const fellsCarcass = (m, eaten) => !eaten && !!m.byPerson && CARCASS_KINDS.includes(m.kind);

/**
 * Pure function. Whether a carcass has lain long enough to rot away.
 *
 * @param {{carcass: {at: number}}} m @param {number} now - game seconds of the manager
 * @returns {boolean}
 *
 * @example rotted({carcass: {at: 100}}, 500) // false
 * @example rotted({carcass: {at: 100}}, 1000) // true
 */
export const rotted = (m, now) => now - m.carcass.at > CARCASS_SECONDS;

/**
 * Command. Lays a creature down as a carcass: it keeps the goods it carries (rolled at its death), loses its health, stops where it is. Mutates m (health, carcass, state, velocity).
 *
 * @param {object} m - the creature @param {Array<[string, number]>} drops - [item key, count] rolled for its death @param {number} now - game seconds of the manager
 */
export function layDown(m, drops, now) {
  m.carcass = {drops, at: now};
  m.health = 0; m.state = "idle"; m.fleeTimer = 0; m.provoked = 0; m.task = null;
  m.body.vx = 0; m.body.vz = 0;
}

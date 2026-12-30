/**
 * The woodcutter's work round, registered with the round registry (roundregistry.js). workrounds.js imports this file once so the registration runs.
 * Every duration here is invented and not approved by owner.
 */
import {registerRound} from "./roundregistry.js";

/** Seconds of the one step of a woodcutter's round: longer than any working stretch (a stretch is at most 0.12 of a 720 s day), so the step never ends inside one. Technical: roundAt needs a finite length. */
export const LIVE_STEP_SECONDS = 720;

/**
 * Pure function. The round of a woodcutter: one step that starts where the axe is kept (the rack at the workshop door) and then follows the sim (workview.js: they walk to the next tree when one comes down, swing while the
 * town's wood is ahead of the cut, lean on the axe while it is not).
 *
 * @param {{grove: object, view: {startOf: Function, woodcutterAt: Function}}} wood - sites.js wood site @param {{id: number}} person @param {number} slot - their turn among the town's woodcutters
 * @returns {object} round (workrounds.js shape); carryOut is null (nothing is carried away)
 * @example woodcutterRound({grove: {town: 0}, view: {startOf: () => ({stand: [1, 2], face: [3, 2]}), woodcutterAt: () => ({})}}, {id: 5}, 0).morning.loop[0].act // "fell"
 */
export function woodcutterRound(wood, person, slot) {
  const now = wood.view.startOf(wood.grove.town, slot), loop = [{at: now.stand, face: now.face, act: "fell", dur: LIVE_STEP_SECONDS, carry: null, live: (k, left) => wood.view.woodcutterAt(person.id, wood.grove.town, slot, k, left)}];
  return {carryOut: null, morning: {pre: [], loop}, afternoon: {pre: [], loop}};
}

registerRound("woodcutter", (person, slot, sites) => sites.wood ? woodcutterRound(sites.wood, person, slot) : null);

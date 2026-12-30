/**
 * The work round of a fisher on the rig: one live step per working stretch that begins at the fisher's own spot on the shore, at the rack where their rod hangs, and then follows the sim (fishcrew.js fishAt).
 * Registers itself at import (workrounds.js imports this module), like shopround.js. The old round (dig worms at the bait patch, cast a prop rod, carry a basket prop) is gone: the rod, the basket and the fish
 * are things of the rig now, and the fish they catch are the sim's.
 */
import {registerRound} from "./roundregistry.js";
import {LIVE_STEP_SECONDS} from "./woodround.js";
import {FISH_ACT, FISH_JOB} from "./fishplans.js";

/**
 * Pure function. The round of a fisher: one step that begins at their spot facing the rack and then lives by the crew.
 * @param {{id: number}} person @param {number} slot - their turn among the town's fishers
 * @param {{view: {startOf: Function, fishAt: Function}, town: number}} fisher - runtime.sitesOf(town).fisher @returns {object} round (workrounds.js shape); carryOut is null
 * @example fishRound({id: 5}, 0, {town: 1, view: {startOf: () => ({stand: [1, 2], face: [3, 2]}), fishAt: () => ({})}}).morning.loop[0].act // "fisher_rig"
 */
export function fishRound(person, slot, fisher) {
  const start = fisher.view.startOf(fisher.town, slot);
  const loop = [{at: start.stand, face: start.face, act: FISH_ACT, dur: LIVE_STEP_SECONDS, carry: null, live: (k, left) => fisher.view.fishAt(person.id, fisher.town, slot, k, left)}];
  return {carryOut: null, morning: {pre: [], loop}, afternoon: {pre: [], loop}};
}

registerRound(FISH_JOB, (person, slot, sites) => sites.fish && sites.fisher && sites.fisher.view.has(sites.fisher.town) ? fishRound(person, slot, sites.fisher) : null); // no landing for the catch (fishcrew.js has): no round, the fisher keeps the ordinary day

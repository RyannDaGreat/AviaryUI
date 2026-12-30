/**
 * The work round of miners and quarriers, registered with the round registry (roundregistry.js; workrounds.js imports this file once). One live step that starts at the rack outside the pit's door, where
 * the pick hangs; where the worker is and what they do follow the pit (minecrew.js minerAt, on the rig): the pick from the rack, in through the door, down the ladder, striking, carrying rubble up on the
 * back and tipping it on the heap, the pick back on its peg. Duration is technical (see LIVE_STEP_SECONDS).
 */
import {registerRound} from "./roundregistry.js";
import {LIVE_STEP_SECONDS} from "./woodround.js";
import {PIT_GOOD} from "./pits.js";

/**
 * Pure function. The round of a miner or quarrier: one live step, which starts at the rack of the pit (open street the walk there can be routed to).
 *
 * @param {{view: {pitFor: Function, startOf: Function, minerAt: Function}, town: number}} site - the pit view and the town @param {{id: number, job: string}} person @param {number} slot - their turn among the town's workers of that job
 * @returns {object|null} round (workrounds.js shape); null when the town has no pit of the job
 * @example pitRound({town: 0, view: {pitFor: () => null}}, {id: 1, job: "miner"}, 0) // null
 */
export function pitRound(site, person, slot) {
  if (!site.view.pitFor(site.town, person.job, slot)) return null;
  const start = site.view.startOf(site.town, person.job, slot);
  const loop = [{at: start.stand, face: start.face, act: "pick", dur: LIVE_STEP_SECONDS, carry: null, live: (k, left) => site.view.minerAt(person.id, site.town, person.job, slot, k, left)}];
  return {carryOut: null, morning: {pre: [], loop}, afternoon: {pre: [], loop}};
}

for (const job of Object.keys(PIT_GOOD)) registerRound(job, (person, slot, sites) => sites.pit ? pitRound(sites.pit, person, slot) : null);

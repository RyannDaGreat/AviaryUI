/**
 * The work round of miners and quarriers, registered with the round registry (roundregistry.js; workrounds.js imports this file once). One live step in the street outside the pit's door;
 * where the worker is and what they do follow the pit (pitview.js minerAt): in through the door, striking, leaning, carrying rubble out. Duration is technical (see LIVE_STEP_SECONDS).
 */
import {registerRound} from "./roundregistry.js";
import {LIVE_STEP_SECONDS} from "./woodround.js";
import {PIT_GOOD} from "./pits.js";
import {doorOf} from "./paint.js";

/**
 * Pure function. The round of a miner or quarrier: one live step, which starts at the cell outside the pit's door (open street the walk there can be routed to).
 *
 * @param {{view: {pitFor: Function, minerAt: Function}, town: number}} site - the pit view and the town @param {{id: number, job: string}} person @param {number} slot - their turn among the town's workers of that job
 * @returns {object|null} round (workrounds.js shape); null when the town has no pit of the job
 * @example pitRound({town: 0, view: {pitFor: () => null}}, {id: 1, job: "miner"}, 0) // null
 */
export function pitRound(site, person, slot) {
  const found = site.view.pitFor(site.town, person.job, slot);
  if (!found) return null;
  const {out} = doorOf(found.rec.lot), at = [out[0] + 0.5, out[1] + 0.5];
  const loop = [{at, face: at, act: "pick_wait", dur: LIVE_STEP_SECONDS, carry: null, live: () => site.view.minerAt(person.id, site.town, person.job, slot)}];
  return {carryOut: null, morning: {pre: [], loop}, afternoon: {pre: [], loop}};
}

for (const job of Object.keys(PIT_GOOD)) registerRound(job, (person, slot, sites) => sites.pit ? pitRound(sites.pit, person, slot) : null);

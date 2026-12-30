/**
 * The round of each job that works out in the landscape (see rounds.js): what the worker does, where, and what they carry, built from the town's outdoor sites (sites.js).
 * A job with no site (or a town without one) has no round and keeps working at its lot's door as before. Every duration here is invented and not approved by owner.
 *
 * Glossary: morning = the first working stretch of the day (workers fetch what they need first: bait for a fisher); afternoon = the second stretch (they already have it).
 */
import {registeredRound} from "./roundregistry.js";
import "./farmround.js"; // registers the farmer round
import "./woodround.js"; // registers the woodcutter round
import "./pitround.js"; // registers the miner and quarrier rounds
import "./smith.js"; // registers the smith trade and round

/** Seconds a fisher digs for worms at the bait patch, and one cast-wait-bite-reel cycle (shorter than the game's own 22 so that the short working stretches of the day hold whole catches after the walk out). */
export const BAIT_SECONDS = 14, CAST_SECONDS = 14;
/** Good a fisher's basket holds (a sim good: goods.js JOB_GOOD) and the prop they carry it in. */
export const CATCH_GOOD = "fish", CATCH_BASKET = "fish_basket";

/**
 * Pure function. The round of a fisher: dig worms at the bait patch (mornings only), then cast from their own spot on the shore, over and over; the catch goes into the
 * basket at their feet.
 *
 * @param {{spots: Array<{stand: number[], target: number[]}>, bait: {stands: Array<{stand: number[], target: number[]}>}}} site - sites.js fishSite
 * @param {number} slot - 0, 1, 2... one per fisher of the town
 * @returns {{carryOut: string, morning: {pre: object[], loop: object[]}, afternoon: {pre: object[], loop: object[]}}} carryOut = the prop they carry the catch away in
 * @example fisherRound({spots: [{stand: [1.5, 1.5], target: [3, 3]}], bait: {stands: [{stand: [0.5, 0.5], target: [1, 1]}]}}, 0).morning.pre[0].act // "dig_bait"
 * @example fisherRound({spots: [{stand: [1.5, 1.5], target: [3, 3]}], bait: {stands: [{stand: [0.5, 0.5], target: [1, 1]}]}}, 0).afternoon.pre.length // 0
 */
export function fisherRound(site, slot) {
  const spot = site.spots[slot % site.spots.length], dig = site.bait.stands[slot % site.bait.stands.length];
  const loop = [{at: spot.stand, face: spot.target, act: "cast", dur: CAST_SECONDS, carry: null}];
  return {carryOut: CATCH_BASKET, morning: {pre: [{at: dig.stand, face: dig.target, act: "dig_bait", dur: BAIT_SECONDS, carry: null}], loop}, afternoon: {pre: [], loop}};
}

/**
 * Pure function. The round of a person for their job, or null when the job has none here.
 *
 * @param {{job: string}} person @param {number} slot - their turn among the town's workers of that job @param {object} sites - the town's sites ({fish: fishSite|null})
 * @returns {object|null} fisherRound result
 * @example roundOf({job: "smith"}, 0, {fish: null}) // null
 */
export function roundOf(person, slot, sites) {
  if (person.job === "fisher" && sites.fish) return fisherRound(sites.fish, slot);
  return registeredRound(person, slot, sites); // other jobs register their round in roundregistry.js
}

/**
 * The round of each job that works out in the landscape (see rounds.js): what the worker does, where, and what they carry, built from the town's outdoor sites (sites.js).
 * A job with no site (or a town without one) has no round and keeps working at its lot's door as before. Every duration here is invented and not approved by owner.
 *
 * Glossary: morning = the first working stretch of the day (a fisher begins at their rack); afternoon = the second stretch.
 */
import {registeredRound} from "./roundregistry.js";
import "./farmround.js"; // registers the farmer round
import "./woodround.js"; // registers the woodcutter round
import "./pitround.js"; // registers the miner and quarrier rounds
import "./smith.js"; // registers the smith trade and round
import "./sawyer.js"; // registers the sawyer trade and round
import "./fishround.js"; // registers the fisher round
import "./buildround.js"; // registers the builder round (the muster place by the square)

/** Seconds of one cast-wait-bite-reel cycle of the game's own fishing act (activities.js CYCLE.cast; shorter than the game's own 22). The fishers of the rig (fishround.js) do not use it. */
export const CAST_SECONDS = 14;

/**
 * Pure function. The round of a person for their job, or null when the job has none here.
 *
 * @param {{job: string}} person @param {number} slot - their turn among the town's workers of that job @param {object} sites - the town's sites ({fish: fishSite|null})
 * @returns {object|null} round
 * @example roundOf({job: "smith"}, 0, {fish: null}) // null
 */
export function roundOf(person, slot, sites) {
  return registeredRound(person, slot, sites); // other jobs register their round in roundregistry.js
}

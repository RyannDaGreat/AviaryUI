/**
 * Registry of work rounds by job: a new job plugs its round in here from its own module, so no shared file needs an edit per job.
 * A maker is `(person, slot, sites) => round|null` (the round shape is in rounds.js and workrounds.js fisherRound); `sites` is runtime.sitesOf(town).
 * A module registers once at import time, e.g. `registerRound("woodcutter", (person, slot, sites) => sites.forest ? woodcutterRound(sites.forest, slot) : null);`
 * and must be imported by workrounds.js (one import line) so the registration runs.
 */
const MAKERS = new Map();

/**
 * Command. Registers the round maker of a job (mutates the module registry). Registering a job twice is a bug and throws.
 *
 * @param {string} job - sim job name (goods.js JOB_GOOD keys, e.g. "farmer")
 * @param {(person: object, slot: number, sites: object) => (object|null)} maker
 * @example registerRound("miner", (person, slot, sites) => sites.mine ? minerRound(sites.mine, slot) : null)
 */
export function registerRound(job, maker) {
  if (MAKERS.has(job)) throw new Error(`registerRound: job "${job}" already has a round`);
  MAKERS.set(job, maker);
}

/**
 * Query. The round of a person from the registry, or null when their job has none (or the town lacks the site).
 *
 * @param {{job: string}} person @param {number} slot - their turn among the town's workers of that job @param {object} sites
 * @returns {object|null}
 * @example registeredRound({job: "smith"}, 0, {}) // null
 */
export function registeredRound(person, slot, sites) {
  return MAKERS.get(person.job)?.(person, slot, sites) ?? null;
}

/**
 * One measurement of one town: make the head town, run its villagers for some game days, and hand back what the bodies and crews did and what the sim made in the same days.
 * Glossary: limited run = the crews work only what the sim owes them (the way the game runs); unlimited run = the work view owes a steady backlog all day (demand.js), so the counts are what bodies COULD do in the stretches (capacity).
 */
import {makeHeadTown} from "./headtown.js";
import {runDays} from "./embody.js";
import {installCounters} from "./counters.js";
import {lift, keepBacklog} from "./demand.js";

/**
 * Command (runs the sim to year 100 and then the town for `days` days: seconds to minutes in node).
 * @param {{simId?: string, townId: number, days: number, unlimited?: boolean, emergent?: object|null, realClock?: boolean}} options - realClock: leave performance.now alone (the runs then depend on machine load: see withoutWallClock)
 * @returns {{head: object, records: object[], tally: object, produced0: object, produced1: object, seconds: number}} produced = the town's cumulative production by good, before and after
 */
export function measureTown({simId = "v7", townId, days, unlimited = false, emergent = null, realClock = false}) {
  const head = makeHeadTown({simId, townId, work: true});
  if (emergent) head.av.emergent.enable(true, emergent); // the converted jobs (day/emergent.js); null: the clock's day for everyone
  if (unlimited) lift(head);
  const tally = installCounters(head), producedOf = () => ({...head.sim.snapshot().towns.find(t => t.id === townId).produced});
  const produced0 = producedOf();
  head.rt.clock = 1; // the first day's dawn
  const t0 = performance.now(), records = withoutWallClock(realClock, () => runDays(head, days, unlimited ? {afterWork: keepBacklog} : {}));
  return {head, records: [...records.values()], tally, produced0, produced1: producedOf(), seconds: (performance.now() - t0) / 1000};
}

/**
 * Command (replaces the global performance.now for the length of the call, then puts it back). A run must give the same numbers every time. bodies.js SEARCH_BUDGET_MS skips route searches once 4 ms of wall clock were spent in a frame, so with the wall clock the routes (and every number after them) depend on machine load: with performance.now frozen the budget never binds, all searches are done, the run is the same every time. This is NOT how the game runs (it limits searches per frame); the fix for the game is a budget in search steps, not milliseconds.
 * @param {boolean} realClock - true: do nothing special @param {Function} run @returns {*} what run returns
 */
function withoutWallClock(realClock, run) {
  if (realClock) return run();
  const real = performance.now;
  performance.now = () => 0;
  try { return run(); } finally { performance.now = real; }
}

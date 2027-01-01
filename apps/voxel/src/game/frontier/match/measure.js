/**
 * One measurement of one town: make the head town, run its villagers for some game days, and hand back what the bodies and crews did and what the sim made in the same days.
 * Glossary: limited run = the crews work only what the sim owes them (the way the game runs); unlimited run = the work view owes a steady backlog all day (demand.js), so the counts are what bodies COULD do in the stretches (capacity).
 */
import {makeHeadTown} from "./headtown.js";
import {runDays} from "./embody.js";
import {installCounters} from "./counters.js";
import {lift, keepBacklog} from "./demand.js";
import {installActorSeconds} from "./worktime.js";

/**
 * Command (runs the sim to year 100 and then the town for `days` days: seconds to minutes in node).
 * @param {{simId?: string, townId: number, days: number, unlimited?: boolean, emergent?: object|null}} options - doors are the game's own (headtown.js makeDoorManager). The wall clock is real: the route search budget is in cells (bodies.js SEARCH_BUDGET_NODES), so runs do not depend on machine load
 * @returns {{head: object, records: object[], tally: object, actor: {seconds: object, records: number}, outcomes: object[], produced0: object, produced1: object, seconds: number}} produced = the town's cumulative production by good, before and after
 */
export function measureTown({simId = "v7", townId, days, unlimited = false, emergent = null, dayCycle = false}) {
  const head = makeHeadTown({simId, townId, work: true});
  if (emergent) head.av.emergent.enable(true, emergent); // the converted jobs (day/emergent.js); null: the clock's day for everyone
  if (unlimited) lift(head);
  const tally = installCounters(head), actor = installActorSeconds(), producedOf = () => ({...head.sim.snapshot().towns.find(t => t.id === townId).produced});
  const produced0 = producedOf();
  head.rt.clock = 1; // the first day's dawn
  const t0 = performance.now(), records = runDays(head, days, {dayCycle, ...(unlimited ? {afterWork: keepBacklog} : {})});
  return {head, records: [...records.values()], tally, actor, outcomes: head.av.emergent.outcomes, produced0, produced1: producedOf(), seconds: (performance.now() - t0) / 1000};
}

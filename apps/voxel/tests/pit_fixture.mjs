// A rig's named fixture for the near miner and quarrier: the product gives him nothing (pitdig.js begin: his pick comes from his own store, torches and logs by the ladder own crate, buy, by hand).
// A test that is about something else (the walk, the dig, the day) may start him with a pick and torches by naming it here; the line it prints says so in the test's output.
import {ITEM} from "../src/game/items.js";
import {PIT_JOBS, TORCHES} from "../src/game/frontier/world/pitdig.js";

/**
 * Command. Puts the job's pick and `torches` torches in the actor's pack and prints "FIXTURE" with what was given. Mutates the actor's pack.
 * @param {{inv: {add: Function}}} actor @param {string} job - "miner" or "quarrier" @param {string} why - what the test is about instead @param {number} [torches]
 * @example giveFixture(actor, "quarrier", "the walk down the shaft") // prints "FIXTURE quarrier: rubble_pickaxe + 16 torch (the walk down the shaft)"
 */
export function giveFixture(actor, job, why, torches = TORCHES) {
  actor.inv.add(ITEM[PIT_JOBS[job].pick], 1);
  if (torches > 0) actor.inv.add(ITEM.torch, torches);
  console.log(`FIXTURE ${job}: ${PIT_JOBS[job].pick} + ${torches} torch (${why})`);
}

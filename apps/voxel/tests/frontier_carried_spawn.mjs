// A carried child's body is made in its carrier's arms, not at its own plan spot: the plan spot of a carried child is its carrier's PLAN spot, and the carrier's body may be 70 blocks from that when the
// day starts. A child made at the plan spot was moved to the carrier's body by the first ride: "BODY JUMPS 3" of frontier_match_all (Coldfield 2, Hollowmouth 1, the toddlers Vera Moor, Otto Reed, Sven Holt).
// Run: node tests/frontier_carried_spawn.mjs   Exit code 1 on a failure. Runs the first TICKS ticks of the morning of the two towns that had the jumps.
import {makeHeadTown, DAY_SECONDS} from "../src/game/frontier/match/headtown.js";
import {runDays, TICK} from "../src/game/frontier/match/embody.js";

/** The towns whose first morning had a carried child made far from its carrier (Coldfield, Hollowmouth in the v7 sim), and the ticks to run: the children are made at the first one. */
const TOWNS = [1, 3], TICKS = 3, SIM = "v7", START = 1; // clock START: the first day's dawn, as measureTown
let failed = 0;
for (const townId of TOWNS) {
  const head = makeHeadTown({simId: SIM, townId, work: true});
  head.rt.clock = START;
  const records = [...runDays(head, TICKS * TICK / DAY_SECONDS).values()], jumpers = records.filter(r => r.walk.jumps > 0);
  const carried = head.entries.filter(e => e.mob && head.av.placeAt(e, head.rt.timeOfDay()).carrier).length;
  console.log(`town ${townId} ${head.town.name}: ${records.length} villagers, ${TICKS} ticks, ${carried} carried now, bodies that jumped: ${jumpers.map(r => `${r.name} (${r.walk.jumpBlocks.toFixed(1)} blocks)`).join(", ") || "none"}`);
  if (jumpers.length) failed++;
}
console.log(failed ? "FAIL: a body moved farther in one tick than any body can walk" : "PASS");
process.exit(failed ? 1 : 0);

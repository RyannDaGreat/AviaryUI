// A baby in its parent's arms plays no work plan of its own. life.js carried() copied the parent's whole place, `rig` (the farm round's plan: gather a sheaf, carry it, lay it on the stack) included, so the baby's
// creature was posed by the rig stage with the plan's two-hand hold of a sheaf and the baby's own rig (0.55 scale) could not reach it: page error (real=1, v9): "holdFrame: no hold of a sheaf (two_hands) is within reach of this body".
// Measured on seeds 1000-1399: 36 of 400 baby rigs cannot hold a sheaf in two hands; no other age class fails.
// Run: node tests/frontier_babyrig.mjs [sim]   Exit code 1 on a failure. Every tenth of an hour of one morning and afternoon in every town: no baby's place has a rig while its parent's has one.
import {makeSim, makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {classOf} from "../src/game/frontier/world/ages.js";

const SIM = process.argv[2] ?? "v7", FIRST_TOD = 0.3, LAST_TOD = 0.7, TOD_STEP = 0.01 /* a tenth of an hour of a 10-hour day is 0.01 */, START = 1;
const {sim} = makeSim(SIM);
let babies = 0, withParentRig = 0, bad = [];
for (const t of sim.snapshot().towns) {
  const head = makeHeadTown({simId: SIM, townId: t.id, work: true, sim});
  head.rt.clock = START;
  for (let tod = FIRST_TOD; tod <= LAST_TOD; tod += TOD_STEP) {
    head.rt.clock = START + tod;
    for (const e of head.entries) {
      if (classOf(e.person.age).name !== "baby") continue;
      const w = head.av.placeAt(e, tod);
      babies++;
      if (w.carrier || w.parent) { withParentRig += w.rig ? 1 : 0; if (w.rig) bad.push(`${head.town.name} ${e.person.name} (age ${e.person.age}) tod ${tod.toFixed(2)}: rig of mode ${w.rig.mode}`); }
    }
  }
}
console.log(`${babies} baby places checked; ${withParentRig} carry a rig plan`);
for (const line of bad.slice(0, 5)) console.log("  " + line);
console.log(bad.length ? "FAIL: a baby in arms has a work plan of its own" : "PASS");
process.exit(bad.length ? 1 : 0);

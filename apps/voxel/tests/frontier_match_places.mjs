// For every town of the demo plan and every job the sim has people in: does the world have a PLACE for the job (a workplace lot of its kind), a ROUND or trade on the rig, and a UNIT rule that turns the bodies' work into sim units?
// Run: node tests/frontier_match_places.mjs [--sim v7]        Prints one table; a job with no place leaves its people at home all day while the sim credits their output.
import {makeSim, makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {simUnits} from "../src/game/frontier/match/counters.js";



const simId = process.argv.includes("--sim") ? process.argv[process.argv.indexOf("--sim") + 1] : "v7";
/** Jobs that are service or have no workplace by design (the sim's `service` jobs: no output good). */
const NO_WORKPLACE_BY_DESIGN = new Set(["trader", "guard", "musician", "builder", "idle", "scribe"]);
/** Jobs with their own trade on the rig besides the workshop trades (shops.js has: smith, sawyer): farm, woods, pits and fishing. */
const RIG_OTHER = new Set(["farmer", "woodcutter", "miner", "quarrier", "fisher"]);
const COUNTS_OF = {blows: 1, pieces: 1, fish: 1};

const {sim} = makeSim(simId), snap = sim.snapshot(), heads = new Map(), headOf = id => heads.get(id) ?? heads.set(id, makeHeadTown({simId, townId: id, sim, work: true})).get(id), plan = headOf(0).rt.plan;
console.log(`JOBS WITHOUT A PLACE, A RIG TRADE OR A UNIT IN THE WORLD (sim ${simId}, year-100 plan). place = the plan has a lot of kind workplace:<job>; rig = the job has a trade on the rig (a crew that plays rig plans); unit = counters.js simUnits turns the bodies' work into sim units.`);
console.log("town".padEnd(14) + "job".padEnd(14) + "people".padEnd(8) + "lots of the job".padEnd(17) + "rig".padEnd(8) + "unit");
let missing = 0;
for (const town of plan.towns) {
  const st = snap.towns.find(t => t.id === town.id);
  for (const [job, n] of Object.entries(st.jobs).sort()) {
    if (NO_WORKPLACE_BY_DESIGN.has(job)) continue;
    const lots = town.lots.filter(l => l.kind === "workplace:" + job).length;
    const round = RIG_OTHER.has(job) || headOf(town.id).rt.work.shops.has(job);
    const unit = simUnits(job, COUNTS_OF) !== null;
    if (!lots || !round || !unit) missing++;
    console.log(town.name.padEnd(14) + job.padEnd(14) + String(n).padEnd(8) + String(lots).padEnd(17) + (round ? "yes" : "NO").padEnd(8) + (unit ? "yes" : "NO") + (lots ? "" : "   <- NO PLACE: these people stay at home all day"));
  }
}
console.log(`${missing} town-job rows lack a place, a rig trade or a unit.`);

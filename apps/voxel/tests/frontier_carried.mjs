// A carried baby is with its carrier: while the plan says "is carried" the baby's body rides the parent's body, so the distance between the two bodies is the arm's length at every step (it was 40-80 blocks:
// the baby had its own free-walking body that followed the parent's PLAN spot). Put down = the carrying stops and the baby's body walks on from where it is.
// Run: node tests/frontier_carried.mjs   Exit code 1 on a failure.
import {makeHeadTown, DAY_SECONDS} from "../src/game/frontier/match/headtown.js";
import {runDays} from "../src/game/frontier/match/embody.js";
import {Bodies} from "../src/game/frontier/world/bodies.js";

const TOWN = 1; // Coldfield
const START = 1.3, WINDOW_SECONDS = 600; // a stretch of the day, game seconds
const TICKS = [0.1, 1];
const REACH_SLACK = 1e-6; // float rounding on the arm's-length test

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

/** Command. Runs the town at one tick; returns {steps, worst, reach}: carried-baby steps seen, the largest distance (blocks) between a carried baby's body and its carrier's body, and the arm's length. Patches Bodies.prototype.step for the run and restores it. */
function carriedDistances(tick) {
  const head = makeHeadTown({simId: "v7", townId: TOWN, work: true});
  head.rt.clock = START;
  const orig = Bodies.prototype.step;
  let steps = 0, worst = 0, reach = 0;
  Bodies.prototype.step = function (e, w, ...rest) {
    const r = orig.call(this, e, w, ...rest);
    if (w.carrier) { steps++; reach = w.carrier.reach; worst = Math.max(worst, Math.hypot(e.mob.body.x - w.carrier.body.x, e.mob.body.z - w.carrier.body.z)); }
    return r;
  };
  try { runDays(head, WINDOW_SECONDS / DAY_SECONDS, {tick}); } finally { Bodies.prototype.step = orig; }
  return {steps, worst, reach};
}

for (const tick of TICKS) {
  const r = carriedDistances(tick);
  console.log(`tick ${tick} s: carried-baby steps ${r.steps}, worst distance to the carrier ${r.worst.toFixed(3)} blocks (arm ${r.reach})`);
  check(r.steps > 0, `tick ${tick}: the town has carried babies out of doors`);
  check(r.worst <= r.reach + REACH_SLACK, `tick ${tick}: a carried baby is within arm's reach of its carrier at every step`);
}
if (failed) { console.log(failed + " FAILED"); process.exit(1); }
console.log("all ok");

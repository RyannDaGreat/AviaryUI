// A walk is done when the act can be done from where the body stopped (the step's `can`), not at a fixed distance: a body the body layer called arrived (within 0.6) at the wall corner of a one-block tunnel cannot see its block,
// so the errand walks it on to the exact spot (within 0.1); a step with no `can`, or one that can, ends at the body layer's arrival as before.
// Run: node tests/frontier_errand_exact.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import {Errand} from "../src/game/actor/errands.js";

const EXACT = 0.1;
/** Command. Runs one walk step over a walker that always says arrived; returns the `within` of each spot it was asked for and whether the errand is over. */
function run(can) {
  const asked = [], walker = {step(actor, spot) { asked.push(spot.within); return {arrived: true, blocked: false, spare: 0}; }};
  const actor = {job: null, body: {x: 0, y: 40, z: 0}, spare: 0}, spot = {x: 3.5, y: 40, z: 0.5};
  const errand = new Errand(actor, [{label: "walk to within reach of 3,40,0", walk: () => spot, ...(can && {can})}], walker);
  for (let frame = 0; frame < 5 && !errand.over; frame++) errand.update(0.1);
  return {asked, over: errand.over, failed: errand.failed};
}
let r = run(null);
assert.deepEqual(r.asked, [undefined]); assert.ok(r.over && !r.failed, "a step with no `can` ends at the body layer's arrival");
r = run(() => true);
assert.deepEqual(r.asked, [undefined]); assert.ok(r.over, "an act that can be done ends the walk at the arrival");
r = run(() => false);
assert.deepEqual(r.asked, [undefined, EXACT]); assert.ok(r.over && !r.failed, "an act that cannot be done from the arrival walks on to the exact spot once, then goes on (the act refuses with its own reason)");
console.log("ok  a walk ends where the act can be done: on to the exact spot when it cannot from the arrival");

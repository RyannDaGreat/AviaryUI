// The near side's "may he work" age is the sim's (v9/data.js WORK_AGE[0], 16), not an invented 14. "Is he a child" (KID_AGE, 14) is the near side's own cut for look and place and is not the work age.
// Before: schedule.js CHILD_AGE 14 let a 14 or 15 year old with a trade have a workshop and a workday here while the sim gives no job under 16.
// Run: node tests/frontier_workage.mjs   (seconds)
import assert from "node:assert/strict";
import {hasWork, WORK_FROM, KID_AGE, RETIRED_AGE} from "../src/game/frontier/world/schedule.js";
import {ofWorkingAge} from "../src/game/frontier/world/tradeerrands.js";
import {WORK_AGE} from "../src/game/frontier/v9/data.js";

const town = {cx: 0, cz: 0, lots: [{kind: "house", x0: 9, z0: 0, x1: 15, z1: 6, face: "w"}, {kind: "workplace:farmer", x0: 20, z0: 0, x1: 28, z1: 8, face: "n"}]};
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

test("W0 the near working ages are the sim's", () => { assert.equal(WORK_FROM, WORK_AGE[0]); assert.equal(RETIRED_AGE, WORK_AGE[1]); });
test("W1 a farmer of 15 has no workday, a farmer of 16 has one", () => {
  assert.equal(hasWork(town, {id: 1, job: "farmer", age: WORK_AGE[0] - 1}), false);
  assert.equal(hasWork(town, {id: 1, job: "farmer", age: WORK_AGE[0]}), true);
});
test("W2 the trade errands use the same age", () => {
  assert.equal(ofWorkingAge({age: WORK_AGE[0] - 1}), false);
  assert.equal(ofWorkingAge({age: WORK_AGE[0]}), true);
  assert.equal(ofWorkingAge({age: WORK_AGE[1]}), false);
});
test("W3 a child (KID_AGE) is a separate near cut below the work age", () => assert.ok(KID_AGE < WORK_FROM));
console.log(`${passed} passed`);

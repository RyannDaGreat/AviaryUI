// A person works until the sim retires him (market14, one fact one source; not approved by the owner as a number: it is the sim's own WORK_AGE).
// Found by frontier_grainbuy G3: the baker Sven Carter, 67, listed bread in the sim but had no workshop and no kiln near (RETIRED_AGE was an invented 65), so he bought 67 grain and never baked.
// Run: node tests/frontier_retireage.mjs   (seconds)
import assert from "node:assert/strict";
import {placesOf, hasWork, RETIRED_AGE} from "../src/game/frontier/world/schedule.js";
import {ovenSpot} from "../src/game/frontier/world/homebake.js";
import {WORK_AGE} from "../src/game/frontier/v9/data.js";

const town = {cx: 0, cz: 0, lots: [{kind: "house", x0: 9, z0: 0, x1: 15, z1: 6, face: "w"}, {kind: "workplace:baker", x0: 20, z0: 0, x1: 28, z1: 8, face: "n"}]};
const LAST_WORKING_AGE = WORK_AGE[1] - 1;
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

test("R0 the near retirement age is the sim's", () => assert.equal(RETIRED_AGE, WORK_AGE[1]));
test("R1 a baker of the last working age has his workshop, a kiln and a workday (65 to 69 were retired near while the sim still had them baking)", () => {
  for (const age of [64, 65, 67, LAST_WORKING_AGE]) {
    const person = {id: 465, job: "baker", age}, places = placesOf(town, person, [person]);
    console.log(`  age ${age}: workLot ${places.workLot?.kind}, hasWork ${hasWork(town, person)}, oven ${JSON.stringify(places.workLot && ovenSpot(places.workLot))}`);
    assert.equal(places.workLot?.kind, "workplace:baker", `a baker of ${age} works at his workshop`);
    assert.ok(hasWork(town, person));
  }
  const old = {id: 465, job: "baker", age: WORK_AGE[1]};
  assert.equal(placesOf(town, old, [old]).workLot, null, "at the sim's retirement age he stops");
});
console.log(`${passed} passed`);

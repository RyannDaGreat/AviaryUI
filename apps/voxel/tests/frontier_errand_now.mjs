// Errand.now names the step this errand has under way. An errand that has not started a step has none, even when the actor's job is another errand's (the page asked and threw
// "Cannot read properties of undefined (reading 'label')" at actor/errands.js:79 on steps[-1]).
// Run: node tests/frontier_errand_now.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import {Errand} from "../src/game/actor/errands.js";

const actor = {job: {verb: "break"}, body: {x: 0, y: 40, z: 0}, spare: 0}; // a job of some other errand is under way on the shared actor
const fresh = new Errand(actor, [{label: "walk to within reach of 3,40,0", walk: () => ({x: 3.5, y: 40, z: 0.5})}], {step: () => ({arrived: false, blocked: false})});
assert.equal(fresh.now, null, "a new errand has no step under way, whatever job the actor holds");
assert.equal(new Errand({job: null, body: actor.body, spare: 0}, [], null).now, null, "an errand with no steps has none");
fresh.actor = {...actor, job: null}; fresh.update(0.1);
assert.equal(fresh.now, "walk to within reach of 3,40,0", "once it has begun the walk, its label");
console.log("ok  Errand.now: null before the first step (no throw), the step's label while it runs");

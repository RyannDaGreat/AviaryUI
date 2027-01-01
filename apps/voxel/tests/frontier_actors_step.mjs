// The runtime's "actors" step runs on a REAL ActorWork (the constructor's own fields), the way runtime.js runSteps calls it. An earlier test built ActorWork with Object.create and missed
// a field named `frame` that hid the method `frame()` ("this.actors.frame is not a function" on the page: no errand advanced).
// Also: every method runtime.js calls on `this.actors` exists on a real instance as a function.
// Run: node tests/frontier_actors_step.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {runSteps} from "../src/game/frontier/world/systems.js";

const FRAMES = 30, FRAME = 1 / 60, SPEEDS = [0, 1, 10];
const head = makeHeadTown(), work = head.rt.actors;
const source = readFileSync(new URL("../src/game/frontier/world/runtime.js", import.meta.url), "utf8");
const called = [...new Set([...source.matchAll(/this\.actors\.(\w+)\(/g)].map(m => m[1]))];
assert.ok(called.includes("frame"), "runtime.js calls this.actors.frame");
for (const name of called) assert.equal(typeof work[name], "function", `this.actors.${name} is not a function on a real ActorWork`);
for (const speed of SPEEDS) {
  const reported = [];
  for (let i = 0; i < FRAMES; i++) {
    const failed = runSteps([["actors", () => work.frame(FRAME, speed)]], new Set(), (name, error) => reported.push(`${name}: ${error.message}`));
    assert.equal(failed, 0, `x${speed}: the actors step failed: ${reported.join("; ")}`);
  }
}
console.log(`ok  the actors step ran ${FRAMES} frames at x${SPEEDS.join(", x")} on a real ActorWork; runtime.js calls ${called.join(", ")}, all methods`);

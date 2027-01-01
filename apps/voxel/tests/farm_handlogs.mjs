// A log drop the farmer cannot stand beside (a canopy leaves no head room): he breaks the leaves over it by hand; with no leaves to break he leaves the drop and the errand goes on, with a card line; the errand ends refused if logs are short (a caller that skips failed trees needs that)
// (farm6; main's ruling, not approved by the owner). Before this, the walk to the drop was refused and the whole errand failed ("cannot walk to X,Y,Z: no way through the blocks").
// Run: node tests/farm_handlogs.mjs
import assert from "node:assert/strict";
import {handLogSteps, leavesOver, handRouteSeconds} from "../src/game/farm/handlogs.js";

const LEAF = 9, DROP = {x: 5, y: 43, z: 5};
const leafWorld = new Set(["5,44,5"]);
const get = (x, y, z) => (leafWorld.has(`${x},${y},${z}`) ? LEAF : 0);
assert.deepEqual(leavesOver(get, id => id === LEAF, DROP), [{x: 5, y: 44, z: 5}], "L1 the leaf in the head room of the drop's cell is found");
assert.deepEqual(leavesOver(() => 0, id => id === LEAF, DROP), [], "L2 no leaves, none found");

const LOG_ID = 1, STICK_ID = 2, inv = {matches: (id, spec) => spec === "#log" && id === LOG_ID}; // the pack's own matcher stand-in: only id 1 is a log
const drop = {body: {x: 5.5, y: 43.2, z: 5.5}, stack: {id: LOG_ID, n: 1}, tag: null};
const actor = {realm: {drops: {list: [drop]}}, body: {x: 0, z: 0}, count: () => 0, inv, pickTag: () => null};
const blocked = () => [{label: "walk up to the drop", walk: () => null}], said = [];
const makeSteps = leaves => handLogSteps({cells: [{x: 5, y: 43, z: 5}], near: c => [{label: `near ${c.x},${c.y},${c.z}`}], onto: blocked, leaves, say: t => said.push(t)});
const gatherOf = steps => steps.find(s => s.label === "pick up the logs");

const cleared = gatherOf(makeSteps(c => leavesOver(get, id => id === LEAF, c))).steps(actor);
assert.ok(cleared.some(s => s.label.startsWith("break the leaves at 5,44,5")), `L3 he breaks the leaves over the drop: ${cleared.map(s => s.label).join(" | ")}`);
assert.ok(said.some(t => t.includes("breaks them by hand")), "L4 a card line says so");

said.length = 0;
const steps = makeSteps(() => []), gather = gatherOf(steps);
const after = gather.steps(actor);
assert.deepEqual(after.map(s => s.label), ["pick up the logs"], "L5 an unreachable drop with no leaves is skipped, the gathering goes on (the errand does not fail)");
assert.ok(said.some(t => t.includes("out of reach")), "L6 a card line says the log is left");
assert.deepEqual(gather.steps(actor), [], "L7 the skipped drop is not tried again");
const count = steps.find(s => s.label === "count the logs").job(actor);
assert.throws(() => count.finish(), /1 lay out of reach/, "L8 the count still refuses a short errand, saying why (a caller that skips a failed tree needs the refusal: frontier_minedaily M3 went red when it did not)");
{ // what he gathers: the logs of his own field's tag, not the sticks of the leaves he broke and not a neighbour's logs (the real page: 'nothing to pick up' at a stick 1.4 blocks off, and at a neighbour's log 13 blocks off, with his own two logs already in the pack)
  const lying = [{body: {x: 5.5, y: 43.2, z: 5.5}, stack: {id: STICK_ID, n: 1}, tag: "field:1,1"}, {body: {x: 9.5, y: 43.2, z: 5.5}, stack: {id: LOG_ID, n: 1}, tag: "field:2,2"}];
  const farmer = {realm: {drops: {list: lying}}, body: {x: 0, z: 0}, count: () => 0, inv, pickTag: () => "field:1,1"};
  const stepsOf = h => gatherOf(makeSteps(() => [])).steps(h);
  assert.deepEqual(stepsOf(farmer), [], "G1 a stick of his own field and a log of a neighbour's: nothing to gather");
  lying.push({body: {x: 7.5, y: 43.2, z: 5.5}, stack: {id: LOG_ID, n: 1}, tag: "field:1,1"});
  assert.ok(stepsOf(farmer).length > 0, "G2 his own field's log is gathered");
  assert.deepEqual(stepsOf({...farmer, pickTag: () => null}).length > 0, true, "G3 an actor that takes any tag still gathers the logs near him");
}
assert.equal(handRouteSeconds({distance: 100, logs: 2, walkSpeed: 4, secondsPerLog: 3, settle: 1}), 57, "R1 the by-hand rung: 50 s there and back, 6 s of breaking, 1 s settling");
assert.ok(handRouteSeconds({distance: 20, logs: 2, walkSpeed: 4.4, secondsPerLog: 3, settle: 1}) < 60 * 60, "R2 a tree 20 blocks away costs minutes, not the day a purchase may be waited for");
console.log("handlogs ok");
process.exit(0);

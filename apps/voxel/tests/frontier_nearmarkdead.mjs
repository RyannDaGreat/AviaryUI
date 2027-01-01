// A person who dies in the sim has no near marks sent for him (match/nearwork.js syncNearMarks). The sim clears his marks at the death and refuses every near_food / near_eat /
// near_work for a dead person ("the person is not alive in a town"); the page's snapshot of the living (rt.state.people) lags the sim, so the sync used to send near_food and near_eat off
// for him (frontier v9 packs: the person is not alive in a town {kind:near_food, person:465}; the deaths test with marks on, person 288). Now: the died event and the dying body count as dead.
// N1 diedIds is the set of persons the event log says died, N2 a marked person dies in the sim (the snapshot of the living still lists him, his body is dying): the next sync sends him nothing,
// throws nothing and drops him from the marks, everyone else keeps theirs.
// Run: node tests/frontier_nearmarkdead.mjs   (a minute: makes a year-100 sim)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {syncNearMarks, nearMarksOf, diedIds} from "../src/game/frontier/match/nearwork.js";
import {kill} from "../src/game/frontier/v9/sim.js";

const SEED = "frontier-6", TOWN = 2, TICK_S = 0.5, SETTLE_S = 10;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

await test("N1 diedIds: the persons the event log says died", () => {
  assert.deepEqual([...diedIds([{kind: "born", actors: [1]}, {kind: "died", actors: [7]}, {kind: "died", actors: [9, 2]}])].sort(), [7, 9]);
  assert.equal(diedIds([]).size, 0);
});

const head = await makeNearTown({seed: SEED, townId: TOWN, farming: true}), {rt, av} = head, g = rt.g;
await runNearDays(head, SETTLE_S / g.ages.daySeconds, {tick: TICK_S, marks: true}); // the bodies stand where the day puts them, the marks are on

await test("N2 a marked person dies in the sim: no near command names him, the marks drop him, the others keep theirs", async () => {
  const marks = nearMarksOf(rt), id = [...marks.eat].find(p => head.entries.some(x => x.person.id === p && x.mob));
  assert.ok(id !== undefined, "somebody with a body is marked eating");
  const others = [...marks.eat].filter(p => p !== id), sent = [], command = rt.sim.command.bind(rt.sim);
  kill(head.sim.world, head.sim.world.npcs[id], "old age");
  rt.events.push({kind: "died", actors: [id], town: head.town.id});
  av.release(new Set(head.entries.filter(x => x.person.id !== id).map(x => x.person.id))); // the body is dying; rt.state.people still lists the person (the snapshot is the last day's)
  assert.ok(Object.values(rt.state.people).flat().some(p => p.id === id), "the snapshot of the living still lists him");
  rt.sim.command = c => { sent.push(c); return command(c); };
  await syncNearMarks(rt, marks);
  rt.sim.command = command;
  assert.deepEqual(sent.filter(c => c.person === id), [], "nothing was sent for the dead person");
  assert.ok(!marks.eat.has(id) && !marks.work.has(id), "he is off the marks");
  assert.deepEqual(others.filter(p => !marks.eat.has(p)), [], "the others keep their marks");
});

console.log(`${passed} passed`);

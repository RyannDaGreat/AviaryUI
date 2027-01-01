// The real caller of the near marks (kernel10, job 3; match/nearwork.js syncNearMarks, sim command near_food; NOT approved by the owner), on a real v9 world and a fake runtime (entries, state, sim.command).
// NM1 the pure helpers; NM2 near_food: asks the sim's pool, sets it from a body, refuses a person the sim feeds and a pool out of range, pool 0 sets hp1 with bodyHunger on;
// NM3 syncNearMarks: a person with a body gets his whole household marked (near_eat), his bar starts from the sim's pool; when the body goes the bar is sent BEFORE the mark comes off (the sim's pool is the body's); the dead are dropped.
// Run: node tests/frontier_nearmarks.mjs
import assert from "node:assert/strict";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G} from "../src/game/frontier/v9/data.js";
import {spoilStores} from "../src/game/frontier/v9/stores.js";
import {kill} from "../src/game/frontier/v9/sim.js";
import {barToFood, foodToBar, diffMarks, syncNearMarks} from "../src/game/frontier/match/nearwork.js";

assert.equal(barToFood({hunger: 20, saturation: 5}), 25); assert.equal(barToFood({hunger: 12, saturation: 0}), 12);
assert.deepEqual(foodToBar(22.5), {hunger: 20, saturation: 2.5}); assert.deepEqual(foodToBar(12), {hunger: 12, saturation: 0});
assert.deepEqual(diffMarks(new Set([1, 2]), new Set([2, 3])), {on: [1], off: [3]});
console.log("ok NM1 pure helpers");

Object.assign(ID.v9, {packs: 1, nearEat: 1, nearWork: 1}); ID.v9.ledger.on = 0;
const sim = iterations.v9.create("t-nearmarks"), w = sim.world, cmd = c => sim.command(c);
const home = w.towns[0], folk = w.living.filter(p => p.alive && p.town === home.id), [a, b] = folk;
assert.throws(() => cmd({kind: "near_food", person: a.id, food: 10}), /the sim feeds this person/);
cmd({kind: "near_eat", person: a.id, on: true});
assert.deepEqual(cmd({kind: "near_food", person: a.id}), {food: a.food ?? 25}); assert.equal(cmd({kind: "near_food", person: a.id, food: 11.5}).food, 11.5); assert.equal(a.food, 11.5);
assert.throws(() => cmd({kind: "near_food", person: a.id, food: 26}), /0 to 25/); assert.throws(() => cmd({kind: "near_food", person: a.id, food: -1}), /0 to 25/);
cmd({kind: "near_eat", person: a.id, on: false});
console.log("ok NM2 near_food");

const entries = new Map(), mk = (p, mob) => entries.set(p.id, {person: {id: p.id, job: "idle"}, town: {id: p.town}, places: {home: 7}, mob: mob ? {} : null}), put = (p, mob) => entries.get(p.id).mob = mob ? {} : null;
mk(a, true); mk(b, false); // a and b are one house (places.home 7: the helper's household rule); a has a body, b not
const rt = {events: [], sim: {command: async c => cmd(c)}, avatars: {entries}, state: {people: {[home.id]: [a, b].map(p => ({id: p.id}))}, snap: {day: 5}}}, state = {work: new Set(), eat: new Set(), day: -1};
a.food = 17;
assert.deepEqual(await syncNearMarks(rt, state), {on: 2, off: 0}); assert.deepEqual([...state.eat].sort(), [a.id, b.id].sort(), "the whole house is eaten by the bodies");
assert.deepEqual(entries.get(a.id).bar, foodToBar(17), "the body's bar starts from the sim's pool"); assert.equal(w.nearEaters[a.id], 1);
entries.get(a.id).bar = {hunger: 6, saturation: 0}; // the body got hungry
put(a, false); // the body is gone
state.day = -1; rt.state.snap.day = 6;
assert.deepEqual(await syncNearMarks(rt, state), {on: 0, off: 2}); assert.equal(a.food, 6, "the sim's pool is the body's bar, sent before the mark came off"); assert.equal(w.nearEaters, undefined, "nobody is marked");
put(a, true); await syncNearMarks(rt, state); kill(w, a, "test");
rt.state.people[home.id] = [{id: b.id}]; put(a, false); // the dead person leaves the living list
await syncNearMarks(rt, state); assert.equal(state.eat.has(a.id), false, "the dead are dropped from the state without a command");
console.log("ok NM3 syncNearMarks");

// NM5 (kernel24): the page's answers are late (about 78 game s each), so the marks of EVERY body go in ONE batch command, the answers come back as a list, and the first command that throws stops the batch
{
  const sent = [], bodies = folk.filter(p => p.alive && p.id !== a.id && p.id !== b.id).slice(0, 3), batchRt = {events: [], sim: {command: async c => { sent.push(c.kind); return cmd(c); }}, avatars: {entries: new Map()}, state: {people: {[home.id]: bodies.map(p => ({id: p.id}))}, snap: {day: 5}}};
  bodies.forEach((p, i) => batchRt.avatars.entries.set(p.id, {person: {id: p.id, job: "idle"}, town: {id: p.town}, places: {home: 100 + i}, mob: {}}));
  const batchState = {work: new Set(), eat: new Set(), day: 5}; // the day's bar pushes are another batch (a new day); this look is the marks alone
  assert.deepEqual(cmd({kind: "batch", list: [{kind: "near_food", person: bodies[0].id}, {kind: "near_eat", person: bodies[0].id, on: true}]}).map(x => typeof x), ["object", "object"], "a batch answers a list");
  cmd({kind: "near_eat", person: bodies[0].id, on: false});
  assert.throws(() => cmd({kind: "batch", list: [{kind: "near_eat", person: bodies[1].id, on: true}, {kind: "near_food", person: bodies[2].id, food: 99}, {kind: "near_eat", person: bodies[2].id, on: true}]}), /0 to 25|feeds this person/);
  assert.equal(w.nearEaters?.[bodies[1].id], 1, "the commands before the throw stay done"); assert.equal(w.nearEaters?.[bodies[2].id], undefined, "the commands after the throw never ran");
  cmd({kind: "near_eat", person: bodies[1].id, on: false});
  await syncNearMarks(batchRt, batchState);
  assert.deepEqual(sent.filter(kind => kind === "batch"), ["batch"], "the marks of all the bodies are ONE batch command"); assert.equal(sent.filter(kind => /^near_(eat|food|work)$/.test(kind)).length, 0, "no mark goes alone");
  for (const p of bodies) assert.equal(w.nearEaters[p.id], 1, `person ${p.id} is marked`);
  for (const p of bodies) cmd({kind: "near_eat", person: p.id, on: false});
  console.log("ok NM5 one batch command marks everybody");
}

// NM4 nearSpoil: a near_eat person's food does not rot in the sim store (the crate is the store); the same food of a person the sim feeds does
{
  const eaten = folk.find(p => p.alive && p.id !== a.id), fed = folk.find(p => p.alive && p.id !== a.id && p.id !== eaten.id), grain = G.grain;
  cmd({kind: "near_eat", person: eaten.id, on: true}); eaten.hold[grain] = 1000; fed.hold[grain] = 1000;
  ID.v9.nearSpoil = 1; spoilStores(w, home, [eaten, fed]);
  assert.equal(eaten.hold[grain], 1000, "NM4 a near_eat person's food does not spoil"); assert.ok(fed.hold[grain] < 1000, "the food of a person the sim feeds spoils");
  ID.v9.nearSpoil = 0; spoilStores(w, home, [eaten]); assert.ok(eaten.hold[grain] < 1000, "switch off: it spoils as before");
  ID.v9.nearSpoil = 0; cmd({kind: "near_eat", person: eaten.id, on: false});
  console.log("ok NM4 nearSpoil");
}
process.exit(0);

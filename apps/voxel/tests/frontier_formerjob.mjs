// A villager whose job changed while an errand of the old job was under way does not keep that errand: each errand desk's tick() cancels it and finishes it (actorwork.js releaseFormer).
// Before: tick() looked only at villagers of its own jobs, so the errand and the person's actor.job stayed mid-step for ever ("is busy" for every other system; the steps[-1] crash that stopped fieldwork on the page).
// F1 for the trade, pit and hunt desks: after tick() the state has no errand, the actor has no job, the errand left the work's list, the desk finished it as a cut (not a failure). F2 a villager still of the desk's job keeps his errand.
// Run: node tests/frontier_formerjob.mjs   (seconds; stub desks, no sim)
import assert from "node:assert/strict";
import {ActorWork} from "../src/game/frontier/world/actorwork.js";
import {TradeErrands} from "../src/game/frontier/world/tradeerrands.js";
import {PitErrands} from "../src/game/frontier/world/pitdig.js";
import {HuntErrands} from "../src/game/frontier/world/huntrun.js";

const DESKS = [{name: "trade", Desk: TradeErrands, oldJob: "woodcutter"}, {name: "pit", Desk: PitErrands, oldJob: "miner"}, {name: "hunt", Desk: HuntErrands, oldJob: "hunter"}];
const PERSON_ID = 7;
const TICK_DT = 0.5; // game seconds one tick is given (the trades owner's tick(dt) throws without them)

/** Command. Builds a stub desk of `Desk` holding one person with an errand under way; returns what the test reads. */
function setup(Desk, job) {
  const person = {id: PERSON_ID, job, name: "Test"}, e = {person}, released = [], actor = {job: {verb: "break"}}, errand = {actor, walker: {release: () => released.push(1)}};
  const rt = {clock: 10, timeOfDay: () => 0.9, avatars: {entries: new Map([[PERSON_ID, e]])}};
  const work = Object.assign(Object.create(ActorWork.prototype), {rt, errands: new Set([errand]), converted: () => true, guard: (name, run) => run(), fault: error => { throw error; }});
  const desk = Object.create(Desk.prototype), finished = [];
  Object.assign(desk, {work, states: new Map([[PERSON_ID, {errand}]]), finish: (en, s, why, cut) => { finished.push({why, cut}); s.errand = null; }, mayBegin: () => false, follow: () => {}, posts: new Map([[PERSON_ID, {}]]), keepDeerOutOfTowns: () => {}, mindTick: () => {}});
  return {desk, work, person, actor, errand, finished, released};
}

for (const {name, Desk, oldJob} of DESKS) {
  const kept = setup(Desk, oldJob);
  kept.desk.tick(TICK_DT);
  assert.ok(kept.desk.states.get(PERSON_ID).errand, `F2 ${name}: a villager still of the desk's job keeps his errand`);
  const t = setup(Desk, oldJob);
  t.person.job = "farmer"; // his job changed with the errand under way
  t.desk.tick(TICK_DT);
  assert.equal(t.desk.states.get(PERSON_ID).errand, null, `F1 ${name}: the state has no errand`);
  assert.equal(t.actor.job, null, `F1 ${name}: the actor has no job (free for the other systems)`);
  assert.ok(!t.work.errands.has(t.errand), `F1 ${name}: the errand left the work's list`);
  assert.equal(t.released.length, 1, `F1 ${name}: the walk was released`);
  assert.deepEqual(t.finished.map(f => f.why), [null], `F1 ${name}: finished once, not as a failure`);
}
console.log("formerjob ok");

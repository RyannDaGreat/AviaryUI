// One log, one worker (pitdig.js handLogs / finish, tradeerrands.js handLogs, rt.actors.trades.claimed). On the page 54 of 71 "nothing to break at X" refusals of farmers were at a log that two or more workers had been sent to (the nearest tree to the crate is the same tree for everybody),
// and the miner spent hours in the torch chain on the same refusals. The rule (agreed with farm6): a worker who picks a tree for hand logs adds its key to the shared set trades.claimed when he sets out; the set is the one every tree search skips; it is given back when his errand ends, for any reason.
// L1 two pit workers of one town (a quarrier and a miner) both short of logs: the second is sent to ANOTHER tree than the first (old code: the same nearest tree).
// L2 when the first one's errand ends (pits.finish, done or failed) his tree is free again: a third search may take it.
// Run: node tests/frontier_logclaim.mjs   (minutes: the head town runs the sim to the demo year)   env: TOWN=4 SEED=1
import assert from "node:assert/strict";
import {Sim} from "../src/game/sim.js";
import {ActorRefusal} from "../src/game/actor/actor.js";
import {DropList} from "../src/game/droplist.js";
import {makeHeadTown, spawnBody, dropBody, WALK_SPEED, paceOf, DAY_SECONDS} from "../src/game/frontier/match/headtown.js";
import {goIntent, goResult} from "../src/game/frontier/world/bodies.js";
import {standNeeds} from "../src/game/frontier/world/life.js";

const JOBS = ["quarrier", "miner"], TOWN = Number(process.env.TOWN ?? 4), TICK = 0.25, INSIDE = 0.5, SEED = Number(process.env.SEED ?? 1);
/** Game seconds the bodies get to come out of their doors and be given their actors before the case looks (a hard stop: a bug fails instead of hanging). Not approved by the owner. */
const MAX_SETUP_SECONDS = 600;
/** Logs each worker is short of (what a wooden pickaxe takes: 2 logs make its planks and sticks). */
const LOGS_SHORT = 2;
let s32 = SEED; Math.random = () => (s32 = (s32 * 1664525 + 1013904223) % 4294967296) / 4294967296;
globalThis.__frontierActors = JOBS;

const head = makeHeadTown({simId: "v8", townId: TOWN, work: true, doorsOpen: true}), {rt, av, world} = head, em = av.emergent;
rt.actors.enable(true, JOBS);
rt.work.pits.syncPits(); rt.live.setWorks(rt.work.pits.items());
const sim = new Sim(world, {onBreak() {}, sound() {}, quench() {}, landed() {}}), drops = new DropList(), containers = new Map();
rt.actors.realm = {world, sim, drops, containers, hooks: {broke() {}}, bodies: () => rt.g.mobs.list.map(m => m.body), rng: Math.random};
const workers = JOBS.map(job => head.entries.find(e => e.person.job === job));
assert.ok(workers.every(Boolean), `town ${TOWN} has a ${JOBS.join(" and a ")}`);
const tickPerson = (e, dt) => {
  let w = av.placeAt(e, rt.timeOfDay());
  if (!e.mob) em.idle(e, dt);
  if (w.hidden && av.canEnter(e, w)) w = av.intoHouse(e, w);
  if (e.goTo) w = goIntent(w, e.goTo);
  if (w.hidden && !w.entering) { dropBody(head, e); return; }
  spawnBody(head, e, e.mob ? w : (av.kept.get(e.person.id) ?? w));
  const floorY = av.standY(e, w.x, w.z), r = av.bodies.step(e, {...w, needs: w.needs ?? standNeeds(w, floorY)}, dt, paceOf(e.person), em.walkSpeed(w, WALK_SPEED), false, floorY);
  if (e.goTo) e.goResult = goResult(r, r.y, e.goTo);
  em.after(e, w, r, dt);
  if (w.entering && Math.hypot(r.x - w.x, r.z - w.z) < INSIDE) dropBody(head, e);
};
rt.clock = 1;
const realNow = performance.now; performance.now = () => 0;
for (let t = 0; t < MAX_SETUP_SECONDS && !workers.every(e => e.mob && rt.actors.byPerson.get(e.person.id) && rt.actors.pits.states.get(e.person.id)); t += TICK) {
  av.acts.tick(TICK); av.bodies.frame(TICK); rt.work?.update(TICK);
  for (const e of head.entries) tickPerson(e, TICK);
  rt.actors.update(TICK); sim.update(TICK); drops.age(TICK);
  rt.clock += TICK / DAY_SECONDS;
}
performance.now = realNow;
assert.ok(workers.every(e => rt.actors.pits.states.get(e.person.id)), "both workers have a body, an actor and a state");

const pits = rt.actors.pits, claimed = rt.actors.trades.claimed, [first, second] = workers, stateOf = e => pits.states.get(e.person.id);
pits.handLogs(first, LOGS_SHORT);
const treeOfFirst = stateOf(first).handTree;
pits.handLogs(second, LOGS_SHORT);
const treeOfSecond = stateOf(second).handTree;
console.log(`town ${TOWN}: ${first.person.job} goes to ${treeOfFirst}, ${second.person.job} to ${treeOfSecond}; claimed: ${JSON.stringify([...claimed])}`);
assert.ok(treeOfFirst && treeOfSecond, "L1 both were sent to a tree");
assert.notEqual(treeOfSecond, treeOfFirst, "L1 the second worker is sent to another tree than the first");
assert.ok(claimed.has(treeOfFirst) && claimed.has(treeOfSecond), "L1 both trees are claimed in the shared set");

try { pits.handLogs(first, LOGS_SHORT); } catch (error) { if (!(error instanceof ActorRefusal) || !/no place to stand/.test(error.message)) throw error; } // L3 the SAME crate asked again (another worker of his lot, or his own next errand): the nearest tree is his own claimed one, so he is sent to the next (old code: the same tree). The next tree may be one nobody can stand at: that refusal (in words) is expected here and the tree was chosen all the same
const treeAgain = stateOf(first).handTree;
assert.notEqual(treeAgain, treeOfFirst, "L3 a second search from the same crate does not choose the tree already claimed");
claimed.delete(treeAgain); stateOf(first).handTree = treeOfFirst; // the test's own extra search is undone

pits.finish(first, stateOf(first), "the errand failed on the way");
assert.ok(!claimed.has(treeOfFirst) && claimed.has(treeOfSecond), "L2 the first one's errand ended: his tree is free, the second's stays claimed");
console.log("logclaim ok");
process.exit(0);

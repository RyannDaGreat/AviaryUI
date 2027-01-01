// A miner works his days UNDER THE EMERGENT DAY (the page's default: the day layer carries his work task and ends it by its own rules) on the page's real light, with a crate that is already full of rubble.
// M1 the day rule is on (not switched off like frontier_minework and frontier_pitwork do); M2 no stretch of his work ends "dark" while his pack holds a torch (day/emergent.js holdsLight; before: why "dark" at 60 s of the day);
// M3 he hangs torches and digs at least MIN_BREAKS_PER_WORK_SECOND a work second (before: 28 and 9 breaks a day); M4 a full crate does not idle him: his rubble is set as blocks on the heap (pitdig.js heapSteps, spoilheap.js), the heap stands on the lot's heap ground;
// M5 no logs in his crate and nobody to buy from (this harness has no market): he breaks logs of a tree by hand and makes his picks (farm/handlogs.js). Not approved by the owner: the thresholds.
// JOB=quarrier runs the same day for the quarrier (M3 by the same rate;M4: every day sets rubble on the heap; the heap once skipped columns of tall grass, left holes, and the body stood in one walled in: 0 breaks for two days). SEED=<n> seeds every random roll of the process (Math.random is replaced here only); DAYS=<n>. The day record prints hunger, meals and seconds per kind.
// Run: node tests/frontier_minedaily.mjs  (TOWN=<id> picks the town; minutes: the sim is run to the demo year)
import assert from "node:assert/strict";
import {blocks} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {Sim} from "../src/game/sim.js";
import {Actor} from "../src/game/actor/actor.js";
import {DropList} from "../src/game/droplist.js";
import {newStack, inventoryOver} from "../src/game/inventory.js";
import {dropsOfBlock} from "../src/game/blockwork.js";
import {makeHeadTown, spawnBody, dropBody, WALK_SPEED, paceOf, DAY_SECONDS} from "../src/game/frontier/match/headtown.js";
import {newDay} from "../src/game/frontier/match/embody.js";
import {goIntent, goResult} from "../src/game/frontier/world/bodies.js";
import {standNeeds} from "../src/game/frontier/world/life.js";
import {storeCell} from "../src/game/frontier/world/stores.js";
import {PIT_JOBS} from "../src/game/frontier/world/pitdig.js";
import {giveFixture} from "./pit_fixture.mjs";
const TOWN = Number(process.env.TOWN ?? 4), DAYS = Number(process.env.DAYS ?? 3), TICK = 0.25, INSIDE = 0.5, JOB = process.env.JOB ?? "miner";
/** Breaks a day the day must give him (the quarrier 40: he sets each of his stones on the heap too and makes his own pick when it breaks; days with a pick made by hand run 55 to 94): the first days of the dark stop gave 28 and 9, the traced days with a torch 130 to 139. Invented threshold, not approved by the owner. */
/** Breaks per second of work (the day's own "work" seconds): measured on town 4 SEED=1 with the rubble pick: miner 0.35 to 0.46, quarrier 0.42 to 0.50 (a break takes the pick's time plus the walk to the next block). The floor sits under both; not approved by the owner. Before (a floor of 60 breaks a day) the work leg's length drifting with the world failed the miner at 57. */
const MIN_BREAKS_PER_WORK_SECOND = 0.25;
/** Rubble the crate starts with: 27 slots of full stacks, so no more fits. */
const FULL_CRATE = 27 * 64;
/** Blocks round the lot's heap ground counted as the heap's (the heap spills over free ground). */
const HEAP_MARGIN = 10;
/** Blocks above the ground the heap count looks (the pyramid of 17 by 17 grows 8 high in the first 1,785 blocks; the heap only grows taller). */
const HEAP_HEIGHT = 24;
/** More rubble than a pack holds (inventory.js add returns what did not fit): fills every free slot. */
const PACK_FILL = 100000;
/** Rubble taken out of the filled pack again: room for a bit more than one stack, so he digs a few blocks before the pack is full and he heaps (a pack full to the brim would make the whole 3 days heaping 2000 blocks). */
const PACK_ROOM = 70;

assert.notEqual(globalThis.__frontierEmergent, "off", "M1 this test runs the emergent day");
/**
 * Pure function. A seeded random generator (mulberry32): the same seed gives the same list of numbers from 0 up to (not including) 1.
 * @param {number} seed @returns {() => number}
 * @example seededRandom(1)() === seededRandom(1)() // true
 */
const seededRandom = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const roll = seededRandom(Number(process.env.SEED ?? 1));
Math.random = roll; // this test process only: sim.js (leaf decay, growth timers), builders.js (rng) and droplist.js read Math.random and take no generator, so the run could not be repeated without it
const crafted = {}, realBegin = Actor.prototype.begin;
Actor.prototype.begin = function (job) { if (job.recipe?.out) crafted[job.recipe.out] = (crafted[job.recipe.out] ?? 0) + 1; return realBegin.call(this, job); };
globalThis.__frontierActors = [JOB];
const head = makeHeadTown({simId: "v8", townId: TOWN, work: true, doorsOpen: true}), {rt, av, world} = head, em = av.emergent;
assert.equal(em.enabled, true, "M1 the emergent day is on");
rt.actors.enable(true, [JOB]);
rt.work.pits.syncPits(); rt.live.setWorks(rt.work.pits.items());
const sim = new Sim(world, {onBreak() {}, sound() {}, quench() {}, landed() {}}), drops = new DropList(), containers = new Map();
const brokeLog = [];
rt.actors.realm = {world, sim, drops, containers, hooks: {broke(def) { brokeLog.push(def.key); }}, bodies: () => rt.g.mobs.list.map(m => m.body), rng: roll};
const realSpawn = drops.spawn; drops.spawn = function (stack, p, v = [(roll() - 0.5) * 2, 2.5 + roll(), (roll() - 0.5) * 2], tag = null) { return realSpawn.call(this, stack, p, v, tag); }; // droplist.js spawn scatters a drop with Math.random and takes no generator, so the test gives it its own velocity (the same default, seeded)
const settle = () => { for (const d of drops.list) { const b = d.body; let y = Math.floor(b.y); while (y > 0 && world.getBlock(Math.floor(b.x), y - 1, Math.floor(b.z)) <= 0) y--; b.y = Math.min(b.y, y + 0.25); } };
const [miner] = head.entries.filter(e => e.person.job === JOB);
assert.ok(miner, "the town has a miner");
const crate = (() => { const c = storeCell(miner.places.workLot, JOB); containers.set(`${c.x},${c.y},${c.z}`, Array(27).fill(null)); return inventoryOver(containers.get(`${c.x},${c.y},${c.z}`)); })();

/** Command. One tick of the person's body under the day layer, as the page does (embody.js): the day's intent, the body step, then the day sees what the body did. */
function tickPerson(e, dt) {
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
}

crate.add(ITEM.rubble, FULL_CRATE);
assert.equal(crate.canFit(ITEM.rubble, 1), false, "the crate starts full of rubble");
rt.clock = 1;
let packFilled = false;
const lot = miner.places.workLot;
assert.ok(lot.heap, "M4 the lot has heap ground");
const [x0, z0, x1, z1] = lot.heap;
/** Query. The rubble blocks standing on or over the lot's heap ground (and HEAP_MARGIN round it, the heap spills over free ground). @returns {number} */
const heapRubble = () => {
  let n = 0;
  for (let x = x0 - HEAP_MARGIN; x <= x1 + HEAP_MARGIN; x++) for (let z = z0 - HEAP_MARGIN; z <= z1 + HEAP_MARGIN; z++) for (let y = rt.ground.heightAt(x, z) + 1; y <= rt.ground.heightAt(x, z) + HEAP_HEIGHT; y++) if (blocks[world.getBlock(x, y, z)].key === "rubble") n++;
  return n;
};
const perDay = [], darkStops = [], hungAtStart = () => rt.actors.pits.states.get(miner.person.id)?.hungTotal ?? 0;
let brokenBefore = 0, hungBefore = 0, heapBefore = heapRubble(), idleTicks = 0;
const end = rt.clock + DAYS, realNow = performance.now; performance.now = () => 0;
while (rt.clock < end - 1e-9) {
  const dayBefore = Math.floor(rt.clock + 1e-9);
  av.acts.tick(TICK); av.bodies.frame(TICK); rt.work?.update(TICK);
  for (const e of head.entries) tickPerson(e, TICK);
  if (!packFilled && miner.mob) { const actor = rt.actors.actorOfPerson(miner, []), pack = actor.inv; giveFixture(actor, JOB, "this test is about the day with a full crate, not about where his first pick and torches come from"); pack.add(ITEM.rubble, PACK_FILL); pack.remove("rubble", PACK_ROOM); packFilled = true; } // the pack full of rubble but for a little room, like the crate: the rubble he digs on has nowhere to go but the heap
  rt.actors.update(TICK); sim.update(TICK); drops.age(TICK); settle();
  if (!rt.actors.pits.states.get(miner.person.id)?.errand && rt.actors.pits.mayBegin(miner, rt.timeOfDay())) idleTicks++; // on the job's duty, shown, and with no errand under way
  rt.clock += TICK / DAY_SECONDS;
  if (Math.floor(rt.clock + 1e-9) > dayBefore && perDay.length < DAYS) { // the day turned
    const heapNow = heapRubble();
    const mine = em.outcomes.filter(o => o.id === miner.person.id).at(-1); // the day's record (run.js): bar at the start, meals eaten, seconds per kind of the day
    perDay.push({breaks: brokeLog.length - brokenBefore, heap: heapNow - heapBefore, idleSeconds: idleTicks * TICK, hungerStart: mine?.barStart?.hunger, hungerEnd: miner.bar?.hunger, meals: mine?.eaten?.length, skippedMeals: mine?.skippedMeals?.map(s => s.why), seconds: mine?.seconds, ...(PIT_JOBS[JOB].ore ? {hung: hungAtStart() - hungBefore} : {})}); brokenBefore = brokeLog.length; hungBefore = hungAtStart(); heapBefore = heapNow; idleTicks = 0;
    darkStops.push(...(miner.day?.outcome?.stretches ?? []).filter(s => s.why === "dark"));
    newDay(head);
  }
}
performance.now = realNow;
console.log(`miner ${miner.person.id} town ${TOWN} (emergent day, real light, crate full): per day ${JSON.stringify(perDay)}, crafts ${JSON.stringify(crafted)}`);

assert.deepEqual(darkStops, [], "M2 no work stretch ended dark while he held torches");
if (PIT_JOBS[JOB].ore) assert.ok(perDay[0].hung > 0, `M3 he hung torches on the first day (${perDay[0].hung})`);
for (const [i, d] of perDay.entries()) assert.ok(d.seconds.work > 0 && d.breaks / d.seconds.work >= MIN_BREAKS_PER_WORK_SECOND, `M3 day ${i}: ${d.breaks} breaks in ${d.seconds.work.toFixed(0)} s of work = ${(d.breaks / d.seconds.work).toFixed(2)} a work second (at least ${MIN_BREAKS_PER_WORK_SECOND}: he digs whenever he works with a pick and a light; the length of the work leg drifts with the world, the rate does not)`);
for (const [i, d] of perDay.entries()) assert.ok(d.heap > 0, `M4 day ${i}: rubble was set on the heap (${d.heap} blocks): a full crate and a full pack leave no other place`);
assert.ok(crafted.rubble_pickaxe > 0 || brokeLog.includes("oak_log"), "M5 with no logs and no seller he broke logs by hand or made a pick from them");
console.log("4 ok");

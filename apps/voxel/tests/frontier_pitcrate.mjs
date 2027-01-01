// A pit worker's crate at his lot's store cell (pitdig.js PitErrands.begin, crateladder.js). Two cases, both from the real page (it threw "nothing at 761,41,319 is not a container" inside ActorWork.startNext and stopped every villager's errand):
// C1 the column is not loaded (world.getBlock answers -1 at the store cell): he WAITS with words ("waits for the ground to load") and tries again, no throw; when the ground loads he goes on and puts his stone in the crate.
// C2 the ground is there and no crate stands at the store cell: he makes one by the ladder (planks from logs by hand, the crate made by hand, set at the store cell; no one gives him anything) and then digs and delivers into it.
// Both fail on the old code: C1 and C2 threw "is not a container" at the first delivery; the old code had no crate rung.
// Run: node tests/frontier_pitcrate.mjs   (minutes)  env: TOWN=4 JOB=quarrier SEED=1
import assert from "node:assert/strict";
import {blocks, ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {houseCrateCell} from "../src/game/frontier/world/crateladder.js";
import {Sim} from "../src/game/sim.js";
import {DropList} from "../src/game/droplist.js";
import {inventoryOver, newStack} from "../src/game/inventory.js";
import {makeHeadTown, spawnBody, dropBody, WALK_SPEED, paceOf, DAY_SECONDS} from "../src/game/frontier/match/headtown.js";
import {goIntent, goResult} from "../src/game/frontier/world/bodies.js";
import {standNeeds} from "../src/game/frontier/world/life.js";
import {storeCell} from "../src/game/frontier/world/stores.js";
import {giveFixture} from "./pit_fixture.mjs";
import {TORCHES} from "../src/game/frontier/world/pitdig.js";

const JOBS = (process.env.JOB ?? "quarrier,miner").split(","); // both pit trades: the same begin
let JOB = JOBS[0];
const TOWN = Number(process.env.TOWN ?? 4), TICK = 0.25, INSIDE = 0.5, SEED = Number(process.env.SEED ?? 1);
/** Game days each case runs at most (measured: see the printed times; not approved by the owner). */
const MAX_DAYS = 2;
/** Game seconds the ground stays unloaded in C1 (a page's column loads when the player's streaming reaches it: a minute or two). */
const UNLOADED_SECONDS = 300;
/** Rubble in his pack at the start of C1: he has something to deliver, so the old code reached `slotsAt(chest)` at once. */
const CARRIED_RUBBLE = 5;
/**
 * Pure function. A seeded random generator (mulberry32).
 * @param {number} seed @returns {() => number}
 * @example seededRandom(1)() === seededRandom(1)() // true
 */
const seededRandom = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const roll = seededRandom(SEED);
Math.random = roll; // this test process only
globalThis.__frontierActors = [JOB];

/**
 * Command. Runs one case on a fresh town: `setup(head, miner, chest, world, containers)` prepares it, then ticks the day until `done()` or MAX_DAYS. Returns what the test reads.
 * @returns {Promise<{head, worker, chest, world, containers, ticksRun: number, secondsRun: number}>}
 */
function runCase({setup, done, hooks = {}}) {
  const head = makeHeadTown({simId: "v8", townId: TOWN, work: true, doorsOpen: true}), {rt, av, world} = head, em = av.emergent;
  rt.actors.enable(true, [JOB]);
  rt.work.pits.syncPits(); rt.live.setWorks(rt.work.pits.items());
  const sim = new Sim(world, {onBreak() {}, sound() {}, quench() {}, landed() {}}), drops = new DropList(), containers = new Map();
  rt.actors.realm = {world, sim, drops, containers, hooks: {broke() {}}, bodies: () => rt.g.mobs.list.map(m => m.body), rng: roll};
  const [worker] = head.entries.filter(e => e.person.job === JOB), chest = storeCell(worker.places.workLot, JOB);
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
  setup({head, worker, chest, world, containers, rt});
  rt.clock = 1;
  const end = rt.clock + MAX_DAYS, realNow = performance.now; performance.now = () => 0;
  let ticks = 0, fixtured = false;
  while (rt.clock < end - 1e-9 && !done({head, worker, chest, world, containers, rt})) {
    av.acts.tick(TICK); av.bodies.frame(TICK); rt.work?.update(TICK);
    for (const e of head.entries) tickPerson(e, TICK);
    if (!fixtured && worker.mob) { (hooks.fixture ?? giveFixture)(rt.actors.actorOfPerson(worker, []), JOB, "this test is about the crate, not about where his first pick and torches come from"); hooks.afterFixture?.({rt, worker}); fixtured = true; }
    rt.actors.update(TICK); sim.update(TICK); drops.age(TICK);
    ticks++; hooks.tick?.({ticks, rt, world, chest, worker, containers});
    rt.clock += TICK / DAY_SECONDS;
  }
  performance.now = realNow;
  return {head, worker, chest, world, containers, rt, ticksRun: ticks, secondsRun: ticks * TICK};
}
const isCrate = (world, c) => !!blocks[world.getBlock(c.x, c.y, c.z)]?.container;
const reasonsOf = r => r.rt.actors.pits.record.filter(x => x.why).map(x => x.why);

for (const job of JOBS) {
JOB = job; globalThis.__frontierActors = [JOB]; console.log(`--- ${JOB}`);
// C1: the column is not loaded for UNLOADED_SECONDS.
{
  let realGet, key, unloaded = true, ticksUnloaded = 0, threw = null;
  const c1 = runCase({
    setup: ({world, chest, containers}) => { key = `${chest.x},${chest.y},${chest.z}`; containers.set(key, Array(27).fill(null)); realGet = world.getBlock.bind(world); world.getBlock = (x, y, z) => (unloaded && `${x},${y},${z}` === key ? -1 : realGet(x, y, z)); },
    hooks: {afterFixture: ({rt, worker}) => rt.actors.actorOfPerson(worker, []).inv.add(ITEM.rubble, CARRIED_RUBBLE), tick: ({ticks}) => { if (unloaded && ticks * TICK >= UNLOADED_SECONDS) unloaded = false; if (unloaded) ticksUnloaded++; }},
    done: ({rt, worker, containers}) => !unloaded && inventoryOver(containers.get(key)).count("rubble") > 0,
  });
  const waits = reasonsOf(c1).filter(w => /waits for the ground to load/.test(w));
  console.log(`C1 unloaded ${ticksUnloaded * TICK} s: ${waits.length} refusals in words ("${waits[0]}"); rubble in the crate afterwards: ${inventoryOver(c1.containers.get(key)).count("rubble")} after ${c1.secondsRun} s`);
  const told = c1.rt.events.filter(ev => /ground/.test(ev.text ?? ""));
  console.log(`C1 town log: ${JSON.stringify(told.map(ev => ev.text))}`);
  assert.equal(told.filter(ev => /waits for the ground/.test(ev.text)).length, 1, "C1 the wait is told in the town log once at its start");
  assert.equal(told.filter(ev => /ground loaded after/.test(ev.text)).length, 1, "C1 and once at its end, with the seconds waited");
  assert.ok(waits.length > 0, "C1 while the column is not loaded he refuses in words (waits for the ground to load), no throw");
  assert.ok(inventoryOver(c1.containers.get(key)).count("rubble") > 0, "C1 once the ground loads he goes on and puts his stone in the crate");
}

// C2: the ground is loaded and no crate stands at the store cell.
{
  const c2 = runCase({
    setup: ({world, chest}) => { world.setBlock(chest.x, chest.y, chest.z, 0); },
    done: ({world, chest, rt}) => isCrate(world, chest),
  });
  const had = isCrate(c2.world, c2.chest);
  const states = c2.rt.actors.pits.record.filter(r => r.log.some(l => /crate/.test(l.label ?? l)));
  console.log(`C2 crate set at the store cell: ${had} after ${(c2.secondsRun / DAY_SECONDS * 24).toFixed(1)} game hours; errands about the crate: ${states.length}; refusals: ${JSON.stringify([...new Set(reasonsOf(c2))].slice(0, 4))}`);
  assert.ok(had, "C2 with no crate at the store cell he made one by the ladder and set it there");
  assert.ok(!reasonsOf(c2).some(w => /is not a container/.test(w)), "C2 no 'is not a container' fault");
}

// C3 (the pick ladder, pitdig.js pickToMake / woodPickChain): a worker with NO pick and no rubble (his crate holds none) makes a WOODEN pickaxe (the player's recipe: 3 planks + 2 sticks at the bench; logs by hand here, no market in this rig),
// digs stone with it, and makes the RUBBLE pickaxe from that rubble. On the page six miners of Dunfell had no pick for days: the barehanded rung was refused ("its drop would fall where nobody can stand to take it") and they dug nothing.
// A miner is given torches only (named fixture: the torch chain needs 9 logs and is not this case's subject). Fails on the old code: no wooden rung, P1 never holds.
// Main's ruling (not approved by the owner): the bare hands come FIRST when a block exists that they can break and whose drop can be picked up (pitdig.js handBlock, the check the dig makes); only when none does, the wooden pick.
// The variants: hands = the rig's own ground has such a block (no wooden pick is made: P1 is "none"); wood = the page's dead end, handBlock answers null (stubbed: the rig has no sealed cavity); house = as wood, and his HOUSE crate (standing) holds the planks and sticks of the pick:
// he takes them there (the house-crate-standing case of toolladder.js) and breaks no log by hand.
const PICK_VARIANTS = ["hands", "wood", "house"], HOUSE_PLANKS = 16, HOUSE_STICKS = 4; // a FIXTURE stock: more than the wooden pickaxe (items.js: 3 planks + 2 sticks) and a workbench (the rig's lot may have none by the crate) take, so no log is needed
for (const variant of PICK_VARIANTS) {
  const seen = {wood: null, rubble: null, rubblePick: null, byHand: false};
  let key;
  const hoursNow = rt => (rt.clock - 1) * 24;
  const c3 = runCase({
    setup: ({chest, containers, rt, worker, world}) => {
      key = `${chest.x},${chest.y},${chest.z}`; containers.set(key, Array(27).fill(null));
      if (variant !== "hands") rt.actors.pits.handBlock = () => null; // the page's dead end: no hand block (reachableFace refused every face: "its drop would fall where nobody can stand to take it")
      if (variant === "house") {
        const house = houseCrateCell(worker.places.homeLot), slots = Array(27).fill(null);
        slots[0] = newStack(ITEM.oak_planks, HOUSE_PLANKS); slots[1] = newStack(ITEM.stick, HOUSE_STICKS);
        world.setBlock(house.x, house.y, house.z, ID.crate); containers.set(`${house.x},${house.y},${house.z}`, slots);
      }
    },
    hooks: {
      fixture: (actor, job) => { if (job === "miner") { actor.inv.add(ITEM.torch, TORCHES); console.log(`FIXTURE miner: ${TORCHES} torch, no pick (this case is about the pick ladder, not the torches)`); } },
      tick: ({rt, worker, containers}) => {
        const actor = rt.actors.byPerson.get(worker.person.id);
        if (!actor) return;
        if (seen.wood === null && rt.actors.pits.states.get(worker.person.id)?.byHand) seen.byHand = true; // logs broken by hand BEFORE the wooden pick exists (the rubble pick's own handle logs come later and are not the house crate's)
        if (actor.count("wood_pickaxe") > 0 && seen.wood === null) seen.wood = hoursNow(rt);
        if (seen.wood !== null && seen.rubble === null && actor.count("rubble") + inventoryOver(containers.get(key)).count("rubble") > 0) seen.rubble = hoursNow(rt);
        if (actor.count("rubble_pickaxe") > 0 && seen.rubblePick === null) seen.rubblePick = hoursNow(rt);
      },
    },
    done: () => seen.rubblePick !== null,
  });
  console.log(`C3 ${variant} ${JOB}: wood pick at ${seen.wood?.toFixed(1)} h, first rubble at ${seen.rubble?.toFixed(1)} h, rubble pick at ${seen.rubblePick?.toFixed(1)} h (game hours from the start); logs by hand: ${seen.byHand}; refusals: ${JSON.stringify([...new Set(reasonsOf(c3))].slice(0, 3))}`);
  if (variant === "hands") {
    assert.equal(seen.wood, null, "C3 hands: with a block his hands can break he makes no wooden pickaxe");
    assert.ok(seen.rubblePick !== null, "C3 hands: he broke stone by hand and made the rubble pickaxe from that rubble");
  } else {
    assert.ok(seen.wood !== null, `C3 ${variant} P1 with no pick, no rubble and no block his hands can break he made a wooden pickaxe`);
    assert.ok(seen.rubble !== null, `C3 ${variant} P2 and dug stone with it: rubble in his pack or crate`);
    assert.ok(seen.rubblePick !== null, `C3 ${variant} P3 and made the rubble pickaxe from that rubble`);
  }
  if (variant === "house") assert.ok(!seen.byHand, "C3 house: the planks and sticks were in his standing house crate: he took them there and broke no log");
}
}
console.log("pitcrate ok");
process.exit(0);

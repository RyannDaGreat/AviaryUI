// A woodcutter's crate at his lot's store cell (tradeerrands.js WoodErrands.begin, crateladder.js crateGuard). The real page (?demo=frontier&sim=v9&real=1&scripted=1) threw "nothing at 800,41,303 is not a container": the log chest cell of the woodcutters' lot was air; the fault guard kept the others running but the woodcutters (Otto Stone, Yara Yarrow) could not work.
// Same rule as frontier_pitcrate (the pit trades):
// W1 the ground is loaded and no crate stands at the store cell: he makes one by the ladder (logs bought or broken by hand, planks, the crate by hand, set at the store cell), no fault is counted.
// W2 the column is not loaded (world.getBlock answers -1 at the store cell) for UNLOADED_SECONDS: he WAITS in words, told once at its start and once at its end in the town log, the card keeps the words; no fault.
// Both fail on the old code with the page's error (faultCount > 0, cause "... is not a container").
// The page's build: createDemoSim("v9", seed, undefined, demoSettingsOf("v9", "?real=1")), year 100, the town by rule (the most populous of the plan: makeNearTown's default), the actor layer on (farming), the page's rt.nearMarks (runNearDays marks).
// Run: FARMING=1 node tests/frontier_woodcrate.mjs   (minutes: a year-100 sim per case)   env: SEED=frontier-6 DAYS=2
import assert from "node:assert/strict";
import {blocks} from "../src/game/blocks.js";
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {createDemoSim, demoSettingsOf} from "../src/game/frontier/world/demosim.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {nearWorkers} from "../src/game/frontier/match/nearwork.js";
import {storeCell} from "../src/game/frontier/world/stores.js";

if (process.env.FARMING !== "1") throw new Error("this test needs the actor layer's world: run with FARMING=1");
const SEED = process.env.SEED ?? "frontier-6", DAYS = Number(process.env.DAYS ?? 2), JOB = "woodcutter";
/** Game seconds the ground stays unloaded in W2 (a page's column loads when the player's streaming reaches it: a minute or two). */
const UNLOADED_SECONDS = 300;
/** Seconds of a tick of the near run (frontier_pagebuy's). */
const TICK_S = 0.25;
let seed = 12345; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; // seeded: leaf drops are chance (this test process only)

/**
 * Command (makes a year-100 sim: some minutes). The page's near town of the plan's most populous town, with the woodcutters' store cell and the woodcutters.
 * @returns {Promise<{head: object, rt: object, chest: {x: number, y: number, z: number}, cutters: Array}>}
 */
async function pageTown() {
  Object.assign(ID.v9, NEAR_SWITCHES); ID.market.on = 1; ID.market.stores = 1;
  const sim = createDemoSim("v9", SEED, undefined, demoSettingsOf("v9", "?real=1"));
  Object.assign(ID.v9, NEAR_SWITCHES);
  sim.step(DEMO.years * sim.snapshot().daysPerYear);
  const head = await makeNearTown({seed: SEED, sim, farming: true, errands: [JOB]}), cutters = head.entries.filter(e => e.person.job === JOB);
  assert.ok(cutters.length > 0, "the town has a woodcutter");
  // The page's rt.nearMarks (match/nearwork.js), made as frontier_bakerwork does: the woodcutters are marked near in the sim at once. runNearDays' own marks sync crashed on this seed in the pack desk (a dead owner's bread: "the person's own store holds less than that"), a fault that is not the woodcutter's.
  const marked = nearWorkers(head, [JOB]).map(e => e.person.id);
  for (const person of marked) head.sim.command({kind: "near_work", person, on: true});
  head.rt.nearMarks = {work: new Set(marked), eat: new Set(), day: -1};
  const chest = storeCell(cutters[0].places.workLot, JOB);
  console.log(`town ${head.town.id}: ${cutters.length} woodcutters, log chest cell ${chest.x},${chest.y},${chest.z}`);
  return {head, rt: head.rt, chest, cutters};
}
const isCrate = (world, c) => !!blocks[world.getBlock(c.x, c.y, c.z)]?.container;
const faultsOf = rt => [...rt.actors.faults];

{ // W1: no crate at the store cell
  const {head, rt, chest} = await pageTown(), world = rt.g.world;
  world.setBlock(chest.x, chest.y, chest.z, 0);
  let crateAt = null; const clock0 = rt.clock;
  await runNearDays(head, DAYS, {tick: TICK_S, overlap: true, onTick: () => { if (crateAt === null && isCrate(world, chest)) crateAt = (rt.clock - clock0) * 24; }});
  console.log(`W1 crate set after ${crateAt?.toFixed(1)} game hours; faultCount ${rt.actors.faultCount}: ${JSON.stringify(faultsOf(rt))}; trade record: ${JSON.stringify(rt.actors.trades.record.filter(r => /crate/.test(r.what)).map(r => [r.what, r.why]))}`);
  assert.equal(rt.actors.faultCount, 0, `W1 no fault (the page's: "is not a container"): ${JSON.stringify(faultsOf(rt))}`);
  assert.ok(crateAt !== null, "W1 with no crate at the store cell the woodcutter made one by the ladder and set it there");
}

{ // W2: the column is not loaded for a while
  const {head, rt, chest} = await pageTown(), world = rt.g.world, key = `${chest.x},${chest.y},${chest.z}`, realGet = world.getBlock.bind(world);
  let unloaded = true, ticks = 0;
  world.getBlock = (x, y, z) => (unloaded && `${x},${y},${z}` === key ? -1 : realGet(x, y, z));
  await runNearDays(head, DAYS, {tick: TICK_S, overlap: true, onTick: () => { if (unloaded && ++ticks * TICK_S >= UNLOADED_SECONDS) unloaded = false; }});
  const told = rt.events.filter(ev => /ground/.test(ev.text ?? "")), waits = rt.actors.trades.record.filter(r => r.why && /waits for the ground to load/.test(r.why));
  console.log(`W2 faultCount ${rt.actors.faultCount}: ${JSON.stringify(faultsOf(rt))}; waits ${waits.length}; town log: ${JSON.stringify(told.map(ev => ev.text))}`);
  assert.equal(rt.actors.faultCount, 0, `W2 no fault: ${JSON.stringify(faultsOf(rt))}`);
  assert.ok(waits.length > 0, "W2 while the column is not loaded he refuses in words (waits for the ground to load)");
  assert.ok(told.filter(ev => /waits for the ground/.test(ev.text)).length >= 1, "W2 the wait is told in the town log at its start");
  assert.ok(told.filter(ev => /ground loaded after/.test(ev.text)).length >= 1, "W2 and at its end, with the seconds waited");
  const perCutter = new Map(); for (const ev of told) { const k = `${ev.actors}|${/waits/.test(ev.text) ? "start" : "end"}`; perCutter.set(k, (perCutter.get(k) ?? 0) + 1); }
  assert.ok([...perCutter.values()].every(n => n === 1), `W2 each woodcutter's wait is told once at its start and once at its end: ${JSON.stringify([...perCutter])}`);
}
console.log("woodcrate ok");
process.exit(0);

// The crates of the farmer, the hunter and the baker (fieldwork.js, huntrun.js, bakerwork.js, toolladder.js) on the page's build. The woodcutter and the pit workers have the rule (crateladder.js crateGuard, frontier_woodcrate / frontier_pitcrate); these trades assumed a container at a cell and threw "nothing at X is not a container" from slotsAt / putJob / takeJob.
// The ONE rule: an unloaded column (getBlock -1) is a wait in words (town log once at the start, once at the end; the card keeps the words); no container at the cell is a crate made by the crate ladder and set there; never a throw per frame, never a silent skip.
// T1 the ground is loaded and the work crate of each trade is air (farmer: the field's door crate; hunter: his post crate; baker: his house crate), plus the farmer's house crate: no fault, no "is not a container" in the words, and each work crate stands again at the end.
// T2 the columns of the same cells are not loaded for UNLOADED_SECONDS: no fault, no "is not a container", the wait is told in the town log once at its start and once at its end per villager.
// The page's build: createDemoSim("v9", seed, undefined, demoSettingsOf("v9", "?real=1")), year 100, the page's near town (makeNearTown's default: the most populous of the plan; printed), the actor layer on, rt.nearMarks as frontier_woodcrate sets it.
// Run: FARMING=1 node tests/frontier_tradecrates.mjs   (minutes: a year-100 sim per case)   env: SEED=frontier-6 DAYS=2 CASES=T1,T2
import assert from "node:assert/strict";
import {blocks} from "../src/game/blocks.js";
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {createDemoSim, demoSettingsOf} from "../src/game/frontier/world/demosim.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {nearWorkers} from "../src/game/frontier/match/nearwork.js";
import {housePlaces} from "../src/game/frontier/world/places.js";

if (process.env.FARMING !== "1") throw new Error("this test needs the actor layer's world: run with FARMING=1");
const SEED = process.env.SEED ?? "frontier-6", DAYS = Number(process.env.DAYS ?? 2), CASES = (process.env.CASES ?? "T1,T2").split(",");
const NEAR_JOBS = ["baker"]; // the hunter is not here: the page's plan (seed frontier-6, year 100, every town) has no workplace:hunter, fletcher or bowyer lot, so huntrun.js has no post and starts no errand there (frontier_huntcrate.mjs tests his crates on the hunt rig)
/** Game seconds the ground stays unloaded in T2 (a page's column loads when the player's streaming reaches it: a minute or two). */
const UNLOADED_SECONDS = 300;
/** Seconds of a tick of the near run (frontier_pagebuy's). */
const TICK_S = 0.25;
const NOT_A_CONTAINER = /is not a container/;
let seed = 12345; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; // seeded: leaf drops are chance (this test process only)

const cellOf = p => ({x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z)});
const isCrate = (world, c) => !!blocks[world.getBlock(c.x, c.y, c.z)]?.container;

/**
 * Command (makes a year-100 sim: some minutes). The page's near town and one villager of each trade with the cells of his crates.
 * @returns {Promise<{head: object, rt: object, who: {farmer: object, hunter: object, baker: object}}>} who.<trade> = {e, work: crate cell of his work, house: his house crate cell}
 */
async function pageTown() {
  Object.assign(ID.v9, NEAR_SWITCHES); ID.market.on = 1; ID.market.stores = 1;
  const sim = createDemoSim("v9", SEED, undefined, demoSettingsOf("v9", "?real=1"));
  Object.assign(ID.v9, NEAR_SWITCHES);
  sim.step(DEMO.years * sim.snapshot().daysPerYear);
  const head = await makeNearTown({seed: SEED, sim, farming: true}), rt = head.rt;
  const marked = nearWorkers(head, NEAR_JOBS).map(e => e.person.id);
  for (const person of marked) head.sim.command({kind: "near_work", person, on: true});
  rt.nearMarks = {work: new Set(marked), eat: new Set(), day: -1};
  const by = (job, ok = () => true) => head.entries.find(e => e.person.job === job && ok(e));
  const farmer = by("farmer", e => rt.fieldwork.farms(e)), baker = by("baker", e => marked.includes(e.person.id));
  for (const [job, e] of Object.entries({farmer, baker})) assert.ok(e, `the town ${head.town.id} has a ${job} worked by his body`);
  const house = e => cellOf(housePlaces(e.places.homeLot).tool);
  const who = {
    farmer: {e: farmer, work: rt.fieldwork.fieldOf(farmer.places.workLot).crate, house: house(farmer)},
    baker: {e: baker, work: house(baker), house: house(baker)},
  };
  console.log(`town ${head.town.id}: ` + Object.entries(who).map(([job, w]) => `${job} ${w.e.person.name} work crate ${w.work.x},${w.work.y},${w.work.z} house crate ${w.house.x},${w.house.y},${w.house.z}`).join("; "));
  return {head, rt, who};
}

/** Query. Every word the three trades said and every fault, as one list of strings. */
const wordsOf = rt => [
  ...rt.fieldwork.words.map(w => `field: ${w.text}`), ...rt.actors.hunts.record.filter(r => r.why).map(r => `hunt: ${r.why}`),
  ...rt.bakers.said, ...rt.events.map(ev => ev.text ?? ""), ...[...rt.actors.faults].map(f => `fault: ${f}`),
];
const told = (rt, re) => rt.events.filter(ev => re.test(ev.text ?? ""));

if (CASES.includes("T1")) { // the work crates are air
  const {head, rt, who} = await pageTown(), world = rt.g.world;
  for (const w of Object.values(who)) world.setBlock(w.work.x, w.work.y, w.work.z, 0);
  world.setBlock(who.farmer.house.x, who.farmer.house.y, who.farmer.house.z, 0);
  await runNearDays(head, DAYS, {tick: TICK_S, overlap: true, marks: true}); // marks: the page's sync marks every household with a body near_eat (the manual marks above are work only; since 5c8d84de3 a body unmarked near_eat waits before it stores, so no shopper ever stowed and the farmer never got his logs)
  const bad = wordsOf(rt).filter(t => NOT_A_CONTAINER.test(t));
  const standing = Object.fromEntries(Object.entries(who).map(([job, w]) => [job, isCrate(world, w.work)]));
  console.log(`T1 faultCount ${rt.actors.faultCount}: ${JSON.stringify([...rt.actors.faults])}; "not a container" said ${bad.length}: ${JSON.stringify([...new Set(bad)])}; work crates standing again: ${JSON.stringify(standing)}`);
  assert.equal(rt.actors.faultCount, 0, `T1 no fault: ${JSON.stringify([...rt.actors.faults])}`);
  assert.deepEqual([...new Set(bad)], [], "T1 nobody is stopped by 'is not a container'");
  assert.ok(standing.farmer, "T1 the farmer made his field's crate again by the ladder and set it at its cell");
  // The baker's crate is his household's, at his house: no errand of his makes it (draw, bake and stow are day duties that walk him; an errand would fight their walk). OPEN, said to main. What is asserted for him: no fault and no "is not a container" (above).
}

if (CASES.includes("T2")) { // the columns are not loaded for a while
  const {head, rt, who} = await pageTown(), world = rt.g.world, realGet = world.getBlock.bind(world);
  const keys = new Set(Object.values(who).flatMap(w => [w.work, w.house]).map(c => `${c.x},${c.y},${c.z}`));
  let unloaded = true, ticks = 0;
  world.getBlock = (x, y, z) => (unloaded && keys.has(`${x},${y},${z}`) ? -1 : realGet(x, y, z));
  await runNearDays(head, DAYS, {tick: TICK_S, overlap: true, marks: true, onTick: () => { if (unloaded && ++ticks * TICK_S >= UNLOADED_SECONDS) unloaded = false; }});
  const bad = wordsOf(rt).filter(t => NOT_A_CONTAINER.test(t)), starts = told(rt, /waits for the ground/), ends = told(rt, /ground loaded after/);
  console.log(`T2 faultCount ${rt.actors.faultCount}: ${JSON.stringify([...rt.actors.faults])}; "not a container" said ${bad.length}: ${JSON.stringify([...new Set(bad)])}; ground waits told ${starts.length} starts, ${ends.length} ends: ${JSON.stringify(starts.map(ev => ev.text))}`);
  assert.equal(rt.actors.faultCount, 0, `T2 no fault: ${JSON.stringify([...rt.actors.faults])}`);
  assert.deepEqual([...new Set(bad)], [], "T2 nobody is stopped by 'is not a container'");
  assert.ok(starts.length >= 1 && ends.length >= 1, "T2 the wait is told in the town log at its start and at its end");
  const per = new Map(); for (const ev of [...starts, ...ends]) { const k = `${ev.actors}|${/waits/.test(ev.text) ? "start" : "end"}`; per.set(k, (per.get(k) ?? 0) + 1); }
  assert.ok([...per.values()].every(n => n === 1), `T2 each villager's wait is told once at its start and once at its end: ${JSON.stringify([...per])}`);
}
console.log("tradecrates ok");
process.exit(0);

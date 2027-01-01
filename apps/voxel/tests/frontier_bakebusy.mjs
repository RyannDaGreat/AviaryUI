// A baker whose hands are busy when his baking duty starts waits for the act to end (need14; found in a RIG run: "Elsa Penn could not bake: is busy (eat)" killed the run).
// PREDICTED (fixed): with a 120 s act begun on his actor when the duty starts (he is still walking to the kiln), nothing throws, the act ends, and he bakes (one pack_make of bread). WRONG: BakeDesk.update throws "could not bake: is busy (wait)" (the old code).
// The switch kilnFire is OFF (the old instant bakery is where bake() lives). FIXTURE: 600 wheat granted, each baker plans a full day, as tests/frontier_bakeroven_town.mjs.
// Run: node tests/frontier_bakebusy.mjs   (some minutes: a year-100 sim)  TOWN_INDEX=n picks the n-th town with a baker.
import assert from "node:assert/strict";
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {nearWorkers} from "../src/game/frontier/match/nearwork.js";
import {createDemoSim, demoSettingsOf, setBodySettings} from "../src/game/frontier/world/demosim.js";
import {WORK_FROM, RETIRED_AGE} from "../src/game/frontier/world/schedule.js";
import {ID as V9} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {stationsNear} from "../src/game/blockwork.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";

const SEED = "frontier-6", TICK_S = 0.25, LATENCY_S = 2, GRANT_WHEAT = 600, BUSY_SECONDS = 120 /* longer than his walk to the kiln: invented */, MAX_DAYS = 0.6, STEP_DAYS = 0.02;
const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
Object.assign(V9, NEAR_SWITCHES); V9.market.on = 1; V9.market.stores = 1;
const sim = createDemoSim("v9", SEED, undefined, settings);
Object.assign(V9, NEAR_SWITCHES, {tabs: settings.tabs, tabHouse: settings.tabs, wantsHeld: settings.tabs});
sim.step(DEMO.years * sim.snapshot().daysPerYear);
const TOWN = sim.snapshot().towns.filter(t => t.alive !== false && sim.people(t.id).some(p => p.job === "baker" && p.age >= WORK_FROM && p.age < RETIRED_AGE)).map(t => t.id)[Number(process.env.TOWN_INDEX ?? 1)];
const head = await makeNearTown({seed: SEED, townId: TOWN, sim, farming: true, simLatency: LATENCY_S, switches: {kilnFire: 0}}), {rt} = head;
const bakers = nearWorkers(head, ["baker"]), ids = bakers.map(b => b.person.id);
for (const id of ids) await head.sim.command({kind: "founding_grant", person: id, good: "grain", qty: GRANT_WHEAT}); // FIXTURE
for (const person of ids) head.sim.command({kind: "near_work", person, on: true});
rt.nearMarks = {work: new Set(ids), eat: new Set(), day: -1};
rt.bakers.planOf = () => ({soldDays: [0, 0, 0], household: 1, unsold: 0, wanted: 99}); // FIXTURE: a full day

const busied = new Set(), cmd0 = head.commandLog.length;
const onTick = () => { for (const e of bakers) { // FIXTURE: the first tick of his duty, his hands are in an act (a stand-in for a meal)
  const id = e.person.id, actor = e.mob?.body && rt.actors.actorOfPerson(e);
  if (actor?.job?.verb === "wait") { actor.update(TICK_S); continue; } // FIXTURE: nothing else steps a job begun outside an errand
  if (!actor || busied.has(id) || actor.job || !e.day || currentOf(e.day)?.duty !== "bake" || stationsNear(actor.getBlock, actor.feet).has("kiln")) continue; // begun on the way to the kiln, long enough to outlast the walk: the first look that finds him at the kiln finds his hands busy
  busied.add(id); actor.begin({verb: "wait", seconds: BUSY_SECONDS, finish: () => ({})});
} };
for (let d = 0; d < MAX_DAYS && !rt.bakes.said.length; d += STEP_DAYS) await runNearDays(head, STEP_DAYS, {tick: TICK_S, overlap: true, marks: true, onTick});
console.log(`  busied ${busied.size} bakers; baked ${JSON.stringify([...rt.bakes.baked])}; said ${JSON.stringify(rt.bakes.said)}`);
assert.ok(busied.size > 0, "a baker's duty came and his hands were made busy");
assert.ok(rt.bakes.said.some(s => / baked \d+ bread /.test(s)), "he baked after the act");
const bread = head.commandLog.slice(cmd0).filter(r => r.cmd.kind === "pack_make" && (r.cmd.out === "bread" || r.cmd.outGood === "bread"));
assert.ok(bread.length > 0, "the bread is booked (pack_make)");
assert.equal(rt.bakes.failed.size, 0, "no bake failed");
console.log("ok a baker with busy hands waits and then bakes");
process.exit(0);

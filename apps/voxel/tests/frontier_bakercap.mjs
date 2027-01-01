// The over-buy cap (need9 L1, main's ruling 12-31, not approved by the owner): a baker who plans N loaves wants at most 3 x N - wheat held, and bakes at most N loaves. Before: on a rig a baker who planned 25 loaves also bought 291 wheat on a tab
// (the sim's month-of-inputs want) and baked every loaf his wheat makes: 107 loaves in one day.
// P0 the pure rules (capInputLines, bakeCap). R1 Ashglade page build (?real=1, hunger 1 before the years, year 100, marks, farming), one day, one baker rigged to plan 25 loaves:
//   the wheat he buys (stall_deal / tab_sale, good grain, buyer = him) is at most 75, the loaves he bakes (pack_make bread) are at most 25.
// Run: node tests/frontier_bakercap.mjs   (some minutes: makes a year-100 sim)
import assert from "node:assert/strict";
import * as bakerwork from "../src/game/frontier/world/bakerwork.js";
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {createDemoSim, demoSettingsOf, setBodySettings} from "../src/game/frontier/world/demosim.js";
import {WORK_FROM, RETIRED_AGE} from "../src/game/frontier/world/schedule.js";
import {nearMarksOf} from "../src/game/frontier/match/nearwork.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";

const SEED = "frontier-6", TICK_S = 0.25, DAYS = 1, PLANNED = 25, WHEAT_PER_LOAF = 3;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

const P0 = () => { // run LAST so that on the old code R1 shows the numbers first
  const {capInputLines} = bakerwork;
  assert.equal(typeof capInputLines, "function", "bakerwork.js has no capInputLines");
  const wants = [{good: "grain", units: 291, bid: 2.4, kind: "input"}, {good: "plank", units: 2, bid: 3, kind: "upkeep"}];
  assert.deepEqual(capInputLines(wants, {wanted: 25, held: 0, wheatPerLoaf: 3}), [{good: "grain", units: 75, bid: 2.4, kind: "input"}, wants[1]]);
  assert.equal(capInputLines(wants, {wanted: 25, held: 30, wheatPerLoaf: 3})[0].units, 45);
  assert.equal(capInputLines(wants, {wanted: 25, held: 99, wheatPerLoaf: 3})[0].units, 0, "holding more than the plan: wants none");
  assert.equal(capInputLines(wants, {wanted: 0, held: 0, wheatPerLoaf: 3})[0].units, 0, "plans none: wants no wheat");
  assert.equal(capInputLines([{good: "grain", units: 10, bid: 1, kind: "input"}], {wanted: 25, held: 0, wheatPerLoaf: 3})[0].units, 10, "a smaller want stays");
  assert.equal(capInputLines(wants, {wanted: 25, held: 0, wheatPerLoaf: 3}) !== wants, true);
};

const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
Object.assign(ID.v9, NEAR_SWITCHES); ID.market.on = 1; ID.market.stores = 1;
const sim = createDemoSim("v9", SEED, undefined, settings);
Object.assign(ID.v9, NEAR_SWITCHES, {tabs: settings.tabs, tabHouse: settings.tabs, wantsHeld: settings.tabs});
sim.step(DEMO.years * sim.snapshot().daysPerYear);
const TOWN = sim.snapshot().towns.filter(t => t.alive !== false && sim.people(t.id).some(p => p.job === "baker" && p.age >= WORK_FROM && p.age < RETIRED_AGE)).map(t => t.id)[0];
const head = await makeNearTown({seed: SEED, townId: TOWN, sim, farming: true}), {rt} = head, marks = nearMarksOf(rt);
const bakers = () => [...rt.avatars.entries.values()].filter(e => e.person.job === "baker" && e.person.age >= WORK_FROM && e.person.age < RETIRED_AGE);
const rigged = bakers().map(e => ({id: e.person.id, name: e.person.name, listed: e.person.lists?.find(l => l.good === "grain")?.units ?? 0})).sort((a, b) => b.listed - a.listed)[0]; // the baker who lists the most wheat
const realPlan = rt.bakers.planOf.bind(rt.bakers);
rt.bakers.planOf = e => (e.person.id === rigged.id ? {soldDays: [0, 0, 0], household: 1, unsold: 0, wanted: PLANNED} : realPlan(e)); // THE RIG: that one baker plans a full day
await runNearDays(head, DAYS, {tick: TICK_S, marks: true});

await test("R1 the rigged baker buys at most 3 x 25 wheat and bakes at most 25 loaves", () => {
  const log = head.commandLog, deal = r => (r.cmd.kind === "tab_sale" ? r.cmd.deal : r.cmd);
  const bought = log.filter(r => ["tab_sale", "stall_deal"].includes(r.cmd.kind) && deal(r).buyer === rigged.id && deal(r).good === "grain").reduce((s, r) => s + deal(r).units, 0);
  const baked = log.filter(r => r.cmd.kind === "pack_make" && r.cmd.person === rigged.id && r.cmd.out === "bread").reduce((s, r) => s + r.cmd.qty, 0);
  console.log(`  baker ${rigged.name} (${rigged.id}): wheat bought ${bought}, loaves baked ${baked}; pack_make bread qtys ${JSON.stringify(log.filter(r => r.cmd.kind === "pack_make" && r.cmd.person === rigged.id && r.cmd.out === "bread").map(r => r.cmd.qty))}; said ${JSON.stringify(rt.bakes.said)}`);
  assert.ok(bought <= PLANNED * WHEAT_PER_LOAF, `bought ${bought} wheat for a plan of ${PLANNED} loaves`);
  assert.ok(baked <= PLANNED, `baked ${baked} loaves for a plan of ${PLANNED}`);
  assert.ok(baked >= 1, "he baked nothing: the rig did not exercise the cap");
});
await test("P0 capInputLines", P0);
console.log(`${passed} passed`);
process.exit(0);

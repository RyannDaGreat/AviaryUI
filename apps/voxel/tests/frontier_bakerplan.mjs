// The baker's plan (bread1, main's rulings D1, D4, D5 of 12-31, not approved by the owner). Page conditions, NOTHING given by hand (no founding_grant: the old bakerdraw/bakerwork rigs granted wheat, and a rig that passes where the page fails is itself the defect).
// P0 the pure rules (loavesWanted, drawFor with a plan, drawWords). P1 Ashglade (the lowest town id with a working-age baker) on the page's build (?real=1, hunger 1 before the years, year 100, marks, actors), one game day:
//   D4 every marked baker's own person view asks for wheat (kind "input"), not only his household head (before: only Ida, the head of her own house, had the line; the other two bakers' heads had it);
//   D5 a baker with loaves unsold on his stall plans none: his duty words say so ("has N loaves unsold: bakes none today") and no wheat is drawn for a plan of none;
//   D1 the town log never says a baker "bakes N loaves" on no wheat: every morning line is one of the true forms of drawWords.
// Run: node tests/frontier_bakerplan.mjs   (some minutes: makes a year-100 sim)
import assert from "node:assert/strict";
import {loavesWanted, drawFor, drawWords, SALES_WINDOW_DAYS} from "../src/game/frontier/world/bakerwork.js";
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {createDemoSim, demoSettingsOf, setBodySettings} from "../src/game/frontier/world/demosim.js";
import {WORK_FROM, RETIRED_AGE} from "../src/game/frontier/world/schedule.js";
import {nearMarksOf} from "../src/game/frontier/match/nearwork.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";

const SEED = "frontier-6", TICK_S = 0.25, DAYS = 1;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const PACK = {workSeconds: 100.8, secondsPerLoaf: 4, slots: 36, wheatStack: 64, loafStack: 64, coinSlots: 3, held: 0};

await test("P0 the pure rules", () => {
  assert.equal(loavesWanted({soldDays: [2, 3, 1], windowDays: 3, household: 2, unsold: 0}), 4);
  assert.equal(loavesWanted({soldDays: [2, 3, 1], windowDays: 3, household: 2, unsold: 916}), 0, "916 loaves unsold: nothing to bake");
  assert.equal(loavesWanted({soldDays: [], windowDays: 3, household: 2, unsold: 1}), 1);
  assert.equal(SALES_WINDOW_DAYS, 3);
  assert.deepEqual(drawFor({...PACK, wanted: 99}), {wheat: 75, loaves: 25, limit: "kiln"});
  assert.deepEqual(drawFor({...PACK, wanted: 4}), {wheat: 12, loaves: 4, limit: "demand"});
  assert.deepEqual(drawFor({...PACK, wanted: 0}), {wheat: 0, loaves: 0, limit: "demand"});
  assert.match(drawWords({name: "Ida", plan: {wheat: 0, loaves: 0, limit: "demand"}, got: 0, held: 0, soldDays: [1, 0, 0], unsold: 916, listedWheat: 0}), /Ida bakes none today: 916 loaves unsold/);
  assert.match(drawWords({name: "Ida", plan: {wheat: 30, loaves: 10, limit: "demand"}, got: 0, held: 0, soldDays: [0, 0, 0], unsold: 0, listedWheat: 6539}), /took no wheat.*6539 wheat is listed on his own stall.*bakes none of the 10/);
  assert.doesNotMatch(drawWords({name: "Ida", plan: {wheat: 30, loaves: 10, limit: "demand"}, got: 0, held: 0, soldDays: [0, 0, 0], unsold: 0, listedWheat: 0}), /to bake 10 loaves/);
});

const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
Object.assign(ID.v9, NEAR_SWITCHES); ID.market.on = 1; ID.market.stores = 1;
const sim = createDemoSim("v9", SEED, undefined, settings);
Object.assign(ID.v9, NEAR_SWITCHES, {tabs: settings.tabs, tabHouse: settings.tabs, wantsHeld: settings.tabs});
sim.step(DEMO.years * sim.snapshot().daysPerYear);
const TOWN = sim.snapshot().towns.filter(t => t.alive !== false && sim.people(t.id).some(p => p.job === "baker" && p.age >= WORK_FROM && p.age < RETIRED_AGE)).map(t => t.id)[0];
const head = await makeNearTown({seed: SEED, townId: TOWN, sim, farming: true}), {rt} = head, marks = nearMarksOf(rt);
const bakers = () => [...rt.avatars.entries.values()].filter(e => e.person.job === "baker" && e.person.age >= WORK_FROM && e.person.age < RETIRED_AGE);
const start = bakers().map(e => ({id: e.person.id, name: e.person.name, grain: e.person.wantsGoods?.find(x => x.good === "grain" && x.kind === "input"), unsold: e.person.lists?.find(l => l.good === "bread")?.units ?? 0}));
const withWheat = bakers().map(e => ({id: e.person.id, listed: e.person.lists?.find(l => l.good === "grain")?.units ?? 0})).sort((a, b) => b.listed - a.listed)[0]; // by rule: the baker who lists the most wheat of his own
const realPlan = rt.bakers.planOf.bind(rt.bakers);
rt.bakers.planOf = e => (e.person.id === withWheat.id ? {soldDays: [0, 0, 0], household: 1, unsold: 0, wanted: 25} : realPlan(e)); // THE RIG for D3 only: that one baker plans a full day (25 loaves); the others keep the page's plan (none)
const duties = new Map(); // the words of the draw duty at the first look, when each baker owes it
const onTick = () => { for (const e of bakers()) { const w = !duties.has(e.person.id) && marks.work.has(e.person.id) && e.mob?.body && rt.bakers.duty().wants(e); if (w) duties.set(e.person.id, w.doing); } };
await runNearDays(head, DAYS, {tick: TICK_S, marks: true, onTick});
console.log(`town ${head.town.name} id ${TOWN}; bakers ${JSON.stringify(start)}; duty words ${JSON.stringify([...duties])}; said ${JSON.stringify(rt.bakers.said)}`);

await test("D4 every baker's own view asks for wheat (kind input)", () => {
  assert.ok(start.length >= 2, "the town has bakers");
  for (const b of start) assert.ok(b.grain && b.grain.units > 0, `${b.name} (${b.id}) has no wheat line in his own wantsGoods: the want sits on his household head`);
});

await test("D5 a baker with loaves unsold plans none and his card says so", () => {
  const stocked = start.filter(b => b.unsold > 0 && b.id !== withWheat.id);
  assert.ok(stocked.length >= 1, "the rig town has a baker with loaves unsold (the page's Ashglade: 916 to 4712)");
  for (const b of stocked) assert.match(duties.get(b.id) ?? "", new RegExp(`has ${b.unsold} loaves unsold: bakes none today`), `${b.name}'s card words`);
});

await test("D1 the morning's words are true: no 'bakes N loaves' on no wheat", () => {
  assert.ok(rt.bakers.said.length >= 1, "a baker looked in his crate");
  for (const s of rt.bakers.said.filter(s => !/own loaves/.test(s))) { // the morning's lines (the take of own loaves is D2's)
    assert.doesNotMatch(s, /took 0 wheat/, s);
    assert.match(s, /bakes none today|took no wheat|took \d+ wheat from the crate/, s);
  }
});

await test("D2 a baker with loaves on his own stall takes his own and buys no bread on a tab", () => {
  const log = head.commandLog, ids = start.map(b => b.id);
  const takes = log.filter(r => r.cmd.kind === "stall_take" && ids.includes(r.cmd.person) && r.cmd.good === "bread");
  const buys = log.filter(r => r.cmd.kind === "tab_sale" && ids.includes(r.cmd.deal.buyer) && r.cmd.deal.good === "bread");
  console.log(`  stall_take by bakers ${JSON.stringify(takes.map(r => [r.cmd.person, r.cmd.qty]))}; bread bought by a baker on a tab ${buys.length}; said ${JSON.stringify(rt.bakers.said.filter(s => /own loaves/.test(s)))}`);
  assert.ok(takes.length >= 1, "no baker took a loaf of his own off his stall");
  assert.equal(buys.length, 0, "a baker bought bread on a tab while his own loaves lay on his stall");
  assert.equal(rt.stalls.failed.size + rt.shop.failed.size + rt.bakers.failed.size, 0, "no desk failed");
});
await test("D3 a baker who plans loaves and lists wheat of his own takes it back, draws it and bakes", () => {
  const log = head.commandLog, id = withWheat.id, mine = kind => log.filter(r => r.cmd.kind === kind && r.cmd.person === id);
  const back = mine("take_back").filter(r => r.cmd.good === "grain"), baked = mine("pack_make").filter(r => r.cmd.out === "bread");
  console.log(`  baker ${id} lists ${withWheat.listed} wheat; take_back ${JSON.stringify(back.map(r => r.cmd.qty))}; loaves baked ${baked.reduce((s, r) => s + r.cmd.qty, 0)}; said ${JSON.stringify(rt.bakers.said.filter(s => /wheat/.test(s)))}`);
  assert.ok(withWheat.listed > 0, "the rig town has a baker who lists wheat");
  assert.ok(back.length >= 1, "he never took his listed wheat back");
  assert.ok(baked.length >= 1, "he took the wheat and baked no loaf");
});
console.log(`${passed} passed`);
process.exit(0);

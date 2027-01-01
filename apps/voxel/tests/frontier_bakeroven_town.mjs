// Switch kilnFire, need13 job 1: the town's bakery has its OWN oven and work crate (invented, not approved by the owner). No fixture swaps a block: the page's build paints them.
// PREDICTED (switch on): the baker's workshop has an oven block where the kiln block is, and a crate stands at his work lot (stores.js chestOf). With no logs in his pack, his work crate or his house crate his card says
// "has no wood for the oven", he does not fire (no bread by magic) and he is sent to buy wood (a shop errand). When logs are put in his work crate he takes them from it, fires the oven and the bread is booked (one pack_make).
// PREDICTED (switch off, SWITCH=off): no oven block and no work crate on the baker's lot; the instant bakery as before. WRONG: a baker with no oven (kiln block only), a firing with no logs, bread with no firing.
// Run: node tests/frontier_bakeroven_town.mjs   (some minutes: a year-100 sim)  SWITCH=off for the BEFORE.
import assert from "node:assert/strict";
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {nearWorkers} from "../src/game/frontier/match/nearwork.js";
import {createDemoSim, demoSettingsOf, setBodySettings} from "../src/game/frontier/world/demosim.js";
import {WORK_FROM, RETIRED_AGE} from "../src/game/frontier/world/schedule.js";
import {ID as V9} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {lotCells} from "../src/game/frontier/world/homekiln.js";
import {storeCell} from "../src/game/frontier/world/stores.js";
import {houseCrateCell, stockAt} from "../src/game/frontier/world/crateladder.js";
import {kilnFire, firingSeconds, loadCap, KILN_FIRE} from "../src/game/actor/kilnfire.js";
import {KILN_SPECS} from "../src/game/actor/kilnheat.js";
import {withPlace} from "../src/game/actor/carry.js";
import {ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";

const SWITCH_ON = process.env.SWITCH !== "off";
const SEED = "frontier-6", TICK_S = 0.25, LATENCY_S = 2, GRANT_WHEAT = 600, CRATE_LOGS = 6, NO_WOOD_DAYS = 0.08, FIRE_DAYS = 0.5, FIRE_STEP_DAYS = 0.02;

const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
Object.assign(V9, NEAR_SWITCHES); V9.market.on = 1; V9.market.stores = 1;
const sim = createDemoSim("v9", SEED, undefined, settings);
Object.assign(V9, NEAR_SWITCHES, {tabs: settings.tabs, tabHouse: settings.tabs, wantsHeld: settings.tabs});
sim.step(DEMO.years * sim.snapshot().daysPerYear);
const TOWN = sim.snapshot().towns.filter(t => t.alive !== false && sim.people(t.id).some(p => p.job === "baker" && p.age >= WORK_FROM && p.age < RETIRED_AGE)).map(t => t.id)[Number(process.env.TOWN_INDEX ?? 0)]; // TOWN_INDEX: which town with a baker (the first one has a farmer who crashes on a shared house crate's plank at day 0.17 on master: frontier_bakeroven is red there too)
console.log(`  town ${TOWN}`);
const head = await makeNearTown({seed: SEED, townId: TOWN, sim, farming: true, simLatency: LATENCY_S, switches: {kilnFire: SWITCH_ON ? 1 : 0}}), {rt} = head, DS = rt.g.ages.daySeconds;
assert.equal(kilnFire.enabled, SWITCH_ON, "the switch kilnFire is as asked");
const bakers = nearWorkers(head, ["baker"]), ids = bakers.map(b => b.person.id), get = (c) => rt.g.world.getBlock(c.x, c.y, c.z);
const blockIds = e => lotCells(e.places.workLot, 0).map(([x, z]) => get({x, z, y: rt.ground.heightAt(x, z) + 1}));
const cratesOf = e => ({work: storeCell(e.places.workLot, "baker"), house: houseCrateCell(e.places.homeLot)});

for (const e of bakers) {
  const have = blockIds(e), {work} = cratesOf(e);
  console.log(`  ${e.person.name}: workshop has oven ${have.includes(ID.oven)} kiln ${have.includes(ID.kiln)}; work crate cell ${JSON.stringify(work)}`);
  if (!SWITCH_ON) { assert.ok(!have.includes(ID.oven), "switch off: no oven on the lot"); assert.equal(work, null, "switch off: no work crate"); continue; }
  assert.ok(have.includes(ID.oven) && !have.includes(ID.kiln), "the baker's workshop has an oven where the kiln block was");
  assert.deepEqual(rt.bakes.ovenCellOf(e) !== null, true, "ovenCellOf finds it");
  assert.ok(work && ID.crate === get(work), `a crate stands at his work crate cell (block ${get(work)})`);
}
if (!SWITCH_ON) { console.log("ok switch off: no oven, no work crate (the BEFORE)"); process.exit(0); }

for (const id of ids) await head.sim.command({kind: "founding_grant", person: id, good: "grain", qty: GRANT_WHEAT}); // FIXTURE: the baker lists his wheat for sale, so none is free to draw
for (const person of ids) head.sim.command({kind: "near_work", person, on: true});
rt.nearMarks = {work: new Set(ids), eat: new Set(), day: -1};
rt.bakers.planOf = () => ({soldDays: [0, 0, 0], household: 1, unsold: 0, wanted: 99}); // FIXTURE: each plans a full day

const notes = new Map(ids.map(id => [id, []])), stamps = new Map(), onTick = () => { for (const id of ids) { const said = rt.avatars.notes?.get(id); if (said && notes.get(id).at(-1) !== said) { notes.get(id).push(said); if (!stamps.has(`${id} ${said}`)) stamps.set(`${id} ${said}`, rt.clock * DS); } } }; // stamps: the game second a card line was first said
const logsAt = e => { const a = rt.actors.actorOfPerson(e), {work, house} = cratesOf(e); return {pack: a.count("#log"), work: stockAt(a, work, "#log"), house: stockAt(a, house, "#log")}; };
const cmd0 = head.commandLog.length;
await runNearDays(head, NO_WOOD_DAYS, {tick: TICK_S, overlap: true, marks: true, onTick});
const woodless = bakers.filter(e => { const l = logsAt(e); return l.pack + l.work + l.house === 0; });
console.log(`  after ${NO_WOOD_DAYS} day: logs ${JSON.stringify(bakers.map(e => logsAt(e)))}; firings ${rt.bakes.firedLoaves.length}; notes ${JSON.stringify([...notes])}`);
assert.ok(woodless.length > 0, "some baker has no logs anywhere (else this phase says nothing)");
for (const e of woodless) {
  assert.ok(notes.get(e.person.id).includes("has no wood for the oven"), `${e.person.name}: the card says he has no wood for the oven`);
  assert.ok(rt.shop.errandOf(e.person.id)?.good === "wood", `${e.person.name} is sent to buy wood`);
}
assert.equal(rt.bakes.firedLoaves.filter(f => woodless.some(e => e.person.id === f.id) && f.loaves > 0).length, 0, "no firing without logs");
console.log("ok no logs: the card says so, a wood errand starts, nothing is fired");

const e = woodless[0], id = e.person.id, actor = rt.actors.actorOfPerson(e), {work} = cratesOf(e);
for (const o of woodless) rt.shop.cancelErrand(o.person.id); // FIXTURE: the wood arrives by the work crate, not by a stall sale
withPlace([actor.inv], "work", () => actor.inv.add(ITEM.oak_log, CRATE_LOGS)); // FIXTURE: logs in his pack (a drop picked up: booked from work), put in his work crate by the actor's own put verb (booked to his store): a stand-in for a woodcutter's delivery
const body = actor.body, home = [body.x, body.y, body.z];
[body.x, body.y, body.z] = [work.x + 0.5, work.y, work.z + 1.5]; // FIXTURE: stands beside the crate for the put
actor.putJob(work, "#log", CRATE_LOGS).finish();
[body.x, body.y, body.z] = home;
assert.equal(actor.count("#log"), 0, "the logs are in the crate, not the pack");
process.on("uncaughtException", err => { const who = [...rt.avatars.entries.values()].find(x => x.person.id === 964); console.log(`DEBUG 964: ${who?.person.job} notes ${rt.avatars.notes?.get(964)} doing ${who?.mob?.doing} clock ${rt.clock}`); throw err; });
for (let d = 0; d < FIRE_DAYS && !rt.bakes.firedLoaves.some(f => f.id === id && f.bread > 0); d += FIRE_STEP_DAYS) await runNearDays(head, FIRE_STEP_DAYS, {tick: TICK_S, overlap: true, marks: true, onTick}); // stops at the first loaves
const fired = rt.bakes.firedLoaves.find(f => f.id === id && f.loaves > 0);
console.log(`  firings ${JSON.stringify(rt.bakes.firedLoaves)}; notes ${JSON.stringify(notes.get(id))}`);
assert.ok(fired && fired.bread > 0, "with logs in his work crate he fires and bakes bread");
assert.ok(notes.get(id).some(t => /takes \d+ logs from his work crate/.test(t)), "he took the logs out of his work crate by a real act");
const bread = head.commandLog.slice(cmd0).filter(r => r.cmd.kind === "pack_make" && r.cmd.person === id && (r.cmd.out === "bread" || r.cmd.outGood === "bread"));
assert.equal(bread.length, 1, "the batch is booked once (pack_make)");
assert.equal(rt.bakes.failed.size + rt.bakers.failed.size + rt.stalls.failed.size + rt.shop.failed.size, 0, "no desk failed");
console.log("ok the baker fires his own oven with logs from his work crate; bread booked");

// Job 1b: each loaf is shaped and set on the tray by a real act of KILN_FIRE.doughSeconds. Loading 100 takes 100 times as long as loading 1 (the old load was ONE act of 1 s whatever the batch).
const cap = loadCap(KILN_SPECS.oven);
console.log(`  hot window of the oven ${cap.hotSeconds} s: by heat at most ${cap.byHeat} loaves (hot window - bake - shut - tend) / ${KILN_FIRE.doughSeconds} s; the oven holds ${KILN_SPECS.oven.capacity}; a firing may load ${cap.loaves}`);
assert.deepEqual([cap.hotSeconds, cap.byHeat, cap.loaves], [240, 107, 100], "the hot window caps a firing");
assert.equal(firingSeconds(KILN_SPECS.oven, 100) - firingSeconds(KILN_SPECS.oven, 1), 99 * KILN_FIRE.doughSeconds, "100 loaves cost 99 more shaping acts than 1");
const batchN = Number(/loads (\d+) loaves/.exec(notes.get(id).find(t => /loads \d+ loaves/.test(t)))[1]);
const loadedAt = stamps.get(`${id} loads ${batchN} loaves`), shutAt = stamps.get(`${id} shuts the oven door`);
console.log(`  loading ${batchN} loaves took ${(shutAt - loadedAt).toFixed(1)} s (rule ${batchN * KILN_FIRE.doughSeconds} s)`);
assert.ok(shutAt - loadedAt >= batchN * KILN_FIRE.doughSeconds - 1, "loading a batch takes a shaping act per loaf, not one act");
console.log("ok loading takes doughSeconds a loaf; the hot window caps the firing");

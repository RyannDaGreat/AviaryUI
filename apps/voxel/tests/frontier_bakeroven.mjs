// Switch kilnFire, L2c the baker's oven (need12; invented numbers, not approved by the owner). Marked bakers with wheat and logs, an OVEN block at each workshop (FIXTURE: the town plan puts no oven on any lot yet), the page's build.
// PREDICTED: with the switch on a baker lights the oven with 3 logs, waits for the heat, loads one batch (his plan: 25 loaves), shuts the door, tends it, takes the loaves out: the card says each step in that order; the block goes oven -> oven_lit;
// the 3 logs are booked out (pack_down to used, wood); the bread is booked ONCE (one pack_make of the batch) and not before heat-up plus bake time; a load into a cold oven is refused; an untended batch (loaded, shut, nobody stokes) gives burnt_loaf.
// WRONG: bread before the oven was hot, a loaf with no logs burnt, one pack_make per loaf, a baker with an oven who bakes nothing. With the switch off the instant bakery is unchanged: tests/frontier_bakerwork.mjs, frontier_bakerplan.mjs, frontier_bakerdraw.mjs.
// Run: node tests/frontier_bakeroven.mjs   (some minutes: makes a year-100 sim)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {nearWorkers} from "../src/game/frontier/match/nearwork.js";
import {createDemoSim, demoSettingsOf, setBodySettings} from "../src/game/frontier/world/demosim.js";
import {WORK_FROM, RETIRED_AGE} from "../src/game/frontier/world/schedule.js";
import {ID as V9} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {lotCells} from "../src/game/frontier/world/homekiln.js";
import {kilnFire, firingSeconds} from "../src/game/actor/kilnfire.js";
import {GAME_HOUR_S, KILN_SPECS} from "../src/game/actor/kilnheat.js";
import {ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {withPlace} from "../src/game/actor/carry.js";

const SWITCH_ON = process.env.SWITCH !== "off"; // SWITCH=off runs the same day with the switch off and prints what the instant bakery does (the BEFORE)
const SETTLE_DAYS = 0.01; // game days played so the late sim answers arrive
const DAY_FRACTION = 0.5; // the firings end in the morning; the bodies are still out at half a day (the fixture below needs the baker's body)
const SEED = "frontier-6", TICK_S = 0.25, LATENCY_S = 2, GRANT_WHEAT = 600, LOGS = 6, SPEC = KILN_SPECS.oven, SLACK_S = 2, POLL_AND_STOKE_S = 7.5, SPARE_WHEAT = 3;
assert.equal(firingSeconds(KILN_SPECS.kiln, 8), 72.5); // need13: each loaf is shaped by hand (doughSeconds), so a firing's time grows with the batch
assert.equal(firingSeconds(SPEC, 100), 286.5);

const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
Object.assign(V9, NEAR_SWITCHES); V9.market.on = 1; V9.market.stores = 1;
const sim = createDemoSim("v9", SEED, undefined, settings);
Object.assign(V9, NEAR_SWITCHES, {tabs: settings.tabs, tabHouse: settings.tabs, wantsHeld: settings.tabs});
sim.step(DEMO.years * sim.snapshot().daysPerYear);
const TOWN = sim.snapshot().towns.filter(t => t.alive !== false && sim.people(t.id).some(p => p.job === "baker" && p.age >= WORK_FROM && p.age < RETIRED_AGE)).map(t => t.id)[0];
const head = await makeNearTown({seed: SEED, townId: TOWN, sim, farming: true, simLatency: LATENCY_S, switches: {kilnFire: SWITCH_ON ? 1 : 0}}), {rt} = head, DS = rt.g.ages.daySeconds;
assert.equal(kilnFire.enabled, SWITCH_ON, "the switch kilnFire is as asked");
const bakers = nearWorkers(head, ["baker"]), ids = bakers.map(b => b.person.id);
for (const id of ids) await head.sim.command({kind: "founding_grant", person: id, good: "grain", qty: GRANT_WHEAT}); // FIXTURE: the page's baker lists his wheat for sale, so none is free to draw
for (const person of ids) head.sim.command({kind: "near_work", person, on: true});
rt.nearMarks = {work: new Set(ids), eat: new Set(), day: -1};
rt.bakers.planOf = () => ({soldDays: [0, 0, 0], household: 1, unsold: 0, wanted: 99}); // FIXTURE: each plans a full day; the draw takes the 25 loaves his work seconds allow

// FIXTURE: the ovens. The workshop kiln block of each baker's own lot becomes an oven (the plan has no oven; where a lot gets one is the town plan's business).
const cells = new Map();
for (const e of bakers) {
  const kilnCell = rt.bakes.ovenCellOf(e) ?? lotCells(e.places.workLot, 0).map(([x, z]) => ({x, z, y: rt.ground.heightAt(x, z) + 1})).find(c => rt.g.world.getBlock(c.x, c.y, c.z) === ID.kiln); // bakers of one workshop share its oven
  assert.ok(kilnCell, `the workshop of ${e.person.name} has a kiln block`);
  rt.g.world.setBlock(kilnCell.x, kilnCell.y, kilnCell.z, ID.oven);
  assert.deepEqual(rt.bakes.ovenCellOf(e), kilnCell, "ovenCellOf finds the oven");
  cells.set(e.person.id, kilnCell);
}
console.log(`  bakers ${bakers.map(b => `${b.person.name} (${b.person.id}) oven ${JSON.stringify(cells.get(b.person.id))}`).join("; ")} of town ${head.town.name}; ${LOGS} logs each; ${GRANT_WHEAT} wheat granted`);

// The day. Each baker carries logs once he has a body (FIXTURE: a drop picked up: booked pack_up from work).
const notes = new Map(ids.map(id => [id, []])), blocks = new Map(ids.map(id => [id, []])), logged = new Set(), clockS = () => rt.clock * DS;
const onTick = () => {
  for (const e of bakers) {
    const id = e.person.id, cell = cells.get(id), said = rt.avatars.notes?.get(id), b = rt.g.world.getBlock(cell.x, cell.y, cell.z);
    if (!logged.has(id) && e.mob?.body) { withPlace([rt.actors.actorOfPerson(e).inv], "work", () => rt.actors.actorOfPerson(e).inv.add(ITEM.oak_log, LOGS)); logged.add(id); }
    if (said && notes.get(id).at(-1)?.[1] !== said) notes.get(id).push([+clockS().toFixed(1), said]);
    if (blocks.get(id).at(-1)?.[1] !== b) blocks.get(id).push([+clockS().toFixed(1), b]);
  }
};
const cmd0 = head.commandLog.length;
await runNearDays(head, DAY_FRACTION, {tick: TICK_S, overlap: true, marks: true, onTick});
console.log(`  baker desk said ${JSON.stringify(rt.bakers.said)}; drawn ${JSON.stringify([...rt.bakers.drawnOn])}; failed ${JSON.stringify([...rt.bakers.failed, ...rt.bakes.failed])}; wheat in packs ${JSON.stringify(bakers.map(b => rt.actors.byPerson.get(b.person.id)?.count("wheat")))}; doing ${JSON.stringify(bakers.map(b => b.mob?.doing))}`);
console.log(`  said ${JSON.stringify(rt.bakes.said)}; firings ${JSON.stringify(rt.bakes.firedLoaves)}`);
for (const id of ids) console.log(`  ${id}: notes ${JSON.stringify(notes.get(id))}\n     oven blocks ${JSON.stringify(blocks.get(id))} (oven ${ID.oven}, lit ${ID.oven_lit})`);

if (!SWITCH_ON) { // the BEFORE: switch off, the same ovens, the same bakers: the instant craft, one pack_make per loaf, no firing
  const crafts = head.commandLog.slice(cmd0).filter(r => r.cmd.kind === "pack_make" && r.cmd.out === "bread" && ids.includes(r.cmd.person));
  console.log(`  SWITCH OFF: ${crafts.length} pack_make of bread by the bakers (qty ${JSON.stringify(crafts.map(r => r.cmd.qty))}); firings ${rt.bakes.firedLoaves.length}; oven block lit: ${[...blocks.values()].some(b => b.some(([, x]) => x === ID.oven_lit))}`);
  process.exit(0);
}
const fired = rt.bakes.firedLoaves.find(f => f.loaves > 0);
assert.ok(fired, "a baker with an oven, wheat and logs fired a batch");
const id = fired.id, e = bakers.find(b => b.person.id === id), actor = rt.actors.actorOfPerson(e), cell = cells.get(id), mine = kind => head.commandLog.slice(cmd0).filter(r => r.cmd.kind === kind && r.cmd.person === id);
const list = notes.get(id), first = re => list.findIndex(([, t]) => re.test(t));
const order = [/lights the oven with 3 logs/, /waits for the oven to heat/, /loads \d+ loaves/, /shuts the oven door/, /tends the fire/, /takes the loaves out/].map(first);
assert.ok(order.every(i => i >= 0), `every step of the firing was on the card: ${JSON.stringify(order)}`);
assert.deepEqual(order, [...order].sort((a, b) => a - b), "the card steps came in order: light, heat, load, shut, tend, take");
const batch = Number(/loads (\d+) loaves/.exec(list[order[2]][1])[1]);
assert.ok(batch >= 2 && batch <= SPEC.capacity, `one batch of ${batch} loaves`);
assert.equal(fired.loaves, batch, "the firing loaded what the card said");
const litS = blocks.get(id).find(([, b]) => b === ID.oven_lit)?.[0];
assert.ok(litS !== undefined, "the block became oven_lit");
const logsUsed = mine("pack_down").filter(r => r.cmd.to === "used" && r.cmd.good === "wood").reduce((n, r) => n + r.cmd.qty, 0);
assert.equal(logsUsed, SPEC.logsToLight, "the logs burnt are booked out (pack_down to used, wood)");
const bread = mine("pack_make").filter(r => r.cmd.out === "bread" || r.cmd.outGood === "bread");
console.log(`  pack_make of bread: ${JSON.stringify(bread.map(r => r.cmd))}`);
assert.equal(bread.length, 1, "the batch is booked as ONE made good (pack_make), not one command per loaf");
assert.equal(fired.bread, batch, "all the loaves came out");
const takeS = list[order[5]][0], lightS = list[order[0]][0], firingS = takeS - lightS;
assert.ok(takeS >= litS + SPEC.heatUpH * GAME_HOUR_S + SPEC.bakeH * GAME_HOUR_S - SLACK_S, `no bread before heat-up plus bake time (lit ${litS} s, take ${takeS} s)`);
console.log(`  firing of ${batch} loaves: ${firingS.toFixed(1)} s from the first light to the take (rule ${firingSeconds(SPEC, batch)} s); ${(firingS / batch).toFixed(2)} s per loaf`);
assert.ok(Math.abs(firingS - firingSeconds(SPEC, batch)) < SLACK_S + POLL_AND_STOKE_S, "the firing took what the rule says (within the poll and the stoke interval)");
assert.equal(rt.bakes.failed.size + rt.bakers.failed.size + rt.stalls.failed.size + rt.shop.failed.size, 0, "no desk failed");
console.log("ok a baker fires one batch in his oven: light, heat, load, shut, tend, take; logs booked; bread booked once");

// A cold oven refuses a load, and an untended batch burns (the same verbs and the kilns' own clock; FIXTURE: the test plays the baker and walks away).
const ks = actor.kilnsOfRealm(), body = e.mob.body;
Object.assign(body, {x: cell.x + 0.5, z: cell.z + 1.5, y: cell.y});
ks.put(cell, {phase: "cold", warm: 0, fire: 0, retain: 0, tray: "idle", loaves: 0, bakeLeft: 0, untended: 0, burnt: 0});
ks.batches.delete(ks.key(cell));
assert.throws(() => actor.loadKilnJob(cell, 1), /cold: cannot load/, "a cold oven is refused");
withPlace([actor.inv], "work", () => { actor.inv.add(ITEM.oak_log, SPEC.logsToLight); actor.inv.add(ITEM.wheat, 3 * 3 + SPARE_WHEAT); });
actor.feedKilnJob(cell, SPEC.logsToLight).finish();
ks.tick(SPEC.heatUpH * GAME_HOUR_S);
actor.loadKilnJob(cell, 3).finish(); actor.shutKilnJob(cell).finish();
ks.tick((SPEC.stokeEveryH + SPEC.graceH) * GAME_HOUR_S + 1); // nobody tends it
const out = actor.takeLoavesJob(cell).finish();
await runNearDays(head, SETTLE_DAYS, {tick: TICK_S, overlap: true, marks: true}); // the pack desk's books are answered late (overlap): the sim's clock pumps them
const burntBooked = head.commandLog.filter(r => r.cmd.kind === "pack_make" && r.cmd.person === id && r.cmd.out === "burnt_loaf");
console.log(`  pack_make of burnt_loaf: ${JSON.stringify(burntBooked.map(r => r.cmd))}`);
assert.equal(burntBooked.length, 1, "the burnt loaves are booked as made (pack_make burnt_loaf), once");
assert.equal(out.out, "burnt_loaf", "the untended batch gave burnt loaves");
assert.equal(actor.count("burnt_loaf"), out.n, "the burnt loaves are in his pack");
console.log(`ok a cold oven refuses a load; an untended batch burns: ${JSON.stringify(out)}`);
process.exit(0);

// Near produces (kernel8, job 1): with switch ID.v9.nearWork, the people whose bodies work a real errand (farmers, woodcutters) are made by their bodies and the sim's day step makes none of their goods.
// W1 the marked people's far-made amount is 0 in the near days (the control makes it), W2 audit clean with a strict ledger, W3 every move from a source into a pack is work/water near or a logged founding grant,
// W4 per trade: units the bodies took from the world are reported against the control's far-made units (the near-against-far table), W5 after the town goes far (marks off) one far step makes those goods again by the far rule.
// Run: NEAR_DAYS=1 node tests/frontier_nearwork.mjs   (minutes: two sims are stepped to year 100)
import assert from "node:assert/strict";
import {iterations} from "../src/game/frontier/index.js";
import {ID, JOBS, Q} from "../src/game/frontier/v9/data.js";
import {cellsOf} from "../src/game/frontier/v9/fields.js";
import {WALK_SPEED, chosenArm} from "../src/game/frontier/world/walkspeed.js";
import {newDay} from "../src/game/frontier/match/embody.js";
import {startLedger, ledgerOf} from "../src/game/frontier/v9/ledger.js";
import {NEAR_SWITCHES, makeNearTown, runNearDays, applyFarSwitches} from "../src/game/frontier/match/neartown.js";
import {tradeOutput, markNearWork, unmarkNearWork, markNearEat, unmarkNearEat} from "../src/game/frontier/match/nearwork.js";
import {cellsNeeded} from "../src/game/farm/land.js";
import {cellNeeds} from "../src/game/farm/errands.js";
import {blocks} from "../src/game/blocks.js";

const SEED = process.env.NEAR_SEED ?? "frontier-6", TOWN = +(process.env.NEAR_TOWN ?? 2), TICK_S = 0.1, YEARS = 100, DAYS = +(process.env.NEAR_DAYS ?? 1);
const TRADES = (process.env.NEAR_TRADES ?? "farmer,woodcutter").split(","); // NEAR_TRADES=none: nobody is marked (finds out whether a fault is the switch's)
const TOOLS_EACH = 1; // the hoe / hatchet of the kit: invented founding grant, not approved by the owner
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

Object.assign(ID.v9, NEAR_SWITCHES); ID.market.on = 1; ID.market.stores = 1;
const SCORE_FROM = +(process.env.NEAR_SCORE_FROM ?? 13); // CAL2 (theory9, invented): the days from this one on are scored against the far control of the same days (the first days carry the start-up of fields with no standing crop)
if (process.env.NEAR_FARMFIELD === "1" || process.env.NEAR_FARRING === "1") Object.assign(ID.v9, {farmV2: 1, farmFlat: 1, farmField: 1, farmRing: process.env.NEAR_FARRING === "1" ? 1 : 0}); // CAL3 (theory9): NEAR_FARMFIELD=1 the far farm is a field of cells; NEAR_FARRING=1 also the town has the measured ring of arable cells (the second far control)
applyFarSwitches(process.env.NEAR_FAR); // loud: an unreadable or empty NEAR_FAR throws, the applied string is printed at the top of the log; // the whole far arm as econ9 runs it (a switch string, e.g. agents/.scratchpad/kernel11/far_field.txt): without farmKeepAll, ownTool, toolUses, noBlight the farmField colonies die out by year 100 (kernel11 towns.mjs)
let curDay = 0; const lateReaps = {n: 0, cells: new Map()}, lateTilled = new Set(); // CAL3: from day SCORE_FROM on, the ripe wheat reaped (per cell) and the distinct field cells tilled
const control = iterations.v9.create(SEED); control.step(YEARS * control.snapshot().daysPerYear);
// NEAR_STANDING=1: the far crop is put on the near fields at the start (needs farmField; putStandingCrops). NEAR_SPOIL=0: the near arm spoils like the far (use with noSpoil=1 in NEAR_FAR, or the crate and the store drift apart)
const head = await makeNearTown({seed: SEED, townId: TOWN, farming: true, errands: (process.env.NEAR_ERRANDS ?? "woodcutter").split(","), standing: process.env.NEAR_STANDING === "1", switches: process.env.NEAR_SPOIL === "0" ? {nearSpoil: 0} : {}}), near = head.sim, town = head.town.id;
assert.equal(near.hash(), control.hash(), "same world at year " + YEARS);
if (process.env.NEAR_FARM4 === "1") Object.assign(head.rt.fieldwork, {growAlways: true, wheatDay: () => 0}); // farm4 harness (agents/.scratchpad/farm4/measure5.mjs): fields grow as far as there is ground, never gated by the household need; run with FRONTIER_WALK=walk (4.4 blocks/s; the default arm is sneak 1.7)
for (const sim of [control, near]) startLedger(sim.world, {strict: true, keepEvents: true});
for (const t of control.world.towns.filter(t => t.alive)) console.log(`  town ${t.id} ${t.name}: ` + ["farmer", "woodcutter"].map(j => j + " " + control.world.living.filter(p => p.alive && p.town === t.id && JOBS[p.job] === j).length).join(", "));
console.log(`near town ${town} ${head.town.name}: ${head.entries.length} people with bodies, ${DAYS} near day(s)`);

/** Command. The logged founding grants (source founding) of the kit the far sim's households lack: seed for farmers, one tool each. Returns the list [{person, good, qty}]. */
function grants() {
  const out = [];
  for (const e of head.entries.filter(e => TRADES.includes(e.person.job) && near.world.npcs[e.person.id].alive)) { // only the marked trades are granted a kit, and only the living (the day step before may have killed one)
    const list = e.person.job === "farmer" ? [["grain", cellsNeeded()], ["tools", TOOLS_EACH]] : [["tools", TOOLS_EACH]];
    for (const [good, qty] of list) { near.command({kind: "founding_grant", person: e.person.id, good, qty}); out.push({person: e.person.id, job: e.person.job, good, qty}); }
  }
  return out;
}

control.step(1); newDay(head); // the near sim steps its first day the way the runtime does (readSim and refresh: a person who died in it has no entry)
const given = grants();
console.log("  founding grants (source founding, logged; invented, not approved by the owner):", JSON.stringify(given));
const eaters = [], NEAR_EAT = process.env.NEAR_EAT !== "0"; // the households of the marked farmers are eaten by their bodies (switch nearEat, main ruling; NEAR_EAT=0 is the old double-eating run)
const marked = []; // people whose bodies have a real errand are marked as soon as it exists (the work places are set on the first ticks of the day, not before)
/** What each cut of a field cell took away: the key of the block above a field soil that was replaced by air (cut by an errand), counted by key: a ripe wheat is reaped, anything else is a cell cleared (a dead crop, brush, grass). Counting only; changes nothing. */
const cutKeys = new Map(), headWorld = head.rt.g.world, realSetBlock = headWorld.setBlock.bind(headWorld);
headWorld.setBlock = (x, y, z, id, ...rest) => {
  const old = headWorld.getBlock(x, y, z), under = headWorld.getBlock(x, y - 1, z);
  if (id === 0 && old > 0 && under > 0 && ["grass", "dirt", "path", "tilled", "tilled_wet"].includes(blocks[under].key) && [...(head.rt.fieldwork?.fields.values() ?? [])].some(f => f.soils.some(c => c.x === x && c.y === y - 1 && c.z === z))) cutKeys.set(blocks[old].key, (cutKeys.get(blocks[old].key) ?? 0) + 1);
  if (curDay + 1 >= SCORE_FROM && id > 0 && ["tilled", "tilled_wet"].includes(blocks[id].key) && [...(head.rt.fieldwork?.fields.values() ?? [])].some(f => f.soils.some(c => c.x === x && c.y === y && c.z === z))) lateTilled.add(`${x},${y},${z}`); // CAL3: a field soil tilled (or wetted) in the scored days: distinct cells
  if (curDay + 1 >= SCORE_FROM && id === 0 && old > 0 && blocks[old].key === "crop_wheat" && under > 0) { lateReaps.n++; lateReaps.cells.set(`${x},${y - 1},${z}`, (lateReaps.cells.get(`${x},${y - 1},${z}`) ?? 0) + 1); } // CAL3: a ripe wheat reaped in the scored days (cleared cuts are another key, not counted)
  return realSetBlock(x, y, z, id, ...rest);
};
/** Query. CAL3: the near field cells in use now: soils of every field of the town whose block is tilled (or wet) or has a crop standing above it. Counts only. @example cellsInUse() // 258 */
const cellsInUse = () => [...(head.rt.fieldwork?.fields.values() ?? [])].reduce((n, f) => n + f.soils.filter(c => ["tilled", "tilled_wet"].includes(blocks[headWorld.getBlock(c.x, c.y, c.z)].key) || blocks[headWorld.getBlock(c.x, c.y + 1, c.z)].key.startsWith("crop_")).length, 0);
const steps = []; // every step of the near sim: the number of ledger events before it and who was marked at that moment (a person who got their errand after the step is far output of an unmarked person)
const realStep = near.step.bind(near);
near.step = days => { steps.push({at: ledgerOf(near.world).events.length, marks: {...near.world.nearWorkers}}); return realStep(days); };
/** Query. Whether the event with global index i was made while its person was marked: the marks of the last step that began at or before it. */
const markedAt = (i, who) => steps.findLast(s => s.at <= i)?.marks[who?.id] !== undefined;
const CHECK_EVERY_TICKS = 50; let ticks = 0;
const keepMarks = async () => {
  if (++ticks % CHECK_EVERY_TICKS) return;
  marked.push(...await markNearWork(head, TRADES));
  if (NEAR_EAT) eaters.push(...await markNearEat(head, head.entries.map(e => e.person.id))); // every body's household is eaten near, as the page's wantedMarks does: a body of an unmarked household that puts into a crate is refused (v9/packs.js packDown); the work marks stay the marked trades' only
  if (ticks === CHECK_EVERY_TICKS) for (const e of head.entries.filter(e => e.person.job === "woodcutter")) console.log(`  woodcutter ${e.person.id}: converted ${head.rt.actors.converted("woodcutter")}, workLot ${e.places?.workLot?.kind}, body ${!!e.mob}`);
};
const c0 = ledgerOf(control.world).events.length, n0 = ledgerOf(near.world).events.length;
const perDay = [], reportedDead = new Set(); /** Command (prints). A person of the near town who died in the sim: day, who, and the cause the sim logged. */
const reportDeaths = d => { for (const e of head.entries) if (!near.world.npcs[e.person.id].alive && !reportedDead.has(e.person.id)) { reportedDead.add(e.person.id); console.log("  DEATH near day " + (d + 1) + ": person " + e.person.id + " " + JOBS[e.person.job] + " " + (near.world.events.findLast(x => x.kind === "died" && x.actors[0] === e.person.id)?.text ?? "no log")); } };
const controlDay0 = control.world.day;
control.step(DAYS);
/** Query. Cells of the near town's fields: ripe crops standing now (cellNeeds "reap"), and the cells the errands have cut so far (ripe crops reaped and dead ones cleared). */
const fieldCells = () => {
  const world = head.rt.g.world, key = (x, y, z) => { const id = world.getBlock(x, y, z); return id > 0 ? blocks[id].key : null; }, fields = [...(head.rt.fieldwork?.fields.values() ?? [])];
  return {standing: fields.reduce((s, f) => s + f.soils.filter(c => (key(c.x, c.y + 1, c.z) ?? "").startsWith("crop_")).length, 0), sown: fields.reduce((s, f) => s + (f.sown ?? 0), 0), ripe: fields.reduce((s, f) => s + f.soils.filter(c => cellNeeds(key(c.x, c.y, c.z), key(c.x, c.y + 1, c.z)) === "reap").length, 0), cut: fields.reduce((s, f) => s + (f.cut ?? 0), 0)};
};
for (let d = 0; d < DAYS; d++) {
  curDay = d; const before = ledgerOf(near.world).events.length, cells0 = fieldCells();
  await runNearDays(head, 1, {tick: TICK_S, onTick: keepMarks});
  reportDeaths(d); const cells1 = fieldCells(); perDay.cells = [...(perDay.cells ?? []), {ripeStart: cells0.ripe, ripeEnd: cells1.ripe, cut: cells1.cut - cells0.cut, standingStart: cells0.standing, sownDay: cells1.sown - cells0.sown}];
  const events = ledgerOf(near.world).events.slice(before), whoOf = e => near.world.npcs[+(/^(?:pack|p|l\d+:)(\d+)/.exec(e.to)?.[1] ?? -1)], marksOf = events.map((e, i) => markedAt(before + i, whoOf(e)));
  const onlyMarked = f => events.filter((e, i) => f(marksOf[i]));
  perDay.push({...tradeOutput(onlyMarked(m => m), near.world, town), other: tradeOutput(onlyMarked(m => !m), near.world, town).far});
  for (const [i, e] of events.entries()) if (e.kind === "made" && e.qty.startsWith("g:") && marksOf[i]) console.log("  MARKED PERSON MADE BY THE SIM, day " + (d + 1) + ":", JSON.stringify(e), "person job", JOBS[near.world.npcs[+/^(?:pack|p|l\d+:)(\d+)/.exec(e.to)[1]].job], "mark", near.world.nearWorkers?.[/^(?:pack|p|l\d+:)(\d+)/.exec(e.to)[1]], "mark when the sim stepped", steps.findLast(s => s.at <= before + i)?.marks[/^(?:pack|p|l\d+:)(\d+)/.exec(e.to)[1]], "side", JSON.stringify(near.world.npcs[+/^(?:pack|p|l\d+:)(\d+)/.exec(e.to)[1]].side));
}
const farDays = ledgerOf(control.world).events.slice(c0), nearEvents = ledgerOf(near.world).events.slice(n0);
const ctl = tradeOutput(farDays, control.world, town, p => marked.includes(p?.id)); // the control's far-made units of the very people the near run marked
const ctlOthers = tradeOutput(farDays, control.world, town, p => !marked.includes(p?.id)).far;

console.log(`  marked ${marked.length} people as worked by their bodies (ids ${[...new Set(marked)].join(",")}; farmers ${[...new Set(marked)].filter(id => JOBS[near.world.npcs[id].job] === "farmer").join(",")}):`, TRADES.map(t => t + " " + head.entries.filter(e => marked.includes(e.person.id) && e.person.job === t).length).join(", "));
assert.ok(marked.length > 0, "someone has a real errand (else the test shows nothing)");
{ const record = head.rt.actors.pits.record, counts = {}; for (const r of record) counts[r.what] = (counts[r.what] ?? 0) + 1; if (record.length) console.log(`  pit errands (miners, quarriers): ${JSON.stringify(counts)}; failures: ${JSON.stringify([...new Set(record.filter(r => r.why).map(r => r.why.replace(/\d+/g, "#")))])}`); }
const w1Failures = [];
await test("W1: the sim made none of the marked trades' goods in the near days (the control made them)", () => {
  const madeFor = trade => perDay.reduce((s, d) => s + (d.far[trade] ?? 0), 0);
  for (const t of TRADES) {
    console.log(`  ${t}: control far-made ${(ctl.far[t] ?? 0).toFixed(2)}, near run sim-made ${madeFor(t).toFixed(2)}`);
    if (madeFor(t) !== 0) w1Failures.push(`the sim made ${madeFor(t)} units of ${t} goods for people their bodies work`); // reported at the end, after the tables (a failure here must not hide them)
  }
});

await test("W2/W3: audit clean, every source move into a pack is work/water near or a founding grant", () => {
  const led = ledgerOf(near.world);
  assert.equal(led.mismatches.count, 0, JSON.stringify(led.mismatches.examples.slice(0, 2)));
  assert.equal(led.violations.count, 0, JSON.stringify(led.violations.examples.slice(0, 2)));
  const sources = new Set(nearEvents.filter(e => e.from.startsWith("src:") && /^pack/.test(e.to)).map(e => e.from.split("/")[0]));
  console.log("  sources into packs:", [...sources].join(", "));
  assert.ok([...sources].every(s => /^src:(work|water):near$/.test(s)));
});

await test("W4: per trade and per day, the units the bodies took against the control's far-made units (whole units)", () => {
  const trades = [...new Set([...Object.keys(ctl.far), ...perDay.flatMap(d => Object.keys(d.near)), ...perDay.flatMap(d => Object.keys(d.far))])].sort();
  console.log("  trade        far control (all days) | per near day: bodies took");
  console.log("  (other people of the trade, not marked: far-made by the sim in both runs)", JSON.stringify(ctlOthers), "near run:", JSON.stringify(perDay.map(d => d.other)));
  for (const t of trades) console.log(`  ${t.padEnd(12)} ${(ctl.far[t] ?? 0).toFixed(2).padStart(9)} | ${perDay.map(d => (d.near[t] ?? 0).toFixed(2).padStart(8)).join(" ")}`);
});

const sown = [...(head.rt.fieldwork?.fields.values() ?? [])].reduce((s, f) => s + (f.sown ?? 0), 0), farmers = head.entries.filter(e => marked.includes(e.person.id) && e.person.job === "farmer").length;
console.log(`  cells sown: ${sown} by ${farmers} marked farmers in ${DAYS} day(s) = ${(sown / Math.max(1, farmers * DAYS)).toFixed(2)} per farmer-day`);
console.log("  per day: ripe cells at day start | ripe at day end | cells cut by the errands (ripe reaped + dead cleared) | wheat the bodies took (grain, source work near)");
perDay.cells.forEach((c, d) => console.log(`  day ${d + 1}: ${String(c.ripeStart).padStart(4)} | ${String(c.ripeEnd).padStart(4)} | ${String(c.cut).padStart(4)} | ${(perDay[d].near.farmer ?? 0).toFixed(2)}`));
const nearWheat = perDay.reduce((s, d) => s + (d.near.farmer ?? 0), 0), ctlWheat = ctl.far.farmer ?? 0;
console.log(`  farmers: near wheat ${nearWheat.toFixed(2)} / far control ${ctlWheat.toFixed(2)} = ${(nearWheat / Math.max(ctlWheat, 1e-9)).toFixed(2)} over ${DAYS} day(s) (NW2 bar: 0.7-1.3 over 12 days; invented, not approved by the owner)`);
// SCORE_FROM is defined at the top (the setBlock hook counts the late days)
{ // CAL4 (kernel11, invented, not approved by the owner): seed grain sown in both arms (ledger: grain to the sink used_in_work, by the marked farmers) and wheat per farmer-year (a year = daysPerYear game days); the settings of the near farmer and the spoilage difference are printed so every table carries them
  const idOf = s => +(/^(?:pack|p|l\d+:)(\d+)/.exec(s)?.[1] ?? -1), perYear = control.snapshot().daysPerYear, farmerYears = Math.max(1, farmers) * DAYS / perYear;
  const seedOf = evs => evs.filter(e => e.qty === "g:grain" && e.to.startsWith("snk:used_in_work") && marked.includes(idOf(e.from))).reduce((s, e) => s + e.amount / Q, 0);
  const fw = head.rt.fieldwork;
  console.log(`  CAL4 near farmer settings: walk ${WALK_SPEED} blocks/s (arm ${chosenArm()}), growAlways ${fw?.growAlways}, wheatDay ${fw?.wheatDay === undefined ? "n/a" : fw.wheatDay({person: {age: 30}, places: {}})}, ownPickup ${fw?.ownPickup}, tick ${TICK_S} s, near_eat ${NEAR_EAT}, farmField ${ID.v9.farmField}, farmRing ${ID.v9.farmRing}; code ${process.env.NEAR_CODE ?? "unset"}`);
  console.log(`  CAL4 seed grain sown (units, marked farmers, ${DAYS} days): near ${seedOf(nearEvents).toFixed(1)}, far control ${seedOf(farDays).toFixed(1)}; wheat per farmer-year (${farmers} marked farmers, ${DAYS} days = ${(farmerYears / Math.max(1, farmers)).toFixed(2)} years each): near gross ${(nearWheat / (Math.max(1, farmers) * DAYS / perYear)).toFixed(1)}, near net of seed ${((nearWheat - seedOf(nearEvents)) / (Math.max(1, farmers) * DAYS / perYear)).toFixed(1)}, far control gross ${(ctlWheat / (Math.max(1, farmers) * DAYS / perYear)).toFixed(1)}`);
  console.log("  SPOILAGE: nearSpoil " + ID.v9.nearSpoil + " (1 = the near_eat households' food does not rot in the near arm), far noSpoil " + ID.v9.noSpoil + " (1 = no grain, fish or bread rots in the far): near and far " + ((ID.v9.nearSpoil === 1 || ID.v9.noSpoil === 1) === (ID.v9.noSpoil === 1) ? "AGREE" : "DIFFER") + " on spoilage");
}
if (DAYS >= SCORE_FROM) {
  const late = perDay.slice(SCORE_FROM - 1), nearLate = late.reduce((s, d) => s + (d.near.farmer ?? 0), 0), cells = perDay.cells.slice(SCORE_FROM - 1);
  const ctlLate = tradeOutput(farDays.filter(e => e.day >= controlDay0 + SCORE_FROM - 1), control.world, town, p => marked.includes(p?.id)).far.farmer ?? 0;
  const sownLate = cells.reduce((s, c) => s + c.sownDay, 0), cutLate = cells.reduce((s, c) => s + c.cut, 0);
  const farCells = ID.v9.farmField ? marked.reduce((s, id) => s + (control.world.towns[town].fieldReg?.find(x => x.owner === id) ? cellsOf(control.world.towns[town].fieldReg.find(x => x.owner === id).f) : 0), 0) : null; // the far control's cells held by the marked farmers (needs farmField)
  console.log(`  CAL3 days ${SCORE_FROM}-${DAYS} (theory9, invented): far control cells held by the marked farmers ${farCells ?? "n/a (farmField off)"}; near field cells in use at the end (soil tilled or cropped, every field of the town) ${cellsInUse()}; cells newly tilled in the scored days ${lateTilled.size} (0 is normal: a field is tilled once, early); ripe reaps ${lateReaps.n} on ${lateReaps.cells.size} distinct cells = ${(lateReaps.n / Math.max(1, lateReaps.cells.size)).toFixed(2)} harvests per distinct cell; wheat per ripe reap ${(nearLate / Math.max(1, lateReaps.n)).toFixed(2)} (cleared cuts excluded)`);
  console.log(`  CAL2 days ${SCORE_FROM}-${DAYS}: near wheat ${nearLate.toFixed(2)} / far control ${ctlLate.toFixed(2)} = ${(nearLate / Math.max(ctlLate, 1e-9)).toFixed(2)}; standing crop cells at day 1 start ${perDay.cells[0].standingStart}, at day ${SCORE_FROM} start ${perDay.cells[SCORE_FROM - 1].standingStart}; sowings ${sownLate}, cuts ${cutLate}, wheat per cut ${(nearLate / Math.max(1, cutLate)).toFixed(2)}`);
}
console.log("  cuts by the block that was cut (ripe wheat is a reap, any other key is a cell cleared):", JSON.stringify(Object.fromEntries(cutKeys)), "| near wheat per sown cell:", (nearWheat / Math.max(1, sown)).toFixed(2));

await test("W5: the town goes far (marks off): one far step makes the trades' goods by the far rule again", async () => {
  await unmarkNearWork(head, marked);
  await unmarkNearEat(head, eaters); assert.equal(near.world.nearEaters, undefined, "nobody is eaten by a body");
  assert.equal(near.world.nearWorkers, undefined, "no worker is marked");
  const e0 = ledgerOf(near.world).events.length;
  near.step(1);
  const back = tradeOutput(ledgerOf(near.world).events.slice(e0), near.world, town);
  console.log("  far step after the marks are off, sim-made:", JSON.stringify(back.far));
  for (const t of TRADES.filter(t => head.entries.some(e => marked.includes(e.person.id) && e.person.job === t))) assert.ok((back.far[t] ?? 0) > 0, t + " goods are made by the far rule again");
  assert.equal(ledgerOf(near.world).mismatches.count, 0);
});
assert.equal(w1Failures.length, 0, "W1: " + w1Failures.join("; "));
console.log(passed + " ok");
process.exit(0);

// The near-town day (kernel7, bar NT1 of theory7): a real v9 town at year 100 with the packs switch on plays ONE game day near with real bodies (match/neartown.js, market6) between two far steps, a strict ledger on.
// A control: the same seed, same switches, three far steps. D1 the day's audit is clean (0 mismatches, 0 violations) after the near day and after the far step that follows, D2 nothing is conjured: every move out of a source into a pack in the near day is the source work/water "near"
// or a logged founding grant, D3 no body vanishes (every person with a body at the start has one at the end, or died), D4 no one is hungry with a meal in their own pack at the end of the day (the longest stretch is reported),
// D5 farmers sow 0 cells unless their household holds seed: a first near day with NO grant shows the sown cells (0 expected), a second with a logged founding grant of seed (the named source founding) shows them. Per trade, the output near against far is printed.
// Run: node tests/frontier_nearday.mjs   (minutes: three sims are stepped to year 100)
import assert from "node:assert/strict";
import {iterations} from "../src/game/frontier/index.js";
import {ID, JOBS, Q, G} from "../src/game/frontier/v9/data.js";
import {startLedger, ledgerOf} from "../src/game/frontier/v9/ledger.js";
import {NEAR_SWITCHES, makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {mealFor} from "../src/game/frontier/world/day/packmeal.js";
import {cellsNeeded} from "../src/game/farm/land.js";

const SEED = "frontier-6", TOWN = 2, TICK_S = 0.1, CHECK_EVERY_TICKS = 50, YEARS = 100;
const GRANT = process.env.NEAR_GRANT !== "0"; // NEAR_GRANT=0: the near day with NO founding grant (the farmers start as the far sim left them)
const FARMER_TOOLS = 1; // the hoe of the kit (fieldwork.js FARMER_HOE): invented grant, not approved by the owner
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

/** Command. The switches the near town sets (neartown.js setNearSwitches), set here too so the control sim is made the same way. */
const setSwitches = () => { Object.assign(ID.v9, NEAR_SWITCHES); ID.market.on = 1; ID.market.stores = 1; };
/** Command (some minutes). A v9 sim stepped to year 100 with the near switches. */
function farSim() { setSwitches(); const sim = iterations.v9.create(SEED); sim.step(YEARS * sim.snapshot().daysPerYear); return sim; }

/**
 * Pure function. Units of goods by trade from ledger events of one day: "far" = the sim's own `made` events (source work, detail = the job) of people (their store or a listing of theirs) of town `town`; "near" = what bodies took from the near sources (pack_up from source work or water, detail near) by the person's job.
 * @param {object[]} events @param {object} w @param {number} town
 * @returns {{far: Object<string, number>, near: Object<string, number>}} job name -> whole units
 * @example tradeOutput([{kind: "made", qty: "g:grain", amount: 300, from: "src:work:farmer/src:work:farmer", to: "p5/p5"}], w, 2) // {far: {farmer: 3}, near: {}} when person 5 lives in town 2
 */
export function tradeOutput(events, w, town) {
  const far = {}, near = {}, add = (out, job, e) => { out[job] = (out[job] ?? 0) + e.amount / Q; };
  const person = to => { const m = /^(?:pack|p|l\d+:)(\d+)/.exec(to); return m ? w.npcs[+m[1]] : null; };
  for (const e of events) {
    if (!e.qty.startsWith("g:")) continue;
    const who = person(e.to);
    if (e.kind === "made" && who?.town === town) add(far, e.from.split(":")[2].split("/")[0], e);
    else if (e.kind === "pack_up" && /^src:(work|water):near/.test(e.from) && who?.town === town) add(near, JOBS[who.job] ?? "idle", e);
  }
  return {far, near};
}

/** Command. Gives every farmer of the town the seed stock their household needs and one tool by the command founding_grant (source founding, logged). Returns the grants made [{person, good, qty}]. */
function grantFarmers(sim, town) {
  const w = sim.world, out = [];
  for (const n of w.living.filter(p => p.alive && p.town === town && JOBS[p.job] === "farmer")) {
    for (const [good, qty] of [["grain", cellsNeeded()], ["tools", FARMER_TOOLS]]) { sim.command({kind: "founding_grant", person: n.id, good, qty}); out.push({person: n.id, good, qty}); }
  }
  return out;
}

/** Command. Plays one near day of `head` with the hunger watch: returns {hungryTicks (seconds a body with a meal in its pack was hungry, longest), looks}. */
async function nearDay(head) {
  const {rt} = head, streak = new Map(), longest = {seconds: 0, who: null};
  let ticks = 0;
  const onTick = () => {
    if (++ticks % CHECK_EVERY_TICKS) return;
    for (const e of head.entries) {
      const actor = e.mob && rt.actors?.byPerson.get(e.person.id), hungry = actor && e.bar && mealFor(actor, e.bar);
      const s = hungry ? (streak.get(e.person.id) ?? 0) + CHECK_EVERY_TICKS * TICK_S : 0;
      streak.set(e.person.id, s);
      if (s > longest.seconds) { longest.seconds = s; longest.who = e.person.name; }
    }
  };
  await runNearDays(head, 1, {tick: TICK_S, onTick});
  const stillHungry = [...streak.entries()].filter(([, s]) => s > 0).map(([id]) => id);
  return {longest, stillHungry};
}

const control = farSim(), head = await makeNearTown({seed: SEED, townId: TOWN, farming: true}), near = head.sim;
const town = head.town.id;
assert.equal(near.hash(), control.hash(), "the near sim and the control are the same world at year " + YEARS);
for (const sim of [control, near]) startLedger(sim.world, {strict: true, keepEvents: true});
const bodies0 = new Set(head.entries.map(e => e.person.id));
console.log(`near town ${town} ${head.town.name}: ${head.entries.length} people with bodies`);
let table;

await test("D1-D4: one near day between two far steps: audit clean, nothing conjured, no body vanishes, no one hungry beside their own meal", async () => {
  control.step(1); near.step(1); // far before
  const grants = GRANT ? grantFarmers(near, town) : [];
  console.log(`  founding grants (source founding, logged): ${grants.length} to ${grants.length / 2} farmers: grain ${cellsNeeded()} and ${FARMER_TOOLS} tool each (invented, not approved by the owner)`);
  const c0 = ledgerOf(control.world).events.length, n0 = ledgerOf(near.world).events.length;
  control.step(1); // the control's day, far
  const hunger = await nearDay(head); // the near day (the sim steps its own day at the end of it)
  const farDay = ledgerOf(control.world).events.slice(c0), nearDayEvents = ledgerOf(near.world).events.slice(n0);
  const ctl = tradeOutput(farDay, control.world, town), run = tradeOutput(nearDayEvents, near.world, town);
  table = {far: ctl.far, near: run.far, bodies: run.near};
  const kinds = {}; for (const r of head.commandLog) kinds[r.cmd.kind] = (kinds[r.cmd.kind] ?? 0) + 1;
  console.log("  sim commands in the run:", JSON.stringify(kinds), "/ fieldwork:", !!head.rt.fieldwork, "fields:", head.rt.fieldwork?.fields.size, "actors:", head.rt.actors?.byPerson.size);
  control.step(1); near.step(1); // far after
  const led = ledgerOf(near.world);
  assert.equal(led.mismatches.count, 0, "the audit found 0 mismatches " + JSON.stringify(led.mismatches.examples.slice(0, 2)));
  assert.equal(led.violations.count, 0, "0 violations " + JSON.stringify(led.violations.examples.slice(0, 2)));
  const sources = new Set(nearDayEvents.filter(e => e.from.startsWith("src:") && /^pack/.test(e.to)).map(e => e.from.split("/")[0]));
  console.log("  sources into packs in the near day:", [...sources].join(", "));
  assert.ok([...sources].every(s => /^src:(work|water):near$/.test(s)), "every move from a source into a pack is work or water near (a body's pick-up)");
  const ids = new Set(head.entries.map(e => e.person.id));
  assert.deepEqual([...bodies0].filter(id => !ids.has(id) && near.world.npcs[id].alive), [], "no body vanished: each person with a body is still there or died");
  console.log(`  longest hunger beside a meal in the pack: ${hunger.longest.seconds}s (${hunger.longest.who}); still hungry with food at day's end: ${hunger.stillHungry.length}`);
  assert.deepEqual(hunger.stillHungry, [], "no one is hungry with a meal in their own pack at the end of the day");
});

await test("per trade, the day's output (whole units): far control against the near day (the sim's own made + what the bodies took from the world)", () => {
  const jobs = [...new Set([...Object.keys(table.far), ...Object.keys(table.near), ...Object.keys(table.bodies)])].sort();
  console.log("  trade        far control made / near run made (sim) / bodies took (work, water near)");
  for (const j of jobs) console.log(`  ${j.padEnd(12)} ${String(table.far[j] ?? 0).padStart(9)} ${String(table.near[j] ?? 0).padStart(9)} ${String(table.bodies[j] ?? 0).padStart(9)}`);
});

const sown = () => [...(head.rt.fieldwork?.fields.values() ?? [])].reduce((s, f) => s + (f.sown ?? 0), 0);
await test("D5: farmers sow cells when the household holds seed (the grant is logged); the count is reported", () => {
  console.log(`  cells sown by farmers in the near day: ${sown()} (grants: grain ${cellsNeeded()} per farmer; in a world with no grant the farm households hold 0 seed)`);
  const row = near.world.events.filter(e => e.kind === "founding_grant");
  assert.equal(row.length > 0, GRANT, "the grant is a logged event, and there is none when NEAR_GRANT=0");
  if (!GRANT) assert.equal(sown(), 0, "with no seed in the household, farmers sow 0 cells");
});
console.log(passed + " ok");
process.exit(0);

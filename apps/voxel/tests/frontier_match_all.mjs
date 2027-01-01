// The regular check (3 days: the first day the sim owes the trades nothing, so one day shows no output): every town of the plan run headless with real bodies and trade crews, one line per town (villagers who cannot reach where their day sends them, plan jumps, time shares) and the output rows beside the sim.
// Run: node tests/frontier_match_all.mjs [--days 3] [--sim v7] [--town N]     (no --town: all towns, one node process each, in parallel)
import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";
import {measureTown} from "../src/game/frontier/match/measure.js";
import {makeSim} from "../src/game/frontier/match/headtown.js";
import {RIG_JOBS, JOB_GOOD, outputRow, timeRow} from "../src/game/frontier/match/table.js";
import {workRow, outcomeWorkPerWorkerDay} from "../src/game/frontier/match/worktime.js";

/** Pure function. The value after `--name` in argv, or the default. @example argOf(["--days", "5"], "days", 1) // 5 */
const argOf = (argv, name, fallback) => { const i = argv.indexOf("--" + name); return i < 0 ? fallback : isNaN(fallback) ? argv[i + 1] : Number(argv[i + 1]); };
const days = argOf(process.argv, "days", 3), simId = argOf(process.argv, "sim", "v7"), only = argOf(process.argv, "town", -1);
const emergentArg = argOf(process.argv, "emergent", "none"), emergent = emergentArg === "none" ? null : emergentArg.split(","); // --emergent woodcutter,farmer: those jobs live the task-list day (mind1), which adds the task-list work-seconds column
/** Pure function. A number to one decimal, or "-" for none. @example one(3.14159) // "3.1" */
const one = x => (x === null || x === undefined ? "-" : x.toFixed(1));

/**
 * Command (runs the sim and the town: about 15 s per town-day in node). Runs one town and prints its lines.
 * @param {number} townId
 */
function runTown(townId) {
  const m = measureTown({simId, townId, days, emergent}), all = m.records, W = key => all.reduce((s, r) => s + r.walk[key], 0), people = all.length;
  const stuckPeople = peopleStuck(m.head.rt.events, true), noSeat = peopleStuck(m.head.rt.events, false);
  const t = timeRow(all), planned = plannedCounts(m.head, all);
  console.log(`TOWN ${townId} ${m.head.town.name}: ${people} villagers, cannot reach where their day sends them ${stuckPeople}; no bed or seat to rest on ${noSeat}; plan jumps per person-day ${one(W("planJumps") / people / days)}; body-vs-plan distance ${one(all.reduce((s, r) => s + r.gapSum, 0) / all.reduce((s, r) => s + r.samples, 0))} blocks; body jumps ${W("jumps")}; walking ${one(t.body.walking)}% eating ${one(t.body.eating / 100 * 720)} s per person-day (sim 0 s: it has no eating); (plan says walking ${one(t.plan.walking)}%) (${days} day, ${m.seconds.toFixed(0)} s)`);
  process.exitCode = W("jumps") ? 1 : 0; // a body moved faster than bodies.js lets any body move (RUN_MAX over a made path at most): a teleport. Never a standing number to watch: it must be 0
  const jobOf = new Map(m.head.entries.map(e => [e.person.id, e.person.job]));
  for (const job of RIG_JOBS) {
    const workers = all.filter(r => r.job === job).length;
    if (!workers) continue;
    const row = outputRow(job, workers, days, m.produced1[JOB_GOOD[job]] - m.produced0[JOB_GOOD[job]], m.tally[job] ?? {});
    console.log(`  ${job.padEnd(10)} workers ${workers}  sim/day ${one(row.simPerDay)}  embodied/day ${one(row.embodiedPerDay)}  diff ${row.diff === null ? "-" : row.diff.toFixed(0) + "%"}  planned by the crew (statsOf) made ${planned[job]?.made ?? "-"} carried ${planned[job]?.carried ?? "-"}`);
    const work = workRow(all, job, days), task = outcomeWorkPerWorkerDay(m.outcomes, jobOf, job, workers, days);
    console.log(`  ${"".padEnd(10)} MEASURED work s per worker-day: rig events ${one(work.rigSecondsPerWorkerDay)} (events with body at stand ${work.atStand} of ${work.events}); task list ${one(task)}; actor layer - (this trade does not use it)`);
  }
}

/**
 * Pure function. How many different villagers have a "stuck" event of one of the two kinds bodies.js tells: no route to the plan's spot (the event has `at.goal`) or no bed or seat where the day puts them (`at.spot`).
 * @param {object[]} events - rt.events @param {boolean} noRoute - true: the no-route kind, false: the no-seat kind @returns {number}
 * @example peopleStuck([{kind: "stuck", actors: [1], at: {goal: [0, 0]}}, {kind: "stuck", actors: [2], at: {spot: [0, 0, 0]}}], true) // 1
 */
const peopleStuck = (events, noRoute) => new Set(events.filter(e => e.kind === "stuck" && !!e.at?.goal === noRoute).flatMap(e => e.actors)).size;

/** Query. What the trade crews PLAN for the people of a job (made and carried, from statsOf of master's wood and mine crews and the farm crew's stretch counters): planned seconds, not body time. @returns {object} job -> {made, carried} */
function plannedCounts(head, records) {
  const work = head.rt.work, out = {}, add = (job, s) => { out[job] ??= {made: 0, carried: 0}; out[job].made += s.made; out[job].carried += s.carried; };
  for (const r of records) {
    if (r.job === "woodcutter") add("woodcutter", work.crew.statsOf(r.id));
    if (r.job === "miner") add("miner", work.pits.crew.statsOf(r.id));
  }
  for (const s of work.farmers.stats.values()) add("farmer", s);
  return out;
}

/**
 * Pure function. The path of the first place two plain values differ, or null when they are the same (numbers compared exactly).
 * @example firstDifference({a: [1, 2]}, {a: [1, 3]}) // "a.1: 2 vs 3"
 * @example firstDifference({a: 1}, {a: 1}) // null
 */
function firstDifference(a, b, path = "") {
  if (a === b) return null;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return `${path}: ${a} vs ${b}`;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = firstDifference(a[k], b[k], path ? `${path}.${k}` : k); if (d) return d; }
  return null;
}

/**
 * Command (runs a town twice in this process). The determinism check: the same seed and the same days must give the same outcome records, person by person, every time. The clock is the real one: the route search budget counts cells (bodies.js SEARCH_BUDGET_NODES), so the run must not depend on machine load.
 * @param {number} townId
 */
function checkDeterminism(townId) {
  const outcome = () => { const m = measureTown({simId, townId, days, emergent}); return {records: m.records, produced: m.produced1, tally: m.tally, stuck: m.head.rt.events.filter(e => e.kind === "stuck").map(e => e.actors[0])}; };
  const first = outcome(), second = outcome(), diff = firstDifference(JSON.parse(JSON.stringify(first)), JSON.parse(JSON.stringify(second)));
  const differing = first.records.filter((r, i) => firstDifference(JSON.parse(JSON.stringify(r)), JSON.parse(JSON.stringify(second.records[i])))).length;
  console.log(`DETERMINISM town ${townId}, ${days} days, real clock:${diff ? `DIFFERENT (${differing} of ${first.records.length} people; first difference ${diff})` : `same (${first.records.length} people compared in full)`}`);
  process.exitCode = diff ? 1 : 0;
}

const here = fileURLToPath(import.meta.url);
if (process.argv.includes("--determinism")) checkDeterminism(only >= 0 ? only : 0);
else if (only >= 0) runTown(only);
else {
  const {sim} = makeSim(simId), ids = sim.snapshot().towns.map(t => t.id);
  const runs = ids.map(id => new Promise((done, fail) => {
    const out = [], child = spawn(process.execPath, [here, "--town", String(id), "--days", String(days), "--sim", simId, "--emergent", emergentArg], {stdio: ["ignore", "pipe", "inherit"]});
    child.stdout.on("data", d => out.push(d)); child.on("exit", code => (code === 0 || /body jumps [1-9]/.test(Buffer.concat(out).toString()) ? done(Buffer.concat(out).toString()) : fail(new Error(`town ${id} exited ${code}`)))); // exit 1 with the town's line printed = body jumps (below)
  }));
  const texts = await Promise.all(runs);
  const stuck = texts.map(x => /cannot reach where their day sends them (\d+)/.exec(x)), noSeat = texts.map(x => /no bed or seat to rest on (\d+)/.exec(x)), people = texts.map(x => /: (\d+) villagers/.exec(x));
  const jumps = texts.map(x => /plan jumps per person-day ([\d.]+)/.exec(x)), dist = texts.map(x => /body-vs-plan distance ([\d.]+)/.exec(x)), mean = ms => ms.reduce((s, m, i) => s + Number(m[1]) * Number(people[i][1]), 0) / people.reduce((s, m) => s + Number(m[1]), 0);
  console.log(`STANDING LINES (all ${ids.length} towns, ${days} days, watch them go to zero): cannot reach where their day sends them ${stuck.reduce((s, m) => s + Number(m[1]), 0)} of ${people.reduce((s, m) => s + Number(m[1]), 0)} villagers; no bed or seat to rest on ${noSeat.reduce((s, m) => s + Number(m[1]), 0)}; plan jumps per person-day ${mean(jumps).toFixed(1)}; body-vs-plan distance ${mean(dist).toFixed(1)} blocks (villager-weighted means)`);
  for (const text of texts) process.stdout.write(text);
  const bodyJumps = texts.reduce((s, x) => s + Number(/body jumps (\d+)/.exec(x)[1]), 0);
  console.log(`BODY JUMPS (a body moved farther in one tick than any body can walk or run; must be 0): ${bodyJumps}`);
  console.log("FOOTER: doors are the game's own multi-block code (headtown.js makeDoorManager, renderer-less). Headless bodies carry no drawn model (evening.js no longer needs one).");
  if (bodyJumps) { process.exitCode = 1; console.error(`FAIL frontier_match_all: ${bodyJumps} body jump(s): a body moved farther in one tick than any body can walk or run (towns with jumps: ${texts.filter(x => !/body jumps 0;/.test(x)).map(x => /TOWN (\d+ \w+)/.exec(x)[1]).join(", ")}; the town line above says how many)`); } // the last line says why the exit code is 1 (it was exit 1 with the cause only in a number the middle of the output)
}

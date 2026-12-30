// The regular check (3 days: the first day the sim owes the trades nothing, so one day shows no output): every town of the plan run headless with real bodies and trade crews, one line per town (villagers who cannot reach where their day sends them, plan jumps, time shares) and the output rows beside the sim.
// Run: node tests/frontier_match_all.mjs [--days 3] [--sim v7] [--town N]     (no --town: all towns, one node process each, in parallel)
import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";
import {measureTown} from "../src/game/frontier/match/measure.js";
import {makeSim} from "../src/game/frontier/match/headtown.js";
import {RIG_JOBS, JOB_GOOD, outputRow, timeRow} from "../src/game/frontier/match/table.js";

/** Pure function. The value after `--name` in argv, or the default. @example argOf(["--days", "5"], "days", 1) // 5 */
const argOf = (argv, name, fallback) => { const i = argv.indexOf("--" + name); return i < 0 ? fallback : isNaN(fallback) ? argv[i + 1] : Number(argv[i + 1]); };
const days = argOf(process.argv, "days", 3), simId = argOf(process.argv, "sim", "v7"), only = argOf(process.argv, "town", -1);

/** Pure function. A number to one decimal, or "-" for none. @example one(3.14159) // "3.1" */
const one = x => (x === null || x === undefined ? "-" : x.toFixed(1));

/**
 * Command (runs the sim and the town: about 15 s per town-day in node). Runs one town and prints its lines.
 * @param {number} townId
 */
function runTown(townId) {
  const m = measureTown({simId, townId, days}), all = m.records, W = key => all.reduce((s, r) => s + r.walk[key], 0), people = all.length;
  const stuckPeople = new Set(m.head.rt.events.filter(e => e.kind === "stuck").flatMap(e => e.actors)).size;
  const t = timeRow(all), planned = plannedCounts(m.head, all);
  console.log(`TOWN ${townId} ${m.head.town.name}: ${people} villagers, cannot reach where their day sends them ${stuckPeople}; plan jumps per person-day ${one(W("planJumps") / people / days)}; body-vs-plan distance ${one(all.reduce((s, r) => s + r.gapSum, 0) / all.reduce((s, r) => s + r.samples, 0))} blocks; body jumps ${W("jumps")}; walking ${one(t.body.walking)}% eating ${one(t.body.eating / 100 * 720)} s per person-day (sim 0 s: it has no eating); (plan says walking ${one(t.plan.walking)}%; working is the plan's label, not measured) (${days} day, ${m.seconds.toFixed(0)} s)`);
  for (const job of RIG_JOBS) {
    const workers = all.filter(r => r.job === job).length;
    if (!workers) continue;
    const row = outputRow(job, workers, days, m.produced1[JOB_GOOD[job]] - m.produced0[JOB_GOOD[job]], m.tally[job] ?? {});
    console.log(`  ${job.padEnd(10)} workers ${workers}  sim/day ${one(row.simPerDay)}  embodied/day ${one(row.embodiedPerDay)}  diff ${row.diff === null ? "-" : row.diff.toFixed(0) + "%"}  planned by the crew (statsOf) made ${planned[job]?.made ?? "-"} carried ${planned[job]?.carried ?? "-"}`);
  }
}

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
 * Command (runs a town twice in this process). The determinism check: the same seed and the same days must give the same outcome records, person by person, every time. `--real-clock` leaves performance.now alone and shows the run then differs (bodies.js SEARCH_BUDGET_MS).
 * @param {number} townId
 */
function checkDeterminism(townId) {
  const outcome = () => { const m = measureTown({simId, townId, days, realClock: process.argv.includes("--real-clock")}); return {records: m.records, produced: m.produced1, tally: m.tally, stuck: m.head.rt.events.filter(e => e.kind === "stuck").map(e => e.actors[0])}; };
  const first = outcome(), second = outcome(), diff = firstDifference(JSON.parse(JSON.stringify(first)), JSON.parse(JSON.stringify(second)));
  const differing = first.records.filter((r, i) => firstDifference(JSON.parse(JSON.stringify(r)), JSON.parse(JSON.stringify(second.records[i])))).length;
  console.log(`DETERMINISM town ${townId}, ${days} days, ${process.argv.includes("--real-clock") ? "real clock" : "wall clock off (search budget never binds)"}: ${diff ? `DIFFERENT (${differing} of ${first.records.length} people; first difference ${diff})` : `same (${first.records.length} people compared in full)`}`);
  process.exitCode = diff ? 1 : 0;
}

const here = fileURLToPath(import.meta.url);
if (process.argv.includes("--determinism")) checkDeterminism(only >= 0 ? only : 0);
else if (only >= 0) runTown(only);
else {
  const {sim} = makeSim(simId), ids = sim.snapshot().towns.map(t => t.id);
  const runs = ids.map(id => new Promise((done, fail) => {
    const out = [], child = spawn(process.execPath, [here, "--town", String(id), "--days", String(days), "--sim", simId], {stdio: ["ignore", "pipe", "inherit"]});
    child.stdout.on("data", d => out.push(d)); child.on("exit", code => (code === 0 ? done(Buffer.concat(out).toString()) : fail(new Error(`town ${id} exited ${code}`))));
  }));
  const texts = await Promise.all(runs);
  const stuck = texts.map(x => /cannot reach where their day sends them (\d+)/.exec(x)), people = texts.map(x => /: (\d+) villagers/.exec(x));
  const jumps = texts.map(x => /plan jumps per person-day ([\d.]+)/.exec(x)), dist = texts.map(x => /body-vs-plan distance ([\d.]+)/.exec(x)), mean = ms => ms.reduce((s, m, i) => s + Number(m[1]) * Number(people[i][1]), 0) / people.reduce((s, m) => s + Number(m[1]), 0);
  console.log(`STANDING LINES (all ${ids.length} towns, ${days} days, watch them go to zero): cannot reach where their day sends them ${stuck.reduce((s, m) => s + Number(m[1]), 0)} of ${people.reduce((s, m) => s + Number(m[1]), 0)} villagers; plan jumps per person-day ${mean(jumps).toFixed(1)}; body-vs-plan distance ${mean(dist).toFixed(1)} blocks (villager-weighted means)`);
  for (const text of texts) process.stdout.write(text);
}

// The match table: one Frontier town run headless with real bodies and trade crews for N game days, beside what the sim says for the same days, and what the bodies could do if the work were unlimited.
// Run: node tests/frontier_match_table.mjs [--town 3] [--days 10] [--sim v7]      (Hollowmouth, town 3, has all six rig jobs)
import {measureTown} from "../src/game/frontier/match/measure.js";
import {RIG_JOBS, JOB_GOOD, outputRow, timeRow, formatTable} from "../src/game/frontier/match/table.js";
import {workRow} from "../src/game/frontier/match/worktime.js";

/** Pure function. The value after `--name` in argv, or the default. @example argOf(["--days", "5"], "days", 10) // 5 */
const argOf = (argv, name, fallback) => { const i = argv.indexOf("--" + name); return i < 0 ? fallback : isNaN(fallback) ? argv[i + 1] : Number(argv[i + 1]); };

const townId = argOf(process.argv, "town", 3), days = argOf(process.argv, "days", 10), simId = argOf(process.argv, "sim", "v7");
const limited = measureTown({simId, townId, days}), unlimited = measureTown({simId, townId, days, unlimited: true});
const all = limited.records, workersOf = job => all.filter(r => r.job === job).length; // people of the job seen in the run (the town stays about the same size over ten days)
const outputs = RIG_JOBS.map(job => outputRow(job, workersOf(job), days, limited.produced1[JOB_GOOD[job]] - limited.produced0[JOB_GOOD[job]], limited.tally[job] ?? {}, unlimited.tally[job] ?? {}));
const times = {everyone: timeRow(all), ...Object.fromEntries(RIG_JOBS.map(j => [j, timeRow(all.filter(r => r.job === j))]))};
const gap = {mean: all.reduce((s, r) => s + r.gapSum, 0) / all.reduce((s, r) => s + r.samples, 0), max: Math.max(...all.map(r => r.gapMax))};
const stuck = limited.head.rt.events.filter(e => e.kind === "stuck").length;
const walkSum = key => all.reduce((s, r) => s + r.walk[key], 0), stuckPeople = new Set(limited.head.rt.events.filter(e => e.kind === "stuck").flatMap(e => e.actors)).size;
console.log(`STANDING LINES (watch them go to zero): cannot reach where their day sends them ${stuckPeople} of ${all.length} villagers; plan jumps per person-day ${(walkSum("planJumps") / all.length / days).toFixed(1)} (${(walkSum("planJumpBlocks") / all.length / days).toFixed(0)} blocks); body-vs-plan distance ${gap.mean.toFixed(1)} blocks mean, ${gap.max.toFixed(0)} max; body jumps per person-day ${(walkSum("jumps") / all.length / days).toFixed(2)}`);
for (const line of formatTable({town: limited.head.town.name, days, simId, outputs, times, stuck, gap})) console.log(line);
console.log("\nMEASURED WORK TIME per worker-day, by source (limited run): rig events = spans between plan events with the body at the stand; events at stand / all events");
for (const job of RIG_JOBS) { const w = workRow(all, job, days); if (w.workers) console.log(`  ${job.padEnd(10)} workers ${w.workers}  rig events ${w.rigSecondsPerWorkerDay.toFixed(1)} s  events with body at stand ${w.atStand} of ${w.events}`); }

const sum = (list, key) => list.reduce((s, r) => s + r.walk[key], 0), W = k => sum(all, k);
console.log(`\nWALKING, exactly (all ${all.length} people, ${days} days): the plan's spot moved ${W("planBlocks").toFixed(0)} blocks while the plan said walking; the bodies walked ${W("bodyBlocks").toFixed(0)} blocks.`);
console.log(`  seconds the plan said walking ${W("planMoving")}, the body was moving ${W("bodyMoving")}; both ${W("both")}, plan only ${W("planOnly")} (plan walks, body stands: the body has not yet set off or has already arrived), body only ${W("bodyOnly")}.`);
console.log(`  body RAN (faster than its own pace: the catch-up, at most 1.5 x pace in bodies.js): ${W("running")} seconds, ${W("runBlocks").toFixed(0)} blocks of the walk. Jumps (a move faster than 5 blocks per second in one tick, a teleport): ${W("jumps")} times, ${W("jumpBlocks").toFixed(0)} blocks.`);
console.log(`  the PLAN's own spot jumped more than a block in a tick without walking: ${W("planJumps")} times, ${W("planJumpBlocks").toFixed(0)} blocks (a leg changes and the plan puts the person somewhere else).`);
const placeless = {};
for (const e of limited.head.entries) if (RIG_JOBS.includes(e.person.job) && !e.places.work) placeless[e.person.job] = (placeless[e.person.job] ?? 0) + 1;
console.log("workers whose job has NO place in the world (no workshop, pit or field lot of that job in the plan: they stay at home all day while the sim credits their output):", JSON.stringify(placeless));
console.log(`\n(${limited.seconds.toFixed(0)} s + ${unlimited.seconds.toFixed(0)} s to run ${days} game days twice for ${all.length} villagers in node, no browser)`);

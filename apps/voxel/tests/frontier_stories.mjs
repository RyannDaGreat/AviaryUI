// Frontier story detectors (harness/stories.js): unit checks on hand-made events, then how often each owner story fires in an
// iteration (default v1) over a seed pool, plus forced-hazard runs. The detector checks gate the exit code; story frequencies are
// evidence for the report: a story that never fires is printed as MISSING and only fails the run with --strict.
// Run: node tests/frontier_stories.mjs [--iteration v1] [--seeds 8] [--years 60] [--strict]
import {iterations} from "../src/game/frontier/index.js";
import {STORIES, countStories, causedBy} from "../src/game/frontier/harness/stories.js";

const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const ITER = arg("iteration", "v1"), SEEDS = +arg("seeds", 8), YEARS = +arg("years", 60), STRICT = process.argv.includes("--strict");
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const ev = (kind, o = {}) => ({day: 0, kind, town: 0, actors: [], cause: -1, text: kind, data: {}, ...o});

// ---- detectors on hand-made event lists
check(causedBy([ev("hazard"), ev("building_destroyed", {cause: 0}), ev("bounty_posted", {cause: 1})], 2, e => e.kind === "hazard"), "causedBy follows a chain");
check(!causedBy([ev("hazard"), ev("bounty_posted")], 1, e => e.kind === "hazard"), "causedBy needs a link");
{
  const e = [ev("festival", {data: {phase: "announce"}}), ev("trip_start", {cause: 0}), ev("trip_start")];
  check(STORIES.fireworks_trip.find(e).join() === "1", "fireworks_trip: only the trip caused by a festival");
}
{
  const e = [ev("raid", {day: 1}), ev("bounty_posted", {day: 5, data: {kind: "guard"}}), ev("job_change", {day: 9, data: {to: "guard"}}), ev("job_change", {day: 9, town: 1, data: {to: "guard"}})];
  check(STORIES.raid_guards.find(e).join() === "2", "raid_guards: raid -> guard post -> new guard, same town");
}
{
  const e = [ev("hazard", {data: {hazard: "tornado"}}), ev("bounty_posted", {cause: 0, data: {kind: "repair"}}), ev("hazard", {data: {hazard: "zombies"}}), ev("bounty_posted", {cause: 2, data: {kind: "repair"}})];
  check(STORIES.tornado_builders.find(e).join() === "1", "tornado_builders: tornado-caused repair bounty only");
}
{
  const e = [ev("skill_milestone", {actors: [4], data: {job: "musician"}}), ev("hired", {actors: [4], data: {role: "musician"}}), ev("hired", {actors: [5], data: {role: "musician"}})];
  check(STORIES.musician_hired.find(e).join() === "1", "musician_hired: hired after a musician milestone");
}
check(STORIES.library_demand.find([ev("bounty_filled", {data: {kind: "book"}}), ev("bounty_filled", {data: {kind: "deliver"}})]).join() === "0", "library_demand: book bounty filled");

// ---- frequencies in an iteration
const iteration = iterations[ITER];
if (!iteration) throw new Error("unknown iteration " + ITER);
const total = Object.fromEntries(Object.keys(STORIES).map(k => [k, 0])), seedsWith = {...total};
for (let s = 0; s < SEEDS; s++) {
  const sim = iteration.create("s" + s);
  sim.step(YEARS * sim.snapshot().daysPerYear);
  const c = countStories(sim.events(0));
  for (const k in c) { total[k] += c[k]; if (c[k]) seedsWith[k]++; }
  console.log("seed s" + s, JSON.stringify(c));
}
// forced hazards: a storm or tornado on day 30 in every town whose biome allows one (iterations without command() skip this)
const forced = Object.fromEntries(Object.keys(STORIES).map(k => [k, 0]));
for (let s = 0; s < SEEDS; s++) {
  const sim = iteration.create("f" + s);
  if (!sim.command) break;
  sim.step(30);
  for (const t of sim.snapshot().towns) for (const hazard of ["tornado", "storm"]) {
    try { sim.command({kind: "hazard", hazard, town: t.id}); } catch (e) { if (!/cannot happen/.test(e.message)) throw e; }
  }
  sim.step(60);
  const c = countStories(sim.events(0));
  for (const k in c) forced[k] += c[k];
}
console.log("\n| story | owner idea | total in " + SEEDS + " seeds x " + YEARS + " y | seeds with it | forced-hazard runs |\n|---|---|---|---|---|");
for (const k in STORIES) console.log("| " + k + " | " + STORIES[k].owner + " | " + total[k] + " | " + seedsWith[k] + "/" + SEEDS + " | " + forced[k] + " |");
const missing = Object.keys(STORIES).filter(k => total[k] + forced[k] === 0);
console.log(missing.length ? "MISSING (never fired): " + missing.join(", ") : "every story fired at least once");
if (STRICT) check(missing.length === 0, "every story fires (--strict)");

console.log(failed ? failed + " FAILED" : "all passed");
process.exit(failed ? 1 : 0);

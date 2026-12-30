// Frontier runtime: one system throwing does not stop the ones after it, and the failure is reported once per cause (world/systems.js runSteps).
// Run: node tests/frontier_systems.mjs
import {runSteps, guarded} from "../src/game/frontier/world/systems.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const ran = [], reports = [], seen = new Set(), report = (name, error) => reports.push(`${name}: ${error.message}`);
const boom = message => () => { throw new Error(message); };
const steps = [["first", () => ran.push("first")], ["bad", boom("no open cell")], ["last", () => ran.push("last")]];

check(runSteps(steps, seen, report) === 1 && ran.join() === "first,last", "a system that throws does not stop the ones after it");
check(reports.join("|") === "bad: no open cell", "the failure is reported, with the system's name");
runSteps(steps, seen, report); runSteps(steps, seen, report);
check(reports.length === 1 && ran.length === 6, "the same cause on the next frames is not reported again, and the others still run every frame");
runSteps([["bad", boom("another cause")]], seen, report);
runSteps([["other", boom("no open cell")]], seen, report);
check(reports.join("|") === "bad: no open cell|bad: another cause|other: no open cell", "a new message or a new system is a new cause and is reported");
check(runSteps([["ok", () => {}]], seen, report) === 0, "a frame with no failure returns 0");

// the loud default: it must reach the page's uncaught-error handler, not only the console
const logged = [], timers = [], realError = console.error, realTimeout = globalThis.setTimeout;
console.error = (...args) => logged.push(args.join(" "));
globalThis.setTimeout = fn => timers.push(fn);
runSteps([["wayfarers", boom("frontier pathfind: no open cell")]], new Set());
console.error = realError; globalThis.setTimeout = realTimeout;
let rethrown = null;
try { timers[0](); } catch (e) { rethrown = e; }
check(logged.length === 1 && logged[0].includes("wayfarers") && rethrown?.message === "frontier pathfind: no open cell", "the default report logs the system's name and throws the error again from a timer (uncaught, never silent)");

// guarded: one part of a system (one villager, one town) fails inside it; the caller gets the fallback, the cause is reported once
{
  const told = [], gSeen = new Set(), tell = (name, error) => told.push(`${name}: ${error.message}`);
  const results = [1, 2, 3].map(n => guarded("avatar fisher", () => { if (n === 2) throw new Error("no landing"); return n; }, gSeen, () => "stays", tell));
  check(results.join() === "1,stays,3", "guarded: the part that throws gets the fallback, the others return their own result");
  check(told.join("|") === "avatar fisher: no landing", "guarded: the failure is reported, with the part's name");
  guarded("avatar fisher", boom("no landing"), gSeen, () => null, tell); guarded("avatar fisher", boom("no landing"), gSeen, () => null, tell);
  check(told.length === 1, "guarded: the same cause again is not reported again");
  guarded("avatar fisher", boom("another"), gSeen, () => null, tell);
  check(told.length === 2, "guarded: a new cause is reported");
}

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all frontier systems checks pass");

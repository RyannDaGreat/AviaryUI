// The dark stop in a rig with a real day cycle (match/daycycle.js: the game's mobs.skyScale from the sun): work outdoors ends when the light at the work falls to the game's DARK_SPAWN or under (bodies.js),
// unless a real light is placed. The headless world alone has full light all day (no dark). Run: node tests/frontier_dark.mjs [townId] [days]
import {skyScaleAt} from "../src/game/frontier/match/daycycle.js";
import {measureTown} from "../src/game/frontier/match/measure.js";
import {DARK_SPAWN} from "../src/game/enemies/night.js";
import {untilFarm, needStop, DARK_SHARE} from "../src/game/frontier/world/day/tasks.js";
import {newRun, stepRun, currentOf} from "../src/game/frontier/world/day/run.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); return ok; };
check(skyScaleAt(0.25) === 1 && skyScaleAt(0.75) === 0.15, "the game's daylight: 1 at noon, 0.15 at night");
check(skyScaleAt(0.5) < 1 && skyScaleAt(0.55) <= skyScaleAt(0.5), "it has fallen by sunset and does not rise after");
const SKY_FULL = 15;
const dark = SKY_FULL * (0.15 + 0.85 * 0) <= DARK_SPAWN;
check(dark, `open sky at night is under the dark line (${(SKY_FULL * 0.15).toFixed(2)} <= ${DARK_SPAWN})`);

{ // a farmer's work stretch is cut by the dark like anyone's, and carries on where a lamp keeps the light (the body says "dark" only when the light at the work is at or under the dark line: bodies.js)
  const farmTasks = untilFarm([{id: "w:go", kind: "go", leg: 1, deadline: 90, place: {doing: "works"}}, {id: "w:work", kind: "work", leg: 1, deadline: 90, total: Infinity, place: {doing: "works", round: {byDay: () => 0}}}, {id: "s:go", kind: "go", leg: 5, deadline: 99, place: {meal: true}}, {id: "s:eat", kind: "eat", leg: 5, deadline: 99, total: 5, place: {meal: true}}]);
  check(farmTasks[1].until === true && !farmTasks[0].until, "a farmer's round work task is marked until (the need stops apply)");
  const arrive = {arrived: true}, working = {arrived: false, blocked: false, interrupt: null, windDone: true};
  const lit = newRun({id: 1, k: 0, tasks: farmTasks.map(t => ({...t})), now: 0, delay: 0}), unlit = newRun({id: 2, k: 0, tasks: farmTasks.map(t => ({...t})), now: 0, delay: 0});
  for (const run of [lit, unlit]) { stepRun(run, 1, arrive); stepRun(run, 10, working); }
  stepRun(lit, 10, {...working, stop: needStop(50, 100, 5, false, {hunger: 15}, false, 0.7)}); // beside a placed lamp: the light at the work stays above the dark line, the body says no dark, and it is before the lamp-lit bedtime
  stepRun(unlit, 10, {...working, stop: needStop(50, 100, 5, true, {hunger: 15}, false)}); // in the field with no lamp: the body says dark
  check(currentOf(lit).id === "w:work" && lit.outcome.stopped.length === 0, "a farmer beside a lamp carries on working");
  check(currentOf(unlit).id !== "w:work" && unlit.outcome.stopped[0]?.why === "dark", "a farmer in a field with no lamp stops at dark and goes home");
}

if (process.env.QUICK) { console.log(failed ? `${failed} FAILED` : "all ok (quick)"); process.exit(failed ? 1 : 0); }
globalThis.__frontierEmergent = "all";
const [, , townArg = "3", daysArg = "2"] = process.argv;
const stretchesOf = run => run.head.av.emergent.outcomes.flatMap(o => o.stretches.map(s => ({why: s.why, share: s.at / run.head.rt.g.ages.daySeconds}))); // every work stretch's stop cause and the share of the routine day it ended at
const stopsOf = stretches => { const by = {}; for (const s of stretches) by[s.why] = (by[s.why] ?? 0) + 1; return by; };
const fullStretches = stretchesOf(measureTown({simId: "v8", townId: Number(townArg), days: Number(daysArg), emergent: "all"}));
const cycleStretches = stretchesOf(measureTown({simId: "v8", townId: Number(townArg), days: Number(daysArg), emergent: "all", dayCycle: true}));
const full = stopsOf(fullStretches), cycle = stopsOf(cycleStretches);
console.log("stops with full light:", JSON.stringify(full), "| with the day cycle:", JSON.stringify(cycle));
check((full.dark ?? 0) === 0, "full light all day: nobody stops for the dark");
// Under the light rule (the game's day) a body budgets the walk home against the real dark (tasks.js DARK_SHARE) and sets off in time: the dark stop is the backstop of a body caught at work with no light, so a town
// with the day cycle ends its work by "home", before the dark, and nobody is caught by it. (The earlier assertion "the dark stops some work" held for the removed sunset rule, which walked people home in the dark.)
check(cycleStretches.length > 0 && cycleStretches.every(s => s.why === "home" || s.why === "hungry"), "with the day cycle: every work stretch ends by the walk home (or hunger), nobody is caught by the dark");
check(cycleStretches.every(s => s.share <= DARK_SHARE), "with the day cycle: no work stretch ends after the real dark");
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);

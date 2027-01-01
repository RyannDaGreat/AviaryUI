// Supper as company (world/day/supper.js, emergent.js chooseSupper/decideMeal): the choice at dusk by kindness x greed x store level, the table seconds apart from eating, the items counted.
// Run: node tests/frontier_supper.mjs [days] [townId...]   (QUICK=1: the pure part only). Towns of the v9 sim (0 Ashglade, 2 Glenrock, 4 Dunfell: 27 people each); the emergent switch is on for everyone.
import {joinChance, levelOf, storeLevelOf, daysOfNeed, JOIN_CELLS} from "../src/game/frontier/world/day/supper.js";
import {needStop} from "../src/game/frontier/world/day/tasks.js";
import {newOutcome, newRun, stepRun} from "../src/game/frontier/world/day/run.js";
import {pointsPerUnit, serving} from "../src/game/frontier/world/day/hunger.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); return ok; };
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

// the pure part: levels, not a line
check(levelOf(0.1) === "low" && levelOf(0.5) === "mid" && levelOf(0.9) === "high", "traits read as levels at 0.1 / 0.5 / 0.9");
check(storeLevelOf(1) === "low" && storeLevelOf(10) === "full", "a store is low under 3 days of need, else full");
check(Object.keys(JOIN_CELLS).length === 18, "18 measured cells: 3 kindness x 3 greed x 2 store levels");
check(joinChance({kindness: 0.5, greed: 0.5, store: "full", friendsFree: true}) === 0.51 && joinChance({kindness: 0.9, greed: 0.1, store: "low", friendsFree: true}) === 0.5, "a person's chance is their measured cell");
check(joinChance({kindness: 0.9, greed: 0.5, store: "full", friendsFree: false}) === 0, "friends busy: nobody joins");
check(Object.entries(JOIN_CELLS).filter(([k]) => k.endsWith("/full")).every(([k, p]) => p >= JOIN_CELLS[k.replace("/full", "/low")]), "in every cell more join with a full store than a low one");
check(near(daysOfNeed({bread: 10}, pointsPerUnit(), 20, 5.69), 192 / 113.8), "days of need: the loaves' points over what the people pay");
check(needStop(46, 100, 5, false, {hunger: 15}, false) === "home" && needStop(46, 100, 5, false, {hunger: 15}, false, 0.7) === null, "a person who works on by lamp is not stopped by the sunset");
check(needStop(70, 100, 5, false, {hunger: 15}, false, 0.7) === "home" && needStop(60, 100, 5, true, {hunger: 15}, false, 0.7) === "dark", "but is by the bedtime stopgap, and by the dark");
{ // a table sit counts as "table", not "eat"
  const run = newRun({id: 1, k: 0, tasks: [{id: "s:go", kind: "go", deadline: 50}, {id: "s:eat", kind: "eat", deadline: 90, total: 10, account: "table"}], now: 0, delay: 0});
  stepRun(run, 1, {arrived: true}); stepRun(run, 10, {arrived: false, blocked: false, interrupt: null});
  check(run.outcome.seconds.table === 10 && run.outcome.seconds.eat === 0 && run.outcome.eaten.length === 0, "table seconds are apart from eating seconds, and nothing eaten is recorded");
  check(newOutcome(1, 0).seconds.table === 0, "an outcome has table seconds");
}

if (!process.env.QUICK) {
  const {measureTown} = await import("../src/game/frontier/match/measure.js");
  const [, , daysArg = "5", ...townArgs] = process.argv, towns = townArgs.length ? townArgs.map(Number) : [0, 2, 4];
  globalThis.__frontierEmergent = "all";
  const outcomes = [], people = new Map(), households = new Map();
  for (const townId of towns) {
    const run = measureTown({simId: "v9", townId, days: Number(daysArg), emergent: "all", dayCycle: !!process.env.DAYCYCLE}), em = run.head.av.emergent;
    for (const e of run.head.entries) { people.set(e.person.id, e.person); const lot = run.head.av.homeFacts(e).lot; if (lot) households.set(e.person.id, lot); }
    outcomes.push(...em.outcomes);
  }
  const days = outcomes.filter(o => o.supper);
  console.log(`towns ${towns}: ${people.size} people, ${days.length} person-days with a supper choice, ${days.filter(o => !o.supper.friendsFree).length} with no free company`);
  const share = rows => rows.filter(o => o.supper.joins).length / (rows.length || 1), mean = rows => rows.reduce((s, o) => s + o.supper.chance, 0) / (rows.length || 1);
  const SIGMAS = 3; // the draw is a coin per person-day: a share is within 3 standard errors of the chance drawn
  const within = rows => rows.length < 1 || Math.abs(share(rows) - mean(rows)) <= SIGMAS * Math.sqrt(mean(rows) * (1 - mean(rows)) / rows.length) + 1e-9;
  const levels = (o, key) => levelOf(o.supper[key === "kind" ? "kindness" : "greed"]);
  for (const k of ["low", "mid", "high"]) {
    const free = days.filter(o => levels(o, "kind") === k && o.supper.friendsFree), busy = days.filter(o => levels(o, "kind") === k && !o.supper.friendsFree), cells = {};
    for (const o of free) (cells[`${levels(o, "greed")}/${storeLevelOf(o.supper.days ?? Infinity)}`] ??= []).push(o);
    console.log(`kindness ${k}: free ${free.length} (intended ${mean(free).toFixed(2)}, joined ${share(free).toFixed(2)}), no free company ${busy.length}; by greed/store: ` + Object.entries(cells).map(([c, rows]) => `${c} n=${rows.length} intended ${mean(rows).toFixed(2)} joined ${share(rows).toFixed(2)}`).join(" | "));
    check(within(free), `kindness ${k}: the share who joined is the chance drawn, within 3 standard errors`);
  }
  const lowStore = days.filter(o => o.supper.days !== null && storeLevelOf(o.supper.days) === "low");
  console.log(`person-days with a low store (under 3 days of need): ${lowStore.length}; stores seen (days of need) min ${Math.min(...days.map(o => o.supper.days)).toFixed(1)} max ${Math.max(...days.map(o => o.supper.days)).toFixed(1)}`);
  const table = days.filter(o => o.seconds.table > 0), byHouse = new Map();
  for (const o of days) { const h = households.get(o.id); if (!h) continue; const r = byHouse.get(h) ?? {table: 0}; r.table += o.seconds.table; byHouse.set(h, r); }
  const withTable = [...byHouse.values()].filter(h => h.table > 0).length;
  console.log(`person-days with table seconds ${table.length} of ${days.length}; households with table seconds ${withTable} of ${byHouse.size}`);
  check(withTable > byHouse.size / 2, "table seconds above 0 for most households");
  const sec = k => outcomes.reduce((s, o) => s + o.seconds[k], 0) / (outcomes.length || 1);
  console.log(`seconds per person-day: eat ${sec("eat").toFixed(0)} table ${sec("table").toFixed(0)} work ${sec("work").toFixed(0)} walk ${sec("walk").toFixed(0)} stay ${sec("stay").toFixed(0)}`);
  const points = o => Object.entries(o.items).reduce((s, [item, c]) => s + c * (item === "bread" ? serving("bread").points : item === "cooked_fish" ? serving("fish").points : (() => { throw new Error(`an item that is no meal was eaten: ${item}`); })()), 0);
  check(outcomes.every(o => near(points(o), o.eatenPoints ?? 0)), "items counted: the points of the items of every day are the points eaten");
  check(outcomes.every(o => Object.values(o.items).reduce((s, c) => s + c, 0) === o.eaten.filter(x => x.item).length), "items counted: every item of a day was one meal that ate it");
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);

// Frontier crop cycle (world/farming.js, world/fieldpaint.js): the field's picture is the stated function of the sim day and the sim's amounts.
// Run: node tests/frontier_farm.mjs
import {FARM_SEASON as F3} from "../src/game/frontier/v3/data.js";
import {FARM_SEASON as F7, BLIGHT as B7, DAYS_PER_YEAR} from "../src/game/frontier/v7/data.js";
import {FARM_SEASON as F8, BLIGHT as B8} from "../src/game/frontier/v8/data.js";
import {fieldClock, seasonFactor, stageAt, cellsOf, fieldState, dayTasks, tasksOf, opResult, farmersPerField, STAGES, CYCLE_UNITS, isWinter} from "../src/game/frontier/world/farming.js";
import {fieldBlocks, lookOf, LOOKS, fieldItems, snowLies, fieldFarmers} from "../src/game/frontier/world/fieldpaint.js";
import {ID} from "../src/game/blocks.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const lot = {x0: 10, z0: 20, x1: 16, z1: 26, face: "s"};
const N = cellsOf(lot).length;

check(JSON.stringify(F3) === JSON.stringify(F7) && JSON.stringify(F7) === JSON.stringify(F8), "the seasonal farm factor is the same in v3, v7 and v8 (the field clock imports v7's)");
check(JSON.stringify(B7) === JSON.stringify(B8), "the blight rule is the same in v7 and v8");
check(Math.abs(F7.reduce((a, b) => a + b, 0) * 3 - CYCLE_UNITS) < 1e-9 && STAGES.reduce((a, s) => a + s.units, 0) === CYCLE_UNITS, "a year of the sim's factors, and the stages, each add up to the cycle");

// exact after jumps: the clock at any day equals the days' factors added one by one
let sum = 0, exact = true;
for (let d = 0; d < 5 * DAYS_PER_YEAR; d++) { if (Math.abs(fieldClock(d) - sum) > 1e-9) exact = false; sum += seasonFactor(d); }
check(exact, "fieldClock(day) is the sum of the sim's seasonal factors over the days before it (a jump lands exactly)");
check(JSON.stringify(fieldState(lot, 1200, 2)) === JSON.stringify(fieldState(lot, 1200, 2)) && JSON.stringify(fieldState(lot, 1200, 2)) === JSON.stringify(fieldState(lot, 1200 - 10 * DAYS_PER_YEAR, 2)), "the picture on a day is the same however it was reached, and a year later it is the same again");

// monotone within a cycle: each cell goes round the stages in order and never backwards
let monotone = true;
for (let k = 0; k < N; k++) {
  let last = null, rounds = 0;
  for (let d = 0; d < 3 * DAYS_PER_YEAR; d++) {
    const idx = STAGES.findIndex(s => s.id === fieldState(lot, d, 1).stages[k]);
    if (last !== null && idx !== last && idx !== (last + 1) % STAGES.length && !(idx === (last + 2) % STAGES.length && seasonFactor(d - 1) > 1)) monotone = false; // a summer day of 1.3 units may pass over a 1-unit stage
    if (last !== null && idx < last) rounds++;
    last = idx;
  }
  if (rounds < 2) monotone = false; // three years: it came round about three times
}
check(monotone, "every cell goes round the cycle in order, three years round about three times");

// rotation: at any day the field shows several stages at once, and every stage is seen over a year
let rotates = true;
for (let d = 0; d < DAYS_PER_YEAR; d++) if (new Set(fieldState(lot, d, 1).stages).size < 3) rotates = false;
check(rotates, "the field always shows at least three stages at once (a continuous rotation across the cells)");
const seen = new Set(); for (let d = 0; d < DAYS_PER_YEAR; d++) fieldState(lot, d, 1).stages.forEach(s => seen.add(s));
check(seen.size === STAGES.length, "all " + STAGES.length + " stages are seen on a field in one year");

// the work agrees with the sim's pace: reaps in a year = cells; reaps per day follow the factor
let reaps = 0; const byDay = [];
for (let d = 0; d < DAYS_PER_YEAR; d++) { const n = dayTasks(lot, d, 1).filter(t => t.ops.includes("reap")).length; reaps += n; byDay.push(n); }
check(reaps === N, `every cell is reaped once a year (${reaps} reaps for ${N} cells)`);
const SEASON_TOLERANCE = 1 / N; // the share of a season's reaps is a whole number of cells out of N (one cell of the field is the least it can be off)
let yearReaps = 0, winterReaps = 0, summerReaps = 0;
for (let y = 0; y < 20; y++) for (let d = 0; d < DAYS_PER_YEAR; d++) { const n = dayTasks(lot, y * DAYS_PER_YEAR + d, 1).filter(t => t.ops.includes("reap")).length; yearReaps += n; if (isWinter(d)) winterReaps += n; if (d >= 3 && d < 6) summerReaps += n; }
check(Math.abs(winterReaps / yearReaps - (0.5 * 3) / CYCLE_UNITS) < SEASON_TOLERANCE && Math.abs(summerReaps / yearReaps - (1.3 * 3) / CYCLE_UNITS) < SEASON_TOLERANCE, `reaps by season follow FARM_SEASON (winter ${(winterReaps / yearReaps).toFixed(2)} vs 0.13, summer ${(summerReaps / yearReaps).toFixed(2)} vs 0.33 of the year's)`);

// tasks join the morning's picture to the next day's: apply the ops, then growth, and you get tomorrow
let joined = true;
for (let d = 0; d < 2 * DAYS_PER_YEAR && joined; d++) {
  const now = fieldState(lot, d, 1).stages, next = fieldState(lot, d + 1, 1).stages, tasks = dayTasks(lot, d, 1), worked = new Map(tasks.map(t => [t.k, t.ops]));
  now.forEach((s, k) => {
    if (s === next[k]) { if (worked.has(k)) joined = false; return; } // no change: no task
    const ops = worked.get(k) ?? [], idx = STAGES.findIndex(x => x.id === next[k]);
    const growth = STAGES[idx].op === null; // the new stage comes by growing (sprout, young, ripe) or by an op
    if (!growth && !(ops.length && opResult(ops.at(-1)) === next[k])) joined = false;
    if (growth && ops.length && !STAGES.slice(idx - 3, idx).some(x => x.op && x.op === ops.at(-1))) joined = false;
  });
}
check(joined, "the day's tasks are exactly the changes that need a farmer, and the last op of a cell leads to tomorrow's stage");

// who works: nobody works a field with no farmer
check(dayTasks(lot, 100, 0).length === 0 && fieldState(lot, 100, 0).fallow && fieldState(lot, 100, 0).stages.length === 0, "a field with no farmer lies fallow and has no work");
check(JSON.stringify(farmersPerField(3, 7)) === "[3,2,2]" && farmersPerField(2, 0).every(n => n === 0), "farmers are dealt over the field lots in turn");
const all = dayTasks(lot, 100, 3), dealt = [0, 1, 2].flatMap(t => tasksOf(all, t, 3));
check(dealt.length === all.length && new Set(dealt.map(t => t.k)).size === all.length, "every task goes to exactly one of the field's farmers");
check(fieldFarmers({lots: [{kind: "workplace:farmer"}, {kind: "house"}, {kind: "workplace:farmer"}]}, [{job: "farmer", age: 30}, {job: "farmer", age: 40}, {job: "farmer", age: 9}, {job: "smith", age: 30}]).get(0) === 1, "children and other trades are not field farmers");

// blight: the sim says so, the field shows it
const blighted = fieldState(lot, 100, 1, 105), clear = fieldState(lot, 100, 1, 99), none = fieldState(lot, 100, 1);
check(blighted.blight && !clear.blight && !none.blight, "a blight shows while the sim's blightUntil is ahead of the day");
const ripe = lookOf("ripe", {blight: true, snow: false}), green = lookOf("young", {blight: false, snow: false});
check(ripe.above === "dry_brush" && green.above === "crop_wheat_young" && lookOf("stubble", {blight: true, snow: false}).above === LOOKS.stubble.above, "a blight withers the standing crop and leaves bare ground alone");
check(JSON.stringify(fieldBlocks(lot, blighted, {snow: false})) !== JSON.stringify(fieldBlocks(lot, clear, {snow: false})), "the painted blocks differ with a blight");

// winter snow, and every block the painter names exists
check(snowLies(10, "plains") && !snowLies(4, "plains") && !snowLies(10, "desert"), "snow lies on the fields in winter, not in summer, not on sand");
check(lookOf("stubble", {blight: false, snow: true}).above === "snow_layer_1" && lookOf("ripe", {blight: false, snow: true}).above === "crop_wheat", "snow covers bare stubble but not standing grain");
const keys = new Set(fieldBlocks(lot, {fallow: false, blight: true, stages: STAGES.map(s => s.id).concat(Array(N).fill("ripe")).slice(0, N)}, {snow: true}).flatMap(b => (b[3] ? [b[3]] : [])));
for (const l of Object.values(LOOKS)) { keys.add(l.ground); if (l.above) keys.add(l.above); }
check([...keys].every(k => ID[k] !== undefined), "every block key the field painter uses is a real block (" + [...keys].join(", ") + ")");

// the live items: one per field, a new picture each day, paints through put
const plan = {towns: [{id: 0, biome: "plains", lots: [{kind: "house"}, {...lot, kind: "workplace:farmer"}]}]};
const peopleOf = {0: [{job: "farmer", age: 30}]}, snapAt = day => ({day, towns: [{id: 0, blightUntil: -1}]});
const a = fieldItems(plan, snapAt(100), peopleOf), b = fieldItems(plan, snapAt(100), peopleOf), c = fieldItems(plan, snapAt(101), peopleOf);
check(a.length === 1 && a[0].sig === b[0].sig && a[0].sig !== c[0].sig, "a field has one repaint item; its picture is the same within a day and new the next");
let writes = 0; a[0].paint(() => { writes++; });
check(writes === fieldBlocks(lot, fieldState(lot, 100, 1), {snow: false}).length && writes < 100, `a field repaint writes ${writes} blocks`);

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);

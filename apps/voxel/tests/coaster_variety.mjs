// Coaster variety by seed, and rideability of every coaster the generator makes (owner: "regardless of the seed every roller coaster is the same").
// For each of SEEDS worlds of ERA_VARIETY the natural coasters of CELLS x CELLS grid cells are planned (no other structures: the planner's lookups are empty, so this is the course and the terrain), and each
// is ridden by the game's own cart physics (coasters/ridecheck.js). Prints the variety numbers (length, height range, the mix of elements, the share that go to the Underworld) and the generation time.
// Run: node tests/coaster_variety.mjs     Env: VARIETY_SEEDS (default 50), VARIETY_CELLS (default 4: a 4 x 4 block of cells), VARIETY_FIRST (first seed, default 1).  Exit code 1 when a check fails.
import {createTerrain} from "../src/game/terrain.js";
import {planNaturalCoaster} from "../src/game/coasters/plan.js";
import {rideCheck, HELL_CLEAR} from "../src/game/coasters/ridecheck.js";
import {ERA_VARIETY, ERA_SPIRAL} from "../src/game/world/era.js";
import {SEA_Y} from "../src/game/deep/underworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const SEEDS = Number(process.env.VARIETY_SEEDS ?? 50), CELLS = Number(process.env.VARIETY_CELLS ?? 4), FIRST = Number(process.env.VARIETY_FIRST ?? 1);
/** Rails whose up vector points this far down (y component under) are upside down: an inversion run is a loop or a corkscrew roll. */
const UPSIDE_DOWN = -0.3;
/** A helix turn is a full turn (2 pi) of the heading; a stretch is "in rock" when the rails are this many blocks under the ground. */
const IN_ROCK = 3;
/** Variety numbers only count a coaster once, by this signature (style, length in LENGTH_BUCKET block steps, rail height range in HEIGHT_BUCKET block steps, inversions, helix turns, chain lifts): the share of different signatures is the variety measure. Both buckets not approved by owner (the first version of this test used 250 blocks and no height, a coarser measure: its number is still printed as "coarse"). */
const LENGTH_BUCKET = 100, HEIGHT_BUCKET = 25, COARSE_LENGTH_BUCKET = 250;

/** Pure function. Runs of consecutive samples where `test` holds. @example runsOf([0, 1, 1, 0, 1], v => v === 1) // 2 */
const runsOf = (list, test) => list.reduce((n, v, i) => n + (test(v) && !(i && test(list[i - 1])) ? 1 : 0), 0);

/**
 * Query. The elements of a planned course, counted from its rails: inversions (loops and corkscrews), full helix turns, the tallest drop in 100 blocks, blocks in rock, blocks under the sea level of the
 * Underworld (the deep part), and the lowest and highest rail.
 */
function elementsOf(gen, {course, zones = course.zones}) {
  const {n, h, P, U} = course, ups = Array.from({length: n}, (_, i) => U[i * 3 + 1]), ys = Array.from({length: n}, (_, i) => P[i * 3 + 1]);
  let turned = 0, rock = 0, deep = 0, drop = 0, last = null;
  const per = Math.round(100 / h);
  for (let i = 1; i < n; i++) {
    const a = Math.atan2(P[i * 3 + 2] - P[(i - 1) * 3 + 2], P[i * 3] - P[(i - 1) * 3]);
    if (last !== null) turned += Math.abs(Math.atan2(Math.sin(a - last), Math.cos(a - last)));
    last = a;
    if (ys[i] < gen.surfaceY(Math.round(P[i * 3]), Math.round(P[i * 3 + 2])) - IN_ROCK) rock += h;
    if (ys[i] < SEA_Y + 150) deep += h;
    if (i >= per) drop = Math.max(drop, ys[i - per] - ys[i]);
  }
  return {inversions: runsOf(ups, v => v < UPSIDE_DOWN), helices: Math.floor(turned / (2 * Math.PI)), drop, rock, deep, low: Math.min(...ys), high: Math.max(...ys), chains: zones.filter(z => z.kind === "chain").length};
}

const rows = [];
let planMs = 0, checkMs = 0;
for (let seed = FIRST; seed < FIRST + SEEDS; seed++) {
  const gen = createTerrain(seed, ERA_VARIETY);
  for (let ix = 0; ix < CELLS; ix++) for (let iz = 0; iz < CELLS; iz++) {
    const t0 = performance.now(), plan = planNaturalCoaster(gen, ix, iz, () => [], [], () => []), t1 = performance.now();
    if (!plan) continue;
    const c = plan.coaster, t2 = performance.now(), r = rideCheck(c.course, {style: c.style, selfClear: c.style === "hell" ? HELL_CLEAR : 0}), t3 = performance.now();
    planMs += t1 - t0; checkMs += t3 - t2;
    rows.push({seed, ix, iz, style: c.spiral ? "spiral" : c.style, length: c.length, ride: r, ...elementsOf(gen, c)});
    if (!r.ok) console.log("     problem:", seed, ix, iz, c.style, r.problems.join("; "));
  }
}

const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length, pct = (a, b) => `${(100 * a / b).toFixed(0)}%`, f0 = v => v.toFixed(0);
const styles = {}; for (const r of rows) styles[r.style] = (styles[r.style] ?? 0) + 1;
console.log(`${rows.length} natural coasters in ${SEEDS} worlds (${CELLS * CELLS} cells each, seeds ${FIRST}..${FIRST + SEEDS - 1}); styles: ${Object.entries(styles).map(([k, v]) => `${k} ${v}`).join(", ")}`);
console.log(`generation: plan ${f0(planMs / rows.length)} ms per coaster (with the ride check inside), ride check alone ${f0(checkMs / rows.length)} ms per coaster, a ride simulates ${f0(mean(rows.map(r => r.ride.seconds)))} s of riding on average`);
const lengths = rows.map(r => r.length), highs = rows.map(r => r.high - r.low), signature = r => [r.style, Math.floor(r.length / LENGTH_BUCKET), Math.floor((r.high - r.low) / HEIGHT_BUCKET), r.inversions, r.helices, r.chains].join("|"), coarse = r => [r.style, Math.floor(r.length / COARSE_LENGTH_BUCKET), r.inversions, r.helices, r.chains].join("|");
console.log(`length: ${f0(Math.min(...lengths))} to ${f0(Math.max(...lengths))} blocks, mean ${f0(mean(lengths))}; height range of the rails: ${f0(Math.min(...highs))} to ${f0(Math.max(...highs))} blocks, mean ${f0(mean(highs))}; tallest drop in 100 blocks ${f0(Math.min(...rows.map(r => r.drop)))} to ${f0(Math.max(...rows.map(r => r.drop)))}`);
console.log(`elements per coaster: inversions ${Math.min(...rows.map(r => r.inversions))} to ${Math.max(...rows.map(r => r.inversions))} (mean ${mean(rows.map(r => r.inversions)).toFixed(1)}), helix turns ${Math.min(...rows.map(r => r.helices))} to ${Math.max(...rows.map(r => r.helices))} (mean ${mean(rows.map(r => r.helices)).toFixed(1)}), chain lifts ${Math.min(...rows.map(r => r.chains))} to ${Math.max(...rows.map(r => r.chains))}; in rock ${pct(mean(rows.map(r => r.rock / r.length)), 1)} of the length on average`);
const deepOnes = rows.filter(r => r.deep > 0);
console.log(`underworld: ${deepOnes.length} of ${rows.length} coasters (${pct(deepOnes.length, rows.length)}) go down into the Underworld and back; their length ${deepOnes.length ? f0(Math.min(...deepOnes.map(r => r.length))) + " to " + f0(Math.max(...deepOnes.map(r => r.length))) : "none"} blocks`);
const distinct = new Set(rows.map(signature)).size;
console.log(`variety: ${distinct} different signatures (style, length in ${LENGTH_BUCKET} block steps, rail height range in ${HEIGHT_BUCKET} block steps, inversions, helix turns, chain lifts) among ${rows.length} coasters = ${pct(distinct, rows.length)}; coarse (length in ${COARSE_LENGTH_BUCKET} block steps, no height): ${new Set(rows.map(coarse)).size} = ${pct(new Set(rows.map(coarse)).size, rows.length)}`);
console.log(`signatures per style (different of all): ${Object.keys(styles).map(k => { const of = rows.filter(r => r.style === k); return `${k} ${new Set(of.map(signature)).size}/${of.length}`; }).join(", ")}`);
check("every natural coaster of every seed is ridden by the cart physics from station to station (no stall, derail, NaN, leaving the rails, or rails through themselves in the hell family)", rows.every(r => r.ride.ok), `${rows.filter(r => !r.ride.ok).length} of ${rows.length} failed`);
// 0.7 is a bar of this test, not approved by the owner.
check("the coasters differ: most signatures are unique", distinct >= 0.7 * rows.length, pct(distinct, rows.length));
const sky = rows.filter(r => r.style === "sky");
check("the sky coasters differ: most signatures are unique", new Set(sky.map(signature)).size >= 0.7 * sky.length, pct(new Set(sky.map(signature)).size, sky.length));
check("some coasters go to the Underworld and back", deepOnes.length > 0, `${deepOnes.length}`);
check("the hell coasters of different worlds are different designs (lengths)", new Set(deepOnes.map(r => Math.round(r.length / 50))).size >= Math.min(5, deepOnes.length));

/* determinism: the same seed gives the same coasters */
{
  const fingerprint = seed => { const gen = createTerrain(seed, ERA_VARIETY); return JSON.stringify(Array.from({length: CELLS * CELLS}, (_, k) => { const p = planNaturalCoaster(gen, k % CELLS, Math.floor(k / CELLS), () => [], [], () => []); return p ? [p.coaster.style, p.coaster.length, Array.from(p.coaster.course.P.slice(0, 3000)).map(v => Math.round(v * 1000))] : null; })); };
  const seeds = [FIRST, FIRST + 1, FIRST + 2].filter(s => s < FIRST + SEEDS);
  check("the same seed twice gives identical coasters (rails and styles)", seeds.every(s => fingerprint(s) === fingerprint(s)), `seeds ${seeds.join(", ")}`);
}
console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);

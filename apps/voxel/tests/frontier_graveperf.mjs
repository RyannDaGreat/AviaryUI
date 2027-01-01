// The graveyard pick (graveground.js chooseGrave) must give the same place as the plain search, with a small share of the work: worldPlan with fresh ledgers picks every town's graveyard each call, and
// the plain search made worldPlan 20 times slower (0.24 s to 5 s, and 30 s for a town with no street near good ground). Run: node tests/frontier_graveperf.mjs
import {chooseGrave, streetGapOf, distToRect, placesNear, GRAVE_STREET_REACH, GRAVE_SEARCH, GRAVE_TRY_STEP} from "../src/game/frontier/world/graveground.js";
import {iterations} from "../src/game/frontier/index.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {worldPlan} from "../src/game/frontier/world/layout.js";

let failed = 0;
/** Command. Prints ok or FAIL and counts the failures. @example check(1 + 1 === 2, "adds") // prints "ok   adds" */
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

/**
 * Pure function. The plain graveyard search (what chooseGrave was before it was made fast): every place is asked `whyNot`, every good place `gap`.
 * @example plainChoose([[0, 0]], {w: 4, d: 4}, r => (r[0] >= 2 ? null : "west"), () => 0).join() // "2,0,5,3"
 */
function plainChoose(starts, size, whyNot, gap) {
  let best = null;
  for (const [x, z] of starts.flatMap(start => placesNear(start, GRAVE_SEARCH, GRAVE_TRY_STEP))) {
    const rect = [x, z, x + size.w - 1, z + size.d - 1];
    if (whyNot(rect) !== null) continue;
    const g = gap(rect);
    if (g <= GRAVE_STREET_REACH) return rect;
    if (!best || g < best.g) best = {rect, g};
  }
  if (best) return best.rect;
  throw new Error("no ground");
}
/** Pure function. The plain gap: the minimum distance over every lane cell (what streetGapOf was). @example plainGap([[0, 0], [30, 0]])([10, 0, 25, 39]) // 5 */
const plainGap = points => rect => Math.min(...points.map(([x, z]) => distToRect(rect, x, z)));

/** Pure function. A small deterministic random generator (mulberry32). @example rng(1)() < 1 // true */
const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// streetGapOf gives exactly the plain minimum; with `enough` and `limit` it still answers truthfully
{
  const rand = rng(7), int = n => Math.floor(rand() * n);
  let same = 0, wrong = 0, total = 0;
  for (let trial = 0; trial < 60; trial++) {
    const points = Array.from({length: 1 + int(400)}, () => [int(300) - 150, int(300) - 150]), fast = streetGapOf(points), plain = plainGap(points);
    for (let k = 0; k < 40; k++) {
      const x = int(300) - 150, z = int(300) - 150, rect = [x, z, x + 15, z + 39], exact = plain(rect), limit = int(80), enough = int(30);
      total++;
      if (fast(rect) === exact) same++; else wrong++;
      const early = fast(rect, enough, limit);
      if (exact <= Math.min(enough, limit) ? !(early <= enough) : exact <= limit ? !(early === exact || early <= enough) : !(early > limit)) wrong++;
    }
  }
  check(wrong === 0 && same === total, `streetGapOf: the plain minimum for ${total} random rectangles, and honest with enough and limit`);
}

// chooseGrave: the same place as the plain search over random towns, whatever blocks the ground
{
  const rand = rng(11), int = n => Math.floor(rand() * n);
  let same = 0, total = 0;
  for (let trial = 0; trial < 12; trial++) {
    const points = Array.from({length: 1 + int(200)}, () => [int(160) - 80, int(160) - 80]), cx = int(60) - 30, cz = int(60) - 30, wall = 20 + int(30);
    const blocks = Array.from({length: 40}, () => [int(500) - 250, int(500) - 250, 10 + int(80)]); // [x, z, half size] squares of bad ground
    const whyNot = r => (blocks.some(([bx, bz, h]) => r[0] <= bx + h && bx - h <= r[2] && r[1] <= bz + h && bz - h <= r[3]) ? "blocked" : r[0] > cx - wall && r[0] < cx + wall && r[1] > cz - wall && r[1] < cz + wall ? "wall" : null);
    const starts = [[cx - 8, cz + wall], [cx + wall, cz - 20], [cx - 8, cz - wall - 40], [cx - wall - 16, cz - 20]];
    total++;
    if (plainChoose(starts, {w: 16, d: 40}, whyNot, plainGap(points)).join() === chooseGrave(starts, {w: 16, d: 40}, whyNot, streetGapOf(points)).join()) same++;
  }
  check(same === total, `chooseGrave: the same place as the plain search in ${total} random towns`);
}

// the work: no good ground within reach of a street (the slow case: all 4 x 58k places are tried), the ground is asked about for a small share of them
{
  const points = [[0, 0], [1, 0], [2, 0]]; // one short street; every place far from it is good ground
  let asked = 0;
  const whyNot = r => { asked++; return r[0] < 100 && r[2] > -100 && r[1] < 100 && r[3] > -100 ? "near" : null; }, places = 4 * (2 * GRAVE_SEARCH / GRAVE_TRY_STEP + 1) ** 2;
  const rect = chooseGrave([[0, 150], [150, 0], [0, -150], [-150, 0]], {w: 16, d: 40}, whyNot, streetGapOf(points));
  check(Array.isArray(rect) && asked < places / 4, `no street near good ground: ground asked about for ${asked} of ${places} places (the plain search asks every one)`);
}

// worldPlan end to end: print the seconds (a budget is machine dependent), and the plan is a function of the snapshot
{
  const sim = iterations.v7.create(DEMO.seed); sim.step(1200);
  const sn = sim.snapshot(), t0 = Date.now(), a = JSON.stringify(worldPlan(sn)), seconds = (Date.now() - t0) / 1000;
  check(a === JSON.stringify(worldPlan(sn)), `worldPlan is the same twice (first call ${seconds.toFixed(2)} s, v7, 1200 months)`);
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);

// Grounding (structures/grounding.js): a structure must sit in the terrain. Without a browser, on generated worlds:
// - the pure helpers do what their docstring examples say, and the survey catches a floating slab (negative control)
// - every Buddy gym of the universe stands on flat enough land and, once built (grade, fill, apron), has no floating base, no wall, no pit, no undercut
// - the same gym built at many places of other seeds is grounded too
// - every forced site of the universe seed (tank arena, test lab, theme park, villages ...) has no wall, pit or undercut round it
// Run: node tests/grounding.mjs [gyms|others|pads|yards|kinds|sites] [--long]     (a name runs only that part; --long adds more seeds; exit code 1 on a failure)
import {LiteWorld} from "./lite_world.mjs";
import {ID} from "../src/game/blocks.js";
import {universeExtras, UNIVERSE_SEED} from "../src/game/universe/index.js";
import {forcedPlan, NATURAL} from "../src/game/structures/kinds.js";
import {structuresIn, planAt} from "../src/game/structures.js";
import {touchesGymSite} from "../src/game/structures/gymsites.js";
import {GYM_SITES, floorOf} from "../src/game/buddies/gyms/sites.js";
import {GYMS} from "../src/game/buddies/gyms/index.js";
import {PLAN, buildGym} from "../src/game/buddies/gyms/kit.js";
import {SEA} from "../src/game/constants.js";
import {levelPad, levelPadRect} from "../src/game/light/workshop.js";
import {layPad, padRect as yardPadRect} from "../src/game/space/launch.js";
import {yardSite, yardComplex} from "../src/game/space/yard.js";
import {rectDistance, gradeTarget, gradeColumns, groundingReport, describeReport, isClean, isMostlyClean, isGround, groundTop, ISLAND_CLEARANCE} from "../src/game/structures/grounding.js";

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
const long = process.argv.includes("--long"), only = process.argv.slice(2).filter(a => !a.startsWith("--")), want = name => !only.length || only.includes(name);

/** A generated world that takes block writes (the painter of the gyms and the survey read through it). Writes sit in a map over the generated land. */
class PaintedWorld extends LiteWorld {
  constructor(seed, extras) { super(seed, extras); this.cells = new Map(); this.edits = new Map(); }
  key(x, y, z) { return `${x},${y},${z}`; }
  getBlock(x, y, z) { return this.cells.get(this.key(x, y, z)) ?? super.getBlock(x, y, z); }
  setBlock(x, y, z, id) { const old = this.getBlock(x, y, z); this.cells.set(this.key(x, y, z), id); return old; }
  topY(x, z) { for (let y = 255; y >= 0; y--) if (this.getBlock(x, y, z) !== 0) return y; return -1; }
}

// ---------- pure helpers ----------
check(rectDistance(0, 0, [-2, -2, 2, 2]) === 0 && rectDistance(5, 2, [-2, -2, 2, 2]) === 3 && rectDistance(5, 6, [-2, -2, 2, 2]) === 5, "rectDistance");
check(gradeTarget(50, 60, 0) === 50 && gradeTarget(50, 60, 8) === 54 && gradeTarget(50, 60, 30) === 60 && gradeTarget(50, 44, 4) === 48, "gradeTarget ramps and joins");
check(gradeColumns(() => 10, [0, 0, 1, 1], 10, 3).length === 4, "a flat site changes only its base");
check(gradeColumns(() => 14, [0, 0, 0, 0], 10, 6).find(c => c.inside).t === 10, "the base is level");
const sample = {floating: [{slab: 6, gap: 9}], cliffs: [{step: 12}], overhangs: [], pits: [], columns: 9};
check(describeReport(sample) === "floating 1 (gap up to 9), walls 1 (up to 12), undercuts 0, pits 0" && !isClean(sample) && isClean({floating: [], cliffs: [], overhangs: [], pits: []}), "describeReport and isClean");

// ---------- negative control: a slab built in the air on a slope is caught ----------
{
  const SEED = "penguin", x = 0, z = -7100, world = new PaintedWorld(SEED), bare = new LiteWorld(SEED);
  const floorY = 60, rect = [x - 10, z - 10, x + 10, z + 10];
  for (let dz = -10; dz <= 10; dz++) for (let dx = -10; dx <= 10; dx++) for (let y = floorY - 5; y <= floorY; y++) world.setBlock(x + dx, y, z + dz, ID.stone);
  const r = groundingReport(world, {rect, floorY, baseline: bare, margin: 12});
  console.log(`     a floating slab: ${describeReport(r)}`);
  check(r.floating.length > 0 && r.cliffs.length > 0, "the survey catches a floating slab and its walls");
}

// ---------- the gyms ----------
/** Pure function. The world rectangle of a gym at a door (x, z), with the 2-block apron of its base. */
const gymRect = (x, z) => { const W = PLAN.half + 2; return [x - W, z - PLAN.arenaEnd - 2, x + W, z - PLAN.yard + 1]; };

/**
 * Command. Builds a gym at a door (x, z) in a fresh painted world of a seed, floor by the gym's own rule, and surveys it.
 * @returns {{report: object, range: number, floorY: number}} range: height spread of the natural ground under the gym
 */
function surveyGym(seed, gymId, x, z) {
  const world = new PaintedWorld(seed), bare = new LiteWorld(seed), site = {x, z}, y = floorOf(world, site);
  buildGym({world}, {x, y, z}, GYMS[gymId]);
  const rect = gymRect(x, z), floorY = y - 1;
  return {report: groundingReport(world, {rect, floorY, baseline: bare, margin: 24, stride: 2}), floorY, world};
}
if (want("gyms")) for (const s of GYM_SITES) {
  const {report, floorY, world} = surveyGym(UNIVERSE_SEED, s.gym, s.x, s.z);
  console.log(`     ${s.gym} at ${s.x},${s.z} floor ${floorY + 1}: ${describeReport(report)}`);
  check(structuresIn(world.terrain, gymRect(s.x, s.z)).length === 0, `${s.gym}: no structure stands where it is built`);
  const r = gymRect(s.x, s.z); check(touchesGymSite([r[0], r[1], r[0], r[1]]) && touchesGymSite([r[2], r[3], r[2], r[3]]), `${s.gym}: the natural planners' keep-out (structures/gymsites.js) covers the gym's corners`);
  check(isClean(report), `${s.gym}: grounded (no floating base, wall, pit or undercut)`);
  check(isGround(world.getBlock(s.x, floorY, s.z)) && world.getBlock(s.x, floorY + 1, s.z) === 0, `${s.gym}: the door's ground is solid with air above`);
}

/** The apron round a site that a place must be level over (blocks). */
const SPREAD_APRON = 12;
/** Query. Spread of the natural ground (surfaceY) under a rectangle grown by the apron (stride 6): its height range and its lowest point. Stops once the range passes `maxRange` (the range is then only a lower bound). */
function spread(terrain, [x0, z0, x1, z1], maxRange = Infinity) {
  let lo = Infinity, hi = -Infinity;
  for (let z = z0 - SPREAD_APRON; z <= z1 + SPREAD_APRON; z += 6) for (let x = x0 - SPREAD_APRON; x <= x1 + SPREAD_APRON; x += 6) {
    const y = terrain.surfaceY(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y);
    if (hi - lo > maxRange) return {range: hi - lo, lo};
  }
  return {range: hi - lo, lo};
}
/** The most the natural ground under a site and its apron may vary for the grade to reach it (SKIRT_SLOPE 0.5 over GRADE_REACH 28 blocks, half of it spent by the floor being the middle). */
const GRADEABLE_RANGE = 14;
/** The apron the surveys of these tests read round a site (their `margin`), and the sample step over it. */
const SURVEY_MARGIN = 24, SKY_STEP = 4;
/** Blocks the land's ground may stand above the natural surface (surfaceY) before the survey sees a floating island: a hill, a boulder or a ruin's top. */
const SKY_GAP = 8;
/**
 * Query. Whether no sky island floats over the rectangle and its survey apron. The survey reads ground up to ISLAND_CLEARANCE above the surface, so an island lower than
 * that (a lantern shrine's island, 45 blocks up) reads as a 46-block wall round a pad that is graded right. Such a place says nothing about the site, so it is no sample.
 */
function skyFree(world, [x0, z0, x1, z1]) {
  for (let z = z0 - SURVEY_MARGIN; z <= z1 + SURVEY_MARGIN; z += SKY_STEP) for (let x = x0 - SURVEY_MARGIN; x <= x1 + SURVEY_MARGIN; x += SKY_STEP) {
    const surface = world.terrain.surfaceY(x, z);
    if (groundTop(world, x, z, surface + ISLAND_CLEARANCE, surface + SKY_GAP + 1) > surface + SKY_GAP) return false;
  }
  return true;
}
/**
 * Query. The report without the walls that stand inside another structure's plan: a lantern shrine's plateau or a ruin's wall near the site is that structure's own wall,
 * the site's apron may only meet it (the survey's baseline cannot tell, it reads the same structure on both sides).
 */
const withoutStructureWalls = (report, terrain) => ({...report, cliffs: report.cliffs.filter(({x, z}) => !structuresIn(terrain, [x, z, x, z]).length)});
/** The scatter of placesFor repeats after this many steps (its x and z are both a function of the step modulo this prime), and each further pass pairs the x of step i + pass with the z of step i (a new set of places inside the same square). */
const SCATTER_PERIOD = 3001;
/** Passes tried at most: the scatter must end on a seed with no free place (the loop would run forever). The gym is the largest site: on a seed with all structures planned it can take many passes (minutes) to find three places. */
const MAX_PASSES = 200;
/**
 * Query. Doors (x, z) of places on a seed where a site of a shape could stand: dry, gradeable, with no structure on it and no sky island over it or its apron, found on a fixed scatter.
 * Pass 0 is the original scatter; later passes only run when it holds too few free places (more kinds of structure leave fewer free places: a gym needs a gap in all of them).
 * @param {function(number, number): number[]} rectOf - the site's rectangle for a door
 */
function placesFor(seed, rectOf, count, SPREAD_STEP = 97) {
  const world = new LiteWorld(seed), terrain = world.terrain, found = [];
  for (let pass = 0; found.length < count && pass < MAX_PASSES; pass++) for (let i = 0; found.length < count && i < SCATTER_PERIOD; i++) {
    const x = (((i + pass) * 7919) % SCATTER_PERIOD) - 1500 + SPREAD_STEP, z = ((i * 104729) % SCATTER_PERIOD) - 1500, rect = rectOf(x, z), {range, lo} = spread(terrain, rect, GRADEABLE_RANGE);
    if (range <= GRADEABLE_RANGE && lo > SEA + 3 && !structuresIn(terrain, rect).length && skyFree(world, rect)) found.push([x, z]);
  }
  return found;
}
if (want("others")) {
  const SEEDS = long ? ["alpha", "beta", "gamma", "delta"] : ["alpha", "beta"], PER_SEED = long ? 6 : 3, kinds = Object.keys(GYMS);
  let tried = 0, graded = 0, bad = 0;
  for (const seed of SEEDS) placesFor(seed, gymRect, PER_SEED).forEach(([x, z], k) => {
    tried++;
    const {report: surveyed, world} = surveyGym(seed, kinds[k % kinds.length], x, z), report = withoutStructureWalls(surveyed, world.terrain);
    if (!isMostlyClean(report)) { bad++; console.log(`     ${seed} ${kinds[k % kinds.length]} at ${x},${z}: ${describeReport(report)}`); } else graded++;
  });
  check(tried > 0 && bad === 0, `gyms on ${tried} places of ${SEEDS.length} other seeds are grounded (at most 2% bad samples)`, `${graded} clean, ${bad} not`);
}

// ---------- the demo pads (workshops, mill yard, signal workshop: light/workshop.js levelPad) ----------
if (want("pads")) {
  const SEEDS = long ? ["alpha", "beta", "gamma"] : ["alpha", "beta"], PER_SEED = long ? 5 : 3, padRect = (x, z) => levelPadRect({x, z});
  let tried = 0, bad = 0;
  for (const seed of SEEDS) for (const [x, z] of placesFor(seed, padRect, PER_SEED)) {
    const world = new PaintedWorld(seed), bare = new LiteWorld(seed), y = world.terrain.surfaceY(x, z) + 1, rect = padRect(x, z);
    levelPad(world, {x, y, z});
    const report = groundingReport(world, {rect, floorY: y - 1, baseline: bare, margin: 24, stride: 2});
    tried++;
    if (!isMostlyClean(report)) { bad++; console.log(`     ${seed} pad at ${x},${z}: ${describeReport(report)}`); }
  }
  check(tried > 0 && bad === 0, `workshop pads on ${tried} places are grounded (at most 2% bad samples)`, `${bad} not`);
}

// ---------- the launch yard pads (space/launch.js layPad: the shuttle's pad and the show ship's pad, 38 blocks apart) ----------
if (want("yards")) {
  const SEEDS = long ? ["alpha", "beta", "gamma", "delta", "eps", "zeta"] : ["alpha", "beta", "gamma"];
  let tried = 0, bad = 0;
  for (const seed of SEEDS) {
    const world = new PaintedWorld(seed), bare = new LiteWorld(seed), site = yardSite(world.terrain), complex = site && yardComplex(world.terrain, site);
    if (!site) continue;
    layPad(world, site);
    if (complex.show) layPad(world, complex.show, [site]);
    for (const [name, pad] of [["pad", site], ["show pad", complex.show]]) {
      if (!pad) continue;
      const report = groundingReport(world, {rect: yardPadRect(pad), floorY: pad.y, baseline: bare, margin: 24, stride: 2});
      tried++;
      if (!isMostlyClean(report)) { bad++; console.log(`     ${seed} ${name} at ${pad.x},${pad.z}: ${describeReport(report)}`); }
    }
    check(world.getBlock(site.x, site.y, site.z) === ID.concrete_dark, `${seed}: the shuttle pad is laid and the show pad's apron left it alone`);
  }
  check(tried > 0 && bad === 0, `launch yard pads on ${tried} sites are grounded (at most 2% bad samples)`, `${bad} not`);
}

// ---------- the natural structures of other seeds (first plans of each kind on a scatter of cells) ----------
/** Kinds left out: the mountain's own entry and the long thin or underground ones (roads, rails, mines, vaults, the lattice, Undermere). */
const NOT_SITES = new Set(["landmark_mountain", "road", "railline", "deepline", "undermere", "lattice", "mine", "vault"]);
/** The biggest plan (blocks) surveyed: a metropolis-size plan is not a site. */
const MAX_SITE = 400;
if (want("kinds")) {
  const SEEDS = long ? ["alpha", "beta"] : ["alpha"], PER_KIND = long ? 2 : 1;
  let surveyed = 0, bad = 0;
  for (const seed of SEEDS) {
    const world = new LiteWorld(seed), bare = new LiteWorld(seed, []);
    for (const kind of NATURAL.filter(k => !NOT_SITES.has(k.name))) {
      let found = 0;
      for (let r = 0; r <= 12 && found < PER_KIND; r++) for (let ix = -r; ix <= r && found < PER_KIND; ix++) for (let iz = -r; iz <= r && found < PER_KIND; iz++) {
        const plan = Math.max(Math.abs(ix), Math.abs(iz)) === r ? planAt(world.terrain, kind.name, ix, iz) : null;
        if (!plan?.rect || Math.max(plan.rect[2] - plan.rect[0], plan.rect[3] - plan.rect[1]) > MAX_SITE) continue;
        found++; surveyed++;
        const report = groundingReport(world, {rect: plan.rect, baseline: bare, margin: 16, stride: 4});
        if (!isMostlyClean(report, 0.05)) { bad++; console.log(`     ${seed} ${kind.name} at ${plan.rect.join(",")}: ${describeReport(report)}`); }
      }
    }
  }
  check(surveyed > 0 && bad === 0, `${surveyed} natural structures of other seeds sit in the land (at most 5% bad samples)`, `${bad} not`);
}

// ---------- the forced sites of the universe ----------
if (want("sites")) {
  const extras = universeExtras(UNIVERSE_SEED), world = new LiteWorld(UNIVERSE_SEED, extras), bare = new LiteWorld(UNIVERSE_SEED, []);
  for (const req of extras) {
    const plan = forcedPlan(world.terrain, req);
    if (!plan?.rect) continue;
    const r = groundingReport(world, {rect: plan.rect, baseline: bare, margin: 20, stride: 4});
    console.log(`     ${req.kind} at ${req.x},${req.z}: ${describeReport(r)}`);
    check(isClean(r), `${req.kind} at ${req.x},${req.z}: no wall, pit or undercut round it`);
  }
}

if (failures) { console.log(`${failures} check(s) failed`); process.exit(1); }
console.log("all grounding checks passed");

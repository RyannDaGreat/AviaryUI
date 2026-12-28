// Coherence checker, part 5: one job = one area of one world, from plans to block checks. Used by the driver in worker threads, and by hand for a repro.
import {CohWorld, columnsOfRect, CS} from "./world.mjs";
import {scan, checkRails, checkBlockRules, checkSpawns, checkReach} from "./blockchecks.mjs";
import {gatherPlans, gatherVast, attribute, checkOverlaps, checkUnderground, checkVast, checkRoads, checkBridges, checkGrounding, NOT_SURFACE} from "./plans.mjs";
import {checkCoasters} from "./coaster.mjs";
import {checkPiers} from "./piers.mjs";
import {checkRuns} from "./railruns.mjs";
import {checkPads} from "./pads.mjs";
import {densityClass} from "../../src/game/structures/density.js";
import {BIOME} from "../../src/game/biomes.js";
import {createTerrain} from "../../src/game/terrain.js";

/** Examination order of plan kinds: the ones whose faults the owner sees first (rails, settlements) come first, so a column budget never drops them. A pier is first because it is tiny (a dozen columns) and a budget that dropped it would hide its rules. */
const PRIORITY = ["pier", "airport", "railline", "deepline", "themepark", "mine", "village", "town", "city", "works", "army_camp", "police_station", "gun_shop", "checkpoint", "library", "keep", "wonder", "vault", "bridge", "farm", "camp", "homestead", "wizard", "story", "tower", "ruin", "shrine", "testlab", "bandit_camp", "pirate_cove", "safari", "vignette", "secret", "wild", "lshrine", "road"];
/** Prefix of the violation kinds found in a linked world (an Age or a cube world: their own generators, no structure plans): their counts are kept apart from the surface world's, so the surface numbers stay readable. */
export const LINKED_PREFIX = "linked.";
/** Surface columns examined per area at most (each costs about 25 ms to generate). */
export const COLUMN_BUDGET = 1100;
/** Half width (blocks) of an area: 1 km on a side. */
export const AREA_HALF = 512;
/** Grid step (blocks) and reach (blocks) of the search for a place of a given kind of land, and the half width that must be the same kind all round. */
const SEARCH_STEP = 192, SEARCH_REACH = 9000, UNIFORM_RING = 256;

/** Pure function. The kilometres squared of a world rectangle [x0, z0, x1, z1]. @example km2([0, 0, 999, 999]) // 1 */
export const km2 = r => (r[2] - r[0] + 1) * (r[3] - r[1] + 1) / 1e6;

/**
 * Query (reads terrain). The areas to check in a seed: the middle of the world (settled), the nearest settled hub away from it, the nearest country
 * and wild land, and the nearest desert and snow.
 *
 * @param {string} seed
 * @returns {Array<{label: string, x: number, z: number}>}
 */
export function anchorsOf(seed) {
  const gen = createTerrain(seed), found = new Map(), order = [];
  for (let r = 0; r <= SEARCH_REACH; r += SEARCH_STEP) for (let t = -r; t <= r; t += SEARCH_STEP) for (const [x, z] of r === 0 ? [[0, 0]] : [[t, -r], [t, r], [-r, t], [r, t]]) {
    order.push([x, z]);
  }
  order.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  const uniform = (x, z, test) => [[0, 0], [UNIFORM_RING, 0], [-UNIFORM_RING, 0], [0, UNIFORM_RING], [0, -UNIFORM_RING]].every(([dx, dz]) => test(x + dx, z + dz));
  const wants = {
    "settled": (x, z) => uniform(x, z, (a, b) => densityClass(gen.seed, a, b) === "settled"),
    "settled-hub": (x, z) => Math.hypot(x, z) > 2500 && uniform(x, z, (a, b) => densityClass(gen.seed, a, b) === "settled"),
    "country": (x, z) => uniform(x, z, (a, b) => densityClass(gen.seed, a, b) === "country"),
    "wild": (x, z) => uniform(x, z, (a, b) => densityClass(gen.seed, a, b) === "wild"),
    "desert": (x, z) => uniform(x, z, (a, b) => gen.biomeAt(a, b) === BIOME.DUNES),
    "snow": (x, z) => uniform(x, z, (a, b) => gen.biomeAt(a, b) === BIOME.FROST),
  };
  for (const [x, z] of order) for (const [label, test] of Object.entries(wants)) if (!found.has(label) && test(x, z)) found.set(label, {label, x, z});
  return [...found.values()];
}

/** Pure function. The surface columns a plan's drawing touches (its parts' rectangles, not its bounding box: a road's box is mostly empty land). */
const planColumns = p => (p.plan.parts ?? []).flatMap(q => columnsOfRect(q.rect));

/**
 * Pure function. The columns to examine from the plans, in PRIORITY order, up to the budget.
 *
 * @returns {{cols: number[][], chosen: object[]}} the columns and the plans that fit entirely
 */
export function chooseColumns(plans, budget) {
  const rank = n => { const i = PRIORITY.indexOf(n); return i < 0 ? PRIORITY.length : i; };
  const set = new Map(), chosen = [];
  for (const p of [...plans].sort((a, b) => rank(a.name) - rank(b.name))) {
    if (NOT_SURFACE.has(p.name) && p.name !== "mine") continue;
    const cols = planColumns(p), fresh = cols.filter(([a, b]) => !set.has(`${a},${b}`));
    if (set.size + fresh.length > budget) continue;
    for (const c of fresh) set.set(`${c[0]},${c[1]}`, c);
    chosen.push(p);
  }
  return {cols: [...set.values()], chosen};
}

/**
 * Command (generates the area). Runs every check on one area.
 *
 * @param {{seed: string, label: string, rect: number[], extras?: object[], budget?: number, cubeWorld?: boolean}} job
 * @returns {{job: object, violations: object[], stats: object}}
 */
export function runArea(job) {
  const t0 = performance.now(), world = new CohWorld(job.seed, job.extras, job.era), rect = job.rect, violations = [];
  const inside = (x, z) => x >= rect[0] && x <= rect[2] && z >= rect[1] && z <= rect[3];
  const gen = world.terrain, plans = job.noPlans ? [] : gatherPlans(gen, rect, world.extras), vast = job.noPlans ? [] : gatherVast(gen, rect);
  const push = v => { if (inside(v.x, v.z)) violations.push({...v, kind: (job.noPlans ? LINKED_PREFIX : "") + v.kind, seed: job.seed, area: job.label, plan: v.plan ?? attribute(plans, v.x, v.z)}); };
  if (job.padsOnly) { checkPads(world, plans, push); return {job: {seed: job.seed, label: job.label, rect}, violations, stats: {plans: plans.length, planned: {}, examinedPlans: plans.length, columns: 0, spawns: 0, rails: 0, doors: 0, containers: 0, km2Plans: 0, km2Blocks: 0, ms: Math.round(performance.now() - t0), densityClass: "-"}}; }
  checkOverlaps(plans, push); checkUnderground(plans, push); checkVast(vast, plans, push); checkRoads(plans, push);
  const {cols, chosen} = job.cols ? {cols: job.cols, chosen: plans} : chooseColumns(plans, job.budget ?? COLUMN_BUDGET);
  checkGrounding(world, chosen, push); checkPads(world, chosen, push); checkBridges(world, chosen, push); checkPiers(world, chosen, push);
  const found = scan(world, cols);
  checkRails(world, found, push); checkRuns(world, found, push); checkBlockRules(world, found, push); checkSpawns(world, found, push); checkReach(world, found, push);
  checkCoasters(world, chosen, push);
  const kinds = {};
  for (const p of plans) kinds[p.name] = (kinds[p.name] ?? 0) + 1;
  return {job: {seed: job.seed, label: job.label, rect}, violations, stats: {plans: plans.length, planned: kinds, examinedPlans: chosen.length, columns: cols.length, spawns: found.spawns.length, rails: found.rails.length, doors: found.mbs.length, containers: found.containers.length, km2Plans: km2(rect), km2Blocks: cols.length * CS * CS / 1e6, ms: Math.round(performance.now() - t0), densityClass: densityClass(gen.seed, (rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2)}};
}

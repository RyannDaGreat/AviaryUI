/**
 * The natural water of the Frontier: one lake or pond near every town, out in the landscape (not inside the town), with an irregular shore. The fishers of the
 * town walk out to it (sites.js). Coast towns keep their big lake beyond the town, away from the middle of the map; every other town gets a smaller pond in the
 * direction with the most room (away from other towns and from the roads). Runs in the world workers and on the main thread: no DOM, no three.js.
 * Every size, distance and number here is invented and not approved by owner.
 *
 * Glossary: lake = {x, z, r, depth, town, seed}: a roughly round basin of mean radius `r` blocks round (x, z) belonging to the town `town`; shore wobble = how far the
 * shore line wanders in and out of the circle; clearance = distance (blocks) from a candidate lake's rim to the nearest other town, road or this town's own reach.
 */
import {makeNoise, fbm2, hash3, rand01} from "../../noise.js";

/** The big coast lake: mean radius, and gap between the town's reach and the shore (blocks). */
export const COAST_LAKE = {radius: 34, gap: 16};
/** An inland pond: mean radius range (blocks), gap between the town's reach and its near shore, and the depth at the middle per block of radius (so a pond of 20 blocks is 6 deep). */
export const POND = {radiusMin: 13, radiusMax: 20, gap: 6, depthPerRadius: 0.3};
/** The shore wanders by this share of the radius either way, at this many wobbles round the lake. */
export const SHORE_WOBBLE = 0.3, SHORE_FREQ = 1.4;
/** Directions tried for a pond (evenly round the town), and the blocks of dry land wanted round it from roads and other towns. */
const POND_DIRECTIONS = 16, WANTED_CLEARANCE = 8;
/** Spacing (blocks) of the points a road line is sampled at when measuring the clearance of a pond from it. */
const ROAD_SAMPLE = 6;

/**
 * Pure function. The radius of a lake in the direction (dx, dz) from its middle: the mean radius with the wobble of the shore.
 *
 * @param {{r: number, seed: number}} lake @param {number} dx @param {number} dz - the direction (any length)
 * @param {(x: number, z: number) => number} wobble - 2D noise in about -1..1
 * @returns {number} blocks
 * @example shoreRadius({r: 20, seed: 0}, 1, 0, () => 0) // 20
 * @example shoreRadius({r: 20, seed: 0}, 1, 0, () => 1) // 26
 */
export function shoreRadius(lake, dx, dz, wobble) {
  const len = Math.hypot(dx, dz) || 1;
  return lake.r * (1 + SHORE_WOBBLE * fbm2(wobble, lake.seed + dx / len * SHORE_FREQ, lake.seed * 1.7 + dz / len * SHORE_FREQ, 2));
}

/**
 * Pure function. Blocks of depth of the water at a cell from the lakes: 0 on dry land, 1 at the shore growing to `depth` at the middle.
 *
 * @param {Array<{x: number, z: number, r: number, depth: number, seed: number}>} lakes @param {number} x @param {number} z @param {(x: number, z: number) => number} wobble
 * @returns {number}
 * @example depthAt([{x: 0, z: 0, r: 10, depth: 5, seed: 0}], 0, 0, () => 0) // 5
 * @example depthAt([{x: 0, z: 0, r: 10, depth: 5, seed: 0}], 20, 0, () => 0) // 0
 */
export function depthAt(lakes, x, z, wobble) {
  let depth = 0;
  for (const l of lakes) {
    const dx = x - l.x, dz = z - l.z, far = Math.hypot(dx, dz);
    if (far > l.r * (1 + SHORE_WOBBLE)) continue; // beyond the widest the shore can wander
    const d = far / shoreRadius(l, dx, dz, wobble);
    if (d < 1) depth = Math.max(depth, Math.ceil(l.depth * (1 - d * d)));
  }
  return depth;
}

/**
 * Pure function. Points along the roads of a plan, every ROAD_SAMPLE blocks.
 * @param {Array<{segs: Array<{x0: number, z0: number, x1: number, z1: number}>}>} roads @returns {number[][]} [x, z]
 * @example roadPoints([{segs: [{x0: 0, z0: 0, x1: 12, z1: 0}]}]).length // 3
 */
export const roadPoints = roads => roads.flatMap(r => r.segs.flatMap(s => {
  const n = Math.max(1, Math.ceil(Math.hypot(s.x1 - s.x0, s.z1 - s.z0) / ROAD_SAMPLE));
  return Array.from({length: n}, (_, i) => [s.x0 + (s.x1 - s.x0) * i / n, s.z0 + (s.z1 - s.z0) * i / n]);
}));

/**
 * Pure function. The lakes of a plan: a coast town's big lake beyond the town away from the middle of the map, and a pond for every other town in the direction with the
 * most clearance from other towns, roads and the town itself. Deterministic from the plan and the salt.
 *
 * @param {{towns: Array<{id: number, cx: number, cz: number, reach: number, biome: string}>, roads: object[]}} plan @param {number} salt
 * @returns {Array<{x: number, z: number, r: number, depth: number, seed: number, town: number}>}
 * @example lakesOf({towns: [{id: 0, cx: 0, cz: 0, reach: 40, biome: "plains"}], roads: []}, 7)[0].town // 0
 */
export function lakesOf(plan, salt) {
  const towns = plan.towns, roads = roadPoints(plan.roads);
  const mx = towns.reduce((a, t) => a + t.cx, 0) / towns.length, mz = towns.reduce((a, t) => a + t.cz, 0) / towns.length;
  const placed = []; // the lakes of the towns before this one: a pond keeps clear of them (two ponds side by side left a town's bait patch under the water of the other: fishSite threw)
  return towns.map(t => {
    const h = hash3(salt, t.id, 41, 7), seed = rand01(h) * 100;
    if (t.biome === "coast") {
      const dx = t.cx - mx, dz = t.cz - mz, len = Math.hypot(dx, dz) || 1, far = t.reach + COAST_LAKE.gap + COAST_LAKE.radius;
      placed.push({x: t.cx + dx / len * far, z: t.cz + dz / len * far, r: COAST_LAKE.radius, depth: 5, seed, town: t.id});
      return placed.at(-1);
    }
    const r = POND.radiusMin + rand01(hash3(salt, t.id, 42, 7)) * (POND.radiusMax - POND.radiusMin), far = t.reach + POND.gap + r;
    const clearance = (x, z) => Math.min(
      ...towns.filter(o => o.id !== t.id).map(o => Math.hypot(x - o.cx, z - o.cz) - o.reach - r * (1 + SHORE_WOBBLE)),
      ...roads.map(p => Math.hypot(x - p[0], z - p[1]) - r * (1 + SHORE_WOBBLE)),
      ...placed.map(l => Math.hypot(x - l.x, z - l.z) - (l.r + r) * (1 + SHORE_WOBBLE)));
    const first = rand01(hash3(salt, t.id, 43, 7)) * 2 * Math.PI;
    let best = null;
    for (let i = 0; i < POND_DIRECTIONS; i++) {
      const a = first + i / POND_DIRECTIONS * 2 * Math.PI, x = t.cx + Math.cos(a) * far, z = t.cz + Math.sin(a) * far, c = Math.min(clearance(x, z), WANTED_CLEARANCE);
      if (!best || c > best.c) best = {x, z, c};
    }
    placed.push({x: best.x, z: best.z, r, depth: Math.round(2 + r * POND.depthPerRadius), seed, town: t.id});
    return placed.at(-1);
  });
}

/** Pure function. The noise function the shore wobble reads (one per world salt). @example typeof shoreNoise(1) // "function" */
export const shoreNoise = salt => makeNoise(salt, "shore").n2;

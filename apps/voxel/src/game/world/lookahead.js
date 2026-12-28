/**
 * Look-ahead streaming (coaster271 R272): a ride follows a known route, so the world loads the land along it before the cart gets there.
 * The functions here are the arithmetic of it; World.update (world.js) streams the columns, rails/runtime.js feeds it the route and slows the cart.
 */
import {CS} from "../constants.js";

/** Columns generated round a route point: its 3 x 3 columns are meshed (a mesh job needs the surface band of all eight neighbours), so one more ring is generated. */
export const AHEAD_MESH_RING = 1, AHEAD_GEN_RING = AHEAD_MESH_RING + 1;

/** Route points are this far apart along the route: a column is CS wide, so every column the route crosses holds a point, also on a diagonal. */
export const ROUTE_STEP = CS / 2;

/** Route points are 2 per column, so a focus every other point is one per column of route. */
const POINTS_PER_FOCUS = CS / ROUTE_STEP;

/**
 * Pure function. The places (World `foci`) that stream ahead of a ride: one at every column of the route, each meshing its 3 x 3 columns (r = AHEAD_MESH_RING; its ring of generation
 * comes with it), `tier` 0 (before everything round the eye), `along` its blocks of route from the viewer (nearest first), `V` the blocks above and below it that are loaded.
 * One a column is enough: two places a column apart cover every column between them, also on a diagonal, since each reaches one column to either side.
 *
 * @param {Array<{x: number, y: number, z: number, along: number}>} points - route points (world blocks), ROUTE_STEP apart
 * @param {number} reach - blocks above and below a point that must be loaded
 * @returns {Array<{cx: number, cz: number, y: number, r: number, V: number, tier: 0, along: number}>}
 *
 * @example
 * aheadFoci([{x: 8, y: 100, z: 8, along: 0}, {x: 16, y: 90, z: 8, along: 8}, {x: 24, y: 80, z: 8, along: 16}], 32).length // 2: the points 0 and 2
 * aheadFoci([{x: 40, y: 100, z: -8, along: 0}], 32)[0] // {cx: 2, cz: -1, y: 100, r: 1, V: 32, tier: 0, along: 0}
 */
export function aheadFoci(points, reach) {
  return points.filter((p, i) => i % POINTS_PER_FOCUS === 0 || i === points.length - 1)
    .map(p => ({cx: Math.floor(p.x / CS), cz: Math.floor(p.z / CS), y: p.y, r: AHEAD_MESH_RING, V: reach, tier: 0, along: p.along}));
}

/**
 * Pure function. How far ahead of a moving viewer the route must be loaded, from the speed and how fast the workers have been measured to work.
 *
 * Moving one column on costs `stepMs` of worker time (a strip of AHEAD_GEN_RING * 2 + 1 columns to generate, 2 * AHEAD_MESH_RING + 1 to build);
 * the first stretch costs `footMs`. The workers have `workers` seconds of work per second; the viewer uses up `stepMs / CS * speed` of it, the rest is
 * spare. Work already in flight (`busyMs`) comes first. So the stretch is ready after T = (busy + foot) / spare, and by then the viewer may have gone
 * faster by `climb` (blocks per second squared: gravity on a drop) for T seconds, so it needs L = (speed + climb * T) * T blocks of ground ready.
 * When the viewer uses up more than the workers can do (`spare` <= 0) no look-ahead is enough: `sustained` is false, `maxSpeed` is the speed the
 * workers can keep up with, and the ride must slow to it (rails/runtime.js); `blocks` is then the look-ahead for the workers' whole capacity.
 *
 * @param {object} a
 * @param {number} a.speed - blocks per second along the route (absolute)
 * @param {number} a.climb - most the speed can grow, blocks per second squared
 * @param {number} a.workers - workers in the pool
 * @param {number} a.stepMs - worker milliseconds to ready one more column of route (strip)
 * @param {number} a.footMs - worker milliseconds to ready the stretch round one route point
 * @param {number} a.busyMs - worker milliseconds of the jobs already running
 * @returns {{seconds: number, blocks: number, sustained: boolean, maxSpeed: number}}
 *
 * @example
 * lookAhead({speed: 50, climb: 20, workers: 4, stepMs: 400, footMs: 1600, busyMs: 400}) // {seconds: 0.8, blocks: 51.2, sustained: true, maxSpeed: 160}
 * lookAhead({speed: 50, climb: 20, workers: 1, stepMs: 400, footMs: 1600, busyMs: 400}).sustained // false: 1.25 workers needed, 1 there
 */
export function lookAhead({speed, climb, workers, stepMs, footMs, busyMs}) {
  const perBlock = stepMs / CS / 1000;                       // worker seconds per block of route
  const maxSpeed = perBlock > 0 ? workers / perBlock : Infinity;
  const spare = workers - perBlock * speed;
  const sustained = spare > 0;
  const seconds = (busyMs + footMs) / 1000 / (sustained ? spare : workers);
  return {seconds, blocks: (speed + climb * seconds) * seconds, sustained, maxSpeed};
}

/**
 * Pure function. The speed a viewer can have at a place and still stop `distance` blocks short of unloaded land, braking at `decel`.
 *
 * @example brakingSpeed(50, 14) // 37.4 (about)
 * @example brakingSpeed(0, 14) // 0
 */
export const brakingSpeed = (distance, decel) => Math.sqrt(2 * decel * Math.max(0, distance));

/** Priority of the corridor's jobs: after the window just ahead of the viewer (tier 0), before the ring round the eye (tier 1). */
export const CORRIDOR_TIER = 0.5;

/**
 * Pure function. The corridor of a whole route: the columns that are loaded and KEPT for the whole of a ride and the rides after it (R295: "why is it not able to recall what's along the path?").
 * One entry per column the route's places cover (their generation ring), in order of where the route first reaches them: the column, the places that cover it (`foci`: they hold the heights
 * the route passes at) and the deep slabs it needs. Places are `data`: only generated and loaded, never meshed (the meshes of the window just ahead come from `aheadFoci`; a mesh of a far place would be
 * let go again at once, evictLayers).
 *
 * @param {Array<{x: number, y: number, z: number, along: number}>} points - route points (world blocks), ROUTE_STEP apart
 * @param {number} reach - blocks above and below a point that must be loaded
 * @param {(lo: number, hi: number) => number[]} slabsOf - the deep slabs of the world between two heights
 * @param {number} margin - blocks the slabs are loaded beyond reach (DEEP_LOAD_MARGIN)
 * @returns {Array<{key: number, cx: number, cz: number, along: number, foci: object[], slabs: number[]}>} sorted by `along`
 *
 * @example
 * const slabsOf = (lo, hi) => [Math.floor(lo / 64), Math.floor(hi / 64)].filter((k, i, a) => a.indexOf(k) === i);
 * const cols = corridorOf([{x: 8, y: 100, z: 8, along: 0}, {x: 40, y: 100, z: 8, along: 32}], 32, slabsOf, 64);
 * cols.length // 35: 5 columns deep by 7 wide, the ring of 2 columns round the columns 0 and 2
 * cols[0].along // 0
 */
export function corridorOf(points, reach, slabsOf, margin) {
  const byKey = new Map();
  for (const f of aheadFoci(points, reach)) {
    const focus = {...f, tier: CORRIDOR_TIER, data: true};
    for (let dz = -AHEAD_GEN_RING; dz <= AHEAD_GEN_RING; dz++) for (let dx = -AHEAD_GEN_RING; dx <= AHEAD_GEN_RING; dx++) {
      const cx = f.cx + dx, cz = f.cz + dz, key = columnKeyOf(cx, cz), entry = byKey.get(key) ?? {key, cx, cz, along: Infinity, foci: [], slabs: new Set()};
      entry.along = Math.min(entry.along, f.along); entry.foci.push(focus);
      for (const k of slabsOf(f.y - reach - margin, f.y + reach + margin)) entry.slabs.add(k);
      byKey.set(key, entry);
    }
  }
  return [...byKey.values()].map(e => ({...e, slabs: [...e.slabs]})).sort((a, b) => a.along - b.along);
}

/** Pure function. The key of a column: the same number as world.js columnKey (not imported: world.js imports this file). @example columnKeyOf(1, 2) // 65538 */
const columnKeyOf = (cx, cz) => cx * 65536 + cz;

/**
 * Pure function. Whether the corridor can be ready in time for a cart that leaves now: the work left (milliseconds of one worker) done by `workers` takes `etaSeconds`, and the cart
 * gets to the end of the route in `routeSeconds` at the very least (its top speed the whole way). The work goes in the order of the route, so the land is ready before the cart whenever
 * the whole of it is ready before the cart could be at the end, with `margin` to spare. `etaSeconds` is Infinity when no job time has been measured yet.
 *
 * @param {{workMs: number, workers: number, remaining: number, speed: number, margin: number}} a - `remaining`: blocks of route to ride, `speed`: the cart's top speed
 * @returns {{etaSeconds: number, routeSeconds: number, safe: boolean}}
 *
 * @example departureGate({workMs: 60000, workers: 4, remaining: 5000, speed: 50, margin: 1.25}) // {etaSeconds: 15, routeSeconds: 100, safe: true}
 * @example departureGate({workMs: 600000, workers: 4, remaining: 5000, speed: 50, margin: 1.25}).safe // false: 150 s of work, 100 s of ride
 * @example departureGate({workMs: Infinity, workers: 4, remaining: 5000, speed: 50, margin: 1.25}).safe // false: not measured
 */
export function departureGate({workMs, workers, remaining, speed, margin}) {
  const etaSeconds = workMs / 1000 / workers, routeSeconds = remaining / speed;
  return {etaSeconds, routeSeconds, safe: workMs === 0 || etaSeconds * margin <= routeSeconds};
}

/**
 * Pure function. The route points of a packed course (coasters/plan.js packCourse: `n` samples `h` blocks apart, x, y, z triples in `P`) every ROUTE_STEP blocks, with `along` the blocks from its start, and the last point.
 *
 * @param {{n: number, h: number, P: Float64Array}} course
 * @returns {Array<{x: number, y: number, z: number, along: number}>}
 *
 * @example courseRoute({n: 5, h: 4, P: Float64Array.from([0,0,0, 0,0,-4, 0,0,-8, 0,0,-12, 0,0,-16])}).map(p => p.along) // [0, 8, 16]
 */
export function courseRoute({n, h, P}) {
  const every = Math.max(1, Math.round(ROUTE_STEP / h)), out = [];
  for (let i = 0; i < n; i += every) out.push({x: P[i * 3], y: P[i * 3 + 1], z: P[i * 3 + 2], along: i * h});
  if ((n - 1) % every) out.push({x: P[(n - 1) * 3], y: P[(n - 1) * 3 + 1], z: P[(n - 1) * 3 + 2], along: (n - 1) * h});
  return out;
}

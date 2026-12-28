/**
 * Rail lines of the world, as structure kinds for structures/kinds.js (see changes2.md, "rails"):
 *  - `railline`: a mine-cart line between a town and its nearest neighbour town, over hills on slopes, in cuttings and on embankments,
 *    on timber trestles over ravines and water, with a station at each end;
 *  - `deepline`: the decline of a mine (biomes2): from the east end of the main gallery up to a station on the surface, with a side drift
 *    that dives deeper to a lower station. The mine's own switches (junction chambers) give the other branches.
 * Every line goes through route.js, so it never steps: slopes only on straight cells, at most one block of rise per block of run.
 * A line is a pure function of the seed and its towns or mine, like every structure.
 */
import {SEA} from "../constants.js";
import {hash3, rng, lerp} from "../noise.js";
import {growRect, rectsOverlap} from "../structures/kit.js";
import {gateToward} from "../structures/roads.js";
import {MINE_HALF, MINE_FLOOR, HEADFRAME_REACH} from "../biomes2/mine.js";
import {routeTrack, layRoute, cellSet} from "./lay.js";
import {manhattanPath} from "./route.js";
import {ID} from "../blocks.js";

/** Cells of a town grid (kinds.js TOWN.cell). SEMANTIC BINDING: town-cell. A line runs one town cell at most, so the kind looks one cell around. */
export const TOWN_CELL = 300;
/** Longest town link in blocks; waypoint spacing; sideways offsets tried per waypoint; cost per block of height change, of water, of ravine; hash salt. */
const MAX_LINK = 700, STEP = 24, OFFSETS = [0, -8, 8, -16, 16], COST = {slope: 3, water: 20, ravine: 8, offset: 0.1}, SALT = 8200;
/** Cells per drawing part of a line (a column draws only the parts it touches). */
const SEGMENT = 32;
/** Decline: a rise of one block per this many cells (a steeper decline when the ground is too high), the longest decline (this bounds the plan's reach), the side drift length, the blocks it dives, where along the decline the side drift leaves (share), and a booster rail every this many cells (they push a cart up to the surface; going down it rolls over them). */
const DECLINE = {every: 2, longest: 160, spurLength: 14, spurDive: 8, spurAt: 0.45, boostEvery: 8};
/** The station platform half size. */
const PLATFORM = 2;

/**
 * Query. Waypoints of a line from one point to another: every STEP blocks the sideways offset with the cheapest ground (flat, dry, no ravine).
 * @returns {number[][]|null} [[x, z], ...] or null when the water run is too long
 */
export function routeLine(gen, from, to, salt) {
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.max(2, Math.round(len / STEP));
  const ux = (to[0] - from[0]) / len, uz = (to[1] - from[1]) / len, rnd = rng(hash3(gen.seed, salt, n, SALT)), pts = [from.map(Math.round)];
  let prevY = gen.surfaceY(pts[0][0], pts[0][1]), wet = 0;
  for (let i = 1; i < n; i++) {
    let best = null;
    for (const o of OFFSETS) {
      const off = o + (rnd() - 0.5) * 4, x = Math.round(lerp(from[0], to[0], i / n) - uz * off), z = Math.round(lerp(from[1], to[1], i / n) + ux * off);
      const p = gen.profile(x, z), y = gen.surfaceY(x, z), cost = Math.abs(y - prevY) * COST.slope + (p.h < SEA + 0.5 ? COST.water : 0) + (p.canF > 0 ? COST.ravine : 0) + Math.abs(off) * COST.offset;
      if (!best || cost < best.cost) best = {cost, x, z, y, wet: p.h < SEA + 0.5};
    }
    pts.push([best.x, best.z]); prevY = best.y; wet += best.wet ? 1 : 0;
  }
  pts.push(to.map(Math.round));
  return wet <= n / 2 ? pts : null;
}

/**
 * Pure function. Wanted rail heights along a path: the ground plus one, but over water the sea level, and over a ravine a straight bridge
 * between its rims (so the track crosses instead of diving in and climbing out).
 *
 * @param {number[]} ground - ground height per cell
 * @param {boolean[]} gap - the cell is over a ravine
 * @example bridgeTargets([10, 10, 3, 3, 12], [false, false, true, true, false]) // [11, 11, 11.5, 11.5, 13] (the ravine cells follow the line between the rims)
 */
export function bridgeTargets(ground, gap) {
  const n = ground.length, out = ground.map(g => g + 1);
  let i = 0;
  while (i < n) {
    if (!gap[i]) { i++; continue; }
    let j = i;
    while (j < n && gap[j]) j++;
    const a = i > 0 ? out[i - 1] : out[j] ?? 0, b = j < n ? out[j] : a;
    for (let k = i; k < j; k++) out[k] = lerp(a, b, (k - i + 1) / (j - i + 1));
    i = j;
  }
  return out;
}

/** Query. Ground heights, water-aware, ravine flags, and whether any cell lies in a landmark's terrain, along a path: {ground, gap, landmark}. */
function groundOf(gen, path) {
  const ground = [], gap = [];
  let landmark = false;
  for (const [x, z] of path) { const p = gen.profile(x, z); ground.push(Math.max(gen.surfaceY(x, z), SEA)); gap.push(p.canF > 0 && p.h - p.canFloor >= 6); landmark ||= !!p.lm; }
  return {ground, gap, landmark};
}

/**
 * Query. The routed track of a line between two points: legs along x then z (long straights, so slopes fit), a station at each end.
 * @returns {{path: number[][], heights: number[], keys: string[]}|null}
 */
export function routeBetween(gen, from, to, salt) {
  const way = routeLine(gen, from, to, salt);
  if (!way) return null;
  const path = manhattanPath(way), {ground, gap, landmark} = groundOf(gen, path), last = path.length - 1;
  if (landmark) return null;
  const special = new Map([[0, "station"], [last, "station"]]);
  return routeTrack(path, {target: bridgeTargets(ground, gap), flat: new Set([0, last]), special});
}

/** Pure function. The drawing parts of a routed track (cells `from` to `to`): a part per SEGMENT cells, its rectangle the cells' box grown by the cut width. */
export function routeParts(route, from = 0, to = route.path.length - 1) {
  const parts = [];
  for (let a = from; a <= to; a += SEGMENT) {
    const b = Math.min(to, a + SEGMENT - 1), cells = route.path.slice(a, b + 1);
    const rect = growRect([Math.min(...cells.map(c => c[0])), Math.min(...cells.map(c => c[1])), Math.max(...cells.map(c => c[0])), Math.max(...cells.map(c => c[1]))], PLATFORM + 1);
    parts.push({rect, draw: bld => layRoute(bld, route, a, b)});
  }
  return parts;
}

/** Command. A small station platform beside the cell at the end of a line: planks, a post and a lantern. */
function platform(b, route, i) {
  const [x, z] = route.path[i], y = route.heights[i];
  const on = cellSet(route);
  for (let dz = -PLATFORM; dz <= PLATFORM; dz++) for (let dx = -PLATFORM; dx <= PLATFORM; dx++) if ((dx || dz) && !on.has(`${x + dx},${z + dz}`)) { b.fill(x + dx, y, z + dz, x + dx, y + PLATFORM + 1, z + dz, 0); b.set(x + dx, y - 1, z + dz, ID.oak_planks); } // never over the line: its cells below the station are track
  b.fill(x + PLATFORM, y, z + PLATFORM, x + PLATFORM, y + 2, z + PLATFORM, ID.fence);
  b.set(x + PLATFORM, y + 3, z + PLATFORM, ID.hang_lantern);
}

/** Pure function. The rectangle that holds all of a plan's routes. */
const boundsOf = routes => {
  const cells = routes.flatMap(r => r.path);
  return growRect([Math.min(...cells.map(c => c[0])), Math.min(...cells.map(c => c[1])), Math.max(...cells.map(c => c[0])), Math.max(...cells.map(c => c[1]))], PLATFORM + 1);
};

/**
 * Query. A line plan: drawing parts for each route (from cell `starts[i]` on) and a platform at each station cell.
 * `tracks` are the routes, for the track check and the demos.
 *
 * @param {string} kind
 * @param {object[]} routes - routed tracks (lay.js)
 * @param {Array<[object, number]>} stations - [route, cell index] pairs
 * @param {number[]} [starts] - first cell to draw per route (a side branch starts after its switch)
 * @returns {{kind: string, rect: number[], centre: number[], parts: object[], tracks: object[]}}
 */
function planOf(kind, routes, stations, starts = routes.map(() => 0)) {
  const parts = routes.flatMap((r, k) => routeParts(r, starts[k]));
  for (const [route, i] of stations) parts.push({rect: growRect([...route.path[i], ...route.path[i]], PLATFORM + 1), draw: b => platform(b, route, i)});
  const [route, i] = stations[0], [sx, sz] = route.path[i]; // the Places menu arrives on the first station
  return {kind, rect: boundsOf(routes), centre: routes[0].path[routes[0].path.length >> 1], parts, tracks: routes, view: {x: sx + 0.5, y: route.heights[i] + 2, z: sz + 0.5, yaw: 0, pitch: 0.1, exact: true}};
}

/* ---------- town lines ---------- */

/** Query. A forced line from (x, z) to (x2, z2), or null when the ground is too wet. */
export function forcedRailLine(gen, req) {
  const route = routeBetween(gen, [req.x, req.z], [req.x2, req.z2], hash3(gen.seed, req.x, req.z, SALT));
  if (!route) throw new Error(`no rail line fits from ${req.x},${req.z} to ${req.x2},${req.z2}`);
  const last = route.path.length - 1;
  return planOf("railline", [route], [[route, 0], [route, last]]);
}

/** Query. The nearest other town around a town cell: {ix, iz, plan, dist}, or null. */
function nearestTown(at, ix, iz) {
  const me = at("town", ix, iz);
  if (!me) return null;
  let best = null;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const other = (dx || dz) && at("town", ix + dx, iz + dz);
    if (!other) continue;
    const dist = Math.hypot(other.centre[0] - me.centre[0], other.centre[1] - me.centre[1]);
    if (dist <= MAX_LINK && (!best || dist < best.dist)) best = {ix: ix + dx, iz: iz + dz, plan: other, dist};
  }
  return best;
}

/**
 * Query. The line that starts at the town of a grid cell and runs to its nearest neighbour town, or null. When two towns are each other's
 * nearest, only the one with the smaller cell key builds it.
 */
export function planNaturalRailLine(gen, ix, iz, near, at, blockers) {
  const me = at("town", ix, iz), to = nearestTown(at, ix, iz);
  if (!me || !to) return null;
  const back = nearestTown(at, to.ix, to.iz);
  if (back && back.ix === ix && back.iz === iz && (to.ix < ix || to.ix === ix && to.iz < iz)) return null;
  const route = routeBetween(gen, gateToward(me, to.plan.centre), gateToward(to.plan, me.centre), hash3(gen.seed, ix, iz, SALT));
  if (!route) return null;
  const last = route.path.length - 1, plan = planOf("railline", [route], [[route, 0], [route, last]]);
  return clear(plan, near, blockers) ? plan : null;
}

/* ---------- mine declines ---------- */

/**
 * Query. The decline and side drift of a mine centred at (cx, cz): a track east from the main gallery's end, rising a block every
 * `every` cells until it comes out at the surface, a switch part way up, and from it a drift that dives to a lower station.
 *
 * @returns {{kind: string, rect: number[], centre: number[], parts: object[], tracks: object[]}|null} null when the ground at the far end is water
 */
export function planDeepLine(gen, cx, cz) {
  const F = MINE_FLOOR + 1, x0 = cx + MINE_HALF;
  const exitAt = rise => { for (let j = 1; j <= DECLINE.longest; j++) if (F + Math.floor(j / rise) >= gen.surfaceY(x0 + j, cz) + 1) return j; return 0; };
  const every = exitAt(DECLINE.every) ? DECLINE.every : 1, n = exitAt(every);
  if (!n || gen.surfaceY(x0 + n, cz) < SEA + 1) return null;
  const path = Array.from({length: n + 1}, (_, i) => [x0 + i, cz]), tee = Math.floor(n * DECLINE.spurAt), {ground, landmark} = groundOf(gen, path);
  if (landmark) return null;
  const boosts = path.map((_, i) => i).filter(i => i % DECLINE.boostEvery === 0 && i > 0 && Math.abs(i - tee) > 1 && i < n - 1);
  const main = routeTrack(path, {
    target: path.map((_, i) => i === n ? Math.max(ground[n] + 1, F + Math.floor((n - 1) / every)) : F + Math.floor(i / every)), fixed: new Map([[0, F]]), // the station is never lower than the cell before it: a cart rolling down from it must not meet a rise
    flat: new Set([0, tee, n, ...boosts]), joins: new Map([[tee, 0]]), special: new Map([[n, "station"], ...boosts.map(i => [i, "boost"])]),
  });
  const [tx, tz] = path[tee], th = main.heights[tee], end = DECLINE.spurLength;
  const drift = Array.from({length: end + 1}, (_, i) => [tx, tz - i]);
  const spur = routeTrack(drift, {
    target: drift.map((_, i) => th - Math.min(DECLINE.spurDive, Math.floor(i / 2))), fixed: new Map([[0, th]]),
    flat: new Set([0, end]), special: new Map([[end, "station"]]), range: [2, th],
  });
  main.on = spur.on = new Set([...main.path, ...spur.path].map(([x, z]) => `${x},${z}`)); // the cut of one must not clear the other's cells
  return planOf("deepline", [main, spur], [[main, n], [spur, end]], [0, 1]);
}

/** Query. The deep line of a mine cell, if the cell holds a mine and the line keeps clear of the surface structures. */
export const planNaturalDeepLine = (gen, ix, iz, near, at, blockers) => {
  const mine = at("mine", ix, iz), plan = mine && planDeepLine(gen, mine.centre[0], mine.centre[1]);
  return plan && clear(plan, near, blockers) ? plan : null;
};

/**
 * Query. Whether no part of a plan touches a part of a plan of the `blockers` kinds (plan rectangles are coarse, so the parts are compared), and no
 * part reaches the headframe of a mine (a mine is underground and not a blocker, but its headframe stands on the surface: a line ran into it,
 * rails.dead_end at railline@710,1112).
 */
const clear = (plan, near, blockers) => !blockers.some(kind => plan.parts.some(p => near(kind, p.rect).some(other => other.parts.some(q => rectsOverlap(q.rect, p.rect)))))
  && !plan.parts.some(p => near("mine", p.rect).some(({centre: [x, z]}) => rectsOverlap(growRect(p.rect, HEADFRAME_REACH), [x, z, x, z])));

/** Query. The deep line of a forced mine at (x, z). */
export const forcedDeepLine = (gen, req) => {
  const plan = planDeepLine(gen, req.x, req.z);
  if (!plan) throw new Error(`no deep line fits the mine at ${req.x},${req.z}`);
  return plan;
};

/** The longest reach of a deep line from its mine's cell (the decline plus the mine's half size). */
export const DEEP_REACH = DECLINE.longest + MINE_HALF + PLATFORM + 2;

/** Cell of the mine grid (biomes2/natural.js MINE.cell). SEMANTIC BINDING: mine-cell. */
const MINE_CELL = 480;

/** The natural kinds of this file, for structures/kinds.js; `blockers` are the kinds of structures a line must not touch. */
export const railKinds = blockers => [
  {name: "railline", cell: TOWN_CELL, reach: TOWN_CELL, plan: (gen, ix, iz, near, at) => planNaturalRailLine(gen, ix, iz, near, at, blockers)},
  {name: "deepline", cell: MINE_CELL, reach: DEEP_REACH, plan: (gen, ix, iz, near, at) => planNaturalDeepLine(gen, ix, iz, near, at, blockers)},
];

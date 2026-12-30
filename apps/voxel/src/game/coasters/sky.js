/**
 * Sky coasters (the course, pure): a ride from one floating island to the next and on, over the sea and the land on tall posts, over some islands and
 * through others in a lined tunnel, up lift hills and down long drops, with a station on the first island and another on the last. The islands are
 * the world's own floating islands (terrain.js islandsIn), so a course is a pure function of the seed like every coaster. This file picks the chain of
 * islands, lays a smooth path through them with the height of the rails at every sample of it, and flies it with a Turtle (rails/turtle.js); plan.js
 * makes it a structure. The pilot steers by the point of the path it has reached (not by waypoint numbers): a steep climb moves it forward less than a
 * level stretch does, and counting waypoints would leave it short of the last island.
 */
import {requirePositive} from "../finite.js";
import {Turtle} from "../rails/turtle.js";
import {STEP, STATION, STATION_RISE, FINISH_RUN, RUN_OUT, LEVEL_STEPS, LOOP_DRIFT, wrapAngle, yawToward, smooth, steer} from "./course.js";

/**
 * The shape of a sky course. `hop`: [nearest, farthest] distance (blocks) between two islands of the chain; `cone`: widest turn (radians) of the heading from one hop
 * to the next; `hops`: [fewest, most] islands of a chain; `pickFrom`: the next island is one of this many nearest candidates; `bulge`: [lowest, highest] arch
 * (blocks, negative is a dip) of a leg between two islands, `lift`: [lowest, highest] first arch (the lift hill out of the first station), `crazy`: [lowest, highest]
 * arch of a leg in a crazy course, `crazyShare`: share of courses that have crazy legs; `stationRadius`: smallest island that takes a station; `over`: how far above the
 * top of an island its rails fly over it; `tunnel`: how far under the top of an island its rails run in a tunnel through it (`tunnelThick`: how much rock it needs under
 * its middle to take one); `ground`: lowest clearance (blocks) over the ground, `built`: over a structure; `reach`: how far (blocks) from an island's rim the clearance
 * holds; `fall`: steepest fall per STEP on the final approach; `loopDrop`: drop (blocks) after which a loop sits at the foot; `ds`: blocks between two samples of the path;
 * `smoothing`: smoothing passes of the heights (at `ds`); `arch`: the highest an arch may be, as a share of the leg's length (a steeper one is beyond what the pilot climbs);
 * `clear`: how far (blocks) the flown rails must stay over an island's top (or under its bottom) outside the stations and the bored islands; `ground`: and over the ground.
 */
export const SKY = {
  hop: [110, 420], cone: 1.1, hops: [3, 9], pickFrom: 3,
  bulge: [-25, 70], lift: [40, 80], crazy: [120, 240], crazyShare: 0.3,
  stationRadius: 11, over: 14, tunnel: 9, tunnelThick: 13, ground: 8, built: 70, reach: 8, fall: 3, loopDrop: 40, ds: 4, smoothing: 8, arch: 0.4, clear: 3,
  tunnelShare: 0.5, // chance that an island with rock enough is bored through
};
/**
 * How much a sky coaster of a world of ERA_VARIETY draws its character from the seed (all ranges not approved by owner; the ride check rejects a course that cannot be ridden, so a range
 * needs no safety margin): `bulgeScale`, `liftScale`: factors of SKY.bulge and SKY.lift (flat legs to towering ones); `crazyShare`: share of courses with crazy legs (0 to mostly);
 * `loopDrop`: drop (blocks) after which a loop sits at the foot (low: many loops); `tunnelShare`: chance an island is bored through.
 */
export const SKY_VARIATION = {bulgeScale: [0.5, 1.8], liftScale: [0.7, 1.5], crazyShare: [0, 0.7], loopDrop: [25, 70], tunnelShare: [0.15, 0.9]};

/**
 * Near-pure function (advances the random stream). SKY with its character drawn from a random stream (the seed), within SKY_VARIATION.
 *
 * @param {() => number} rnd
 * @returns {object} a copy of SKY
 * @example varySky(() => 0).crazyShare // 0
 * @example varySky(() => 0).bulge // [-12.5, 35] (the lowest scale of the arches)
 */
export function varySky(rnd) {
  const V = SKY_VARIATION, pick = ([lo, hi]) => lo + (hi - lo) * rnd(), bulge = pick(V.bulgeScale), lift = pick(V.liftScale);
  return {...SKY, bulge: SKY.bulge.map(b => b * bulge), lift: SKY.lift.map(b => b * lift), crazyShare: pick(V.crazyShare), loopDrop: pick(V.loopDrop), tunnelShare: pick(V.tunnelShare)};
}
/** Blocks behind an island's middle where the first station starts (the station is 12 long, so it ends 6 past the middle), and the straight lead (blocks) kept at each end. */
const START_BACK = STATION / 2, LEAD = 3 * STEP;
/** The path ends this far before the last island's middle: the finish (FINISH_RUN of run-out, then the 14 block station) ends at the middle. */
const FINISH_BEFORE = FINISH_RUN + (STATION + 2) / 2;
/** Dense samples per leg of the curve through the control points (the path is then cut into samples SKY.ds apart). */
const CURVE_SAMPLES = 24;
/** Blocks searched ahead of the pilot's last place for the point of the path nearest to it. */
const SEARCH_AHEAD = 4 * STEP;
/** Moves the pilot may make per STEP of path before the course is given up (a path it cannot follow). */
const MOVES_PER_STEP = 4;
/** Waypoints (in STEP) either side of a loop that hold no other loop. */
const LOOP_GAP = 6;
/** The pilot ends its steering this many samples before the end of the path. */
const END_SAMPLES = 2;

/** Pure function. Value of `a + (b - a) * t`. @example lerp(10, 20, 0.25) // 12.5 */
const lerp = (a, b, t) => a + (b - a) * t;
/** Pure function. An ease from 0 to 1 over t in 0..1. @example smoothstep(0.5) // 0.5 */
const smoothstep = t => t * t * (3 - 2 * t);

/**
 * Pure function. The next islands of a chain: from `start`, each hop picks one of the nearest islands that lie HOP away within the cone of the last heading and
 * have not been used, until `hops` islands are chosen or none is left.
 *
 * @param {{x: number, z: number, id: number}[]} islands - the islands the course may use @param {{x: number, z: number, id: number}} start
 * @param {() => number} rnd @param {number} hops - most islands after the first
 * @returns {object[]} the chain, `start` first
 * @example pickChain([{x: 0, z: 0, id: 1}, {x: 200, z: 0, id: 2}, {x: 400, z: 50, id: 3}], {x: 0, z: 0, id: 1}, () => 0, 5).map(i => i.id) // [1, 2, 3]
 */
export function pickChain(islands, start, rnd, hops) {
  const chain = [start], used = new Set([start.id]);
  let heading = null;
  while (chain.length <= hops) {
    const from = chain.at(-1);
    const options = islands.filter(i => !used.has(i.id)).map(i => ({i, d: Math.hypot(i.x - from.x, i.z - from.z), a: Math.atan2(i.z - from.z, i.x - from.x)}))
      .filter(o => o.d >= SKY.hop[0] && o.d <= SKY.hop[1] && (heading === null || Math.abs(wrapAngle(o.a - heading)) <= SKY.cone)).sort((p, q) => p.d - q.d);
    if (!options.length) break;
    const pick = options[Math.floor(rnd() * Math.min(options.length, SKY.pickFrom))];
    chain.push(pick.i); used.add(pick.i.id); heading = pick.a;
  }
  return chain;
}

/**
 * Pure function. The control points [x, z] of the path: the first station's start (START_BACK before the first island's middle), a straight lead after it, the middles of
 * the islands between, a straight lead before the end, and the end (FINISH_BEFORE before the last island's middle).
 *
 * @param {{x: number, z: number}[]} chain - at least two islands
 * @returns {{pts: number[][], node: number[]}} node[j]: the index in pts of island j (the first and last are the start and the end)
 * @example controlPoints([{x: 0, z: 0}, {x: 300, z: 0}]).pts.length // 4
 */
export function controlPoints(chain) {
  const unit = (a, b) => { const d = Math.hypot(b.x - a.x, b.z - a.z); return [(b.x - a.x) / d, (b.z - a.z) / d]; };
  const [ux, uz] = unit(chain[0], chain[1]), [vx, vz] = unit(chain.at(-2), chain.at(-1)), last = chain.at(-1);
  const start = [chain[0].x - ux * START_BACK, chain[0].z - uz * START_BACK], end = [last.x - vx * FINISH_BEFORE, last.z - vz * FINISH_BEFORE];
  const pts = [start, [start[0] + ux * LEAD, start[1] + uz * LEAD], ...chain.slice(1, -1).map(i => [i.x, i.z]), [end[0] - vx * LEAD, end[1] - vz * LEAD], end];
  return {pts, node: chain.map((_, j) => j === 0 ? 0 : j === chain.length - 1 ? pts.length - 1 : j + 1)};
}

/**
 * Pure function. The path: a smooth curve (Catmull-Rom) through the control points, cut into samples exactly `ds` apart along it (a whole number of them: the last sample is
 * the last control point).
 *
 * @param {number[][]} pts @param {number} [ds]
 * @returns {{xz: number[][], at: number[], ds: number}} xz: [[x, z], ...]; at[k]: index of the sample nearest control point k; ds: the spacing really used
 * @example resample([[0, 0], [160, 0]], 4).xz.length // 41
 */
export function resample(pts, ds = SKY.ds) {
  const P = i => pts[Math.max(0, Math.min(pts.length - 1, i))], dense = [pts[0]], marks = [0];
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    for (let k = 1; k <= CURVE_SAMPLES; k++) {
      const t = k / CURVE_SAMPLES, t2 = t * t, t3 = t2 * t;
      dense.push([0, 1].map(a => 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t3)));
    }
    marks.push(dense.length - 1);
  }
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  requirePositive("resample step", ds); // total / ds is the number of samples: 0 or NaN makes it endless
  const total = cum.at(-1), n = Math.max(1, Math.round(total / ds)), xz = [];
  let j = 0;
  for (let k = 0; k <= n; k++) {
    const s = total * k / n;
    while (j < dense.length - 2 && cum[j + 1] < s) j++;
    const f = cum[j + 1] > cum[j] ? (s - cum[j]) / (cum[j + 1] - cum[j]) : 0;
    xz.push([lerp(dense[j][0], dense[j + 1][0], f), lerp(dense[j][1], dense[j + 1][1], f)]);
  }
  return {xz, at: marks.map(m => Math.round(cum[m] / total * n)), ds: total / n};
}

/**
 * Pure function. The height of the rails along the legs between nodes: each leg eases from the node height at its start to the one at its end and arches by its
 * bulge (a sine, so it is zero at both nodes).
 *
 * @param {number} n - samples @param {number[]} at - sample index of each node @param {number[]} level - height at each node @param {number[]} bulge - arch of each leg (one fewer than nodes)
 * @returns {number[]}
 * @example heightsAlong(5, [0, 4], [10, 20], [0]).map(Math.round) // [10, 12, 15, 18, 20]
 */
export function heightsAlong(n, at, level, bulge) {
  const y = new Array(n).fill(level[0]);
  for (let leg = 0; leg < at.length - 1; leg++) for (let i = at[leg]; i <= at[leg + 1]; i++) {
    const t = at[leg + 1] > at[leg] ? (i - at[leg]) / (at[leg + 1] - at[leg]) : 0;
    y[i] = lerp(level[leg], level[leg + 1], smoothstep(t)) + bulge[leg] * Math.sin(Math.PI * t);
  }
  return y;
}

/**
 * Pure function. The samples after which a loop sits: the foot of a drop of SKY.loopDrop blocks or more (a place lower than its neighbours one STEP either side, after a fall
 * from a crest within the last 8 STEP), at least LOOP_GAP STEP apart, not in the first LEVEL_STEPS + 2 or the last RUN_OUT + 2 STEP.
 *
 * @param {number[]} y - heights, `ds` apart @param {number} ds
 * @returns {number[]} sample indexes
 * @example loopSteps([0, 0, 0, 0, 60, 30, 0, 10, 20, 40, 60, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80], 16) // [6]
 */
export function loopSteps(y, ds = STEP, loopDrop = SKY.loopDrop) {
  const k = Math.max(1, Math.round(STEP / ds)), steps = [];
  for (let i = 0; i < y.length; i += k) steps.push(y[i]);
  const out = [];
  for (let i = LEVEL_STEPS + 2; i < steps.length - RUN_OUT - 2; i++) {
    if (!(steps[i] <= steps[i - 1] && steps[i] < steps[i + 1]) || (out.length && i - out.at(-1) < LOOP_GAP)) continue;
    if (Math.max(...steps.slice(Math.max(0, i - 8), i)) - steps[i] >= loopDrop) out.push(i);
  }
  return out.map(i => i * k);
}

/**
 * Pure function. The rail heights of a sky course from its raw shape: smoothed, held over the clearances (`floor`, a minimum per sample), level for LEVEL_STEPS STEP at both
 * ends, and a final approach of RUN_OUT STEP that never climbs and never falls faster than SKY.fall per STEP (a brake run cannot stop a cart that falls fast).
 *
 * @param {number[]} raw - heights from heightsAlong @param {number[]} floor - lowest allowed height per sample @param {number} start - station height at the start @param {number} end - at the end
 * @param {number} ds - blocks between samples
 * @returns {number[]}
 * @example finishHeights(Array(100).fill(50), Array(100).fill(0), 50, 50, 16).length // 100
 */
export function finishHeights(raw, floor, start, end, ds) {
  const n = raw.length, y = smooth(raw, SKY.smoothing), level = Math.ceil(LEVEL_STEPS * STEP / ds), run = Math.min(n - 1, Math.ceil(RUN_OUT * STEP / ds)), fall = SKY.fall * ds / STEP;
  for (let i = n - 1 - level; i >= n - run; i--) y[i] = Math.min(y[i], y[i + 1] + fall);
  for (let i = 0; i < n; i++) y[i] = Math.max(y[i], floor[i]);
  for (let i = n - 2 - level; i >= n - run; i--) y[i] = Math.max(y[i], y[i + 1]);
  for (let i = 0; i < level; i++) { y[i] = start; y[n - 1 - i] = end; }
  return y;
}

/**
 * Query. The course of a sky coaster through a chain of islands: the path, the rail height at each sample of it, the loops. The first and last islands carry the stations;
 * every other island is flown over or (when it has rock enough and a roll says so) bored through; the clearance floor lifts the rails over every island near the path,
 * over the ground and over structures.
 *
 * @param {object} gen - terrain (surfaceY, islandAt) @param {object[]} chain - islands from pickChain (at least two) @param {object[]} islands - every island nearby
 * @param {() => number} rnd @param {(x: number, z: number) => number} blocked - 0..1, 1 where a structure stands @param {object} [sky] - SKY, or varySky(rnd) in a world of ERA_VARIETY
 * @returns {{xz: number[][], ds: number, y: number[], loops: number[], tunnels: number[], exempt: Set<number>}} tunnels: indexes in the chain of the islands that are bored through; loops: sample indexes; exempt: ids of the islands the rails may meet (stations, bored)
 */
export function skyCourse(gen, chain, islands, rnd, blocked, sky = SKY) {
  const {pts, node} = controlPoints(chain), {xz, at, ds} = resample(pts), n = xz.length;
  const dir = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
  const stripTop = (x, z, u) => Math.max(...[0, 3, 6, 9, 12].map(a => gen.islandAt(Math.round(x + u[0] * a), Math.round(z + u[1] * a))?.top ?? -Infinity)); // the highest rock under a station
  const u0 = dir(xz[0], xz[1]), u1 = dir(xz.at(-2), xz.at(-1)), endAt = xz.at(-1);
  const startTop = stripTop(xz[0][0], xz[0][1], u0), endTop = stripTop(endAt[0] + u1[0] * (FINISH_RUN + 1), endAt[1] + u1[1] * (FINISH_RUN + 1), u1);
  const crazy = rnd() < sky.crazyShare, tunnels = [];
  const level = chain.map((isl, j) => {
    if (j === 0) return startTop + 1 + STATION_RISE;
    if (j === chain.length - 1) return endTop + 1 + STATION_RISE;
    if (isl.thick >= SKY.tunnelThick && rnd() < sky.tunnelShare) { tunnels.push(j); return isl.top - SKY.tunnel; }
    return isl.top + 1 + SKY.over;
  });
  const pick = ([lo, hi]) => lo + (hi - lo) * rnd(), last = chain.length - 2;
  const bulge = Array.from({length: chain.length - 1}, (_, k) => {
    const wanted = k === 0 ? pick(sky.lift) : crazy && rnd() < 0.5 ? pick(SKY.crazy) : pick(sky.bulge), room = SKY.arch * (at[node[k + 1]] - at[node[k]]) * ds;
    return Math.max(-room, Math.min(k === last ? 0 : wanted, room)); // the last leg only descends: the final approach must be gentle
  });
  const exempt = new Set([chain[0].id, chain.at(-1).id, ...tunnels.map(j => chain[j].id)]); // the stations' islands and the bored ones need no room over them
  const floor = xz.map(([x, z]) => {
    let f = gen.surfaceY(Math.round(x), Math.round(z)) + 1 + (blocked(Math.round(x), Math.round(z)) > 0 ? SKY.built : SKY.ground);
    for (const isl of islands) if (!exempt.has(isl.id) && Math.hypot(x - isl.x, z - isl.z) < isl.R + SKY.reach) f = Math.max(f, isl.top + 1 + SKY.over);
    return f;
  });
  const y = finishHeights(heightsAlong(n, node.map(k => at[k]), level, bulge), floor, level[0], level.at(-1), ds);
  return {xz, ds, y, loops: loopSteps(y, ds, sky.loopDrop), tunnels, exempt};
}

/**
 * Command. Flies a sky course with a Turtle: a level station, then moves that each turn toward the point of the path one STEP ahead of the one nearest to the turtle, and climb
 * toward the height two STEP ahead (course.js `steer`), the loops at their samples, and the level run-out and the end station. Null when the pilot does not get to the end of
 * the path in MOVES_PER_STEP times the moves it would take at best (a path it cannot follow).
 *
 * @param {{xz: number[][], ds: number, y: number[], loops: number[]}} course - from skyCourse @param {object} style - STYLES.sky
 * @returns {Turtle|null}
 */
export function flyPath({xz, ds, y, loops}, style) {
  const n = xz.length, t = new Turtle([xz[0][0] + 0.5, y[0], xz[0][1] + 0.5], {yaw: yawToward(xz[1][0] - xz[0][0], xz[1][1] - xz[0][1])});
  t.straight(STATION);
  const ahead = (i, d) => Math.min(n - 1, i + Math.round(d / ds)), searchLen = Math.round(SEARCH_AHEAD / ds), later = loops.slice();
  let i = 0;
  for (let move = 0, limit = MOVES_PER_STEP * n * ds / STEP; i < n - 1 - END_SAMPLES; move++) {
    if (move > limit) return null;
    let best = i, bestD = Infinity;
    for (let j = i; j <= Math.min(n - 1, i + searchLen); j++) { const d = Math.hypot(xz[j][0] + 0.5 - t.pos[0], xz[j][1] + 0.5 - t.pos[2]); if (d < bestD) { bestD = d; best = j; } }
    i = best;
    if (i >= n - 1 - END_SAMPLES) break;
    const far = ahead(i, 2 * STEP);
    steer(t, style, xz[ahead(i, STEP)], xz[far], y[far]);
    if (later.length && i >= later[0]) { later.shift(); if (Math.abs(t.pitch) < 0.3) { t.move(8, {climb: -t.pitch, roll: -t.roll}); t.loop(style.loopRadius, LOOP_DRIFT); } }
  }
  t.move(FINISH_RUN, {climb: -t.pitch, roll: -t.roll}).straight(STATION + 2);
  return t;
}

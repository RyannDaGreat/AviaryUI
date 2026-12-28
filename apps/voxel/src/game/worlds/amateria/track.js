/**
 * The orb track of Amateria, as pure geometry: smooth paths through control points, the big ride from the cupola to the Far Light with its
 * three forks, the speed an orb has at each point (it trades height for speed and loses some to friction), and the blocks that draw it.
 * A path is a list of [x, y, z] where y is the FEET height of a rider (the floor of the groove), spaced about STEP blocks apart.
 * No DOM, no three.js: the generator (in the world workers), the runtime and the node tests all import this.
 */
import {TOWER, ISLETS, FAR_LIGHT, GROOVE_FLOOR} from "./age.js";
import {BED, MAX_STEP} from "./ramp.js";

/** Heights of a rail bed are whole eighths of a block (ramp.js). */
const EIGHTHS = 8;

/** Distance between two points of a dense path (blocks). Under half a block, so every cell a path crosses holds a point. */
export const STEP = 0.35;
/** Radius round an island at which the ride circles it, the helix radius round the tower, and the length of the three branches of a fork. */
const ARC_R = 26, HELIX_R = 15, BRANCH_LEN = 20, STUB_LEN = 26;
/** How far a branch turns away from the track's heading (radians): left is +, right is -. The fork has three: left, straight, right. */
export const BRANCH_ANGLE = [0.5, 0, -0.5];
/** Names of the three branches. */
export const BRANCH_NAMES = ["left", "straight", "right"];

/** Pure function. Euclidean length of a 3D vector. */
const len3 = ([x, y, z]) => Math.hypot(x, y, z);
/** Pure function. a - b. */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/**
 * Pure function. Cumulative arc length along a path.
 *
 * @param {number[][]} pts - [[x, y, z], ...]
 * @returns {number[]} distance of each point from the first
 * @example cumulative([[0, 0, 0], [3, 4, 0], [3, 4, 5]]) // [0, 5, 10]
 */
export function cumulative(pts) {
  const out = [0];
  for (let i = 1; i < pts.length; i++) out.push(out[i - 1] + len3(sub(pts[i], pts[i - 1])));
  return out;
}

/**
 * Pure function. The point at distance `s` along a path (clamped to the ends) and the unit direction of the segment there.
 *
 * @param {number[][]} pts @param {number[]} cum - from `cumulative` @param {number} s
 * @returns {{p: number[], dir: number[]}}
 * @example pointAt([[0, 0, 0], [10, 0, 0]], [0, 10], 4).p // [4, 0, 0]
 */
export function pointAt(pts, cum, s) {
  const d = Math.max(0, Math.min(cum[cum.length - 1], s));
  let lo = 1, hi = pts.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < d) lo = mid + 1; else hi = mid; }
  const a = pts[lo - 1], b = pts[lo], l = cum[lo] - cum[lo - 1] || 1, k = (d - cum[lo - 1]) / l;
  return {p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], dir: [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l]};
}

/**
 * Pure function. A path sampled evenly (every `step` blocks of arc length) from a polyline.
 *
 * @param {number[][]} pts @param {number} [step]
 * @returns {number[][]}
 * @example resample([[0, 0, 0], [10, 0, 0]], 5) // [[0, 0, 0], [5, 0, 0], [10, 0, 0]]
 */
export function resample(pts, step = STEP) {
  const cum = cumulative(pts), total = cum[cum.length - 1], n = Math.max(1, Math.round(total / step));
  return Array.from({length: n + 1}, (_, i) => pointAt(pts, cum, total * i / n).p);
}

/** Pure function. One point of a Catmull-Rom curve between p1 and p2 at t in 0..1 (p0 and p3 are the neighbours). */
const catmullPoint = (p0, p1, p2, p3, t) => p1.map((_, k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t ** 3));

/**
 * Pure function. A smooth path through control points (Catmull-Rom; the ends repeat), sampled evenly.
 *
 * @param {number[][]} ctrl - at least two points [x, y, z]
 * @param {number} [step]
 * @returns {number[][]}
 * @example smooth([[0, 0, 0], [10, 0, 0], [20, 0, 0]], 5)[2] // [10, 0, 0]
 */
export function smooth(ctrl, step = STEP) {
  const P = [ctrl[0], ...ctrl, ctrl[ctrl.length - 1]], dense = [];
  for (let i = 1; i < P.length - 2; i++) {
    const n = Math.max(2, Math.ceil(len3(sub(P[i + 1], P[i])) / step));
    for (let j = 0; j < n; j++) dense.push(catmullPoint(P[i - 1], P[i], P[i + 1], P[i + 2], j / n));
  }
  dense.push(ctrl[ctrl.length - 1]);
  return resample(dense, step);
}

/**
 * Pure function. Control points of an arc round a centre, clockwise seen from above (east, then south).
 *
 * @param {number} cx @param {number} cz - centre
 * @param {number} r - radius
 * @param {number} a0 - start angle (0 east, PI/2 south, PI west, 3PI/2 north)
 * @param {number} sweep - radians, positive is clockwise from above
 * @param {number} y0 @param {number} y1 - feet height at the start and the end
 * @param {number} [n] - control points
 * @returns {number[][]}
 * @example arcPoints(0, 0, 10, 0, Math.PI / 2, 5, 5, 2).map(p => p.map(Math.round)) // [[10, 5, 0], [0, 5, 10]]
 */
export function arcPoints(cx, cz, r, a0, sweep, y0, y1, n = 8) {
  return Array.from({length: n + 1}, (_, i) => { const a = a0 + sweep * i / n; return [cx + r * Math.cos(a), y0 + (y1 - y0) * i / n, cz + r * Math.sin(a)]; });
}

/**
 * Pure function. The three exits of a fork: the unit horizontal direction of each branch for a heading.
 *
 * @param {number[]} heading - [hx, hz] unit
 * @returns {number[][]} [[dx, dz] left, straight, right]
 * @example forkDirections([0, -1])[0].map(v => +v.toFixed(2)) // [-0.68, -0.73] (left of north points west of north)
 */
export function forkDirections([hx, hz]) {
  const lx = hz, lz = -hx;
  return BRANCH_ANGLE.map(a => [hx * Math.cos(a) + lx * Math.sin(a), hz * Math.cos(a) + lz * Math.sin(a)]);
}

/** Pure function. Unit horizontal direction of the last stretch of a path. */
function headingOf(path) {
  const a = path[Math.max(0, path.length - 6)], b = path[path.length - 1], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
  return [dx / l, dz / l];
}

/** The legs of the ride, in order. Each has the control points that follow the fork before it (`after` is called with the fork's exit point). */
const FORK_NAMES = ["north", "east", "west"];

/**
 * Pure function. The big ride, built for the three fork settings: one dense path from the cradle to the Far Light, the three forks (where
 * the branches start and which branch is true) and the dead ends of the other branches. The route is the track the true branches make.
 *
 * @param {number[]} route - the branch (0 left, 1 straight, 2 right) that is true at each of the three forks
 * @returns {{path: number[][], forks: {name: string, at: number[], heading: number[], index: number, branches: number[][][]}[], stubs: number[][][], rings: {at: number[], dir: number[]}[]}}
 *   `index` is the position of the fork in `path`; `branches[b]` is the dense path of branch b from the fork (the true one is also part of `path`).
 * @example buildRide([1, 1, 1]).forks.length // 3
 */
export function buildRide(route) {
  const y = TOWER.cupolaFloor + 1.4, parts = [], forks = [], stubs = [], rings = [];
  let path = smooth([[0, y, 1], [0, y - 0.1, 8], [-1.2, y - 0.25, 12.5]]);
  // the helix round the tower: 2 and a quarter turns, down to the west side heading north
  const helix = [];
  for (let i = 0; i <= 36; i++) { const phi = 0.32 + (2.25 * 2 * Math.PI - 0.32) * i / 36; helix.push([-HELIX_R * Math.sin(phi), y - 0.5 - (y - 0.5 - 66) * i / 36, HELIX_R * Math.cos(phi)]); }
  path = smooth([...path.filter((_, i) => i % 6 === 0), ...helix, [-15, 65, -10], [-15, 63.5, -30], [-15, 62.6, -48]]);
  const fork = (k, anchors) => {
    const heading = headingOf(path), at = path[path.length - 1], dirs = forkDirections(heading), index = path.length - 1;
    const exit = b => [at[0] + dirs[b][0] * BRANCH_LEN, at[1] - 0.8, at[2] + dirs[b][1] * BRANCH_LEN];
    const ahead = [at[0] + heading[0] * 4, at[1] - 0.3, at[2] + heading[1] * 4]; // every branch leaves straight, then turns
    const branches = [0, 1, 2].map(b => {
      if (b === route[k]) return smooth([at, ahead, exit(b), ...anchors(exit(b))]);
      const e = exit(b), far = [e[0] + dirs[b][0] * STUB_LEN, e[1] - 3, e[2] + dirs[b][1] * STUB_LEN];
      return smooth([at, ahead, e, [(e[0] + far[0]) / 2, e[1] - 1, (e[2] + far[2]) / 2], far]);
    });
    forks.push({name: FORK_NAMES[k], at, heading, index, branches});
    stubs.push(...branches.filter((_, b) => b !== route[k]));
    path = [...path, ...branches[route[k]].slice(1)];
  };
  const N = ISLETS.weighbridge, E = ISLETS.chime, W = ISLETS.tumble;
  fork(0, () => [[-18, 61, -78], ...arcPoints(N.x, N.z, ARC_R, Math.PI, Math.PI, 58, 55, 8), [28, 54, -96], [38, 53.4, -76], [47, 52.8, -62], [52, 52.4, -52]]);
  fork(1, () => [[74, 51.6, -32], [92, 51.2, -27], ...arcPoints(E.x, E.z, ARC_R, 1.5 * Math.PI, Math.PI, 51, 49, 8), [88, 48.6, 38], [70, 48.3, 50], [55, 48, 56]]);
  fork(2, () => [[32, 45.5, 84], [18, 41.5, 100], [0, 39.6, 104], [-24, 41, 100], [-52, 49, 86], [-80, 55, 56], ...arcPoints(W.x, W.z, ARC_R, 0.5 * Math.PI, Math.PI, 56, 54, 8),
    [-87, 52.4, -36], [-82, 51, -60], [-100, 49.5, -82], [-124, 48, -93], [-138, 46.8, -96], [FAR_LIGHT.x + 3, 46 + GROOVE_FLOOR, FAR_LIGHT.z]]);
  // the ring gates stand on the straight stretches, one every so often
  const ringEvery = Math.round(55 / STEP);
  for (let i = ringEvery; i < path.length - 40; i += ringEvery) { const a = path[i - 3], b = path[i + 3], l = len3(sub(b, a)) || 1; rings.push({index: i, at: path[i], dir: [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l]}); }
  const mid = ([x, y, z]) => [x + 0.5, y, z + 0.5]; // the anchors are block corners; the orb runs along the middle of the rail cells
  return {path: path.map(mid), forks: forks.map(f => ({...f, at: mid(f.at), branches: f.branches.map(b => b.map(mid))})), stubs: stubs.map(s => s.map(mid)), rings: rings.map(r => ({...r, at: mid(r.at)}))};
}

/**
 * Pure function. The speed an orb has at each point of a path (blocks per second): height turns into speed (v squared = v0 squared +
 * 2 G drop), friction takes some away with distance, and the speed stays between a floor (a push keeps the orb from stalling) and a cap.
 *
 * @param {number[][]} path
 * @param {{v0?: number, gravity?: number, friction?: number, vmin?: number, vmax?: number}} [o]
 * @returns {number[]} one speed per point
 * @example rideSpeeds([[0, 10, 0], [0, 10, 100]], {v0: 5})[1] // 5
 */
export function rideSpeeds(path, {v0 = 2, gravity = RIDE.gravity, friction = RIDE.friction, vmin = RIDE.vmin, vmax = RIDE.vmax} = {}) {
  const cum = cumulative(path), y0 = path[0][1];
  return path.map((p, i) => Math.min(vmax, Math.max(vmin, Math.sqrt(Math.max(0, v0 * v0 + 2 * gravity * (y0 - p[1]) - 2 * friction * cum[i])))));
}

/** The ride's physics: effective gravity (blocks per second squared), friction (the same units, per block of track), the slowest and the fastest speed. */
export const RIDE = {gravity: 16, friction: 0.42, vmin: 7, vmax: 26};

/**
 * Pure function. The height of a path where it crosses a plane (x or z equals `border`) near one run of its points, or null when it does not cross.
 *
 * @param {number[][]} path @param {number} i - first point of the run @param {number} j - last point of the run @param {0|2} k - the axis (0 x, 2 z) @param {number} border
 * @returns {number|null}
 * @example crossHeight([[0.5, 4, 0.5], [1.5, 5, 0.5]], 0, 1, 0, 1) // 4.5
 */
export function crossHeight(path, i, j, k, border) {
  for (let s = Math.max(0, i - 1); s <= Math.min(path.length - 2, j); s++) {
    const p = path[s], q = path[s + 1];
    if ((p[k] - border) * (q[k] - border) <= 0 && p[k] !== q[k]) return p[1] + (q[1] - p[1]) * (border - p[k]) / (q[k] - p[k]);
  }
  return null;
}

/**
 * Pure function. The rail cells of a path, in the order the path crosses them: each cell the path passes over, the way its groove runs, and the
 * slope of the bed (ramp.js). A cell's bed top is the path's height where the path crosses the cell's two ends, in eighths of a block, so two
 * cells that meet agree on the height where they meet and the track is one smooth ramp. The cell's y is the lowest block that holds the bed.
 *
 * @param {number[][]} path - dense (STEP apart)
 * @returns {{x: number, y: number, z: number, axis: "x"|"z", a: number, b: number, i: number}[]} unique cells; `a` and `b` are the bed tops (eighths over the cell's bottom) at the low and the high end of the axis; `i` is the first path point in the cell
 * @example railCells([[0.5, 10.375, 0.5], [1.5, 10.375, 0.5], [2.5, 10.375, 0.5]]).map(c => [c.y, c.a, c.b]) // [[10, 3, 3], [10, 3, 3], [10, 3, 3]] (a flat bed 3 eighths thick)
 * @example railCells([[0.5, 10.375, 0.5], [1.5, 10.875, 0.5], [2.5, 11.375, 0.5]]).map(c => [c.y, c.a, c.b]) // a climb of 4 eighths a block
 */
export function railCells(path) {
  const seen = new Map(), n = path.length;
  for (let i = 0; i < n;) {
    const x = Math.floor(path[i][0]), z = Math.floor(path[i][2]);
    let j = i;
    while (j + 1 < n && Math.floor(path[j + 1][0]) === x && Math.floor(path[j + 1][2]) === z) j++;
    const before = path[Math.max(0, i - 1)], after = path[Math.min(n - 1, j + 1)];
    const axis = Math.abs(after[0] - before[0]) >= Math.abs(after[2] - before[2]) ? "x" : "z", k = axis === "x" ? 0 : 2, c = axis === "x" ? x : z;
    const rising = after[k] >= before[k]; // the path runs toward the high end of the axis
    const lo = crossHeight(path, i, j, k, c) ?? path[rising ? i : j][1], hi = crossHeight(path, i, j, k, c + 1) ?? path[rising ? j : i][1];
    const H0 = Math.round(lo * EIGHTHS), H1 = Math.round(hi * EIGHTHS), step = H1 - H0;
    if (Math.abs(step) > MAX_STEP) throw new Error(`rail cell ${x},${z} rises ${step} eighths in one block: no ramp block that steep`);
    const y = Math.floor((Math.min(H0, H1) - BED) / EIGHTHS), key = `${x},${y},${z}`;
    if (!seen.has(key)) seen.set(key, {x, y, z, axis, a: H0 - y * EIGHTHS, b: H1 - y * EIGHTHS, i});
    i = j + 1;
  }
  return [...seen.values()];
}

/**
 * Pure function. Where the stilts stand: one every `every` blocks of track, at the rail cell, so the generator can run a post down to the
 * ground.
 *
 * @param {number[][]} path @param {number} [every]
 * @returns {{x: number, y: number, z: number}[]} the rail cell each stilt holds up
 */
export function stiltSpots(path, every = 7) {
  const cum = cumulative(path), out = [];
  let next = 0;
  for (const c of railCells(path)) if (cum[c.i] >= next) { next += every; out.push({x: c.x, y: c.y, z: c.z}); }
  return out;
}

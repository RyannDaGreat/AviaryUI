/**
 * The feature frame and the path maths of the funfair rides (pure but for the frame, which writes blocks).
 *
 * A feature is drawn in its own frame: `u` blocks toward the main walk from the bay's middle cell, `v` blocks south of it, `y` up (0 = the top ground block, so the
 * first air block is y 1). The frame is in CELL units: cell (u, v) is the cell u, v steps from the middle cell, and a point (u, v) is the middle of that cell. Mirroring
 * (a bay east of the walk has the walk to its west) is then exact: cell (u, v) of the frame is park cell (cx + front * u, cz + v) and nothing is off by one.
 * A path is a list of [u, y, v] points; `y` is the height of the surface a vehicle stands on (1 = the walk), so the block under it is at `floor(y) - 1`.
 */

/**
 * Command. A frame that writes blocks of a feature (u, y, v) into a column builder `b` through the park origin `O` ([x, L, z] of the park's middle), the feature's
 * middle cell `centre` ([cx, cz] in park cells) and `front` (+1: the walk is toward +x, -1: toward -x).
 *
 * @param {object} b - column builder (structures/kit.js makeBuilder)
 * @param {number[]} O @param {number[]} centre @param {number} front
 */
export function featureFrame(b, O, [cx, cz], front) {
  const X = u => O[0] + cx + front * u, Z = v => O[2] + cz + v, Y = y => O[1] + y;
  return {
    front, b,
    /** Command. One block. */
    set: (u, y, v, id) => b.set(X(u), Y(y), Z(v), id),
    /** Command. An inclusive box (any corner order); `only(oldId)` limits which cells change. */
    fill: (u0, y0, v0, u1, y1, v1, id, only) => b.fill(X(u0), Y(y0), Z(v0), X(u1), Y(y1), Z(v1), id, only),
    /** Query. The block at a cell. */
    get: (u, y, v) => b.get(X(u), Y(y), Z(v)),
    /** Query. World x, z of a frame point (cell units). */
    world: (u, v) => [X(u) + 0.5, Z(v) + 0.5],
  };
}

/**
 * Command. A filled disc (cells whose middle is within `r` of (cu, cv)) from y0 to y1.
 *
 * @param {object} F - a feature frame @param {number} cu @param {number} cv @param {number} r @param {number} y0 @param {number} y1 @param {number} id
 * @param {(oldId: number) => boolean} [only]
 */
export function disc(F, cu, cv, r, y0, y1, id, only) {
  const R = Math.ceil(r);
  for (let v = Math.round(cv) - R; v <= Math.round(cv) + R; v++) for (let u = Math.round(cu) - R; u <= Math.round(cu) + R; u++) {
    if (Math.hypot(u - cu, v - cv) <= r) F.fill(u, y0, v, u, y1, v, id, only);
  }
}

/**
 * Command. A ring of cells (distance from (cu, cv) between `r0` and `r1`) from y0 to y1.
 *
 * @param {object} F @param {number} cu @param {number} cv @param {number} r0 @param {number} r1 @param {number} y0 @param {number} y1 @param {number} id
 */
export function ring(F, cu, cv, r0, r1, y0, y1, id) {
  const R = Math.ceil(r1);
  for (let v = Math.round(cv) - R; v <= Math.round(cv) + R; v++) for (let u = Math.round(cu) - R; u <= Math.round(cu) + R; u++) {
    const d = Math.hypot(u - cu, v - cv);
    if (d >= r0 && d <= r1) F.fill(u, y0, v, u, y1, v, id);
  }
}

/**
 * Pure function. One round of Chaikin corner cutting of a polyline of [u, y, v] points (each corner is replaced by two points a quarter either side), which rounds a
 * path so a vehicle turns smoothly. `closed` joins the last point to the first; an open path keeps its two ends.
 *
 * @param {number[][]} pts @param {boolean} closed
 * @returns {number[][]}
 * @example chaikin([[0, 1, 0], [4, 1, 0], [4, 1, 4]], false).length // 6
 * @example chaikin([[0, 1, 0], [4, 1, 0], [4, 1, 4], [0, 1, 4]], true).length // 8
 */
export function chaikin(pts, closed) {
  const out = [], n = pts.length, lerp = (a, b, t) => a.map((c, i) => c + (b[i] - c) * t);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    if (!closed && i === 0) out.push(a);
    out.push(lerp(a, b, 0.25), lerp(a, b, 0.75));
    if (!closed && i === n - 2) out.push(b);
  }
  return closed || n < 3 ? out : [out[0], ...out.slice(1, -1), out.at(-1)];
}

/** Distance between the samples of a path (blocks): small enough that a block painted along it has no gap. */
export const PATH_STEP = 0.25;

/**
 * Pure function. A path as dense samples: the corners are rounded `rounds` times, then the line is cut into steps of PATH_STEP blocks. `length` is the arc length (for a
 * closed path it includes the closing run). Sample k is at arc length k * PATH_STEP (the last is at `length`).
 *
 * @param {number[][]} pts - [u, y, v] corners @param {{closed?: boolean, rounds?: number}} [o]
 * @returns {{u: Float32Array, y: Float32Array, v: Float32Array, n: number, length: number, closed: boolean, step: number}}
 * @example makePath([[0, 1, 0], [10, 1, 0]], {rounds: 0}).length // 10
 * @example makePath([[0, 1, 0], [10, 1, 0], [10, 1, 10], [0, 1, 10]], {closed: true, rounds: 0}).length // 40
 */
export function makePath(pts, {closed = false, rounds = 3} = {}) {
  let line = pts.map(p => [...p]);
  for (let i = 0; i < rounds; i++) line = chaikin(line, closed);
  if (closed) line.push(line[0]);
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1], line[i][2] - line[i - 1][2]));
  const length = cum.at(-1), n = Math.round(length / PATH_STEP) + 1, step = length / (n - 1), u = new Float32Array(n), y = new Float32Array(n), v = new Float32Array(n);
  let seg = 1;
  for (let k = 0; k < n; k++) {
    const s = k * step;
    while (seg < line.length - 1 && cum[seg] < s) seg++;
    const t = cum[seg] === cum[seg - 1] ? 0 : (s - cum[seg - 1]) / (cum[seg] - cum[seg - 1]), a = line[seg - 1], b = line[seg];
    u[k] = a[0] + (b[0] - a[0]) * t; y[k] = a[1] + (b[1] - a[1]) * t; v[k] = a[2] + (b[2] - a[2]) * t;
  }
  return {u, y, v, n, length, closed, step};
}

/**
 * Pure function. The point of a path at arc length `s` (wrapped on a closed path, clamped on an open one), written into `out` (no allocation per frame):
 * out = [u, y, v, du, dv] where (du, dv) is the unit heading in the plane.
 *
 * @param {ReturnType<typeof makePath>} path @param {number} s @param {number[]} [out]
 * @returns {number[]}
 * @example pathPoint(makePath([[0, 1, 0], [10, 1, 0]], {rounds: 0}), 5).map(Math.round) // [5, 1, 0, 1, 0]
 * @example pathPoint(makePath([[0, 1, 0], [10, 1, 0]], {rounds: 0}), 99)[0] // 10
 */
export function pathPoint(path, s, out = [0, 0, 0, 0, 0]) {
  const {u, y, v, n, length, closed, step} = path;
  const t = closed ? ((s % length) + length) % length : Math.max(0, Math.min(length, s)), f = t / step, k = Math.min(n - 2, Math.floor(f)), w = f - k;
  out[0] = u[k] + (u[k + 1] - u[k]) * w; out[1] = y[k] + (y[k + 1] - y[k]) * w; out[2] = v[k] + (v[k + 1] - v[k]) * w;
  const k2 = Math.min(n - 1, k + 2), k0 = Math.max(0, k - 1), du = u[k2] - u[k0], dv = v[k2] - v[k0], h = Math.hypot(du, dv) || 1;
  out[3] = du / h; out[4] = dv / h;
  return out;
}

/**
 * Pure function. The arc length of the path point nearest to a spot (u, v), by a scan of the samples (used for the go-karts and for placing posts, not per frame).
 *
 * @example nearestOnPath(makePath([[0, 1, 0], [10, 1, 0]], {rounds: 0}), 4.1, 3).toFixed(1) // "4.0"
 */
export function nearestOnPath(path, pu, pv) {
  let best = 0, bd = Infinity;
  for (let k = 0; k < path.n; k++) { const d = (path.u[k] - pu) ** 2 + (path.v[k] - pv) ** 2; if (d < bd) { bd = d; best = k; } }
  return best * path.step;
}

/**
 * Pure function. Yaw of a heading (du, dv) in the frame, for a frame whose +u is world `front * x`: yaw 0 looks toward -z (world), positive turns left. The nose of every
 * vehicle block list is local -z.
 *
 * @example yawOfHeading(0, -1, 1) // 0 (heading north)
 * @example yawOfHeading(1, 0, 1).toFixed(2) // "-1.57" (heading east, front +1)
 * @example yawOfHeading(1, 0, -1).toFixed(2) // "1.57" (the same frame heading west)
 */
export const yawOfHeading = (du, dv, front) => Math.atan2(-front * du, -dv);

/**
 * Pure function. The assembly position that puts a local point `pivot` of the block list at the world point (px, py, pz) when the assembly is turned by `yaw` about the vertical.
 *
 * @example poseFor([10, 5, 20], 0, [0.5, 0, 0.5]) // [9.5, 5, 19.5]
 * @example poseFor([10, 5, 20], Math.PI / 2, [0.5, 0, 0.5]).map(c => +c.toFixed(2)) // [9.5, 5, 20.5]
 */
export function poseFor([px, py, pz], yaw, pivot) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [px - (pivot[0] * c + pivot[2] * s), py - pivot[1], pz - (-pivot[0] * s + pivot[2] * c)];
}

/**
 * Command. Paints a ribbon of blocks along a path (a channel, a track, a road): a floor `half` cells either side of the path, a wall on each edge, and posts under any
 * part that is high above the ground. The floor lies under the vehicle (cell y = floor(path y) - 1); walls stand on the edge; posts are logs every `postGap` cells.
 *
 * @param {object} F - feature frame
 * @param {ReturnType<typeof makePath>} path
 * @param {{half: number, floor: number|((u: number, v: number) => number), wall?: number, wallHeight?: number, post?: number, postGap?: number, postFrom?: number, skip?: (u: number, v: number) => boolean}} o
 *   `floor`: a block id, or a function of the cell (u, v) giving the id (a pattern); `postFrom`: floor cells at or above this y get a post (default 3)
 */
export function paintPath(F, path, {half, floor, wall = 0, wallHeight = 1, post = 0, postGap = 3, postFrom = 3, skip}) {
  const floors = new Map(), walls = new Map(), reach = half + 0.5, outer = half + 1.5;
  const R = Math.ceil(outer);
  for (let k = 0; k < path.n; k += 2) {
    const pu = path.u[k], pv = path.v[k], py = Math.floor(path.y[k]) - 1;
    for (let v = Math.round(pv) - R; v <= Math.round(pv) + R; v++) for (let u = Math.round(pu) - R; u <= Math.round(pu) + R; u++) {
      const d = Math.hypot(u - pu, v - pv), key = u + "," + v;
      if (skip?.(u, v)) continue;
      if (d <= reach) floors.set(key, Math.max(floors.get(key) ?? -Infinity, py));
      else if (d <= outer) walls.set(key, Math.max(walls.get(key) ?? -Infinity, py));
    }
  }
  for (const [key, y] of floors) {
    const [u, v] = key.split(",").map(Number);
    F.set(u, y, v, typeof floor === "function" ? floor(u, v) : floor);
    if (post && y >= postFrom && u % postGap === 0 && v % postGap === 0) F.fill(u, 0, v, u, y - 1, v, post);
  }
  if (wall) for (const [key, y] of walls) {
    if (floors.has(key)) continue;
    const [u, v] = key.split(",").map(Number);
    F.fill(u, y, v, u, y + wallHeight, v, wall); // from the floor cell up, so it joins the floor
  }
}

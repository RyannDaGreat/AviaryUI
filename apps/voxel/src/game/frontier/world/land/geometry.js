/**
 * Plane geometry of the varied Frontier land: nearest point on a set of polylines (rivers, roads) with a grid index, and an A* router over a cost
 * function. Pure code: no DOM, no three.js; runs in the world workers, on the main thread and in the offline scripts.
 */

/** Cell width (blocks) of the segment index: a query looks at the 3 x 3 cells round the point. A polyline segment is cut into pieces of at most this length so it is found from any cell it passes. */
const INDEX_CELL = 24;

/**
 * Pure function. The point on segment a-b nearest to p.
 *
 * @param {number[]} p - [x, z] @param {number[]} a - [x, z, ...] @param {number[]} b - [x, z, ...]
 * @returns {{d: number, t: number}} distance and position along the segment (0 at a, 1 at b)
 * @example nearOnSegment([5, 3], [0, 0], [10, 0]) // {d: 3, t: 0.5}
 */
export function nearOnSegment(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len2 = dx * dx + dz * dz;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / len2));
  return {d: Math.hypot(p[0] - (a[0] + dx * t), p[1] - (a[1] + dz * t)), t};
}

/**
 * Pure function (returns a closure over a table built once). An index of polylines for nearest-segment queries.
 *
 * @param {Array<{pts: number[][]}>} lines - polylines; each point is [x, z, ...extra] (extra numbers are interpolated along the line)
 * @param {number} reach - blocks: the farthest a query looks (answers beyond it are null)
 * @returns {(x: number, z: number) => ({line: number, seg: number, d: number, t: number, at: number[]}|null)} nearest line within reach: `at` is the interpolated point [x, z, ...extra]
 * @example nearestLine([{pts: [[0, 0, 10], [100, 0, 20]]}], 30)(50, 8) // {line: 0, seg: 0, d: 8, t: 0.5, at: [50, 0, 15]}
 */
export function nearestLine(lines, reach) {
  const grid = new Map(), key = (i, j) => i * 100003 + j;
  lines.forEach((ln, li) => {
    for (let si = 0; si + 1 < ln.pts.length; si++) {
      const a = ln.pts[si], b = ln.pts[si + 1];
      const i0 = Math.floor((Math.min(a[0], b[0]) - reach) / INDEX_CELL), i1 = Math.floor((Math.max(a[0], b[0]) + reach) / INDEX_CELL);
      const j0 = Math.floor((Math.min(a[1], b[1]) - reach) / INDEX_CELL), j1 = Math.floor((Math.max(a[1], b[1]) + reach) / INDEX_CELL);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([li, si]); }
    }
  });
  return (x, z) => {
    const list = grid.get(key(Math.floor(x / INDEX_CELL), Math.floor(z / INDEX_CELL)));
    if (!list) return null;
    let best = null;
    for (const [li, si] of list) {
      const a = lines[li].pts[si], b = lines[li].pts[si + 1], {d, t} = nearOnSegment([x, z], a, b);
      if (d <= reach && (!best || d < best.d)) best = {line: li, seg: si, d, t, at: a.map((v, k) => v + (b[k] - v) * t)};
    }
    return best;
  };
}

/** The eight neighbour steps of the router: [dx, dz, length]. */
const STEPS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

/**
 * Pure function. Cheapest path over a grid (A*, 8 neighbours) from a to b, or (b a function) to the nearest cell it accepts (then plain Dijkstra). The step cost is `cost(x, z)` per block of the cell stepped into, times the step length.
 *
 * @param {number[]} a - [x, z] in blocks @param {number[]|((x: number, z: number) => boolean)} b - [x, z] in blocks, or a test of the goal cells
 * @param {(x: number, z: number) => number} cost - cost per block at a point (>= 1 is a plain ground; Infinity is impassable)
 * @param {{x0: number, z0: number, x1: number, z1: number, step: number}} box - the area the path may use, and the grid step in blocks
 * @returns {number[][]|null} the path as [x, z] points a .. b (null when b cannot be reached)
 * @example routeOver([0, 0], [8, 0], () => 1, {x0: 0, z0: -8, x1: 8, z1: 8, step: 4}) // [[0, 0], [4, 0], [8, 0]]
 * @example routeOver([0, 0], (x) => x >= 8, () => 1, {x0: 0, z0: -8, x1: 16, z1: 8, step: 4}) // [[0, 0], [4, 0], [8, 0]]
 */
export function routeOver(a, b, cost, box) {
  const {x0, z0, step} = box, W = Math.floor((box.x1 - x0) / step) + 1, Hh = Math.floor((box.z1 - z0) / step) + 1;
  const cellOf = p => [Math.round((p[0] - x0) / step), Math.round((p[1] - z0) / step)];
  const toAny = typeof b === "function", [ax, az] = cellOf(a), [bx, bz] = toAny ? [0, 0] : cellOf(b), id = (i, j) => j * W + i;
  const g = new Float64Array(W * Hh).fill(Infinity), from = new Int32Array(W * Hh).fill(-1), closed = new Uint8Array(W * Hh);
  const heap = [], push = (f, v) => { heap.push([f, v]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const heur = (i, j) => (toAny ? 0 : Math.hypot(i - bx, j - bz) * step); // cost per block is at least 1 (see the contract of `cost`)
  g[id(ax, az)] = 0; push(heur(ax, az), id(ax, az));
  while (heap.length) {
    const [, v] = pop();
    if (closed[v]) continue;
    closed[v] = 1;
    const i = v % W, j = (v - i) / W;
    if (toAny ? b(x0 + i * step, z0 + j * step) : i === bx && j === bz) { const out = []; for (let c = v; c >= 0; c = from[c]) out.push([x0 + (c % W) * step, z0 + Math.floor(c / W) * step]); return out.reverse(); }
    for (const [dx, dz, len] of STEPS) {
      const ni = i + dx, nj = j + dz;
      if (ni < 0 || nj < 0 || ni >= W || nj >= Hh) continue;
      const c = cost(x0 + ni * step, z0 + nj * step);
      if (!isFinite(c)) continue;
      const w = id(ni, nj), ng = g[v] + c * len * step;
      if (ng < g[w]) { g[w] = ng; from[w] = v; push(ng + heur(ni, nj), w); }
    }
  }
  return null;
}

/**
 * Pure function. Resamples a polyline into `n` pieces of equal length along it: the n + 1 points.
 *
 * @param {number[][]} pts - [x, z] points @param {number} n - pieces
 * @returns {number[][]}
 * @example splitEvenly([[0, 0], [10, 0], [10, 10]], 4) // [[0, 0], [5, 0], [10, 0], [10, 5], [10, 10]]
 */
export function splitEvenly(pts, n) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const out = [];
  for (let k = 0, i = 1; k <= n; k++) {
    const at = cum[cum.length - 1] * k / n;
    while (i < pts.length - 1 && cum[i] < at) i++;
    const span = cum[i] - cum[i - 1] || 1, t = (at - cum[i - 1]) / span;
    out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]);
  }
  return out;
}

/**
 * Pure function. Smooth deterministic noise in 0..1 (value noise: hashed lattice points, smoothstep blend) with features about `wave` blocks wide.
 *
 * @param {number} x @param {number} z - blocks @param {number} wave - lattice spacing in blocks @param {number} salt - another salt, another noise
 * @returns {number} 0..1
 * @example valueNoise(10, 20, 50, 1) === valueNoise(10, 20, 50, 1) // true
 * @example valueNoise(0, 0, 50, 1) >= 0 // true
 */
export function valueNoise(x, z, wave, salt) {
  const lattice = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(salt + 1, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  const fx = x / wave, fz = z / wave, i = Math.floor(fx), j = Math.floor(fz), s = t => t * t * (3 - 2 * t), tx = s(fx - i), tz = s(fz - j);
  return (lattice(i, j) * (1 - tx) + lattice(i + 1, j) * tx) * (1 - tz) + (lattice(i, j + 1) * (1 - tx) + lattice(i + 1, j + 1) * tx) * tz;
}

/**
 * Pure function. One pass of Chaikin corner cutting: each segment is replaced by its points a quarter and three quarters along; the ends stay.
 *
 * @param {number[][]} pts - [x, z] points
 * @returns {number[][]} 2 * (n - 1) points
 * @example chaikin([[0, 0], [4, 0], [4, 4]]) // [[0, 0], [1, 0], [3, 0], [4, 1], [4, 3], [4, 4]]
 */
export function chaikin(pts) {
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1]; out.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25], [ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]); }
  out[out.length - 1] = pts[pts.length - 1];
  return out;
}

/**
 * Pure function. Winds a polyline: each point moves sideways (across the line) by smooth noise of up to `amp` blocks; the ends stay put and the first and last quarter wave fade in and out.
 *
 * @param {number[][]} pts - [x, z] points, spaced well under `wave` @param {number} amp - sideways reach in blocks @param {number} wave - noise wavelength in blocks @param {number} salt
 * @returns {number[][]} same count of points
 * @example meander([[0, 0], [10, 0], [20, 0]], 0, 50, 1) // [[0, 0], [10, 0], [20, 0]]
 */
export function meander(pts, amp, wave, salt) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum[cum.length - 1];
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const fade = Math.min(1, cum[i] / (wave / 4), (total - cum[i]) / (wave / 4)), off = (valueNoise(cum[i], salt * 131, wave, salt) * 2 - 1) * amp * fade;
    return [p[0] - (b[1] - a[1]) / len * off, p[1] + (b[0] - a[0]) / len * off];
  });
}

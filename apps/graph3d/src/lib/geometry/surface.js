/**
 * Parametric surface meshes: a (u, v) grid mapped through fn(u, v, P, out) -> (x, y, z).
 * Explicit, polar, cylindrical and spherical surfaces all arrive here as parametric maps (see README contracts).
 */
import { accumulateFaceNormals, flipMesh } from './mesh.js';

// Central-difference step as a fraction of one grid cell: small enough for O(h^2) accuracy, large enough that
// float64 round-off (about 1e-16 / h relative) stays invisible.
const NORMAL_STEP_FRACTION = 1e-3;
// |dP/du x dP/dv| below this fraction of |dP/du| |dP/dv| means the tangents are (nearly) zero or parallel:
// sphere poles, cone tips, folds. Those vertices take their normal from the surrounding triangles instead.
const DEGENERATE_RATIO = 1e-6;
// Vertices closer than this fraction of the median edge length count as one point (seams u=0~2pi, poles).
const WELD_FRACTION = 1e-4;
// Edges longer than this fraction of the bounds diagonal are suspects for a discontinuity (tan, 1/x). Suspects are
// only a cheap pre-filter: the bisection test in spansJump decides, so a low value costs evaluations, not quality.
const JUMP_BOUNDS_FRACTION = 0.05;
// Without bounds, edges longer than this many median edge lengths are suspects (same pre-filter role).
const JUMP_MEDIAN_FACTOR = 10;
// Bisection test: on a continuous map the longer half of a sub-segment soon gets shorter than this fraction of the
// whole; across a jump it never does (the jump stays inside one half however small it gets).
const CONTINUITY_SHRINK = 0.75;
// Hard limit: float64 has a 52-bit mantissa, so after ~53 halvings the parameter interval cannot shrink any more.
// A jump still unresolved at that scale is a true discontinuity.
const MAX_BISECTIONS = 60;
// Open surfaces whose summed normal is below this fraction of their total area curl around (tubes, cylinders):
// orient those away from their centroid instead of along an axis.
const SYMMETRIC_RATIO = 0.01;
// The typical edge length only scales tolerances, so a strided sample of this many edges is as good as all of
// them and keeps a big sort out of the hot path.
const MEDIAN_SAMPLES = 4096;

/**
 * Pure function. True when x, y, z of a point are finite AND representable as float32 (|v| < 3.4e38), because
 * the mesh is stored in Float32Arrays.
 *
 * @example finitePoint([1, 2, 3]) // true
 * @example finitePoint([1, NaN, 3]) // false
 * @example finitePoint([1e39, 0, 0]) // false (overflows float32)
 */
export function finitePoint(p, i = 0) {
  return Number.isFinite(Math.fround(p[i])) && Number.isFinite(Math.fround(p[i + 1])) && Number.isFinite(Math.fround(p[i + 2]));
}

/**
 * Pure function (if evalAt is pure). Decides whether the path s -> evalAt(s), s in [0, 1], jumps (is discontinuous)
 * between its known end points p0 = evalAt(0) and p1 = evalAt(1). Bisects towards the longer half: a continuous path
 * shrinks by about half per step, a jump never shrinks; a non-finite midpoint (a pole hit exactly) is a jump.
 *
 * @param {(s: number, out: Float64Array) => void} evalAt - writes the point at s into out
 * @param {ArrayLike<number>} p0 - [3] point at s = 0
 * @param {ArrayLike<number>} p1 - [3] point at s = 1
 * @returns {boolean}
 *
 * @example
 * // y = tan(x) across its pole at pi/2: x from 1.5 to 1.7
 * const tanPath = (s, o) => { const x = 1.5 + 0.2 * s; o[0] = x; o[1] = Math.tan(x); o[2] = 0; };
 * spansJump(tanPath, [1.5, Math.tan(1.5), 0], [1.7, Math.tan(1.7), 0]) // true
 * @example
 * // y = x^3 from 9 to 10: steep (271 units) but continuous
 * const cube = (s, o) => { const x = 9 + s; o[0] = x; o[1] = x ** 3; o[2] = 0; };
 * spansJump(cube, [9, 729, 0], [10, 1000, 0]) // false
 */
export function spansJump(evalAt, p0, p1) {
  const pa = Float64Array.from(p0), pb = Float64Array.from(p1), pm = new Float64Array(3);
  const d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  let a = 0, b = 1, len = d(pa, pb);
  for (let depth = 0; depth < MAX_BISECTIONS; depth++) {
    if (len === 0) return false;
    const m = (a + b) / 2;
    evalAt(m, pm);
    if (!Number.isFinite(pm[0] + pm[1] + pm[2])) return true;
    const la = d(pa, pm), lb = d(pm, pb);
    if (Math.max(la, lb) < CONTINUITY_SHRINK * len) return false;
    if (la >= lb) { b = m; pb.set(pm); len = la; } else { a = m; pa.set(pm); len = lb; }
  }
  return true;
}

/**
 * Pure function. Decides whether a mesh should be flipped so its normals face "outward", given that triangle
 * (a, b, c) faces along (b - a) x (c - a):
 * - closed surface: outward = positive signed volume about the centroid.
 * - open surface: the summed normal points to + along its dominant axis (z = f(x, y) faces up, x = f(y, z) faces +x),
 *   unless the surface curls around (summed normal ~ 0, e.g. a cylinder): then away from the centroid.
 *
 * @param {Float32Array|Float64Array} positions - [N*3]
 * @param {Uint32Array} indices - [T*3]
 * @param {boolean} closed - true when the mesh has no boundary edges
 * @returns {boolean}
 *
 * @example
 * // one triangle in the xy plane wound clockwise seen from +z: faces -z, so flip
 * shouldFlip(new Float32Array([0,0,0, 0,1,0, 1,0,0]), new Uint32Array([0, 1, 2]), false) // true
 */
export function shouldFlip(positions, indices, closed) {
  const c = [0, 0, 0], m = [0, 0, 0];
  let area = 0;
  const T = indices.length / 3;
  if (T === 0) return false;
  for (let t = 0; t < indices.length; t++) for (let k = 0; k < 3; k++) c[k] += positions[indices[t] * 3 + k] / indices.length;
  let volume = 0, outward = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, q = indices[t + 2] * 3;
    const ax = positions[a] - c[0], ay = positions[a + 1] - c[1], az = positions[a + 2] - c[2];
    const bx = positions[b] - c[0], by = positions[b + 1] - c[1], bz = positions[b + 2] - c[2];
    const qx = positions[q] - c[0], qy = positions[q + 1] - c[1], qz = positions[q + 2] - c[2];
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = qx - ax, vy = qy - ay, vz = qz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    m[0] += nx; m[1] += ny; m[2] += nz;
    area += Math.hypot(nx, ny, nz);
    volume += ax * (by * qz - bz * qy) + ay * (bz * qx - bx * qz) + az * (bx * qy - by * qx);
    outward += nx * (ax + bx + qx) + ny * (ay + by + qy) + nz * (az + bz + qz);
  }
  if (closed) return volume < 0;
  if (Math.hypot(m[0], m[1], m[2]) >= SYMMETRIC_RATIO * area) {
    const k = [0, 1, 2].reduce((best, i) => (Math.abs(m[i]) > Math.abs(m[best]) ? i : best), 0);
    return m[k] < 0;
  }
  return outward < 0;
}

/**
 * Pure function. Median of an array of numbers (NaN when empty).
 *
 * @example median([5, 1, 9, 3]) // 5 (upper median)
 */
export function median(values) {
  if (values.length === 0) return NaN;
  const sorted = Float64Array.from(values).sort();
  return sorted[sorted.length >> 1];
}

/**
 * Pure function (if fn and colorFn are pure). Builds an indexed, smooth-shaded mesh of a parametric surface.
 *
 * Grid: nu x nv cells, (nu+1)(nv+1) vertices, vertex k = j*(nu+1) + i at u = lerp(uRange, i/nu), v = lerp(vRange, j/nv).
 * - Normals: cross product of central differences dP/du x dP/dv of fn (one-sided where fn is undefined past an edge).
 *   Where that is degenerate (poles, cusps) the normal is the area-weighted average of the triangles around every
 *   vertex at the same position (welded), so sphere poles and seams shade smoothly.
 * - Non-finite vertices are dropped (with every triangle that touches them). Triangles that span a discontinuity
 *   (tan, 1/x) are dropped: suspect edges (longer than jumpLimit) get the bisection test of spansJump.
 * - Orientation: see shouldFlip (closed: outward; open: along the dominant axis or away from the centroid).
 * - Invalid vertices are written as (0, 0, 0) with value NaN so bounding-sphere code stays finite; no index uses them.
 *
 * @param {object} o
 * @param {(u: number, v: number, P: object, out: Float64Array) => void} o.fn - writes x, y, z into out
 * @param {object} o.P - parameter values {name: number}
 * @param {[number, number]} o.uRange
 * @param {[number, number]} o.vRange
 * @param {number} o.nu - cells along u
 * @param {number} o.nv - cells along v
 * @param {(x, y, z, u, v, P) => number} [o.colorFn] - colour value per vertex (default z)
 * @param {{x: number[], y: number[], z: number[]}} [o.bounds] - view bounds; sets the jump pre-filter length
 * @param {number} [o.jumpLimit] - explicit jump pre-filter length (overrides bounds)
 * @param {boolean} [o.orient=true] - apply shouldFlip; false keeps the dP/du x dP/dv side
 * @returns {{positions: Float32Array, normals: Float32Array, indices: Uint32Array, values: Float32Array,
 *   params: Float32Array, nu: number, nv: number, uEdgeOk: Uint8Array, vEdgeOk: Uint8Array, closed: boolean}}
 *   positions/normals [N*3], values [N], params [N*2] (u, v), indices [T*3];
 *   uEdgeOk [(nv+1)*nu] (edge (i,j)-(i+1,j) at j*nu+i drawable), vEdgeOk [nv*(nu+1)] (edge (i,j)-(i,j+1) at j*(nu+1)+i).
 *
 * @example
 * const saddle = surfaceMesh({ fn: (u, v, P, o) => { o[0] = u; o[1] = v; o[2] = u * u - v * v; },
 *   P: {}, uRange: [-1, 1], vRange: [-1, 1], nu: 10, nv: 10 });
 * // saddle.positions.length === 121 * 3, saddle.indices.length === 200 * 3, normals face +z
 */
export function surfaceMesh({ fn, P, uRange, vRange, nu, nv, colorFn = null, bounds = null, jumpLimit = null, orient = true }) {
  const nU = nu + 1, N = nU * (nv + 1);
  const [u0, u1] = uRange, [v0, v1] = vRange;
  const uAt = (i) => u0 + (u1 - u0) * (i / nu), vAt = (j) => v0 + (v1 - v0) * (j / nv);
  const pos = new Float64Array(N * 3), params = new Float32Array(N * 2), ok = new Uint8Array(N);
  const out = new Float64Array(3);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const k = j * nU + i, u = uAt(i), v = vAt(j);
    fn(u, v, P, out);
    pos.set(out, k * 3);
    params[k * 2] = u; params[k * 2 + 1] = v;
    ok[k] = finitePoint(out) ? 1 : 0;
  }
  const edgeLength = (k1, k2) => Math.hypot(pos[k1 * 3] - pos[k2 * 3], pos[k1 * 3 + 1] - pos[k2 * 3 + 1], pos[k1 * 3 + 2] - pos[k2 * 3 + 2]);

  // Typical edge length: scale for welding and (without bounds) for the jump pre-filter.
  const lengths = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const k = j * nU + i;
    if (i < nu && ok[k] && ok[k + 1]) lengths.push(edgeLength(k, k + 1));
    if (j < nv && ok[k] && ok[k + nU]) lengths.push(edgeLength(k, k + nU));
  }
  const stride = Math.ceil(lengths.length / MEDIAN_SAMPLES);
  const typical = median(stride > 1 ? lengths.filter((_, i) => i % stride === 0) : lengths);
  const limit = jumpLimit ?? (bounds
    ? JUMP_BOUNDS_FRACTION * Math.hypot(bounds.x[1] - bounds.x[0], bounds.y[1] - bounds.y[0], bounds.z[1] - bounds.z[0])
    : JUMP_MEDIAN_FACTOR * typical);

  // edgeOk(k1, k2): both ends valid and no jump between them (only suspects pay for the bisection).
  const pathOut = new Float64Array(3);
  const edgeOk = (k1, k2) => {
    if (!ok[k1] || !ok[k2]) return 0;
    if (!(edgeLength(k1, k2) > limit)) return 1;
    const ua = params[k1 * 2], va = params[k1 * 2 + 1], ub = params[k2 * 2], vb = params[k2 * 2 + 1];
    const path = (s, o) => { fn(ua + (ub - ua) * s, va + (vb - va) * s, P, o); };
    pathOut.set(pos.subarray(k2 * 3, k2 * 3 + 3));
    return spansJump(path, pos.subarray(k1 * 3, k1 * 3 + 3), pathOut) ? 0 : 1;
  };
  const uEdgeOk = new Uint8Array((nv + 1) * nu), vEdgeOk = new Uint8Array(nv * nU);
  for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) uEdgeOk[j * nu + i] = edgeOk(j * nU + i, j * nU + i + 1);
  for (let j = 0; j < nv; j++) for (let i = 0; i <= nu; i++) vEdgeOk[j * nU + i] = edgeOk(j * nU + i, (j + 1) * nU + i);

  // Normals: central differences; degenerate ones (poles, cusps) are filled in from welded face normals below.
  const normals = new Float32Array(N * 3), du = new Float64Array(3), dv = new Float64Array(3);
  const fa = new Float64Array(3), fb = new Float64Array(3);
  const hu = (u1 - u0) / nu * NORMAL_STEP_FRACTION, hv = (v1 - v0) / nv * NORMAL_STEP_FRACTION;
  // derivative(...) writes the difference along one grid direction into d (scaled per grid step; scale cancels).
  const derivative = (k, u, v, eu, ev, d) => {
    fn(u + eu, v + ev, P, fa); fn(u - eu, v - ev, P, fb);
    const okA = finitePoint(fa), okB = finitePoint(fb);
    for (let c = 0; c < 3; c++) {
      const p = pos[k * 3 + c];
      d[c] = okA && okB ? fa[c] - fb[c] : okA ? 2 * (fa[c] - p) : okB ? 2 * (p - fb[c]) : NaN;
    }
  };
  const needsFallback = [];
  for (let k = 0; k < N; k++) {
    if (!ok[k]) continue;
    const u = uAt(k % nU), v = vAt(Math.floor(k / nU));
    derivative(k, u, v, hu, 0, du);
    derivative(k, u, v, 0, hv, dv);
    const nx = du[1] * dv[2] - du[2] * dv[1], ny = du[2] * dv[0] - du[0] * dv[2], nz = du[0] * dv[1] - du[1] * dv[0];
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    const scale = Math.sqrt((du[0] * du[0] + du[1] * du[1] + du[2] * du[2]) * (dv[0] * dv[0] + dv[1] * dv[1] + dv[2] * dv[2]));
    if (!(len > DEGENERATE_RATIO * scale) || !Number.isFinite(len)) { needsFallback.push(k); continue; }
    normals[k * 3] = nx / len; normals[k * 3 + 1] = ny / len; normals[k * 3 + 2] = nz / len;
  }

  // Weld coincident vertices into groups. Only grid-boundary vertices (seams, poles) and degenerate ones can
  // coincide in a way that matters; interior vertices keep their own group (cheap, and self-intersections of the
  // surface are never welded).
  const tol = WELD_FRACTION * typical;
  const weld = new Int32Array(N).fill(-1), groupOf = new Map();
  let groups = 0;
  const onBoundary = (k) => { const i = k % nU, j = Math.floor(k / nU); return i === 0 || i === nu || j === 0 || j === nv; };
  const weldVertex = (k) => {
    const q = (c) => (tol > 0 ? Math.round(pos[k * 3 + c] / tol) : pos[k * 3 + c]);
    const key = q(0) + ',' + q(1) + ',' + q(2);
    if (!groupOf.has(key)) groupOf.set(key, groups++);
    weld[k] = groupOf.get(key);
  };
  for (let k = 0; k < N; k++) if (ok[k] && onBoundary(k)) weldVertex(k);
  for (const k of needsFallback) if (weld[k] < 0) weldVertex(k);
  for (let k = 0; k < N; k++) if (ok[k] && weld[k] < 0) weld[k] = groups++;

  // Triangles (a, b, c) and (a, c, d) per quad; drop invalid, jumping and welded-degenerate ones.
  const tris = [];
  let dropped = false;
  const addTri = (keep, a, b, c) => {
    if (!keep) { dropped = true; return; }
    if (weld[a] === weld[b] || weld[b] === weld[c] || weld[a] === weld[c]) return;
    tris.push(a, b, c);
  };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * nU + i, b = a + 1, c = a + nU + 1, d = a + nU;
    const uLo = uEdgeOk[j * nu + i], uHi = uEdgeOk[(j + 1) * nu + i], vLo = vEdgeOk[j * nU + i], vHi = vEdgeOk[j * nU + i + 1];
    const diag = (uLo && vHi) || (uHi && vLo) ? edgeOk(a, c) : 0;
    addTri(uLo && vHi && diag, a, b, c);
    addTri(uHi && vLo && diag, a, c, d);
  }
  const indices = Uint32Array.from(tris);

  if (needsFallback.length) {
    const acc = accumulateFaceNormals(pos, indices), groupSum = new Float64Array(groups * 3);
    for (let k = 0; k < N; k++) if (ok[k]) for (let c = 0; c < 3; c++) groupSum[weld[k] * 3 + c] += acc[k * 3 + c];
    for (const k of needsFallback) {
      const g = weld[k] * 3, len = Math.hypot(groupSum[g], groupSum[g + 1], groupSum[g + 2]);
      if (len > 0) for (let c = 0; c < 3; c++) normals[k * 3 + c] = groupSum[g + c] / len;
    }
  }

  // Closed: no triangle was dropped, and every (non-degenerate) grid-boundary edge is glued to another one by the
  // welding (u seam to u seam, pole rows collapse). Interior grid edges always have two triangles then.
  const boundaryUses = new Map();
  const countEdge = (k1, k2) => {
    const p = weld[k1], q = weld[k2];
    if (p === q) return;
    const key = Math.min(p, q) * groups + Math.max(p, q);
    boundaryUses.set(key, (boundaryUses.get(key) ?? 0) + 1);
  };
  for (let i = 0; i < nu; i++) { countEdge(i, i + 1); countEdge(nv * nU + i, nv * nU + i + 1); }
  for (let j = 0; j < nv; j++) { countEdge(j * nU, (j + 1) * nU); countEdge(j * nU + nu, (j + 1) * nU + nu); }
  const closed = indices.length > 0 && !dropped && [...boundaryUses.values()].every((n) => n === 2);
  if (orient && shouldFlip(pos, indices, closed)) flipMesh(normals, indices);

  const positions = new Float32Array(N * 3), values = new Float32Array(N).fill(NaN);
  for (let k = 0; k < N; k++) {
    if (!ok[k]) continue;
    const x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2];
    positions[k * 3] = x; positions[k * 3 + 1] = y; positions[k * 3 + 2] = z;
    values[k] = colorFn ? colorFn(x, y, z, params[k * 2], params[k * 2 + 1], P) : z;
  }
  return { positions, normals, indices, values, params, nu, nv, uEdgeOk, vEdgeOk, closed };
}

/**
 * Pure function. Line-segment indices for the u and v iso-parameter lines of a surfaceMesh grid: every `every`-th
 * row and column plus the last ones (the boundary). Segments over invalid or jumping edges are skipped when the
 * mesh (with uEdgeOk / vEdgeOk) is given.
 *
 * @param {number} nu - cells along u
 * @param {number} nv - cells along v
 * @param {number|[number, number]} every - one grid line per this many cells (or [along u, along v])
 * @param {{uEdgeOk: Uint8Array, vEdgeOk: Uint8Array}} [mesh] - from surfaceMesh
 * @returns {Uint32Array} [S*2] vertex index pairs (for THREE.LineSegments)
 *
 * @example wireframeIndices(2, 1, 1) // Uint32Array [0,1, 1,2, 3,4, 4,5, 0,3, 1,4, 2,5]
 * @example wireframeIndices(4, 4, 2).length / 2 // 24 (3 rows x 4 + 3 columns x 4)
 */
export function wireframeIndices(nu, nv, every, mesh = null) {
  const nU = nu + 1, out = [], [everyU, everyV] = Array.isArray(every) ? every : [every, every];
  const lines = (n, step) => { const l = []; for (let i = 0; i < n; i += step) l.push(i); if (l[l.length - 1] !== n) l.push(n); return l; };
  for (const j of lines(nv, everyV)) for (let i = 0; i < nu; i++) {
    if (!mesh || mesh.uEdgeOk[j * nu + i]) out.push(j * nU + i, j * nU + i + 1);
  }
  for (const i of lines(nu, everyU)) for (let j = 0; j < nv; j++) {
    if (!mesh || mesh.vEdgeOk[j * nU + i]) out.push(j * nU + i, (j + 1) * nU + i);
  }
  return Uint32Array.from(out);
}

/**
 * Pure function. Iso-parameter grid lines of a surfaceMesh as ready-to-draw segment end points: about
 * `linesPerSide` lines along each parameter (plus the boundary lines), skipping segments over non-finite
 * vertices or dropped discontinuities.
 *
 * @param {{positions: Float32Array, nu: number, nv: number, uEdgeOk: Uint8Array, vEdgeOk: Uint8Array}} mesh - from surfaceMesh
 * @param {number} linesPerSide - wanted lines per parameter direction
 * @returns {Float32Array} [S*2*3] segment end points (for THREE.LineSegments)
 *
 * @example
 * const m = surfaceMesh({ fn: (u, v, P, o) => { o[0] = u; o[1] = v; o[2] = 0; }, P: {}, uRange: [0, 1], vRange: [0, 1], nu: 4, nv: 4 });
 * gridLineSegments(m, 2).length / 6 // 24 segments: lines at u = 0, 0.5, 1 and v = 0, 0.5, 1, 4 segments each
 */
export function gridLineSegments(mesh, linesPerSide) {
  const every = [mesh.nu, mesh.nv].map((n) => Math.max(1, Math.round(n / linesPerSide)));
  const pairs = wireframeIndices(mesh.nu, mesh.nv, every, mesh), out = new Float32Array(pairs.length * 3);
  for (let s = 0; s < pairs.length; s++) out.set(mesh.positions.subarray(pairs[s] * 3, pairs[s] * 3 + 3), s * 3);
  return out;
}

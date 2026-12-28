// Tests for the pure geometry modules. Run: node --test src/lib/geometry/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  surfaceMesh, wireframeIndices, gridLineSegments, spansJump, shouldFlip, curvePoints, odeTrajectory, tubeMesh,
  polylineSegments, transportFrames, finiteRuns, marchingCubes, fieldArrows, streamlines, contourSegments, niceLevels,
  COLORMAPS, colormap, colorizeValues, colormapGradientCSS, accumulateFaceNormals,
} from './index.js';
import { buildFieldFn } from './implicit.worker.js';

// Hand-written test functions (no math module).
const sphereFn = (u, v, P, o) => { o[0] = Math.sin(v) * Math.cos(u); o[1] = Math.sin(v) * Math.sin(u); o[2] = Math.cos(v); };
const graph = (f) => (u, v, P, o) => { o[0] = u; o[1] = v; o[2] = f(u, v); };
const gyroid = (x, y, z) => Math.sin(x) * Math.cos(y) + Math.sin(y) * Math.cos(z) + Math.sin(z) * Math.cos(x);
const lorenz = (x, y, z, t, P, o) => { o[0] = 10 * (y - x); o[1] = x * (28 - z) - y; o[2] = x * y - 8 / 3 * z; };
const dot = (a, i, b, j) => a[i * 3] * b[j * 3] + a[i * 3 + 1] * b[j * 3 + 1] + a[i * 3 + 2] * b[j * 3 + 2];
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b} (tol ${tol})`);

/** Every vertex normal agrees with the summed normals of its triangles (winding matches normals). */
function windingAgrees(mesh) {
  const acc = accumulateFaceNormals(mesh.positions, mesh.indices), used = new Uint8Array(mesh.positions.length / 3);
  for (const i of mesh.indices) used[i] = 1;
  for (let v = 0; v < used.length; v++) if (used[v] && !(dot(acc, v, mesh.normals, v) > 0)) return false;
  return true;
}

/** Map of undirected edge -> number of triangles using it. */
function edgeUses(indices) {
  const uses = new Map();
  for (let t = 0; t < indices.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = indices[t + e], b = indices[t + (e + 1) % 3], key = Math.min(a, b) + ',' + Math.max(a, b);
    uses.set(key, (uses.get(key) ?? 0) + 1);
  }
  return uses;
}

test('sphere parametric surface: outward unit normals, smooth poles, closed', () => {
  const m = surfaceMesh({ fn: sphereFn, P: {}, uRange: [0, 2 * Math.PI], vRange: [0, Math.PI], nu: 48, nv: 24 });
  const N = m.positions.length / 3;
  assert.equal(N, 49 * 25);
  assert.equal(m.closed, true);
  for (let k = 0; k < N; k++) {
    near(Math.hypot(m.normals[k * 3], m.normals[k * 3 + 1], m.normals[k * 3 + 2]), 1, 1e-5, `normal length at ${k}`);
    assert.ok(dot(m.normals, k, m.positions, k) > 0.999, `normal ${k} not outward/radial`);
  }
  near(m.normals[2], 1, 1e-6, 'north pole normal');
  near(m.normals[(N - 1) * 3 + 2], -1, 1e-6, 'south pole normal');
  assert.ok(windingAgrees(m));
});

test('explicit saddle: vertex and triangle counts, upward normals', () => {
  const m = surfaceMesh({ fn: graph((x, y) => x * x - y * y), P: {}, uRange: [-1, 1], vRange: [-1, 1], nu: 10, nv: 10 });
  assert.equal(m.positions.length, 121 * 3);
  assert.equal(m.indices.length, 200 * 3);
  assert.equal(m.params.length, 121 * 2);
  for (let k = 0; k < 121; k++) assert.ok(m.normals[k * 3 + 2] > 0);
  assert.ok(windingAgrees(m));
  assert.equal(m.values[120], m.positions[120 * 3 + 2]); // values default to z
});

test('y = f(x, z) style parameter order still faces + along its axis', () => {
  const m = surfaceMesh({ fn: (u, v, P, o) => { o[0] = u; o[1] = 0.1 * u * v; o[2] = v; }, P: {}, uRange: [-1, 1], vRange: [-1, 1], nu: 6, nv: 6 });
  assert.ok(m.normals[1] > 0);
  assert.ok(windingAgrees(m));
});

test('tan(x): triangles across the poles are dropped, the rest kept', () => {
  const m = surfaceMesh({ fn: graph((x) => Math.tan(x)), P: {}, uRange: [-3, 3], vRange: [-1, 1], nu: 60, nv: 4,
    bounds: { x: [-3, 3], y: [-1, 1], z: [-10, 10] } });
  const p = m.positions;
  for (let t = 0; t < m.indices.length; t += 3) {
    const xs = [0, 1, 2].map((e) => p[m.indices[t + e] * 3]);
    for (const pole of [Math.PI / 2, -Math.PI / 2]) assert.ok(!(Math.min(...xs) < pole && Math.max(...xs) > pole), 'triangle spans a pole');
  }
  assert.equal(m.indices.length / 3, 60 * 4 * 2 - 2 * 4 * 2); // one column of cells per pole lost
  const steep = surfaceMesh({ fn: graph((x) => x ** 3), P: {}, uRange: [-10, 10], vRange: [-1, 1], nu: 20, nv: 2,
    bounds: { x: [-10, 10], y: [-1, 1], z: [-10, 10] } });
  assert.equal(steep.indices.length / 3, 20 * 2 * 2, 'steep continuous surface must keep every triangle');
});

test('1/x: non-finite vertices drop their triangles; grid lines skip them', () => {
  const m = surfaceMesh({ fn: graph((x) => 1 / x), P: {}, uRange: [-1, 1], vRange: [0, 1], nu: 4, nv: 1 });
  for (const i of m.indices) assert.notEqual(i % 5, 2, 'vertex at x = 0 is used');
  assert.ok(Number.isNaN(m.values[2]));
  for (const v of gridLineSegments(m, 4)) assert.ok(Number.isFinite(v));
});

test('spansJump examples', () => {
  const tanPath = (s, o) => { const x = 1.5 + 0.2 * s; o[0] = x; o[1] = Math.tan(x); o[2] = 0; };
  assert.equal(spansJump(tanPath, [1.5, Math.tan(1.5), 0], [1.7, Math.tan(1.7), 0]), true);
  const cube = (s, o) => { const x = 9 + s; o[0] = x; o[1] = x ** 3; o[2] = 0; };
  assert.equal(spansJump(cube, [9, 729, 0], [10, 1000, 0]), false);
  const step = (s, o) => { o[0] = s; o[1] = s < 0.37 ? 0 : 5; o[2] = 0; };
  assert.equal(spansJump(step, [0, 0, 0], [1, 5, 0]), true);
});

test('shouldFlip example', () => {
  assert.equal(shouldFlip(new Float32Array([0, 0, 0, 0, 1, 0, 1, 0, 0]), new Uint32Array([0, 1, 2]), false), true);
});

test('wireframeIndices and gridLineSegments', () => {
  assert.deepEqual([...wireframeIndices(2, 1, 1)], [0, 1, 1, 2, 3, 4, 4, 5, 0, 3, 1, 4, 2, 5]);
  assert.equal(wireframeIndices(4, 4, 2).length / 2, 24);
  const flat = surfaceMesh({ fn: graph(() => 0), P: {}, uRange: [0, 1], vRange: [0, 1], nu: 4, nv: 4 });
  assert.equal(gridLineSegments(flat, 2).length / 6, 24);
});

test('marching cubes sphere: vertices on the sphere, outward normals, watertight', () => {
  const res = 24, b = { x: [-1.5, 1.5], y: [-1.5, 1.5], z: [-1.5, 1.5] }, cell = 3 / res;
  const m = marchingCubes({ fn: (x, y, z) => x * x + y * y + z * z - 1, P: {}, bounds: b, res: [res, res, res] });
  const V = m.positions.length / 3;
  assert.ok(V > 100);
  for (let v = 0; v < V; v++) {
    const r = Math.hypot(m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2]);
    assert.ok(Math.abs(r - 1) < cell, `vertex radius ${r}`);
    assert.ok(dot(m.normals, v, m.positions, v) / r > 0.95, 'normal not outward');
  }
  for (const [edge, count] of edgeUses(m.indices)) assert.equal(count, 2, `edge ${edge} used ${count} times`);
  assert.ok(windingAgrees(m));
  near(m.values[0], m.positions[2], 0, 'values default to z');
});

test('marching cubes: NaN field gives no surface there, colorFn fills values', () => {
  const fn = (x, y, z) => (x < 0 ? NaN : x * x + y * y + z * z - 1);
  const m = marchingCubes({ fn, P: {}, bounds: { x: [-1.5, 1.5], y: [-1.5, 1.5], z: [-1.5, 1.5] }, res: [12, 12, 12], colorFn: (x) => 2 * x });
  for (let v = 0; v < m.positions.length / 3; v++) {
    assert.ok(m.positions[v * 3] >= -1e-6, 'vertex in the NaN half');
    near(m.values[v], 2 * m.positions[v * 3], 1e-6);
  }
});

test('marching cubes gyroid 96^3 in well under a second', () => {
  const b = { x: [-5, 5], y: [-5, 5], z: [-5, 5] };
  marchingCubes({ fn: gyroid, P: {}, bounds: b, res: [32, 32, 32] }); // warm-up (JIT)
  const t0 = performance.now();
  const m = marchingCubes({ fn: gyroid, P: {}, bounds: b, res: [96, 96, 96] });
  const ms = performance.now() - t0;
  console.log(`gyroid 96^3: ${ms.toFixed(0)} ms, ${m.positions.length / 3} vertices, ${m.indices.length / 3} triangles`);
  assert.ok(ms < 1000, `took ${ms} ms`);
  for (const v of m.normals) assert.ok(Number.isFinite(v));
});

test('worker field function builder', () => {
  assert.equal(buildFieldFn('return x + y + z;')(1, 2, 3, {}), 6);
  assert.equal(buildFieldFn('return x * P["a"];')(2, 0, 0, { a: 4 }), 8);
});

test('curvePoints: NaN where undefined', () => {
  const pts = curvePoints({ fn: (t, P, o) => { o[0] = t; o[1] = Math.sqrt(t); o[2] = 0; }, P: {}, tRange: [-1, 1], n: 3 });
  assert.ok(Number.isNaN(pts[0]) && Number.isNaN(pts[1]) && Number.isNaN(pts[2]));
  assert.deepEqual([...pts.slice(3)], [0, 0, 0, 1, 1, 0]);
  assert.deepEqual(finiteRuns(pts), [[1, 3]]);
});

test('Lorenz RK4 matches an independent fine-step reference', () => {
  const traj = odeTrajectory({ fn: lorenz, P: {}, start: [1, 1, 1], dt: 0.01, steps: 100 });
  assert.equal(traj.length, 101 * 3);
  // independent reference: hand-written RK4 with 10x smaller steps, t = 1
  let s = [1, 1, 1];
  const f = (p) => { const o = [0, 0, 0]; lorenz(p[0], p[1], p[2], 0, {}, o); return o; };
  const h = 0.001;
  for (let i = 0; i < 1000; i++) {
    const k1 = f(s), k2 = f(s.map((v, c) => v + h / 2 * k1[c])), k3 = f(s.map((v, c) => v + h / 2 * k2[c])), k4 = f(s.map((v, c) => v + h * k3[c]));
    s = s.map((v, c) => v + h / 6 * (k1[c] + 2 * k2[c] + 2 * k3[c] + k4[c]));
  }
  for (let c = 0; c < 3; c++) near(traj[300 + c], s[c], 2e-3, `Lorenz coordinate ${c}`);
});

test('odeTrajectory stops early on blow-up', () => {
  const traj = odeTrajectory({ fn: (x, y, z, t, P, o) => { o[0] = x * x; o[1] = 0; o[2] = 0; }, P: {}, start: [1, 0, 0], dt: 0.01, steps: 1000 });
  assert.ok(traj.length < 1001 * 3 && traj.length > 50 * 3, `length ${traj.length / 3}`);
  for (const v of traj) assert.ok(Number.isFinite(v));
});

test('tube on a helix: finite, continuous frames, correct winding, caps', () => {
  const n = 400, pts = curvePoints({ fn: (t, P, o) => { o[0] = Math.cos(t); o[1] = Math.sin(t); o[2] = 0.2 * t; }, P: {}, tRange: [0, 6 * Math.PI], n });
  const frames = transportFrames(Float64Array.from(pts), false);
  for (let i = 0; i < n; i++) {
    near(dot(frames.R, i, frames.T, i), 0, 1e-9, 'R not perpendicular to T');
    if (i) assert.ok(dot(frames.R, i, frames.R, i - 1) > 0.99, `frame jump at ${i}`);
  }
  const tube = tubeMesh(pts, { radius: 0.05, radialSegments: 8, caps: true });
  for (const v of tube.positions) assert.ok(Number.isFinite(v));
  for (const v of tube.normals) assert.ok(Number.isFinite(v));
  assert.ok(windingAgrees(tube));
  assert.equal(tube.values[0], 0);
  near(tube.values[(n - 1) * 8], 1, 1e-6);
  assert.equal(tube.pointIndex[(n - 1) * 8 + 3], n - 1);
  const capped = edgeUses(tube.indices);
  for (const [edge, count] of capped) assert.equal(count, 2, `capped tube edge ${edge} open`);
});

test('tube: gaps split pieces; closed loop meets itself', () => {
  const gap = tubeMesh(new Float32Array([0, 0, 0, 1, 0, 0, NaN, NaN, NaN, 2, 0, 0, 3, 0, 0]), { radialSegments: 4 });
  assert.equal(gap.positions.length / 3, 4 * 4);
  assert.equal(gap.indices.length / 3, 2 * 4 * 2);
  const n = 200, pts = curvePoints({ fn: (t, P, o) => { // trefoil knot: strong torsion, so holonomy is non-zero
    o[0] = Math.sin(t) + 2 * Math.sin(2 * t); o[1] = Math.cos(t) - 2 * Math.cos(2 * t); o[2] = -Math.sin(3 * t); }, P: {}, tRange: [0, 2 * Math.PI], n });
  const frames = transportFrames(Float64Array.from(pts.slice(0, (n - 1) * 3)), true);
  assert.ok(dot(frames.R, n - 2, frames.R, 0) > 0.95, 'loop does not close smoothly');
  const loop = tubeMesh(pts, { radialSegments: 6, closed: true });
  assert.ok(windingAgrees(loop));
  for (const [, count] of edgeUses(loop.indices)) assert.equal(count, 2);
});

test('tube: 20 000-point Lorenz attractor is fast', () => {
  const traj = odeTrajectory({ fn: lorenz, P: {}, start: [1, 1, 1], dt: 0.005, steps: 20000 });
  const t0 = performance.now();
  const tube = tubeMesh(traj, { radius: 0.1, radialSegments: 8 });
  const ms = performance.now() - t0;
  console.log(`Lorenz tube 20001 points: ${ms.toFixed(0)} ms, ${tube.positions.length / 3} vertices`);
  assert.ok(ms < 500, `took ${ms} ms`);
  for (const v of tube.normals) assert.ok(Number.isFinite(v));
});

test('polylineSegments skips NaN gaps', () => {
  assert.deepEqual([...polylineSegments(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0]))], [0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 1, 0]);
  assert.equal(polylineSegments(new Float32Array([0, 0, 0, NaN, NaN, NaN, 1, 1, 1])).length, 0);
});

test('contour of z = x^2 + y^2 at level 1 is the unit circle', () => {
  const m = surfaceMesh({ fn: graph((x, y) => x * x + y * y), P: {}, uRange: [-2, 2], vRange: [-2, 2], nu: 60, nv: 60 });
  const seg = contourSegments({ positions: m.positions, indices: m.indices, values: m.values, levels: [1] });
  assert.ok(seg.length > 0);
  let length = 0;
  for (let s = 0; s < seg.length; s += 6) {
    for (const o of [0, 3]) near(Math.hypot(seg[s + o], seg[s + o + 1]), 1, 0.01, 'contour radius');
    length += Math.hypot(seg[s + 3] - seg[s], seg[s + 4] - seg[s + 1], seg[s + 5] - seg[s + 2]);
  }
  near(length, 2 * Math.PI, 0.02 * 2 * Math.PI, 'contour length');
  assert.deepEqual([...contourSegments({ positions: new Float32Array([0, 0, 0, 2, 0, 0, 0, 2, 0]), indices: new Uint32Array([0, 1, 2]),
    values: new Float32Array([0, 2, 2]), levels: [1] })], [1, 0, 0, 0, 1, 0]);
});

test('niceLevels', () => {
  assert.deepEqual(niceLevels(0, 10, 5), [0, 2, 4, 6, 8, 10]);
  assert.deepEqual(niceLevels(-1.3, 2.7, 8), [-1, -0.5, 0, 0.5, 1, 1.5, 2, 2.5]);
  assert.deepEqual(niceLevels(1, 1, 5), []);
});

test('field arrows and streamlines', () => {
  const rot = (x, y, z, P, o) => { o[0] = -y; o[1] = x; o[2] = 0; };
  const f = fieldArrows({ fn: rot, P: {}, bounds: { x: [-1, 1], y: [-1, 1], z: [-1, 1] }, n: 2 });
  assert.deepEqual([...f.origins.slice(0, 3)], [-0.5, -0.5, -0.5]);
  assert.deepEqual([...f.vectors.slice(0, 3)], [0.5, -0.5, 0]);
  near(f.maxMagnitude, Math.SQRT1_2, 1e-6);
  assert.equal(f.magnitudes.length, 8);
  const [line] = streamlines({ fn: rot, P: {}, seeds: [[1, 0, 0]], steps: 100, h: 0.05 });
  assert.equal(line.length, 101 * 3);
  for (let i = 0; i < 101; i++) near(Math.hypot(line[i * 3], line[i * 3 + 1]), 1, 1e-5, 'streamline left the circle');
});

test('colormaps: endpoints, grey for NaN, CSS gradient', () => {
  assert.equal(COLORMAPS.length, 9);
  const hex = (rgb) => rgb.map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('');
  assert.equal(hex(colormap('viridis', 0)), '440154');
  assert.equal(hex(colormap('viridis', 1)), 'fde725');
  assert.equal(hex(colormap('magma', 0)), '000004');
  assert.equal(hex(colormap('turbo', 1)), '7a0402');
  assert.equal(hex(colormap('viridis', -3)), '440154', 'clamps below 0');
  for (const name of COLORMAPS) for (const t of [0, 0.33, 1]) for (const c of colormap(name, t)) assert.ok(c >= 0 && c <= 1);
  const rgb = colorizeValues([0, 10, NaN], 0, 10, 'viridis');
  assert.deepEqual([...rgb.slice(6)], [0.5, 0.5, 0.5]);
  near(rgb[3], 253 / 255, 1e-6);
  assert.equal(colormapGradientCSS('viridis', 2), 'linear-gradient(to right, rgb(68, 1, 84) 0%, rgb(253, 231, 37) 100%)');
  assert.throws(() => colormap('nope', 0), /Unknown colormap/);
});

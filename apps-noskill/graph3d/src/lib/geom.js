// Geometry builders: turn specs + ranges into typed arrays (data-space coordinates).
import { niceStep, getLut, sampleLinear } from './colors.js';

const TAU = Math.PI * 2;

export function defaultRange(name, bounds) {
  switch (name) {
    case 'x': return bounds.x.slice();
    case 'y': return bounds.y.slice();
    case 'z': return bounds.z.slice();
    case 'phi': return [0, Math.PI];
    case 'r': return [0, Math.max(Math.abs(bounds.x[0]), Math.abs(bounds.x[1]), Math.abs(bounds.y[0]), Math.abs(bounds.y[1]))];
    case 'rho': return [0, 5];
    default: return [0, TAU];
  }
}

export function resolveRange(spec, name, bounds) {
  const d = defaultRange(name, bounds);
  const r = spec.ranges && spec.ranges[name];
  let lo = d[0], hi = d[1];
  if (r) {
    const a = r.lo(), b = r.hi();
    if (Number.isFinite(a)) lo = a;
    if (Number.isFinite(b)) hi = b;
  }
  if (!(hi > lo)) { const m = lo; lo = Math.min(lo, hi); hi = Math.max(m, hi); if (hi === lo) hi = lo + 1e-6; }
  return [lo, hi];
}

const BIG = 1e8;
const fin3 = (p) => Math.abs(p[0]) < BIG && Math.abs(p[1]) < BIG && Math.abs(p[2]) < BIG;

function box6(bounds) {
  return [bounds.x[0], bounds.x[1], bounds.y[0], bounds.y[1], bounds.z[0], bounds.z[1]];
}

// Is a set of corner values entirely outside / straddling the whole box on some axis?
function cullQuad(pa, pb, pc, pd, B) {
  for (let k = 0; k < 3; k++) {
    const lo = B[k * 2], hi = B[k * 2 + 1];
    const a = pa[k], b = pb[k], c = pc[k], d = pd[k];
    const mn = Math.min(a, b, c, d), mx = Math.max(a, b, c, d);
    if (mn > hi || mx < lo) return true; // fully outside on this side
    if (mx > hi && mn < lo) return true; // spans the entire range (asymptote)
  }
  return false;
}

/** Parametric surface on a (nu x nv) grid. Returns positions/normals/uv/index + grid info. */
export function buildSurface(spec, rngs, nu, nv, bounds) {
  const [u0, u1] = rngs[0], [v0, v1] = rngs[1];
  const fn = spec.fn;
  const W = nu + 1, H = nv + 1, N = W * H;
  const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = new Float32Array(N * 2);
  const ok = new Uint8Array(N), degenerate = new Uint8Array(N);
  const du = (u1 - u0) / nu, dv = (v1 - v0) / nv;
  const hu = Math.max(Math.abs(u1 - u0), 1e-9) * 1e-4, hv = Math.max(Math.abs(v1 - v0), 1e-9) * 1e-4;
  const pts = new Array(N);
  for (let j = 0; j < H; j++) {
    const v = v0 + j * dv;
    for (let i = 0; i < W; i++) {
      const u = u0 + i * du;
      const idx = j * W + i;
      const p = fn(u, v);
      uv[idx * 2] = u; uv[idx * 2 + 1] = v;
      if (!fin3(p)) { ok[idx] = 0; pts[idx] = [NaN, NaN, NaN]; continue; }
      pts[idx] = p;
      ok[idx] = 1;
      pos[idx * 3] = p[0]; pos[idx * 3 + 1] = p[1]; pos[idx * 3 + 2] = p[2];
      const a = fn(u + hu, v), b = fn(u - hu, v), c = fn(u, v + hv), d = fn(u, v - hv);
      const tux = a[0] - b[0], tuy = a[1] - b[1], tuz = a[2] - b[2];
      const tvx = c[0] - d[0], tvy = c[1] - d[1], tvz = c[2] - d[2];
      let nx = tuy * tvz - tuz * tvy, ny = tuz * tvx - tux * tvz, nz = tux * tvy - tuy * tvx;
      const l = Math.hypot(nx, ny, nz);
      if (l > 1e-20 && Number.isFinite(l)) { nor[idx * 3] = nx / l; nor[idx * 3 + 1] = ny / l; nor[idx * 3 + 2] = nz / l; } else degenerate[idx] = 1;
    }
  }
  const B = box6(bounds);
  const idxs = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
      if (!(ok[a] && ok[b] && ok[c] && ok[d])) continue;
      if (cullQuad(pts[a], pts[b], pts[c], pts[d], B)) continue;
      idxs.push(a, b, c, b, d, c);
    }
  }
  const index = Uint32Array.from(idxs);
  fixDegenerateNormals(pos, nor, index, degenerate);
  return { positions: pos, normals: nor, uv, index, grid: { W, H, ok }, ranges: rngs };
}

function fixDegenerateNormals(pos, nor, index, degenerate) {
  let any = false;
  for (let i = 0; i < degenerate.length; i++) if (degenerate[i]) { any = true; break; }
  if (!any) return;
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2];
    if (!(degenerate[a] || degenerate[b] || degenerate[c])) continue;
    const ax = pos[b * 3] - pos[a * 3], ay = pos[b * 3 + 1] - pos[a * 3 + 1], az = pos[b * 3 + 2] - pos[a * 3 + 2];
    const bx = pos[c * 3] - pos[a * 3], by = pos[c * 3 + 1] - pos[a * 3 + 1], bz = pos[c * 3 + 2] - pos[a * 3 + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    for (const v of [a, b, c]) if (degenerate[v]) { nor[v * 3] += nx; nor[v * 3 + 1] += ny; nor[v * 3 + 2] += nz; }
  }
  for (let v = 0; v < degenerate.length; v++) {
    if (!degenerate[v]) continue;
    const l = Math.hypot(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]) || 1;
    nor[v * 3] /= l; nor[v * 3 + 1] /= l; nor[v * 3 + 2] /= l;
    if (l === 1 && nor[v * 3] === 0 && nor[v * 3 + 1] === 0 && nor[v * 3 + 2] === 0) nor[v * 3 + 2] = 1;
  }
}

/** Sample a curve. Returns positions (n+1 points), validity per point, parameter values. */
export function buildCurve(spec, rng, n, bounds) {
  const [t0, t1] = rng;
  const pos = new Float32Array((n + 1) * 3), ts = new Float32Array(n + 1), ok = new Uint8Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n;
    const p = spec.fn(t);
    ts[i] = t;
    if (fin3(p)) { ok[i] = 1; pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2]; }
  }
  return finishCurve(pos, ts, ok, bounds);
}

export function finishCurve(pos, ts, ok, bounds) {
  const n = ts.length - 1;
  const B = box6(bounds);
  const seg = new Uint8Array(n); // segment i connects point i and i+1
  for (let i = 0; i < n; i++) {
    if (!(ok[i] && ok[i + 1])) continue;
    let bad = false;
    for (let k = 0; k < 3; k++) {
      const a = pos[i * 3 + k], b = pos[(i + 1) * 3 + k];
      const lo = B[k * 2], hi = B[k * 2 + 1];
      if ((a > hi && b > hi) || (a < lo && b < lo)) bad = true;
      if ((a > hi && b < lo) || (a < lo && b > hi)) bad = true;
    }
    seg[i] = bad ? 0 : 1;
  }
  return { positions: pos, ts, ok, seg, n };
}

/** Integrate dx/dt = F(x,y,z,t) with RK4. */
export function buildOde(spec, steps, bounds) {
  const T = spec.T();
  const start = spec.start.map((f) => f());
  const n = Math.max(10, Math.min(60000, Math.round(spec.steps ? spec.steps() : steps)));
  const pos = new Float32Array((n + 1) * 3), ts = new Float32Array(n + 1), ok = new Uint8Array(n + 1);
  const dt = T / n;
  let [x, y, z] = start;
  const f = spec.fn;
  let alive = true;
  for (let i = 0; i <= n; i++) {
    const t = i * dt;
    ts[i] = t;
    if (alive) { ok[i] = 1; pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; }
    if (i === n || !alive) continue;
    const k1 = f(x, y, z, t);
    const k2 = f(x + 0.5 * dt * k1[0], y + 0.5 * dt * k1[1], z + 0.5 * dt * k1[2], t + dt / 2);
    const k3 = f(x + 0.5 * dt * k2[0], y + 0.5 * dt * k2[1], z + 0.5 * dt * k2[2], t + dt / 2);
    const k4 = f(x + dt * k3[0], y + dt * k3[1], z + dt * k3[2], t + dt);
    x += (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    y += (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    z += (dt / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
    if (!(Math.abs(x) < BIG && Math.abs(y) < BIG && Math.abs(z) < BIG)) alive = false;
  }
  return finishCurve(pos, ts, ok, bounds);
}

/** Tube around a curve, parallel-transport frames. Returns a surface-like mesh. */
export function buildTube(spec, rng, nt, nr, bounds) {
  const [t0, t1] = rng;
  const P = new Float64Array((nt + 1) * 3), R = new Float64Array(nt + 1);
  for (let i = 0; i <= nt; i++) {
    const t = t0 + ((t1 - t0) * i) / nt;
    const p = spec.fn(t);
    if (!fin3(p)) return buildSurfaceEmpty();
    P[i * 3] = p[0]; P[i * 3 + 1] = p[1]; P[i * 3 + 2] = p[2];
    const r = spec.rad(t);
    R[i] = Number.isFinite(r) ? Math.abs(r) : 0;
  }
  // tangents
  const T = new Float64Array((nt + 1) * 3);
  for (let i = 0; i <= nt; i++) {
    const a = Math.max(0, i - 1), b = Math.min(nt, i + 1);
    let tx = P[b * 3] - P[a * 3], ty = P[b * 3 + 1] - P[a * 3 + 1], tz = P[b * 3 + 2] - P[a * 3 + 2];
    const l = Math.hypot(tx, ty, tz) || 1;
    T[i * 3] = tx / l; T[i * 3 + 1] = ty / l; T[i * 3 + 2] = tz / l;
  }
  const closed = Math.hypot(P[0] - P[nt * 3], P[1] - P[nt * 3 + 1], P[2] - P[nt * 3 + 2]) < 1e-6 * (1 + Math.abs(P[0]));
  if (closed) { // average tangent at the seam
    const tx = T[0] + T[nt * 3], ty = T[1] + T[nt * 3 + 1], tz = T[2] + T[nt * 3 + 2];
    const l = Math.hypot(tx, ty, tz) || 1;
    T[0] = T[nt * 3] = tx / l; T[1] = T[nt * 3 + 1] = ty / l; T[2] = T[nt * 3 + 2] = tz / l;
  }
  // initial normal
  const N = new Float64Array((nt + 1) * 3), Bn = new Float64Array((nt + 1) * 3);
  let ref = Math.abs(T[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  let d = ref[0] * T[0] + ref[1] * T[1] + ref[2] * T[2];
  let nx = ref[0] - d * T[0], ny = ref[1] - d * T[1], nz = ref[2] - d * T[2];
  let l = Math.hypot(nx, ny, nz) || 1;
  N[0] = nx / l; N[1] = ny / l; N[2] = nz / l;
  for (let i = 1; i <= nt; i++) {
    const tx = T[i * 3], ty = T[i * 3 + 1], tz = T[i * 3 + 2];
    const px = N[(i - 1) * 3], py = N[(i - 1) * 3 + 1], pz = N[(i - 1) * 3 + 2];
    d = px * tx + py * ty + pz * tz;
    nx = px - d * tx; ny = py - d * ty; nz = pz - d * tz;
    l = Math.hypot(nx, ny, nz) || 1;
    N[i * 3] = nx / l; N[i * 3 + 1] = ny / l; N[i * 3 + 2] = nz / l;
  }
  // distribute twist so a closed tube matches up at the seam
  if (closed) {
    const cx = N[0] * N[nt * 3] + N[1] * N[nt * 3 + 1] + N[2] * N[nt * 3 + 2];
    const b0x = T[1] * N[2] - T[2] * N[1], b0y = T[2] * N[0] - T[0] * N[2], b0z = T[0] * N[1] - T[1] * N[0];
    const sx = b0x * N[nt * 3] + b0y * N[nt * 3 + 1] + b0z * N[nt * 3 + 2];
    const ang = Math.atan2(sx, cx); // angle from N0 to Nn about T
    for (let i = 0; i <= nt; i++) {
      const a = (-ang * i) / nt; // rotate frame i by -ang*i/nt about T_i
      const tx = T[i * 3], ty = T[i * 3 + 1], tz = T[i * 3 + 2];
      const vx = N[i * 3], vy = N[i * 3 + 1], vz = N[i * 3 + 2];
      const ca = Math.cos(a), sa = Math.sin(a);
      const cxv = ty * vz - tz * vy, cyv = tz * vx - tx * vz, czv = tx * vy - ty * vx;
      N[i * 3] = vx * ca + cxv * sa; N[i * 3 + 1] = vy * ca + cyv * sa; N[i * 3 + 2] = vz * ca + czv * sa;
    }
  }
  for (let i = 0; i <= nt; i++) {
    const tx = T[i * 3], ty = T[i * 3 + 1], tz = T[i * 3 + 2];
    const vx = N[i * 3], vy = N[i * 3 + 1], vz = N[i * 3 + 2];
    Bn[i * 3] = ty * vz - tz * vy; Bn[i * 3 + 1] = tz * vx - tx * vz; Bn[i * 3 + 2] = tx * vy - ty * vx;
  }
  const W = nt + 1, H = nr + 1;
  const extra = closed ? 0 : 2;
  const total = W * H + extra;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
  for (let j = 0; j < H; j++) {
    const phi = (TAU * j) / nr;
    const c = Math.cos(phi), s = Math.sin(phi);
    for (let i = 0; i < W; i++) {
      const idx = j * W + i;
      const ex = c * N[i * 3] + s * Bn[i * 3], ey = c * N[i * 3 + 1] + s * Bn[i * 3 + 1], ez = c * N[i * 3 + 2] + s * Bn[i * 3 + 2];
      pos[idx * 3] = P[i * 3] + R[i] * ex; pos[idx * 3 + 1] = P[i * 3 + 1] + R[i] * ey; pos[idx * 3 + 2] = P[i * 3 + 2] + R[i] * ez;
      nor[idx * 3] = ex; nor[idx * 3 + 1] = ey; nor[idx * 3 + 2] = ez;
      uv[idx * 2] = t0 + ((t1 - t0) * i) / nt; uv[idx * 2 + 1] = phi;
    }
  }
  const idxs = [];
  for (let j = 0; j < nr; j++) {
    for (let i = 0; i < nt; i++) {
      const a = j * W + i, b = a + 1, c = a + W, dd = c + 1;
      idxs.push(a, c, b, b, c, dd);
    }
  }
  if (!closed) { // caps
    for (let e = 0; e < 2; e++) {
      const i = e === 0 ? 0 : nt;
      const ci = W * H + e;
      pos[ci * 3] = P[i * 3]; pos[ci * 3 + 1] = P[i * 3 + 1]; pos[ci * 3 + 2] = P[i * 3 + 2];
      const sgn = e === 0 ? -1 : 1;
      nor[ci * 3] = T[i * 3] * sgn; nor[ci * 3 + 1] = T[i * 3 + 1] * sgn; nor[ci * 3 + 2] = T[i * 3 + 2] * sgn;
      uv[ci * 2] = t0 + ((t1 - t0) * i) / nt; uv[ci * 2 + 1] = 0;
      // separate ring copy for flat cap shading
      for (let j = 0; j < nr; j++) {
        const a = j * W + i, b = (j + 1) * W + i;
        if (e === 0) idxs.push(ci, b, a); else idxs.push(ci, a, b);
      }
    }
  }
  const index = Uint32Array.from(idxs);
  const ok = new Uint8Array(total).fill(1);
  return { positions: pos, normals: nor, uv, index, grid: { W, H, ok }, quadIdx: nr * nt * 6, ranges: [rng, [0, TAU]] };
}

function buildSurfaceEmpty() {
  return { positions: new Float32Array(0), normals: new Float32Array(0), uv: new Float32Array(0), index: new Uint32Array(0), grid: null, ranges: [[0, 1], [0, 1]] };
}

// ---------- colouring ----------
/**
 * Computes per-vertex scalar values for colouring. mode: 'height' | 'custom' | 'solid'
 * returns Float32Array values (or null for solid)
 */
export function colorValues(mesh, mode, colorFn, bounds, isCurve) {
  const pos = mesh.positions, n = pos.length / 3;
  if (mode === 'height') {
    const v = new Float32Array(n);
    for (let i = 0; i < n; i++) v[i] = pos[i * 3 + 2];
    return v;
  }
  if (mode === 'custom' && colorFn) {
    const v = new Float32Array(n);
    const uv = mesh.uv, ts = mesh.ts;
    for (let i = 0; i < n; i++) {
      const u = uv ? uv[i * 2] : ts ? ts[i] : 0;
      const w = uv ? uv[i * 2 + 1] : 0;
      let r = colorFn(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], u, w, ts ? ts[i] : u);
      v[i] = Number.isFinite(r) ? r : NaN;
    }
    return v;
  }
  return null;
}

export function valuesRange(values, bounds, mode, cmin, cmax) {
  let lo = Number.isFinite(cmin) ? cmin : null, hi = Number.isFinite(cmax) ? cmax : null;
  if (lo === null || hi === null) {
    let mn = Infinity, mx = -Infinity;
    if (mode === 'height') { mn = bounds.z[0]; mx = bounds.z[1]; } else if (values) {
      for (let i = 0; i < values.length; i++) { const v = values[i]; if (v === v) { if (v < mn) mn = v; if (v > mx) mx = v; } }
    }
    if (!(mx > mn)) { mn = Number.isFinite(mn) ? mn : 0; mx = mn + 1; }
    if (lo === null) lo = mn;
    if (hi === null) hi = mx;
  }
  if (!(hi > lo)) hi = lo + 1e-9;
  return [lo, hi];
}

export function applyColormap(values, range, cmapName) {
  const n = values.length;
  const out = new Float32Array(n * 3);
  const lut = getLut(cmapName);
  const [lo, hi] = range;
  const inv = 1 / (hi - lo);
  for (let i = 0; i < n; i++) sampleLinear(lut, (values[i] - lo) * inv, out, i * 3);
  return out;
}

// ---------- contour lines (iso-lines of per-vertex values on a triangle mesh) ----------
export function contourLevels(lo, hi, count) {
  if (!(count > 0) || !(hi > lo)) return [];
  const step = niceStep(hi - lo, count);
  const levels = [];
  for (let L = Math.ceil(lo / step + 1e-9) * step; L < hi - 1e-9 * step; L += step) levels.push(+L.toPrecision(12));
  return levels;
}

/** returns Float32Array of segment endpoints (6 floats per segment) and level index per segment */
export function contourSegments(positions, index, values, levels) {
  const out = [];
  const lv = [];
  if (!levels.length) return { segs: new Float32Array(0), level: new Float32Array(0) };
  const l0 = levels[0], step = levels.length > 1 ? levels[1] - levels[0] : 1;
  const e = [[0, 1], [1, 2], [2, 0]];
  const ix = [0, 0, 0], pts = [[0, 0, 0], [0, 0, 0]];
  for (let t = 0; t < index.length; t += 3) {
    ix[0] = index[t]; ix[1] = index[t + 1]; ix[2] = index[t + 2];
    const v0 = values[ix[0]], v1 = values[ix[1]], v2 = values[ix[2]];
    if (!(v0 === v0 && v1 === v1 && v2 === v2)) continue;
    const mn = Math.min(v0, v1, v2), mx = Math.max(v0, v1, v2);
    if (mn === mx) continue;
    const kmin = Math.max(0, Math.ceil((mn - l0) / step - 1e-12)), kmax = Math.min(levels.length - 1, Math.floor((mx - l0) / step + 1e-12));
    const vv = [v0, v1, v2];
    for (let k = kmin; k <= kmax; k++) {
      const L = levels[k];
      let c = 0;
      for (let q = 0; q < 3 && c < 2; q++) {
        const a = e[q][0], b = e[q][1];
        const va = vv[a], vb = vv[b];
        if ((va >= L) !== (vb >= L)) {
          const f = (L - va) / (vb - va);
          const pa = ix[a] * 3, pb = ix[b] * 3;
          pts[c][0] = positions[pa] + (positions[pb] - positions[pa]) * f;
          pts[c][1] = positions[pa + 1] + (positions[pb + 1] - positions[pa + 1]) * f;
          pts[c][2] = positions[pa + 2] + (positions[pb + 2] - positions[pa + 2]) * f;
          c++;
        }
      }
      if (c === 2) { out.push(pts[0][0], pts[0][1], pts[0][2], pts[1][0], pts[1][1], pts[1][2]); lv.push(L); }
    }
  }
  return { segs: Float32Array.from(out), level: Float32Array.from(lv) };
}

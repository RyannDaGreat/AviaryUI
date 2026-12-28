/**
 * Space curves: sampling parametric curves, integrating ODE trajectories, and turning polylines into tubes or
 * line segments. Point lists are Float32Array [n*3] (x, y, z); a NaN point breaks the curve into pieces.
 */

/**
 * Pure function (if fn is pure). Samples a parametric curve at n evenly spaced t.
 *
 * @param {object} o
 * @param {(t: number, P: object, out: Float64Array) => void} o.fn - writes x, y, z into out
 * @param {object} o.P - parameter values
 * @param {[number, number]} o.tRange
 * @param {number} o.n - number of samples (>= 2 to include both ends)
 * @returns {Float32Array} [n*3] (x, y, z); all three NaN where the curve is undefined
 *
 * @example
 * curvePoints({ fn: (t, P, o) => { o[0] = t; o[1] = Math.sqrt(t); o[2] = 0; }, P: {}, tRange: [-1, 1], n: 3 })
 * // Float32Array [NaN,NaN,NaN, 0,0,0, 1,1,0]
 */
export function curvePoints({ fn, P, tRange, n }) {
  const [a, b] = tRange, out = new Float64Array(3), pts = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    fn(a + (b - a) * (n > 1 ? i / (n - 1) : 0), P, out);
    const finite = Number.isFinite(out[0] + out[1] + out[2]);
    for (let c = 0; c < 3; c++) pts[i * 3 + c] = finite ? out[c] : NaN;
  }
  return pts;
}

/**
 * Pure function (if fn is pure). Integrates (x, y, z)' = fn(x, y, z, t) with classic 4th-order Runge-Kutta in
 * float64, starting at `start` at time t0. Stops early (shorter result) at the first non-finite state.
 *
 * @param {object} o
 * @param {(x, y, z, t, P, out: Float64Array) => void} o.fn - writes dx/dt, dy/dt, dz/dt into out
 * @param {object} o.P
 * @param {[number, number, number]} o.start
 * @param {number} [o.t0=0]
 * @param {number} o.dt - step (negative integrates backwards)
 * @param {number} o.steps
 * @returns {Float32Array} [(k+1)*3] states, k = steps unless it blew up
 *
 * @example
 * // x' = x from x=1: after 10 steps of 0.1, x ~ e = 2.71828
 * odeTrajectory({ fn: (x, y, z, t, P, o) => { o[0] = x; o[1] = 0; o[2] = 0; }, P: {}, start: [1, 0, 0], dt: 0.1, steps: 10 })[30]
 * // 2.718279...
 */
export function odeTrajectory({ fn, P, start, t0 = 0, dt, steps }) {
  const out = new Float32Array((steps + 1) * 3);
  const s = Float64Array.from(start), k1 = new Float64Array(3), k2 = new Float64Array(3), k3 = new Float64Array(3), k4 = new Float64Array(3);
  out.set(s, 0);
  if (!Number.isFinite(s[0] + s[1] + s[2])) return out.slice(0, 0);
  let t = t0;
  for (let i = 1; i <= steps; i++) {
    fn(s[0], s[1], s[2], t, P, k1);
    fn(s[0] + dt / 2 * k1[0], s[1] + dt / 2 * k1[1], s[2] + dt / 2 * k1[2], t + dt / 2, P, k2);
    fn(s[0] + dt / 2 * k2[0], s[1] + dt / 2 * k2[1], s[2] + dt / 2 * k2[2], t + dt / 2, P, k3);
    fn(s[0] + dt * k3[0], s[1] + dt * k3[1], s[2] + dt * k3[2], t + dt, P, k4);
    for (let c = 0; c < 3; c++) s[c] += dt / 6 * (k1[c] + 2 * k2[c] + 2 * k3[c] + k4[c]);
    t = t0 + i * dt;
    if (!Number.isFinite(Math.fround(s[0]) + Math.fround(s[1]) + Math.fround(s[2]))) return out.slice(0, i * 3);
    out.set(s, i * 3);
  }
  return out;
}

/**
 * Pure function. Splits a point list into maximal runs of finite points.
 *
 * @param {Float32Array} points - [n*3]
 * @returns {Array<[number, number]>} [start, end) point-index ranges
 *
 * @example finiteRuns(new Float32Array([0,0,0, 1,1,1, NaN,NaN,NaN, 2,2,2])) // [[0, 2], [3, 4]]
 */
export function finiteRuns(points) {
  const runs = [], n = points.length / 3;
  let start = -1;
  for (let i = 0; i <= n; i++) {
    const finite = i < n && Number.isFinite(points[i * 3] + points[i * 3 + 1] + points[i * 3 + 2]);
    if (finite && start < 0) start = i;
    if (!finite && start >= 0) { runs.push([start, i]); start = -1; }
  }
  return runs;
}

/**
 * Pure function. Line-segment end points for drawing a polyline as thin lines (THREE.LineSegments); segments
 * touching a NaN point are skipped.
 *
 * @param {Float32Array} points - [n*3]
 * @returns {Float32Array} [S*2*3]
 *
 * @example polylineSegments(new Float32Array([0,0,0, 1,0,0, 1,1,0])) // Float32Array [0,0,0, 1,0,0, 1,0,0, 1,1,0]
 */
export function polylineSegments(points) {
  const runs = finiteRuns(points);
  const S = runs.reduce((sum, [s, e]) => sum + e - s - 1, 0), out = new Float32Array(S * 6);
  let w = 0;
  for (const [s, e] of runs) for (let i = s; i < e - 1; i++) {
    out.set(points.subarray(i * 3, i * 3 + 6), w);
    w += 6;
  }
  return out;
}

/**
 * Pure function. Unit tangents and parallel-transported unit normals for one polyline piece, via the double
 * reflection method (Wang, Juttler, Zheng, Liu 2008, "Computation of rotation minimizing frames"): no twisting,
 * no flips at inflections. Repeated points reuse the previous tangent. For a closed loop the leftover twist
 * (holonomy) is spread evenly along the arc so the last ring meets the first.
 *
 * @param {Float64Array} p - [m*3] finite points
 * @param {boolean} closed - treat as a loop (segment m-1 -> 0 exists)
 * @returns {{T: Float64Array, R: Float64Array, S: Float64Array}|null} tangents, normals, binormals [m*3]
 *   (S = T x R), or null when every point is the same (no direction exists)
 *
 * @example
 * const f = transportFrames(new Float64Array([0,0,0, 1,0,0, 2,0,0]), false);
 * // f.T = [1,0,0, 1,0,0, 1,0,0], f.R is a constant unit vector perpendicular to x
 */
export function transportFrames(p, closed) {
  const m = p.length / 3, T = new Float64Array(m * 3), R = new Float64Array(m * 3), S = new Float64Array(m * 3);
  const at = (i) => (closed ? (i + m) % m : Math.min(m - 1, Math.max(0, i)));
  let found = -1;
  for (let i = 0; i < m; i++) {
    const a = at(i - 1) * 3, b = at(i + 1) * 3;
    const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], len = Math.hypot(x, y, z);
    if (len > 0) { T[i * 3] = x / len; T[i * 3 + 1] = y / len; T[i * 3 + 2] = z / len; if (found < 0) found = i; }
    else if (i > 0) T.copyWithin(i * 3, (i - 1) * 3, i * 3);
  }
  if (found < 0) return null;
  for (let i = found - 1; i >= 0; i--) T.copyWithin(i * 3, (i + 1) * 3, (i + 2) * 3);

  // First normal: the axis least aligned with T0, made perpendicular.
  const t0 = [T[0], T[1], T[2]], axis = [0, 0, 0];
  axis[[0, 1, 2].reduce((best, c) => (Math.abs(t0[c]) < Math.abs(t0[best]) ? c : best), 0)] = 1;
  const dot0 = axis[0] * t0[0] + axis[1] * t0[1] + axis[2] * t0[2];
  const r0 = axis.map((v, c) => v - dot0 * t0[c]), r0len = Math.hypot(...r0);
  R.set(r0.map((v) => v / r0len), 0);

  // transport(i, j, r): reflect frame at i onto j (double reflection); writes the new normal into r.
  const r = new Float64Array(3);
  const transport = (i, j, ri) => {
    const v1 = [p[j * 3] - p[i * 3], p[j * 3 + 1] - p[i * 3 + 1], p[j * 3 + 2] - p[i * 3 + 2]];
    const c1 = v1[0] * v1[0] + v1[1] * v1[1] + v1[2] * v1[2];
    let rL = [ri[0], ri[1], ri[2]], tL = [T[i * 3], T[i * 3 + 1], T[i * 3 + 2]];
    if (c1 > 0) {
      const kr = 2 / c1 * (v1[0] * rL[0] + v1[1] * rL[1] + v1[2] * rL[2]), kt = 2 / c1 * (v1[0] * tL[0] + v1[1] * tL[1] + v1[2] * tL[2]);
      rL = rL.map((v, c) => v - kr * v1[c]); tL = tL.map((v, c) => v - kt * v1[c]);
    }
    const v2 = [T[j * 3] - tL[0], T[j * 3 + 1] - tL[1], T[j * 3 + 2] - tL[2]];
    const c2 = v2[0] * v2[0] + v2[1] * v2[1] + v2[2] * v2[2];
    const k2 = c2 > 0 ? 2 / c2 * (v2[0] * rL[0] + v2[1] * rL[1] + v2[2] * rL[2]) : 0;
    // Re-orthogonalize against T_j so round-off cannot accumulate over long curves (20 000+ points).
    let nr = rL.map((v, c) => v - k2 * v2[c]);
    const d = nr[0] * T[j * 3] + nr[1] * T[j * 3 + 1] + nr[2] * T[j * 3 + 2];
    nr = nr.map((v, c) => v - d * T[j * 3 + c]);
    const len = Math.hypot(...nr);
    r[0] = nr[0] / len; r[1] = nr[1] / len; r[2] = nr[2] / len;
  };
  for (let i = 0; i < m - 1; i++) { transport(i, i + 1, R.subarray(i * 3, i * 3 + 3)); R.set(r, (i + 1) * 3); }
  const cross = (i) => {
    const t = T.subarray(i * 3, i * 3 + 3), q = R.subarray(i * 3, i * 3 + 3);
    S[i * 3] = t[1] * q[2] - t[2] * q[1]; S[i * 3 + 1] = t[2] * q[0] - t[0] * q[2]; S[i * 3 + 2] = t[0] * q[1] - t[1] * q[0];
  };
  for (let i = 0; i < m; i++) cross(i);
  if (closed && m > 2) {
    transport(m - 1, 0, R.subarray((m - 1) * 3, m * 3));
    // signed angle from the transported end normal r to R0 about T0
    const sx = T[1] * r[2] - T[2] * r[1], sy = T[2] * r[0] - T[0] * r[2], sz = T[0] * r[1] - T[1] * r[0];
    const alpha = Math.atan2(sx * R[0] + sy * R[1] + sz * R[2], r[0] * R[0] + r[1] * R[1] + r[2] * R[2]);
    const arc = new Float64Array(m + 1);
    for (let i = 1; i <= m; i++) { const a = (i - 1) * 3, b = (i % m) * 3; arc[i] = arc[i - 1] + Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]); }
    for (let i = 0; i < m; i++) {
      const th = arc[m] > 0 ? alpha * arc[i] / arc[m] : 0, c = Math.cos(th), s = Math.sin(th);
      for (let k = 0; k < 3; k++) R[i * 3 + k] = c * R[i * 3 + k] + s * S[i * 3 + k];
      cross(i);
    }
  }
  return { T, R, S };
}

/**
 * Pure function. Builds a smooth tube mesh around a polyline. NaN points split it into separate tube pieces;
 * frames come from transportFrames (no twisting). Optional round (hemispherical) end caps on open pieces.
 *
 * @param {Float32Array} points - [n*3] (x, y, z), NaN = gap
 * @param {object} [o]
 * @param {number} [o.radius=0.05]
 * @param {number} [o.radialSegments=8] - vertices around each ring
 * @param {boolean} [o.closed=false] - join the last point to the first (only when there are no gaps)
 * @param {boolean} [o.caps=false] - round end caps
 * @returns {{positions: Float32Array, normals: Float32Array, indices: Uint32Array, values: Float32Array, params: Float32Array, pointIndex: Uint32Array}}
 *   positions/normals [V*3], indices [T*3], values [V] = arc-length fraction 0..1 along the whole curve,
 *   params [V*2] = (point index / (n-1), angle / 2pi), pointIndex [V] = index of the source point each vertex surrounds
 *
 * @example
 * const tube = tubeMesh(new Float32Array([0,0,0, 1,0,0, 2,0,0]), { radius: 0.1, radialSegments: 4 });
 * // tube.positions.length === 3 * 4 * 3, tube.indices.length === 2 * 4 * 2 * 3, tube.values = [0,0,0,0, .5,.5,.5,.5, 1,1,1,1]
 */
export function tubeMesh(points, { radius = 0.05, radialSegments = 8, closed = false, caps = false } = {}) {
  const Rs = radialSegments;
  // A quarter circle gets a quarter of the radial segments, so the cap's angular step matches the ring's.
  const capRings = Math.max(2, Math.round(Rs / 4));
  const n = points.length / 3, runs = finiteRuns(points).filter(([s, e]) => e - s >= 2);
  const loop = closed && runs.length === 1 && runs[0][0] === 0 && runs[0][1] === n;

  // Pieces as float64 copies (closed loops drop a repeated end point), plus arc lengths for `values`.
  const pieces = runs.map(([s, e]) => {
    let m = e - s;
    const same = (i, j) => points[i * 3] === points[j * 3] && points[i * 3 + 1] === points[j * 3 + 1] && points[i * 3 + 2] === points[j * 3 + 2];
    if (loop && m > 2 && same(s, e - 1)) m--;
    const p = Float64Array.from(points.subarray(s * 3, (s + m) * 3)), arc = new Float64Array(m);
    for (let i = 1; i < m; i++) arc[i] = arc[i - 1] + Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 1] - p[i * 3 - 2], p[i * 3 + 2] - p[i * 3 - 1]);
    return { s, m, p, arc, frames: transportFrames(p, loop) };
  }).filter((pc) => pc.frames);
  const total = pieces.reduce((sum, pc) => sum + pc.arc[pc.m - 1], 0) || 1;

  const capVerts = caps && !loop ? 2 * ((capRings - 1) * Rs + 1) : 0, capTris = caps && !loop ? 2 * ((capRings - 1) * Rs * 2 + Rs) : 0;
  const V = pieces.reduce((sum, pc) => sum + pc.m * Rs + capVerts, 0);
  const Tn = pieces.reduce((sum, pc) => sum + (loop ? pc.m : pc.m - 1) * Rs * 2 + capTris, 0);
  const positions = new Float32Array(V * 3), normals = new Float32Array(V * 3), values = new Float32Array(V), params = new Float32Array(V * 2);
  const pointIndex = new Uint32Array(V);
  const indices = new Uint32Array(Tn * 3);
  let nv = 0, ni = 0;
  const vertex = (x, y, z, nx, ny, nz, value, point, pv) => {
    positions[nv * 3] = x; positions[nv * 3 + 1] = y; positions[nv * 3 + 2] = z;
    normals[nv * 3] = nx; normals[nv * 3 + 1] = ny; normals[nv * 3 + 2] = nz;
    values[nv] = value; params[nv * 2] = n > 1 ? point / (n - 1) : 0; params[nv * 2 + 1] = pv; pointIndex[nv] = point;
    return nv++;
  };
  // strip(a, b): quads between rings starting at vertex a and b; faces outward when b lies further along +T.
  const strip = (a, b) => {
    for (let k = 0; k < Rs; k++) {
      const k1 = (k + 1) % Rs;
      indices.set([a + k, b + k1, b + k, a + k, a + k1, b + k1], ni);
      ni += 6;
    }
  };
  const cosA = Array.from({ length: Rs }, (_, k) => Math.cos(2 * Math.PI * k / Rs));
  const sinA = Array.from({ length: Rs }, (_, k) => Math.sin(2 * Math.PI * k / Rs));
  let arcBase = 0;
  for (const { s, m, p, arc, frames: { T, R, S } } of pieces) {
    const ringStart = nv;
    for (let i = 0; i < m; i++) {
      const value = (arcBase + arc[i]) / total;
      for (let k = 0; k < Rs; k++) {
        const nx = cosA[k] * R[i * 3] + sinA[k] * S[i * 3], ny = cosA[k] * R[i * 3 + 1] + sinA[k] * S[i * 3 + 1], nz = cosA[k] * R[i * 3 + 2] + sinA[k] * S[i * 3 + 2];
        vertex(p[i * 3] + radius * nx, p[i * 3 + 1] + radius * ny, p[i * 3 + 2] + radius * nz, nx, ny, nz, value, s + i, k / Rs);
      }
    }
    for (let i = 0; i < m - 1; i++) strip(ringStart + i * Rs, ringStart + (i + 1) * Rs);
    if (loop) strip(ringStart + (m - 1) * Rs, ringStart);
    if (caps && !loop) {
      for (const [i, dir] of [[0, -1], [m - 1, 1]]) {
        const value = (arcBase + arc[i]) / total;
        const dx = dir * T[i * 3], dy = dir * T[i * 3 + 1], dz = dir * T[i * 3 + 2];
        let prev = ringStart + i * Rs;
        for (let ring = 1; ring < capRings; ring++) {
          const a = ring / capRings * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), first = nv;
          for (let k = 0; k < Rs; k++) {
            const rx = cosA[k] * R[i * 3] + sinA[k] * S[i * 3], ry = cosA[k] * R[i * 3 + 1] + sinA[k] * S[i * 3 + 1], rz = cosA[k] * R[i * 3 + 2] + sinA[k] * S[i * 3 + 2];
            const nx = ca * rx + sa * dx, ny = ca * ry + sa * dy, nz = ca * rz + sa * dz;
            vertex(p[i * 3] + radius * nx, p[i * 3 + 1] + radius * ny, p[i * 3 + 2] + radius * nz, nx, ny, nz, value, s + i, k / Rs);
          }
          if (dir > 0) strip(prev, first); else strip(first, prev);
          prev = first;
        }
        const tip = vertex(p[i * 3] + radius * dx, p[i * 3 + 1] + radius * dy, p[i * 3 + 2] + radius * dz, dx, dy, dz, value, s + i, 0);
        for (let k = 0; k < Rs; k++) {
          const k1 = (k + 1) % Rs;
          indices.set(dir > 0 ? [prev + k, prev + k1, tip] : [prev + k1, prev + k, tip], ni);
          ni += 3;
        }
      }
    }
    arcBase += arc[m - 1];
  }
  return { positions, normals, indices, values, params, pointIndex };
}

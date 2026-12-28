// Least-squares fitting: exact for models that are linear in their parameters,
// Levenberg–Marquardt with a coarse global search for everything else.

function solveLinear(A, b) {
  // Gaussian elimination with partial pivoting on a copy; returns null if singular
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-300) return null;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let k = i + 1; k < n; k++) s -= M[i][k] * x[k];
    x[i] = s / M[i][i];
  }
  return x.every(Number.isFinite) ? x : null;
}

// Householder QR least squares: minimize |A x - b|, A is n x m (array of rows)
function lstsq(A, b) {
  const n = A.length, m = A[0].length;
  const R = A.map((r) => r.slice());
  const y = b.slice();
  for (let k = 0; k < m; k++) {
    let norm = 0;
    for (let i = k; i < n; i++) norm += R[i][k] ** 2;
    norm = Math.sqrt(norm);
    if (norm < 1e-300) return null;
    const alpha = R[k][k] > 0 ? -norm : norm;
    const v = new Array(n).fill(0);
    for (let i = k; i < n; i++) v[i] = R[i][k];
    v[k] -= alpha;
    let vn = 0;
    for (let i = k; i < n; i++) vn += v[i] ** 2;
    if (vn < 1e-300) continue;
    for (let j = k; j < m; j++) {
      let d = 0;
      for (let i = k; i < n; i++) d += v[i] * R[i][j];
      const f = (2 * d) / vn;
      for (let i = k; i < n; i++) R[i][j] -= f * v[i];
    }
    let d = 0;
    for (let i = k; i < n; i++) d += v[i] * y[i];
    const f = (2 * d) / vn;
    for (let i = k; i < n; i++) y[i] -= f * v[i];
  }
  const x = new Array(m);
  for (let i = m - 1; i >= 0; i--) {
    let s = y[i];
    for (let k = i + 1; k < m; k++) s -= R[i][k] * x[k];
    if (Math.abs(R[i][i]) < 1e-12 * (1 + Math.abs(s))) return null;
    x[i] = s / R[i][i];
  }
  return x.every(Number.isFinite) ? x : null;
}

export function fitRegression(predict, y, np, p0 = null, extra = []) {
  const n = y.length;
  if (n === 0) throw new Error('No data to fit');
  if (np === 0) throw new Error('Model has no parameters to solve for');
  const ymean = y.reduce((s, v) => s + v, 0) / n;
  const sst = y.reduce((s, v) => s + (v - ymean) ** 2, 0);
  const model = (p) => {
    let m = predict(p);
    if (!Array.isArray(m)) m = new Array(n).fill(m);
    if (m.length !== n) throw new Error('Model and data lengths differ');
    return m;
  };
  const sse = (p) => {
    const m = model(p);
    let s = 0;
    for (let i = 0; i < n; i++) { const d = y[i] - m[i]; s += d * d; }
    return Number.isFinite(s) ? s : Infinity;
  };
  const finish = (p, linear) => {
    const e = sse(p);
    return { params: p, sse: e, r2: sst > 0 ? 1 - e / sst : (e < 1e-20 ? 1 : 0), rmse: Math.sqrt(e / n), linear, n };
  };

  // --- linear in parameters? ---
  try {
    const zero = new Array(np).fill(0);
    const m0 = model(zero);
    if (m0.every(Number.isFinite)) {
      const cols = [];
      for (let j = 0; j < np; j++) {
        const e = zero.slice(); e[j] = 1;
        const mj = model(e);
        cols.push(mj.map((v, i) => v - m0[i]));
      }
      const r = Array.from({ length: np }, (_, j) => 0.7 + 0.9 * j - (j % 2) * 2.3);
      const mr = model(r);
      let linear = mr.every(Number.isFinite);
      if (linear) {
        for (let i = 0; i < n && linear; i++) {
          let pred = m0[i];
          for (let j = 0; j < np; j++) pred += r[j] * cols[j][i];
          if (Math.abs(pred - mr[i]) > 1e-7 * (1 + Math.abs(mr[i]))) linear = false;
        }
      }
      if (linear && cols.every((c) => c.every(Number.isFinite))) {
        const A = Array.from({ length: n }, (_, i) => cols.map((c) => c[i]));
        const b = y.map((v, i) => v - m0[i]);
        let p = n >= np ? lstsq(A, b) : null;
        if (!p) {
          // rank deficient: ridge-regularised normal equations
          const AtA = Array.from({ length: np }, (_, i) => Array.from({ length: np }, (_, j) => A.reduce((s, row) => s + row[i] * row[j], 0)));
          const Atb = Array.from({ length: np }, (_, i) => A.reduce((s, row, k) => s + row[i] * b[k], 0));
          for (let i = 0; i < np; i++) AtA[i][i] += 1e-9 * (AtA[i][i] || 1);
          p = solveLinear(AtA, Atb);
        }
        if (p) return finish(p, true);
      }
    }
  } catch (e) { /* fall through to nonlinear */ }

  // --- nonlinear ---
  const jac = (p, m0) => {
    const J = Array.from({ length: n }, () => new Array(np));
    for (let j = 0; j < np; j++) {
      const h = 1e-6 * (1 + Math.abs(p[j]));
      const q = p.slice(); q[j] += h;
      const mq = model(q);
      for (let i = 0; i < n; i++) J[i][j] = (mq[i] - m0[i]) / h;
    }
    return J;
  };
  const lm = (start) => {
    let p = start.slice();
    let cur = sse(p);
    if (!Number.isFinite(cur)) return { p, e: Infinity };
    let lambda = 1e-3;
    for (let it = 0; it < 200; it++) {
      const m = model(p);
      const J = jac(p, m);
      if (!J.every((r) => r.every(Number.isFinite))) break;
      const JtJ = Array.from({ length: np }, () => new Array(np).fill(0));
      const Jtr = new Array(np).fill(0);
      for (let i = 0; i < n; i++) {
        const r = y[i] - m[i];
        for (let a = 0; a < np; a++) {
          Jtr[a] += J[i][a] * r;
          for (let b = a; b < np; b++) JtJ[a][b] += J[i][a] * J[i][b];
        }
      }
      for (let a = 0; a < np; a++) for (let b = 0; b < a; b++) JtJ[a][b] = JtJ[b][a];
      let improved = false;
      for (let tries = 0; tries < 12; tries++) {
        const A = JtJ.map((row, a) => row.map((v, b) => (a === b ? v + lambda * (v || 1) : v)));
        const d = solveLinear(A, Jtr);
        if (!d) { lambda *= 10; continue; }
        const q = p.map((v, a) => v + d[a]);
        const e = sse(q);
        if (e < cur) {
          const rel = (cur - e) / (cur || 1);
          p = q; cur = e; lambda = Math.max(lambda / 5, 1e-12); improved = true;
          if (rel < 1e-13) return { p, e: cur };
          break;
        }
        lambda *= 5;
      }
      if (!improved) break;
    }
    return { p, e: cur };
  };

  const base = [-10, -3, -1, -0.3, -0.1, -0.01, 0.01, 0.1, 0.3, 1, 3, 10, 30, 100];
  const grid = [...new Set([...base, ...extra, ...extra.map((v) => -v)])].sort((a, b) => a - b);
  const cands = [];
  const t0 = Date.now();
  const scoreAndKeep = (p) => { const e = sse(p); if (Number.isFinite(e)) cands.push({ p, e }); };
  if (np <= 3 && Math.pow(grid.length, np) <= 30000) {
    const rec = (k, cur) => {
      if (k === np) { scoreAndKeep(cur.slice()); return; }
      const g = k === 0 && Math.abs(ymean) > 0 ? [...grid, ymean, -ymean] : grid;
      for (const v of g) { cur[k] = v; rec(k + 1, cur); if (Date.now() - t0 > 450) return; }
    };
    rec(0, []);
  } else {
    let seed = 12345;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    const budget = n > 400 ? 1200 : 4000;
    for (let i = 0; i < budget; i++) {
      scoreAndKeep(Array.from({ length: np }, () => {
        if (rnd() < 0.5) return grid[Math.floor(rnd() * grid.length)] * (0.8 + 0.4 * rnd());
        return (rnd() < 0.5 ? -1 : 1) * Math.pow(10, rnd() * 4 - 2);
      }));
      if (i % 64 === 0 && Date.now() - t0 > 600) break;
    }
  }
  cands.sort((a, b) => a.e - b.e);
  const starts = [];
  if (p0 && p0.length === np && p0.every(Number.isFinite)) starts.push(p0);
  for (const c of cands.slice(0, 10)) starts.push(c.p);
  if (!starts.length) starts.push(new Array(np).fill(1));
  let best = null;
  const norm = (p) => Math.sqrt(p.reduce((q, v) => q + v * v, 0));
  const t1 = Date.now();
  for (const st of starts) {
    const r = lm(st);
    if (!best || r.e < best.e * (1 - 1e-9) || (r.e <= best.e * (1 + 1e-9) && norm(r.p) < norm(best.p) * 0.9)) best = r;
    if (Date.now() - t1 > 900 && best) break;
  }
  if (!best || !Number.isFinite(best.e)) throw new Error('Could not fit this model to the data');
  return finish(best.p, false);
}

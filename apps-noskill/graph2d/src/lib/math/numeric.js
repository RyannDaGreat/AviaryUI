// Numerical helpers: differentiation, integration, root finding.

export function derivative(g, x, order = 1) {
  if (order <= 0) return g(x);
  const s = Math.max(1, Math.abs(x));
  if (order === 1) {
    const h = 1e-3 * s;
    return (-g(x + 2 * h) + 8 * g(x + h) - 8 * g(x - h) + g(x - 2 * h)) / (12 * h);
  }
  if (order === 2) {
    const h = 1e-2 * s;
    return (-g(x + 2 * h) + 16 * g(x + h) - 30 * g(x) + 16 * g(x - h) - g(x - 2 * h)) / (12 * h * h);
  }
  const h = 2e-2 * s;
  return (derivative(g, x + h, order - 1) - derivative(g, x - h, order - 1)) / (2 * h);
}

const XGK = [0.991455371120812639, 0.949107912342758525, 0.864864423359769073, 0.741531185599394440,
  0.586087235467691130, 0.405845151377397167, 0.207784955007898468, 0];
const WGK = [0.022935322010529225, 0.063092092629978553, 0.104790010322250184, 0.140653259715525919,
  0.169004726639267903, 0.190350578064785410, 0.204432940075298892, 0.209482141084727828];
const WG = [0.129484966168869693, 0.279705391489276668, 0.381830050505118945, 0.417959183673469388];

function gk15(f, a, b) {
  const c = (a + b) / 2, h = (b - a) / 2;
  const fc = f(c);
  let rk = WGK[7] * fc, rg = WG[3] * fc;
  for (let j = 0; j < 7; j++) {
    const dx = h * XGK[j];
    const s = f(c - dx) + f(c + dx);
    rk += WGK[j] * s;
    if (j % 2 === 1) rg += WG[(j - 1) / 2] * s;
  }
  return [rk * h, Math.abs((rk - rg) * h)];
}

function adaptive(f, a, b, tol) {
  let evals = 0;
  const rec = (lo, hi, t, depth) => {
    const [v, e] = gk15(f, lo, hi);
    evals += 15;
    if (!Number.isFinite(v)) return NaN;
    if (e <= Math.max(t, 1e-13 * Math.abs(v)) || depth >= 32 || evals > 60000) return v;
    const mid = (lo + hi) / 2;
    return rec(lo, mid, t / 2, depth + 1) + rec(mid, hi, t / 2, depth + 1);
  };
  return rec(a, b, tol, 0);
}

export function integrate(f, a, b) {
  if (Number.isNaN(a) || Number.isNaN(b)) return NaN;
  if (a === b) return 0;
  if (a > b) return -integrate(f, b, a);
  const tol = 1e-10;
  if (a === -Infinity && b === Infinity) {
    return adaptive((t) => { const d = 1 - t * t; return f(t / d) * (1 + t * t) / (d * d); }, -1, 1, tol);
  }
  if (b === Infinity) {
    return adaptive((t) => { const d = 1 - t; return f(a + t / d) / (d * d); }, 0, 1, tol);
  }
  if (a === -Infinity) {
    return adaptive((t) => { const d = 1 - t; return f(b - t / d) / (d * d); }, 0, 1, tol);
  }
  return adaptive(f, a, b, tol);
}

/** Bracketed root (Brent / bisection hybrid). Requires f(a), f(b) of opposite sign. */
export function bisect(f, a, b, fa = f(a), fb = f(b), iters = 80) {
  if (fa === 0) return a;
  if (fb === 0) return b;
  for (let i = 0; i < iters; i++) {
    const m = (a + b) / 2;
    const fm = f(m);
    if (fm === 0 || Math.abs(b - a) < 1e-15 * Math.max(1, Math.abs(m))) return m;
    if ((fa < 0) === (fm < 0)) { a = m; fa = fm; } else { b = m; fb = fm; }
  }
  return (a + b) / 2;
}

/** Golden-section search for the extremum of f on [a, b]. dir = 1 for max, -1 for min. */
export function golden(f, a, b, dir = 1, iters = 80) {
  const g = (Math.sqrt(5) - 1) / 2;
  let c = b - g * (b - a), d = a + g * (b - a);
  let fc = dir * f(c), fd = dir * f(d);
  for (let i = 0; i < iters; i++) {
    if (fc > fd) { b = d; d = c; fd = fc; c = b - g * (b - a); fc = dir * f(c); }
    else { a = c; c = d; fc = fd; d = a + g * (b - a); fd = dir * f(d); }
    if (Math.abs(b - a) < 1e-13 * Math.max(1, Math.abs(a))) break;
  }
  return (a + b) / 2;
}

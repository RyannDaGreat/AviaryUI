/**
 * Numeric routines on plain JS functions (no AST): integration, root finding, minimisation, numeric derivatives,
 * nonlinear least-squares fitting and list statistics.
 */

const EPSILON = Number.EPSILON;
const SMALLEST_NORMAL = 2.2250738585072014e-308;

// ---------------------------------------------------------------------------------------------------------------
// Integration: adaptive Gauss–Kronrod G7/K15 (QUADPACK qk15 + qag-style global subdivision)
// ---------------------------------------------------------------------------------------------------------------

// Kronrod nodes on [0, 1); odd indices are also the 7-point Gauss nodes. Values from QUADPACK qk15.
const KRONROD_NODES = [0.991455371120812639206854697526329, 0.949107912342758524526189684047851,
  0.864864423359769072789712788640926, 0.741531185599394439863864773280788, 0.586087235467691130294144845693013,
  0.405845151377397166906606412076961, 0.207784955007898467600689403773245, 0];
const KRONROD_WEIGHTS = [0.022935322010529224963732008058970, 0.063092092629978553290700663189204,
  0.104790010322250183839876322541518, 0.140653259715525918745189590510238, 0.169004726639267902826583426598550,
  0.190350578064785409913256402421014, 0.204432940075298892414161999234649, 0.209482141084727828012999174891714];
const GAUSS_WEIGHTS = [0.129484966168869693270611432679082, 0.279705391489276667901467771423780,
  0.381830050505118944950369775488975, 0.417959183673469387755102040816327];
// Default relative accuracy. Plots need far less; callers inside per-pixel loops can pass a looser `tolerance`.
const DEFAULT_INTEGRAL_TOLERANCE = 1e-10;
// Performance budget: at most this many subintervals (15 evaluations each) per integral, so a pathological integrand
// costs at most ~6000 evaluations instead of hanging a plot that calls integrate() once per pixel.
const MAX_SUBINTERVALS = 400;
// When the integral nearly cancels to 0, accuracy is measured against this fraction of ∫|f| instead of |∫f|.
const CANCELLATION_FLOOR = 1e-4;
// If the budget runs out with an error estimate above this fraction of ∫|f|, the integral is treated as divergent.
const DIVERGENCE_FRACTION = 1e-4;
// QUADPACK's error-estimate shaping constants (qk15): err = resasc·min(1, (200·err/resasc)^1.5).
const QUADPACK_ERROR_SCALE = 200;
const QUADPACK_ERROR_POWER = 1.5;
const QUADPACK_ROUNDOFF_FACTOR = 50;

/**
 * Pure function (if f is). One G7/K15 rule on [a, b]: the Kronrod estimate, an error estimate, ∫|f| and whether any
 * sample was not finite (all: every sample was).
 *
 * @param {(x: number) => number} f
 * @param {number} a
 * @param {number} b
 * @returns {{a: number, b: number, value: number, error: number, absolute: number, bad: boolean, allBad: boolean}}
 * @example gaussKronrod(x => x * x, 0, 3).value // 9 (to rounding)
 */
function gaussKronrod(f, a, b) {
  const center = (a + b) / 2, half = (b - a) / 2;
  const fc = f(center);
  const lower = new Array(7), upper = new Array(7);
  let gauss = fc * GAUSS_WEIGHTS[3], kronrod = fc * KRONROD_WEIGHTS[7], absolute = Math.abs(kronrod);
  let badCount = Number.isFinite(fc) ? 0 : 1;
  for (let j = 0; j < 7; j++) {
    const dx = half * KRONROD_NODES[j];
    const f1 = f(center - dx), f2 = f(center + dx);
    lower[j] = f1; upper[j] = f2;
    if (!Number.isFinite(f1)) badCount++;
    if (!Number.isFinite(f2)) badCount++;
    kronrod += KRONROD_WEIGHTS[j] * (f1 + f2);
    absolute += KRONROD_WEIGHTS[j] * (Math.abs(f1) + Math.abs(f2));
    if (j % 2 === 1) gauss += GAUSS_WEIGHTS[(j - 1) / 2] * (f1 + f2);
  }
  const mean = kronrod / 2;
  let spread = KRONROD_WEIGHTS[7] * Math.abs(fc - mean);
  for (let j = 0; j < 7; j++) spread += KRONROD_WEIGHTS[j] * (Math.abs(lower[j] - mean) + Math.abs(upper[j] - mean));
  const width = Math.abs(half);
  absolute *= width; spread *= width;
  let error = Math.abs((kronrod - gauss) * half);
  if (spread !== 0 && error !== 0) error = spread * Math.min(1, (QUADPACK_ERROR_SCALE * error / spread) ** QUADPACK_ERROR_POWER);
  if (absolute > SMALLEST_NORMAL / (QUADPACK_ROUNDOFF_FACTOR * EPSILON)) {
    error = Math.max(EPSILON * QUADPACK_ROUNDOFF_FACTOR * absolute, error);
  }
  const bad = badCount > 0;
  return {a, b, value: kronrod * half, error: bad ? Infinity : error, absolute, bad, allBad: badCount === 15};
}

/**
 * Pure function (if f is). Maps an integral with infinite bounds to one over a finite interval.
 *   [a, ∞):   x = a + t/(1−t),  t ∈ [0, 1)
 *   (−∞, b]:  x = b − (1−t)/t,  t ∈ (0, 1]
 *   (−∞, ∞):  x = t/(1−t²),     t ∈ (−1, 1)
 *
 * @param {(x: number) => number} f
 * @param {number} a
 * @param {number} b - a < b
 * @returns {{g: (t: number) => number, a: number, b: number}}
 * @example finiteForm(x => Math.exp(-x), 0, Infinity).b // 1
 */
function finiteForm(f, a, b) {
  if (a === -Infinity && b === Infinity) {
    return {g: t => { const s = 1 - t * t; return f(t / s) * (1 + t * t) / (s * s); }, a: -1, b: 1};
  }
  if (b === Infinity) return {g: t => { const s = 1 - t; return f(a + t / s) / (s * s); }, a: 0, b: 1};
  if (a === -Infinity) return {g: t => f(b - (1 - t) / t) / (t * t), a: 0, b: 1};
  return {g: f, a, b};
}

/**
 * Pure function (if f is). Definite integral of f from a to b by adaptive Gauss–Kronrod (G7/K15) with global error
 * control. Handles a > b (sign), a = b, infinite bounds, integrable endpoint singularities and isolated undefined
 * points. Returns NaN when f is undefined on a set of positive measure, when a bound is NaN, or when the integral
 * does not converge (divergent).
 *
 * @param {(x: number) => number} f
 * @param {number} a
 * @param {number} b
 * @param {{tolerance?: number, absoluteTolerance?: number}} [options] - relative and absolute accuracy targets
 * @returns {number}
 * @example integrate(Math.sin, 0, Math.PI) // 2
 * @example integrate(x => 1 / Math.sqrt(x), 0, 1) // 2
 * @example integrate(x => Math.exp(-x * x), -Infinity, Infinity) // 1.7724538509055159 (√π)
 * @example integrate(Math.sqrt, -1, 1) // NaN (undefined on [-1, 0))
 */
export function integrate(f, a, b, options = {}) {
  if (Number.isNaN(a) || Number.isNaN(b)) return NaN;
  if (a === b) return 0;
  if (a > b) return -integrate(f, b, a, options);
  const tolerance = options.tolerance ?? DEFAULT_INTEGRAL_TOLERANCE;
  const absoluteTolerance = options.absoluteTolerance ?? 0;
  const {g, a: lo, b: hi} = finiteForm(f, a, b);
  const intervals = [gaussKronrod(g, lo, hi)];
  while (true) {
    let value = 0, error = 0, absolute = 0, worst = 0;
    for (let i = 0; i < intervals.length; i++) {
      const s = intervals[i];
      if (s.allBad) return NaN;
      value += s.value; error += s.error; absolute += s.absolute;
      if (s.error > intervals[worst].error) worst = i;
    }
    const target = Math.max(absoluteTolerance, tolerance * Math.max(Math.abs(value), CANCELLATION_FLOOR * absolute));
    if (error <= target) return value;
    const s = intervals[worst], mid = (s.a + s.b) / 2;
    const splittable = mid > s.a && mid < s.b;
    if (!splittable || intervals.length >= MAX_SUBINTERVALS) {
      if (s.bad) return NaN;
      return error > DIVERGENCE_FRACTION * absolute ? NaN : value;
    }
    intervals.splice(worst, 1, gaussKronrod(g, s.a, mid), gaussKronrod(g, mid, s.b));
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Root finding and minimisation (Brent)
// ---------------------------------------------------------------------------------------------------------------

// Safety cap on Brent iterations; with its bisection fallback Brent needs ~60–200 steps on any double bracket.
const MAX_BRENT_ITERATIONS = 500;
const GOLDEN_SECTION = (3 - Math.sqrt(5)) / 2;
// Brent's minimiser cannot locate a minimum more precisely than ~sqrt(machine epsilon) relative.
const MINIMIZE_TOLERANCE = Math.sqrt(EPSILON);

/**
 * Pure function (if f is). A root of f in [a, b] by Brent's method, given f(a) and f(b) of opposite signs. Returns
 * null when there is no sign change, or when the sign change is a pole (|f| at the converged point is larger than
 * at both ends) rather than a root.
 *
 * @param {(x: number) => number} f
 * @param {number} a
 * @param {number} b
 * @returns {number|null}
 * @example findRoot(x => x * x - 2, 0, 2) // 1.4142135623730951
 * @example findRoot(x => 1 / x, -1, 1) // null (pole)
 */
export function findRoot(f, a, b) {
  let fa = f(a), fb = f(b);
  if (fa === 0) return a;
  if (fb === 0) return b;
  if (!(Math.sign(fa) * Math.sign(fb) < 0)) return null;
  const edge = Math.max(Math.abs(fa), Math.abs(fb));
  let c = a, fc = fa, d = b - a, e = d;
  for (let i = 0; i < MAX_BRENT_ITERATIONS; i++) {
    if (Math.sign(fb) === Math.sign(fc)) { c = a; fc = fa; d = b - a; e = d; }
    if (Math.abs(fc) < Math.abs(fb)) { a = b; b = c; c = a; fa = fb; fb = fc; fc = fa; }
    const tol = 2 * EPSILON * Math.abs(b) + Number.MIN_VALUE;
    const m = (c - b) / 2;
    if (Math.abs(m) <= tol || fb === 0) break;
    if (Math.abs(e) >= tol && Math.abs(fa) > Math.abs(fb)) {
      let p, qq;
      const s = fb / fa;
      if (a === c) { p = 2 * m * s; qq = 1 - s; } else {
        const r = fb / fc, t = fa / fc;
        p = s * (2 * m * t * (t - r) - (b - a) * (r - 1));
        qq = (t - 1) * (r - 1) * (s - 1);
      }
      if (p > 0) qq = -qq; else p = -p;
      if (2 * p < Math.min(3 * m * qq - Math.abs(tol * qq), Math.abs(e * qq))) { e = d; d = p / qq; } else { d = m; e = m; }
    } else { d = m; e = m; }
    a = b; fa = fb;
    b += Math.abs(d) > tol ? d : (m > 0 ? tol : -tol);
    fb = f(b);
  }
  return Math.abs(fb) <= edge ? b : null;
}

/**
 * Pure function (if f is). A local minimum of f in [a, b] by Brent's method (golden section + parabolic steps).
 * NaN values count as +Infinity.
 *
 * @param {(x: number) => number} f
 * @param {number} a
 * @param {number} b
 * @returns {{x: number, value: number}}
 * @example minimize(x => (x - 1) ** 2 + 3, -5, 5) // {x: 1, value: 3} (to ~1e-8 in x)
 */
export function minimize(f, a, b) {
  const g = x => { const y = f(x); return Number.isNaN(y) ? Infinity : y; };
  if (a > b) [a, b] = [b, a];
  let x = a + GOLDEN_SECTION * (b - a), w = x, v = x;
  let fx = g(x), fw = fx, fv = fx, d = 0, e = 0;
  for (let i = 0; i < MAX_BRENT_ITERATIONS; i++) {
    const m = (a + b) / 2, tol = MINIMIZE_TOLERANCE * Math.abs(x) + Number.MIN_VALUE, tol2 = 2 * tol;
    if (Math.abs(x - m) <= tol2 - (b - a) / 2) break;
    let parabolic = false;
    if (Math.abs(e) > tol) {
      const r = (x - w) * (fx - fv);
      let qq = (x - v) * (fx - fw);
      let p = (x - v) * qq - (x - w) * r;
      qq = 2 * (qq - r);
      if (qq > 0) p = -p; else qq = -qq;
      if (Math.abs(p) < Math.abs(qq * e / 2) && p > qq * (a - x) && p < qq * (b - x)) {
        e = d; d = p / qq; parabolic = true;
        const u = x + d;
        if (u - a < tol2 || b - u < tol2) d = m > x ? tol : -tol;
      }
    }
    if (!parabolic) { e = (x < m ? b : a) - x; d = GOLDEN_SECTION * e; }
    const u = Math.abs(d) >= tol ? x + d : x + (d > 0 ? tol : -tol);
    const fu = g(u);
    if (fu <= fx) {
      if (u < x) b = x; else a = x;
      v = w; fv = fw; w = x; fw = fx; x = u; fx = fu;
    } else {
      if (u < x) a = u; else b = u;
      if (fu <= fw || w === x) { v = w; fv = fw; w = u; fw = fu; } else if (fu <= fv || v === x || v === w) { v = u; fv = fu; }
    }
  }
  return {x, value: f(x)};
}

/**
 * Pure function (if f is). A local maximum of f in [a, b] (Brent's minimiser on −f).
 *
 * @param {(x: number) => number} f
 * @param {number} a
 * @param {number} b
 * @returns {{x: number, value: number}}
 * @example maximize(x => Math.sin(x), 0, 3) // {x: 1.5707963..., value: 1}
 */
export function maximize(f, a, b) {
  const {x} = minimize(x => -f(x), a, b);
  return {x, value: f(x)};
}

// ---------------------------------------------------------------------------------------------------------------
// Numeric derivative (Ridders: central differences with Richardson extrapolation)
// ---------------------------------------------------------------------------------------------------------------

// Initial step relative to max(|x|, 1); Richardson extrapolation removes the large truncation error of this step.
const RIDDERS_INITIAL_STEP = 1e-2;
const RIDDERS_SHRINK = 1.4;
const RIDDERS_TABLE_SIZE = 10;
// Stop once the extrapolation error grows by this factor (higher orders are then dominated by roundoff).
const RIDDERS_SAFETY = 2;
// Halve the step this many times at most while f is undefined at x ± h (x near the edge of the domain).
const DOMAIN_SHRINK_STEPS = 40;

/**
 * Pure function (if f is). f'(x) by Ridders' method (central differences, Richardson extrapolated). NaN when f is
 * not defined around x.
 *
 * @param {(x: number) => number} f
 * @param {number} x
 * @returns {number}
 * @example derivativeNumeric(Math.sin, 0) // 1 (to ~1e-13)
 * @example derivativeNumeric(Math.log, 1e-3) // 1000
 */
export function derivativeNumeric(f, x) {
  const central = h => (f(x + h) - f(x - h)) / (2 * h);
  let h = RIDDERS_INITIAL_STEP * Math.max(Math.abs(x), 1);
  for (let k = 0; k < DOMAIN_SHRINK_STEPS && !Number.isFinite(central(h)); k++) h /= 2;
  const table = [[central(h)]];
  let best = table[0][0], bestError = Infinity;
  const shrink2 = RIDDERS_SHRINK * RIDDERS_SHRINK;
  for (let i = 1; i < RIDDERS_TABLE_SIZE; i++) {
    h /= RIDDERS_SHRINK;
    table[i] = [central(h)];
    let factor = shrink2;
    for (let j = 1; j <= i; j++) {
      table[i][j] = (table[i][j - 1] * factor - table[i - 1][j - 1]) / (factor - 1);
      factor *= shrink2;
      const error = Math.max(Math.abs(table[i][j] - table[i][j - 1]), Math.abs(table[i][j] - table[i - 1][j - 1]));
      if (error <= bestError) { bestError = error; best = table[i][j]; }
    }
    if (Math.abs(table[i][i] - table[i - 1][i - 1]) >= RIDDERS_SAFETY * bestError) break;
  }
  return Number.isFinite(best) ? best : NaN;
}

// ---------------------------------------------------------------------------------------------------------------
// Statistics
// ---------------------------------------------------------------------------------------------------------------

/**
 * Pure function. Sum of a list (0 for an empty list).
 *
 * @param {number[]} xs
 * @returns {number}
 * @example total([1, 2, 3.5]) // 6.5
 */
export const total = xs => xs.reduce((a, b) => a + b, 0);

/**
 * Pure function. Arithmetic mean (NaN for an empty list).
 *
 * @param {number[]} xs
 * @returns {number}
 * @example mean([1, 2, 6]) // 3
 */
export const mean = xs => (xs.length ? total(xs) / xs.length : NaN);

/**
 * Pure function. Median (NaN for an empty list).
 *
 * @param {number[]} xs
 * @returns {number}
 * @example median([5, 1, 3, 2]) // 2.5
 */
export function median(xs) {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b), mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Pure function. Sample variance (divides by n − 1; NaN for fewer than two values).
 *
 * @param {number[]} xs
 * @returns {number}
 * @example variance([2, 4, 4, 4, 5, 5, 7, 9]) // 4.571428571428571
 */
export function variance(xs) {
  if (xs.length < 2) return NaN;
  const m = mean(xs);
  return total(xs.map(x => (x - m) ** 2)) / (xs.length - 1);
}

/**
 * Pure function. Sample standard deviation.
 *
 * @param {number[]} xs
 * @returns {number}
 * @example stdev([2, 4, 4, 4, 5, 5, 7, 9]) // 2.138089935299395
 */
export const stdev = xs => Math.sqrt(variance(xs));

// ---------------------------------------------------------------------------------------------------------------
// Fitting
// ---------------------------------------------------------------------------------------------------------------

/**
 * Pure function. Least-squares line y = m·x + b with correlation r, skipping points where x or y is not finite.
 *
 * @param {number[]} xs
 * @param {number[]} ys
 * @returns {{m: number, b: number, r: number, r2: number}}
 * @example linearFit([0, 1, 2], [1, 3, 5]) // {m: 2, b: 1, r: 1, r2: 1}
 */
export function linearFit(xs, ys) {
  const {X, Y} = finitePairs(xs, ys);
  const mx = mean(X), my = mean(Y);
  let sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < X.length; i++) {
    sxx += (X[i] - mx) ** 2; sxy += (X[i] - mx) * (Y[i] - my); syy += (Y[i] - my) ** 2;
  }
  const m = sxy / sxx, r = sxy / Math.sqrt(sxx * syy);
  return {m, b: my - m * mx, r, r2: r * r};
}

/**
 * Pure function. The pairs (x, y) where both are finite, plus their indices in the input.
 *
 * @param {number[]} xs
 * @param {number[]} ys
 * @returns {{X: number[], Y: number[], indices: number[]}}
 * @example finitePairs([1, NaN, 3], [4, 5, Infinity]) // {X: [1], Y: [4], indices: [0]}
 */
function finitePairs(xs, ys) {
  const X = [], Y = [], indices = [];
  const n = Math.min(xs.length, ys.length);
  for (let i = 0; i < n; i++) {
    if (Number.isFinite(xs[i]) && Number.isFinite(ys[i])) { X.push(xs[i]); Y.push(ys[i]); indices.push(i); }
  }
  return {X, Y, indices};
}

// Multi-start budget (performance): every start gets a short screening run, the best few are polished.
const RANDOM_STARTS = 60;
const SCREEN_ITERATIONS = 30;
const POLISH_STARTS = 4;
const POLISH_ITERATIONS = 400;
// Random starts are drawn log-uniformly in magnitude between 10^-LOG_RANGE and 10^LOG_RANGE, with random sign.
const START_LOG_RANGE = 2;
// Probability that a random start takes a parameter from the data-informed candidates rather than at random.
const CANDIDATE_PROBABILITY = 0.7;
// A fit whose SSE is below this fraction of the total sum of squares is exact; stop searching.
const EXACT_FIT_FRACTION = 1e-24;
const FIT_SEED = 20260101;
// Levenberg–Marquardt damping schedule.
const INITIAL_DAMPING = 1e-3;
const DAMPING_DOWN = 3;
const DAMPING_UP = 4;
const MAX_DAMPING = 1e16;
// Converged when an accepted step improves the SSE by less than this fraction or moves params by less than this.
const SSE_RELATIVE_TOLERANCE = 1e-14;
const STEP_RELATIVE_TOLERANCE = 1e-12;
// Forward-difference Jacobian step relative to max(|p|, 1): sqrt(epsilon) balances truncation and roundoff.
const JACOBIAN_STEP = Math.sqrt(EPSILON);
// Periodogram: frequency grid oversampling and how many peaks become sinusoid frequency starts.
const PERIODOGRAM_OVERSAMPLING = 5;
const FREQUENCY_STARTS = 3;

/**
 * Near-pure function (advances its own seeded generator). A deterministic pseudo-random generator (mulberry32).
 *
 * @param {number} seed
 * @returns {() => number} uniform numbers in [0, 1)
 * @example seededRandom(1)() // 0.6270739405881613
 */
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure function. Angular frequencies of the strongest peaks of the periodogram of y (mean removed), on a grid from
 * one cycle over the x range up to the Nyquist rate of the median spacing.
 *
 * @param {number[]} X
 * @param {number[]} Y
 * @returns {number[]}
 * @example
 * const X = [...Array(40).keys()].map(i => i / 4); dominantFrequencies(X, X.map(x => Math.sin(3 * x)))[0] // ≈ 3
 */
function dominantFrequencies(X, Y) {
  if (X.length < 4) return [];
  const sorted = [...X].sort((a, b) => a - b);
  const range = sorted[sorted.length - 1] - sorted[0];
  const gaps = sorted.slice(1).map((x, i) => x - sorted[i]).filter(g => g > 0);
  if (!(range > 0) || !gaps.length) return [];
  const nyquist = Math.PI / median(gaps);
  const step = 2 * Math.PI / (range * PERIODOGRAM_OVERSAMPLING);
  const my = mean(Y);
  const power = [];
  for (let w = step; w <= nyquist; w += step) {
    let c = 0, s = 0;
    for (let i = 0; i < X.length; i++) { c += (Y[i] - my) * Math.cos(w * X[i]); s += (Y[i] - my) * Math.sin(w * X[i]); }
    power.push({w, p: c * c + s * s});
  }
  const peaks = power.filter((e, i) => (i === 0 || e.p >= power[i - 1].p) && (i === power.length - 1 || e.p >= power[i + 1].p));
  return peaks.sort((a, b) => b.p - a.p).slice(0, FREQUENCY_STARTS).map(e => e.w);
}

/**
 * Pure function. Data-informed candidate parameter values: scales of y, 1/range(x), growth rates and power-law slopes
 * from log-transformed data, sinusoid frequencies (periodogram peaks and zero crossings), and small constants.
 *
 * @param {number[]} X
 * @param {number[]} Y
 * @returns {number[]}
 * @example fitCandidates([1, 2, 3], [2, 4, 8]).includes(1) // true
 */
function fitCandidates(X, Y) {
  const out = [1, -1, 0.5, 2, 0, Math.PI / 2];
  const my = mean(Y), amplitude = Math.max(...Y.map(y => Math.abs(y - my)));
  const range = Math.max(...X) - Math.min(...X);
  out.push(my, amplitude, -amplitude, Math.max(...Y), Math.min(...Y));
  if (range > 0) out.push(1 / range, -1 / range, 4 / range, -4 / range);
  const positive = X.map((x, i) => [x, Math.abs(Y[i])]).filter(([, y]) => y > 0);
  if (positive.length >= 2) {
    const growth = linearFit(positive.map(p => p[0]), positive.map(p => Math.log(p[1])));
    if (Number.isFinite(growth.m)) out.push(growth.m, -growth.m, Math.exp(growth.m), Math.exp(growth.b));
    const logLog = positive.filter(([x]) => x > 0);
    const slope = linearFit(logLog.map(p => Math.log(p[0])), logLog.map(p => Math.log(p[1])));
    if (Number.isFinite(slope.m)) out.push(slope.m, Math.exp(slope.b));
  }
  const order = X.map((x, i) => i).sort((i, j) => X[i] - X[j]);
  let crossings = 0;
  for (let k = 1; k < order.length; k++) if ((Y[order[k]] - my) * (Y[order[k - 1]] - my) < 0) crossings++;
  if (range > 0 && crossings > 0) out.push(Math.PI * crossings / range);
  out.push(...dominantFrequencies(X, Y));
  return out.filter(Number.isFinite);
}

/**
 * Near-pure function (deterministic: uses a fixed-seed generator). The multi-start points for fitModel.
 *
 * @param {number} count - parameter count
 * @param {number[]} X
 * @param {number[]} Y
 * @param {number[]} [initial]
 * @returns {number[][]}
 * @example fitStarts(2, [0, 1, 2], [1, 3, 5])[0] // [1, 1]
 */
function fitStarts(count, X, Y, initial) {
  const random = seededRandom(FIT_SEED);
  const candidates = fitCandidates(X, Y);
  const starts = [Array(count).fill(1)];
  if (initial) starts.unshift(initial.slice(0, count));
  for (let s = 0; s < RANDOM_STARTS; s++) {
    starts.push(Array.from({length: count}, () => {
      if (random() < CANDIDATE_PROBABILITY) return candidates[Math.floor(random() * candidates.length)];
      const magnitude = 10 ** (START_LOG_RANGE * (2 * random() - 1));
      return random() < 0.5 ? magnitude : -magnitude;
    }));
  }
  return starts;
}

/**
 * Pure function. Solves the small dense system A·x = b by Gaussian elimination with partial pivoting.
 *
 * @param {number[][]} A
 * @param {number[]} b
 * @returns {number[]} NaN entries when A is singular
 * @example solveLinear([[2, 0], [0, 4]], [2, 8]) // [1, 2]
 */
function solveLinear(A, b) {
  const n = b.length, M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    [M[col], M[pivot]] = [M[pivot], M[col]];
    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / M[col][col];
      for (let c = col; c <= n; c++) M[r][c] -= factor * M[col][c];
    }
  }
  const x = new Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let c = r + 1; c < n; c++) s -= M[r][c] * x[c];
    x[r] = s / M[r][r];
  }
  return x;
}

/**
 * Pure function (if model is). Sum of squared residuals of model(params, x) against the data; Infinity when any
 * prediction is not finite.
 *
 * @param {(params: number[], x: number) => number} model
 * @param {number[]} params
 * @param {number[]} X
 * @param {number[]} Y
 * @returns {number}
 * @example sumOfSquares((p, x) => p[0] * x, [2], [1, 2], [2, 5]) // 1
 */
function sumOfSquares(model, params, X, Y) {
  let sse = 0;
  for (let i = 0; i < X.length; i++) sse += (Y[i] - model(params, X[i])) ** 2;
  return Number.isFinite(sse) ? sse : Infinity;
}

/**
 * Pure function (if model is). Levenberg–Marquardt from one start with a forward-difference Jacobian and Marquardt
 * diagonal scaling.
 *
 * @param {(params: number[], x: number) => number} model
 * @param {number[]} start
 * @param {number[]} X
 * @param {number[]} Y
 * @param {number} maxIterations
 * @returns {{params: number[], sse: number, converged: boolean}}
 * @example levenbergMarquardt((p, x) => p[0] * x + p[1], [1, 1], [0, 1, 2], [1, 3, 5], 50).params // ≈ [2, 1]
 */
function levenbergMarquardt(model, start, X, Y, maxIterations) {
  const m = start.length, n = X.length;
  let p = start.slice(), sse = sumOfSquares(model, p, X, Y), damping = INITIAL_DAMPING;
  if (sse === Infinity) return {params: p, sse, converged: false};
  for (let iteration = 0; iteration < maxIterations; iteration++) {
    if (sse === 0) return {params: p, sse, converged: true};
    const predictions = X.map(x => model(p, x));
    const J = Array.from({length: m}, (_, j) => {
      const h = JACOBIAN_STEP * Math.max(Math.abs(p[j]), 1);
      const q = p.slice(); q[j] += h;
      return X.map((x, i) => (model(q, x) - predictions[i]) / h);
    });
    const A = Array.from({length: m}, (_, a) => Array.from({length: m}, (_, b) => {
      let s = 0; for (let i = 0; i < n; i++) s += J[a][i] * J[b][i]; return s;
    }));
    const g = Array.from({length: m}, (_, a) => {
      let s = 0; for (let i = 0; i < n; i++) s += J[a][i] * (Y[i] - predictions[i]); return s;
    });
    if (!A.flat().every(Number.isFinite) || !g.every(Number.isFinite)) return {params: p, sse, converged: false};
    const largestDiagonal = Math.max(...A.map((row, i) => row[i]), Number.MIN_VALUE);
    while (true) {
      const damped = A.map((row, i) => row.map((v, j) => (i === j ? v + damping * Math.max(v, EPSILON * largestDiagonal) : v)));
      const step = solveLinear(damped, g);
      const next = p.map((v, j) => v + step[j]);
      const nextSse = step.every(Number.isFinite) ? sumOfSquares(model, next, X, Y) : Infinity;
      if (nextSse < sse) {
        const small = (sse - nextSse) <= SSE_RELATIVE_TOLERANCE * sse
          || step.every((s, j) => Math.abs(s) <= STEP_RELATIVE_TOLERANCE * (Math.abs(p[j]) + STEP_RELATIVE_TOLERANCE));
        p = next; sse = nextSse; damping = Math.max(damping / DAMPING_DOWN, Number.MIN_VALUE);
        if (small) return {params: p, sse, converged: true};
        break;
      }
      damping *= DAMPING_UP;
      if (damping > MAX_DAMPING) return {params: p, sse, converged: true};
    }
  }
  return {params: p, sse, converged: false};
}

/**
 * Pure function (if model is; deterministic multi-start). Nonlinear least squares fit of model(params, x) ≈ y by
 * Levenberg–Marquardt from many starts (options.initial, all ones, seeded random and data-informed starts), keeping
 * the lowest SSE. Points where x or y is not finite are skipped; their residuals are NaN.
 *
 * @param {(params: number[], x: number) => number} model
 * @param {number} parameterCount
 * @param {number[]} xs
 * @param {number[]} ys
 * @param {{initial?: number[]}} [options]
 * @returns {{params: number[], r2: number, rmse: number, residuals: number[], converged: boolean}}
 * @example fitModel((p, x) => p[0] * Math.exp(p[1] * x), 2, [0, 1, 2, 3], [2, 2 * Math.E, 2 * Math.E ** 2, 2 * Math.E ** 3]).params
 * // ≈ [2, 1]
 */
export function fitModel(model, parameterCount, xs, ys, options = {}) {
  const {X, Y, indices} = finitePairs(xs, ys);
  if (X.length === 0) {
    return {params: Array(parameterCount).fill(NaN), r2: NaN, rmse: NaN, residuals: xs.map(() => NaN), converged: false};
  }
  const my = mean(Y), sst = total(Y.map(y => (y - my) ** 2));
  const exactSse = EXACT_FIT_FRACTION * (sst || 1);
  const screened = [];
  for (const start of fitStarts(parameterCount, X, Y, options.initial)) {
    const run = levenbergMarquardt(model, start, X, Y, SCREEN_ITERATIONS);
    if (run.sse === Infinity) continue;
    screened.push(run);
    if (run.sse <= exactSse) break;
  }
  screened.sort((a, b) => a.sse - b.sse);
  let best = {params: Array(parameterCount).fill(NaN), sse: Infinity, converged: false};
  for (const run of screened.slice(0, POLISH_STARTS)) {
    const polished = levenbergMarquardt(model, run.params, X, Y, POLISH_ITERATIONS);
    if (polished.sse < best.sse || best.sse === Infinity) best = polished;
  }
  const residuals = xs.map(() => NaN);
  indices.forEach((index, k) => { residuals[index] = Y[k] - model(best.params, X[k]); });
  return {
    params: best.params,
    r2: sst > 0 ? 1 - best.sse / sst : NaN,
    rmse: Math.sqrt(best.sse / X.length),
    residuals,
    converged: best.converged,
  };
}

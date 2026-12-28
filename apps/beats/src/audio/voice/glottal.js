/**
 * Glottal source for the singing voice: the Liljencrants-Fant (LF) model of the derivative of the airflow through the
 * vocal folds, one period at a time, as lookup tables over the shape parameter Rd (Fant 1995 regression). Small Rd is a
 * pressed, bright voice; large Rd is a soft, breathy voice. Tables are built once when this module loads.
 *
 * One period is the phase 0..1. Every table is scaled so its most negative value (the moment of closure, the "excitation")
 * is exactly -1, and has zero mean (the flow returns to where it started).
 */

/** Samples per period in a table. Band-limiting is by the table's own smoothness; 2048 keeps the closure edge sharp enough at 1 kHz. */
export const TABLE_SIZE = 2048;
/** Rd range the tables cover (Fant's regression is fitted for 0.3..2.7); the grid step is 0.1. */
export const RD_MIN = 0.3, RD_MAX = 2.7, RD_STEP = 0.1;
/** Search grid of the alpha solve, in units of 1 / period: the root lies well inside this range for every Rd in range. */
const ALPHA_LOW = -50, ALPHA_HIGH = 400, ALPHA_GRID_STEP = 1;
/** Bisection steps once the root is bracketed: 2^-60 of the bracket is far below double precision. */
const BISECTION_STEPS = 60;
/** Fixed-point steps solving the return-phase constant epsilon (it converges geometrically). */
const EPSILON_STEPS = 80;

/**
 * Pure function. LF timing parameters for an Rd value (periods are 1 long): returns the instants of the flow peak (tp),
 * the main excitation (te) and the return-phase time constant (ta).
 *
 * @param {number} rd
 * @returns {{tp: number, te: number, ta: number}}
 * @example lfTimes(1.0).ta  // 0.038
 */
export function lfTimes(rd) {
  const ra = (-1 + 4.8 * rd) / 100;
  const rk = (22.4 + 11.8 * rd) / 100;
  const rg = rk / (4 * (0.11 * rd / (0.5 + 1.2 * rk) - ra));
  const tp = 1 / (2 * rg);
  return {tp, te: tp * (1 + rk), ta: ra};
}

/**
 * Pure function. Solve the return phase constant: epsilon * ta = 1 - exp(-epsilon * (1 - te)).
 *
 * @param {number} te
 * @param {number} ta
 * @returns {number}
 * @example Math.round(lfEpsilon(0.51, 0.038))  // 26
 */
export function lfEpsilon(te, ta) {
  let epsilon = 1 / ta;
  for (let step = 0; step < EPSILON_STEPS; step++) epsilon = (1 - Math.exp(-epsilon * (1 - te))) / ta;
  return epsilon;
}

/**
 * Pure function. Net flow change over one period for a trial alpha (zero when alpha is right).
 *
 * @param {number} alpha
 * @param {{tp: number, te: number, ta: number}} times
 * @param {number} epsilon
 * @returns {number}
 */
function flowBalance(alpha, {tp, te, ta}, epsilon) {
  const wg = Math.PI / tp;
  const open = -1 / (Math.exp(alpha * te) * Math.sin(wg * te)) / (alpha * alpha + wg * wg)
    * (Math.exp(alpha * te) * (alpha * Math.sin(wg * te) - wg * Math.cos(wg * te)) + wg);
  const tail = Math.exp(-epsilon * (1 - te));
  const close = -(1 / (epsilon * ta)) * ((1 - tail) / epsilon - (1 - te) * tail);
  return open + close;
}

/**
 * Pure function. One LF period for an Rd value as TABLE_SIZE samples of the flow derivative, peak closure = -1, mean 0.
 *
 * @param {number} rd
 * @returns {Float32Array}
 * @example lfPeriod(1.0).length  // 2048
 */
export function lfPeriod(rd) {
  const times = lfTimes(rd), {tp, te, ta} = times;
  const epsilon = lfEpsilon(te, ta), wg = Math.PI / tp;
  let low = ALPHA_LOW, high = ALPHA_LOW;
  let previous = flowBalance(low, times, epsilon);
  for (let alpha = ALPHA_LOW + ALPHA_GRID_STEP; alpha <= ALPHA_HIGH; alpha += ALPHA_GRID_STEP) {
    const value = flowBalance(alpha, times, epsilon);
    if (Math.sign(value) !== Math.sign(previous)) { low = alpha - ALPHA_GRID_STEP; high = alpha; break; }
    previous = value;
  }
  if (low === high) throw new Error(`LF model: no alpha balances the flow for Rd ${rd}.`);
  for (let step = 0; step < BISECTION_STEPS; step++) {
    const middle = (low + high) / 2;
    if (Math.sign(flowBalance(middle, times, epsilon)) === Math.sign(flowBalance(low, times, epsilon))) low = middle; else high = middle;
  }
  const alpha = (low + high) / 2;
  const e0 = -1 / (Math.exp(alpha * te) * Math.sin(wg * te));
  const table = new Float32Array(TABLE_SIZE);
  let sum = 0;
  for (let index = 0; index < TABLE_SIZE; index++) {
    const t = index / TABLE_SIZE;
    table[index] = t < te ? e0 * Math.exp(alpha * t) * Math.sin(wg * t) : -(1 / (epsilon * ta)) * (Math.exp(-epsilon * (t - te)) - Math.exp(-epsilon * (1 - te)));
    sum += table[index];
  }
  const mean = sum / TABLE_SIZE;
  let peak = 0;
  for (let index = 0; index < TABLE_SIZE; index++) { table[index] -= mean; peak = Math.max(peak, -table[index]); }
  for (let index = 0; index < TABLE_SIZE; index++) table[index] /= peak;
  return table;
}

/** Number of tables on the Rd grid. */
export const TABLE_COUNT = Math.round((RD_MAX - RD_MIN) / RD_STEP) + 1;
let tables = null;

/**
 * Query. The Rd table grid, built on first use (it takes a few milliseconds).
 *
 * @returns {Float32Array[]} TABLE_COUNT tables, Rd = RD_MIN + index * RD_STEP
 */
export function lfTables() {
  tables ??= Array.from({length: TABLE_COUNT}, (_, index) => lfPeriod(RD_MIN + index * RD_STEP));
  return tables;
}

/**
 * Pure function. Position of an Rd value on the table grid: the lower table index and the weight of the upper one.
 *
 * @param {number} rd
 * @returns {{index: number, weight: number}}
 * @example Math.round(gridPosition(1.0).index + gridPosition(1.0).weight)  // 7
 * @example gridPosition(9)     // {"index": 23, "weight": 1}
 */
export function gridPosition(rd) {
  const position = Math.min(TABLE_COUNT - 1, Math.max(0, (rd - RD_MIN) / RD_STEP));
  const index = Math.min(TABLE_COUNT - 2, Math.floor(position));
  return {index, weight: position - index};
}

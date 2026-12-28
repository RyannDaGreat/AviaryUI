/**
 * DC nodal analysis for the breadboard circuit: resistors, Norton sources, fixed-voltage nodes and piecewise-linear
 * diodes (the diode states are iterated to consistency). Dense Gaussian elimination: a component has a few nodes.
 *
 * Node numbering inside a network: 0..nodeCount-1. A node is either unknown or fixed (`fixed[i]` is a voltage, NaN =
 * unknown). The index GROUND (-1) is a fixed 0 V node that needs no entry.
 */

/** The 0 V reference node index. */
export const GROUND = -1;
/**
 * Conductance (S) from every unknown node to ground. Without it a node with no DC path to a source makes the matrix
 * singular; with it such a node sits at 0 V. 1e-12 S is a 1e12 ohm leak: far below any real element.
 */
export const GMIN_SIEMENS = 1e-12;
/** Diodes iterate at most this many times (the brief asks for about 20). */
export const MAX_DIODE_ITERATIONS = 24;
/** After this many iterations flip only the worst-violating diode per round: breaks flip-flop cycles. */
const FLIP_ALL_ITERATIONS = 6;
/** A diode state counts as consistent within this slack: volts across an off diode, amps through an on diode. */
const DIODE_VOLT_TOLERANCE = 1e-9;
const DIODE_AMP_TOLERANCE = 1e-12;
/** A pivot smaller than this means the matrix is singular (cannot happen with GMIN unless the network is malformed). */
const MIN_PIVOT = 1e-30;

/**
 * Near-pure function (overwrites `a` and `b`). Solves A x = b by Gaussian elimination with partial pivoting, in place.
 *
 * @param {Float64Array} a - m*m matrix, row major (destroyed)
 * @param {Float64Array} b - m right-hand side (receives the solution x)
 * @param {number} m - size
 *
 * @example
 * const a = Float64Array.from([2, 1, 1, 3]), b = Float64Array.from([3, 5]);
 * solveLinear(a, b, 2); // b is now [0.8, 1.4]
 */
export function solveLinear(a, b, m) {
  for (let col = 0; col < m; col++) {
    let pivot = col, best = Math.abs(a[col * m + col]);
    for (let row = col + 1; row < m; row++) {
      const size = Math.abs(a[row * m + col]);
      if (size > best) { best = size; pivot = row; }
    }
    if (best < MIN_PIVOT) throw new Error(`Circuit matrix is singular at column ${col}`);
    if (pivot !== col) {
      for (let k = col; k < m; k++) { const t = a[col * m + k]; a[col * m + k] = a[pivot * m + k]; a[pivot * m + k] = t; }
      const t = b[col]; b[col] = b[pivot]; b[pivot] = t;
    }
    const inv = 1 / a[col * m + col];
    for (let row = col + 1; row < m; row++) {
      const factor = a[row * m + col] * inv;
      if (factor === 0) continue;
      for (let k = col; k < m; k++) a[row * m + k] -= factor * a[col * m + k];
      b[row] -= factor * b[col];
    }
  }
  for (let row = m - 1; row >= 0; row--) {
    let sum = b[row];
    for (let k = row + 1; k < m; k++) sum -= a[row * m + k] * b[k];
    b[row] = sum / a[row * m + row];
  }
}

/**
 * A DC network solver with fixed topology and mutable element values.
 *
 * Elements are plain objects the caller keeps and edits between solves:
 *  - resistor `{a, b, g}`: conductance g (S) between nodes a and b
 *  - source `{a, b, g, i}`: Norton source: conductance g between a and b, and a current i (A) pushed into a and pulled out of b
 *  - diode `{a, k, g, vf}`: when on, conducts i = g (v_a - v_k - vf); when off, nothing. a = anode, k = cathode
 */
export class DcSolver {
  /**
   * Command. Allocates the work arrays.
   *
   * @param {{nodeCount: number, fixed: Float64Array, resistors: object[], sources: object[], diodes: object[]}} net
   */
  constructor({nodeCount, fixed, resistors, sources, diodes}) {
    this.nodeCount = nodeCount;
    this.fixed = fixed;
    this.resistors = resistors;
    this.sources = sources;
    this.diodes = diodes;
    /** Index of each node among the unknowns, or -1 for a fixed node. */
    this.unknownIndex = Int32Array.from(fixed, v => Number.isNaN(v) ? 0 : -1);
    this.unknownCount = 0;
    for (let i = 0; i < nodeCount; i++) if (this.unknownIndex[i] === 0) this.unknownIndex[i] = this.unknownCount++;
    const m = this.unknownCount;
    this.matrix = new Float64Array(m * m);
    this.rhs = new Float64Array(m);
    /** Result: voltage of every node (V). */
    this.v = Float64Array.from(fixed, v => Number.isNaN(v) ? 0 : v);
    /** Result: whether each diode conducts, and its current (A, anode to cathode). */
    this.diodeOn = new Uint8Array(diodes.length);
    this.diodeCurrent = new Float64Array(diodes.length);
    this.converged = true;
    this.iterations = 0;
  }

  /**
   * Query. Voltage of a node (V) in the last solution; GROUND is 0.
   *
   * @param {number} node
   * @returns {number}
   */
  voltage(node) {
    return node === GROUND ? 0 : this.v[node];
  }

  /** Command. Adds conductance g between a and b into the matrix and right-hand side. */
  stampConductance(a, b, g) {
    const {unknownIndex, matrix, rhs, unknownCount: m} = this;
    const ua = a === GROUND ? -1 : unknownIndex[a], ub = b === GROUND ? -1 : unknownIndex[b];
    if (ua >= 0) {
      matrix[ua * m + ua] += g;
      if (ub >= 0) matrix[ua * m + ub] -= g; else rhs[ua] += g * this.voltage(b);
    }
    if (ub >= 0) {
      matrix[ub * m + ub] += g;
      if (ua >= 0) matrix[ub * m + ua] -= g; else rhs[ub] += g * this.voltage(a);
    }
  }

  /** Command. Pushes current i (A) into node a and out of node b. */
  stampCurrent(a, b, i) {
    const {unknownIndex, rhs} = this;
    if (a !== GROUND && unknownIndex[a] >= 0) rhs[unknownIndex[a]] += i;
    if (b !== GROUND && unknownIndex[b] >= 0) rhs[unknownIndex[b]] -= i;
  }

  /** Command. Solves once with the current `diodeOn` states and writes `v`. */
  solveLinearPart() {
    const {matrix, rhs, unknownCount: m, unknownIndex, fixed, nodeCount} = this;
    matrix.fill(0);
    rhs.fill(0);
    for (let i = 0; i < m; i++) matrix[i * m + i] = GMIN_SIEMENS;
    for (const r of this.resistors) if (r.g !== 0) this.stampConductance(r.a, r.b, r.g);
    for (const s of this.sources) {
      if (s.g !== 0) this.stampConductance(s.a, s.b, s.g);
      if (s.i !== 0) this.stampCurrent(s.a, s.b, s.i);
    }
    this.diodes.forEach((d, n) => {
      if (!this.diodeOn[n]) return;
      this.stampConductance(d.a, d.k, d.g);
      this.stampCurrent(d.a, d.k, d.g * d.vf);
    });
    solveLinear(matrix, rhs, m);
    for (let i = 0; i < nodeCount; i++) this.v[i] = unknownIndex[i] >= 0 ? rhs[unknownIndex[i]] : fixed[i];
  }

  /**
   * Command. Solves the network, iterating diode on/off states until every diode is consistent. Starts from the
   * previous states (warm start). Writes `v`, `diodeOn`, `diodeCurrent`, `converged`, `iterations`.
   *
   * @example
   * // 5 V fixed node, 220 ohm to an LED (1.9 V, 8 ohm) to ground: about 13.6 mA
   * const s = new DcSolver({nodeCount: 2, fixed: Float64Array.from([5, NaN]), resistors: [{a: 0, b: 1, g: 1 / 220}], sources: [], diodes: [{a: 1, k: GROUND, g: 1 / 8, vf: 1.9}]});
   * s.solve(); s.diodeCurrent[0]; // 0.0136...
   */
  solve() {
    this.converged = false;
    for (let round = 1; round <= MAX_DIODE_ITERATIONS && !this.converged; round++) {
      this.iterations = round;
      this.solveLinearPart();
      this.converged = this.updateDiodes(round);
    }
    this.diodes.forEach((d, n) => {
      this.diodeCurrent[n] = this.diodeOn[n] ? d.g * (this.voltage(d.a) - this.voltage(d.k) - d.vf) : 0;
    });
  }

  /**
   * Command. Compares each diode's state with the solution; flips violators. Returns true when none needed a flip.
   * Early rounds flip all violators at once; later rounds flip only the worst one (this breaks cycles).
   *
   * @param {number} round - iteration number, starting at 1
   * @returns {boolean}
   */
  updateDiodes(round) {
    const worstOnly = round > FLIP_ALL_ITERATIONS;
    let worst = -1, worstSize = 0, flips = 0;
    this.diodes.forEach((d, n) => {
      const volts = this.voltage(d.a) - this.voltage(d.k) - d.vf;
      const violation = this.diodeOn[n] ? (volts < -DIODE_AMP_TOLERANCE / d.g ? -volts : 0) : (volts > DIODE_VOLT_TOLERANCE ? volts : 0);
      if (violation === 0) return;
      flips++;
      if (worstOnly) { if (violation > worstSize) { worstSize = violation; worst = n; } } else this.diodeOn[n] ^= 1;
    });
    if (worstOnly && worst >= 0) this.diodeOn[worst] ^= 1;
    return flips === 0;
  }
}

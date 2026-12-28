/**
 * Interval-arithmetic compilation of scalar ASTs, for the implicit plotter and the explicit plotter's guards.
 *
 * compileInterval(node, params, env) returns (...bounds) => {lo, hi, def, some, cont}, called with two numbers (lo, hi)
 * per parameter. For every point of the box where the expression is defined, its value lies in [lo, hi] (soundness).
 *   def  - defined (a finite number) on the whole box
 *   some - possibly defined somewhere in the box (false only when it is certainly undefined everywhere)
 *   cont - continuous on the box (false when a jump or pole may lie inside)
 * Anything that cannot be bounded (integrals or derivatives over the box, list operations) gives the whole real line
 * with cont false: correct, just loose. Subtrees that do not depend on the parameters are compiled with compile.js and
 * read the shared scope at call time, like the scalar functions.
 */
import * as B from './builtins.js';
import {lower, freeVars} from './engine/lower.js';
import {kindOf} from './engine/kinds.js';
import {compileLowered, scopeKinds} from './compile.js';
import {CONSTANTS, literalOddFraction} from './evaluate.js';

const TWO_PI = 2 * Math.PI;
const HALF_PI = Math.PI / 2;
const TRUE = 1, FALSE = 0, UNDECIDED = 2;

/**
 * Pure function. An interval value.
 *
 * @param {number} lo
 * @param {number} hi
 * @param {boolean} [def]
 * @param {boolean} [some]
 * @param {boolean} [cont]
 * @returns {{lo: number, hi: number, def: boolean, some: boolean, cont: boolean}}
 * @example interval(1, 2) // {lo: 1, hi: 2, def: true, some: true, cont: true}
 */
export function interval(lo, hi, def = true, some = true, cont = true) {
  // NaN bounds come from Inf - Inf style corners; widening to the infinite bound is always sound.
  return {lo: Number.isNaN(lo) ? -Infinity : lo, hi: Number.isNaN(hi) ? Infinity : hi, def, some, cont};
}

/** Certainly undefined everywhere. */
export const EMPTY = Object.freeze({lo: NaN, hi: NaN, def: false, some: false, cont: true});
/** Unknown: any real value, possibly undefined, possibly discontinuous. */
export const WHOLE = Object.freeze({lo: -Infinity, hi: Infinity, def: false, some: true, cont: false});

/**
 * Pure function. The exact interval of a number (undefined when it is NaN or infinite, like a plotted point).
 *
 * @param {*} v
 * @returns {object}
 * @example pointInterval(3) // {lo: 3, hi: 3, def: true, some: true, cont: true}
 * @example pointInterval(NaN).some // false
 */
export function pointInterval(v) {
  return typeof v === 'number' && Number.isFinite(v) ? interval(v, v) : EMPTY;
}

/**
 * Pure function. Product that treats 0 × ±∞ as 0 (the limit of finite products inside a bounded box).
 *
 * @param {number} a
 * @param {number} b
 * @returns {number}
 * @example mulBound(0, Infinity) // 0
 */
const mulBound = (a, b) => (a === 0 || b === 0 ? 0 : a * b);

/**
 * Pure function. Combines the flags of operands into a result interval.
 *
 * @param {object[]} parts - operand intervals
 * @param {number} lo
 * @param {number} hi
 * @param {boolean} [def] - whether the operation itself is defined on the whole box
 * @param {boolean} [cont] - whether the operation itself is continuous on the box
 * @returns {object}
 * @example withFlags([interval(0, 1)], 2, 3).def // true
 */
function withFlags(parts, lo, hi, def = true, cont = true) {
  let d = def, c = cont;
  for (const p of parts) { d = d && p.def; c = c && p.cont; }
  return interval(lo, hi, d, true, c);
}

// ---------------------------------------------------------------------------------------------------------------------
// Arithmetic

/**
 * Pure function. Interval sum.
 *
 * @param {object} a
 * @param {object} b
 * @returns {object}
 * @example addI(interval(1, 2), interval(10, 20)) // [11, 22]
 */
export function addI(a, b) {
  if (!a.some || !b.some) return EMPTY;
  return withFlags([a, b], a.lo + b.lo, a.hi + b.hi);
}

/**
 * Pure function. Interval difference.
 *
 * @param {object} a
 * @param {object} b
 * @returns {object}
 * @example subI(interval(1, 2), interval(10, 20)) // [-19, -8]
 */
export function subI(a, b) {
  if (!a.some || !b.some) return EMPTY;
  return withFlags([a, b], a.lo - b.hi, a.hi - b.lo);
}

/**
 * Pure function. Interval negation.
 *
 * @param {object} a
 * @returns {object}
 * @example negI(interval(1, 2)) // [-2, -1]
 */
export function negI(a) {
  if (!a.some) return EMPTY;
  return {...a, lo: -a.hi, hi: -a.lo};
}

/**
 * Pure function. Interval product.
 *
 * @param {object} a
 * @param {object} b
 * @returns {object}
 * @example mulI(interval(-1, 2), interval(3, 4)) // [-4, 8]
 */
export function mulI(a, b) {
  if (!a.some || !b.some) return EMPTY;
  if (a.lo === a.hi && b.lo === b.hi) return withFlags([a, b], a.lo * b.lo, a.lo * b.lo);
  const c = [mulBound(a.lo, b.lo), mulBound(a.lo, b.hi), mulBound(a.hi, b.lo), mulBound(a.hi, b.hi)];
  return withFlags([a, b], Math.min(...c), Math.max(...c));
}

/**
 * Pure function. Interval reciprocal 1/a: a pole inside (or on the edge of) the box makes it unbounded and
 * discontinuous; exactly 0 is undefined.
 *
 * @param {object} a
 * @returns {object}
 * @example recip(interval(2, 4)) // [0.25, 0.5]
 * @example recip(interval(-1, 1)).cont // false
 */
export function recip(a) {
  if (!a.some) return EMPTY;
  if (a.lo > 0 || a.hi < 0) return withFlags([a], 1 / a.hi, 1 / a.lo);
  if (a.lo === 0 && a.hi === 0) return EMPTY;
  if (a.lo === 0) return withFlags([a], 1 / a.hi, Infinity, false, false);
  if (a.hi === 0) return withFlags([a], -Infinity, 1 / a.lo, false, false);
  return withFlags([a], -Infinity, Infinity, false, false);
}

/**
 * Pure function. Interval quotient.
 *
 * @param {object} a
 * @param {object} b
 * @returns {object}
 * @example divI(interval(1, 2), interval(4, 8)) // [0.125, 0.5]
 */
export function divI(a, b) {
  if (!a.some || !b.some) return EMPTY;
  if (a.lo === a.hi && b.lo === b.hi) return pointResult([a, b], a.lo / b.lo);
  return mulI(a, recip(b));
}

/**
 * Pure function. The interval of an exact value computed from point operands (undefined if not finite).
 *
 * @param {object[]} parts
 * @param {number} v
 * @returns {object}
 * @example pointResult([interval(1, 1)], 2) // [2, 2]
 */
function pointResult(parts, v) {
  if (!Number.isFinite(v)) return EMPTY;
  return withFlags(parts, v, v);
}

/**
 * Pure function. A monotone function on an interval clipped to its domain [dlo, dhi] (open ends excluded).
 *
 * @param {object} a
 * @param {(x: number) => number} f
 * @param {boolean} increasing
 * @param {number} [dlo]
 * @param {number} [dhi]
 * @param {boolean} [openLo]
 * @param {boolean} [openHi]
 * @returns {object}
 * @example monotone(interval(-1, 4), Math.sqrt, true, 0, Infinity) // [0, 2], def false
 */
export function monotone(a, f, increasing, dlo = -Infinity, dhi = Infinity, openLo = false, openHi = false) {
  if (!a.some) return EMPTY;
  const lo = Math.max(a.lo, dlo), hi = Math.min(a.hi, dhi);
  if (lo > hi || (lo === hi && ((openLo && lo === dlo) || (openHi && hi === dhi)))) return EMPTY;
  const inside = (openLo ? a.lo > dlo : a.lo >= dlo) && (openHi ? a.hi < dhi : a.hi <= dhi);
  const fl = f(lo), fh = f(hi);
  return withFlags([a], increasing ? fl : fh, increasing ? fh : fl, inside);
}

/**
 * Pure function. a^n for an integer constant n.
 *
 * @param {object} a
 * @param {number} n
 * @returns {object}
 * @example powInt(interval(-2, 3), 2) // [0, 9]
 * @example powInt(interval(-2, 3), 3) // [-8, 27]
 */
export function powInt(a, n) {
  if (!a.some) return EMPTY;
  if (n === 0) return withFlags([a], 1, 1);
  if (n < 0) return recip(powInt(a, -n));
  const pl = Math.pow(a.lo, n), ph = Math.pow(a.hi, n);
  if (n % 2 === 1) return withFlags([a], pl, ph);
  if (a.lo >= 0) return withFlags([a], pl, ph);
  if (a.hi <= 0) return withFlags([a], ph, pl);
  return withFlags([a], 0, Math.max(pl, ph));
}

/**
 * Pure function. a^(p/q) with a reduced fraction whose denominator q is odd (real odd roots of negative bases).
 *
 * @param {object} a
 * @param {number} p
 * @param {number} q
 * @returns {object}
 * @example rationalPowerI(interval(-8, 27), 1, 3) // [-2, 3]
 * @example rationalPowerI(interval(-8, 1), 2, 3) // [0, 4]
 */
export function rationalPowerI(a, p, q) {
  if (!a.some) return EMPTY;
  const f = x => B.rationalPower(x, p, q);
  if (p % 2 === 0) {
    const m = absI(a);
    if (p > 0) return withFlags([m], f(m.lo), f(m.hi));
    return recip(rationalPowerI(a, -p, q));
  }
  if (p > 0) return withFlags([a], f(a.lo), f(a.hi));
  return recip(rationalPowerI(a, -p, q));
}

/**
 * Pure function. a^e for a constant real, non-integer e (defined for a >= 0, or a > 0 when e < 0).
 *
 * @param {object} a
 * @param {number} e
 * @returns {object}
 * @example powReal(interval(-1, 4), 0.5) // [0, 2], def false
 */
export function powReal(a, e) {
  if (e > 0) return monotone(a, x => Math.pow(x, e), true, 0, Infinity);
  return monotone(a, x => Math.pow(x, e), false, 0, Infinity, true);
}

/**
 * Pure function. Whether a closed interval contains an integer.
 *
 * @param {number} lo
 * @param {number} hi
 * @returns {boolean}
 * @example containsInteger(1.2, 1.8) // false
 */
const containsInteger = (lo, hi) => Math.ceil(lo) <= hi;

/**
 * Pure function. a^b for intervals (Math.pow semantics: negative bases only at integer exponents).
 *
 * @param {object} a
 * @param {object} b
 * @returns {object}
 * @example powI(interval(2, 2), interval(1, 3)) // [2, 8]
 * @example powI(interval(-2, 3), interval(2, 2)) // [0, 9]
 */
export function powI(a, b) {
  if (!a.some || !b.some) return EMPTY;
  if (b.lo === b.hi) {
    const e = b.lo;
    const out = Number.isInteger(e) ? powInt(a, e) : powReal(a, e);
    return out.some ? {...out, def: out.def && b.def, cont: out.cont && b.cont} : out;
  }
  if (a.lo < 0 && containsInteger(b.lo, b.hi)) return WHOLE;
  if (a.hi < 0) return EMPTY;
  const lo = Math.max(a.lo, 0);
  const corners = [Math.pow(lo, b.lo), Math.pow(lo, b.hi), Math.pow(a.hi, b.lo), Math.pow(a.hi, b.hi)];
  // 0^e is a pole for e < 0 and a jump at e = 0 (0^0 = 1, but 0^(0+) = 0).
  const pole = lo === 0 && b.lo <= 0;
  const def = a.lo > 0 || (a.lo === 0 && b.lo > 0);
  return withFlags([a, b], Math.min(...corners), Math.max(...corners), def, !pole);
}

/**
 * Pure function. |a|.
 *
 * @param {object} a
 * @returns {object}
 * @example absI(interval(-3, 2)) // [0, 3]
 */
export function absI(a) {
  if (!a.some) return EMPTY;
  if (a.lo >= 0) return a;
  if (a.hi <= 0) return negI(a);
  return withFlags([a], 0, Math.max(-a.lo, a.hi));
}

// ---------------------------------------------------------------------------------------------------------------------
// Trigonometry

/**
 * Pure function. Whether [lo, hi] contains phase + k·period for some integer k.
 *
 * @param {number} lo
 * @param {number} hi
 * @param {number} phase
 * @param {number} period
 * @returns {boolean}
 * @example containsPeriodic(1, 2, Math.PI / 2, 2 * Math.PI) // true
 */
const containsPeriodic = (lo, hi, phase, period) => phase + period * Math.ceil((lo - phase) / period) <= hi;

/**
 * Pure function. A 2π-periodic function with peak 1 at `peak` and trough -1 at peak + π, monotone in between
 * (sin, cos).
 *
 * @param {object} a
 * @param {(x: number) => number} f
 * @param {number} peak
 * @returns {object}
 * @example periodic(interval(0, Math.PI), Math.sin, Math.PI / 2) // [0, 1]
 */
function periodic(a, f, peak) {
  if (!a.some) return EMPTY;
  if (!Number.isFinite(a.lo) || !Number.isFinite(a.hi) || a.hi - a.lo >= TWO_PI) return withFlags([a], -1, 1);
  const fl = f(a.lo), fh = f(a.hi);
  const hi = containsPeriodic(a.lo, a.hi, peak, TWO_PI) ? 1 : Math.max(fl, fh);
  const lo = containsPeriodic(a.lo, a.hi, peak + Math.PI, TWO_PI) ? -1 : Math.min(fl, fh);
  return withFlags([a], lo, hi);
}

/**
 * Pure function. A π-periodic function increasing between poles at `pole` + kπ (tan; cot is decreasing).
 *
 * @param {object} a
 * @param {(x: number) => number} f
 * @param {number} pole
 * @param {boolean} increasing
 * @returns {object}
 * @example poles(interval(0, 1), Math.tan, Math.PI / 2, true) // [0, 1.557...]
 */
function poles(a, f, pole, increasing) {
  if (!a.some) return EMPTY;
  if (!Number.isFinite(a.lo) || !Number.isFinite(a.hi) || a.hi - a.lo >= Math.PI) return WHOLE;
  if (containsPeriodic(a.lo, a.hi, pole, Math.PI)) return WHOLE;
  const lo = increasing ? f(a.lo) : f(a.hi), hi = increasing ? f(a.hi) : f(a.lo);
  // Rounding can hide a pole right at an end point; the values then come out of order.
  if (!(lo <= hi)) return WHOLE;
  return withFlags([a], lo, hi);
}

const ONE = interval(1, 1);

/**
 * Pure function. Interval atan2(y, x).
 *
 * @param {object} y
 * @param {object} x
 * @returns {object}
 * @example atan2I(interval(1, 1), interval(1, 1)) // [π/4, π/4]
 */
function atan2I(y, x) {
  if (!y.some || !x.some) return EMPTY;
  if (x.lo > 0) return monotone(divI(y, x), Math.atan, true);
  if (x.lo === x.hi && y.lo === y.hi) return pointResult([x, y], Math.atan2(y.lo, x.lo));
  return withFlags([x, y], -Math.PI, Math.PI, true, false);
}

/**
 * Pure function. A piecewise-constant step function (floor, ceil, round): jumps unless both ends give the same value.
 *
 * @param {object} a
 * @param {(x: number) => number} f - non-decreasing step function
 * @returns {object}
 * @example step(interval(1.2, 1.8), Math.floor) // [1, 1], cont true
 * @example step(interval(1.2, 2.5), Math.floor).cont // false
 */
function step(a, f) {
  if (!a.some) return EMPTY;
  const lo = f(a.lo), hi = f(a.hi);
  return withFlags([a], lo, hi, true, lo === hi);
}

/**
 * Pure function. Interval sign(a).
 *
 * @param {object} a
 * @returns {object}
 * @example signI(interval(2, 3)) // [1, 1]
 */
function signI(a) {
  if (!a.some) return EMPTY;
  const lo = Math.sign(a.lo), hi = Math.sign(a.hi);
  return withFlags([a], lo, hi, true, lo === hi);
}

/**
 * Pure function. Interval mod(a, b) (sign of the divisor).
 *
 * @param {object} a
 * @param {object} b
 * @returns {object}
 * @example modI(interval(1, 2), interval(3, 3)) // [1, 2]
 * @example modI(interval(2, 4), interval(3, 3)).cont // false
 */
function modI(a, b) {
  if (!a.some || !b.some) return EMPTY;
  if (b.lo === b.hi) {
    const d = b.lo;
    if (d === 0) return EMPTY;
    const q = Math.floor(a.lo / d);
    if (Math.floor(a.hi / d) === q) {
      const lo = a.lo - d * q, hi = a.hi - d * q;
      return withFlags([a, b], Math.min(lo, hi), Math.max(lo, hi));
    }
    return withFlags([a, b], Math.min(0, d), Math.max(0, d), true, false);
  }
  const m = Math.max(Math.abs(b.lo), Math.abs(b.hi));
  return withFlags([a, b], b.lo > 0 ? 0 : -m, b.hi < 0 ? 0 : m, b.lo > 0 || b.hi < 0, false);
}

/**
 * Pure function. Componentwise min or max of intervals.
 *
 * @param {object[]} xs
 * @param {Function} pick - Math.min or Math.max
 * @returns {object}
 * @example extreme([interval(0, 5), interval(2, 3)], Math.min) // [0, 3]
 */
function extreme(xs, pick) {
  if (!xs.length || xs.some(x => !x.some)) return EMPTY;
  return withFlags(xs, pick(...xs.map(x => x.lo)), pick(...xs.map(x => x.hi)));
}

/**
 * Pure function. Evaluates a scalar function exactly when every argument is a point interval, else WHOLE.
 *
 * @param {Function} f
 * @param {object[]} xs
 * @returns {object}
 * @example pointwiseOrWhole(Math.max, [interval(1, 1), interval(2, 2)]) // [2, 2]
 */
function pointwiseOrWhole(f, xs) {
  if (xs.some(x => !x.some)) return EMPTY;
  if (xs.every(x => x.lo === x.hi)) return pointResult(xs, f(...xs.map(x => x.lo)));
  return WHOLE;
}

const F = B.scalarFunctions(false);

/** Interval implementations of built-ins, taking interval arguments. Missing names fall back to pointwiseOrWhole. */
const FUNCTIONS = {
  sin: a => periodic(a, Math.sin, HALF_PI),
  cos: a => periodic(a, Math.cos, 0),
  tan: a => poles(a, Math.tan, HALF_PI, true),
  cot: a => poles(a, F.cot, 0, false),
  sec: a => recip(periodic(a, Math.cos, 0)),
  csc: a => recip(periodic(a, Math.sin, HALF_PI)),
  arcsin: a => monotone(a, Math.asin, true, -1, 1),
  arccos: a => monotone(a, Math.acos, false, -1, 1),
  arctan: (y, x) => (x ? atan2I(y, x) : monotone(y, Math.atan, true)),
  atan2: atan2I,
  arccot: a => monotone(a, F.arccot, false),
  arcsec: a => monotone(recip(a), Math.acos, false, -1, 1),
  arccsc: a => monotone(recip(a), Math.asin, true, -1, 1),
  sinh: a => monotone(a, Math.sinh, true),
  cosh: a => monotone(absI(a), Math.cosh, true),
  tanh: a => monotone(a, Math.tanh, true),
  coth: a => recip(monotone(a, Math.tanh, true)),
  sech: a => recip(monotone(absI(a), Math.cosh, true)),
  csch: a => recip(monotone(a, Math.sinh, true)),
  arcsinh: a => monotone(a, Math.asinh, true),
  arccosh: a => monotone(a, Math.acosh, true, 1, Infinity),
  arctanh: a => monotone(a, Math.atanh, true, -1, 1, true, true),
  ln: a => monotone(a, Math.log, true, 0, Infinity, true),
  log: a => monotone(a, Math.log10, true, 0, Infinity, true),
  exp: a => monotone(a, Math.exp, true),
  sqrt: a => monotone(a, Math.sqrt, true, 0, Infinity),
  cbrt: a => monotone(a, Math.cbrt, true),
  nthroot: (a, n) => {
    if (!n.some) return EMPTY;
    if (n.lo !== n.hi) return pointwiseOrWhole(F.nthroot, [a, n]);
    const k = n.lo;
    if (Number.isInteger(k) && k % 2 !== 0) return k > 0 ? rationalPowerI(a, 1, k) : recip(rationalPowerI(a, 1, -k));
    return k === 0 ? EMPTY : powReal(a, 1 / k);
  },
  abs: absI,
  sign: signI,
  floor: a => step(a, Math.floor),
  ceil: a => step(a, Math.ceil),
  round: (a, d) => (d ? pointwiseOrWhole(F.round, [a, d]) : step(a, B.round)),
  mod: modI,
  frac: a => modI(a, ONE),
  min: (...xs) => extreme(xs, Math.min),
  max: (...xs) => extreme(xs, Math.max),
  hypot: (...xs) => monotone(xs.map(x => powInt(x, 2)).reduce(addI), Math.sqrt, true, 0, Infinity),
};

// ---------------------------------------------------------------------------------------------------------------------
// Conditions (three-valued: TRUE on the whole box, FALSE on the whole box, or UNDECIDED)

/**
 * Pure function. Three-valued comparison of two intervals. NaN compares false, so a partly undefined side can never be
 * TRUE on the whole box.
 *
 * @param {string} op
 * @param {object} a
 * @param {object} b
 * @returns {number} TRUE (1), FALSE (0) or UNDECIDED (2)
 * @example compareI('<', interval(0, 1), interval(2, 3)) // 1
 */
export function compareI(op, a, b) {
  if (!a.some || !b.some) return FALSE;
  let out;
  switch (op) {
    case '<': out = a.hi < b.lo ? TRUE : a.lo >= b.hi ? FALSE : UNDECIDED; break;
    case '<=': out = a.hi <= b.lo ? TRUE : a.lo > b.hi ? FALSE : UNDECIDED; break;
    case '>': out = a.lo > b.hi ? TRUE : a.hi <= b.lo ? FALSE : UNDECIDED; break;
    case '>=': out = a.lo >= b.hi ? TRUE : a.hi < b.lo ? FALSE : UNDECIDED; break;
    case '=': out = a.lo === a.hi && b.lo === b.hi && a.lo === b.lo ? TRUE
      : a.hi < b.lo || b.hi < a.lo ? FALSE : UNDECIDED; break;
    default: throw new Error(`Unknown comparison ${op}`);
  }
  return out === TRUE && !(a.def && b.def) ? UNDECIDED : out;
}

/**
 * Pure function. Three-valued and.
 *
 * @param {number[]} values
 * @returns {number}
 * @example andI([1, 2]) // 2
 */
function andI(values) {
  if (values.includes(FALSE)) return FALSE;
  return values.every(v => v === TRUE) ? TRUE : UNDECIDED;
}

/**
 * Pure function. Hull of two intervals (either may be EMPTY); null means nothing yet.
 *
 * @param {object|null} acc
 * @param {object} v
 * @returns {object}
 * @example union(interval(0, 1), interval(3, 4)) // [0, 4]
 */
function union(acc, v) {
  if (!acc) return v;
  if (!v.some) return {...acc, def: false};
  if (!acc.some) return {...v, def: false};
  return interval(Math.min(acc.lo, v.lo), Math.max(acc.hi, v.hi), acc.def && v.def, true, acc.cont && v.cont);
}

// ---------------------------------------------------------------------------------------------------------------------
// Compilation

/**
 * Near-pure function (the result reads the shared mutable scope at call time). Compiles a lowered scalar tree into an
 * interval function.
 *
 * @param {object} lowered - tree from engine/lower.js
 * @param {string[]} params
 * @param {object} scope - shared mutable values
 * @param {(name: string) => string|undefined} [lookup] - kinds of scope variables
 * @returns {(...bounds: number[]) => object}
 * @example compileIntervalLowered(bin('*', sym('x'), sym('x')), ['x'], {})(-1, 2) // [-2, 4]  (x·x is not x^2)
 */
export function compileIntervalLowered(lowered, params, scope, lookup = scopeKinds(scope)) {
  const kind = kindOf(lowered, name => (params.includes(name) ? 'number' : lookup(name)));
  if (kind !== 'number') throw new B.MathError(`Expected a number but got a ${kind}`);
  let slotCount = params.length;

  const constant = n => {
    if (n.type === 'num') { const v = pointInterval(n.value); return () => v; }
    if (n.type === 'sym' && Object.hasOwn(CONSTANTS, n.name)) { const v = pointInterval(CONSTANTS[n.name]); return () => v; }
    if (n.type === 'sym') return () => pointInterval(scope[n.name]);
    const {fn, kind: k} = compileLowered(n, [], scope, lookup);
    if (k !== 'number') return () => WHOLE;
    return () => pointInterval(fn());
  };

  const gen = (n, slots) => {
    const free = freeVars(n);
    let dependent = false;
    for (const name of free) if (slots.has(name)) { dependent = true; break; }
    if (!dependent) return constant(n);
    const child = c => gen(c, slots);
    switch (n.type) {
      case 'sym': { const k = slots.get(n.name); return ctx => ctx[k]; }
      case 'neg': { const a = child(n.arg); return ctx => negI(a(ctx)); }
      case 'bin': {
        const a = child(n.left);
        const fraction = n.op === '^' && literalOddFraction(n.right);
        if (fraction) return ctx => rationalPowerI(a(ctx), fraction.p, fraction.q);
        const b = child(n.right);
        const op = {'+': addI, '-': subI, '*': mulI, '/': divI, '^': powI}[n.op];
        return ctx => op(a(ctx), b(ctx));
      }
      case 'call': {
        const args = n.args.map(child);
        const f = FUNCTIONS[n.name];
        if (f) return ctx => f(...args.map(a => a(ctx)));
        const scalar = F[n.name];
        if (!scalar || B.AGGREGATE_NAMES.has(n.name) && n.name !== 'min' && n.name !== 'max') return () => WHOLE;
        return ctx => pointwiseOrWhole(scalar, args.map(a => a(ctx)));
      }
      case 'factorial': { const a = child(n.arg); return ctx => pointwiseOrWhole(B.factorial, [a(ctx)]); }
      case 'sum': case 'prod': {
        if ([n.lower, n.upper].some(c => [...freeVars(c)].some(v => slots.has(v)))) return () => WHOLE;
        const lo = child(n.lower), hi = child(n.upper);
        const slot = slotCount++;
        const body = gen(n.body, new Map([...slots, [n.var, slot]]));
        const combine = n.type === 'sum' ? addI : mulI;
        return ctx => {
          const l = lo(ctx), h = hi(ctx);
          if (!l.some || !h.some) return EMPTY;
          let acc = interval(n.type === 'sum' ? 0 : 1, n.type === 'sum' ? 0 : 1);
          for (let k = Math.round(l.lo), end = Math.round(h.lo); k <= end; k++) {
            ctx[slot] = interval(k, k);
            acc = combine(acc, body(ctx));
          }
          return acc;
        };
      }
      case 'piecewise': {
        const cases = n.cases.map(c => ({cond: genCond(c.cond, slots), value: child(c.value)}));
        const otherwise = n.otherwise && child(n.otherwise);
        return ctx => {
          let acc = null, undecided = false;
          for (const c of cases) {
            const truth = c.cond(ctx);
            if (truth === FALSE) continue;
            acc = union(acc, c.value(ctx));
            if (truth === TRUE) return undecided ? {...acc, cont: false} : acc;
            undecided = true;
          }
          acc = union(acc, otherwise ? otherwise(ctx) : EMPTY);
          return undecided && acc.some ? {...acc, cont: false} : acc;
        };
      }
      default: return () => WHOLE;
    }
  };

  const genCond = (n, slots) => {
    if (n.type === 'and') {
      const parts = n.args.map(a => genCond(a, slots));
      return ctx => andI(parts.map(p => p(ctx)));
    }
    if (n.type === 'cmp') {
      const args = n.args.map(a => gen(a, slots));
      return ctx => {
        const vs = args.map(a => a(ctx));
        return andI(n.ops.map((op, i) => compareI(op, vs[i], vs[i + 1])));
      };
    }
    throw new B.MathError('A condition must be a comparison');
  };

  const root = gen(lowered, new Map(params.map((p, i) => [p, i])));
  const count = params.length;
  return (...bounds) => {
    const ctx = new Array(slotCount);
    for (let i = 0; i < count; i++) ctx[i] = interval(bounds[2 * i], bounds[2 * i + 1]);
    return root(ctx);
  };
}


/**
 * Near-pure function (reads the shared mutable scope at call time). Compiles a scalar AST into an interval function
 * taking (lo, hi) per parameter.
 *
 * @param {object} node - parsed AST
 * @param {string[]} params
 * @param {{scope?: object, functions?: object, degrees?: boolean}} [env]
 * @returns {(...bounds: number[]) => {lo: number, hi: number, def: boolean, some: boolean, cont: boolean}}
 * @example compileInterval(call('sin', [sym('x')]), ['x'])(0, Math.PI) // {lo: 0, hi: 1, def: true, some: true, cont: true}
 * @example compileInterval(bin('/', num(1), sym('x')), ['x'])(-1, 1).cont // false
 */
export function compileInterval(node, params, env = {}) {
  return compileIntervalLowered(lower(node, env), params, env.scope ?? {});
}

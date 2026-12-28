/**
 * Runtime values and built-in functions shared by the evaluator (evaluate.js), the compiler (compile.js) and the
 * document engine (engine.js).
 *
 * Value kinds: number, Point (a 2-D point, distinct from a 2-element list), list (a JS array of numbers or of Points),
 * boolean (conditions only) and Polygon (only as the top-level value of a polygon(...) row).
 * Desmos semantics: lists broadcast elementwise (pairwise to the shorter length), points do arithmetic componentwise,
 * undefined results are NaN. A type error (multiplying two points, nesting lists) throws MathError, which the engine
 * reports to the user as the row's error.
 */
import gamma from '@stdlib/math-base-special-gamma';
import {total, mean, median, variance, stdev} from './numeric.js';

/** Degrees per radian, for the degrees setting. */
const DEG = Math.PI / 180;

/**
 * Largest list a range may create. A hard technical limit: a 1e7-element list is ~80 MB of numbers and every analyze
 * rebuilds it, so larger ranges exhaust memory or freeze the page.
 */
export const MAX_LIST_LENGTH = 1e7;

/** Relative tolerance for range end points, so [0, 0.1, ..., 1] includes 1 despite floating-point drift. */
const RANGE_TOLERANCE = 1e-9;

/** A user-facing math error (type errors, wrong argument counts). The engine shows its message on the row. */
export class MathError extends Error {
  /**
   * Pure function. Creates the error.
   *
   * @param {string} message
   * @example new MathError('Cannot multiply two points').message // 'Cannot multiply two points'
   */
  constructor(message) {
    super(message);
    this.name = 'MathError';
  }
}

/** A 2-D point value (a, b). */
export class Point {
  /**
   * Pure function. Creates a point.
   *
   * @param {number} x
   * @param {number} y
   * @example new Point(1, 2).y // 2
   */
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }
}

/** A polygon value: the result of polygon(...). */
export class Polygon {
  /**
   * Pure function. Creates a polygon from its vertices.
   *
   * @param {Point[]} points
   * @example new Polygon([new Point(0, 0), new Point(1, 0), new Point(0, 1)]).points.length // 3
   */
  constructor(points) {
    this.points = points;
  }
}

/**
 * Pure function. The kind of a runtime value.
 *
 * @param {*} value
 * @returns {'number'|'point'|'list'|'pointlist'|'bool'|'boollist'|'polygon'}
 * @example kindOfValue(3) // 'number'
 * @example kindOfValue([new Point(1, 2)]) // 'pointlist'
 * @example kindOfValue([]) // 'list'
 */
export function kindOfValue(value) {
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'bool';
  if (value instanceof Point) return 'point';
  if (value instanceof Polygon) return 'polygon';
  if (Array.isArray(value)) {
    if (value.length && value[0] instanceof Point) return 'pointlist';
    if (value.length && typeof value[0] === 'boolean') return 'boollist';
    return 'list';
  }
  throw new Error(`Not a math value: ${value}`);
}

// ---------------------------------------------------------------------------------------------------------------------
// Scalar functions

/**
 * Pure function. Desmos rounding: half away from zero, optionally to `digits` decimals.
 *
 * @param {number} x
 * @param {number} [digits]
 * @returns {number}
 * @example round(-2.5) // -3
 * @example round(3.14159, 2) // 3.14
 */
export function round(x, digits = 0) {
  const scale = 10 ** Math.round(digits);
  return Math.sign(x) * Math.round(Math.abs(x) * scale) / scale;
}

/**
 * Pure function. Desmos mod: the result has the sign of the divisor.
 *
 * @param {number} a
 * @param {number} b
 * @returns {number}
 * @example mod(-1, 3) // 2
 * @example mod(7, 3) // 1
 */
export function mod(a, b) {
  return a - b * Math.floor(a / b);
}

/**
 * Pure function. Factorial for any real x (via the gamma function); NaN at negative integers.
 *
 * @param {number} x
 * @returns {number}
 * @example factorial(5) // 120
 * @example factorial(0.5) // 0.886226925452758
 */
export function factorial(x) {
  return gamma(x + 1);
}

/**
 * Pure function. Binomial coefficient; exact for integers (0 when k is out of range), gamma-based otherwise.
 *
 * @param {number} n
 * @param {number} k
 * @returns {number}
 * @example nCr(5, 2) // 10
 * @example nCr(3, 5) // 0
 */
export function nCr(n, k) {
  if (Number.isInteger(n) && Number.isInteger(k)) {
    if (k < 0 || (n >= 0 && k > n)) return 0;
    let out = 1;
    for (let i = 1; i <= k; i++) out = out * (n - k + i) / i;
    return Math.round(out) === out || !Number.isFinite(out) ? out : Math.round(out);
  }
  return gamma(n + 1) / (gamma(k + 1) * gamma(n - k + 1));
}

/**
 * Pure function. Number of k-permutations of n.
 *
 * @param {number} n
 * @param {number} k
 * @returns {number}
 * @example nPr(5, 2) // 20
 */
export function nPr(n, k) {
  if (Number.isInteger(n) && Number.isInteger(k)) {
    if (k < 0 || (n >= 0 && k > n)) return 0;
    let out = 1;
    for (let i = 0; i < k; i++) out *= n - i;
    return out;
  }
  return gamma(n + 1) / gamma(n - k + 1);
}

/**
 * Pure function. Greatest common divisor of integers (NaN for non-integers).
 *
 * @param {...number} xs
 * @returns {number}
 * @example gcd(12, 18) // 6
 * @example gcd(12, 18, 8) // 2
 */
export function gcd(...xs) {
  if (!xs.length || !xs.every(Number.isInteger)) return NaN;
  const pair = (a, b) => (b === 0 ? a : pair(b, a % b));
  return xs.map(Math.abs).reduce(pair);
}

/**
 * Pure function. Least common multiple of integers (NaN for non-integers).
 *
 * @param {...number} xs
 * @returns {number}
 * @example lcm(4, 6) // 12
 */
export function lcm(...xs) {
  if (!xs.length || !xs.every(Number.isInteger)) return NaN;
  return xs.map(Math.abs).reduce((a, b) => (a === 0 || b === 0 ? 0 : a / gcd(a, b) * b));
}

/**
 * Pure function. x^(p/q) with real odd roots of negative bases, as Desmos does for literal fraction exponents.
 *
 * @param {number} x
 * @param {number} p - integer numerator
 * @param {number} q - integer denominator
 * @returns {number}
 * @example rationalPower(-8, 1, 3) // -2
 * @example rationalPower(-8, 2, 3) // 4
 * @example rationalPower(-4, 1, 2) // NaN
 */
export function rationalPower(x, p, q) {
  if (x >= 0 || q % 2 === 0) return Math.pow(x, p / q);
  const magnitude = Math.pow(-x, p / q);
  return p % 2 === 0 ? magnitude : -magnitude;
}

/**
 * Pure function. The n-th root with real odd roots of negative numbers.
 *
 * @param {number} x
 * @param {number} n
 * @returns {number}
 * @example nthroot(-27, 3) // -3
 * @example nthroot(16, 4) // 2
 */
export function nthroot(x, n) {
  return Number.isInteger(n) ? rationalPower(x, 1, n) : Math.pow(x, 1 / n);
}

/** Radian-mode implementations of every scalar built-in (numbers in, number out). */
const RADIAN_FUNCTIONS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  cot: x => 1 / Math.tan(x), sec: x => 1 / Math.cos(x), csc: x => 1 / Math.sin(x),
  arcsin: Math.asin, arccos: Math.acos,
  arctan: (y, x) => (x === undefined ? Math.atan(y) : Math.atan2(y, x)),
  arccot: x => Math.PI / 2 - Math.atan(x), arcsec: x => Math.acos(1 / x), arccsc: x => Math.asin(1 / x),
  atan2: Math.atan2,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  coth: x => 1 / Math.tanh(x), sech: x => 1 / Math.cosh(x), csch: x => 1 / Math.sinh(x),
  arcsinh: Math.asinh, arccosh: Math.acosh, arctanh: Math.atanh,
  ln: Math.log, log: Math.log10, exp: Math.exp, sqrt: Math.sqrt, cbrt: Math.cbrt, nthroot,
  abs: Math.abs, sign: Math.sign, floor: Math.floor, ceil: Math.ceil, round, mod, frac: x => x - Math.floor(x),
  hypot: Math.hypot, gcd, lcm, nCr, nPr, factorial,
  min: (...xs) => (xs.length ? Math.min(...xs) : NaN), max: (...xs) => (xs.length ? Math.max(...xs) : NaN),
};

/** Names whose argument is an angle (scaled by the degrees setting). */
export const ANGLE_INPUT_FUNCTIONS = new Set(['sin', 'cos', 'tan', 'cot', 'sec', 'csc']);
/** Names whose result is an angle (scaled by the degrees setting). */
export const ANGLE_OUTPUT_FUNCTIONS = new Set(['arcsin', 'arccos', 'arctan', 'arccot', 'arcsec', 'arccsc', 'atan2']);
/** Alternative spellings mapped to their canonical names. */
export const FUNCTION_ALIASES = {sgn: 'sign', arsinh: 'arcsinh', arcosh: 'arccosh', artanh: 'arctanh', count: 'length'};

/**
 * Pure function. Builds the degree-mode version of the scalar table.
 *
 * @returns {object}
 * @example DEGREE_FUNCTIONS.sin(90) // 1
 */
function degreeFunctions() {
  const out = {...RADIAN_FUNCTIONS};
  for (const name of ANGLE_INPUT_FUNCTIONS) out[name] = x => RADIAN_FUNCTIONS[name](x * DEG);
  for (const name of ANGLE_OUTPUT_FUNCTIONS) out[name] = (...xs) => RADIAN_FUNCTIONS[name](...xs) / DEG;
  return out;
}
const DEGREE_FUNCTIONS = degreeFunctions();

/**
 * Pure function. The scalar built-in table (name -> (...numbers) => number) for the angle setting.
 *
 * @param {boolean} degrees
 * @returns {object}
 * @example scalarFunctions(true).sin(30) // 0.49999999999999994
 * @example scalarFunctions(false).arctan(1, 1) // 0.7853981633974483
 */
export function scalarFunctions(degrees) {
  return degrees ? DEGREE_FUNCTIONS : RADIAN_FUNCTIONS;
}

/** Scalar built-in names (broadcast over lists). */
export const SCALAR_NAMES = new Set(Object.keys(RADIAN_FUNCTIONS));

// ---------------------------------------------------------------------------------------------------------------------
// Statistics and list functions

/** Functions that reduce all their arguments (numbers and lists, flattened) to one number. */
const AGGREGATES = {
  mean, median, total, variance, stdev, var: variance, length: xs => xs.length,
  // reduce rather than Math.min(...xs): spreading a long list overflows the call stack.
  min: xs => (xs.length ? xs.reduce((a, b) => Math.min(a, b)) : NaN),
  max: xs => (xs.length ? xs.reduce((a, b) => Math.max(a, b)) : NaN),
  gcd: xs => gcd(...xs), lcm: xs => lcm(...xs), hypot: xs => Math.sqrt(xs.reduce((a, b) => a + b * b, 0)),
};
/** Names of aggregate functions. */
export const AGGREGATE_NAMES = new Set(Object.keys(AGGREGATES));

/**
 * Pure function. Concatenates numbers, points and lists into one list.
 *
 * @param {...*} values
 * @returns {Array}
 * @example join([1, 2], 3, [4]) // [1, 2, 3, 4]
 */
export const join = (...values) => values.flat();

/**
 * Pure function. Sorts a list ascending, or by a parallel list of keys.
 *
 * @param {number[]} list
 * @param {number[]} [keys]
 * @returns {number[]}
 * @example sort([3, 1, 2]) // [1, 2, 3]
 * @example sort([10, 20, 30], [3, 1, 2]) // [20, 30, 10]
 */
export function sort(list, keys) {
  if (!Array.isArray(list)) throw new MathError('sort expects a list');
  const order = list.map((_, i) => i).slice(0, keys ? Math.min(list.length, keys.length) : list.length);
  const key = keys ?? list;
  if (key.some(k => typeof k !== 'number')) throw new MathError('sort keys must be numbers');
  // NaN keys go last, like Desmos.
  order.sort((a, b) => (Number.isNaN(key[a]) ? 1 : Number.isNaN(key[b]) ? -1 : key[a] - key[b]));
  return order.map(i => list[i]);
}

/**
 * Pure function. The distinct elements of a list in first-occurrence order (points compared by coordinates).
 *
 * @param {Array} list
 * @returns {Array}
 * @example unique([1, 2, 1, 3, 2]) // [1, 2, 3]
 */
export function unique(list) {
  if (!Array.isArray(list)) throw new MathError('unique expects a list');
  const seen = new Set();
  return list.filter(v => {
    const key = v instanceof Point ? `${v.x},${v.y}` : String(v);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Pure function. Builds a polygon from a list of points, two coordinate lists, or several points.
 *
 * @param {...*} args
 * @returns {Polygon}
 * @example polygon([new Point(0, 0), new Point(1, 0), new Point(0, 1)]).points.length // 3
 * @example polygon([0, 1, 0], [0, 0, 1]).points[1] // Point {x: 1, y: 0}
 */
export function polygon(...args) {
  if (args.length === 1 && Array.isArray(args[0]) && args[0].every(p => p instanceof Point)) return new Polygon(args[0]);
  if (args.length === 2 && Array.isArray(args[0]) && Array.isArray(args[1])) {
    const n = Math.min(args[0].length, args[1].length);
    return new Polygon(Array.from({length: n}, (_, i) => new Point(args[0][i], args[1][i])));
  }
  if (args.every(p => p instanceof Point)) return new Polygon(args);
  throw new MathError('polygon expects points or two lists');
}

/** Functions taking and returning lists or points (no broadcasting). */
const LIST_FUNCTIONS = {
  sort, unique, join, polygon,
  distance: (p, q) => broadcast((a, b) => {
    if (!(a instanceof Point && b instanceof Point)) throw new MathError('distance expects two points');
    return Math.hypot(a.x - b.x, a.y - b.y);
  }, [p, q]),
  midpoint: (p, q) => broadcast((a, b) => {
    if (!(a instanceof Point && b instanceof Point)) throw new MathError('midpoint expects two points');
    return new Point((a.x + b.x) / 2, (a.y + b.y) / 2);
  }, [p, q]),
};
/** Names of list functions. */
export const LIST_FUNCTION_NAMES = new Set(Object.keys(LIST_FUNCTIONS));

// ---------------------------------------------------------------------------------------------------------------------
// Generic (broadcasting) operations

/**
 * Pure function. Applies fn elementwise when any argument is a list (pairwise to the shortest list), else directly.
 *
 * @param {Function} fn
 * @param {Array} args
 * @returns {*}
 * @example broadcast((a, b) => a + b, [[1, 2, 3], 10]) // [11, 12, 13]
 * @example broadcast((a, b) => a * b, [[1, 2], [3, 4, 5]]) // [3, 8]
 */
export function broadcast(fn, args) {
  let length = -1;
  for (const a of args) if (Array.isArray(a)) length = length < 0 ? a.length : Math.min(length, a.length);
  if (length < 0) return fn(...args);
  const out = new Array(length);
  for (let i = 0; i < length; i++) out[i] = fn(...args.map(a => (Array.isArray(a) ? a[i] : a)));
  return out;
}

const NUMBER_OPS = {
  '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '^': Math.pow,
};

/**
 * Pure function. A binary operation on two non-list values (numbers or points).
 *
 * @param {string} op
 * @param {number|Point} a
 * @param {number|Point} b
 * @returns {number|Point}
 * @example scalarBinary('+', new Point(1, 2), new Point(3, 4)) // Point {x: 4, y: 6}
 */
function scalarBinary(op, a, b) {
  const pa = a instanceof Point, pb = b instanceof Point;
  if (!pa && !pb) {
    if (typeof a !== 'number' || typeof b !== 'number') throw new MathError(`Cannot use ${op} on ${kindOfValue(a)}`);
    return NUMBER_OPS[op](a, b);
  }
  if ((op === '+' || op === '-') && pa && pb) return new Point(NUMBER_OPS[op](a.x, b.x), NUMBER_OPS[op](a.y, b.y));
  if (op === '*' && pa !== pb) {
    const [p, k] = pa ? [a, b] : [b, a];
    if (typeof k === 'number') return new Point(p.x * k, p.y * k);
  }
  if (op === '/' && pa && typeof b === 'number') return new Point(a.x / b, a.y / b);
  throw new MathError(pa && pb ? `Cannot use ${op} on two points` : `Cannot use ${op} with a point and a number`);
}

/**
 * Pure function. A broadcasting binary operation on any values.
 *
 * @param {'+'|'-'|'*'|'/'|'^'} op
 * @param {*} a
 * @param {*} b
 * @returns {*}
 * @example binary('*', 2, [1, 2, 3]) // [2, 4, 6]
 * @example binary('*', 2, new Point(1, 2)) // Point {x: 2, y: 4}
 */
export function binary(op, a, b) {
  if (typeof a === 'number' && typeof b === 'number') return NUMBER_OPS[op](a, b);
  return broadcast((u, v) => scalarBinary(op, u, v), [a, b]);
}

/**
 * Pure function. Broadcasting negation.
 *
 * @param {*} a
 * @returns {*}
 * @example negate([1, -2]) // [-1, 2]
 */
export function negate(a) {
  return broadcast(u => {
    if (u instanceof Point) return new Point(-u.x, -u.y);
    if (typeof u !== 'number') throw new MathError('Cannot negate this value');
    return -u;
  }, [a]);
}

/**
 * Pure function. Broadcasting x^(p/q) with real odd roots.
 *
 * @param {*} a
 * @param {number} p
 * @param {number} q
 * @returns {*}
 * @example rationalPowerValue([-8, 27], 1, 3) // [-2, 3]
 */
export function rationalPowerValue(a, p, q) {
  return broadcast(u => {
    if (typeof u !== 'number') throw new MathError('Cannot raise a point to a power');
    return rationalPower(u, p, q);
  }, [a]);
}

/**
 * Pure function. Builds a point, or a list of points when a coordinate is a list.
 *
 * @param {*} x
 * @param {*} y
 * @returns {Point|Point[]}
 * @example makePoint([1, 2], 5) // [Point {x: 1, y: 5}, Point {x: 2, y: 5}]
 */
export function makePoint(x, y) {
  return broadcast((u, v) => {
    if (typeof u !== 'number' || typeof v !== 'number') throw new MathError('Point coordinates must be numbers');
    return new Point(u, v);
  }, [x, y]);
}

/**
 * Pure function. Builds a list literal; elements must be numbers or points (no nested lists, no mixing).
 *
 * @param {Array} items
 * @returns {Array}
 * @example makeList([1, 2]) // [1, 2]
 */
export function makeList(items) {
  for (const item of items) {
    if (Array.isArray(item)) throw new MathError('Nested lists are not allowed');
    if (typeof item !== 'number' && !(item instanceof Point)) throw new MathError('Lists hold numbers or points');
  }
  if (items.length && items.some(i => i instanceof Point) !== items.every(i => i instanceof Point)) {
    throw new MathError('A list cannot mix numbers and points');
  }
  return items;
}

/**
 * Pure function. The .x or .y of a point or of each point of a list.
 *
 * @param {*} value
 * @param {'x'|'y'} name
 * @returns {number|number[]}
 * @example member([new Point(1, 2), new Point(3, 4)], 'y') // [2, 4]
 */
export function member(value, name) {
  return broadcast(p => {
    if (!(p instanceof Point)) throw new MathError(`.${name} needs a point`);
    return p[name];
  }, [value]);
}

/**
 * Pure function. Desmos range [start...end] or [start, start + step, ..., end].
 *
 * @param {number} start
 * @param {number|null} step - null means 1 (or -1 when end < start)
 * @param {number} end
 * @returns {number[]}
 * @example range(1, null, 4) // [1, 2, 3, 4]
 * @example range(1, 2, 7) // [1, 3, 5, 7]
 * @example range(3, null, 1) // [3, 2, 1]
 */
export function range(start, step, end) {
  if ([start, end, step ?? 0].some(v => typeof v !== 'number')) throw new MathError('Range bounds must be numbers');
  if (!Number.isFinite(start) || !Number.isFinite(end)) return [];
  const delta = step ?? (end >= start ? 1 : -1);
  if (!(delta !== 0 && Number.isFinite(delta))) return [];
  const steps = (end - start) / delta;
  const count = Math.floor(steps + RANGE_TOLERANCE * Math.max(1, Math.abs(steps))) + 1;
  if (count <= 0) return [];
  if (count > MAX_LIST_LENGTH) throw new MathError(`Lists are limited to ${MAX_LIST_LENGTH} elements`);
  return Array.from({length: count}, (_, i) => start + i * delta);
}

/**
 * Pure function. Desmos 1-based indexing: by a number (NaN when out of range), by a list of indices, or by a boolean
 * list (filter).
 *
 * @param {Array} list
 * @param {*} index
 * @returns {*}
 * @example index([10, 20, 30], 2) // 20
 * @example index([10, 20, 30], [3, 1]) // [30, 10]
 * @example index([10, 20, 30], [true, false, true]) // [10, 30]
 */
export function index(list, index) {
  if (!Array.isArray(list)) throw new MathError('Only lists can be indexed');
  const missing = list.length && list[0] instanceof Point ? new Point(NaN, NaN) : NaN;
  const at = i => {
    if (typeof i !== 'number') throw new MathError('List indices must be numbers');
    const k = Math.floor(i) - 1;
    return k >= 0 && k < list.length ? list[k] : missing;
  };
  if (Array.isArray(index)) {
    if (index.length && typeof index[0] === 'boolean') return list.filter((_, i) => index[i] === true);
    return index.map(at);
  }
  return at(index);
}

const COMPARE = {
  '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b, '=': (a, b) => a === b,
};

/**
 * Pure function. A (chained) broadcasting comparison; true only if every link holds.
 *
 * @param {string[]} ops
 * @param {Array} values - one more than ops
 * @returns {boolean|boolean[]}
 * @example compare(['<', '<'], [0, 1, 2]) // true
 * @example compare(['>'], [[1, 2, 3], 1]) // [false, true, true]
 */
export function compare(ops, values) {
  return broadcast((...vs) => {
    if (vs.some(v => typeof v !== 'number')) throw new MathError('Only numbers can be compared');
    return ops.every((op, i) => COMPARE[op](vs[i], vs[i + 1]));
  }, values);
}

/**
 * Pure function. Broadcasting logical and of conditions.
 *
 * @param {Array} values
 * @returns {boolean|boolean[]}
 * @example and([true, [true, false]]) // [true, false]
 */
export function and(values) {
  return broadcast((...vs) => vs.every(v => v === true), values);
}

/**
 * Pure function. Piecewise selection with already evaluated conditions and values, broadcasting over lists.
 *
 * @param {Array} conds - booleans or boolean lists
 * @param {Array} values
 * @param {*} otherwise - value, or undefined for NaN
 * @returns {*}
 * @example piecewise([[true, false]], [1], 2) // [1, 2]
 */
export function piecewise(conds, values, otherwise) {
  const fallback = otherwise === undefined ? NaN : otherwise;
  return broadcast((...vs) => {
    const n = conds.length;
    for (let i = 0; i < n; i++) if (vs[i] === true) return vs[n + i];
    return vs[2 * n];
  }, [...conds, ...values, fallback]);
}

/**
 * Pure function. Calls a built-in by canonical name with Desmos semantics (aggregates flatten their arguments, list
 * functions take lists, scalar functions broadcast).
 *
 * @param {string} name
 * @param {Array} args
 * @param {boolean} degrees
 * @returns {*}
 * @example callBuiltin('sin', [[0, Math.PI / 2]], false) // [0, 1]
 * @example callBuiltin('max', [[1, 5, 2]], false) // 5
 * @example callBuiltin('mean', [1, 2, 6], false) // 3
 */
export function callBuiltin(name, args, degrees) {
  if (AGGREGATES[name]) {
    const flat = args.flat();
    if (name === 'length') return flat.length;
    if (flat.some(v => typeof v !== 'number')) throw new MathError(`${name} expects numbers`);
    return AGGREGATES[name](flat);
  }
  if (LIST_FUNCTIONS[name]) return LIST_FUNCTIONS[name](...args);
  const fn = scalarFunctions(degrees)[name];
  if (!fn) throw new MathError(`Unknown function: ${name}`);
  return broadcast((...xs) => {
    if (xs.some(x => typeof x !== 'number')) throw new MathError(`${name} expects numbers`);
    return fn(...xs);
  }, args);
}

/**
 * Pure function. Calls f(x) for each binding combination (the first binding varies fastest), Desmos list comprehension.
 *
 * @param {(...values: number[]) => *} body
 * @param {Array[]} lists
 * @returns {Array}
 * @example comprehension((a, b) => a + b, [[1, 2], [10, 20]]) // [11, 12, 21, 22]
 */
export function comprehension(body, lists) {
  const out = [];
  const values = new Array(lists.length);
  const loop = depth => {
    if (depth < 0) { out.push(body(...values)); return; }
    for (const v of lists[depth]) { values[depth] = v; loop(depth - 1); }
  };
  if (lists.some(l => !Array.isArray(l))) throw new MathError('Comprehension bindings must be lists');
  loop(lists.length - 1);
  return makeList(out);
}

/** Relative step for first-order central differences: cbrt(machine epsilon) balances rounding and truncation error. */
const DIFF_STEP_1 = Math.cbrt(Number.EPSILON);
/** Relative step for second-order differences: epsilon^(1/4). */
const DIFF_STEP_2 = Math.pow(Number.EPSILON, 1 / 4);

/**
 * Pure function. Numerical derivative of the given order at x by central differences (fallback when symbolic
 * differentiation is impossible).
 *
 * @param {(x: number) => number} f
 * @param {number} x
 * @param {number} order
 * @returns {number}
 * @example numericDerivative(Math.sin, 0, 1) // ≈ 1
 * @example numericDerivative(x => x ** 3, 2, 2) // ≈ 12
 */
export function numericDerivative(f, x, order) {
  const scale = Math.max(1, Math.abs(x));
  if (order === 0) return f(x);
  if (order === 1) {
    const h = DIFF_STEP_1 * scale;
    return (f(x + h) - f(x - h)) / (2 * h);
  }
  if (order === 2) {
    const h = DIFF_STEP_2 * scale;
    return (f(x + h) - 2 * f(x) + f(x - h)) / (h * h);
  }
  return numericDerivative(u => numericDerivative(f, u, order - 2), x, 2);
}

/**
 * The slow, general path: a tree-walking interpreter for every value kind (numbers, points, lists, booleans,
 * polygons). Used for constants, list values and displayed values; plotting uses compile.js.
 */
import {integrate} from './numeric.js';
import {
  MathError, binary, negate, rationalPowerValue, callBuiltin, factorial, broadcast, makeList, makePoint, member,
  range, index, compare, and, piecewise, comprehension, numericDerivative,
} from './builtins.js';
import {lower} from './engine/lower.js';

/** Values of the built-in constants. */
export const CONSTANTS = {pi: Math.PI, tau: 2 * Math.PI, e: Math.E};

/**
 * Pure function. The exponent p/q when a node is a literal fraction with an odd denominator (Desmos takes real odd
 * roots of negative bases for these: x^(1/3) is defined for x < 0).
 *
 * @param {object} node
 * @returns {{p: number, q: number}|null}
 * @example literalOddFraction({type: 'bin', op: '/', left: {type: 'num', value: 1}, right: {type: 'num', value: 3}})
 * // {p: 1, q: 3}
 * @example literalOddFraction({type: 'num', value: 0.5}) // null
 */
export function literalOddFraction(node) {
  if (node.type === 'neg') {
    const inner = literalOddFraction(node.arg);
    return inner && {p: -inner.p, q: inner.q};
  }
  if (node.type !== 'bin' || node.op !== '/' || node.left.type !== 'num' || node.right.type !== 'num') return null;
  let p = node.left.value, q = node.right.value;
  if (!Number.isInteger(p) || !Number.isInteger(q) || q === 0) return null;
  const g = gcdPair(Math.abs(p), Math.abs(q));
  p /= g; q /= g;
  return q % 2 === 1 && q > 1 ? {p, q} : null;
}

/**
 * Pure function. Greatest common divisor of two non-negative integers.
 *
 * @param {number} a
 * @param {number} b
 * @returns {number}
 * @example gcdPair(6, 9) // 3
 */
const gcdPair = (a, b) => (b === 0 ? a : gcdPair(b, a % b));

/**
 * Pure function. A number from a value, or a MathError naming what was expected.
 *
 * @param {*} value
 * @param {string} what
 * @returns {number}
 * @example expectNumber(3, 'sum bound') // 3
 */
function expectNumber(value, what) {
  if (typeof value !== 'number') throw new MathError(`${what} must be a number`);
  return value;
}

/**
 * Pure function. Evaluates an already lowered tree (see engine/lower.js). Variables are read from `scope` (a plain
 * object; bound variables of sums etc. are layered on top with Object.create).
 *
 * @param {object} node
 * @param {object} scope
 * @returns {*} number, Point, list, boolean or Polygon
 * @example evaluateLowered(bin('+', sym('a'), num(1)), {a: [1, 2]}) // [2, 3]
 */
export function evaluateLowered(node, scope) {
  const go = (n, s) => {
    switch (n.type) {
      case 'num': return n.value;
      case 'sym': {
        const v = s[n.name];
        if (v !== undefined) return v;
        if (Object.hasOwn(CONSTANTS, n.name)) return CONSTANTS[n.name];
        throw new MathError(`Undefined variable: ${n.name}`);
      }
      case 'neg': return negate(go(n.arg, s));
      case 'factorial': return broadcast(x => factorial(expectNumber(x, 'Factorial argument')), [go(n.arg, s)]);
      case 'bin': {
        const fraction = n.op === '^' && literalOddFraction(n.right);
        if (fraction) return rationalPowerValue(go(n.left, s), fraction.p, fraction.q);
        return binary(n.op, go(n.left, s), go(n.right, s));
      }
      case 'call': return callBuiltin(n.name, n.args.map(a => go(a, s)), false);
      case 'nderiv': {
        const at = go(n.at, s);
        const inner = Object.create(s);
        const f = v => { inner[n.var] = v; return expectNumber(go(n.body, inner), 'A derivative'); };
        return broadcast(x => numericDerivative(f, expectNumber(x, 'A derivative point'), n.order), [at]);
      }
      case 'integral': {
        const inner = Object.create(s);
        const f = v => { inner[n.var] = v; return expectNumber(go(n.body, inner), 'An integrand'); };
        return broadcast((a, b) => integrate(f, expectNumber(a, 'A bound'), expectNumber(b, 'A bound')),
          [go(n.lower, s), go(n.upper, s)]);
      }
      case 'sum': case 'prod': {
        const lo = Math.round(expectNumber(go(n.lower, s), 'A sum bound'));
        const hi = Math.round(expectNumber(go(n.upper, s), 'A sum bound'));
        const inner = Object.create(s);
        let acc = n.type === 'sum' ? 0 : 1;
        for (let k = lo; k <= hi; k++) {
          inner[n.var] = k;
          acc = binary(n.type === 'sum' ? '+' : '*', acc, go(n.body, inner));
        }
        return acc;
      }
      case 'piecewise': return evalPiecewise(n, s, go);
      case 'cmp': return compare(n.ops, n.args.map(a => go(a, s)));
      case 'and': return and(n.args.map(a => go(a, s)));
      case 'list': return makeList(n.items.map(a => go(a, s)));
      case 'range': {
        const start = go(n.start, s), end = go(n.end, s);
        return range(start, n.step ? go(n.step, s) : null, end);
      }
      case 'point': return makePoint(go(n.items[0], s), go(n.items[1], s));
      case 'index': return index(go(n.object, s), go(n.index, s));
      case 'member': return member(go(n.object, s), n.name);
      case 'comprehension': {
        const lists = n.bindings.map(b => go(b.list, s));
        const inner = Object.create(s);
        return comprehension((...vs) => {
          n.bindings.forEach((b, i) => { inner[b.name] = vs[i]; });
          return go(n.body, inner);
        }, lists);
      }
      default: throw new Error(`evaluate: unexpected node type ${n.type}`);
    }
  };
  return go(node, scope);
}

/**
 * Pure function. A piecewise value: the first case whose condition holds; with list conditions, elementwise.
 *
 * @param {object} n - piecewise node
 * @param {object} s - scope
 * @param {Function} go - evaluator
 * @returns {*}
 * @example // {x < 0: -1, 1} with x = -2 -> -1
 */
function evalPiecewise(n, s, go) {
  const conds = [];
  for (const c of n.cases) {
    const cond = go(c.cond, s);
    if (cond === true && !conds.some(Array.isArray)) {
      // Scalar fast path: earlier conditions were all false.
      return go(c.value, s);
    }
    conds.push(cond);
  }
  if (!conds.some(Array.isArray)) return n.otherwise ? go(n.otherwise, s) : NaN;
  return piecewise(conds, n.cases.map(c => go(c.value, s)), n.otherwise ? go(n.otherwise, s) : undefined);
}

/**
 * Pure function. Evaluates a parsed AST: lowers it (inlining `env.functions`, derivatives, degrees) and interprets it.
 *
 * @param {object} node
 * @param {object} [scope] - variable values (numbers, Points, lists)
 * @param {{functions?: object, degrees?: boolean}} [env]
 * @returns {*}
 * @example evaluate(bin('*', num(2), sym('a')), {a: 3}) // 6
 * @example evaluate(call('sin', [num(90)]), {}, {degrees: true}) // 1
 */
export function evaluate(node, scope = {}, env = {}) {
  return evaluateLowered(lower(node, env), scope);
}

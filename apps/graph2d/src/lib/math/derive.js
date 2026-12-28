/**
 * Symbolic calculus on the AST of ast.js: derivative, simplify and substitute.
 *
 * derivative() returns a simplified tree. Like any derivative formula it can be defined where the original is not
 * (d/dx ln(x) = 1/x is defined at x < 0); callers that plot it should mask it with the original's domain if needed.
 * simplify() never changes the value of an expression where the expression is defined, but it can extend the domain
 * (sqrt(x)^2 -> x, 0·(1/x) -> 0), so use it for display and for derivative output, not to rewrite what the user typed.
 */
import {num, sym, bin, neg, call, cmp, freeSymbols, walk} from './ast.js';

const ZERO = num(0);
const ONE = num(1);
// Beyond this integers lose exactness in doubles, so rational coefficients fall back to floats.
const MAX_EXACT_INTEGER = Number.MAX_SAFE_INTEGER;
// Constants the evaluator defines that are positive reals: a^u with such a base has d/du = a^u·ln(a).
const EULER = 'e';

// ---------------------------------------------------------------------------------------------------------------
// Generic tree helpers
// ---------------------------------------------------------------------------------------------------------------

/**
 * Pure function. A copy of `node` with `f` applied to every direct child node.
 *
 * @param {object} node
 * @param {(child: object) => object} f
 * @returns {object}
 * @example mapChildren(bin('+', sym('x'), sym('y')), () => num(1)) // bin('+', num(1), num(1))
 */
export function mapChildren(node, f) {
  switch (node.type) {
    case 'num': case 'sym': return node;
    case 'neg': case 'factorial': return {...node, arg: f(node.arg)};
    case 'bin': return {...node, left: f(node.left), right: f(node.right)};
    case 'call': return {...node, args: node.args.map(f), ...(node.base && {base: f(node.base)}),
      ...(node.power && {power: f(node.power)})};
    case 'deriv': return {...node, body: f(node.body)};
    case 'integral': case 'sum': case 'prod':
      return {...node, lower: f(node.lower), upper: f(node.upper), body: f(node.body)};
    case 'piecewise': return {...node, cases: node.cases.map(c => ({cond: f(c.cond), value: f(c.value)})),
      otherwise: node.otherwise && f(node.otherwise)};
    case 'cmp': case 'and': return {...node, args: node.args.map(f)};
    case 'list': case 'point': return {...node, items: node.items.map(f)};
    case 'range': return {...node, start: f(node.start), step: node.step && f(node.step), end: f(node.end)};
    case 'index': return {...node, object: f(node.object), index: f(node.index)};
    case 'member': return {...node, object: f(node.object)};
    case 'comprehension': return {...node, body: f(node.body),
      bindings: node.bindings.map(b => ({name: b.name, list: f(b.list)}))};
    case 'regress': return {...node, left: f(node.left), right: f(node.right)};
    default: throw new Error(`Unknown AST node type: ${node.type}`);
  }
}

const keyCache = new WeakMap();

/**
 * Near-pure function (memoises into a WeakMap; nodes are immutable). A string that is equal for structurally equal trees.
 *
 * @param {object} node
 * @returns {string}
 * @example keyOf(sym('x')) === keyOf(sym('x')) // true
 */
function keyOf(node) {
  let key = keyCache.get(node);
  if (key === undefined) { key = JSON.stringify(node); keyCache.set(node, key); }
  return key;
}

/**
 * Pure function. A symbol name based on `base` that appears nowhere in `nodes` (neither free nor bound).
 *
 * @param {string} base
 * @param {object[]} nodes
 * @returns {string}
 * @example freshName('n', [sym('n'), sym('n_1')]) // 'n_2'
 */
function freshName(base, nodes) {
  const used = new Set();
  for (const node of nodes) walk(node, n => {
    if (n.type === 'sym') used.add(n.name);
    if (typeof n.var === 'string') used.add(n.var);
    if (n.type === 'comprehension') n.bindings.forEach(b => used.add(b.name));
  });
  for (let k = 1; ; k++) if (!used.has(`${base}_${k}`)) return `${base}_${k}`;
}

const BINDERS = new Set(['sum', 'prod', 'integral']);

/**
 * Pure function. Replaces free occurrences of the symbol `name` with `replacement`. Bound variables of sums, products,
 * integrals and comprehensions shadow `name`, and are renamed when they would capture a free symbol of `replacement`.
 * A derivative node whose variable is `name` (or would capture) is expanded first, so d/dx(x^2) with x := 3 gives 6.
 *
 * @param {object} node
 * @param {string} name
 * @param {object} replacement
 * @returns {object}
 * @example substitute(bin('*', sym('x'), sym('y')), 'x', num(2)) // bin('*', num(2), sym('y'))
 * @example substitute({type: 'sum', var: 'x', lower: num(1), upper: sym('x'), body: sym('x')}, 'x', num(3))
 * // {type: 'sum', var: 'x', lower: num(1), upper: num(3), body: sym('x')}
 */
export function substitute(node, name, replacement) {
  const replacementFree = freeSymbols(replacement);
  const go = n => {
    if (n.type === 'sym') return n.name === name ? replacement : n;
    if (!freeSymbols(n).has(name)) return n;
    if (BINDERS.has(n.type)) {
      const lower = go(n.lower), upper = go(n.upper);
      if (n.var === name) return {...n, lower, upper};
      if (!replacementFree.has(n.var)) return {...n, lower, upper, body: go(n.body)};
      const fresh = freshName(n.var, [n.body, replacement]);
      return {...n, var: fresh, lower, upper, body: go(substitute(n.body, n.var, sym(fresh)))};
    }
    if (n.type === 'comprehension') {
      const bindings = n.bindings.map(b => ({name: b.name, list: go(b.list)}));
      if (n.bindings.some(b => b.name === name)) return {...n, bindings};
      let body = n.body;
      for (const b of bindings) {
        if (!replacementFree.has(b.name)) continue;
        const fresh = freshName(b.name, [body, replacement]);
        body = substitute(body, b.name, sym(fresh));
        b.name = fresh;
      }
      return {...n, bindings, body: go(body)};
    }
    if (n.type === 'deriv') {
      if (n.var === name || replacementFree.has(n.var)) return go(expandDeriv(n));
      return {...n, body: go(n.body)};
    }
    return mapChildren(n, go);
  };
  return go(node);
}

// ---------------------------------------------------------------------------------------------------------------
// Derivative
// ---------------------------------------------------------------------------------------------------------------

const ALIASES = {sgn: 'sign', arsinh: 'arcsinh', arcosh: 'arccosh', artanh: 'arctanh'};

const square = u => bin('^', u, num(2));
const reciprocal = u => bin('/', ONE, u);
const fn = (name, u) => call(name, [u]);

/** f'(u) for every built-in of one argument, as a function of the argument node u. */
const UNARY_DERIVATIVES = {
  sin: u => fn('cos', u),
  cos: u => neg(fn('sin', u)),
  tan: u => square(fn('sec', u)),
  cot: u => neg(square(fn('csc', u))),
  sec: u => bin('*', fn('sec', u), fn('tan', u)),
  csc: u => neg(bin('*', fn('csc', u), fn('cot', u))),
  arcsin: u => reciprocal(fn('sqrt', bin('-', ONE, square(u)))),
  arccos: u => neg(reciprocal(fn('sqrt', bin('-', ONE, square(u))))),
  arctan: u => reciprocal(bin('+', ONE, square(u))),
  arccot: u => neg(reciprocal(bin('+', ONE, square(u)))),
  arcsec: u => reciprocal(bin('*', fn('abs', u), fn('sqrt', bin('-', square(u), ONE)))),
  arccsc: u => neg(reciprocal(bin('*', fn('abs', u), fn('sqrt', bin('-', square(u), ONE))))),
  sinh: u => fn('cosh', u),
  cosh: u => fn('sinh', u),
  tanh: u => square(fn('sech', u)),
  coth: u => neg(square(fn('csch', u))),
  sech: u => neg(bin('*', fn('sech', u), fn('tanh', u))),
  csch: u => neg(bin('*', fn('csch', u), fn('coth', u))),
  arcsinh: u => reciprocal(fn('sqrt', bin('+', square(u), ONE))),
  // sqrt(u-1)·sqrt(u+1) rather than sqrt(u^2-1): NaN for u < -1, like arccosh itself.
  arccosh: u => reciprocal(bin('*', fn('sqrt', bin('-', u, ONE)), fn('sqrt', bin('+', u, ONE)))),
  arctanh: u => reciprocal(bin('-', ONE, square(u))),
  ln: u => reciprocal(u),
  exp: u => fn('exp', u),
  sqrt: u => reciprocal(bin('*', num(2), fn('sqrt', u))),
  cbrt: u => reciprocal(bin('*', num(3), square(fn('cbrt', u)))),
  abs: u => fn('sign', u),
  // Piecewise constant: derivative 0 almost everywhere.
  sign: () => ZERO, floor: () => ZERO, ceil: () => ZERO, round: () => ZERO,
  frac: () => ONE,
};

/** Built-ins that are linear in their (list) arguments: the derivative is the same call on the derivatives. */
const LINEAR_CALLS = new Set(['mean', 'total', 'join', 'midpoint']);
/** Built-ins whose value is an integer count, constant almost everywhere. */
const COUNT_CALLS = new Set(['length', 'count']);

/**
 * Pure function. The symbolic derivative of `node` with respect to the variable `varName`, simplified.
 * Throws `Cannot differentiate <name>` for a call it has no rule for (user functions must be inlined first).
 *
 * @param {object} node
 * @param {string} varName
 * @returns {object}
 * @example derivative(bin('^', sym('x'), num(3)), 'x') // bin('*', num(3), bin('^', sym('x'), num(2)))  (3x^2)
 * @example derivative(call('sin', [bin('*', num(2), sym('x'))]), 'x') // 2·cos(2x)
 */
export function derivative(node, varName) {
  return simplify(differentiate(node, varName));
}

/**
 * Pure function. The unsimplified derivative of `node` with respect to `v`.
 *
 * @param {object} node
 * @param {string} v
 * @returns {object}
 * @example differentiate(sym('x'), 'x') // num(1)
 */
function differentiate(node, v) {
  if (!freeSymbols(node).has(v)) return ZERO;
  const d = n => differentiate(n, v);
  switch (node.type) {
    case 'sym': return ONE;
    case 'neg': return neg(d(node.arg));
    case 'bin': return differentiateBinary(node, v);
    case 'call': return differentiateCall(node, v);
    case 'piecewise': return {...node, cases: node.cases.map(c => ({cond: c.cond, value: d(c.value)})),
      otherwise: node.otherwise && d(node.otherwise)};
    case 'sum': return node.var === v || !dependsOn(node.body, v) ? ZERO : {...node, body: d(node.body)};
    case 'prod': return differentiateProduct(node, v);
    case 'integral': return differentiateIntegral(node, v);
    case 'deriv': return d(expandDeriv(node));
    case 'point': case 'list': return {...node, items: node.items.map(d)};
    case 'index': case 'member': return {...node, object: d(node.object)};
    case 'comprehension':
      if (node.bindings.some(b => dependsOn(b.list, v))) {
        throw new Error(`Cannot differentiate a list comprehension whose lists depend on ${v}`);
      }
      return {...node, body: d(node.body)};
    default: throw new Error(`Cannot differentiate ${node.type === 'factorial' ? 'factorial' : `a ${node.type}`}`);
  }
}

/**
 * Pure function. Whether `v` occurs free in `node`.
 *
 * @param {object} node
 * @param {string} v
 * @returns {boolean}
 * @example dependsOn(bin('*', num(2), sym('x')), 'x') // true
 */
const dependsOn = (node, v) => freeSymbols(node).has(v);

/**
 * Pure function. Derivative of + - * / ^ by the sum, product, quotient and power rules.
 *
 * @param {object} node - a bin node
 * @param {string} v
 * @returns {object}
 * @example differentiateBinary(bin('*', num(2), sym('x')), 'x') // bin('*', num(2), num(1))
 */
function differentiateBinary(node, v) {
  const {op, left: u, right: w} = node;
  const du = () => differentiate(u, v), dw = () => differentiate(w, v);
  const uDepends = dependsOn(u, v), wDepends = dependsOn(w, v);
  switch (op) {
    case '+': case '-': return bin(op, du(), dw());
    case '*':
      if (!uDepends) return bin('*', u, dw());
      if (!wDepends) return bin('*', du(), w);
      return bin('+', bin('*', du(), w), bin('*', u, dw()));
    case '/':
      if (!wDepends) return bin('/', du(), w);
      if (!uDepends) return neg(bin('/', bin('*', u, dw()), square(w)));
      return bin('/', bin('-', bin('*', du(), w), bin('*', u, dw())), square(w));
    case '^':
      if (!wDepends) return bin('*', bin('*', w, bin('^', u, bin('-', w, ONE))), du());
      if (!uDepends) {
        const lnBase = u.type === 'sym' && u.name === EULER ? ONE : fn('ln', u);
        return bin('*', bin('*', node, lnBase), dw());
      }
      // d(u^w) = u^w·(w'·ln(u) + w·u'/u)
      return bin('*', node, bin('+', bin('*', dw(), fn('ln', u)), bin('/', bin('*', w, du()), u)));
    default: throw new Error(`Unknown binary operator ${op}`);
  }
}

/**
 * Pure function. Derivative of a built-in function call by the chain rule.
 *
 * @param {object} node - a call node
 * @param {string} v
 * @returns {object}
 * @example differentiateCall(call('ln', [sym('x')]), 'x') // bin('*', bin('/', num(1), sym('x')), num(1))
 */
function differentiateCall(node, v) {
  const d = n => differentiate(n, v);
  if (node.power) {
    const {power, ...inner} = node;
    return d(bin('^', inner, power));
  }
  if (node.prime) return d(expandPrime(node));
  const name = ALIASES[node.name] ?? node.name;
  const args = node.args;
  const [u, w] = args;
  if (name === 'log') {
    if (node.base && dependsOn(node.base, v)) return d(bin('/', fn('ln', u), fn('ln', node.base)));
    return bin('/', d(u), bin('*', u, fn('ln', node.base ?? num(10))));
  }
  if (name === 'arctan' && args.length === 2 || name === 'atan2') {
    // atan2(y, x): d = (x·y' - y·x') / (x^2 + y^2)
    return bin('/', bin('-', bin('*', w, d(u)), bin('*', u, d(w))), bin('+', square(w), square(u)));
  }
  if (UNARY_DERIVATIVES[name] && args.length === 1) {
    // u' identically 0 (u = 0/x, say): the derivative is 0 even where f'(u) is undefined (cbrt'(0)).
    const du = simplify(d(u));
    return isZero(du) ? ZERO : bin('*', UNARY_DERIVATIVES[name](u), du);
  }
  if (name === 'nthroot' && args.length === 2) {
    // nthroot(u, n)·(u'/(n·u) - n'·ln|u|/n^2)
    const rate = bin('-', bin('/', d(u), bin('*', w, u)), bin('/', bin('*', d(w), fn('ln', fn('abs', u))), square(w)));
    return bin('*', node, rate);
  }
  if (name === 'mod' && args.length === 2) {
    // mod(a, b) = a - b·floor(a/b)
    return bin('-', d(u), bin('*', d(w), fn('floor', bin('/', u, w))));
  }
  if ((name === 'min' || name === 'max') && args.length >= 2) {
    const rest = args.length === 2 ? w : call(name, args.slice(1));
    const cond = cmp([name === 'min' ? '<' : '>'], [u, rest]);
    return {type: 'piecewise', cases: [{cond, value: d(u)}], otherwise: d(rest)};
  }
  if (name === 'hypot' && args.length >= 1) {
    const numerator = args.map(a => bin('*', a, d(a))).reduce((a, b) => bin('+', a, b));
    return bin('/', numerator, node);
  }
  if (LINEAR_CALLS.has(name)) return call(name, args.map(d));
  if (COUNT_CALLS.has(name)) return ZERO;
  throw new Error(`Cannot differentiate ${node.name}`);
}

/**
 * Pure function. Rewrites a primed built-in call f'(u) (prime k) as the k-th derivative of f evaluated at u.
 *
 * @param {object} node - a call node with `prime`
 * @returns {object}
 * @example expandPrime(call('sin', [sym('x')], {prime: 1})) // call('cos', [sym('x')])
 */
function expandPrime(node) {
  if (node.args.length !== 1) throw new Error(`Cannot differentiate ${node.name}'`);
  const {prime, ...plain} = node;
  const t = freshName('t', [node]);
  let body = {...plain, args: [sym(t)]};
  for (let k = 0; k < prime; k++) body = derivative(body, t);
  return substitute(body, t, node.args[0]);
}

/**
 * Pure function. Expands a deriv node into the explicit derivative of its body.
 *
 * @param {object} node - {type: 'deriv', body, var, order}
 * @returns {object}
 * @example expandDeriv({type: 'deriv', body: square(sym('t')), var: 't', order: 2}) // num(2)
 */
function expandDeriv(node) {
  let body = node.body;
  for (let k = 0; k < node.order; k++) body = derivative(body, node.var);
  return body;
}

/**
 * Pure function. d/dv of prod_{n=a}^{b} f(n): sum_{k=a}^{b} prod_{n=a}^{b} {n = k: f'(n), f(n)} (exact even where a
 * factor is zero). Limits that depend on v only change the value in jumps, so they contribute 0 almost everywhere.
 *
 * @param {object} node - a prod node
 * @param {string} v
 * @returns {object}
 * @example differentiateProduct({type: 'prod', var: 'n', lower: num(1), upper: num(2), body: sym('x')}, 'x')
 * // sum_{n_1=1}^{2} prod_{n=1}^{2} {n = n_1: 1, x}  (= 2x)
 */
function differentiateProduct(node, v) {
  if (node.var === v || !dependsOn(node.body, v)) return ZERO;
  const k = freshName(node.var, [node]);
  const body = {type: 'piecewise', cases: [{cond: cmp(['='], [sym(node.var), sym(k)]),
    value: differentiate(node.body, v)}], otherwise: node.body};
  return {type: 'sum', var: k, lower: node.lower, upper: node.upper, body: {...node, body}};
}

/**
 * Pure function. Leibniz rule: d/dv ∫_a^b f dt = f(b)·b' − f(a)·a' + ∫_a^b ∂f/∂v dt.
 *
 * @param {object} node - an integral node
 * @param {string} v
 * @returns {object}
 * @example differentiateIntegral({type: 'integral', var: 't', lower: num(0), upper: sym('x'), body: sym('t')}, 'x')
 * // bin('*', sym('x'), num(1))  (= x)
 */
function differentiateIntegral(node, v) {
  const at = limit => substitute(node.body, node.var, limit);
  let out = ZERO;
  if (dependsOn(node.upper, v)) out = bin('+', out, bin('*', at(node.upper), differentiate(node.upper, v)));
  if (dependsOn(node.lower, v)) out = bin('-', out, bin('*', at(node.lower), differentiate(node.lower, v)));
  if (node.var !== v && dependsOn(node.body, v)) out = bin('+', out, {...node, body: differentiate(node.body, v)});
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Rationals for exact coefficients: {n, d} with integer n and d > 0, or {n: float, d: 1} when inexact.
// ---------------------------------------------------------------------------------------------------------------

/**
 * Pure function. Greatest common divisor of two non-negative integers.
 *
 * @param {number} a
 * @param {number} b
 * @returns {number}
 * @example gcd(12, 18) // 6
 */
const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));

/**
 * Pure function. A normalised rational n/d, a float when n or d is not an exact integer, null when d = 0.
 *
 * @param {number} n
 * @param {number} [d]
 * @returns {{n: number, d: number}|null}
 * @example q(6, -4) // {n: -3, d: 2}
 * @example q(0.5) // {n: 0.5, d: 1}
 */
function q(n, d = 1) {
  if (d === 0) return null;
  const exact = [n, d].every(x => Number.isInteger(x) && Math.abs(x) <= MAX_EXACT_INTEGER);
  if (!exact) return {n: n / d + 0, d: 1};
  const g = gcd(Math.abs(n), Math.abs(d)) || 1;
  const sign = d < 0 ? -1 : 1;
  return {n: sign * n / g + 0, d: Math.abs(d) / g};
}

const qAdd = (a, b) => q(a.n * b.d + b.n * a.d, a.d * b.d);
const qMul = (a, b) => q(a.n * b.n, a.d * b.d);
const qNeg = a => ({n: -a.n + 0, d: a.d});
const qValue = a => a.n / a.d;
const qIsInteger = a => a.d === 1 && Number.isInteger(a.n);

/**
 * Pure function. a^k for an integer k; null when that divides by zero.
 *
 * @param {{n: number, d: number}} a
 * @param {number} k
 * @returns {{n: number, d: number}|null}
 * @example qPow(q(2, 3), -2) // {n: 9, d: 4}
 */
function qPow(a, k) {
  if (k >= 0) return q(a.n ** k, a.d ** k);
  return a.n === 0 ? null : q(a.d ** -k, a.n ** -k);
}

/**
 * Pure function. The AST of a rational: 3, -3, 3/2 or -(3/2).
 *
 * @param {{n: number, d: number}} a
 * @returns {object}
 * @example qNode(q(-3, 2)) // neg(bin('/', num(3), num(2)))
 */
function qNode(a) {
  const body = a.d === 1 ? num(Math.abs(a.n)) : bin('/', num(Math.abs(a.n)), num(a.d));
  return a.n < 0 ? neg(body) : body;
}

/**
 * Pure function. The exact rational value of a constant node made of numbers, negation and division, else null.
 *
 * @param {object} node
 * @returns {{n: number, d: number}|null}
 * @example qOf(neg(bin('/', num(1), num(2)))) // {n: -1, d: 2}
 * @example qOf(sym('x')) // null
 */
function qOf(node) {
  if (node.type === 'num') return Number.isFinite(node.value) ? q(node.value) : null;
  if (node.type === 'neg') { const a = qOf(node.arg); return a && qNeg(a); }
  if (node.type === 'bin' && node.op === '/') {
    const a = qOf(node.left), b = qOf(node.right);
    return a && b && b.n !== 0 ? qMul(a, q(b.d, b.n)) : null;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// Simplify
// ---------------------------------------------------------------------------------------------------------------

/** Built-ins folded when all arguments are numbers and the result is an exact integer (sqrt(9) -> 3, cos(0) -> 1). */
const FOLDABLE = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  arcsin: Math.asin, arctan: Math.atan, arcsinh: Math.asinh, arctanh: Math.atanh,
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, exp: Math.exp, ln: Math.log, floor: Math.floor, ceil: Math.ceil,
  sign: Math.sign, sgn: Math.sign,
};

const isPlainCall = node => node.type === 'call' && !node.base && !node.power && !node.prime;

/**
 * Pure function. Algebraic cleanup: constant folding, x + 0, x·1, x·0, x^1, x^0, −(−x), numeric coefficients
 * (2·(3x) -> 6x), x·x -> x^2, x^a·x^b -> x^(a+b) for numeric a, b, like terms (2x + 3x -> 5x), numbers first in
 * products, fractions reduced (x^2/x -> x). Never changes the value where the input is defined; idempotent.
 *
 * @param {object} node
 * @returns {object}
 * @example simplify(bin('*', num(2), bin('*', num(3), sym('x')))) // bin('*', num(6), sym('x'))
 * @example simplify(bin('+', bin('*', num(2), sym('x')), bin('*', num(3), sym('x')))) // bin('*', num(5), sym('x'))
 * @example simplify(bin('*', sym('x'), sym('x'))) // bin('^', sym('x'), num(2))
 */
export function simplify(node) {
  const s = mapChildren(node, simplify);
  // Products go through the sum normaliser too (as one-term sums), so ±(a sum) flattens the same way everywhere.
  if (s.type === 'neg' || s.type === 'bin') return buildSum(sumTerms(s));
  if (s.type === 'call') return simplifyCall(s);
  if ((s.type === 'sum' || s.type === 'integral') && isZero(s.body)) return ZERO;
  return s;
}

const isZero = node => node.type === 'num' && node.value === 0;

/**
 * Pure function. Folds a call with numeric arguments when the result is an exact integer; drops a power of 1.
 *
 * @param {object} node - a call whose children are simplified
 * @returns {object}
 * @example simplifyCall(call('sqrt', [num(9)])) // num(3)
 * @example simplifyCall(call('ln', [sym('e')])) // num(1)
 */
function simplifyCall(node) {
  if (node.power) {
    const p = qOf(node.power);
    if (p && qValue(p) === 1) { const {power, ...rest} = node; return simplifyCall(rest); }
    return node;
  }
  if (!isPlainCall(node)) return node;
  if (node.name === 'ln' && node.args.length === 1 && node.args[0].type === 'sym' && node.args[0].name === EULER) return ONE;
  const f = FOLDABLE[node.name] ?? (node.name === 'log' ? Math.log10 : null);
  const values = node.args.map(qOf);
  if (!f || values.length !== 1 || !values[0]) return node;
  const result = f(qValue(values[0]));
  return Number.isInteger(result) ? qNode(q(result)) : node;
}

/**
 * Pure function. Splits a product-like tree (*, /, integer ^, neg, numbers) into a rational coefficient and factors
 * base^exp with rational exponents, grouping equal bases. sqrt(u) counts as u^(1/2). Non-integer powers are not
 * distributed over products ((xy)^(1/2) stays one factor), because that would change values for negative x, y.
 *
 * @param {object} node
 * @returns {{coef: {n: number, d: number}, factors: {base: object, exp: {n: number, d: number}}[]}}
 * @example productParts(bin('/', bin('*', num(6), sym('x')), num(4))) // {coef: {n: 3, d: 2}, factors: [{base: x, exp: 1}]}
 */
function productParts(node) {
  let coef = q(1), dividesByZero = false;
  const factors = new Map();
  const addFactor = (base, exp) => {
    const key = keyOf(base), old = factors.get(key);
    factors.set(key, {base, exp: old ? qAdd(old.exp, exp) : exp});
  };
  const visit = (n, power) => {  // power: the integer exponent applied to n
    const value = n.type === 'num' ? qOf(n) : null;
    if (value) {
      const p = qPow(value, power);
      if (p) coef = qMul(coef, p); else dividesByZero = true;  // only 0^(negative) fails
      return;
    }
    if (n.type === 'neg') { if (power % 2 !== 0) coef = qNeg(coef); visit(n.arg, power); return; }
    if (n.type === 'bin' && n.op === '*') { visit(n.left, power); visit(n.right, power); return; }
    if (n.type === 'bin' && n.op === '/') { visit(n.left, power); visit(n.right, -power); return; }
    if (n.type === 'bin' && n.op === '^') {
      const e = qOf(n.right);
      if (e && qIsInteger(e)) { visit(n.left, power * e.n); return; }
      if (e) { addFactor(n.left, qMul(e, q(power))); return; }
    }
    if (isPlainCall(n) && n.name === 'sqrt' && n.args.length === 1) { addFactor(n.args[0], q(power, 2)); return; }
    addFactor(n, q(power));
  };
  visit(node, 1);
  // A grouped factor whose exponent became an integer (sqrt(3/x)^2 -> (3/x)^1) is a product again: flatten it.
  const isProductLike = base => base.type === 'neg' || base.type === 'bin' && (base.op === '*' || base.op === '/');
  for (const [key, f] of factors) {  // a Map iterator also visits entries added during the loop
    if (qIsInteger(f.exp) && f.exp.n !== 0 && isProductLike(f.base)) { factors.delete(key); visit(f.base, f.exp.n); }
  }
  const kept = [];
  for (const f of factors.values()) {
    const value = f.base.type === 'num' && qIsInteger(f.exp) ? qOf(f.base) : null;
    const folded = value && qPow(value, f.exp.n);
    if (folded) coef = qMul(coef, folded);
    else if (f.exp.n !== 0) kept.push(f);
  }
  // A product that divides by zero is undefined; keep it untouched as one opaque factor.
  if (dividesByZero) return {coef: q(1), factors: [{base: node, exp: q(1)}]};
  return {coef, factors: kept};
}

/**
 * Pure function. Sort rank of a factor: symbols, then powers of symbols, then calls, then other powers, then the rest
 * (sums, piecewise...), so products read 2x y^2 sin(x) (x + 1).
 *
 * @param {object} base
 * @returns {number}
 * @example factorRank(sym('x')) // 0
 * @example factorRank(bin('+', sym('x'), num(1))) // 4
 */
function factorRank(base) {
  if (base.type === 'sym') return 0;
  if (base.type === 'bin' && base.op === '^') return base.left.type === 'sym' ? 1 : 3;
  return base.type === 'call' ? 2 : 4;
}

/**
 * Pure function. Compares factors for the canonical product order.
 *
 * @param {{base: object}} a
 * @param {{base: object}} b
 * @returns {number}
 * @example compareFactors({base: sym('x')}, {base: call('sin', [sym('x')])}) // -1
 */
function compareFactors(a, b) {
  const rank = factorRank(a.base) - factorRank(b.base);
  if (rank !== 0) return rank;
  const ka = a.base.type === 'sym' ? a.base.name : keyOf(a.base), kb = b.base.type === 'sym' ? b.base.name : keyOf(b.base);
  return ka < kb ? -1 : ka > kb ? 1 : 0;
}

/**
 * Pure function. base^exp as a node: base, sqrt(base) or base^exp.
 *
 * @param {object} base
 * @param {{n: number, d: number}} exp - positive
 * @returns {object}
 * @example powerNode(sym('x'), q(1, 2)) // call('sqrt', [sym('x')])
 */
function powerNode(base, exp) {
  if (qValue(exp) === 1) return base;
  if (qValue(exp) === 1 / 2) return call('sqrt', [base]);
  return bin('^', base, qNode(exp));
}

/**
 * Pure function. Builds coef·∏ factors as numerator / denominator, numbers first, negative sign outermost.
 *
 * @param {{n: number, d: number}} coef
 * @param {{base: object, exp: {n: number, d: number}}[]} factors
 * @returns {object}
 * @example buildProduct(q(-3, 2), [{base: sym('x'), exp: q(-1)}]) // neg(bin('/', num(3), bin('*', num(2), sym('x'))))
 */
function buildProduct(coef, factors) {
  if (coef.n === 0) return ZERO;
  const top = [], bottom = [];
  for (const f of [...factors].sort(compareFactors)) {
    if (qValue(f.exp) > 0) top.push(powerNode(f.base, f.exp)); else bottom.push(powerNode(f.base, qNeg(f.exp)));
  }
  if (Math.abs(coef.n) !== 1 || top.length === 0) top.unshift(num(Math.abs(coef.n)));
  if (coef.d !== 1) bottom.unshift(num(coef.d));
  const productOf = list => list.reduce((a, b) => bin('*', a, b));
  const body = bottom.length ? bin('/', productOf(top), productOf(bottom)) : productOf(top);
  return coef.n < 0 ? neg(body) : body;
}

/**
 * Pure function. Flattens a sum into like terms {coef, factors} (in order of first appearance) and a constant.
 * A term that is ±1 times a single sum is flattened into it: x - 1·(y + 1) -> x - y - 1. Other numbers are not
 * distributed (2(x + 1) stays), so that every subtree of the result is itself in normal form (idempotence).
 *
 * @param {object} node
 * @returns {{terms: {coef: object, factors: object[]}[], constant: {n: number, d: number}}}
 * @example sumTerms(bin('-', sym('x'), num(1))).constant // {n: -1, d: 1}
 */
function sumTerms(node) {
  const terms = new Map();
  let constant = q(0);
  const visit = (n, scale) => {
    if (n.type === 'bin' && (n.op === '+' || n.op === '-')) {
      visit(n.left, scale); visit(n.right, n.op === '-' ? qNeg(scale) : scale); return;
    }
    if (n.type === 'neg') { visit(n.arg, qNeg(scale)); return; }
    const {coef, factors} = productParts(n);
    const c = qMul(scale, coef);
    if (factors.length === 0) { constant = qAdd(constant, c); return; }
    const [first] = factors;
    const loneSum = factors.length === 1 && qValue(first.exp) === 1 && first.base.type === 'bin' && '+-'.includes(first.base.op);
    if (loneSum && Math.abs(qValue(coef)) === 1) {
      visit(first.base, c); return;
    }
    const key = keyOf(buildProduct(q(1), factors)), old = terms.get(key);
    terms.set(key, {coef: old ? qAdd(old.coef, c) : c, factors});
  };
  visit(node, q(1));
  return {terms: [...terms.values()].filter(t => t.coef.n !== 0), constant};
}

/**
 * Pure function. Rebuilds a sum from like terms: terms in order, the constant last, subtraction for negatives.
 *
 * @param {{terms: object[], constant: object}} parts
 * @returns {object}
 * @example buildSum({terms: [{coef: q(1), factors: [{base: sym('x'), exp: q(1)}]}], constant: q(-1)}) // bin('-', sym('x'), num(1))
 */
function buildSum({terms, constant}) {
  const all = constant.n === 0 ? terms : [...terms, {coef: constant, factors: []}];
  if (all.length === 0) return ZERO;
  return all.slice(1).reduce(
    (acc, t) => (t.coef.n < 0 ? bin('-', acc, buildProduct(qNeg(t.coef), t.factors)) : bin('+', acc, buildProduct(t.coef, t.factors))),
    buildProduct(all[0].coef, all[0].factors));
}

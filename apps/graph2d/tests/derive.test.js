import {test} from 'node:test';
import assert from 'node:assert/strict';
import {num, sym, bin, neg, call, cmp} from '../src/lib/math/ast.js';
import {derivative, simplify, substitute} from '../src/lib/math/derive.js';
import {integrate} from '../src/lib/math/numeric.js';

const x = sym('x'), y = sym('y'), t = sym('t'), n = sym('n');
const add = (a, b) => bin('+', a, b), sub = (a, b) => bin('-', a, b), mul = (a, b) => bin('*', a, b);
const div = (a, b) => bin('/', a, b), pow = (a, b) => bin('^', a, b), f1 = (name, a) => call(name, [a]);

// ---- A tiny tree-walking evaluator, for tests only ----

const MATH = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, cot: v => 1 / Math.tan(v), sec: v => 1 / Math.cos(v), csc: v => 1 / Math.sin(v),
  arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan, arccot: v => Math.atan(1 / v),
  arcsec: v => Math.acos(1 / v), arccsc: v => Math.asin(1 / v),
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, coth: v => 1 / Math.tanh(v), sech: v => 1 / Math.cosh(v),
  csch: v => 1 / Math.sinh(v), arcsinh: Math.asinh, arccosh: Math.acosh, arctanh: Math.atanh,
  arsinh: Math.asinh, arcosh: Math.acosh, artanh: Math.atanh,
  ln: Math.log, exp: Math.exp, sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, sign: Math.sign, sgn: Math.sign,
  floor: Math.floor, ceil: Math.ceil, round: Math.round, frac: v => v - Math.floor(v),
  nthroot: (v, k) => (v < 0 && k % 2 === 1 ? -((-v) ** (1 / k)) : v ** (1 / k)),
  mod: (a, b) => a - b * Math.floor(a / b), min: Math.min, max: Math.max, hypot: Math.hypot, atan2: Math.atan2,
  mean: (...a) => a.flat().reduce((s, v) => s + v, 0) / a.flat().length, total: (...a) => a.flat().reduce((s, v) => s + v, 0),
};
const CONSTANTS = {pi: Math.PI, e: Math.E, tau: 2 * Math.PI};

function evaluate(node, env) {
  const ev = m => evaluate(m, env);
  switch (node.type) {
    case 'num': return node.value;
    case 'sym': {
      const v = env[node.name] ?? CONSTANTS[node.name];
      if (v === undefined) throw new Error(`unbound ${node.name}`);
      return v;
    }
    case 'neg': return -ev(node.arg);
    case 'bin': {
      const a = ev(node.left), b = ev(node.right);
      return {'+': a + b, '-': a - b, '*': a * b, '/': a / b, '^': a ** b}[node.op];
    }
    case 'call': {
      const args = node.args.map(ev);
      let value;
      if (node.name === 'log') value = Math.log(args[0]) / Math.log(node.base ? ev(node.base) : 10);
      else if (node.name === 'arctan' && args.length === 2) value = Math.atan2(...args);
      else value = MATH[node.name](...args);
      return node.power ? value ** ev(node.power) : value;
    }
    case 'cmp': return node.ops.every((op, i) => {
      const a = ev(node.args[i]), b = ev(node.args[i + 1]);
      return {'<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b, '=': a === b}[op];
    });
    case 'and': return node.args.every(ev);
    case 'piecewise': {
      for (const c of node.cases) if (ev(c.cond)) return ev(c.value);
      return node.otherwise ? ev(node.otherwise) : NaN;
    }
    case 'sum': case 'prod': {
      let acc = node.type === 'sum' ? 0 : 1;
      for (let k = ev(node.lower); k <= ev(node.upper); k++) {
        const v = evaluate(node.body, {...env, [node.var]: k});
        acc = node.type === 'sum' ? acc + v : acc * v;
      }
      return acc;
    }
    case 'integral': return integrate(s => evaluate(node.body, {...env, [node.var]: s}), ev(node.lower), ev(node.upper));
    case 'list': case 'point': return node.items.map(ev);
    default: throw new Error(`test evaluator: ${node.type}`);
  }
}

const at = (node, xv, extra = {}) => evaluate(node, {x: xv, ...extra});

/** Five-point central difference with two step sizes; returns NaN when they disagree (not smooth there). */
function numericSlope(node, xv, extra = {}) {
  const g = v => at(node, v, extra);
  const five = h => (-g(xv + 2 * h) + 8 * g(xv + h) - 8 * g(xv - h) + g(xv - 2 * h)) / (12 * h);
  const h = 1e-3 * Math.max(1, Math.abs(xv));
  const a = five(h), b = five(h / 2);
  return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a)) ? b : NaN;
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let r = Math.imul(s ^ (s >>> 15), s | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Checks d/dx node against numeric slopes at random points; returns how many points were compared. */
function checkDerivative(node, {lo = -3, hi = 3, points = 40, extra = {}, seed = 1, minChecked = 5} = {}) {
  const d = derivative(node, 'x');
  const random = seeded(seed);
  let checked = 0;
  for (let i = 0; i < points; i++) {
    const xv = lo + (hi - lo) * random();
    const expected = numericSlope(node, xv, extra);
    if (!Number.isFinite(expected) || Math.abs(expected) > 1e6) continue;
    const got = at(d, xv, extra);
    assert.ok(Math.abs(got - expected) <= 1e-5 * Math.max(1, Math.abs(expected)),
      `d/dx ${JSON.stringify(node)} at x=${xv}: got ${got}, expected ${expected}; derivative ${JSON.stringify(d)}`);
    checked++;
  }
  assert.ok(checked >= minChecked, `only ${checked} points checked for ${JSON.stringify(node)}`);
  return checked;
}

// ---- Exact shapes ----

test('d/dx x^3 simplifies to 3x^2', () => {
  assert.deepEqual(derivative(pow(x, num(3)), 'x'), mul(num(3), pow(x, num(2))));
});

test('d/dx sin(2x) simplifies to 2cos(2x)', () => {
  assert.deepEqual(derivative(f1('sin', mul(num(2), x)), 'x'), mul(num(2), f1('cos', mul(num(2), x))));
});

test('exact shapes of common derivatives', () => {
  assert.deepEqual(derivative(num(5), 'x'), num(0));
  assert.deepEqual(derivative(y, 'x'), num(0));
  assert.deepEqual(derivative(x, 'x'), num(1));
  assert.deepEqual(derivative(f1('ln', x), 'x'), div(num(1), x));
  assert.deepEqual(derivative(f1('sqrt', x), 'x'), div(num(1), mul(num(2), f1('sqrt', x))));
  assert.deepEqual(derivative(div(num(1), x), 'x'), neg(div(num(1), pow(x, num(2)))));
  assert.deepEqual(derivative(f1('exp', x), 'x'), f1('exp', x));
  assert.deepEqual(derivative(pow(sym('e'), x), 'x'), pow(sym('e'), x));
  assert.deepEqual(derivative(add(mul(num(3), pow(x, num(2))), mul(num(2), x)), 'x'), add(mul(num(6), x), num(2)));
  assert.deepEqual(derivative(f1('cos', x), 'x'), neg(f1('sin', x)));
  // x^x -> x^x (ln(x) + 1)
  assert.deepEqual(derivative(pow(x, x), 'x'), mul(pow(x, x), add(f1('ln', x), num(1))));
  // sin^2 x -> 2 sin(x) cos(x)
  assert.deepEqual(derivative(call('sin', [x], {power: num(2)}), 'x'), mul(mul(num(2), f1('cos', x)), f1('sin', x)));
  assert.deepEqual(derivative(f1('abs', x), 'x'), f1('sign', x));
  // x/2 -> 1/2
  assert.deepEqual(derivative(div(x, num(2)), 'x'), div(num(1), num(2)));
});

// ---- Numeric checks of every rule ----

test('derivatives of all elementary built-ins match numeric slopes', () => {
  const u = add(mul(num(0.7), x), num(0.3));  // inner function to exercise the chain rule
  const domains = {
    arcsin: [-1.8, 0.95], arccos: [-1.8, 0.95], arcsec: [2, 6], arccsc: [2, 6], arccosh: [1.2, 6], arctanh: [-1.8, 0.95],
    arcosh: [1.2, 6], artanh: [-1.8, 0.95], ln: [0.1, 5], sqrt: [0.1, 5], log: [0.1, 5],
    coth: [0.2, 3], csch: [0.2, 3], cot: [0.2, 3], csc: [0.2, 3], sec: [-1.5, 1.5], tan: [-1.5, 1.5],
  };
  const names = ['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan', 'arccot', 'arcsec', 'arccsc',
    'sinh', 'cosh', 'tanh', 'coth', 'sech', 'csch', 'arcsinh', 'arccosh', 'arctanh', 'arsinh', 'arcosh', 'artanh',
    'ln', 'exp', 'sqrt', 'cbrt', 'abs', 'sign', 'sgn', 'floor', 'ceil', 'round', 'frac', 'log'];
  for (const name of names) {
    const [lo, hi] = domains[name] ?? [-3, 3];
    checkDerivative(f1(name, u), {lo, hi, seed: name.length});
  }
});

test('multi-argument built-ins and log bases', () => {
  checkDerivative(call('log', [x], {base: num(2)}), {lo: 0.1, hi: 5});
  checkDerivative(call('log', [mul(x, x)], {base: add(x, num(3))}), {lo: 0.1, hi: 5});
  checkDerivative(call('nthroot', [x, num(3)]), {lo: -4, hi: 4});
  checkDerivative(call('nthroot', [x, add(x, num(2))]), {lo: 0.2, hi: 4});
  checkDerivative(call('mod', [mul(num(3), x), num(2)]));
  checkDerivative(call('mod', [num(7), x]), {lo: 0.5, hi: 5});
  checkDerivative(call('min', [pow(x, num(2)), add(x, num(1))]));
  checkDerivative(call('max', [f1('sin', x), f1('cos', x), mul(num(0.1), x)]));
  checkDerivative(call('hypot', [x, mul(num(2), f1('sin', x))]));
  checkDerivative(call('atan2', [f1('sin', x), add(x, num(4))]));
  checkDerivative(call('arctan', [x, num(2)]));
  checkDerivative(call('sin', [x], {power: add(x, num(1))}), {lo: 0.1, hi: 3});
  // primed built-ins: sin'(2x) = cos(2x); ln''(x) = -1/x^2
  assert.deepEqual(derivative(call('sin', [mul(num(2), x)], {prime: 1}), 'x'), derivative(f1('cos', mul(num(2), x)), 'x'));
  assert.deepEqual(derivative(call('ln', [x], {prime: 2}), 'x'), derivative(neg(div(num(1), pow(x, num(2)))), 'x'));
});

test('power rules: x^n, a^x, x^x, u^v', () => {
  checkDerivative(pow(x, num(5)));
  checkDerivative(pow(x, neg(num(2))), {lo: 0.2, hi: 3});
  checkDerivative(pow(x, div(num(1), num(2))), {lo: 0.1, hi: 4});
  checkDerivative(pow(num(2), x));
  checkDerivative(pow(sym('pi'), mul(num(2), x)));
  checkDerivative(pow(x, x), {lo: 0.1, hi: 3});
  checkDerivative(pow(add(x, num(4)), f1('sin', x)));
});

test('piecewise: every branch is checked', () => {
  const node = {type: 'piecewise', cases: [
    {cond: cmp(['<'], [x, num(-1)]), value: pow(x, num(3))},
    {cond: cmp(['<', '<'], [num(-1), x, num(1)]), value: f1('sin', mul(num(3), x))},
  ], otherwise: f1('exp', neg(x))};
  checkDerivative(node, {lo: -3, hi: -1.05});
  checkDerivative(node, {lo: -0.95, hi: 0.95});
  checkDerivative(node, {lo: 1.05, hi: 3});
  const restricted = {type: 'piecewise', cases: [{cond: cmp(['<'], [x, num(0)]), value: x}], otherwise: null};
  const d = derivative(restricted, 'x');
  assert.equal(at(d, -1), 1);
  assert.ok(Number.isNaN(at(d, 1)));
});

test('sum and product with bound variables', () => {
  const sum = {type: 'sum', var: 'n', lower: num(1), upper: num(5), body: div(pow(x, n), n)};
  checkDerivative(sum);
  // the bound variable shadows x: sum_{x=1}^{3} x does not depend on x
  assert.deepEqual(derivative({type: 'sum', var: 'x', lower: num(1), upper: num(3), body: x}, 'x'), num(0));
  const prod = {type: 'prod', var: 'n', lower: num(1), upper: num(4), body: add(x, n)};
  checkDerivative(prod);
  // product with a zero factor at x = -2: exact form still gives the right slope there
  const d = derivative(prod, 'x');
  assert.ok(Math.abs(at(d, -2) - (-1) * 1 * 2) < 1e-12);  // (x+1)(x+3)(x+4) at -2 = -1·1·2
});

test('integral: fundamental theorem and differentiation under the integral', () => {
  const upper = {type: 'integral', var: 't', lower: num(0), upper: x, body: f1('sin', pow(t, num(2)))};
  assert.deepEqual(derivative(upper, 'x'), f1('sin', pow(x, num(2))));
  checkDerivative(upper);
  const both = {type: 'integral', var: 't', lower: f1('sin', x), upper: pow(x, num(2)), body: f1('exp', mul(t, x))};
  checkDerivative(both, {lo: -1.5, hi: 1.5, points: 20});
  // bound variable named x: only the limits depend on the outer x
  const shadow = {type: 'integral', var: 'x', lower: num(0), upper: x, body: pow(x, num(2))};
  assert.deepEqual(derivative(shadow, 'x'), pow(x, num(2)));
});

test('nested derivative nodes, points and lists', () => {
  const inner = {type: 'deriv', var: 'x', order: 1, body: pow(x, num(4))};
  assert.deepEqual(derivative(inner, 'x'), mul(num(12), pow(x, num(2))));
  const second = {type: 'deriv', var: 'x', order: 2, body: f1('sin', x)};
  assert.deepEqual(derivative(second, 'x'), neg(f1('cos', x)));
  // d/dx of d/dt (t·x) = d/dx x = 1
  assert.deepEqual(derivative({type: 'deriv', var: 't', order: 1, body: mul(t, x)}, 'x'), num(1));
  assert.deepEqual(derivative({type: 'point', items: [x, pow(x, num(2))]}, 'x'),
    {type: 'point', items: [num(1), mul(num(2), x)]});
  assert.deepEqual(derivative({type: 'list', items: [num(3), mul(num(4), x)]}, 'x'), {type: 'list', items: [num(0), num(4)]});
  checkDerivative(call('mean', [{type: 'list', items: [x, pow(x, num(2)), f1('sin', x)]}]));
});

test('unknown and non-differentiable calls throw', () => {
  assert.throws(() => derivative(call('f', [x]), 'x'), /Cannot differentiate f/);
  assert.throws(() => derivative(call('gcd', [x, num(4)]), 'x'), /Cannot differentiate gcd/);
  assert.throws(() => derivative({type: 'factorial', arg: x}, 'x'), /Cannot differentiate factorial/);
  // ... but a constant call is fine
  assert.deepEqual(derivative(call('gcd', [num(6), num(4)]), 'x'), num(0));
  assert.deepEqual(derivative(call('f', [y]), 'x'), num(0));
});

// ---- Random expressions: derivative and simplify by value, simplify idempotent ----

const UNARY = ['sin', 'cos', 'exp', 'arctan', 'sinh', 'tanh', 'sqrt', 'ln', 'abs', 'cbrt'];

function randomTree(random, depth) {
  const r = random();
  if (depth <= 0 || r < 0.2) {
    const leaf = random();
    if (leaf < 0.5) return x;
    if (leaf < 0.6) return y;
    if (leaf < 0.65) return sym('pi');
    return num(Math.floor(random() * 7) - 2);
  }
  if (r < 0.35) return f1(UNARY[Math.floor(random() * UNARY.length)], randomTree(random, depth - 1));
  if (r < 0.42) return neg(randomTree(random, depth - 1));
  if (r < 0.5) return pow(randomTree(random, depth - 1), num(Math.floor(random() * 5) - 1));
  const op = ['+', '-', '*', '/', '*', '+'][Math.floor(random() * 6)];
  return bin(op, randomTree(random, depth - 1), randomTree(random, depth - 1));
}

test('random expressions: derivative matches numeric slope', () => {
  const random = seeded(7);
  let compared = 0;
  for (let i = 0; i < 400; i++) {
    const tree = randomTree(random, 4);
    const d = derivative(tree, 'x');
    for (let k = 0; k < 6; k++) {
      const xv = 6 * random() - 3, yv = 0.5 + random();
      const expected = numericSlope(tree, xv, {y: yv});
      if (!Number.isFinite(expected) || Math.abs(expected) > 1e5) continue;
      const got = at(d, xv, {y: yv});
      assert.ok(Math.abs(got - expected) <= 1e-5 * Math.max(1, Math.abs(expected)),
        `${JSON.stringify(tree)} at ${xv}: ${got} vs ${expected}`);
      compared++;
    }
  }
  assert.ok(compared > 800, `compared ${compared}`);
});

test('random expressions: simplify preserves value where defined and is idempotent', () => {
  const random = seeded(11);
  let compared = 0;
  for (let i = 0; i < 1500; i++) {
    const tree = randomTree(random, 5);
    const s = simplify(tree);
    assert.deepEqual(simplify(s), s, `not idempotent: ${JSON.stringify(tree)}`);
    for (let k = 0; k < 5; k++) {
      const xv = 8 * random() - 4, yv = 3 * random() - 1.5;
      const a = at(tree, xv, {y: yv});
      if (!Number.isFinite(a)) continue;
      const b = at(s, xv, {y: yv});
      assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a)), `${JSON.stringify(tree)} -> ${JSON.stringify(s)} at ${xv}: ${a} vs ${b}`);
      compared++;
    }
  }
  assert.ok(compared > 3000, `compared ${compared}`);
});

test('random derivatives are idempotent under simplify', () => {
  const random = seeded(13);
  for (let i = 0; i < 300; i++) {
    const d = derivative(randomTree(random, 4), 'x');
    assert.deepEqual(simplify(d), d);
  }
});

// ---- Simplify shapes ----

test('simplify: basic identities and canonical forms', () => {
  assert.deepEqual(simplify(add(num(0), x)), x);
  assert.deepEqual(simplify(mul(x, num(1))), x);
  assert.deepEqual(simplify(mul(x, num(0))), num(0));
  assert.deepEqual(simplify(pow(x, num(1))), x);
  assert.deepEqual(simplify(pow(x, num(0))), num(1));
  assert.deepEqual(simplify(neg(neg(x))), x);
  assert.deepEqual(simplify(mul(num(2), mul(num(3), x))), mul(num(6), x));
  assert.deepEqual(simplify(mul(x, x)), pow(x, num(2)));
  assert.deepEqual(simplify(mul(pow(x, num(2)), pow(x, num(3)))), pow(x, num(5)));
  assert.deepEqual(simplify(add(mul(num(2), x), mul(num(3), x))), mul(num(5), x));
  assert.deepEqual(simplify(mul(f1('sin', x), num(2))), mul(num(2), f1('sin', x)));
  assert.deepEqual(simplify(sub(x, neg(y))), add(x, y));
  assert.deepEqual(simplify(add(num(2), num(3))), num(5));
  assert.deepEqual(simplify(div(num(6), num(4))), div(num(3), num(2)));
  assert.deepEqual(simplify(div(pow(x, num(2)), x)), x);
  assert.deepEqual(simplify(div(div(x, y), num(2))), div(x, mul(num(2), y)));
  assert.deepEqual(simplify(sub(x, x)), num(0));
  assert.deepEqual(simplify(mul(f1('sqrt', x), f1('sqrt', x))), x);
  assert.deepEqual(simplify(sub(mul(num(3), x), mul(num(1), add(x, num(1))))), sub(mul(num(2), x), num(1)));
  assert.deepEqual(simplify(add(mul(num(2), add(x, num(1))), x)), add(mul(num(2), add(x, num(1))), x));
  assert.deepEqual(simplify(f1('sqrt', num(9))), num(3));
  assert.deepEqual(simplify(f1('ln', sym('e'))), num(1));
  assert.deepEqual(simplify(f1('sqrt', num(2))), f1('sqrt', num(2)));
  assert.deepEqual(simplify(pow(num(2), num(10))), num(1024));
  assert.deepEqual(simplify(mul(pow(mul(num(2), x), num(2)), num(3))), mul(num(12), pow(x, num(2))));
});

test('simplify keeps non-integer powers of products and decimals intact', () => {
  // (xy)^(1/2) must not split into sqrt(x)·sqrt(y): different at x = y = -1
  assert.deepEqual(simplify(pow(mul(x, y), div(num(1), num(2)))), f1('sqrt', mul(x, y)));
  assert.deepEqual(simplify(mul(num(0.5), x)), mul(num(0.5), x));
  assert.deepEqual(simplify(div(num(1), num(0))), div(num(1), num(0)));
});

// ---- Substitute ----

test('substitute replaces free symbols and respects binders', () => {
  assert.deepEqual(substitute(add(x, mul(num(2), x)), 'x', y), add(y, mul(num(2), y)));
  const sum = {type: 'sum', var: 'n', lower: num(1), upper: x, body: mul(n, x)};
  assert.deepEqual(substitute(sum, 'x', num(3)), {...sum, upper: num(3), body: mul(n, num(3))});
  assert.deepEqual(substitute(sum, 'n', num(3)), sum);
  // capture avoidance: substituting x := n renames the bound n
  const renamed = substitute(sum, 'x', n);
  assert.equal(renamed.var, 'n_1');
  assert.equal(evaluate(renamed, {n: 2}), evaluate(sum, {x: 2}));
  const integral = {type: 'integral', var: 't', lower: num(0), upper: x, body: mul(t, y)};
  assert.deepEqual(substitute(integral, 't', num(9)), integral);
  const comp = {type: 'comprehension', body: mul(n, x), bindings: [{name: 'n', list: {type: 'list', items: [x]}}]};
  assert.deepEqual(substitute(comp, 'x', num(2)),
    {type: 'comprehension', body: mul(n, num(2)), bindings: [{name: 'n', list: {type: 'list', items: [num(2)]}}]});
  // a derivative node with the substituted variable is evaluated at the replacement
  assert.deepEqual(simplify(substitute({type: 'deriv', var: 'x', order: 1, body: pow(x, num(2))}, 'x', num(3))), num(6));
});

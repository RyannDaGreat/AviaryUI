import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseLatex, ParseError, splitLetterRun} from '../src/lib/math/parse.js';
import {num, sym, bin, neg, call, cmp, walk} from '../src/lib/math/ast.js';

// Shorthands for expected trees.
const [x, y, t, a, b, c, n, L, P, d] = ['x', 'y', 't', 'a', 'b', 'c', 'n', 'L', 'P', 'd'].map(sym);
const N = num;
const add = (l, r) => bin('+', l, r), sub = (l, r) => bin('-', l, r), mul = (l, r) => bin('*', l, r);
const div = (l, r) => bin('/', l, r), pow = (l, r) => bin('^', l, r);
const eq = (l, r) => cmp(['='], [l, r]), lt = (l, r) => cmp(['<'], [l, r]);
const fn = (name, ...args) => call(name, args);
const list = (...items) => ({type: 'list', items});
const point = (p, q) => ({type: 'point', items: [p, q]});
const range = (start, step, end) => ({type: 'range', start, step, end});
const piecewise = (cases, otherwise = null) => ({type: 'piecewise', cases: cases.map(([cond, value]) => ({cond, value})), otherwise});
const DEG = div(sym('pi'), N(180));

const CASES = [
  // numbers and names
  ['3', N(3)], ['3.14', N(3.14)], ['.5', N(0.5)], ['0.25', N(0.25)], ['1000', N(1000)],
  ['x', x], ['x_1', sym('x_1')], ['a_{1}', sym('a_1')], ['x_{12}', sym('x_12')], ['a_{bc}', sym('a_bc')],
  ['a_12', mul(sym('a_1'), N(2))], ['\\theta', sym('theta')], ['\\varphi', sym('phi')], ['\\pi', sym('pi')],
  ['\\tau', sym('tau')], ['\\alpha_1', sym('alpha_1')], ['\\exponentialE', sym('e')], ['\\Delta', sym('Delta')],
  ['a_{\\alpha}', sym('a_alpha')], ['\\infty', N(Infinity)],
  // implicit multiplication
  ['2x', mul(N(2), x)], ['xy', mul(x, y)], ['2\\pi r', mul(mul(N(2), sym('pi')), sym('r'))],
  ['x^2y', mul(pow(x, N(2)), y)], ['(x+1)(x-1)', mul(add(x, N(1)), sub(x, N(1)))], ['2(x+1)', mul(N(2), add(x, N(1)))],
  ['\\frac{1}{2}x', mul(div(N(1), N(2)), x)], ['x\\sin x', mul(x, fn('sin', x))], ['ab_{1}', mul(a, sym('b_1'))],
  ['2\\left(x\\right)', mul(N(2), x)], ['x2', mul(x, N(2))], ['2.5x', mul(N(2.5), x)],
  // precedence
  ['-x^2', neg(pow(x, N(2)))], ['1+2\\cdot3', add(N(1), mul(N(2), N(3)))], ['1-2-3', sub(sub(N(1), N(2)), N(3))],
  ['2^{3^{2}}', pow(N(2), pow(N(3), N(2)))], ['2^3^2', pow(N(2), pow(N(3), N(2)))], ['-2x', mul(neg(N(2)), x)],
  ['a-b+c', add(sub(a, b), c)], ['a/b/c', div(div(a, b), c)], ['2\\cdot3', mul(N(2), N(3))], ['2\\times3', mul(N(2), N(3))],
  ['6\\div2', div(N(6), N(2))], ['2*3', mul(N(2), N(3))], ['2^-1', pow(N(2), neg(N(1)))], ['2^{-1}', pow(N(2), neg(N(1)))],
  ['--x', neg(neg(x))], ['+x', x], ['2\\cdot-3', mul(N(2), neg(N(3)))], ['x^{2}!', {type: 'factorial', arg: pow(x, N(2))}],
  ['{x+1}^2', pow(add(x, N(1)), N(2))], ['e^{-x^2}', pow(sym('e'), neg(pow(x, N(2))))], ['x^ab', mul(pow(x, a), b)],
  // letter runs
  ['xsinx', mul(x, fn('sin', x))], ['sinx', fn('sin', x)], ['mean(L)', fn('mean', L)], ['coshx', fn('cosh', x)],
  ['arcsinh(x)', fn('arcsinh', x)], ['max(a,b)', fn('max', a, b)], ['exp(x)', fn('exp', x)], ['ex', mul(sym('e'), x)],
  ['nCr(n,2)', fn('nCr', n, N(2))],
  // built-in functions
  ['\\sin x', fn('sin', x)], ['\\sin 2x', fn('sin', mul(N(2), x))], ['\\sin x\\cos x', mul(fn('sin', x), fn('cos', x))],
  ['\\sin^{2}x', call('sin', [x], {power: N(2)})], ['\\sin^2x', call('sin', [x], {power: N(2)})],
  ['\\sin^{-1}x', fn('arcsin', x)], ['\\cosh^{-1}x', fn('arccosh', x)], ['\\ln x^2', fn('ln', pow(x, N(2)))],
  ['\\log_{2}8', call('log', [N(8)], {base: N(2)})], ['\\log_2\\left(x\\right)', call('log', [x], {base: N(2)})],
  ['\\sin\\left(x\\right)', fn('sin', x)], ['\\max\\left(a,b\\right)', fn('max', a, b)],
  ['\\sin(x)^2', pow(fn('sin', x), N(2))], ['\\sin x+1', add(fn('sin', x), N(1))], ['\\sin -x', fn('sin', neg(x))],
  ['\\sin\\cos x', fn('sin', fn('cos', x))], ['\\operatorname{mean}\\left(L\\right)', fn('mean', L)],
  ['\\mathrm{mean}(L)', fn('mean', L)], ['\\sqrt{x}', fn('sqrt', x)], ['\\sqrt x', fn('sqrt', x)],
  ['\\sqrt[3]{x}', fn('nthroot', x, N(3))], ['\\sin\\theta', fn('sin', sym('theta'))], ['\\sin x\\cdot y', mul(fn('sin', x), y)],
  ['\\sin\\left(x\\right)y', mul(fn('sin', x), y)], ['\\operatorname{abc}(x)', fn('abc', x)], ['\\exp x', fn('exp', x)],
  ['\\sin\\frac{x}{2}', fn('sin', div(x, N(2)))], ['2\\sin x\\cos x', mul(mul(N(2), fn('sin', x)), fn('cos', x))],
  ['\\operatorname{sign}(x)', fn('sign', x)], ['\\operatorname{\\mathrm{abs}}\\left(x\\right)', fn('abs', x)],
  ['30\\degree', mul(N(30), DEG)], ['\\sin\\left(30\\degree\\right)', fn('sin', mul(N(30), DEG))],
  ['0<x<3\\land y<x', {type: 'and', args: [cmp(['<', '<'], [N(0), x, N(3)]), lt(y, x)]}], ['\\ln\\left|x\\right|', fn('ln', fn('abs', x))],
  // user functions
  ['f(x)', fn('f', x)], ['f\\left(x\\right)', fn('f', x)], ["f'(x)", call('f', [x], {prime: 1})],
  ["f''(x)", call('f', [x], {prime: 2})], ['f^{\\prime}(x)', call('f', [x], {prime: 1})],
  ['f^{\\prime\\prime}(x)', call('f', [x], {prime: 2})], ['f^\\prime \\left(x\\right)', call('f', [x], {prime: 1})],
  ['f^\\doubleprime(x)', call('f', [x], {prime: 2})],
  ['f_1(x)', fn('f_1', x)], ['f(a,b)', fn('f', a, b)], ['a(x+1)', fn('a', add(x, N(1)))],
  ['\\pi(x+1)', mul(sym('pi'), add(x, N(1)))], ['e(x)', mul(sym('e'), x)],
  // points and grouping
  ['(1,2)', point(N(1), N(2))], ['\\left(a,b\\right)', point(a, b)], ['(x)', x], ['\\mleft(x\\mright)', x],
  ['\\left(\\cos t,\\sin t\\right)', point(fn('cos', t), fn('sin', t))], ['P=\\left(1,2\\right)', eq(P, point(N(1), N(2)))],
  ['f((1,2))', fn('f', point(N(1), N(2)))],
  // lists, ranges, indexing, members, comprehensions
  ['\\left[1,2,3\\right]', list(N(1), N(2), N(3))], ['[]', list()], ['[1...10]', range(N(1), null, N(10))],
  ['[1,3,...,11]', range(N(1), sub(N(3), N(1)), N(11))], ['\\left[1\\ldots10\\right]', range(N(1), null, N(10))],
  ['[1,...,10]', range(N(1), null, N(10))], ['\\left\\lbrack 1,2\\right\\rbrack', list(N(1), N(2))],
  ['\\lbrack1,2\\rbrack', list(N(1), N(2))], ['[1.5...3]', range(N(1.5), null, N(3))],
  ['L\\left[2\\right]', {type: 'index', object: L, index: N(2)}],
  ['L[2...4]', {type: 'index', object: L, index: range(N(2), null, N(4))}],
  ['L[1,3]', {type: 'index', object: L, index: list(N(1), N(3))}],
  ['L[L>2]', {type: 'index', object: L, index: cmp(['>'], [L, N(2)])}],
  ['P.x', {type: 'member', object: P, name: 'x'}], ['P.y', {type: 'member', object: P, name: 'y'}],
  ['(1,2).x', {type: 'member', object: point(N(1), N(2)), name: 'x'}], ['2[1,2]', mul(N(2), list(N(1), N(2)))],
  ['\\left[\\left(n,n^2\\right)\\operatorname{for}n=\\left[1...10\\right]\\right]',
    {type: 'comprehension', body: point(n, pow(n, N(2))), bindings: [{name: 'n', list: range(N(1), null, N(10))}]}],
  ['\\left[n^2\\ \\mathrm{for}\\ n=\\left[1,2\\right]\\right]',
    {type: 'comprehension', body: pow(n, N(2)), bindings: [{name: 'n', list: list(N(1), N(2))}]}],
  ['[a+b for a=[1...3],b=[1,2]]', {type: 'comprehension', body: add(a, b),
    bindings: [{name: 'a', list: range(N(1), null, N(3))}, {name: 'b', list: list(N(1), N(2))}]}],
  ['[n\\text{for}n=L]', {type: 'comprehension', body: n, bindings: [{name: 'n', list: L}]}],
  // piecewise and restrictions
  ['\\left\\{x<0:-x,x\\ge0:x^{2}\\right\\}', piecewise([[lt(x, N(0)), neg(x)], [cmp(['>='], [x, N(0)]), pow(x, N(2))]])],
  ['\\left\\{x<0:1,2\\right\\}', piecewise([[lt(x, N(0)), N(1)]], N(2))],
  ['\\left\\{0<x<2\\right\\}', piecewise([[cmp(['<', '<'], [N(0), x, N(2)]), N(1)]])],
  ['\\left\\{x>0,y>0\\right\\}', piecewise([[{type: 'and', args: [cmp(['>'], [x, N(0)]), cmp(['>'], [y, N(0)])]}, N(1)]])],
  ['\\left\\{x>0,y>0:5\\right\\}', piecewise([[{type: 'and', args: [cmp(['>'], [x, N(0)]), cmp(['>'], [y, N(0)])]}, N(5)]])],
  ['x^{2}\\left\\{0<x<2\\right\\}', mul(pow(x, N(2)), piecewise([[cmp(['<', '<'], [N(0), x, N(2)]), N(1)]]))],
  ['\\{x<0:1\\}', piecewise([[lt(x, N(0)), N(1)]])], ['\\lbrace x<0\\rbrace', piecewise([[lt(x, N(0)), N(1)]])],
  ['\\left\\{x<0\\colon1\\right\\}', piecewise([[lt(x, N(0)), N(1)]])],
  ['\\left\\{x<0:1,x>2,5\\right\\}', piecewise([[lt(x, N(0)), N(1)], [cmp(['>'], [x, N(2)]), N(1)]], N(5))],
  // derivatives
  ['\\frac{d}{dx}f(x)', {type: 'deriv', body: fn('f', x), var: 'x', order: 1}],
  ['\\frac{d}{dx}\\left(x^2\\right)', {type: 'deriv', body: pow(x, N(2)), var: 'x', order: 1}],
  ['\\frac{d^{2}}{dx^{2}}x^3', {type: 'deriv', body: pow(x, N(3)), var: 'x', order: 2}],
  ['\\frac{d^2}{dx^2}x^3', {type: 'deriv', body: pow(x, N(3)), var: 'x', order: 2}],
  ['\\frac{\\mathrm{d}}{\\mathrm{d}x}x^2', {type: 'deriv', body: pow(x, N(2)), var: 'x', order: 1}],
  ['\\frac{\\differentialD}{\\differentialD x}x', {type: 'deriv', body: x, var: 'x', order: 1}],
  ['\\frac{\\operatorname{d}}{\\operatorname{d}t}t', {type: 'deriv', body: t, var: 't', order: 1}],
  ['\\frac{d}{dt}t\\sin t', {type: 'deriv', body: mul(t, fn('sin', t)), var: 't', order: 1}],
  ['\\frac{d}{dx}x^2+1', add({type: 'deriv', body: pow(x, N(2)), var: 'x', order: 1}, N(1))],
  ['\\frac{d}{d\\theta}\\theta', {type: 'deriv', body: sym('theta'), var: 'theta', order: 1}],
  ['\\frac{d}{2}', div(d, N(2))], ['\\frac{dy}{dx}', div(mul(d, y), mul(d, x))],
  // integrals
  ['\\int_0^1x^2dx', {type: 'integral', lower: N(0), upper: N(1), body: pow(x, N(2)), var: 'x'}],
  ['\\int_{0}^{x}t^{2}dt', {type: 'integral', lower: N(0), upper: x, body: pow(t, N(2)), var: 't'}],
  ['\\int_0^1x+1dx', {type: 'integral', lower: N(0), upper: N(1), body: add(x, N(1)), var: 'x'}],
  ['\\int_0^1x\\,dx+1', add({type: 'integral', lower: N(0), upper: N(1), body: x, var: 'x'}, N(1))],
  ['\\int_{0}^{\\pi}\\sin x\\,dx', {type: 'integral', lower: N(0), upper: sym('pi'), body: fn('sin', x), var: 'x'}],
  ['\\int_0^1\\int_0^1xy\\,dx\\,dy', {type: 'integral', lower: N(0), upper: N(1), var: 'y',
    body: {type: 'integral', lower: N(0), upper: N(1), body: mul(x, y), var: 'x'}}],
  ['\\int_0^1dx', {type: 'integral', lower: N(0), upper: N(1), body: N(1), var: 'x'}],
  ['\\int^{1}_{0}t\\,d\\theta', {type: 'integral', lower: N(0), upper: N(1), body: t, var: 'theta'}],
  ['\\int_0^1 xdx', {type: 'integral', lower: N(0), upper: N(1), body: x, var: 'x'}],
  ['\\int_0^1x\\mathrm{d}x', {type: 'integral', lower: N(0), upper: N(1), body: x, var: 'x'}],
  ['\\int_0^1\\sin(x)dx', {type: 'integral', lower: N(0), upper: N(1), body: fn('sin', x), var: 'x'}],
  // sums and products
  ['\\sum_{n=1}^{10}\\frac{1}{n}', {type: 'sum', var: 'n', lower: N(1), upper: N(10), body: div(N(1), n)}],
  ['\\sum_{n=1}^{N}\\frac{\\sin((2n-1)x)}{2n-1}', {type: 'sum', var: 'n', lower: N(1), upper: sym('N'),
    body: div(fn('sin', mul(sub(mul(N(2), n), N(1)), x)), sub(mul(N(2), n), N(1)))}],
  ['\\prod_{k=1}^{5}k', {type: 'prod', var: 'k', lower: N(1), upper: N(5), body: sym('k')}],
  ['\\sum_{n=1}^{3}n+1', add({type: 'sum', var: 'n', lower: N(1), upper: N(3), body: n}, N(1))],
  ['\\sum_{n=1}^{3}n^2x', {type: 'sum', var: 'n', lower: N(1), upper: N(3), body: mul(pow(n, N(2)), x)}],
  ['\\sum^{3}_{n=0}n', {type: 'sum', var: 'n', lower: N(0), upper: N(3), body: n}],
  // misc operators
  ['30^{\\circ}', mul(N(30), DEG)], ['30^\\circ', mul(N(30), DEG)], ['x!', {type: 'factorial', arg: x}],
  ['(n+1)!', {type: 'factorial', arg: add(n, N(1))}], ['\\binom{n}{k}', fn('nCr', n, sym('k'))],
  ['|x|', fn('abs', x)], ['\\left|x\\right|', fn('abs', x)], ['\\left\\lvert x\\right\\rvert', fn('abs', x)],
  ['\\lvert x\\rvert', fn('abs', x)], ['|x|+|y|=1', eq(add(fn('abs', x), fn('abs', y)), N(1))],
  ['||x|-2|', fn('abs', sub(fn('abs', x), N(2)))], ['|x||y|', mul(fn('abs', x), fn('abs', y))],
  ['|-x|', fn('abs', neg(x))], ['|2x|', fn('abs', mul(N(2), x))], ['\\left|\\left|x\\right|-1\\right|', fn('abs', sub(fn('abs', x), N(1)))],
  ['\\lfloor x\\rfloor', fn('floor', x)], ['\\left\\lceil x\\right\\rceil', fn('ceil', x)],
  ['\\mathbf{x}', x], ['\\, x \\; + \\: 1 \\!', add(x, N(1))], ['~x', x], ['\\displaystyle x', x],
  ['\\textcolor{red}{x}', x], ['\\left.x\\right|', x],
  // comparisons
  ['x\\le1', cmp(['<='], [x, N(1)])], ['x\\leq1', cmp(['<='], [x, N(1)])], ['x\\ge1', cmp(['>='], [x, N(1)])],
  ['x\\geq1', cmp(['>='], [x, N(1)])], ['x\\lt1', lt(x, N(1))], ['x\\gt1', cmp(['>'], [x, N(1)])], ['x<1', lt(x, N(1))],
  ['x>1', cmp(['>'], [x, N(1)])], ['x<=1', cmp(['<='], [x, N(1)])], ['x>=1', cmp(['>='], [x, N(1)])],
  ['0<x\\le2', cmp(['<', '<='], [N(0), x, N(2)])], ['x≤1', cmp(['<='], [x, N(1)])],
  // regression
  ['y_1\\~mx_1+b', {type: 'regress', left: sym('y_1'), right: add(mul(sym('m'), sym('x_1')), b)}],
  ['y_{1}\\sim mx_{1}+b', {type: 'regress', left: sym('y_1'), right: add(mul(sym('m'), sym('x_1')), b)}],
  ['y_1\\sim ax_1^2+bx_1+c', {type: 'regress', left: sym('y_1'),
    right: add(add(mul(a, pow(sym('x_1'), N(2))), mul(b, sym('x_1'))), c)}],
  // Desmos favourites
  ['y=x^2', eq(y, pow(x, N(2)))], ['f(x)=\\sin(x)', eq(fn('f', x), fn('sin', x))],
  ['x^2+y^2=25', eq(add(pow(x, N(2)), pow(y, N(2))), N(25))], ['r=1+\\cos\\theta', eq(sym('r'), add(N(1), fn('cos', sym('theta'))))],
  ['y<2x+1', lt(y, add(mul(N(2), x), N(1)))], ['y=\\frac{\\sin x}{x}', eq(y, div(fn('sin', x), x))],
  ['\\left|x\\right|+\\left|y\\right|\\le1', cmp(['<='], [add(fn('abs', x), fn('abs', y)), N(1)])],
  ['f\\left(x\\right)=\\left\\{x<0:-x,x^{2}\\right\\}', eq(fn('f', x), piecewise([[lt(x, N(0)), neg(x)]], pow(x, N(2))))],
  ['a=3', eq(a, N(3))], ['y=a\\sin\\left(bx+c\\right)', eq(y, mul(a, fn('sin', add(mul(b, x), c))))],
  ['L=\\left[1,2,3\\right]', eq(L, list(N(1), N(2), N(3)))], ['\\frac{d}{dx}\\left(x^3\\right)', {type: 'deriv', body: pow(x, N(3)), var: 'x', order: 1}],
  ['\\int_0^1x^2dx', {type: 'integral', lower: N(0), upper: N(1), body: pow(x, N(2)), var: 'x'}],
  ['y=\\sum_{n=1}^{5}\\frac{\\sin\\left(\\left(2n-1\\right)x\\right)}{2n-1}', eq(y, {type: 'sum', var: 'n', lower: N(1),
    upper: N(5), body: div(fn('sin', mul(sub(mul(N(2), n), N(1)), x)), sub(mul(N(2), n), N(1)))})],
  ['\\left(t\\cos t, t\\sin t\\right)', point(mul(t, fn('cos', t)), mul(t, fn('sin', t)))],
  ['x=\\sin y', eq(x, fn('sin', y))], ['\\sin\\left(x\\right)=\\cos\\left(y\\right)', eq(fn('sin', x), fn('cos', y))],
  ['y=2^x', eq(y, pow(N(2), x))], ['y=e^{-x^2}', eq(y, pow(sym('e'), neg(pow(x, N(2)))))],
];

for (const [latex, expected] of CASES) {
  test(`parses ${latex}`, () => assert.deepEqual(parseLatex(latex), expected));
}

test('empty input gives null', () => {
  for (const s of ['', '   ', '\\ ', '\\,\\;', '\n\t', null, undefined]) assert.equal(parseLatex(s), null);
});

test('splitLetterRun splits greedily into built-in names', () => {
  assert.deepEqual(splitLetterRun('xsinx'), ['x', 'sin', 'x']);
  assert.deepEqual(splitLetterRun('arcsinh'), ['arcsinh']);
  assert.deepEqual(splitLetterRun('signx'), ['sign', 'x']);
  assert.deepEqual(splitLetterRun('abc'), ['a', 'b', 'c']);
  assert.deepEqual(splitLetterRun('nfor'), ['n', 'for']);
});

const ERRORS = [
  ['(', 'Missing closing bracket', 0], [')', "Unexpected ')'", 0], ['x+', 'Incomplete expression', 2],
  ['\\frac{1}{}', 'Missing argument of \\frac'], ['\\frac{1}', 'Missing argument of \\frac'],
  ['\\foo', 'Unknown command \\foo', 0], ['\\left(x\\right]', 'Mismatched brackets'], ['x\\ne1', "'≠' is not supported", 1],
  ['\\int x dx', 'Only definite integrals are supported'], ['\\int_0^1x^2', 'Missing dx at the end of the integral'],
  ['\\sin', 'Missing argument of sin'], ['\\placeholder{}', 'Incomplete expression', 0],
  ['x+\\placeholder{}', 'Incomplete expression', 2], ["f'", "Expected ( after f'"], ['x^{}', 'Missing exponent'],
  ['[1,2,...]', 'Ranges look like [1...10] or [1,3,...,11]'], ['\\left\\{\\right\\}', 'Empty braces'],
  ['P.z', 'Unknown member .z'], ['()', 'Empty parentheses'], ['(1,2,3)', 'A point has 2 coordinates'],
  ['|x', 'Missing closing |', 0], ['#', "Unexpected character '#'", 0], ['\\sum n', '\\sum needs limits like _{n=1}^{10}'],
  ['\\sum_{1}^{2}n', 'The lower limit of \\sum must look like n=1'], ['\\coth^{-1}x', 'coth has no inverse function'],
  ['x+(', 'Missing closing bracket', 2], ['a\\to a+1', 'Actions (→) are not supported'], ['x,y', "Unexpected ','", 1],
  ['\\left\\{1,x<0\\right\\}', 'Only the last piece may omit a condition'], ['\\sin_2x', 'Only log takes a base'],
  ['\\left\\langle x\\right\\rangle', 'Unsupported bracket \\langle'], ['\\frac{d^2}{dx}x', 'The orders of d and dx do not match'],
  ['x=', 'Incomplete expression'], ['\\sqrt{}', 'Missing argument of \\sqrt'], ['[1 for x]', "Expected '=' after x"],
  ['\\left\\{5\\right\\}', 'Braces need a condition, like \\{x<1\\}'], ['\\left(', 'Missing closing bracket', 0],
];

for (const [latex, message, position] of ERRORS) {
  test(`error for ${latex}`, () => {
    assert.throws(() => parseLatex(latex), err => {
      assert.ok(err instanceof ParseError, `expected ParseError, got ${err}`);
      assert.equal(err.message, message);
      if (position !== undefined) assert.equal(err.position, position);
      return true;
    });
  });
}

/**
 * Near-pure function (advances its own PRNG state). Mulberry32: a small seeded random generator, so the fuzz test
 * is reproducible.
 *
 * @param {number} seed
 * @returns {() => number} uniform in [0, 1)
 * @example mulberry32(1)() // 0.6270739405881613
 */
function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const FUZZ_PIECES = ['x', 'y', '2', '3', '.', '+', '-', '*', '/', '^', '_', '(', ')', '[', ']', '{', '}', '|',
  '\\left(', '\\right)', '\\left[', '\\right]', '\\left\\{', '\\right\\}', '\\left|', '\\right|', '\\frac', '\\sqrt',
  '\\sin', '\\int', '\\sum', '\\prod', '\\cdot', ',', ':', '=', '<', '\\le', '!', "'", '\\prime', '...', '\\pi',
  '\\theta', 'd', 'for', '\\operatorname{for}', '\\circ', '\\sim', ' ', '\\,', '\\placeholder{}', '\\mathrm{d}', 'f',
  'L', '\\binom', '\\lfloor', '\\rfloor', '\\ldots', 'e', 'n', 'mean', '\\alpha', '_{1}', '^{2}', '\\infty', '\\to',
  '\\ne', '\\', 'q', '&', '\\mleft(', '\\mright)', 'n=1', '\\log', '\\ln', '\\left.', '\\right.', '\\lvert', '\\rvert',
  '\\text{', '\\operatorname{', '\\mathrm{mean}', '0', '9', '\\sqrt[', 'P.x', '.y', '\\{', '\\}', 'sin'];

/**
 * Near-pure function (advances `random`). A random string of LaTeX fragments.
 *
 * @param {() => number} random
 * @param {number} maxPieces
 * @returns {string}
 * @example randomLatex(mulberry32(1), 5) // e.g. '\\sin(x'
 */
function randomLatex(random, maxPieces) {
  const count = 1 + Math.floor(random() * maxPieces);
  return Array.from({length: count}, () => FUZZ_PIECES[Math.floor(random() * FUZZ_PIECES.length)]).join('');
}

test('fuzz: garbage never crashes with anything but ParseError, and results are valid trees', () => {
  const random = mulberry32(12345);
  let parsed = 0;
  for (let k = 0; k < 40000; k++) {
    const latex = randomLatex(random, k % 2 ? 6 : 14);
    let node;
    try {
      node = parseLatex(latex);
    } catch (err) {
      if (!(err instanceof ParseError)) throw new Error(`${latex} threw ${err.stack}`);
      assert.equal(typeof err.message, 'string');
      assert.ok(err.position === null || (err.position >= 0 && err.position <= latex.length), latex);
      continue;
    }
    if (node === null) continue;
    parsed++;
    walk(node, m => assert.equal(typeof m.type, 'string')); // throws on unknown node types
  }
  assert.ok(parsed > 500, `only ${parsed} fuzz inputs parsed`);
});

test('deep nesting gives a ParseError, not a stack overflow', () => {
  for (const s of ['('.repeat(20000), '-'.repeat(20000) + 'x', '{'.repeat(20000), '\\left('.repeat(5000),
    'x^{'.repeat(5000), '|'.repeat(20000), '\\sqrt{'.repeat(5000)]) {
    assert.throws(() => parseLatex(s), ParseError);
  }
  assert.deepEqual(parseLatex('('.repeat(50) + 'x' + ')'.repeat(50)), x);
});

test('long flat input parses (no recursion per term)', () => {
  const node = parseLatex(Array.from({length: 5000}, (_, k) => `x^{${k}}`).join('+'));
  assert.equal(node.type, 'bin');
});

test('performance: a typical row parses well under 1 ms', () => {
  const rows = ['y=\\sum_{n=1}^{5}\\frac{\\sin\\left(\\left(2n-1\\right)x\\right)}{2n-1}',
    'f\\left(x\\right)=\\left\\{x<0:-x,x\\ge0:x^{2}\\right\\}', 'y_1\\sim ax_1^2+bx_1+c', 'y=a\\sin\\left(bx+c\\right)'];
  const runs = 5000;
  const start = performance.now();
  for (let k = 0; k < runs; k++) parseLatex(rows[k % rows.length]);
  const perRow = (performance.now() - start) / runs;
  assert.ok(perRow < 0.2, `${perRow.toFixed(4)} ms per row`);
});

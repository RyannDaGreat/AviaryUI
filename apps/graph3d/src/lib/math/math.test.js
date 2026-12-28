// Tests for the expression language. Run: node --test src/lib/math/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyzeAll, evaluateParams, compileScalar, parse, tokenize, toLatex } from './index.js'

/**
 * Pure function. Compact S-expression of an AST, for readable assertions.
 *
 * @param {object} n AST node
 * @returns {string}
 * @example sexp(parse('2x+1').ast) // '(+ (* 2 x) 1)'
 */
function sexp(n) {
  const ops = { add: '+', sub: '-', mul: '*', div: '/', pow: '^', eq: '=' }
  switch (n.type) {
    case 'num': return n.raw
    case 'name': return n.name
    case 'neg': return `(neg ${sexp(n.arg)})`
    case 'call': return `(${n.name} ${n.args.map(sexp).join(' ')})`
    case 'tuple': return `(tuple ${n.items.map(sexp).join(' ')})`
    case 'list': return `(list ${n.items.map(sexp).join(' ')})`
    case 'prime': return `(prime ${sexp(n.arg)})`
    default: return `(${ops[n.type]} ${sexp(n.left)} ${sexp(n.right)})`
  }
}

const S = (text, opts) => {
  const r = parse(text, opts)
  assert.equal(r.error, undefined, `${text}: ${r.error}`)
  return sexp(r.ast)
}
const L = text => toLatex(parse(text).ast)
const one = text => analyzeAll([text])[0]
const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg ?? ''} ${a} != ${b}`)
const out3 = (fn, ...args) => { const out = [0, 0, 0]; fn(...args, out); return out }

test('tokenize: unicode, superscripts, latex commands, splitting', () => {
  const values = text => tokenize(text).tokens.map(t => t.value).slice(0, -1)
  assert.deepEqual(values('2·x×y−1'), ['2', '*', 'x', '*', 'y', '-', '1'])
  assert.deepEqual(values('x²+θ³'), ['x', '2', '+', 'theta', '3'])
  assert.deepEqual(values('\\theta\\cdot\\pi'), ['theta', '*', 'pi'])
  assert.deepEqual(values('sinxy'), ['sin', 'x', 'y'])
  assert.deepEqual(values('thetax'), ['theta', 'x'])
  assert.deepEqual(values('a_1b_{12}'), ['a_1', 'b_12'])
  assert.deepEqual(values('arcsin x'), ['asin', 'x'])
  assert.deepEqual(values('speed', ), ['s', 'p', 'e', 'e', 'd'])
  assert.deepEqual(tokenize('speed', { names: ['speed'] }).tokens.map(t => t.value).slice(0, -1), ['speed'])
  assert.deepEqual(values('\\operatorname{sech}(x)'), ['sech', '(', 'x', ')'])
  assert.deepEqual(values('\\left(x\\right)'), ['(', 'x', ')'])
  assert.deepEqual(values('2**3'), ['2', '^', '3'])
  assert.deepEqual(tokenize('2 @ 3'), { error: 'Unexpected character “@”', at: 2 })
  assert.deepEqual(tokenize('\\foo'), { error: 'Unknown command \\foo', at: 0 })
})

test('parse: implicit multiplication (Desmos style)', () => {
  const cases = {
    '2x': '(* 2 x)',
    'xy': '(* x y)',
    'x y': '(* x y)',
    '2sin(x)': '(* 2 (sin x))',
    'sin x': '(sin x)',
    'sin 2x': '(sin (* 2 x))',
    'sin x cos y': '(* (sin x) (cos y))',
    '2 sin x cos y': '(* (* 2 (sin x)) (cos y))',
    '(a)(b)': '(* a b)',
    '(x+1)(x-1)': '(* (+ x 1) (- x 1))',
    '2(x+1)': '(* 2 (+ x 1))',
    'x(28-z)': '(* x (- 28 z))',
    'xy-8/3 z': '(- (* x y) (* (/ 8 3) z))',
    '|x|': '(abs x)',
    '2|x|y': '(* (* 2 (abs x)) y)',
    '||x|-1|': '(abs (- (abs x) 1))',
    '|x||y|': '(* (abs x) (abs y))',
    'x_1 a_{12}': '(* x_1 a_12)',
    'sinx': '(sin x)',
    'pix': '(* pi x)',
    '2πr': '(* (* 2 pi) r)',
    'e^{x}': '(^ e x)',
    'e^x y': '(* (^ e x) y)',
    'sin^2 x': '(^ (sin x) 2)',
    'sin²x': '(^ (sin x) 2)',
    'sin^{-1} x': '(asin x)',
    'sin(x)^2': '(^ (sin x) 2)',
    '√x': '(sqrt x)',
    '√(x+1)': '(sqrt (+ x 1))',
    '\\sqrt{x}': '(sqrt x)',
    '\\sqrt[3]{x}': '(cbrt x)',
    '\\sqrt[4]{x}': '(nthroot x 4)',
    '\\frac{a}{b}': '(/ a b)',
    '\\frac{1}{2}x': '(* (/ 1 2) x)',
    'max(a, b, 2)': '(max a b 2)',
    'atan2(y, x)': '(atan2 y x)',
    'x2': '(* x 2)',
    'log2(x)': '(log2 x)',
    '.5x': '(* .5 x)',
  }
  for (const [text, want] of Object.entries(cases)) assert.equal(S(text), want, text)
})

test('parse: precedence and associativity', () => {
  assert.equal(S('-x^2'), '(neg (^ x 2))')
  assert.equal(S('2^3^2'), '(^ 2 (^ 3 2))')
  assert.equal(S('2^-3'), '(^ 2 (neg 3))')
  assert.equal(S('a-b-c'), '(- (- a b) c)')
  assert.equal(S('a/b/c'), '(/ (/ a b) c)')
  assert.equal(S('a/b c'), '(* (/ a b) c)')
  assert.equal(S('-a*b+c'), '(+ (neg (* a b)) c)')
  assert.equal(S('2*-x'), '(* 2 (neg x))')
  assert.equal(S('x^2y'), '(* (^ x 2) y)')
  assert.equal(S('x²y'), '(* (^ x 2) y)')
  assert.equal(S('(x)^2'), '(^ x 2)')
  assert.equal(S('a = b + 1'), '(= a (+ b 1))')
})

test('parse: tuples, lists, primes, user functions, names', () => {
  assert.equal(S('(1, 2, 3)'), '(tuple 1 2 3)')
  assert.equal(S('[(0,0,0),(1,2,3)]'), '(list (tuple 0 0 0) (tuple 1 2 3))')
  assert.equal(S("(x,y,z)' = (1,2,3)"), '(= (prime (tuple x y z)) (tuple 1 2 3))')
  assert.equal(S('f(x)'), '(* f x)')
  assert.equal(S('f(x)', { functions: new Map([['f', 1]]) }), '(f x)')
  assert.equal(S('speed x', { names: ['speed'] }), '(* speed x)')
  assert.equal(S('θφρ'), '(* (* theta phi) rho)')
  assert.equal(S('\\theta + \\varphi'), '(+ theta phi)')
})

test('parse: errors return {error, at} and never throw', () => {
  const cases = [
    ['x <= 1', 'Inequalities are not supported', 2],
    ['x ≤ 1', 'Inequalities are not supported', 2],
    ['x > 1', 'Inequalities are not supported', 2],
    ['3!', 'Factorial is not supported', 1],
    ['(x+1', 'Missing )', 4],
    ['[1, 2', 'Missing ]', 5],
    ['x+', 'Incomplete expression', 2],
    ['2 @ 3', 'Unexpected character “@”', 2],
    ['max x', 'max needs parentheses, like max(…)', 4],
    ['atan2(1)', 'atan2 takes 2 arguments', 0],
    ['x = 1 = 2', 'Only one = is allowed', 6],
    ['|x', 'Missing closing |', 2],
    ['()', 'Empty parentheses', 1],
    ['x)', 'Unexpected “)”', 1],
    ['*x', 'Expected a value before “*”', 0],
    ["f'(x)", "The ' (prime) only goes after (x, y, z) in an ODE", 1],
    ['x^', 'Missing exponent after ^', 2],
    ['_1', 'A subscript needs a name right before it', 0],
    ['', 'Empty expression', 0],
    ['\\frac12', '\\frac needs braces, like \\frac{1}{2}', 5],
  ]
  for (const [text, error, at] of cases) assert.deepEqual(parse(text), { error, at }, text)
})

test('latex: textbook output', () => {
  const cases = {
    'z = x^2 - y^2': 'z=x^{2}-y^{2}',
    '((2+cos(3t))cos(2t), (2+cos(3t))sin(2t), sin(3t))':
      '\\left(\\left(2+\\cos\\left(3t\\right)\\right)\\cos\\left(2t\\right), \\left(2+\\cos\\left(3t\\right)\\right)\\sin\\left(2t\\right), \\sin\\left(3t\\right)\\right)',
    'sin x cos y + sin y cos z + sin z cos x = 0': '\\sin x\\cos y+\\sin y\\cos z+\\sin z\\cos x=0',
    "(x,y,z)' = (10(y-x), x(28-z)-y, xy-8/3 z)":
      "\\left(x, y, z\\right)'=\\left(10\\left(y-x\\right), x\\left(28-z\\right)-y, xy-\\frac{8}{3}z\\right)",
    'z = sin(sqrt((x-2)^2+y^2)*3 - a) + sin(sqrt((x+2)^2+y^2)*3 - a)':
      'z=\\sin\\left(\\sqrt{\\left(x-2\\right)^{2}+y^{2}}\\cdot 3-a\\right)+\\sin\\left(\\sqrt{\\left(x+2\\right)^{2}+y^{2}}\\cdot 3-a\\right)',
    '(cos(u) (2 + cos v), sin(u) (2 + cos v), sin v)':
      '\\left(\\cos\\left(u\\right)\\left(2+\\cos v\\right), \\sin\\left(u\\right)\\left(2+\\cos v\\right), \\sin v\\right)', // a bare \cos u( would re-parse as cos(u(…))
    'x/(y+1)': '\\frac{x}{y+1}',
    'sqrt(x^2+y^2)': '\\sqrt{x^{2}+y^{2}}',
    'cbrt(x)': '\\sqrt[3]{x}',
    '|x| + 1': '\\left|x\\right|+1',
    'θ^2 + φ': '\\theta^{2}+\\phi',
    'a_{12} x_0': 'a_{12}x_{0}',
    '2*3': '2\\cdot 3',
    '2(1/3)': '2\\cdot \\frac{1}{3}',
    '-x^2': '-x^{2}',
    '(-x)^2': '\\left(-x\\right)^{2}',
    '2^3^2': '2^{3^{2}}',
    '(2^3)^2': '\\left(2^{3}\\right)^{2}',
    'a-(b-c)': 'a-\\left(b-c\\right)',
    'a+(-b)': 'a+\\left(-b\\right)',
    '(x+1)(x-1)': '\\left(x+1\\right)\\left(x-1\\right)',
    'sin(x)^2': '\\sin^{2}x',
    'sin(x) y': '\\sin\\left(x\\right)y',
    'sech(x)': '\\operatorname{sech}x',
    'atan2(y, x)': '\\operatorname{atan2}\\left(y, x\\right)',
    'floor(x)': '\\left\\lfloor x\\right\\rfloor',
    'log2(x)': '\\log_{2}x',
    '2pi x': '2\\pi x',
    '[(0,0,0),(1,2,3)]': '\\left[\\left(0, 0, 0\\right), \\left(1, 2, 3\\right)\\right]',
    'e^{-x^2}': 'e^{-x^{2}}',
    'x^(1/2)': 'x^{\\frac{1}{2}}',
    'max(a, b)': '\\max\\left(a, b\\right)',
    'ρ = 1 + 0.3 sin(4θ) sin(3φ)': '\\rho=1+0.3\\sin\\left(4\\theta\\right)\\sin\\left(3\\phi\\right)',
    'z = sin(r)/r': 'z=\\frac{\\sin r}{r}',
  }
  for (const [text, want] of Object.entries(cases)) assert.equal(L(text), want, text)
  assert.equal(one('f(x, y) = x y').latex, 'f\\left(x, y\\right)=xy')
  assert.equal(analyzeAll(['speed = 2', 'z = speed x'])[1].latex, 'z=\\mathit{speed}x')
  assert.equal(compileScalar('xmax - 1', []).latex, 'x_{\\mathrm{max}}-1')
})

test('classify: the six demos', () => {
  const saddle = one('z = x^2 - y^2')
  assert.equal(saddle.kind, 'surface')
  assert.equal(saddle.mode, 'explicit')
  assert.deepEqual(saddle.params, ['x', 'y'])
  assert.deepEqual(saddle.ranges, [['xmin', 'xmax'], ['ymin', 'ymax']])
  assert.deepEqual(out3(saddle.fn, 2, 3, {}), [2, 3, -5])

  const knot = one('((2+cos(3t))cos(2t), (2+cos(3t))sin(2t), sin(3t))')
  assert.equal(knot.kind, 'curve')
  assert.equal(knot.param, 't')
  assert.deepEqual(knot.range, ['0', '2*pi'])
  const k = out3(knot.fn, 0.5, {})
  close(k[0], (2 + Math.cos(1.5)) * Math.cos(1))
  close(k[2], Math.sin(1.5))

  const gyroid = one('sin x cos y + sin y cos z + sin z cos x = 0')
  assert.equal(gyroid.kind, 'implicit')
  close(gyroid.fn(1, 2, 3, {}), Math.sin(1) * Math.cos(2) + Math.sin(2) * Math.cos(3) + Math.sin(3) * Math.cos(1))

  const lorenz = one("(x,y,z)' = (10(y-x), x(28-z)-y, xy-8/3 z)")
  assert.equal(lorenz.kind, 'ode')
  const d = out3(lorenz.fn, 1, 2, 3, 0, {})
  close(d[0], 10)
  close(d[1], 23)
  close(d[2], 2 - 8)

  const [wave, slider] = analyzeAll(['z = sin(sqrt((x-2)^2+y^2)*3 - a) + sin(sqrt((x+2)^2+y^2)*3 - a)', 'a = 1'])
  assert.equal(wave.mode, 'explicit')
  assert.deepEqual(wave.missing, [])
  assert.deepEqual(slider, { ...slider, kind: 'param', name: 'a', value: 1 })
  const P = evaluateParams([wave, slider], { a: 0.5 })
  const w = (x, y) => Math.sin(Math.hypot(x - 2, y) * 3 - 0.5) + Math.sin(Math.hypot(x + 2, y) * 3 - 0.5)
  close(out3(wave.fn, 1, -1, P)[2], w(1, -1))

  const klein = one('((2 + cos(v/2) sin(u) - sin(v/2) sin(2u)) cos(v), (2 + cos(v/2) sin(u) - sin(v/2) sin(2u)) sin(v), sin(v/2) sin(u) + cos(v/2) sin(2u))')
  assert.equal(klein.kind, 'surface')
  assert.equal(klein.mode, 'parametric')
  assert.deepEqual(klein.params, ['u', 'v'])
  assert.deepEqual(klein.ranges, [['0', '2*pi'], ['0', '2*pi']])
  const [u, v] = [0.7, 1.9]
  const radius = 2 + Math.cos(v / 2) * Math.sin(u) - Math.sin(v / 2) * Math.sin(2 * u)
  const kl = out3(klein.fn, u, v, {})
  close(kl[0], radius * Math.cos(v))
  close(kl[2], Math.sin(v / 2) * Math.sin(u) + Math.cos(v / 2) * Math.sin(2 * u))
})

test('classify: surface modes and their fn signatures', () => {
  const xSurface = one('x = y^2 + z')
  assert.equal(xSurface.axis, 'x')
  assert.deepEqual(xSurface.ranges, [['ymin', 'ymax'], ['zmin', 'zmax']])
  assert.deepEqual(out3(xSurface.fn, 2, 1, {}), [5, 2, 1])

  const ySurface = one('y = x - z')
  assert.deepEqual(ySurface.params, ['x', 'z'])
  assert.deepEqual(out3(ySurface.fn, 5, 2, {}), [5, 3, 2])

  const swapped = one('x^2 + y^2 = z')
  assert.equal(swapped.mode, 'explicit')
  assert.deepEqual(out3(swapped.fn, 1, 2, {}), [1, 2, 5])

  const bare = one('x y')
  assert.equal(bare.mode, 'explicit')

  const cyl = one('r = 2 + cos(3θ)')
  assert.equal(cyl.mode, 'cylindrical')
  assert.deepEqual(cyl.params, ['theta', 'z'])
  assert.deepEqual(cyl.ranges, [['0', '2*pi'], ['zmin', 'zmax']])
  const c = out3(cyl.fn, Math.PI / 2, 4, {})
  close(c[0], 0)
  close(c[1], 2 + Math.cos(3 * Math.PI / 2))
  close(c[2], 4)

  const polar = one('z = sin(r) / r')
  assert.equal(polar.mode, 'polar')
  assert.deepEqual(polar.params, ['r', 'theta'])
  assert.deepEqual(polar.ranges, [['0', 'rmax'], ['0', '2*pi']])
  const p = out3(polar.fn, 2, Math.PI, {})
  close(p[0], -2)
  close(p[1], 0)
  close(p[2], Math.sin(2) / 2)

  const sph = one('ρ = 1 + 0.3 sin(4θ) sin(3φ)')
  assert.equal(sph.mode, 'spherical')
  assert.deepEqual(sph.params, ['theta', 'phi'])
  assert.deepEqual(sph.ranges, [['0', '2*pi'], ['0', 'pi']])
  const [th, ph] = [0.4, 1.1]
  const rho = 1 + 0.3 * Math.sin(4 * th) * Math.sin(3 * ph)
  const s = out3(sph.fn, th, ph, {})
  close(s[0], rho * Math.sin(ph) * Math.cos(th))
  close(s[1], rho * Math.sin(ph) * Math.sin(th))
  close(s[2], rho * Math.cos(ph))

  assert.equal(one('ρ = 2').mode, 'spherical')
  assert.equal(one('r = 1').mode, 'cylindrical')
  assert.equal(one('z = 2').mode, 'explicit')
})

test('classify: implicit, field, point, points, ode', () => {
  const sphere = one('x^2+y^2+z^2=4')
  assert.equal(sphere.kind, 'implicit')
  assert.equal(sphere.fn(2, 0, 0, {}), 0)
  assert.equal(sphere.fn(0, 0, 0, {}), -4)

  assert.equal(one('z = sin(z) + x').kind, 'implicit')
  assert.equal(one('xy = 1').kind, 'implicit')

  const derived = one('r = z θ + ρ')
  assert.equal(derived.kind, 'implicit')
  assert.match(derived.src, /const r=Math\.sqrt\(x\*x\+y\*y\);const theta=Math\.atan2\(y,x\);const rho=/)
  assert.doesNotMatch(derived.src, /const phi/)
  close(derived.fn(0, 2, 1, {}), 2 - (Math.PI / 2 + Math.sqrt(5)))

  const cone = one('φ = 0.5')
  assert.equal(cone.kind, 'implicit')
  close(cone.fn(0, 0, 0, {}), -0.5) // atan2 form: no NaN at the origin

  const field = one('(-y, x, z/2)')
  assert.equal(field.kind, 'field')
  assert.deepEqual(out3(field.fn, 1, 2, 4, {}), [-2, 1, 2])

  const point = one('(1, 2, 3)')
  assert.equal(point.kind, 'point')
  assert.deepEqual(out3(point.fn, {}), [1, 2, 3])

  const [points] = analyzeAll(['[(0,0,0),(1,2,a)]', 'a = 7'])
  assert.equal(points.kind, 'points')
  assert.deepEqual([...points.fn({ a: 7 })], [0, 0, 0, 1, 2, 7])

  const ode = one("(x, y, z)' = (-y, x, t)")
  assert.deepEqual(out3(ode.fn, 1, 2, 3, 9, {}), [-2, 1, 9])
})

test('classify: params, defines, functions, missing', () => {
  const ds = analyzeAll(['a = 2.5', 'k = 3a', 'f(x, y) = x^2 + y', 'z = f(x, y) k + b', 'σ = 10', 'β = 8/3', 'c = -2', 'n = 2pi'])
  assert.deepEqual(ds.map(d => d.kind), ['param', 'define', 'define', 'surface', 'param', 'param', 'param', 'param'])
  assert.equal(ds[0].value, 2.5)
  assert.deepEqual(ds[1].args, [])
  assert.deepEqual(ds[2].args, ['x', 'y'])
  assert.equal(ds[2].name, 'f')
  assert.deepEqual(ds[3].missing, ['b'])
  assert.equal(ds[4].name, 'sigma')
  close(ds[5].value, 8 / 3)
  assert.equal(ds[6].value, -2)
  close(ds[7].value, 2 * Math.PI)
  const P = evaluateParams(ds, { a: 2, b: 1 })
  assert.equal(P.k, 6)
  assert.equal(P.sigma, 10)
  assert.equal(out3(ds[3].fn, 1, 2, P)[2], (1 + 2) * 6 + 1)
  assert.doesNotMatch(ds[3].src, /\bf\b|P\["k"\]/) // user function and derived constant are inlined

  assert.deepEqual(one('z = a x + q_1').missing, ['a', 'q_1'])
  assert.deepEqual(one('k = 2m').missing, ['m'])
  assert.deepEqual(one('g(t) = t w').missing, ['w'])
  assert.deepEqual(one('z = 2pi x + xmax').missing, [])

  const multi = analyzeAll(['speed = 2', 'z = speed x'])
  assert.equal(multi[0].kind, 'param')
  assert.deepEqual(multi[1].missing, [])
  assert.equal(out3(multi[1].fn, 3, 0, evaluateParams(multi))[2], 6)

  const nested = analyzeAll(['g(t) = 2t', 'h(s) = g(s) + 1', 'z = h(x)'])
  assert.equal(out3(nested[2].fn, 4, 0, {})[2], 9)

  const shadow = analyzeAll(['a = 10', 'f(a) = a + 1', 'z = f(x)'])
  assert.equal(out3(shadow[2].fn, 1, 0, evaluateParams(shadow))[2], 2)
})

test('classify: errors with positions', () => {
  const at = (text, error, pos) => {
    const d = one(text)
    assert.equal(d.kind, 'error', text)
    assert.equal(d.error, error, text)
    assert.equal(d.at, pos, text)
  }
  at('x <= 1', 'Inequalities are not supported', 2)
  at('(cos u, sin u, 0)', 'A surface needs u and v (a curve uses t)', 0)
  at('(cos t, sin t, x)', "Don't mix t, u and v, and x, y, z in one tuple", 0)
  at('z = t', 't only works inside a tuple, like (cos t, sin t, t/4)', 4)
  at('(1, 2)', 'A point needs 3 coordinates (x, y, z), not 2', 0)
  at('k = 2x', "k can't use x; make it a function, like k(x) = …", 5)
  at('sin = 2', 'sin is a built-in name', 0)
  at('[1, 2]', 'A list of points looks like [(0,0,0), (1,2,3)]', 1)
  at('[(x, 0, 0)]', "Points can't use x", 2)
  at("(x, z, y)' = (1, 2, 3)", "The left side of an ODE must be (x, y, z)'", 0)
  at("(x, y, z)' = (1, 2, u)", 'An ODE can only use x, y, z and t, not u', 20)
  at('2 + 3', 'A value on its own is not graphed: write a = … for a slider, or use x and y', 0)
  at('2(1, 2, 3) = z', "A point (tuple) can't be used in arithmetic", 1)
  at('p = (1, 2, 3)', 'Named points are not supported; write the point on its own row', 4)

  const cyc = analyzeAll(['b = c', 'c = b', 'z = b x'])
  assert.equal(cyc[0].error, 'Circular definition: b → c → b')
  assert.equal(cyc[0].at, 4)
  assert.equal(cyc[2].kind, 'error')
  assert.equal(cyc[2].at, 4) // points at `b` in this row, not into the other rows

  assert.equal(one('a = a + 1').error, 'Circular definition: a → a')
  const dup = analyzeAll(['a = 1', 'a = 2', 'z = a'])
  assert.equal(dup[0].error, 'a is defined more than once')
  assert.equal(dup[1].error, 'a is defined more than once')
  assert.deepEqual(dup[2].missing, [])

  const fnUse = analyzeAll(['f(x) = x', 'z = f'])
  assert.equal(fnUse[1].error, 'f needs parentheses, like f(…)')
  assert.equal(analyzeAll(['f(x) = x', 'z = f(x, y)'])[1].error, 'f takes 1 argument')

  assert.deepEqual(one(''), { kind: 'empty', latex: '', error: null, at: null, missing: [], ast: null })
  assert.equal(one('   ').kind, 'empty')
})

test('classify: LaTeX-pasted input', () => {
  const d = one('z = \\frac{\\sin\\left(x\\right)}{\\sqrt{x^{2}+1}} \\cdot \\pi')
  assert.equal(d.mode, 'explicit')
  close(out3(d.fn, 1, 0, {})[2], Math.sin(1) / Math.sqrt(2) * Math.PI)
  assert.equal(one('\\rho = 1 + \\cos\\theta').mode, 'spherical')
})

test('compileScalar: colours and range bounds', () => {
  const ds = analyzeAll(['a = 2', 'k = a + 1', 'f(t) = t^2'])
  const P = evaluateParams(ds, { xmax: 5 })
  const hyp = compileScalar('sqrt(x^2+y^2)', ['x', 'y', 'z'], ds)
  assert.equal(hyp.fn(3, 4, 0, P), 5)
  assert.equal(hyp.latex, '\\sqrt{x^{2}+y^{2}}')
  close(compileScalar('2pi', [], ds).fn(P), 2 * Math.PI)
  assert.equal(compileScalar('a+1', [], ds).fn(P), 3)
  assert.equal(compileScalar('k', [], ds).fn(P), 3)
  assert.equal(compileScalar('xmax', [], ds).fn(P), 5)
  assert.equal(compileScalar('f(z)', ['z'], ds).fn(3, P), 9)

  const rho = compileScalar('ρ', ['x', 'y', 'z', 'θ', 'φ'], ds)
  assert.equal(rho.error, null)
  close(rho.fn(1, 2, 2, 9, 9, P), 3)
  const theta = compileScalar('θ', ['x', 'y', 'z', 'θ'], ds)
  assert.equal(theta.fn(1, 0, 0, 0.25, P), 0.25) // the parameter wins over the derived angle
  close(compileScalar('θ', ['x', 'y', 'z'], ds).fn(0, 1, 0, P), Math.PI / 2)

  assert.equal(compileScalar('q + 1', [], ds).error, 'q is not defined')
  assert.equal(compileScalar('q + 1', [], ds).at, 0)
  assert.equal(compileScalar('t', ['x'], ds).error, "t can't be used here")
  assert.equal(compileScalar('x = 1', ['x'], ds).error, 'Expected an expression, not an equation')
  assert.equal(compileScalar('x +', ['x'], ds).error, 'Incomplete expression')
})

test('src is self-contained and rebuildable with new Function', () => {
  const ds = analyzeAll(['a = 2', 'g(s) = mod(s, a)', 'g(x) + y = z^2'])
  const d = ds[2]
  assert.equal(d.kind, 'implicit')
  assert.deepEqual(d.fnArgs, ['x', 'y', 'z', 'P'])
  const rebuilt = new Function('x', 'y', 'z', 'P', d.src)
  const P = evaluateParams(ds)
  assert.equal(rebuilt(-1, 0, 0, P), 1) // Desmos mod: mod(-1, 2) = 1
  assert.equal(rebuilt(3, 1, 2, P), d.fn(3, 1, 2, P))
})

test('performance: compiled implicit fn, 1e6 evaluations < 100 ms', () => {
  const sphere = one('x^2+y^2+z^2=4').fn
  const gyroid = one('sin x cos y + sin y cos z + sin z cos x = 0').fn
  const N = 1e6
  const P = {}
  const time = fn => {
    let sum = 0
    for (let i = 0; i < 1e4; i++) sum += fn(i * 1e-4, 0.5, 0.25, P) // warm up
    const t0 = performance.now()
    for (let i = 0; i < N; i++) sum += fn(i * 1e-6, 0.5, 0.25, P)
    assert.ok(Number.isFinite(sum))
    return performance.now() - t0
  }
  const sphereMs = time(sphere)
  const gyroidMs = time(gyroid)
  console.log(`1e6 evals: sphere ${sphereMs.toFixed(1)} ms, gyroid ${gyroidMs.toFixed(1)} ms`)
  assert.ok(sphereMs < 100, `sphere took ${sphereMs} ms`)
  assert.ok(gyroidMs < 100, `gyroid took ${gyroidMs} ms`)
})

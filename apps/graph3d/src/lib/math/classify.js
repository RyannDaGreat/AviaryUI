// Rows -> descriptors (see README "Expression language"). All rows are analysed together because rows define
// sliders, constants and functions for each other.
import { parse } from './parse.js'
import { toLatex } from './latex.js'
import { inlineAst, assertScalar, walk, freeNames, findName, compileExprs, derivedLocals, localName, makeFunction } from './compile.js'
import { MathError, lex, resolveNames, splitWord, wholeWords, catchMathError } from './tokenize.js'
import { RESERVED, COORDS, DERIVED, CONSTANTS, BOUNDS, GREEK, isBuiltinName, canonicalName } from './names.js'

const TWO_PI = ['0', '2*pi']
const IMPLICIT_VARS = [...COORDS, ...DERIVED]
/** Letters that never start a multi-letter user name, so `xy = 1` stays an equation. */
const COORD_LETTERS = /[xyz]/
const SYMBOLS = { theta: 'θ', phi: 'φ', rho: 'ρ' }
const NON_SCALAR = new Set(['tuple', 'list', 'prime', 'eq'])

/** Equations solved for one coordinate, tried in order. */
const SURFACE_FORMS = [
  { solve: 'z', uses: ['x', 'y'], mode: 'explicit', axis: 'z', params: ['x', 'y'], ranges: [['xmin', 'xmax'], ['ymin', 'ymax']],
    body: e => `out[0]=x;out[1]=y;out[2]=${e};` },
  { solve: 'z', uses: ['x', 'y', 'r', 'theta'], needsAny: ['r', 'theta'], mode: 'polar', axis: 'z', params: ['r', 'theta'],
    ranges: [['0', 'rmax'], TWO_PI], provides: ['x', 'y'], locals: 'const x=r*Math.cos(theta),y=r*Math.sin(theta);',
    body: e => `out[0]=x;out[1]=y;out[2]=${e};` },
  { solve: 'x', uses: ['y', 'z'], mode: 'explicit', axis: 'x', params: ['y', 'z'], ranges: [['ymin', 'ymax'], ['zmin', 'zmax']],
    body: e => `out[0]=${e};out[1]=y;out[2]=z;` },
  { solve: 'y', uses: ['x', 'z'], mode: 'explicit', axis: 'y', params: ['x', 'z'], ranges: [['xmin', 'xmax'], ['zmin', 'zmax']],
    body: e => `out[0]=x;out[1]=${e};out[2]=z;` },
  { solve: 'r', uses: ['theta', 'z'], mode: 'cylindrical', axis: 'z', params: ['theta', 'z'], ranges: [TWO_PI, ['zmin', 'zmax']],
    body: e => `const r=${e};out[0]=r*Math.cos(theta);out[1]=r*Math.sin(theta);out[2]=z;` },
  { solve: 'rho', uses: ['theta', 'phi'], mode: 'spherical', axis: null, params: ['theta', 'phi'], ranges: [TWO_PI, ['0', 'pi']],
    body: e => `const rho=${e},_s=Math.sin(phi);out[0]=rho*_s*Math.cos(theta);out[1]=rho*_s*Math.sin(theta);out[2]=rho*Math.cos(phi);` },
]

const display = name => SYMBOLS[name] ?? name
const baseName = name => name.split('_')[0]
const outputs = exprs => exprs.map((e, i) => `out[${i}]=${e};`).join('')
const isOp = (t, v) => t?.type === 'op' && t.value === v

/**
 * Pure function. True for a name a row may define (slider, constant or function name).
 * Multi-letter names must not contain x, y or z and must not hide a built-in word (so `sinx = 1` stays an equation).
 *
 * @param {string} name canonical, maybe subscripted
 * @returns {boolean}
 * @example isDefinableName('a_1')   // true
 * @example isDefinableName('speed') // true
 * @example isDefinableName('xy')    // false
 * @example isDefinableName('r')     // false (coordinate)
 */
export function isDefinableName(name) {
  const base = baseName(name)
  if (RESERVED.has(name) || isBuiltinName(name) && !GREEK.includes(name)) return false
  if (base.length === 1 || GREEK.includes(base)) return true
  return /^[A-Za-z]+$/.test(base) && !COORD_LETTERS.test(base) && splitWord(base, 0, wholeWords([])).every(t => t.value.length === 1)
}

/**
 * Pure function. Reads the definition header of a row: `name = …` or `name(a, b) = …`.
 *
 * @param {string} text
 * @returns {{name: string, args: string[]|null, error?: string} | null} null when the row defines nothing
 * @example scanHeader('a = 3')          // {name: 'a', args: null}
 * @example scanHeader('f(x, y) = x^2')  // {name: 'f', args: ['x', 'y']}
 * @example scanHeader('z = x^2')        // null
 * @example scanHeader('sin = 2')        // {name: 'sin', args: null, error: 'sin is a built-in name'}
 */
export function scanHeader(text) {
  const result = catchMathError(() => ({ tokens: resolveNames(lex(text), null) }))
  if (result.error) return null
  const t = result.tokens
  if (t[0].type !== 'name') return null
  const name = t[0].value
  let i = 1
  let args = null
  if (isOp(t[1], '(')) {
    args = []
    for (i = 2; t[i]?.type === 'name'; i += 2) {
      args.push(t[i].value)
      if (!isOp(t[i + 1], ',')) { i += 1; break }
    }
    if (!isOp(t[i], ')')) return null
    i++
  }
  if (!isOp(t[i], '=')) return null
  if (isBuiltinName(name) && !GREEK.includes(name)) return { name, args, error: `${name} is a built-in name` }
  if (!isDefinableName(name)) return null
  const argsOk = !args || (args.every(a => !(a in CONSTANTS) && (baseName(a).length === 1 || GREEK.includes(baseName(a)))) &&
    new Set(args).size === args.length)
  return argsOk ? { name, args } : null
}

/**
 * Pure function. Names known from headers: which are defined, duplicated, multi-letter, or functions.
 *
 * @param {Array<object|null>} headers from `scanHeader`
 * @returns {{known: Set<string>, duplicates: Set<string>, words: string[], functions: Map<string, number>}}
 * @example headerScope([scanHeader('f(x) = x'), scanHeader('a = 1'), scanHeader('a = 2')]).duplicates // Set {'a'}
 */
export function headerScope(headers) {
  const valid = headers.filter(h => h && !h.error)
  const counts = new Map()
  for (const h of valid) counts.set(h.name, (counts.get(h.name) ?? 0) + 1)
  return {
    known: new Set(counts.keys()),
    duplicates: new Set([...counts].filter(([, n]) => n > 1).map(([name]) => name)),
    words: valid.map(h => baseName(h.name)).filter(w => w.length > 1),
    functions: new Map(valid.filter(h => h.args).map(h => [h.name, h.args.length])),
  }
}

/**
 * Pure function. True when the row's left side is exactly its header (`a`, or `f(x, y)` with the header's arguments).
 *
 * @param {object} ast
 * @param {{name: string, args: string[]|null}} header
 * @returns {boolean}
 * @example matchesHeader(parse('a = 3').ast, {name: 'a', args: null}) // true
 */
export function matchesHeader(ast, header) {
  if (ast.type !== 'eq') return false
  const left = ast.left
  if (!header.args) return left.type === 'name' && left.name === header.name
  return left.type === 'call' && left.name === header.name && left.args.length === header.args.length &&
    left.args.every((a, i) => a.type === 'name' && a.name === header.args[i])
}

/**
 * Pure function. True for an expression with no variables (numbers and pi, tau, e only).
 *
 * @param {object} ast
 * @returns {boolean}
 * @example isConstant(parse('8/3').ast) // true
 * @example isConstant(parse('3b').ast)  // false
 */
export function isConstant(ast) {
  return freeNames([ast]).every(n => n in CONSTANTS) && walk(ast).every(n => !NON_SCALAR.has(n.type))
}

/**
 * Near-pure function (compiles with `new Function`). Value of a constant expression.
 *
 * @param {object} ast see `isConstant`
 * @returns {number}
 * @example constantValue(parse('2pi').ast) // 6.283185307179586
 */
export function constantValue(ast) {
  const { exprs, prelude } = compileExprs([ast], [])
  return makeFunction(['P'], `${prelude}return ${exprs[0]};`)({})
}

/**
 * Pure function. Splits definition rows into sliders (params) and inlinable definitions (defs).
 *
 * @param {Array<{header: object|null, ast: object|null}>} entries one per row
 * @param {object} hs from `headerScope`
 * @returns {{defs: Map<string, {args: string[], body: object}>, params: Set<string>}}
 * @example definitions([{header: {name: 'k', args: null}, ast: parse('k = 2a').ast}], headerScope([{name: 'k', args: null}])).defs.has('k') // true
 */
export function definitions(entries, hs) {
  const defs = new Map()
  const params = new Set()
  for (const { header, ast } of entries) {
    if (!header || header.error || !ast || hs.duplicates.has(header.name) || !matchesHeader(ast, header)) continue
    if (!header.args && isConstant(ast.right)) params.add(header.name)
    else defs.set(header.name, { args: header.args ?? [], body: ast.right })
  }
  return { defs, params }
}

/**
 * Pure function. Free names that nothing defines and that are not coordinates (the UI offers sliders for them).
 *
 * @param {object[]} asts inlined
 * @param {{known: Set<string>}} scope
 * @param {string[]} [local] extra names that are defined here (function arguments)
 * @returns {string[]}
 * @example missingNames([parse('a x + b').ast], {known: new Set(['b'])}) // ['a']
 */
export function missingNames(asts, scope, local = []) {
  return freeNames(asts).filter(n => !RESERVED.has(n) && !(n in CONSTANTS) && !BOUNDS.includes(n) && !scope.known.has(n) && !local.includes(n))
}

/**
 * Pure function. Throws MathError at the first coordinate/tuple parameter not in `allowed`.
 *
 * @param {object[]} asts
 * @param {string[]} allowed
 * @param {(name: string) => string} message
 * @returns {void}
 * @example requireVars([parse('cos t').ast], ['t'], n => n) // ok, no throw
 */
export function requireVars(asts, allowed, message) {
  const bad = freeNames(asts).find(n => RESERVED.has(n) && !allowed.includes(n))
  if (bad) throw new MathError(message(display(bad)), findName(asts, bad).start)
}

/**
 * Near-pure function (compiles with `new Function`). Descriptor with `fn`, `src` and `fnArgs` from scalar ASTs.
 *
 * @param {object} base descriptor fields so far
 * @param {string} kind
 * @param {string[]} fnArgs full argument list of fn
 * @param {string[]} locals names among fnArgs the expressions may use
 * @param {object[]} asts inlined scalar ASTs
 * @param {(exprs: string[]) => string} toBody
 * @param {object} [extra] more descriptor fields
 * @returns {object}
 * @example compiled({}, 'point', ['P', 'out'], [], [parse('1').ast, parse('2').ast, parse('3').ast], outputs).src // 'out[0]=1;out[1]=2;out[2]=3;'
 */
function compiled(base, kind, fnArgs, locals, asts, toBody, extra = {}) {
  const { exprs, prelude } = compileExprs(asts, locals)
  const src = prelude + toBody(exprs)
  return { ...base, kind, ...extra, fn: makeFunction(fnArgs, src), src, fnArgs }
}

/**
 * Pure function. The surface form for `side = other`, if `side` is a coordinate the equation solves for.
 *
 * @param {object} side inlined AST
 * @param {object} other inlined AST
 * @returns {object|null} entry of SURFACE_FORMS
 * @example surfaceForm(parse('z').ast, parse('sin(r)/r').ast).mode // 'polar'
 */
export function surfaceForm(side, other) {
  if (side.type !== 'name') return null
  const used = freeNames([other]).filter(n => RESERVED.has(n))
  return SURFACE_FORMS.find(f => f.solve === side.name && used.every(n => f.uses.includes(n)) &&
    (!f.needsAny || used.some(n => f.needsAny.includes(n)))) ?? null
}

/**
 * Near-pure function (compiles with `new Function`). Surface descriptor for a solved equation.
 *
 * @param {object} base
 * @param {object} form entry of SURFACE_FORMS
 * @param {object} expr inlined right side
 * @returns {object}
 * @example surfaceDescriptor({}, SURFACE_FORMS[0], parse('x y').ast).src // 'out[0]=x;out[1]=y;out[2]=(x*y);'
 */
function surfaceDescriptor(base, form, expr) {
  const { exprs, prelude } = compileExprs([expr], [...form.params, ...(form.provides ?? [])])
  const src = (form.locals ?? '') + prelude + form.body(exprs[0])
  const fnArgs = [...form.params, 'P', 'out']
  return { ...base, kind: 'surface', mode: form.mode, axis: form.axis, params: [...form.params],
    ranges: form.ranges.map(r => [...r]), fn: makeFunction(fnArgs, src), src, fnArgs }
}

const inline = (ast, scope) => assertScalar(inlineAst(ast, scope.defs))

/**
 * Near-pure function (compiles with `new Function`). Descriptor for a definition row (param or define).
 *
 * @example defineRow(parse('a = 3').ast, {name: 'a', args: null}, scope, base) // {kind: 'param', name: 'a', value: 3, ...}
 */
function defineRow(ast, header, scope, base) {
  if (header.error) throw new MathError(header.error, ast.left.start)
  const named = { ...base, name: header.name }
  if (scope.duplicates.has(header.name)) throw new MathError(`${header.name} is defined more than once`, ast.left.start)
  if (!header.args && isConstant(ast.right)) return { ...named, kind: 'param', value: constantValue(ast.right) }
  if (NON_SCALAR.has(ast.right.type)) throw new MathError('Named points are not supported; write the point on its own row', ast.right.start)
  const args = header.args ?? []
  const env = new Map(ast.left.args?.map(a => [a.name, a]) ?? [])
  const body = assertScalar(inlineAst(ast.right, scope.defs, env, [header.name]))
  const descriptor = { ...named, kind: 'define', args, missing: missingNames([body], scope, args) }
  if (args.length) return descriptor
  requireVars([body], [], n => `${header.name} can't use ${n}; make it a function, like ${header.name}(${n}) = …`)
  return compiled(descriptor, 'define', ['P'], [], [body], ([e]) => `return ${e};`)
}

/**
 * Near-pure function (compiles with `new Function`). Descriptor for `(x, y, z)' = (P, Q, R)`.
 *
 * @example odeRow(parse("(x,y,z)' = (-y, x, 0)").ast, scope, base).kind // 'ode'
 */
function odeRow(ast, scope, base) {
  const target = ast.left.arg.items
  if (target.length !== 3 || !target.every((n, i) => n.type === 'name' && n.name === COORDS[i])) {
    throw new MathError("The left side of an ODE must be (x, y, z)'", ast.left.start)
  }
  if (ast.right.type !== 'tuple' || ast.right.items.length !== 3) {
    throw new MathError('The right side of an ODE must be a tuple (P, Q, R)', ast.right.start)
  }
  const items = ast.right.items.map(i => inline(i, scope))
  requireVars(items, [...IMPLICIT_VARS, 't'], n => `An ODE can only use x, y, z and t, not ${n}`)
  return compiled({ ...base, missing: missingNames(items, scope) }, 'ode', ['x', 'y', 'z', 't', 'P', 'out'],
    ['x', 'y', 'z', 't'], items, outputs)
}

/**
 * Near-pure function (compiles with `new Function`). Descriptor for an equation: surface, implicit or ode.
 *
 * @example equationRow(parse('x^2+y^2+z^2=4').ast, scope, base).kind // 'implicit'
 */
function equationRow(ast, scope, base) {
  if (ast.left.type === 'prime') return odeRow(ast, scope, base)
  const left = inline(ast.left, scope)
  const right = inline(ast.right, scope)
  const described = { ...base, missing: missingNames([left, right], scope) }
  const leftForm = surfaceForm(left, right)
  if (leftForm) return surfaceDescriptor(described, leftForm, right)
  const rightForm = surfaceForm(right, left)
  if (rightForm) return surfaceDescriptor(described, rightForm, left)
  requireVars([left, right], IMPLICIT_VARS, n => `${n} only works inside a tuple, like (cos t, sin t, t/4)`)
  const isZero = right.type === 'num' && right.value === 0
  const difference = isZero ? left : { type: 'sub', left, right, start: ast.start, end: ast.end }
  return compiled(described, 'implicit', ['x', 'y', 'z', 'P'], COORDS, [difference], ([e]) => `return ${e};`)
}

/**
 * Near-pure function (compiles with `new Function`). Descriptor for a tuple: point, curve, parametric surface or field.
 *
 * @example tupleRow(parse('(cos t, sin t, t)').ast, scope, base).kind // 'curve'
 */
function tupleRow(ast, scope, base) {
  if (ast.items.length !== 3) throw new MathError(`A point needs 3 coordinates (x, y, z), not ${ast.items.length}`, ast.start)
  const items = ast.items.map(i => inline(i, scope))
  const described = { ...base, missing: missingNames(items, scope) }
  const used = freeNames(items).filter(n => RESERVED.has(n))
  const only = allowed => used.every(n => allowed.includes(n))
  if (!used.length) return compiled(described, 'point', ['P', 'out'], [], items, outputs)
  if (only(['t'])) return compiled(described, 'curve', ['t', 'P', 'out'], ['t'], items, outputs, { param: 't', range: [...TWO_PI] })
  if (only(['u', 'v'])) {
    if (used.length < 2) throw new MathError('A surface needs u and v (a curve uses t)', ast.start)
    return compiled(described, 'surface', ['u', 'v', 'P', 'out'], ['u', 'v'], items, outputs,
      { mode: 'parametric', axis: null, params: ['u', 'v'], ranges: [[...TWO_PI], [...TWO_PI]] })
  }
  if (only(IMPLICIT_VARS)) return compiled(described, 'field', ['x', 'y', 'z', 'P', 'out'], COORDS, items, outputs)
  throw new MathError("Don't mix t, u and v, and x, y, z in one tuple", ast.start)
}

/**
 * Near-pure function (compiles with `new Function`). Descriptor for `[(x1, y1, z1), (x2, y2, z2), …]`.
 *
 * @example pointsRow(parse('[(0,0,0),(1,2,3)]').ast, scope, base).fn({}) // Float64Array [0, 0, 0, 1, 2, 3]
 */
function pointsRow(ast, scope, base) {
  const bad = ast.items.find(i => i.type !== 'tuple' || i.items.length !== 3)
  if (bad) throw new MathError('A list of points looks like [(0,0,0), (1,2,3)]', bad.start)
  const coords = ast.items.flatMap(i => i.items.map(c => inline(c, scope)))
  requireVars(coords, [], n => `Points can't use ${n}`)
  return compiled({ ...base, missing: missingNames(coords, scope) }, 'points', ['P'], [], coords,
    exprs => `return new Float64Array([${exprs.join(',')}]);`)
}

/**
 * Near-pure function (compiles with `new Function`). Descriptor for a bare expression: f(x, y) graphs as z = f(x, y).
 *
 * @example bareRow(parse('x^2 - y^2').ast, scope, base).mode // 'explicit'
 */
function bareRow(ast, scope, base) {
  const expr = inline(ast, scope)
  const used = freeNames([expr]).filter(n => RESERVED.has(n))
  if (!used.length) throw new MathError('A value on its own is not graphed: write a = … for a slider, or use x and y', ast.start)
  const form = surfaceForm({ type: 'name', name: 'z' }, expr)
  if (form) return surfaceDescriptor({ ...base, missing: missingNames([expr], scope) }, form, expr)
  requireVars([expr], IMPLICIT_VARS, n => `${n} only works inside a tuple, like (cos t, sin t, t/4)`)
  throw new MathError('Add “= …” to make an equation, like x^2 + y^2 + z^2 = 4', ast.end)
}

/**
 * Near-pure function (compiles with `new Function`). Descriptor for one parsed row.
 *
 * @example describeRow('a = 3', {name: 'a', args: null}, parse('a = 3'), scope).kind // 'param'
 */
function describeRow(text, header, parsed, scope) {
  if (!text.trim()) return { kind: 'empty', latex: '', error: null, at: null, missing: [], ast: null }
  if (header?.error) return { kind: 'error', latex: null, error: header.error, at: 0, missing: [], ast: null }
  if (parsed.error) return { kind: 'error', latex: null, error: parsed.error, at: parsed.at, missing: [], ast: null }
  const ast = parsed.ast
  const base = { kind: null, latex: toLatex(ast), error: null, at: null, missing: [], ast }
  const isDefinition = header && matchesHeader(ast, header)
  const result = catchMathError(() => {
    if (isDefinition) return defineRow(ast, header, scope, base)
    if (ast.type === 'eq') return equationRow(ast, scope, base)
    if (ast.type === 'tuple') return tupleRow(ast, scope, base)
    if (ast.type === 'list') return pointsRow(ast, scope, base)
    if (ast.type === 'prime') throw new MathError("An ODE needs a right side: (x, y, z)' = (…)", ast.end)
    return bareRow(ast, scope, base)
  })
  if (!result.error) return result
  const named = isDefinition && !header.error ? { name: header.name, args: header.args ?? [] } : {}
  return { ...base, ...named, kind: 'error', error: result.error, at: result.at }
}

/**
 * Near-pure function (compiles with `new Function`). Analyses every row together.
 *
 * @param {string[]} texts one expression per row
 * @returns {object[]} descriptors, one per row (README "Expression language")
 * @example analyzeAll(['a = 2', 'z = a x y']).map(d => d.kind)    // ['param', 'surface']
 * @example analyzeAll(['z = a x'])[0].missing                        // ['a']
 * @example analyzeAll(['x^2 + y^2 + z^2 = 4'])[0].fn(2, 0, 0, {})    // 0
 */
export function analyzeAll(texts) {
  const headers = texts.map(scanHeader)
  const hs = headerScope(headers)
  const parsed = texts.map(t => (t.trim() ? parse(t, { names: hs.words, functions: hs.functions }) : null))
  const { defs } = definitions(texts.map((_, i) => ({ header: headers[i], ast: parsed[i]?.ast ?? null })), hs)
  const scope = { ...hs, defs }
  return texts.map((t, i) => describeRow(t, headers[i], parsed[i], scope))
}

/**
 * Pure function. Rebuilds the scope (definitions and known names) from descriptors.
 *
 * @param {object[]} descriptors from `analyzeAll`
 * @returns {{known: Set<string>, duplicates: Set<string>, words: string[], functions: Map<string, number>, defs: Map}}
 * @example scopeFromDescriptors(analyzeAll(['k = 2a'])).defs.has('k') // true
 */
export function scopeFromDescriptors(descriptors) {
  const named = descriptors.filter(d => d.name)
  const entries = named.map(d => ({ header: { name: d.name, args: d.args?.length ? d.args : null }, ast: d.ast }))
  const hs = headerScope(entries.map(e => e.header))
  return { ...hs, defs: definitions(entries, hs).defs }
}

/**
 * Pure function. Slider values merged over param defaults, then derived constants.
 *
 * @param {object[]} descriptors from `analyzeAll`
 * @param {{[name: string]: number}} [values] current slider values (and view bounds xmin…zmax, rmax)
 * @returns {{[name: string]: number}} P
 * @example evaluateParams(analyzeAll(['a = 2', 'k = 3a']), {a: 5}) // {a: 5, k: 15}
 */
export function evaluateParams(descriptors, values = {}) {
  const P = {}
  for (const d of descriptors) if (d.kind === 'param') P[d.name] = d.value
  Object.assign(P, values)
  for (const d of descriptors) if (d.kind === 'define' && d.fn) P[d.name] = d.fn(P)
  return P
}

/**
 * Near-pure function (compiles with `new Function`). Compiles a scalar expression such as a colour or a range bound.
 * When vars include x, y (and z), the text may also use r, θ (and ρ, φ); a var with the same name wins.
 *
 * @param {string} text e.g. 'sqrt(x^2+y^2)', '2pi', 'a+1', 'xmax'
 * @param {string[]} vars argument names, ASCII or Unicode ('θ' = 'theta')
 * @param {object[]} [descriptors] from `analyzeAll`, for parameters and user functions
 * @returns {{fn: Function|null, src: string|null, latex: string|null, error: string|null, at?: number, fnArgs?: string[]}}
 *   fn takes the vars positionally, then P
 * @example compileScalar('sqrt(x^2+y^2)', ['x', 'y', 'z']).fn(3, 4, 0, {}) // 5
 * @example compileScalar('2pi', []).fn({})                                  // 6.283185307179586
 * @example compileScalar('q + 1', []).error                                 // 'q is not defined'
 */
export function compileScalar(text, vars, descriptors = []) {
  const names = vars.map(canonicalName)
  const scope = scopeFromDescriptors(descriptors)
  const parsed = parse(text, { names: scope.words, functions: scope.functions })
  if (parsed.error) return { fn: null, src: null, latex: null, error: parsed.error, at: parsed.at }
  const latex = toLatex(parsed.ast)
  const result = catchMathError(() => {
    if (parsed.ast.type === 'eq') throw new MathError('Expected an expression, not an equation', parsed.ast.start)
    const expr = inline(parsed.ast, scope)
    const used = freeNames([expr])
    const available = new Set([...names, ...derivedLocals(used, new Set(names)).names])
    const isKnown = n => available.has(n) || (!RESERVED.has(n) && (n in CONSTANTS || BOUNDS.includes(n) || scope.known.has(n)))
    const bad = used.find(n => !isKnown(n))
    if (bad) throw new MathError(RESERVED.has(bad) ? `${display(bad)} can't be used here` : `${display(bad)} is not defined`, findName([expr], bad).start)
    const { exprs, prelude } = compileExprs([expr], names)
    const src = `${prelude}return ${exprs[0]};`
    const fnArgs = [...names.map(localName), 'P']
    return { fn: makeFunction(fnArgs, src), src, latex, error: null, fnArgs }
  })
  return result.error ? { fn: null, src: null, latex, error: result.error, at: result.at } : result
}

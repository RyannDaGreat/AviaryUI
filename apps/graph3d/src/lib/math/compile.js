// AST -> JavaScript source. User functions and derived constants are inlined first (inlineAst), so generated
// code only touches its arguments, `Math.*`, small helpers it defines itself, and parameters as P["name"].
import { FUNCTIONS, HELPERS, CONSTANTS } from './names.js'
import { MathError } from './tokenize.js'

const CHILD_KEYS = ['left', 'right', 'arg']
const LIST_KEYS = ['args', 'items']
/** Names that may be used as JS locals as they are; any other local gets a leading underscore. */
const PLAIN_LOCALS = new Set(['x', 'y', 'z', 't', 'u', 'v', 'r', 'theta', 'rho', 'phi'])
/** Exponents expanded into repeated multiplication (faster than Math.pow in hot loops). */
const EXPANDED_POWERS = new Set([2, 3])
/** Locals derived from x, y, z, in dependency order: [name, needs, code]. */
const DERIVED_LOCALS = [
  ['r', ['x', 'y'], 'Math.sqrt(x*x+y*y)'],
  ['theta', ['x', 'y'], 'Math.atan2(y,x)'],
  ['rho', ['x', 'y', 'z'], 'Math.sqrt(x*x+y*y+z*z)'],
  ['phi', ['x', 'y', 'z'], 'Math.atan2(Math.sqrt(x*x+y*y),z)'], // = acos(z/ρ), but 0 instead of NaN at the origin
]

/**
 * Pure function. Copy of a node with `fn` applied to each child node.
 *
 * @param {object} node AST node
 * @param {(child: object) => object} fn
 * @returns {object}
 * @example mapChildren(parse('x+1').ast, c => c).type // 'add'
 */
export function mapChildren(node, fn) {
  const copy = { ...node }
  for (const k of CHILD_KEYS) if (node[k]) copy[k] = fn(node[k])
  for (const k of LIST_KEYS) if (node[k]) copy[k] = node[k].map(fn)
  return copy
}

/**
 * Pure function. All nodes of an AST, depth first, parents before children.
 *
 * @param {object} node
 * @returns {object[]}
 * @example walk(parse('x+1').ast).map(n => n.type) // ['add', 'name', 'num']
 */
export function walk(node) {
  const out = [node]
  for (const k of CHILD_KEYS) if (node[k]) out.push(...walk(node[k]))
  for (const k of LIST_KEYS) if (node[k]) for (const c of node[k]) out.push(...walk(c))
  return out
}

/**
 * Pure function. Variable names used in one or more ASTs, in order of first use (function names excluded).
 *
 * @param {object[]} asts
 * @returns {string[]}
 * @example freeNames([parse('a x + sin(b)').ast]) // ['a', 'x', 'b']
 */
export function freeNames(asts) {
  return [...new Set(asts.flatMap(a => walk(a).filter(n => n.type === 'name').map(n => n.name)))]
}

/**
 * Pure function. First node with a given variable name, for error positions.
 *
 * @param {object[]} asts
 * @param {string} name
 * @returns {object|undefined}
 * @example findName([parse('2 + t').ast], 't').start // 4
 */
export function findName(asts, name) {
  return asts.flatMap(walk).find(n => n.type === 'name' && n.name === name)
}

/**
 * Pure function. Replaces user definitions with their bodies, recursively (throws MathError on cycles or misuse).
 * Nodes that come from another row take the position of the use site, so error positions stay in this row.
 *
 * @param {object} node AST
 * @param {Map<string, {args: string[], body: object}>} defs user functions (args non-empty) and derived constants (args [])
 * @param {Map<string, object>|null} [env] function parameter -> argument AST, while expanding a function body
 * @param {string[]} [stack] definitions being expanded, for cycle detection
 * @param {{start: number, end: number}|null} [site] use site while expanding another row's body
 * @returns {object} AST without user definitions
 * @example
 *   const defs = new Map([['f', {args: ['t'], body: parse('t^2').ast}]])
 *   toLatex(inlineAst(parse('f(x+1)').ast, defs)) // '\\left(x+1\\right)^{2}'
 */
export function inlineAst(node, defs, env = null, stack = [], site = null) {
  const here = site ?? node
  const placed = n => (site ? { ...n, start: site.start, end: site.end } : n)
  const expand = (name, body, bodyEnv) => {
    if (stack.includes(name)) throw new MathError(`Circular definition: ${[...stack, name].join(' → ')}`, here.start)
    return inlineAst(body, defs, bodyEnv, [...stack, name], here)
  }
  if (node.type === 'name') {
    if (env?.has(node.name)) return env.get(node.name)
    const def = defs.get(node.name)
    if (!def) return placed(node)
    if (def.args.length) throw new MathError(`${node.name} is a function: write ${node.name}(…)`, here.start)
    return expand(node.name, def.body, null)
  }
  if (node.type === 'call' && defs.has(node.name)) {
    const def = defs.get(node.name)
    if (def.args.length !== node.args.length) {
      throw new MathError(`${node.name} takes ${def.args.length} argument${def.args.length === 1 ? '' : 's'}`, here.start)
    }
    const args = node.args.map(a => inlineAst(a, defs, env, stack, site))
    return expand(node.name, def.body, new Map(def.args.map((a, i) => [a, args[i]])))
  }
  return placed(mapChildren(node, c => inlineAst(c, defs, env, stack, site)))
}

/**
 * Pure function. Throws MathError if a tuple, list, prime or equation sits where a number is needed.
 *
 * @param {object} ast
 * @returns {object} the same ast
 * @example assertScalar(parse('x+1').ast).type // 'add'
 * @example assertScalar(parse('2(1,2,3)').ast)  // throws 'A point (tuple) can't be used in arithmetic'
 */
export function assertScalar(ast) {
  for (const n of walk(ast)) {
    if (n.type === 'tuple' || n.type === 'prime') throw new MathError("A point (tuple) can't be used in arithmetic", n.start)
    if (n.type === 'list') throw new MathError("A list can't be used in arithmetic", n.start)
    if (n.type === 'eq') throw new MathError('Unexpected =', n.start)
  }
  return ast
}

/**
 * Pure function. JS identifier for a local variable.
 *
 * @param {string} name canonical name
 * @returns {string}
 * @example localName('theta') // 'theta'
 * @example localName('a_1')   // '_a_1'
 */
export function localName(name) {
  return PLAIN_LOCALS.has(name) ? name : `_${name}`
}

/**
 * Pure function. JS source for an inlined scalar AST.
 *
 * @param {object} n AST (no user definitions, no tuples)
 * @param {Set<string>} locals variable names available as JS locals; other names become P["name"]
 * @param {Set<string>} helpers receives names of HELPERS the code needs
 * @returns {string}
 * @example codegen(parse('2x + a').ast, new Set(['x']), new Set()) // '((2*x)+P["a"])'
 * @example codegen(parse('x^2').ast, new Set(['x']), new Set())    // '(x*x)'
 */
export function codegen(n, locals, helpers) {
  const g = c => codegen(c, locals, helpers)
  switch (n.type) {
    case 'num': return String(n.value)
    case 'name':
      if (locals.has(n.name)) return localName(n.name)
      return CONSTANTS[n.name]?.js ?? `P[${JSON.stringify(n.name)}]`
    case 'neg': return `(-${g(n.arg)})`
    case 'add': return `(${g(n.left)}+${g(n.right)})`
    case 'sub': return `(${g(n.left)}-${g(n.right)})`
    case 'mul': return `(${g(n.left)}*${g(n.right)})`
    case 'div': return `(${g(n.left)}/${g(n.right)})`
    case 'pow': {
      const base = g(n.left)
      const isCheapBase = n.left.type === 'name'
      if (isCheapBase && n.right.type === 'num' && EXPANDED_POWERS.has(n.right.value)) {
        return `(${Array(n.right.value).fill(base).join('*')})`
      }
      return `Math.pow(${base},${g(n.right)})`
    }
    case 'call': {
      const info = FUNCTIONS[n.name]
      if (!info) throw new MathError(`Unknown function ${n.name}`, n.start)
      return info.js(n.args.map(g), name => helpers.add(name))
    }
  }
  throw new MathError("A point, list or equation can't be used here", n.start)
}

/**
 * Pure function. Declarations for the derived coordinates (r, θ, ρ, φ) that `used` needs and `available` lacks.
 *
 * @param {Iterable<string>} used names the code uses
 * @param {Set<string>} available names already provided as locals (function arguments)
 * @returns {{names: string[], code: string}}
 * @example derivedLocals(['r', 'z'], new Set(['x', 'y', 'z'])) // {names: ['r'], code: 'const r=Math.sqrt(x*x+y*y);'}
 * @example derivedLocals(['theta'], new Set(['theta', 'x', 'y'])).names // []  (an argument wins)
 */
export function derivedLocals(used, available) {
  const want = new Set(used)
  const rows = DERIVED_LOCALS.filter(([name, needs]) => want.has(name) && !available.has(name) && needs.every(v => available.has(v)))
  return { names: rows.map(r => r[0]), code: rows.map(([name, , code]) => `const ${name}=${code};`).join('') }
}

/**
 * Pure function. Compiles inlined scalar ASTs sharing one set of locals.
 *
 * @param {object[]} asts inlined, scalar
 * @param {string[]} args names provided as function arguments
 * @returns {{exprs: string[], prelude: string}} prelude declares helpers and derived coordinates
 * @example compileExprs([parse('r').ast], ['x', 'y', 'z']) // {exprs: ['r'], prelude: 'const r=Math.sqrt(x*x+y*y);'}
 */
export function compileExprs(asts, args) {
  const derived = derivedLocals(freeNames(asts), new Set(args))
  const locals = new Set([...args, ...derived.names])
  const helpers = new Set()
  const exprs = asts.map(a => codegen(a, locals, helpers))
  return { exprs, prelude: [...helpers].map(h => HELPERS[h]).join('') + derived.code }
}

/**
 * Near-pure function (runs the JS compiler through `new Function`). Builds a function from a body string.
 *
 * @param {string[]} args argument names
 * @param {string} body
 * @returns {Function}
 * @example makeFunction(['x', 'P'], 'return x*2;')(3, {}) // 6
 */
export function makeFunction(args, body) {
  return new Function(...args, body)
}

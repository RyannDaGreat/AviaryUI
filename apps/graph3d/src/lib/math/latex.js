// AST -> LaTeX for KaTeX, textbook style: \frac for division, minimal parentheses,
// `\sin x` for simple arguments, `\cdot` only where juxtaposition would misread (before a digit, 2·\frac{}{}).
import { FUNCTIONS, GREEK, CONSTANTS, BOUNDS } from './names.js'

const ADDITIVE = new Set(['add', 'sub'])
const DRAWN_FUNCTIONS = {
  abs: ([a]) => `\\left|${a}\\right|`,
  sqrt: ([a]) => `\\sqrt{${a}}`,
  cbrt: ([a]) => `\\sqrt[3]{${a}}`,
  nthroot: ([x, n]) => `\\sqrt[${n}]{${x}}`,
  floor: ([a]) => `\\left\\lfloor ${a}\\right\\rfloor`,
  ceil: ([a]) => `\\left\\lceil ${a}\\right\\rceil`,
}
const ROOTS = new Set(['sqrt', 'cbrt', 'nthroot'])

/**
 * Pure function. LaTeX for a canonical name.
 *
 * @param {string} name e.g. 'theta', 'a_12', 'xmax', 'speed'
 * @param {boolean} [isFunction] multi-letter function names render upright
 * @returns {string}
 * @example nameToLatex('theta') // '\\theta'
 * @example nameToLatex('a_12')  // 'a_{12}'
 * @example nameToLatex('xmax')  // 'x_{\\mathrm{max}}'
 * @example nameToLatex('speed') // '\\mathit{speed}'
 */
export function nameToLatex(name, isFunction = false) {
  const cut = name.indexOf('_')
  const base = cut < 0 ? name : name.slice(0, cut)
  const sub = cut < 0 ? null : name.slice(cut + 1)
  const body = GREEK.includes(base) ? `\\${base}`
    : CONSTANTS[base] ? CONSTANTS[base].latex
    : BOUNDS.includes(base) ? `${base[0]}_{\\mathrm{${base.slice(1)}}}`
    : base.length === 1 ? base
    : isFunction ? `\\operatorname{${base}}` : `\\mathit{${base}}`
  return sub ? `${body}_{${sub}}` : body
}

/**
 * Pure function. Joins two LaTeX pieces, adding a space when a command would run into a letter (`\pi x`).
 *
 * @param {string} a
 * @param {string} b
 * @returns {string}
 * @example juxtapose('\\pi', 'x') // '\\pi x'
 * @example juxtapose('2', 'x')    // '2x'
 */
export function juxtapose(a, b) {
  return /\\[A-Za-z]+$/.test(a) && /^[A-Za-z]/.test(b) ? `${a} ${b}` : a + b
}

const paren = s => `\\left(${s}\\right)`
const numberLatex = raw => raw.replace(/^\./, '0.').replace(/\.$/, '')
const isSimple = n => n.type === 'name' || n.type === 'num'
const isOperatorCall = n => n.type === 'call' && !(n.name in DRAWN_FUNCTIONS && !ROOTS.has(n.name))

/**
 * Pure function. True when a product's factor begins with a function, so `\sin x` may stay bare before it.
 *
 * @param {object} n AST node
 * @returns {boolean}
 * @example startsWithFunction(parse('cos y').ast) // true
 * @example startsWithFunction(parse('y').ast)     // false
 */
export function startsWithFunction(n) {
  if (n.type === 'mul' || n.type === 'pow') return startsWithFunction(n.left)
  return isOperatorCall(n)
}

/**
 * Pure function. AST -> LaTeX.
 *
 * @param {object} ast from `parse`
 * @returns {string}
 * @example toLatex(parse('x/(y+1)').ast)       // '\\frac{x}{y+1}'
 * @example toLatex(parse('sin x cos y').ast)   // '\\sin x\\cos y'
 * @example toLatex(parse('2*3').ast)           // '2\\cdot 3'
 */
export function toLatex(ast) {
  return render(ast, 'none')
}

/**
 * Pure function. LaTeX for a node. `tail` says what is juxtaposed after it: 'none', 'func' (a function) or 'other';
 * a bare `\sin x` is only safe when nothing but a function follows.
 *
 * @example render(parse('sin x').ast, 'other') // '\\sin\\left(x\\right)'
 */
function render(n, tail) {
  switch (n.type) {
    case 'num': return numberLatex(n.raw)
    case 'name': return nameToLatex(n.name)
    case 'eq': return `${render(n.left, 'none')}=${render(n.right, 'none')}`
    case 'add': case 'sub': {
      const right = ADDITIVE.has(n.right.type) || n.right.type === 'neg' ? paren(render(n.right, 'none')) : render(n.right, tail)
      return `${render(n.left, 'none')}${n.type === 'add' ? '+' : '-'}${right}`
    }
    case 'neg':
      return `-${ADDITIVE.has(n.arg.type) || n.arg.type === 'neg' ? paren(render(n.arg, 'none')) : render(n.arg, tail)}`
    case 'mul': {
      const left = ADDITIVE.has(n.left.type) ? paren(render(n.left, 'none')) : render(n.left, startsWithFunction(n.right) ? 'func' : 'other')
      const right = ADDITIVE.has(n.right.type) || n.right.type === 'neg' ? paren(render(n.right, 'none')) : render(n.right, tail)
      const needsDot = /^[0-9.]/.test(right) || (/[0-9]$/.test(left) && right.startsWith('\\frac'))
      return needsDot ? `${left}\\cdot ${right}` : juxtapose(left, right)
    }
    case 'div': return `\\frac{${render(n.left, 'none')}}{${render(n.right, 'none')}}`
    case 'pow': return renderPower(n, tail)
    case 'call': return renderCall(n, tail)
    case 'tuple': return paren(n.items.map(i => render(i, 'none')).join(', '))
    case 'list': return `\\left[${n.items.map(i => render(i, 'none')).join(', ')}\\right]`
    case 'prime': return `${render(n.arg, 'none')}'`
  }
  throw new Error(`toLatex: unknown node type ${n.type}`)
}

/**
 * Pure function. LaTeX for a power; `sin(x)^2` becomes `\sin^{2}x`.
 *
 * @example renderPower(parse('(x+1)^2').ast, 'none') // '\\left(x+1\\right)^{2}'
 */
function renderPower(n, tail) {
  const base = n.left
  const exponent = render(n.right, 'none')
  const isBuiltinOperator = base.type === 'call' && FUNCTIONS[base.name]?.latex
  if (isBuiltinOperator && n.right.type === 'num') {
    // \sin^{2}x (a -1 exponent would read as arcsin, so only positive literals take this form)
    return renderCall(base, tail, `^{${exponent}}`)
  }
  const plain = base.type === 'name' || base.type === 'num' || (base.type === 'call' && !isBuiltinOperator)
  return `${plain ? render(base, 'none') : paren(render(base, 'none'))}^{${exponent}}`
}

/**
 * Pure function. LaTeX for a function call; `power` goes right after the operator name (`\sin^{2}`).
 *
 * @example renderCall(parse('max(a, b)').ast, 'none') // '\\max\\left(a, b\\right)'
 */
function renderCall(n, tail, power = '') {
  const args = n.args.map(a => render(a, 'none'))
  if (DRAWN_FUNCTIONS[n.name]) return DRAWN_FUNCTIONS[n.name](args)
  const operator = (FUNCTIONS[n.name]?.latex ?? nameToLatex(n.name, true)) + power
  const bare = FUNCTIONS[n.name] && args.length === 1 && isSimple(n.args[0]) && tail !== 'other'
  return bare ? juxtapose(operator, args[0]) : operator + paren(args.join(', '))
}
